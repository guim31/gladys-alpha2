// -----------------------------------------------------------------------------
// Scene action handlers (manifest `scene_actions`, Gladys 5.1+).
//
// The setpoint and the mode of one room are already Gladys scene actions on
// the device features. What they cannot do in one step: put every room of
// the base in one mode (leaving for the weekend: night everywhere; back:
// auto), and set the clock of the base, which drifts without the cloud
// (Home Assistant has a "Sync time" button for it).
//
// The trigger (`alarm_raised`) is fired by the hub (src/hub.js).
// -----------------------------------------------------------------------------

import { AREA_MODE, MODE_KEYS } from './devices.js';
import { ActionFailure, ERRORS } from './texts.js';

export const ACTIONS = { ALL_MODE: 'set_all_rooms_mode', SYNC_TIME: 'sync_time' };
// Values of the `mode` field (permanent): auto, day, night.
export const MODE_VALUES = Object.values(MODE_KEYS);

export const modeOf = (key) => {
  const entry = Object.entries(MODE_KEYS).find(([, value]) => value === key);
  return entry ? Number(entry[0]) : undefined;
};

export const SCENE_ACTIONS = {
  async [ACTIONS.ALL_MODE](hub, { fields }) {
    const mode = modeOf(fields?.mode);
    if (!Object.values(AREA_MODE).includes(mode)) {
      throw new ActionFailure(ERRORS.invalidValue);
    }
    const rooms = await hub.setAllModes(mode);
    return { rooms };
  },
  async [ACTIONS.SYNC_TIME](hub) {
    await hub.syncTime();
  },
};
