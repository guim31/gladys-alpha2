# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-10

### Added

- First version: the Möhlenhoff Alpha 2 underfloor heating base, over its
  local XML API, without cloud nor account.
- One device per room: temperature, setpoint (0.2 °C steps, within the
  limits of the base), mode (auto, day, night), heating demand, valve
  outputs, low battery of the room units.
- One device for the base: an alarm flag and the active alarms in words
  (room unit not answering, low battery, error on the base, base not
  answering).
- "Alarm on the Alpha 2 base" scene trigger, once per new alarm, with the
  room and a ready-made message.
- "Set the mode of every room" and "Set the clock of the base" scene
  actions; "Check the connection" and "Set the clock of the base" actions.
- "Alpha 2 rooms" dashboard widget: every room on one card, the alarms, and
  optional buttons putting every room in auto, day or night.
- Nothing is changed on the heating unless "Allow Gladys to change the
  heating" is on. English, French, German and Spanish.

[Unreleased]: https://github.com/guim31/gladys-alpha2/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-alpha2/releases/tag/v1.0.0
