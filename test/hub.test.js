// -----------------------------------------------------------------------------
// The integration end to end, against the fake Alpha 2 base and the SDK's fake
// Gladys: devices, states, alarms and their trigger, outage, commands, manifest
// actions, scene actions.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASE_KEYS, PRESET, ROOM_KEYS, batteryKey, valveKey } from '../src/devices.js';
import { CONNECTION_TEXT } from '../src/texts.js';
import { FakeBase, createWorld, createdWorld } from './helpers/world.js';

const lastPost = (world) =>
  world.base.requests.filter((request) => request.method === 'POST').at(-1);

test('devices: one per room and one for the base, named after the rooms', async (t) => {
  const world = await createWorld();
  t.after(() => world.close());
  const names = world.fake.discoveredDevices.map((device) => device.name);
  assert.deepEqual(names, [
    'Alpha 2 EZR012345',
    'Wohnzimmer (Alpha 2)',
    'Schlafzimmer (Alpha 2)',
    'Bad (Alpha 2)',
    'Kind (Alpha 2)',
    'Gast (Alpha 2)',
    'Büro (Alpha 2)',
  ]);
  const living = world.device(world.room(1).device);
  assert.ok(
    living.features.every((feature) => feature.external_id.startsWith(world.room(1).device)),
  );
  const target = living.features.find(
    (feature) => feature.external_id === world.room(1).feature(ROOM_KEYS.TARGET),
  );
  assert.deepEqual([target.min, target.max, target.step, target.read_only], [5, 30, 0.2, false]);
  // Three valves on area 1, one room unit.
  assert.deepEqual(
    living.features
      .filter((feature) => feature.category === 'input')
      .map((feature) => feature.name),
    ['Valve 1', 'Valve 2', 'Valve 3'],
  );
  // An area not set up (0.0 range): the usual range.
  const child = world.device(world.room(6).device);
  const childTarget = child.features.find((feature) => feature.type === 'target-temperature');
  assert.deepEqual([childTarget.min, childTarget.max], [5, 30]);
  assert.ok(world.fake.discoveredDevices.every((device) => device.should_poll === false));
});

test('states: temperatures, setpoints, modes, heating, valves, batteries, alarms', async (t) => {
  const world = await createdWorld(t);
  const room = world.room(1);
  assert.equal(world.state(room.feature(ROOM_KEYS.TEMPERATURE)), 19.4);
  assert.equal(world.state(room.feature(ROOM_KEYS.TARGET)), 20.4);
  assert.equal(world.state(room.feature(ROOM_KEYS.PRESET)), PRESET.COMFORT, 'day');
  assert.equal(world.state(room.feature(ROOM_KEYS.OPERATING_STATE)), 1, 'heating');
  assert.equal(world.state(room.feature(valveKey(1))), 0);
  assert.equal(world.state(room.feature(batteryKey(5))), 0);
  assert.equal(world.state(world.room(5).feature(ROOM_KEYS.PRESET)), PRESET.SCHEDULE, 'auto');
  assert.equal(world.state(world.room(5).feature(ROOM_KEYS.OPERATING_STATE)), 0, 'idle');
  assert.equal(world.state(world.room(7).feature(valveKey(7))), 1, 'valve open');
  // Area 6: its room unit lost the radio link, the readings are 0.0: none published.
  assert.equal(world.state(world.room(6).feature(ROOM_KEYS.TEMPERATURE)), undefined);
  assert.equal(world.state(world.room(6).feature(ROOM_KEYS.TARGET)), undefined);
  assert.equal(world.state(world.room(6).feature(batteryKey(3))), undefined);
  // The base: one alarm, already there at start: shown, not fired.
  assert.equal(world.state(world.baseIds().feature(BASE_KEYS.ALARM)), 1);
  assert.equal(
    world.state(world.baseIds().feature(BASE_KEYS.ALARMS)),
    'Kind: room unit 3 not answering',
  );
  assert.deepEqual(world.fake.sceneEvents, []);
});

