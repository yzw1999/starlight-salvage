// Keyboard and pointer input. Held keys give thrust and steering; one-shot presses (start,
// restart, pause, clear waypoint) are queued as bit flags and taken once by the loop, so a
// press between two frames is never lost and never counted twice. A mouse click sets an
// autopilot waypoint in world coordinates through the `toWorld` hook the loop installs.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CLEAR_WAYPOINT = 4;
export const ACTION_MAP = 8;
export const ACTION_SHOP = 16;
export const ACTION_BUY_1 = 32;
export const ACTION_BUY_2 = 64;
export const ACTION_BUY_3 = 128;
export const ACTION_BUY_4 = 256;
export const ACTION_BUY_5 = 512;

const TURN_LEFT = new Set(['ArrowLeft', 'KeyA']);
const TURN_RIGHT = new Set(['ArrowRight', 'KeyD']);
const THRUST = new Set(['ArrowUp', 'KeyW']);
const BRAKE = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const CLEAR = new Set(['KeyX']);
const MAP = new Set(['KeyM']);
const SHOP = new Set(['KeyB']);
const BUY = [
  { codes: new Set(['Digit1', 'Numpad1']), flag: ACTION_BUY_1 },
  { codes: new Set(['Digit2', 'Numpad2']), flag: ACTION_BUY_2 },
  { codes: new Set(['Digit3', 'Numpad3']), flag: ACTION_BUY_3 },
  { codes: new Set(['Digit4', 'Numpad4']), flag: ACTION_BUY_4 },
  { codes: new Set(['Digit5', 'Numpad5']), flag: ACTION_BUY_5 },
];

export function createInput(canvas) {
  let turnLeft = false;
  let turnRight = false;
  let thrust = false;
  let brake = false;
  let actions = 0;
  let waypoint = null;
  let toWorld = null;

  window.addEventListener('keydown', (event) => {
    if (TURN_LEFT.has(event.code)) turnLeft = true;
    else if (TURN_RIGHT.has(event.code)) turnRight = true;
    else if (THRUST.has(event.code)) thrust = true;
    else if (BRAKE.has(event.code)) brake = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (CLEAR.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CLEAR_WAYPOINT;
    } else if (MAP.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MAP;
    } else if (SHOP.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SHOP;
    } else {
      for (const buy of BUY) {
        if (buy.codes.has(event.code)) {
          if (!event.repeat) actions |= buy.flag;
          break;
        }
      }
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (TURN_LEFT.has(event.code)) turnLeft = false;
    else if (TURN_RIGHT.has(event.code)) turnRight = false;
    else if (THRUST.has(event.code)) thrust = false;
    else if (BRAKE.has(event.code)) brake = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    turnLeft = false;
    turnRight = false;
    thrust = false;
    brake = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    // Raw CSS pixels inside the canvas; the loop's toWorld hook (which knows the camera)
    // turns them into world coordinates.
    if (toWorld) waypoint = toWorld(event.clientX - rect.left, event.clientY - rect.top);
    actions |= ACTION_CONFIRM;
  });

  return {
    /** -1 to turn left, 1 to turn right, 0 for neither or both. */
    turn() {
      return (turnRight ? 1 : 0) - (turnLeft ? 1 : 0);
    },
    thrusting() {
      return thrust;
    },
    braking() {
      return brake;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The waypoint set by the last click, or null; reading it keeps it until cleared. */
    getWaypoint() {
      return waypoint;
    },
    clearWaypoint() {
      waypoint = null;
    },
    /** Install the screen-to-world mapping (the camera), called once by the loop. */
    setToWorld(fn) {
      toWorld = fn;
    },
  };
}
