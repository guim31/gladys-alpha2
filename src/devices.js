// -----------------------------------------------------------------------------
// The Gladys devices of an Alpha 2 base, and their states.
//
// - One device per heating area (room): temperature, setpoint, mode (auto /
//   day / night, as `thermostat/preset`), whether the room asks for heat, the
//   valves (heat control outputs) of the room, the battery of its room
//   control units.
// - One device for the base: an alarm flag and the text of the alarms (room
//   unit not answering, battery, errors, base not answering).
//
// Mode mapping (HEATAREA_MODE → THERMOSTAT_PRESET of Gladys 5.2+):
//   0 auto  → SCHEDULE (0): the weekly program of the base
//   1 day   → COMFORT (5)
//   2 night → NIGHT (4)
// -----------------------------------------------------------------------------

export const ROOM_TYPE = 'room';
export const BASE_TYPE = 'base';

// Feature keys: part of the external ids, permanent.
export const ROOM_KEYS = {
  TEMPERATURE: 'temperature',
  TARGET: 'target',
  PRESET: 'preset',
  OPERATING_STATE: 'operating-state',
};
export const valveKey = (nr) => `valve-${nr}`;
export const batteryKey = (nr) => `battery-low-${nr}`;
export const BASE_KEYS = { ALARM: 'alarm', ALARMS: 'alarms' };

export const AREA_MODE = { AUTO: 0, DAY: 1, NIGHT: 2 };
export const PRESET = { SCHEDULE: 0, NIGHT: 4, COMFORT: 5 };
const MODE_TO_PRESET = {
  [AREA_MODE.AUTO]: PRESET.SCHEDULE,
  [AREA_MODE.DAY]: PRESET.COMFORT,
  [AREA_MODE.NIGHT]: PRESET.NIGHT,
};
export const modeToPreset = (mode) => MODE_TO_PRESET[mode];
export const presetToMode = (preset) => {
  const entry = Object.entries(MODE_TO_PRESET).find(([, value]) => value === preset);
  return entry ? Number(entry[0]) : undefined;
};
// Values of the scene action and of the widget buttons (permanent).
export const MODE_KEYS = {
  [AREA_MODE.AUTO]: 'auto',
  [AREA_MODE.DAY]: 'day',
  [AREA_MODE.NIGHT]: 'night',
};
export const OPERATING = { IDLE: 0, HEATING: 1, COOLING: 2 };

// When the base gives no usable range (an area not set up): the usual one.
export const DEFAULT_RANGE = { min: 5, max: 30 };
export const SENSOR_RANGE = { min: -20, max: 60 };
export const SETPOINT_STEP = 0.2;

export const NAMES = {
  en: {
    temperature: 'Temperature',
    target: 'Setpoint',
    preset: 'Mode',
    operating: 'Running',
    valve: (nr) => `Valve ${nr}`,
    battery: 'Low battery',
    alarm: 'Alarm',
    alarms: 'Alarm details',
  },
  fr: {
    temperature: 'Température',
    target: 'Consigne',
    preset: 'Mode',
    operating: 'Fonctionnement',
    valve: (nr) => `Vanne ${nr}`,
    battery: 'Pile faible',
    alarm: 'Alarme',
    alarms: 'Détail des alarmes',
  },
  de: {
    temperature: 'Temperatur',
    target: 'Solltemperatur',
    preset: 'Modus',
    operating: 'Betrieb',
    valve: (nr) => `Ventil ${nr}`,
    battery: 'Batterie schwach',
    alarm: 'Alarm',
    alarms: 'Alarmdetails',
  },
  es: {
    temperature: 'Temperatura',
    target: 'Consigna',
    preset: 'Modo',
    operating: 'Funcionamiento',
    valve: (nr) => `Válvula ${nr}`,
    battery: 'Batería baja',
    alarm: 'Alarma',
    alarms: 'Detalle de alarmas',
  },
};

export const MODE_LABELS = {
  en: { auto: 'Auto', day: 'Day', night: 'Night' },
  fr: { auto: 'Auto', day: 'Jour', night: 'Nuit' },
  de: { auto: 'Auto', day: 'Tag', night: 'Nacht' },
  es: { auto: 'Auto', day: 'Día', night: 'Noche' },
};

export const namesFor = (language) => NAMES[language] ?? NAMES.en;
export const modeLabel = (mode, language) =>
  (MODE_LABELS[language] ?? MODE_LABELS.en)[MODE_KEYS[mode]] ?? '?';

export const roomIds = (gladys, baseId, nr) => gladys.externalIds(ROOM_TYPE, `${baseId}-${nr}`);
export const baseIds = (gladys, baseId) => gladys.externalIds(BASE_TYPE, baseId);

/** The heat controls (valve outputs) in use in an area. */
export const valvesOf = (base, nr) =>
  base.heatControls.filter((control) => control.inUse && control.area === nr);

/** The room control units of an area. */
export const unitsOf = (base, nr) => base.ioDevices.filter((unit) => unit.area === nr);

/** The setpoint range the base gives for an area, or the usual one. */
export function rangeOf(area) {
  const { targetMin: min, targetMax: max } = area;
  if (Number.isFinite(min) && Number.isFinite(max) && min > 0 && max > min) {
    return { min, max };
  }
  return { ...DEFAULT_RANGE };
}

/**
 * Whether the readings of an area mean something: an area not set up reads
 * 0.0 everywhere, and an area whose room units all lost the radio link keeps
 * a stale temperature.
 */
export function areaReadable(base, area) {
  if (area.actual === null || (area.actual === 0 && !(area.targetMax > 0))) {
    return false;
  }
  const units = unitsOf(base, area.nr);
  return units.length === 0 || units.some((unit) => !unit.comError);
}

