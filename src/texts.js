// -----------------------------------------------------------------------------
// Texts the integration sends to Gladys outside the widget (src/widgets.js):
// connection status, errors of the commands, action reports, alarms. Four
// languages, the four of the Gladys interface; German says "du", Spanish
// "usted". test/i18n.test.js checks every table.
// -----------------------------------------------------------------------------

import { modeLabel } from './devices.js';

/**
 * An error Gladys shows in red, in the user's language: the handlers throw it
 * for every failure, and only return real successes (shown in green).
 */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

export const LANGS = ['en', 'fr', 'de', 'es'];

/** One multi-language text from a table of functions. */
export const render = (table, ...args) =>
  Object.fromEntries(Object.entries(table).map(([language, fn]) => [language, fn(...args)]));

export const INIT_FAILED = {
  en: 'Initialization failed, check the integration logs.',
  fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
  de: 'Initialisierung fehlgeschlagen, sieh dir die Protokolle der Integration an.',
  es: 'La inicialización ha fallado, consulte los registros de la integración.',
};

// Shown by Gladys under the integration name when it is not connected.
export const CONNECTION_TEXT = {
  noHost: {
    en: 'Enter the IP address of your Alpha 2 base in the configuration.',
    fr: "Saisissez l'adresse IP de votre base Alpha 2 dans la configuration.",
    de: 'Gib die IP-Adresse deiner Alpha-2-Basis in der Konfiguration ein.',
    es: 'Introduzca la dirección IP de su base Alpha 2 en la configuración.',
  },
  invalidHost: {
    en: 'The address of the base is not valid: enter an IP address such as 192.168.1.20.',
    fr: "L'adresse de la base n'est pas valide : saisissez une adresse IP comme 192.168.1.20.",
    de: 'Die Adresse der Basis ist ungültig: Gib eine IP-Adresse wie 192.168.1.20 ein.',
    es: 'La dirección de la base no es válida: introduzca una dirección IP como 192.168.1.20.',
  },
  noAnswer: {
    en: 'The Alpha 2 base does not answer. Check its IP address and its network cable.',
    fr: 'La base Alpha 2 ne répond pas. Vérifiez son adresse IP et son câble réseau.',
    de: 'Die Alpha-2-Basis antwortet nicht. Prüfe ihre IP-Adresse und ihr Netzwerkkabel.',
    es: 'La base Alpha 2 no responde. Compruebe su dirección IP y su cable de red.',
  },
};

export const ERRORS = {
  controlDisabled: {
    en: 'Control is off: enable "Allow Gladys to change the heating" in the configuration.',
    fr: 'Le pilotage est désactivé : activez « Autoriser Gladys à modifier le chauffage » dans la configuration.',
    de: 'Die Steuerung ist aus: Aktiviere „Gladys darf die Heizung ändern“ in der Konfiguration.',
    es: 'El control está desactivado: active «Permitir que Gladys modifique la calefacción» en la configuración.',
  },
  noBase: {
    en: 'The Alpha 2 base has not been read yet: check its address in the configuration.',
    fr: "La base Alpha 2 n'a pas encore été lue : vérifiez son adresse dans la configuration.",
    de: 'Die Alpha-2-Basis wurde noch nicht gelesen: Prüfe ihre Adresse in der Konfiguration.',
    es: 'La base Alpha 2 aún no se ha leído: compruebe su dirección en la configuración.',
  },
  unknownDevice: {
    en: 'This room is not known to the Alpha 2 base.',
    fr: 'Cette pièce est inconnue de la base Alpha 2.',
    de: 'Dieser Raum ist der Alpha-2-Basis unbekannt.',
    es: 'Esta habitación no es conocida por la base Alpha 2.',
  },
  unreachable: {
    en: 'The Alpha 2 base does not answer. Try again in a moment.',
    fr: 'La base Alpha 2 ne répond pas. Réessayez dans un instant.',
    de: 'Die Alpha-2-Basis antwortet nicht. Versuche es gleich noch einmal.',
    es: 'La base Alpha 2 no responde. Vuelva a intentarlo en un momento.',
  },
  notAdjustable: {
    en: 'The setpoint of this room is locked on the base.',
    fr: 'La consigne de cette pièce est verrouillée sur la base.',
    de: 'Die Solltemperatur dieses Raums ist an der Basis gesperrt.',
    es: 'La consigna de esta habitación está bloqueada en la base.',
  },
  invalidValue: {
    en: 'Value not accepted.',
    fr: 'Valeur refusée.',
    de: 'Wert nicht angenommen.',
    es: 'Valor no aceptado.',
  },
};

