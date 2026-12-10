// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`, Gladys 5.1+): `overview`.
//
// A Gladys device box shows one room. An underfloor heating has up to eight
// rooms on one base: the widget shows them all on one card, like the base
// does (temperature → setpoint, mode when not auto, a colored dot while the
// room asks for heat), the alarms of the base, and optional buttons putting
// every room in auto, day or night (only when control is allowed in the
// configuration).
//
// Budget (8 components, 2 texts, 1 status, 4 buttons): a caption, one status
// list (10 rows), the alarm text, three buttons. Every optional block has a
// setting to hide it.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import {
  AREA_MODE,
  MODE_KEYS,
  OPERATING,
  areaReadable,
  modeLabel,
  operatingState,
} from './devices.js';
import { WIDGET_KEY } from './hub.js';
import { modeOf } from './scenes.js';
import { ActionFailure, ERRORS, MODE_SET, alarmsSummary, render } from './texts.js';

export const TEXT = {
  noHost: {
    en: 'Enter the address of the Alpha 2 base in the integration.',
    fr: "Saisissez l'adresse de la base Alpha 2 dans l'intégration.",
    de: 'Gib die Adresse der Alpha-2-Basis in der Integration ein.',
    es: 'Introduzca la dirección de la base Alpha 2 en la integración.',
  },
  waiting: {
    en: 'The Alpha 2 base has not answered yet.',
    fr: "La base Alpha 2 n'a pas encore répondu.",
    de: 'Die Alpha-2-Basis hat noch nicht geantwortet.',
    es: 'La base Alpha 2 aún no ha respondido.',
  },
  unreachable: {
    en: 'not answering',
    fr: 'ne répond pas',
    de: 'antwortet nicht',
    es: 'no responde',
  },
  allPrefix: { en: 'All: ', fr: 'Tout : ', de: 'Alle: ', es: 'Todo: ' },
};

const MAX_ROWS = 10;
const t = (text, language) => text[language] ?? text.en;

function message(text, language) {
  return {
    ttl_seconds: 120,
    components: [{ type: 'text', variant: 'body', text: t(text, language) }],
  };
}

/** A boolean widget setting (the core may hand it as a string). */
const enabled = (settings, key, fallback) => {
  const value = settings?.[key];
  if (value === true || value === 'true') {
    return true;
  }
  if (value === false || value === 'false') {
    return false;
  }
  return fallback;
};

const degrees = (value, language) =>
  `${value.toLocaleString(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} °C`;

const COLORS = {
  [OPERATING.IDLE]: WIDGET_COLORS.NEUTRAL,
  [OPERATING.HEATING]: WIDGET_COLORS.WARNING,
  [OPERATING.COOLING]: WIDGET_COLORS.INFO,
};

async function get(hub, { settings, language = 'en' }) {
  if (!hub.config?.baseUrl) {
    return message(TEXT.noHost, language);
  }
  const base = hub.base;
  if (!base) {
    return message(TEXT.waiting, language);
  }
  const reachable = hub.reachable !== false;
  const caption = [hub.baseName()];
  if (!reachable) {
    caption.push(t(TEXT.unreachable, language));
  }
  const components = [{ type: 'text', variant: 'caption', text: caption.join(' · ') }];

  const items = base.heatAreas.slice(0, MAX_ROWS).map((area) => {
    const parts = [];
    if (reachable && areaReadable(base, area)) {
      parts.push(
        area.target > 0
          ? `${degrees(area.actual, language)} → ${degrees(area.target, language)}`
          : degrees(area.actual, language),
      );
    } else {
      parts.push('—');
    }
    if (area.mode !== AREA_MODE.AUTO && MODE_KEYS[area.mode]) {
      parts.push(modeLabel(area.mode, language));
    }
    return {
      label: hub.roomName(area).slice(0, 40),
      icon: 'thermometer',
      value: parts.join(' · ').slice(0, 40),
      color: reachable ? COLORS[operatingState(base, area)] : WIDGET_COLORS.NEUTRAL,
    };
  });
  if (items.length > 0) {
    components.push({ type: 'status', items });
  }

  const alarms = hub.activeAlarms();
  if (alarms.length > 0 && enabled(settings, 'show_alarms', true)) {
    components.push({ type: 'text', variant: 'body', text: alarmsSummary(alarms, language, 200) });
  }

  if (hub.config.allowControl && reachable && enabled(settings, 'show_mode_buttons', false)) {
    const modes = base.heatAreas.map((area) => area.mode);
    for (const mode of [AREA_MODE.AUTO, AREA_MODE.DAY, AREA_MODE.NIGHT]) {
      const current = modes.length > 0 && modes.every((value) => value === mode);
      components.push({
        type: 'button',
        label: `${t(TEXT.allPrefix, language)}${modeLabel(mode, language)}`,
        // The primary style does not show in dark mode (#3153): the icon says it.
        icon: current ? 'check-circle' : { 0: 'calendar', 1: 'sun', 2: 'moon' }[mode],
        style: 'secondary',
        // Every room of the house from one tap: the dashboard asks first.
        action: { key: `all_${MODE_KEYS[mode]}`, confirm: true },
      });
    }
  }
  return { ttl_seconds: 60, components };
}

async function action(hub, { actionKey }) {
  const mode = typeof actionKey === 'string' ? modeOf(actionKey.replace(/^all_/, '')) : undefined;
  if (mode === undefined || !actionKey.startsWith('all_')) {
    throw new ActionFailure(ERRORS.invalidValue);
  }
  const count = await hub.setAllModes(mode);
  return { message: render(MODE_SET, count, mode) };
}

export const WIDGETS = {
  [WIDGET_KEY]: { get, action },
};