test('states: only the changes are published, everything again on device creation', async (t) => {
  const world = await createdWorld(t);
  const before = world.fake.states.length;
  await world.hub.refresh();
  assert.equal(world.fake.states.length, before, 'nothing changed, nothing sent');
  world.base.set('T_ACTUAL', '19.8', 1);
  await world.hub.refresh();
  assert.deepEqual(
    world.fake.states.slice(before).map((state) => state.state),
    [19.8],
  );
  const device = world.device(world.room(1).device);
  const count = world.fake.states.length;
  await world.fake.deviceCreated(device);
  await world.hub.idle();
  assert.ok(world.fake.states.length - count >= device.features.length, 'all the room again');
  assert.ok(world.fake.widgetRefreshes.includes('overview'));
});

test('alarms: a new one fires the trigger once, with the room and a message', async (t) => {
  const world = await createdWorld(t, { config: { language: 'fr' } });
  world.base.setIn('IODEVICE', 6, 'BATTERY', '1');
  await world.hub.refresh();
  await world.hub.refresh();
  assert.equal(world.fake.sceneEvents.length, 1);
  assert.deepEqual(world.fake.sceneEvents[0], {
    key: 'alarm_raised',
    data: {
      device: world.room(4).device,
      kind: 'battery',
      room: 'Schlafzimmer (Alpha 2)',
      message: 'Schlafzimmer (Alpha 2) : pile du thermostat 6 faible',
    },
  });
  assert.match(
    world.state(world.baseIds().feature(BASE_KEYS.ALARMS)),
    /pile du thermostat 6 faible/,
  );
  assert.equal(world.state(world.room(4).feature(batteryKey(6))), 1);
  // Over, then back: fired again.
  world.base.setIn('IODEVICE', 6, 'BATTERY', '2');
  await world.hub.refresh();
  world.base.setIn('IODEVICE', 6, 'BATTERY', '0');
  await world.hub.refresh();
  assert.equal(world.fake.sceneEvents.length, 2);
  assert.match(world.fake.sceneEvents[1].data.message, /vide/);
  // An error counted by the base: on the base device.
  world.base.set('ERRORCOUNT', '2');
  await world.hub.refresh();
  assert.equal(world.fake.sceneEvents[2].data.kind, 'base_error');
  assert.equal(world.fake.sceneEvents[2].data.device, world.baseIds().device);
});

test('outage: three failed reads make the base gone, once; it comes back', async (t) => {
  const world = await createdWorld(t);
  world.base.online = false;
  for (let read = 0; read < 2; read += 1) {
    await world.hub.refresh();
  }
  assert.equal(world.fake.connectionStatus.connected, true, 'not after two failed reads');
  for (let read = 0; read < 3; read += 1) {
    await world.hub.refresh();
  }
  await world.hub.idle();
  assert.deepEqual(world.fake.connectionStatus, {
    connected: false,
    message: CONNECTION_TEXT.noAnswer,
  });
  const fired = world.fake.sceneEvents.filter((event) => event.data.kind === 'unreachable');
  assert.equal(fired.length, 1);
  assert.equal(fired[0].data.device, world.baseIds().device);
  assert.equal(world.state(world.baseIds().feature(BASE_KEYS.ALARM)), 1);
  world.base.online = true;
  await world.hub.refresh();
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  assert.equal(
    world.state(world.baseIds().feature(BASE_KEYS.ALARMS)),
    'Kind: room unit 3 not answering',
  );
});

test('configuration: no address, an invalid one, another base', async (t) => {
  const empty = await createWorld({ base: null });
  t.after(() => empty.close());
  assert.deepEqual(empty.fake.connectionStatus, {
    connected: false,
    message: CONNECTION_TEXT.noHost,
  });
  assert.deepEqual(empty.fake.discoveredDevices, []);
  await empty.fake.configUpdated({ host: 'http://300.0.0.1', language: 'en' });
  assert.deepEqual(empty.fake.connectionStatus, {
    connected: false,
    message: CONNECTION_TEXT.invalidHost,
  });
  const other = await new FakeBase('one-room').start();
  t.after(() => other.stop());
  await empty.fake.configUpdated({ host: other.address, language: 'en' });
  assert.deepEqual(empty.fake.connectionStatus, { connected: true });
  assert.deepEqual(
    empty.fake.discoveredDevices.map((device) => device.name),
    ['Alpha 2 Alpha2Test', 'Büro (Alpha 2)'],
  );
});