export function operatingState(base, area) {
  const asking = valvesOf(base, area.nr).some((control) => control.state > 0);
  if (!asking) {
    return OPERATING.IDLE;
  }
  return base.cooling ? OPERATING.COOLING : OPERATING.HEATING;
}

export const roomLabel = (area) => area.name || `Room ${area.nr}`;
export const baseLabel = (base) => (base.name === base.id ? `Alpha 2 ${base.id}` : base.name);

/**
 * The discovered device of a heating area.
 * @param {object} gladys
 * @param {object} base parsed static.xml (src/alpha2/client.js)
 * @param {object} area one of base.heatAreas
 * @param {{ language: string, host: string }} options
 */
export function buildRoomDevice(gladys, base, area, { language, host }) {
  const ids = roomIds(gladys, base.id, area.nr);
  const names = namesFor(language);
  const labels = MODE_LABELS[language] ?? MODE_LABELS.en;
  const range = rangeOf(area);
  const feature = (key, name, fields) => ({
    name,
    external_id: ids.feature(key),
    selector: ids.feature(key),
    has_feedback: false,
    read_only: true,
    ...fields,
  });
  const features = [
    feature(ROOM_KEYS.TEMPERATURE, names.temperature, {
      category: 'temperature-sensor',
      type: 'decimal',
      unit: 'celsius',
      min: SENSOR_RANGE.min,
      max: SENSOR_RANGE.max,
    }),
    feature(ROOM_KEYS.TARGET, names.target, {
      category: 'thermostat',
      type: 'target-temperature',
      unit: 'celsius',
      min: range.min,
      max: range.max,
      step: SETPOINT_STEP,
      read_only: false,
      has_feedback: true,
    }),
    feature(ROOM_KEYS.PRESET, names.preset, {
      category: 'thermostat',
      type: 'preset',
      min: 0,
      max: 5,
      read_only: false,
      has_feedback: true,
      supported_options: [
        { value: PRESET.SCHEDULE, label: labels.auto, sort_order: 0 },
        { value: PRESET.COMFORT, label: labels.day, sort_order: 1 },
        { value: PRESET.NIGHT, label: labels.night, sort_order: 2 },
      ],
    }),
    feature(ROOM_KEYS.OPERATING_STATE, names.operating, {
      category: 'thermostat',
      type: 'operating-state',
      min: 0,
      max: 2,
    }),
  ];
  for (const control of valvesOf(base, area.nr)) {
    features.push(
      feature(valveKey(control.nr), names.valve(control.nr), {
        category: 'input',
        type: 'binary',
        min: 0,
        max: 1,
      }),
    );
  }
  const units = unitsOf(base, area.nr);
  for (const unit of units) {
    features.push(
      feature(
        batteryKey(unit.nr),
        units.length > 1 ? `${names.battery} ${unit.nr}` : names.battery,
        { category: 'battery-low', type: 'binary', min: 0, max: 1 },
      ),
    );
  }
  return {
    name: `${roomLabel(area)} (Alpha 2)`,
    external_id: ids.device,
    selector: ids.device,
    model: 'Alpha 2',
    should_poll: false,
    params: [
      { name: 'BASE_ID', value: base.id },
      { name: 'HEATAREA_NR', value: String(area.nr) },
      ...(host ? [{ name: 'HOST', value: host }] : []),
    ],
    features,
  };
}

/** The discovered device of the base itself. */
export function buildBaseDevice(gladys, base, { language, host }) {
  const ids = baseIds(gladys, base.id);
  const names = namesFor(language);
  return {
    name: baseLabel(base),
    external_id: ids.device,
    selector: ids.device,
    model: base.type ? `Alpha 2 (${base.type})` : 'Alpha 2',
    should_poll: false,
    params: [{ name: 'BASE_ID', value: base.id }, ...(host ? [{ name: 'HOST', value: host }] : [])],
    features: [
      {
        name: names.alarm,
        external_id: ids.feature(BASE_KEYS.ALARM),
        selector: ids.feature(BASE_KEYS.ALARM),
        category: 'input',
        type: 'binary',
        min: 0,
        max: 1,
        read_only: true,
        has_feedback: false,
      },
      {
        name: names.alarms,
        external_id: ids.feature(BASE_KEYS.ALARMS),
        selector: ids.feature(BASE_KEYS.ALARMS),
        category: 'text',
        type: 'text',
        min: 0,
        max: 0,
        read_only: true,
        has_feedback: false,
      },
    ],
  };
}

const state = (id, value) => ({ device_feature_external_id: id, state: value });

/** The states of a heating area. Readings that mean nothing are left out. */
export function roomStates(gladys, base, area) {
  const ids = roomIds(gladys, base.id, area.nr);
  const states = [];
  if (areaReadable(base, area)) {
    states.push(state(ids.feature(ROOM_KEYS.TEMPERATURE), area.actual));
    if (area.target !== null && area.target > 0) {
      states.push(state(ids.feature(ROOM_KEYS.TARGET), area.target));
    }
  }
  const preset = modeToPreset(area.mode);
  if (preset !== undefined) {
    states.push(state(ids.feature(ROOM_KEYS.PRESET), preset));
  }
  states.push(state(ids.feature(ROOM_KEYS.OPERATING_STATE), operatingState(base, area)));
  for (const control of valvesOf(base, area.nr)) {
    if (control.actor !== null) {
      states.push(state(ids.feature(valveKey(control.nr)), control.actor ? 1 : 0));
    }
  }
  for (const unit of unitsOf(base, area.nr)) {
    // A unit out of radio range reports 0 ("empty"): nothing known then.
    if (!unit.comError && [0, 1, 2].includes(unit.battery)) {
      states.push(state(ids.feature(batteryKey(unit.nr)), unit.battery < 2 ? 1 : 0));
    }
  }
  return states;
}
