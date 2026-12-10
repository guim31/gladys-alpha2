// -----------------------------------------------------------------------------
// The Alpha 2 base of the configuration: reads by the hub's own timer, devices,
// states, alarms, commands.
//
// - One GET /data/static.xml gives everything: the base is read as a whole,
//   at the configured interval, by a timer here (Gladys#3198: a device
//   created without should_poll is never polled). The fallback onPoll of
//   src/app.js skips a read less than half a period old.
// - Commands are refused unless the user allowed them in the configuration
//   (heating: nothing is controllable by default).
// - Alarms (room unit lost, battery, errors, base not answering) are kept as
//   a set: a new one fires the `alarm_raised` trigger once, and the base
//   device shows them all.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { Alpha2Client, formatDecimal } from './alpha2/client.js';
import {
  AREA_MODE,
  BASE_KEYS,
  MODE_KEYS,
  ROOM_KEYS,
  baseIds,
  baseLabel,
  buildBaseDevice,
  buildRoomDevice,
  presetToMode,
  rangeOf,
  roomIds,
  roomLabel,
  roomStates,
} from './devices.js';
import { ProblemLog } from './problems.js';
import {
  ActionFailure,
  CONNECTION_TEXT,
  ERRORS,
  alarmText,
  alarmsSummary,
  outOfRange,
} from './texts.js';

const logger = createLogger({ name: 'alpha2' });

export const TRIGGERS = { ALARM: 'alarm_raised' };
export const WIDGET_KEY = 'overview';

const DEFAULT_TIMINGS = {
  // Consecutive failed reads before the base is said gone.
  offlineAfter: 3,
  // An unchanged value is sent again this often ("no recent value" otherwise).
  heartbeatMs: 6 * 3600_000,
  // A command of a device feature must be sent within this time: Gladys
  // waits 5 s for its answer (COMMAND_TIMEOUT_MS).
  commandBudgetMs: 4000,
  // The base is read again this long after a command, to show what it applied.
  confirmMs: 3000,
};

// The setpoint fields of the base, and their names in the parsed model.
const FIELD_KEYS = {
  T_HEAT_DAY: 'heatDay',
  T_HEAT_NIGHT: 'heatNight',
  T_COOL_DAY: 'coolDay',
  T_COOL_NIGHT: 'coolNight',
};

const pad = (value) => String(value).padStart(2, '0');

