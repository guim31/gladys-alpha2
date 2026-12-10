// -----------------------------------------------------------------------------
// A fake Alpha 2 base: the local HTTP API served on 127.0.0.1 from the real
// static.xml documents published by the moehlenhoff-alpha2 library
// (test/fixtures/alpha2, addresses and codes anonymized), with the habits of
// the real one:
//   - GET /data/static.xml gives the whole document;
//   - POST /data/changes.xml `<Devices><Device><ID>…</ID>…</Device></Devices>`
//     changes the HEATAREA elements, DATETIME; a command for another ID is
//     ignored; a new HEATAREA_MODE applies the setpoint of that mode;
//   - offline: the connection is dropped; `failNext`: HTTP 500.
// Also used by tools/fake-alpha2.mjs for the test of the Docker image.
// Edits work on the text, without the XML reader of the integration: the
// tests do not check the code with itself.
// -----------------------------------------------------------------------------

import http from 'node:http';
import { readFileSync } from 'node:fs';

const FIXTURES = new URL('../fixtures/alpha2/', import.meta.url);
export const FIXTURE_NAMES = ['six-rooms', 'one-room'];

export const loadFixture = (name) => readFileSync(new URL(`${name}.xml`, FIXTURES), 'utf8');

const areaBlock = /(<HEATAREA nr="(\d+)">)([\s\S]*?)(<\/HEATAREA>)/g;

export class FakeBase {
  constructor(fixture = 'six-rooms') {
    this.fixture = fixture;
    this.xml = loadFixture(fixture);
    this.online = true;
    this.failNext = 0;
    this.delayMs = 0;
    /** @type {Array<{ method: string, path: string, body: string|null, type?: string }>} */
    this.requests = [];
    this.server = null;
    this.sockets = new Set();
  }

  get id() {
    return this.xml.match(/<ID>([^<]*)<\/ID>/)[1];
  }

  get address() {
    return `${this.host}:${this.port}`;
  }

  async start(port = 0, host = '127.0.0.1') {
    this.server = http.createServer((req, res) => this.handle(req, res));
    this.server.on('connection', (socket) => {
      this.sockets.add(socket);
      socket.on('close', () => this.sockets.delete(socket));
    });
    await new Promise((resolve) => this.server.listen(port, host, resolve));
    this.host = host;
    this.port = this.server.address().port;
    return this;
  }

  async stop() {
    for (const socket of this.sockets) {
      socket.destroy();
    }
    await new Promise((resolve) => this.server.close(resolve));
  }

  /** The text of a leaf element of the base (first match), or of an area. */
  value(name, areaNr) {
    const scope = areaNr === undefined ? this.xml : this.area(areaNr);
    return scope.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1];
  }

  area(nr) {
    for (const match of this.xml.matchAll(areaBlock)) {
      if (Number(match[2]) === nr) {
        return match[3];
      }
    }
    return '';
  }

  /** Sets a leaf element, of an area (`areaNr`) or the first of the document. */
  set(name, text, areaNr) {
    const element = new RegExp(`<${name}>[^<]*</${name}>`);
    if (areaNr === undefined) {
      this.xml = this.xml.replace(element, `<${name}>${text}</${name}>`);
      return;
    }
    this.xml = this.xml.replace(areaBlock, (all, open, nr, body, close) =>
      Number(nr) === areaNr
        ? `${open}${body.replace(element, `<${name}>${text}</${name}>`)}${close}`
        : all,
    );
  }

  /** Sets a leaf of the n-th element `block` (HEATCTRL, IODEVICE) numbered `nr`. */
  setIn(block, nr, name, text) {
    const pattern = new RegExp(`(<${block} nr="${nr}">)([\\s\\S]*?)(</${block}>)`);
    this.xml = this.xml.replace(
      pattern,
      (all, open, body, close) =>
        `${open}${body.replace(new RegExp(`<${name}>[^<]*</${name}>`), `<${name}>${text}</${name}>`)}${close}`,
    );
  }

  handle(req, res) {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      this.requests.push({
        method: req.method,
        path: req.url,
        body: body || null,
        type: req.headers['content-type'],
      });
      if (!this.online) {
        req.socket.destroy();
        return;
      }
      setTimeout(() => this.answer(req, res, body), this.delayMs);
    });
  }

  answer(req, res, body) {
    if (this.failNext > 0) {
      this.failNext -= 1;
      res.writeHead(500).end();
      return;
    }
    if (req.method === 'GET' && req.url === '/data/static.xml') {
      res.writeHead(200, { 'Content-Type': 'text/xml' }).end(this.xml);
      return;
    }
    if (req.method === 'POST' && req.url === '/data/changes.xml') {
      this.apply(body);
      res.writeHead(200, { 'Content-Type': 'text/xml' }).end(this.xml);
      return;
    }
    res.writeHead(404).end();
  }

  apply(body) {
    const id = body.match(/<Device><ID>([^<]*)<\/ID>/)?.[1];
    if (id !== this.id) {
      return;
    }
    const cooling = this.value('COOLING') === '1';
    for (const match of body.matchAll(/<HEATAREA nr="(\d+)">([\s\S]*?)<\/HEATAREA>/g)) {
      const nr = Number(match[1]);
      for (const [, name, text] of match[2].matchAll(/<(\w+)>([^<]*)<\/\1>/g)) {
        this.set(name, text, nr);
        if (name === 'HEATAREA_MODE' && text !== '0') {
          const source = `T_${cooling ? 'COOL' : 'HEAT'}_${text === '1' ? 'DAY' : 'NIGHT'}`;
          this.set('T_TARGET', this.value(source, nr), nr);
        }
      }
    }
    const datetime = body.match(/<DATETIME>([^<]*)<\/DATETIME>/)?.[1];
    if (datetime) {
      this.set('DATETIME', datetime);
    }
  }
}
