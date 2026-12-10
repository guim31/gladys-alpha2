// -----------------------------------------------------------------------------
// The client of the Alpha 2 base and its XML reader, on the real documents of
// the moehlenhoff-alpha2 library (test/fixtures/alpha2), against the fake
// base served over HTTP. Also the address field.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Alpha2Client,
  Alpha2InvalidResponse,
  Alpha2Unreachable,
  heatAreaCommand,
  parseStatic,
} from '../src/alpha2/client.js';
import { XmlError, decodeEntities, parseXml } from '../src/alpha2/xml.js';
import { normalizeConfig, parseHost } from '../src/config.js';
import { FakeBase, loadFixture } from './helpers/fakeBase.js';
import { FAST_CLIENT } from './helpers/world.js';

test('a base with six rooms: areas, heat controls and room units, as the library reads them', () => {
  const base = parseStatic(loadFixture('six-rooms'));
  assert.equal(base.id, 'EZR012345');
  assert.equal(base.name, 'EZR012345');
  assert.equal(base.cooling, false);
  assert.equal(base.errorCount, 0);
  assert.equal(base.firmware, '01.92 / 01.83');
  // Same counts as the tests of the library: 6 areas, 12 heat controls, 6 units.
  assert.equal(base.heatAreas.length, 6);
  assert.equal(base.heatControls.length, 12);
  assert.equal(base.ioDevices.length, 6);
  const living = base.heatAreas[0];
  assert.deepEqual(
    {
      nr: living.nr,
      name: living.name,
      mode: living.mode,
      actual: living.actual,
      target: living.target,
    },
    { nr: 1, name: 'Wohnzimmer', mode: 1, actual: 19.4, target: 20.4 },
  );
  assert.equal(base.heatAreas.find((area) => area.nr === 8).name, 'Büro');
  // The heat controls of area 1 (library test: 1, 2 and 3), the one in no area.
  assert.deepEqual(
    base.heatControls.filter((control) => control.area === 1).map((control) => control.nr),
    [1, 2, 3],
  );
  assert.equal(base.heatControls[8].inUse, false);
  assert.equal(base.heatControls[0].actorPercent, null, 'no ACTOR_PERCENT on this firmware');
  // Room units and their areas (library test: 1 → 7, 2 → 5, 3 → 6…).
  assert.deepEqual(
    base.ioDevices.map((unit) => [unit.nr, unit.area]),
    [
      [1, 7],
      [2, 5],
      [3, 6],
      [4, 8],
      [5, 1],
      [6, 4],
    ],
  );
  // Unit 3 sits after the "XML-BUF: Out of Memory!" comments: still read.
  const lost = base.ioDevices[2];
  assert.equal(lost.comError, true);
  assert.equal(lost.battery, 0);
});

test('a base with one room and a recent firmware (valve opening in percent)', () => {
  const base = parseStatic(loadFixture('one-room'));
  assert.equal(base.id, 'Alpha2Test');
  assert.equal(base.heatAreas.length, 1);
  assert.equal(base.heatControls.length, 12);
  assert.equal(base.ioDevices.length, 1);
  assert.equal(base.heatControls[0].actorPercent, 28);
  assert.equal(base.heatAreas[0].name, 'Büro');
});

test('the XML reader: entities, self-closing tags, comments, broken documents', () => {
  assert.equal(
    decodeEntities('a &amp; b &lt;c&gt; &#233;&#xE9; &unknown;'),
    'a & b <c> éé &unknown;',
  );
  const root = parseXml('<?xml version="1.0"?><A><B nr="2">x &amp; y</B><C/><!-- note --></A>');
  assert.equal(root.name, 'A');
  assert.deepEqual(
    root.children.map((node) => [node.name, node.text, node.attributes]),
    [
      ['B', 'x & y', { nr: '2' }],
      ['C', '', {}],
    ],
  );
  assert.throws(() => parseXml('<A><B></A>'), XmlError);
  assert.throws(() => parseXml('<A>'), XmlError);
  assert.throws(() => parseXml(''), XmlError);
  assert.throws(() => parseStatic('<html><body>Router login</body></html>'), Alpha2InvalidResponse);
  assert.throws(() => parseStatic('not xml <'), Alpha2InvalidResponse);
});

test('a command is the XML the library sends', () => {
  assert.equal(
    heatAreaCommand(4, { T_TARGET: '21.0', T_HEAT_DAY: '21.0' }),
    '<HEATAREA nr="4"><T_TARGET>21.0</T_TARGET><T_HEAT_DAY>21.0</T_HEAT_DAY></HEATAREA>',
  );
});

test('the client reads the base over HTTP and posts the changes', async (t) => {
  const fake = await new FakeBase().start();
  t.after(() => fake.stop());
  const client = new Alpha2Client({ baseUrl: `http://${fake.address}`, timings: FAST_CLIENT });
  const base = await client.readStatic();
  assert.equal(base.heatAreas.length, 6);
  await client.setHeatArea(base.id, 5, { T_TARGET: '21.4' });
  const post = fake.requests.at(-1);
  assert.equal(post.method, 'POST');
  assert.equal(post.path, '/data/changes.xml');
  assert.equal(post.type, 'application/octet-stream');
  assert.equal(
    post.body,
    '<?xml version="1.0" encoding="UTF-8"?>\n<Devices><Device><ID>EZR012345</ID><HEATAREA nr="5"><T_TARGET>21.4</T_TARGET></HEATAREA></Device></Devices>',
  );
  assert.equal(fake.value('T_TARGET', 5), '21.4');
});

test('the client tries a failed request once more, then says the base is unreachable', async (t) => {
  const fake = await new FakeBase().start();
  t.after(() => fake.stop());
  const client = new Alpha2Client({ baseUrl: `http://${fake.address}`, timings: FAST_CLIENT });
  fake.failNext = 1;
  assert.equal((await client.readStatic()).id, 'EZR012345');
  fake.failNext = 2;
  await assert.rejects(client.readStatic(), Alpha2Unreachable);
  fake.online = false;
  await assert.rejects(client.readStatic(), Alpha2Unreachable);
  const slow = new Alpha2Client({
    baseUrl: `http://${fake.address}`,
    timings: { timeoutMs: 50, retryDelayMs: 0 },
  });
  fake.online = true;
  fake.delayMs = 200;
  await assert.rejects(slow.readStatic(), /No answer within 50 ms/);
});

test('the address of the base: IP, host name, port, pasted URL; nothing else', () => {
  assert.deepEqual(parseHost('192.168.1.20'), {
    baseUrl: 'http://192.168.1.20',
    host: '192.168.1.20',
    invalid: false,
  });
  assert.equal(
    parseHost(' http://192.168.001.020/data/static.xml ').baseUrl,
    'http://192.168.1.20',
  );
  assert.equal(parseHost('https://alpha2.lan').baseUrl, 'http://alpha2.lan');
  assert.equal(parseHost('EZR012345.local:8080').baseUrl, 'http://ezr012345.local:8080');
  assert.deepEqual(parseHost(''), { baseUrl: null, host: null, invalid: false });
  for (const bad of ['300.1.1.1', '1.2.3', 'a b', 'host:99999', 'user@host', '-bad.lan']) {
    assert.equal(parseHost(bad).invalid, true, bad);
  }
  const config = normalizeConfig({ host: '192.0.2.50', poll_interval: '45', language: 'xx' });
  assert.equal(config.pollSeconds, 60);
  assert.equal(config.language, 'fr');
  assert.equal(config.allowControl, false);
  assert.equal(normalizeConfig({ allow_control: 'true' }).allowControl, true);
});
