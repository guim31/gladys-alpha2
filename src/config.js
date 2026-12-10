// -----------------------------------------------------------------------------
// Integration configuration: defaults (they mirror the `default` values of the
// manifest `config_schema`, see test/manifest.test.js) and normalization, so
// the rest of the code never deals with strings, blanks or `undefined`.
// -----------------------------------------------------------------------------

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

// Seconds between two reads of the base (`poll_interval` options).
export const POLL_INTERVALS = [30, 60, 120, 300];

export const DEFAULT_CONFIG = {
  host: '',
  poll_interval: '60',
  allow_control: false,
  language: 'fr',
};

const HOSTNAME =
  /^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/;
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/**
 * The address of the base: an IPv4 address or a host name, with an optional
 * port; "http://", "https://" (the base only speaks HTTP) and a path are
 * accepted and dropped, as the moehlenhoff-alpha2 library does.
 * @param {unknown} raw
 * @returns {{ baseUrl: string|null, host: string|null, invalid: boolean }}
 */
export function parseHost(raw) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) {
    return { baseUrl: null, host: null, invalid: false };
  }
  const withoutScheme = text.replace(/^[a-z]+:\/\//i, '');
  const authority = withoutScheme.split(/[/?#]/)[0];
  const match = authority.match(/^([^:]+)(?::(\d{1,5}))?$/);
  if (!match) {
    return { baseUrl: null, host: null, invalid: true };
  }
  let name = match[1].toLowerCase();
  const port = match[2] === undefined ? 80 : Number(match[2]);
  const ipv4 = name.match(IPV4);
  if (ipv4) {
    if (!ipv4.slice(1).every((part) => Number(part) <= 255)) {
      return { baseUrl: null, host: null, invalid: true };
    }
    name = ipv4.slice(1).map(Number).join('.');
  } else if (!HOSTNAME.test(name) || /^[\d.]+$/.test(name)) {
    return { baseUrl: null, host: null, invalid: true };
  }
  if (port < 1 || port > 65535) {
    return { baseUrl: null, host: null, invalid: true };
  }
  const host = port === 80 ? name : `${name}:${port}`;
  return { baseUrl: `http://${host}`, host, invalid: false };
}

const pick = (value, allowed, fallback) => {
  const number = Number(value);
  return allowed.includes(number) ? number : Number(fallback);
};

const bool = (value, fallback) => {
  if (typeof value === 'boolean') {
    return value;
  }
  if (value === 'true' || value === 1 || value === '1') {
    return true;
  }
  if (value === 'false' || value === 0 || value === '0') {
    return false;
  }
  return fallback;
};

/**
 * @param {Record<string, unknown>} raw the configuration returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const { baseUrl, host, invalid } = parseHost(source.host ?? DEFAULT_CONFIG.host);
  return {
    baseUrl,
    host,
    invalidHost: invalid,
    pollSeconds: pick(source.poll_interval, POLL_INTERVALS, DEFAULT_CONFIG.poll_interval),
    allowControl: bool(source.allow_control, DEFAULT_CONFIG.allow_control),
    language: LANGUAGES.includes(source.language) ? source.language : DEFAULT_CONFIG.language,
  };
}
