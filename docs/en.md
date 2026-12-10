# Möhlenhoff Alpha 2

This integration connects Gladys to a **Möhlenhoff Alpha 2** base, the
controller of an underfloor heating (EZR base, room control units and
thermal actuators), over your local network: no cloud, no account.

> **Developed without the hardware: feedback welcome.** It follows the local
> API used by the Home Assistant integration and the moehlenhoff-alpha2
> library, and was tested against a faithful simulation built from real
> answers of Alpha 2 bases. Tell us how it works with yours on
> [GitHub](https://github.com/guim31/gladys-alpha2/issues).

Not affiliated with Möhlenhoff GmbH.

## What you get

### Rooms

One device per heating area (room) of the base, named after the room
(`Living room (Alpha 2)`):

- **Temperature**: the room temperature;
- **Setpoint**: the target temperature, adjustable by steps of 0.2 °C within
  the limits set on the base (5 to 30 °C usually);
- **Mode**: **Auto** (the weekly program of the base), **Day** or **Night**,
  shown by Gladys as Schedule, Comfort and Night;
- **Running**: whether the room asks for heat now (or cooling, on a base in
  cooling mode);
- **Valve 1**, **Valve 2**…: one per actuator output of the room, on when
  the output is powered (valve open);
- **Low battery**: one per room control unit of the room.

A room whose room unit no longer answers keeps its devices, but no
temperature is published until the unit is back.

### The base

One device for the base itself:

- **Alarm**: on while at least one alarm is active;
- **Alarm details**: the active alarms in plain words, or "No alarm".

The alarms are **Room unit not answering** (radio link lost), **Low
battery** (weak or empty), **Error on the base** (the base counts errors)
and **Base not answering** (three reads in a row failed).

## Requirements

- An Alpha 2 base connected to your network by its Ethernet port, with a
  fixed IP address (a DHCP reservation in your router is best).
- Gladys 5.2 or later.

## Configuration

1. Install the integration: **Integrations → Install from GitHub**, address
   `https://github.com/guim31/gladys-alpha2`.
2. In the **Configuration** tab, enter the **IP address of the base**. Your
   router lists it, often under a name starting with `EZR`.
3. **Refresh interval**: how often the base is read, one minute by default.
   A floor heating reacts in hours: there is no point in reading it faster.
4. **Allow Gladys to change the heating**: off by default, Gladys only
   reads. Turn it on to change setpoints and modes from Gladys, its scenes
   and the widget, and to set the clock of the base.
5. **Language of the device names**: the language of the feature names, the
   mode options and the alarm texts (French by default). Names are given
   when a device is added: change it before adding the devices.
6. Save, then add the base and the rooms you want from the **Discovery**
   tab.

## Actions

- **Check the connection**: reads the base now and reports its name, its
  rooms, its firmware and its alarms.
- **Set the clock of the base**: sets the clock of the base to the time of
  Gladys. The weekly program follows that clock, which drifts after a power
  cut when the base has no internet access.

Setpoint and mode changes take effect at once on the base. In **Auto**, a
new setpoint holds until the next switch of the weekly program; in **Day**
or **Night**, it becomes the day or night setpoint of the room, as on the
room unit.

## Scenes

The integration adds its own cards to the scene editor (Gladys 5.1 or
later), under the **Integrations** category:

- **Alarm on the Alpha 2 base** (trigger): a new alarm, once per alarm. Pick
  a room (the alarms of its room units), or the base (its own alarms: error,
  not answering), and the kinds of alarms; leave them empty for all.
  The following actions can use `{{triggerEvent.data.message}}` (a
  ready-made message), `{{triggerEvent.data.room}}` and
  `{{triggerEvent.data.kind}}` (`room_unit`, `battery`, `base_error`,
  `unreachable`). Alarms already there when the integration starts are
  shown on the base device, not fired.
- **Set the mode of every room** (action): every room of the base in Auto,
  Day or Night in one step: Night when you leave for the weekend, Auto when
  you come back. It returns the number of rooms.
- **Set the clock of the base** (action): the same as the action above, for
  example once a week or after the change to summer time.

The setpoint and the mode of one room are the usual "Control a device"
actions of Gladys. The actions need **Allow Gladys to change the heating**.

## Dashboard

Add the **Alpha 2 rooms** widget: every room on one card, with the room
temperature, the setpoint, the mode when it is not Auto, and a colored dot
while the room asks for heat; then the active alarms.

- **Show the alarms**: on by default.
- **Show the buttons for every room**: off by default. Three buttons put
  every room in Auto, Day or Night; the current choice shows a check icon.
  They only show when control is allowed.

## Limits

- The cooling mode of the base, its vacation mode, its weekly program and
  its installer settings are not changed by Gladys: use the room units or
  the Alpha 2 app for those.
- The valve opening in percent, given by recent firmwares, is not
  published: Gladys has no generic percentage sensor.
- The base has no authentication and serves one request at a time: the
  integration reads it as a whole, once per interval.

## Troubleshooting

- "The Alpha 2 base does not answer": check its IP address, its network
  cable, and open `http://<address>/data/static.xml` in a browser on the
  same network: it must show an XML document.
- Nothing changes when you move a setpoint: check that **Allow Gladys to
  change the heating** is on, and that the setpoint is not locked on the
  base.
- The integration logs are in **Integrations → Möhlenhoff Alpha 2 →
  Logs**; set `LOG_LEVEL=debug` for every read.

## Credits

Built on the work of the
[Home Assistant integration](https://www.home-assistant.io/integrations/moehlenhoff_alpha2/)
(Apache 2.0) and of the
[moehlenhoff-alpha2](https://github.com/j-a-n/python-moehlenhoff-alpha2)
library by Jan Schneider, whose real base documents are used as test
fixtures.