test('commands: the setpoint of a room in day mode changes the day setpoint with it', async (t) => {
  const world = await createdWorld(t);
  const device = world.device(world.room(1).device);
  const ack = await world.fake.setValue(
    device,
    { external_id: world.room(1).feature(ROOM_KEYS.TARGET) },
    21.3,
  );
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  assert.match(
    lastPost(world).body,
    /<HEATAREA nr="1"><T_TARGET>21.3<\/T_TARGET><T_HEAT_DAY>21.3<\/T_HEAT_DAY><\/HEATAREA>/,
  );
  assert.equal(world.base.value('T_HEAT_DAY', 1), '21.3');
  assert.equal(world.state(world.room(1).feature(ROOM_KEYS.TARGET)), 21.3);
  // In auto: only the current setpoint (until the next switch of the program).
  const bath = world.device(world.room(5).device);
  await world.fake.setValue(bath, { external_id: world.room(5).feature(ROOM_KEYS.TARGET) }, 22);
  assert.match(lastPost(world).body, /<HEATAREA nr="5"><T_TARGET>22.0<\/T_TARGET><\/HEATAREA>/);
});

test('commands: the mode of a room, and the setpoint of the new mode', async (t) => {
  const world = await createdWorld(t);
  const device = world.device(world.room(1).device);
  const ack = await world.fake.setValue(
    device,
    { external_id: world.room(1).feature(ROOM_KEYS.PRESET) },
    PRESET.NIGHT,
  );
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  assert.match(
    lastPost(world).body,
    /<HEATAREA nr="1"><HEATAREA_MODE>2<\/HEATAREA_MODE><\/HEATAREA>/,
  );
  assert.equal(world.state(world.room(1).feature(ROOM_KEYS.PRESET)), PRESET.NIGHT);
  assert.equal(world.state(world.room(1).feature(ROOM_KEYS.TARGET)), 18, 'T_HEAT_NIGHT');
  const refused = await world.fake.setValue(
    device,
    { external_id: world.room(1).feature(ROOM_KEYS.PRESET) },
    2,
  );
  assert.equal(refused.success, false, 'away is not an Alpha 2 mode');
  assert.equal(refused.error.fr, 'Valeur refusée.');
});

test('commands: refused while control is off, out of range, or the base gone', async (t) => {
  const world = await createdWorld(t, { config: { allow_control: false } });
  const device = world.device(world.room(1).device);
  const feature = { external_id: world.room(1).feature(ROOM_KEYS.TARGET) };
  const posts = () => world.base.requests.filter((request) => request.method === 'POST').length;
  let ack = await world.fake.setValue(device, feature, 21);
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /Le pilotage est désactivé/);
  assert.equal(posts(), 0);
  await world.fake.configUpdated({ host: world.base.address, allow_control: true, language: 'en' });
  ack = await world.fake.setValue(device, feature, 35);
  assert.equal(ack.success, false);
  assert.equal(ack.error.fr, 'Consigne hors limites : 5 à 30 °C.');
  world.base.online = false;
  ack = await world.fake.setValue(device, feature, 21);
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /ne répond pas/);
  // The real value is put back on the screen of the user.
  assert.equal(world.state(feature.external_id), 20.4);
});

test('action "check": the base, its rooms and alarms; red when nothing answers', async (t) => {
  const world = await createdWorld(t, { config: { allow_control: false } });
  const ack = await world.fake.action('check');
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  assert.match(
    ack.data.message.fr,
    /Alpha 2 EZR012345 répond à l'adresse 127\.0\.0\.1:\d+ : 6 pièce\(s\)/,
  );
  assert.match(ack.data.message.en, /Kind: room unit 3 not answering\. Control off/);
  world.base.online = false;
  const failed = await world.fake.action('check');
  assert.equal(failed.success, false);
  assert.match(failed.error.fr, /Aucune base Alpha 2 ne répond/);
});

test('action and scene action "sync_time": the clock of Gladys, red when it fails', async (t) => {
  const world = await createdWorld(t);
  const ack = await world.fake.action('sync_time');
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  assert.match(world.base.value('DATETIME'), /^2026-01-15T\d\d:00:00$/);
  assert.match(ack.data.message.fr, /^Horloge de la base réglée sur 2026-01-15 \d\d:00:00\.$/);
  assert.equal((await world.fake.sceneAction('sync_time')).success, true);
  world.base.online = false;
  const failed = await world.fake.sceneAction('sync_time');
  assert.equal(failed.success, false);
  assert.match(failed.error.fr, /ne répond pas/);
});

