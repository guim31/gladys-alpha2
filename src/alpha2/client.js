// -----------------------------------------------------------------------------
// Client of the local HTTP API of a Möhlenhoff Alpha 2 base (EZRCTRL1), the
// one the Alpha 2 app and the Home Assistant integration use:
//   GET  /data/static.xml   the whole state of the base, its heating areas
//                           (rooms), heat controls (actuator outputs) and I/O
//                           devices (room control units);
//   POST /data/changes.xml  `<Devices><Device><ID>…</ID>…</Device></Devices>`
//                           with the elements to change.
// No authentication. The base is a small embedded server (it even writes
// "XML-BUF: Out of Memory!" comments when busy): one request at a time, and a
// failed request is tried once more, as the moehlenhoff-alpha2 library does.
// -----------------------------------------------------------------------------

import { XmlError, child, children, escapeXml, fields, parseXml } from './xml.js';

export const DEFAULT_TIMINGS = { timeoutMs: 10_000, retryDelayMs: 500 };

export class Alpha2Unreachable extends Error {}
export class Alpha2InvalidResponse extends Error {}

const number = (value) => {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
const integer = (value) => {
  const parsed = number(value);
  return parsed === null ? null : Math.trunc(parsed);
};
const flag = (value) => {
  const parsed = integer(value);
  return parsed === null ? null : parsed !== 0;
};

function parseHeatArea(node) {
  const f = fields(node);
  return {
    nr: integer(node.attributes.nr),
    name: (f.HEATAREA_NAME ?? '').trim(),
    // 0 auto (weekly program), 1 day, 2 night.
    mode: integer(f.HEATAREA_MODE),
    actual: number(f.T_ACTUAL),
    target: number(f.T_TARGET),
    targetMin: number(f.T_TARGET_MIN),
    targetMax: number(f.T_TARGET_MAX),
    heatDay: number(f.T_HEAT_DAY),
    heatNight: number(f.T_HEAT_NIGHT),
    coolDay: number(f.T_COOL_DAY),
    coolNight: number(f.T_COOL_NIGHT),
    adjustable: flag(f.T_TARGET_ADJUSTABLE),
    state: integer(f.HEATAREA_STATE),
  };
}

function parseHeatControl(node) {
  const f = fields(node);
  return {
    nr: integer(node.attributes.nr),
    inUse: flag(f.INUSE) === true,
    area: integer(f.HEATAREA_NR),
    // ACTOR: the output is powered now (valve opening). ACTOR_PERCENT exists
    // on recent firmwares only. HEATCTRL_STATE: the area asks for heat.
    actor: flag(f.ACTOR),
    actorPercent: integer(f.ACTOR_PERCENT),
    state: integer(f.HEATCTRL_STATE),
  };
}

function parseIoDevice(node) {
  const f = fields(node);
  return {
    nr: integer(node.attributes.nr),
    type: integer(f.IODEVICE_TYPE),
    area: integer(f.HEATAREA_NR),
    signal: integer(f.SIGNALSTRENGTH),
    // 0 empty, 1 weak, 2 good.
    battery: integer(f.BATTERY),
    comError: flag(f.IODEVICE_COMERROR) === true,
    state: integer(f.IODEVICE_STATE),
    firmware: f.IODEVICE_VERS_SW ?? null,
  };
}

/**
 * The state of a base, from the text of /data/static.xml.
 * @param {string} xml
 */
export function parseStatic(xml) {
  let root;
  try {
    root = parseXml(xml);
  } catch (err) {
    if (err instanceof XmlError) {
      throw new Alpha2InvalidResponse(`Not an Alpha 2 document: ${err.message}`);
    }
    throw err;
  }
  const device = root.name === 'Devices' ? child(root, 'Device') : null;
  const f = fields(device);
  if (!device || !f.ID) {
    throw new Alpha2InvalidResponse('Not an Alpha 2 document: no <Device><ID>');
  }
  const byNumber = (list) =>
    list.filter((item) => Number.isInteger(item.nr)).sort((a, b) => a.nr - b.nr);
  return {
    id: f.ID.trim(),
    name: (f.NAME ?? '').trim() || f.ID.trim(),
    type: f.TYPE ?? null,
    datetime: f.DATETIME ?? null,
    errorCount: integer(f.ERRORCOUNT),
    cooling: flag(f.COOLING) === true,
    firmware: [f.VERS_SW_STM, f.VERS_SW_ETH].filter(Boolean).join(' / ') || null,
    heatAreas: byNumber(children(device, 'HEATAREA').map(parseHeatArea)),
    heatControls: byNumber(children(device, 'HEATCTRL').map(parseHeatControl)),
    ioDevices: byNumber(children(device, 'IODEVICE').map(parseIoDevice)),
  };
}

/** One decimal, as the base writes them ("21.0"). */
export const formatDecimal = (value) => Number(value).toFixed(1);

/** `<HEATAREA nr="3"><T_TARGET>21.0</T_TARGET>…</HEATAREA>` */
export function heatAreaCommand(nr, values) {
  const body = Object.entries(values)
    .map(([key, value]) => `<${key}>${escapeXml(value)}</${key}>`)
    .join('');
  return `<HEATAREA nr="${Number(nr)}">${body}</HEATAREA>`;
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class Alpha2Client {
  /**
   * @param {object} options
   * @param {string} options.baseUrl e.g. "http://192.0.2.50"
   * @param {object} [options.timings] { timeoutMs, retryDelayMs }
   * @param {typeof fetch} [options.fetch]
   */
  constructor({ baseUrl, timings = {}, fetch: fetchImpl = globalThis.fetch }) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.timings = { ...DEFAULT_TIMINGS, ...timings };
    this.fetch = fetchImpl;
    this.queue = Promise.resolve();
  }

  /** Runs `fn` after the requests already queued: the base serves one at a time. */
  exclusive(fn) {
    const run = this.queue.then(fn);
    this.queue = run.catch(() => {});
    return run;
  }

  async request(path, init = {}, { attempts = 2, timeoutMs = this.timings.timeoutMs } = {}) {
    let lastError;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        const response = await this.fetch(`${this.baseUrl}${path}`, {
          ...init,
          signal: AbortSignal.timeout(timeoutMs),
        });
        const text = await response.text();
        if (!response.ok) {
          throw new Alpha2Unreachable(`HTTP ${response.status} on ${path}`);
        }
        return text;
      } catch (err) {
        lastError =
          err instanceof Alpha2Unreachable
            ? err
            : new Alpha2Unreachable(
                err?.name === 'TimeoutError'
                  ? `No answer within ${timeoutMs} ms`
                  : (err?.cause?.code ?? err?.message ?? String(err)),
              );
        if (attempt < attempts && this.timings.retryDelayMs > 0) {
          await delay(this.timings.retryDelayMs);
        }
      }
    }
    throw lastError;
  }

  /** The whole state of the base. */
  readStatic() {
    return this.exclusive(async () => parseStatic(await this.request('/data/static.xml')));
  }

  /**
   * Sends changes to the base `baseId` (the <ID> of its static.xml).
   * With `budgetMs`, the command is sent once, and never once that time has
   * passed (waiting behind a read included): Gladys gives up on a command
   * after 5 s, and a late command would change the heating behind its back.
   * @param {string} baseId
   * @param {string} command inner XML of <Device>, after <ID>
   * @param {{ budgetMs?: number }} [options]
   */
  send(baseId, command, { budgetMs } = {}) {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<Devices><Device><ID>${escapeXml(
      baseId,
    )}</ID>${command}</Device></Devices>`;
    // Elapsed time only (monotonic), not the time of day.
    const start = performance.now();
    return this.exclusive(() => {
      let limits;
      if (budgetMs !== undefined) {
        const remaining = Math.floor(budgetMs - (performance.now() - start));
        if (remaining < 300) {
          throw new Alpha2Unreachable('The base is busy: command not sent');
        }
        limits = { attempts: 1, timeoutMs: Math.min(remaining, this.timings.timeoutMs) };
      }
      return this.request(
        '/data/changes.xml',
        {
          method: 'POST',
          // The bytes and the content type the moehlenhoff-alpha2 library sends
          // (aiohttp with a bytes body), proven on real bases.
          headers: { 'Content-Type': 'application/octet-stream' },
          body: Buffer.from(xml, 'utf8'),
        },
        limits,
      );
    });
  }

  setHeatArea(baseId, nr, values, options) {
    return this.send(baseId, heatAreaCommand(nr, values), options);
  }

  /** `local` is "YYYY-MM-DDTHH:MM:SS", the local time of the base. */
  setDateTime(baseId, local) {
    return this.send(baseId, `<DATETIME>${escapeXml(local)}</DATETIME>`);
  }
}
