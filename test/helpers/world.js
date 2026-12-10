// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys and a fake Alpha 2 base served
// over real HTTP on 127.0.0.1, with the integration wired on top through
// registerHandlers. No timer runs unless asked: the tests read the base with
// `world.hub.refresh()`.
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { roomIds, baseIds } from '../../src/devices.js';
import { FakeBase, FIXTURE_NAMES } from './fakeBase.js';

// The integration logs the base it finds; keep the test output readable.
process.env.LOG_LEVEL ??= 'silent';

// Fast: a base that does not answer fails at once, without the retry delay.
export const FAST_CLIENT = { timeoutMs: 500, retryDelayMs: 0 };

/** A settable clock. */
export function createClock(start = Date.UTC(2026, 0, 15, 12)) {
  let now = start;
  const clock = () => now;
  clock.advance = (ms) => {
    now += ms;
  };
  return clock;
}

/**
 * @param {object} [options]
 * @param {string} [options.fixture] fake base fixture (six-rooms, one-room)
 * @param {FakeBase|null} [options.base] a started fake base (null: none)
 * @param {object} [options.config] raw integration config (host defaults to the fake base)
 */
export async function createWorld({
  fixture = 'six-rooms',
  base,
  config = {},
  created = [],
  connect = true,
  timings = {},
  timers = false,
  clock = createClock(),
} = {}) {
  const fake = base === undefined ? await new FakeBase(fixture).start() : base;
  const gladys = createFakeGladys({
    config: { language: 'en', allow_control: true, host: fake ? fake.address : '', ...config },
    devices: created,
  });
  const app = registerHandlers(gladys, {
    timers,
    timings,
    clientTimings: FAST_CLIENT,
    now: clock,
  });
  const world = { gladys, fake: gladys.fake, app, hub: app.hub, base: fake, clock };
  world.close = async () => {
    await app.stop();
    await fake?.stop();
  };
  if (connect) {
    await gladys.connect();
    await app.ready;
    await app.hub.idle();
  }
  world.room = (nr) => roomIds(gladys, fake.id, nr);
  world.baseIds = () => baseIds(gladys, fake.id);
  world.device = (externalId) =>
    world.fake.discoveredDevices.find((device) => device.external_id === externalId);
  world.state = (featureId) => world.fake.lastState(featureId);
  return world;
}

/** Add every discovered device in Gladys, as the user would. */
export async function createAll(world) {
  for (const device of world.fake.discoveredDevices) {
    await world.fake.deviceCreated(device);
  }
  await world.hub.idle();
}

/** A world whose devices are created, closed at the end of the test. */
export async function createdWorld(t, options) {
  const world = await createWorld(options);
  t.after(() => world.close());
  await createAll(world);
  return world;
}

export { FakeBase, FIXTURE_NAMES };