test('scene action "set_all_rooms_mode": every room in one step', async (t) => {
  const world = await createdWorld(t);
  const ack = await world.fake.sceneAction('set_all_rooms_mode', { mode: 'night' });
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  assert.deepEqual(ack.data.outputs, { rooms: 6 });
  for (const nr of [1, 4, 5, 6, 7, 8]) {
    assert.equal(world.base.value('HEATAREA_MODE', nr), '2', `area ${nr}`);
  }
  assert.equal(world.state(world.room(8).feature(ROOM_KEYS.PRESET)), PRESET.NIGHT);
  const wrong = await world.fake.sceneAction('set_all_rooms_mode', { mode: 'party' });
  assert.equal(wrong.success, false);
  assert.equal(wrong.error.fr, 'Valeur refusée.');
  await world.fake.configUpdated({ host: world.base.address, allow_control: false });
  const off = await world.fake.sceneAction('set_all_rooms_mode', { mode: 'auto' });
  assert.equal(off.success, false);
  assert.match(off.error.de, /Die Steuerung ist aus/);
});

test('commands: never sent after the 5 s Gladys waits, even behind a slow read', async (t) => {
  const world = await createdWorld(t, { timings: { commandBudgetMs: 300 } });
  const device = world.device(world.room(1).device);
  world.base.delayMs = 400;
  const read = world.hub.refresh();
  const ack = await world.fake.setValue(
    device,
    { external_id: world.room(1).feature(ROOM_KEYS.TARGET) },
    22,
  );
  await read;
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /does not answer/);
  world.base.delayMs = 0;
  await world.hub.refresh();
  assert.equal(world.base.requests.filter((request) => request.method === 'POST').length, 0);
  assert.equal(world.base.value('T_TARGET', 1), '20.4');
});

test('commands: the value refused while control is off is put back on screen', async (t) => {
  const world = await createdWorld(t, { config: { allow_control: false } });
  const device = world.device(world.room(1).device);
  const feature = world.room(1).feature(ROOM_KEYS.TARGET);
  const before = world.fake.states.length;
  const ack = await world.fake.setValue(device, { external_id: feature }, 25);
  assert.equal(ack.success, false);
  assert.ok(
    world.fake.states
      .slice(before)
      .some((state) => state.device_feature_external_id === feature && state.state === 20.4),
  );
});

test('reconnection: the connection status is sent again (Gladys keeps it in memory)', async (t) => {
  const world = await createWorld({ base: null });
  t.after(() => world.close());
  const count = world.fake.connectionStatuses.length;
  await world.hub.reconfigure(world.hub.config);
  assert.equal(world.fake.connectionStatuses.length, count + 1);
  assert.deepEqual(world.fake.connectionStatus, {
    connected: false,
    message: CONNECTION_TEXT.noHost,
  });
});

test('configuration: a new address during a slow read of the old one is read at once', async (t) => {
  const world = await createdWorld(t);
  const other = await new FakeBase('one-room').start();
  t.after(() => other.stop());
  world.base.delayMs = 200;
  const read = world.hub.refresh();
  await world.fake.configUpdated({ host: other.address, language: 'en' });
  await read;
  assert.ok(other.requests.length > 0, 'the new base was read');
  assert.equal(world.hub.base.id, 'Alpha2Test');
});

test('alarms: a weak battery losing the radio link is not fired again on its return', async (t) => {
  const world = await createdWorld(t);
  world.base.setIn('IODEVICE', 6, 'BATTERY', '1');
  await world.hub.refresh();
  world.base.setIn('IODEVICE', 6, 'IODEVICE_COMERROR', '1');
  await world.hub.refresh();
  world.base.setIn('IODEVICE', 6, 'IODEVICE_COMERROR', '0');
  await world.hub.refresh();
  assert.deepEqual(
    world.fake.sceneEvents.map((event) => event.data.kind),
    ['battery', 'room_unit'],
  );
});