/** "2026-01-15T13:04:05", in the local time of the container (TZ from Gladys). */
export function localDateTime(ms) {
  const date = new Date(ms);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** The alarms of a parsed base, with a stable key each. */
export function alarmsOf(base) {
  const alarms = [];
  const areaName = (nr) => {
    const area = base.heatAreas.find((candidate) => candidate.nr === nr);
    return area ? roomLabel(area) : `Room ${nr}`;
  };
  for (const unit of base.ioDevices) {
    const room = areaName(unit.area);
    if (unit.comError) {
      alarms.push({
        key: `room_unit:${unit.nr}`,
        kind: 'room_unit',
        area: unit.area,
        room,
        nr: unit.nr,
      });
    } else if (unit.battery === 0 || unit.battery === 1) {
      alarms.push({
        key: `battery:${unit.nr}`,
        kind: 'battery',
        area: unit.area,
        room,
        nr: unit.nr,
        empty: unit.battery === 0,
      });
    }
  }
  if (base.errorCount > 0) {
    alarms.push({ key: 'base_error', kind: 'base_error', count: base.errorCount });
  }
  return alarms;
}

export class Alpha2Hub {
  /**
   * @param {object} options
   * @param {object} options.gladys GladysIntegration (or the SDK's fake)
   * @param {boolean} [options.timers] run the read timer (off in most tests)
   * @param {object} [options.timings] overrides of DEFAULT_TIMINGS
   * @param {object} [options.clientTimings] overrides of the client's timings
   * @param {() => number} [options.now] clock
   */
  constructor({ gladys, timers = true, timings = {}, clientTimings = {}, now }) {
    this.gladys = gladys;
    this.timers = timers;
    this.timings = { ...DEFAULT_TIMINGS, ...timings };
    this.clientTimings = clientTimings;
    this.now = now ?? (() => Date.now());
    this.config = null;
    this.client = null;
    this.base = null;
    this.reachable = null;
    this.failures = 0;
    this.lastReadAt = 0;
    this.lastReadOk = false;
    /** @type {Map<string, object>} active alarms, by key */
    this.alarms = new Map();
    this.alarmsKnown = false;
    this.published = null;
    this.reading = null;
    this.timer = null;
    this.confirmTimer = null;
    this.pending = new Set();
    this.problems = new ProblemLog(logger);
    this.lastConnection = null;
  }

  // --- Lifecycle ---------------------------------------------------------------

  async start(config) {
    this.applyConfig(config);
    if (config.invalidHost) {
      logger.warn('The address of the base in the configuration is not valid');
    }
    logger.info(
      `Alpha 2 base ${config.host ?? '(no address)'}, read every ${config.pollSeconds} s, control ${
        config.allowControl ? 'allowed' : 'off'
      }`,
    );
    await this.updateConnection();
    this.startTimer();
    this.track(this.refresh());
  }

  applyConfig(config) {
    const previous = this.config;
    this.config = config;
    if (previous?.baseUrl !== config.baseUrl || !this.client) {
      this.client = config.baseUrl
        ? new Alpha2Client({ baseUrl: config.baseUrl, timings: this.clientTimings })
        : null;
      // Another base, maybe: nothing of the old one carries over.
      this.base = null;
      this.reachable = null;
      this.failures = 0;
      this.lastReadAt = 0;
      this.alarms.clear();
      this.alarmsKnown = false;
      this.published = null;
    }
    return previous;
  }

  /** New configuration, or Gladys came back (it may have lost devices and states). */
  async reconfigure(config) {
    const previous = this.applyConfig(config);
    if (previous?.pollSeconds !== config.pollSeconds) {
      this.startTimer();
    }
    this.gladys.forgetPublishedStates();
    this.published = null;
    // Gladys keeps the connection status in memory only: send it again.
    this.lastConnection = null;
    await this.updateConnection();
    // A read of the previous address still running drops its result: wait
    // for it, then read the new one.
    if (this.reading) {
      await this.reading;
    }
    await this.refresh();
  }

  async stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.confirmTimer) {
      clearTimeout(this.confirmTimer);
      this.confirmTimer = null;
    }
    await this.idle();
  }

  /** Resolves once the background work started so far is over. */
  async idle() {
    while (this.pending.size > 0) {
      await Promise.allSettled([...this.pending]);
    }
  }

  track(promise) {
    const tracked = Promise.resolve(promise)
      .catch((err) => logger.error('Unexpected error', err))
      .finally(() => this.pending.delete(tracked));
    this.pending.add(tracked);
    return tracked;
  }

  startTimer() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (!this.timers) {
      return;
    }
    this.timer = setInterval(
      () => this.track(this.refresh({ skipRecent: true })),
      this.config.pollSeconds * 1000,
    );
    this.timer.unref?.();
  }

  // --- Devices -----------------------------------------------------------------

  devices() {
    if (!this.base) {
      return [];
    }
    const options = { language: this.config.language, host: this.config.host };
    return [
      buildBaseDevice(this.gladys, this.base, options),
      ...this.base.heatAreas.map((area) => buildRoomDevice(this.gladys, this.base, area, options)),
    ];
  }

  /** Publishes the devices when their structure changed (or `force`). */
  async publishDevices({ force = false } = {}) {
    const devices = this.devices();
    const signature = JSON.stringify(devices);
    if (!force && signature === this.published) {
      return;
    }
    try {
      await this.gladys.publishDiscoveredDevices(devices);
      this.published = signature;
    } catch (err) {
      logger.warn(`Gladys refused the discovered devices: ${err.message}`);
    }
  }

  /** The area of a room device external id, or null. */
  resolveArea(externalId) {
    if (!this.base || typeof externalId !== 'string') {
      return null;
    }
    return (
      this.base.heatAreas.find(
        (area) => roomIds(this.gladys, this.base.id, area.nr).device === externalId,
      ) ?? null
    );
  }

  createdDevice(externalId) {
    return (this.gladys.devices ?? []).find((device) => device.external_id === externalId) ?? null;
  }

  /** The name the user gave in Gladys, else the room name. */
  roomName(area) {
    const created = this.createdDevice(roomIds(this.gladys, this.base.id, area.nr).device);
    return created?.name || roomLabel(area);
  }

  baseName() {
    if (!this.base) {
      return null;
    }
    return (
      this.createdDevice(baseIds(this.gladys, this.base.id).device)?.name || baseLabel(this.base)
    );
  }

  // --- Reads -------------------------------------------------------------------

  /** Reads the base and publishes what changed. Never throws; true on success. */
  refresh({ skipRecent = false } = {}) {
    if (this.reading) {
      return this.reading;
    }
    if (!this.client) {
      return Promise.resolve(false);
    }
    if (skipRecent && this.now() - this.lastReadAt < (this.config.pollSeconds * 1000) / 2) {
      return Promise.resolve(this.lastReadOk);
    }
    this.reading = this.read().finally(() => {
      this.reading = null;
    });
    return this.reading;
  }

  async read() {
    const client = this.client;
    this.lastReadAt = this.now();
    let base;
    try {
      base = await client.readStatic();
    } catch (err) {
      if (client === this.client) {
        await this.failed(err);
      }
      return false;
    }
    if (client !== this.client) {
      // The address changed during the read.
      return false;
    }
    this.lastReadOk = true;
    const before = this.base;
    if (before && before.id !== base.id) {
      logger.info(`Another Alpha 2 base answers at ${this.config.host} now (${base.id})`);
      this.alarms.clear();
      this.alarmsKnown = false;
    }
    this.base = base;
    if (!before || before.id !== base.id) {
      logger.info(
        `Found the Alpha 2 base ${base.name} at ${this.config.host}: ${base.heatAreas.length} room(s), firmware ${
          base.firmware ?? '?'
        }`,
      );
    }
    await this.reachableAgain();
    await this.publishDevices();
    this.updateAlarms(alarmsOf(base));
    await this.publishStates();
    await this.updateConnection();
    return true;
  }

  async reachableAgain() {
    this.failures = 0;
    if (this.reachable === false) {
      logger.info(`The Alpha 2 base answers again at ${this.config.host}`);
      this.alarms.delete('unreachable');
      this.requestWidgetRefresh();
    }
    this.reachable = true;
  }

  async failed(err) {
    this.lastReadOk = false;
    this.failures += 1;
    logger.debug(`Alpha 2 base at ${this.config.host}: ${err.message}`);
    const neverSeen = this.reachable === null && !this.base;
    if (this.reachable !== false && (neverSeen || this.failures >= this.timings.offlineAfter)) {
      if (neverSeen) {
        logger.warn(`No Alpha 2 base answers at ${this.config.host}: ${err.message}`);
      } else {
        logger.info(`The Alpha 2 base no longer answers at ${this.config.host}: ${err.message}`);
      }
      this.reachable = false;
      if (this.base) {
        this.raise({ key: 'unreachable', kind: 'unreachable', host: this.config.host });
        await this.publishStates();
      }
      this.requestWidgetRefresh();
    }
    await this.updateConnection();
  }

  async updateConnection() {
    let status;
    if (this.config.invalidHost) {
      status = { connected: false, message: CONNECTION_TEXT.invalidHost };
    } else if (!this.client) {
      status = { connected: false, message: CONNECTION_TEXT.noHost };
    } else if (this.reachable === false) {
      status = { connected: false, message: CONNECTION_TEXT.noAnswer };
    } else {
      status = { connected: true };
    }
    const key = JSON.stringify(status);
    if (key === this.lastConnection) {
      return;
    }
    try {
      await this.gladys.setConnectionStatus(status.connected, status.message);
      this.lastConnection = key;
    } catch (err) {
      logger.debug(`Cannot set the connection status: ${err.message}`);
    }
  }

  // --- Alarms ------------------------------------------------------------------

  /** The alarms read from the base replace the previous ones (the base one stays). */
  updateAlarms(read) {
    const known = this.alarmsKnown;
    // A unit out of radio range says nothing of its battery: a battery alarm
    // already raised stays (a weak battery often loses the link), instead of
    // ending and firing again when the unit is back.
    const lost = new Set(
      read.filter((alarm) => alarm.kind === 'room_unit').map((alarm) => alarm.nr),
    );
    const current = [
      ...read,
      ...[...this.alarms.values()].filter(
        (alarm) => alarm.kind === 'battery' && lost.has(alarm.nr),
      ),
    ];
    const keys = new Set(current.map((alarm) => alarm.key));
    for (const key of [...this.alarms.keys()]) {
      if (key !== 'unreachable' && !keys.has(key)) {
        logger.info(`Alarm over: ${alarmText(this.alarms.get(key), 'en')}`);
        this.alarms.delete(key);
        this.requestWidgetRefresh();
      }
    }
    for (const alarm of current) {
      if (this.alarms.has(alarm.key)) {
        this.alarms.set(alarm.key, alarm);
      } else if (known) {
        this.raise(alarm);
      } else {
        // Alarms already there when the integration starts: shown, not fired.
        this.alarms.set(alarm.key, alarm);
        logger.info(`Alarm: ${alarmText(alarm, 'en')}`);
      }
    }
    this.alarmsKnown = true;
  }

  raise(alarm) {
    this.alarms.set(alarm.key, alarm);
    logger.info(`Alarm: ${alarmText(alarm, 'en')}`);
    this.requestWidgetRefresh();
    if (!this.base) {
      return;
    }
    const area = alarm.area ? this.base.heatAreas.find((item) => item.nr === alarm.area) : null;
    const device = area
      ? roomIds(this.gladys, this.base.id, area.nr).device
      : baseIds(this.gladys, this.base.id).device;
    const room = area ? this.roomName(area) : '';
    this.track(
      this.gladys
        .publishSceneEvent(TRIGGERS.ALARM, {
          device,
          kind: alarm.kind,
          room,
          message: alarmText({ ...alarm, room: room || alarm.room }, this.config.language),
        })
        .catch((err) => logger.warn(`Scene trigger ${TRIGGERS.ALARM} not sent: ${err.message}`)),
    );
  }

  activeAlarms() {
    return [...this.alarms.values()];
  }

  // --- States ------------------------------------------------------------------

  /** Publishes the states of the created devices that changed. */
  async publishStates() {
    if (!this.base) {
      return;
    }
    const created = new Set(
      (this.gladys.devices ?? []).flatMap((device) =>
        (device.features ?? []).map((feature) => feature.external_id),
      ),
    );
    const ids = baseIds(this.gladys, this.base.id);
    const alarms = this.activeAlarms();
    const states = [
      {
        device_feature_external_id: ids.feature(BASE_KEYS.ALARM),
        state: alarms.length > 0 ? 1 : 0,
      },
      {
        // A text/text feature takes `text`, never empty (Gladys ignores it otherwise).
        device_feature_external_id: ids.feature(BASE_KEYS.ALARMS),
        text: alarmsSummary(alarms, this.config.language),
      },
    ];
    if (this.reachable !== false) {
      for (const area of this.base.heatAreas) {
        states.push(...roomStates(this.gladys, this.base, area));
      }
    }
    const wanted = states.filter((item) => created.has(item.device_feature_external_id));
    if (wanted.length === 0) {
      return;
    }
    try {
      const result = await this.gladys.publishChangedStates(wanted, {
        heartbeat: this.timings.heartbeatMs,
      });
      this.problems.recover('publish', 'Gladys takes the Alpha 2 updates again');
      if (result?.count > 0) {
        this.requestWidgetRefresh();
      }
    } catch (err) {
      this.problems.fail('publish', `Gladys does not take the Alpha 2 updates: ${err.message}`);
    }
  }

  async onDeviceCreated(device) {
    if (typeof device?.external_id === 'string') {
      // Everything again, for the features Gladys did not have.
      this.gladys.forgetPublishedStates(device.external_id);
    }
    await this.publishStates();
    this.requestWidgetRefresh();
  }

  requestWidgetRefresh() {
    try {
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    } catch (err) {
      logger.debug(`Widget refresh not sent: ${err.message}`);
    }
  }

  // --- Commands ----------------------------------------------------------------

  assertControl() {
    if (!this.config.allowControl) {
      throw new ActionFailure(ERRORS.controlDisabled);
    }
  }

  /** Reads the base now: a command is built on fresh values. */
  async freshBase() {
    if (!this.client) {
      throw new ActionFailure(ERRORS.noBase);
    }
    if (!(await this.refresh())) {
      throw new ActionFailure(this.base ? ERRORS.unreachable : ERRORS.noBase);
    }
    return this.base;
  }

  async send(values, area, { budgetMs } = {}) {
    try {
      await this.client.setHeatArea(this.base.id, area.nr, values, { budgetMs });
    } catch (err) {
      logger.warn(`${roomLabel(area)}: command lost (${err.message})`);
      throw new ActionFailure(ERRORS.unreachable);
    }
  }

  /** onSetValue: a feature of a room changed in Gladys. */
  async setValue(device, feature, value) {
    const area = this.resolveArea(device?.external_id);
    const ids = area ? roomIds(this.gladys, this.base.id, area.nr) : null;
    try {
      this.assertControl();
      if (!this.base || this.reachable === false) {
        throw new ActionFailure(this.base ? ERRORS.unreachable : ERRORS.noBase);
      }
      if (!area) {
        throw new ActionFailure(ERRORS.unknownDevice);
      }
      // Built on the last read (one interval old at most), without reading
      // again: the command must reach the base within the 5 s Gladys waits.
      const options = { base: this.base, budgetMs: this.timings.commandBudgetMs, publish: false };
      if (feature?.external_id === ids.feature(ROOM_KEYS.TARGET)) {
        await this.setTarget(area.nr, Number(value), options);
      } else if (feature?.external_id === ids.feature(ROOM_KEYS.PRESET)) {
        const mode = presetToMode(Number(value));
        if (mode === undefined) {
          throw new ActionFailure(ERRORS.invalidValue);
        }
        await this.setMode(area.nr, mode, options);
      } else {
        throw new ActionFailure(ERRORS.invalidValue);
      }
      // Not awaited: the answer to Gladys must not wait for the publication.
      this.track(this.publishStates());
      this.confirmLater();
    } catch (err) {
      // Put the real value back on the screen of the user.
      if (ids) {
        this.gladys.forgetPublishedStates(ids.device);
        await this.publishStates();
      }
      throw err;
    }
  }

  /** Reads the base again a moment after a command: what it really applied. */
  confirmLater() {
    if (!this.timers) {
      return;
    }
    clearTimeout(this.confirmTimer);
    this.confirmTimer = setTimeout(() => {
      this.confirmTimer = null;
      this.track(this.refresh());
    }, this.timings.confirmMs);
    this.confirmTimer.unref?.();
  }

  freshArea(base, nr) {
    const area = base.heatAreas.find((candidate) => candidate.nr === nr);
    if (!area) {
      throw new ActionFailure(ERRORS.unknownDevice);
    }
    return area;
  }

  /**
   * The setpoint of a room. As Home Assistant does: in day or night mode the
   * setpoint of that mode is changed with it (T_HEAT_DAY…), so it stays; in
   * auto it holds until the next switch of the weekly program.
   */
  async setTarget(nr, requested, { base: given, budgetMs, publish = true } = {}) {
    const base = given ?? (await this.freshBase());
    const area = this.freshArea(base, nr);
    const range = rangeOf(area);
    const value = Math.round(requested * 10) / 10;
    if (!Number.isFinite(value) || value < range.min || value > range.max) {
      throw new ActionFailure(outOfRange(range.min, range.max));
    }
    if (area.adjustable === false) {
      // Undocumented; neither Home Assistant nor the library looks at it: it
      // may only lock the dial of the room unit.
      logger.debug(`${roomLabel(area)}: T_TARGET_ADJUSTABLE is 0`);
    }
    const values = { T_TARGET: formatDecimal(value) };
    const field = this.modeField(base, area.mode);
    if (field) {
      values[field] = formatDecimal(value);
    }
    await this.send(values, area, { budgetMs });
    area.target = value;
    if (field) {
      area[FIELD_KEYS[field]] = value;
    }
    logger.info(`${roomLabel(area)}: setpoint set to ${formatDecimal(value)} °C`);
    if (publish) {
      await this.publishStates();
    }
  }

  modeField(base, mode) {
    if (mode === AREA_MODE.DAY) {
      return base.cooling ? 'T_COOL_DAY' : 'T_HEAT_DAY';
    }
    if (mode === AREA_MODE.NIGHT) {
      return base.cooling ? 'T_COOL_NIGHT' : 'T_HEAT_NIGHT';
    }
    return null;
  }

  async setMode(nr, mode, { base: given, publish = true, budgetMs } = {}) {
    const base = given ?? (await this.freshBase());
    const area = this.freshArea(base, nr);
    await this.send({ HEATAREA_MODE: String(mode) }, area, { budgetMs });
    area.mode = mode;
    // The setpoint of the new mode, as the base applies it (Home Assistant).
    const field = this.modeField(base, mode);
    const key = FIELD_KEYS[field];
    if (key && area[key] > 0) {
      area.target = area[key];
    }
    logger.info(`${roomLabel(area)}: mode set to ${MODE_KEYS[mode]}`);
    if (publish) {
      await this.publishStates();
    }
  }

  /** Scene action / widget: every room of the base in one mode. Returns the count. */
  async setAllModes(mode) {
    this.assertControl();
    if (!Object.values(AREA_MODE).includes(mode)) {
      throw new ActionFailure(ERRORS.invalidValue);
    }
    const base = await this.freshBase();
    let count = 0;
    try {
      for (const area of base.heatAreas) {
        if (area.mode !== mode) {
          await this.setMode(area.nr, mode, { base, publish: false });
        }
        count += 1;
      }
    } finally {
      // The rooms already switched, even when a later one failed.
      await this.publishStates();
      this.requestWidgetRefresh();
      this.confirmLater();
    }
    return count;
  }

  /** Sets the clock of the base to the time of Gladys. Returns the time sent. */
  async syncTime() {
    this.assertControl();
    const base = await this.freshBase();
    const time = localDateTime(this.now());
    try {
      await this.client.setDateTime(base.id, time);
    } catch (err) {
      logger.warn(`Clock of the base not set (${err.message})`);
      throw new ActionFailure(ERRORS.unreachable);
    }
    logger.info(`Clock of the base set to ${time}`);
    return time;
  }

  // --- Check -------------------------------------------------------------------

  /** Reads the base now; the summary of the "Check the connection" action. */
  async check() {
    const reachable = this.client ? await this.refresh() : false;
    return {
      host: this.config.host,
      invalidHost: this.config.invalidHost,
      reachable,
      name: this.baseName(),
      rooms: this.base?.heatAreas.length ?? 0,
      firmware: this.base?.firmware ?? null,
      alarms: this.activeAlarms(),
      allowControl: this.config.allowControl,
    };
  }
}
