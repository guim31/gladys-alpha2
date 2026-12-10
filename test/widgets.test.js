// -----------------------------------------------------------------------------
// The `overview` widget: content valid for the core (validateWidgetContent and
// the budget), the names given in Gladys, the alarms, the buttons and their
// action.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createWorld, createdWorld } from './helpers/world.js';

const content = async (world, options = {}) => {
  const ack = await world.fake.widgetGet('overview', options);
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  assert.deepEqual(validateWidgetContent(ack.data.content), []);
  const { components } = ack.data.content;
  assert.ok(components.length <= 8, 'budget: 8 components');
  assert.ok(components.filter((c) => c.type === 'text').length <= 2, 'budget: 2 texts');
  assert.ok(components.filter((c) => c.type === 'button').length <= 4, 'budget: 4 buttons');
  return components;
};

test('widget: every room, temperature → setpoint, mode, heating color, alarms', async (t) => {
  const world = await createdWorld(t);
  const components = await content(world, { language: 'fr' });
  assert.deepEqual(components[0], { type: 'text', variant: 'caption', text: 'Alpha 2 EZR012345' });
  const status = components.find((c) => c.type === 'status');
  assert.equal(status.items.length, 6);
  assert.deepEqual(status.items[0], {
    label: 'Wohnzimmer (Alpha 2)',
    icon: 'thermometer',
    value: '19,4 °C → 20,4 °C · Jour',
    color: 'warning',
  });
  assert.equal(status.items[2].value, '20,8 °C → 18,0 °C', 'auto: no mode shown');
  assert.equal(status.items[2].color, 'neutral', 'idle');
  assert.equal(status.items[3].value, '—', 'no reading for the area without its room unit');
  const alarm = components.find((c) => c.type === 'text' && c.variant === 'body');
  assert.match(alarm.text, /Kind : le thermostat d'ambiance 3 ne répond plus/);
  // Hidden by its setting; no buttons by default.
  const hidden = await content(world, { settings: { show_alarms: false } });
  assert.equal(hidden.filter((c) => c.variant === 'body').length, 0);
  assert.equal(hidden.filter((c) => c.type === 'button').length, 0);
});

test('widget: the name given in Gladys, and the base gone', async (t) => {
  const world = await createdWorld(t);
  const renamed = world.gladys.devices.find(
    (device) => device.external_id === world.room(1).device,
  );
  renamed.name = 'Salon';
  let status = (await content(world)).find((c) => c.type === 'status');
  assert.equal(status.items[0].label, 'Salon');
  world.base.online = false;
  for (let read = 0; read < 3; read += 1) {
    await world.hub.refresh();
  }
  const components = await content(world);
  assert.equal(components[0].text, 'Alpha 2 EZR012345 · not answering');
  status = components.find((c) => c.type === 'status');
  assert.ok(status.items.every((item) => item.value === '—' || item.value.startsWith('— ·')));
});

test('widget: no address, or nothing read yet: a message', async (t) => {
  const world = await createWorld({ base: null });
  t.after(() => world.close());
  const components = await content(world, { language: 'de' });
  assert.equal(components[0].text, 'Gib die Adresse der Alpha-2-Basis in der Integration ein.');
});

test('widget buttons: every room in auto, day or night, when control is allowed', async (t) => {
  const world = await createdWorld(t);
  const components = await content(world, { settings: { show_mode_buttons: true } });
  const buttons = components.filter((c) => c.type === 'button');
  assert.deepEqual(
    buttons.map((button) => [button.label, button.action.key]),
    [
      ['All: Auto', 'all_auto'],
      ['All: Day', 'all_day'],
      ['All: Night', 'all_night'],
    ],
  );
  const ack = await world.fake.widgetAction(
    'overview',
    'all_day',
    {},
    {
      settings: { show_mode_buttons: true },
    },
  );
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  assert.equal(ack.data.message.fr, '6 pièce(s) en mode Jour.');
  const after = await content(world, { settings: { show_mode_buttons: true } });
  assert.equal(after.find((c) => c.action?.key === 'all_day').icon, 'check-circle');
  const wrong = await world.fake.widgetAction('overview', 'all_party', {});
  assert.equal(wrong.success, false);
  assert.equal(wrong.error.fr, 'Valeur refusée.');
  await world.fake.configUpdated({ host: world.base.address, allow_control: false });
  const off = await content(world, { settings: { show_mode_buttons: true } });
  assert.equal(off.filter((c) => c.type === 'button').length, 0);
});