/** "Setpoint out of range: 5 to 30 °C." */
export const outOfRange = (min, max) => ({
  en: `Setpoint out of range: ${min} to ${max} °C.`,
  fr: `Consigne hors limites : ${min} à ${max} °C.`,
  de: `Solltemperatur außerhalb des Bereichs: ${min} bis ${max} °C.`,
  es: `Consigna fuera de rango: de ${min} a ${max} °C.`,
});

// --- Alarms --------------------------------------------------------------------

// Values of the `kind` variable and of the trigger filter: permanent.
export const ALARM_KINDS = ['room_unit', 'battery', 'base_error', 'unreachable'];

export const ALARM_LABELS = {
  en: {
    room_unit: 'Room unit not answering',
    battery: 'Low battery',
    base_error: 'Error on the base',
    unreachable: 'Base not answering',
  },
  fr: {
    room_unit: "Thermostat d'ambiance muet",
    battery: 'Pile faible',
    base_error: 'Erreur de la base',
    unreachable: 'Base injoignable',
  },
  de: {
    room_unit: 'Raumbediengerät antwortet nicht',
    battery: 'Batterie schwach',
    base_error: 'Fehler an der Basis',
    unreachable: 'Basis antwortet nicht',
  },
  es: {
    room_unit: 'Unidad de ambiente sin respuesta',
    battery: 'Batería baja',
    base_error: 'Error en la base',
    unreachable: 'Base sin respuesta',
  },
};

// One line per alarm. `room` is the name of the room, `nr` the unit number.
export const ALARM_TEXT = {
  en: {
    room_unit: ({ room, nr }) => `${room}: room unit ${nr} not answering`,
    battery: ({ room, nr, empty }) => `${room}: battery of unit ${nr} ${empty ? 'empty' : 'weak'}`,
    base_error: ({ count }) => `The base reports ${count} error(s)`,
    unreachable: ({ host }) => `The base does not answer at ${host}`,
  },
  fr: {
    room_unit: ({ room, nr }) => `${room} : le thermostat d'ambiance ${nr} ne répond plus`,
    battery: ({ room, nr, empty }) =>
      `${room} : pile du thermostat ${nr} ${empty ? 'vide' : 'faible'}`,
    base_error: ({ count }) => `La base signale ${count} erreur(s)`,
    unreachable: ({ host }) => `La base ne répond pas à l'adresse ${host}`,
  },
  de: {
    room_unit: ({ room, nr }) => `${room}: Raumbediengerät ${nr} antwortet nicht`,
    battery: ({ room, nr, empty }) =>
      `${room}: Batterie von Gerät ${nr} ${empty ? 'leer' : 'schwach'}`,
    base_error: ({ count }) => `Die Basis meldet ${count} Fehler`,
    unreachable: ({ host }) => `Die Basis antwortet nicht unter ${host}`,
  },
  es: {
    room_unit: ({ room, nr }) => `${room}: la unidad de ambiente ${nr} no responde`,
    battery: ({ room, nr, empty }) =>
      `${room}: batería de la unidad ${nr} ${empty ? 'agotada' : 'baja'}`,
    base_error: ({ count }) => `La base indica ${count} error(es)`,
    unreachable: ({ host }) => `La base no responde en ${host}`,
  },
};

export const NO_ALARM = {
  en: 'No alarm',
  fr: 'Aucune alarme',
  de: 'Kein Alarm',
  es: 'Ninguna alarma',
};

const tableFor = (table, language) => table[language] ?? table.en;

export const alarmText = (alarm, language) => tableFor(ALARM_TEXT, language)[alarm.kind](alarm);

