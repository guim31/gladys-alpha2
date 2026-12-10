// -----------------------------------------------------------------------------
// A fake Alpha 2 base on the network, for manual tests and for the test of the
// Docker image: `node tools/fake-alpha2.mjs [fixture] [port] [host]`
// (fixtures: six-rooms, one-room; port 80 by default; host 0.0.0.0).
// Every request is printed, so a test can see what the integration sent.
// -----------------------------------------------------------------------------

import { FakeBase } from '../test/helpers/fakeBase.js';

const [fixture = 'six-rooms', port = '80', host = '0.0.0.0'] = process.argv.slice(2);
const base = new FakeBase(fixture);
const answer = base.answer.bind(base);
base.answer = (req, res, body) => {
  res.on('finish', () =>
    console.log(`${req.method} ${req.url}${body ? ` ${body.replace(/\s+/g, ' ')}` : ''}`),
  );
  answer(req, res, body);
};
await base.start(Number(port), host);
console.log(`Fake Alpha 2 base ${base.id} listening on ${host}:${base.port}`);
process.on('SIGTERM', () => base.stop().then(() => process.exit(0)));
