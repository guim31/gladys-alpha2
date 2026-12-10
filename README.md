# Möhlenhoff Alpha 2 for Gladys Assistant

A [Gladys Assistant](https://gladysassistant.com) external integration for the
**Möhlenhoff Alpha 2** underfloor heating base (EZR base, room control units,
thermal actuators), over its local HTTP/XML API: no cloud, no account.

> **Developed without the hardware: feedback welcome.** It follows the local
> API of the Home Assistant integration and of the moehlenhoff-alpha2 library,
> and is tested against a faithful fake base built from real documents of
> Alpha 2 bases. Please report how it works with yours in the
> [issues](https://github.com/guim31/gladys-alpha2/issues).

## What it does

- **One device per room**: temperature, setpoint (0.2 °C steps), mode (auto
  / day / night, as the Gladys thermostat preset), heating demand, one entry
  per valve output, low battery of the room units.
- **One device for the base**: an alarm flag and the active alarms in words
  (room unit not answering, low battery, error on the base, base not
  answering).
- **Scenes**: an "Alarm on the Alpha 2 base" trigger; "Set the mode of every
  room" and "Set the clock of the base" actions.
- **Dashboard**: an "Alpha 2 rooms" widget with every room on one card.
- Read only by default: setpoints, modes and the clock are only changed when
  "Allow Gladys to change the heating" is on.
- English, French, German and Spanish.

## Requirements

- An Alpha 2 base on your network (Ethernet), with a fixed IP address.
- Gladys Assistant 5.2 or later.

## Installation

In Gladys: **Integrations → Install from GitHub**, then the address of this
repository, `https://github.com/guim31/gladys-alpha2`. Enter the IP address of
the base in the Configuration tab, and add the devices from the Discovery tab.

The user documentation is in [`docs/`](docs/en.md) (also in
[French](docs/fr.md), [German](docs/de.md) and [Spanish](docs/es.md)); Gladys
shows it in the configuration screen.

## Limits

- The base is read as a whole every minute by default (30 s to 5 min): a
  floor heating reacts in hours.
- Cooling mode, vacation mode, weekly program and installer settings are left
  to the room units and the Alpha 2 app.
- The valve opening in percent (recent firmwares) is not published.
- One base per installation of the integration.

## Development

```bash
npm ci
npm run format:check && npm run lint && npm test
node tools/fake-alpha2.mjs six-rooms 8080   # a fake base on the network
```

The tests run the integration against the SDK's fake Gladys and a fake base
served over HTTP (`test/helpers/fakeBase.js`). See [`CLAUDE.md`](CLAUDE.md)
for the architecture and the pitfalls.

## Credits

- The [Home Assistant integration](https://www.home-assistant.io/integrations/moehlenhoff_alpha2/)
  `moehlenhoff_alpha2` (Apache 2.0): behaviour of the setpoint and mode
  commands.
- The [moehlenhoff-alpha2](https://github.com/j-a-n/python-moehlenhoff-alpha2)
  library by Jan Schneider: the API, and the two real `static.xml` documents of
  `test/fixtures/alpha2` (addresses and codes anonymized). This integration
  shares no code with it.
- Logo of the cover: Möhlenhoff GmbH, from its website; trademark of its owner.

Not affiliated with Möhlenhoff GmbH. Apache 2.0, see [`LICENSE`](LICENSE).