/** The text of the `alarms` feature: every alarm, or "No alarm". Never empty. */
export function alarmsSummary(alarms, language, max = 250) {
  if (alarms.length === 0) {
    return tableFor(NO_ALARM, language);
  }
  const text = alarms.map((alarm) => alarmText(alarm, language)).join(' ; ');
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

// --- Action reports ------------------------------------------------------------

export const TIME_SYNCED = {
  en: (time) => `Clock of the base set to ${time}.`,
  fr: (time) => `Horloge de la base réglée sur ${time}.`,
  de: (time) => `Uhr der Basis auf ${time} gestellt.`,
  es: (time) => `Reloj de la base ajustado a ${time}.`,
};

export const MODE_SET = {
  en: (count, mode) => `${count} room(s) set to ${modeLabel(mode, 'en')}.`,
  fr: (count, mode) => `${count} pièce(s) en mode ${modeLabel(mode, 'fr')}.`,
  de: (count, mode) => `${count} Raum/Räume auf ${modeLabel(mode, 'de')} gestellt.`,
  es: (count, mode) => `${count} habitación(es) en modo ${modeLabel(mode, 'es')}.`,
};

export const CHECK_TEXT = {
  en: {
    none: 'No address in the configuration.',
    invalid: 'The address in the configuration is not valid.',
    unreachable: (host) => `No Alpha 2 base answers at ${host}.`,
    found: (name, host, rooms) => `${name} answers at ${host}: ${rooms} room(s).`,
    firmware: (version) => `Firmware ${version}.`,
    control: (allowed) => (allowed ? 'Control on.' : 'Control off (read only).'),
  },
  fr: {
    none: 'Aucune adresse dans la configuration.',
    invalid: "L'adresse de la configuration n'est pas valide.",
    unreachable: (host) => `Aucune base Alpha 2 ne répond à l'adresse ${host}.`,
    found: (name, host, rooms) => `${name} répond à l'adresse ${host} : ${rooms} pièce(s).`,
    firmware: (version) => `Firmware ${version}.`,
    control: (allowed) => (allowed ? 'Pilotage activé.' : 'Pilotage désactivé (lecture seule).'),
  },
  de: {
    none: 'Keine Adresse in der Konfiguration.',
    invalid: 'Die Adresse in der Konfiguration ist ungültig.',
    unreachable: (host) => `Unter ${host} antwortet keine Alpha-2-Basis.`,
    found: (name, host, rooms) => `${name} antwortet unter ${host}: ${rooms} Raum/Räume.`,
    firmware: (version) => `Firmware ${version}.`,
    control: (allowed) => (allowed ? 'Steuerung an.' : 'Steuerung aus (nur lesen).'),
  },
  es: {
    none: 'No hay ninguna dirección en la configuración.',
    invalid: 'La dirección de la configuración no es válida.',
    unreachable: (host) => `Ninguna base Alpha 2 responde en ${host}.`,
    found: (name, host, rooms) => `${name} responde en ${host}: ${rooms} habitación(es).`,
    firmware: (version) => `Firmware ${version}.`,
    control: (allowed) => (allowed ? 'Control activado.' : 'Control desactivado (solo lectura).'),
  },
};

/**
 * The report of the "Check the connection" action, in every language.
 * @param {{ host: string|null, invalidHost: boolean, reachable: boolean, name: string|null,
 *   rooms: number, firmware: string|null, alarms: object[], allowControl: boolean }} summary
 */
export function checkMessage(summary) {
  return Object.fromEntries(
    LANGS.map((language) => {
      const text = CHECK_TEXT[language];
      if (summary.invalidHost) {
        return [language, text.invalid];
      }
      if (!summary.host) {
        return [language, text.none];
      }
      if (!summary.reachable) {
        return [language, text.unreachable(summary.host)];
      }
      const lines = [text.found(summary.name, summary.host, summary.rooms)];
      if (summary.firmware) {
        lines.push(text.firmware(summary.firmware));
      }
      lines.push(`${alarmsSummary(summary.alarms, language, 120)}.`.replace(/\.\.$/, '.'));
      lines.push(text.control(summary.allowControl));
      return [language, lines.join(' ')];
    }),
  );
}
