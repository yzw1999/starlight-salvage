// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the sector's layout. ?shot=start|play|survey|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. A mouse click sets an autopilot waypoint; the autopilot flies it like the
// screenshot pilot does.
import { BEST_KEY, SHIP, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_ANOMALY, EVENT_FUEL_LOW, EVENT_HIT, EVENT_OVER, EVENT_POD, EVENT_SELL, EVENT_SURVEY } from './world.js';
import {
  ACTION_BUY_1, ACTION_BUY_2, ACTION_BUY_3, ACTION_BUY_4, ACTION_BUY_5, ACTION_CLEAR_WAYPOINT,
  ACTION_CONFIRM, ACTION_MAP, ACTION_PAUSE, ACTION_SHOP, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { pilotControl, stageShot } from './shots.js';
import { createAudio } from './audio.js';
import {
  RESULT_BOUGHT, RESULT_MAXED, RESULT_NO_CREDITS, RESULT_NOT_DOCKED, UPGRADES,
} from './upgrades.js';

/** Which shipyard line each buy key maps to, in 1–5 order. */
const BUY_KEYS = ['cargo', 'tank', 'plating', 'drive', 'magnet'];
const BUY_FLAGS = [ACTION_BUY_1, ACTION_BUY_2, ACTION_BUY_3, ACTION_BUY_4, ACTION_BUY_5];

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  input.setToWorld((x, y) => renderer.screenToWorld(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastThrust = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    input.clearWaypoint();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Playing. Survey all 9 planets. ${SHIP.hull} hull, ${SHIP.fuel} fuel.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.earned > best) {
      best = world.state.earned;
      saveBest(best);
    }
    if (world.state.over === 'win') {
      audio.win();
      announce(`Sector charted! ${world.state.earned} credits earned. Best ${best}.`);
    } else if (world.state.over === 'stranded') announce(`Adrift. ${world.state.earned} credits earned. Best ${best}.`);
    else announce(`Ship lost. ${world.state.earned} credits earned. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) audio.unlock();
    if (actions & ACTION_CLEAR_WAYPOINT) {
      input.clearWaypoint();
      world.state.waypoint = null;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_MAP && screen === SCREEN_PLAY) {
      world.state.mapOpen = !world.state.mapOpen;
      if (world.state.mapOpen) announce('Sector chart open.');
      else announce('Chart closed.');
    } else if (actions & ACTION_SHOP && screen === SCREEN_PLAY) {
      if (!world.state.ship.docked) {
        audio.deny();
        announce('No shipyard in range. Dock at a station to open it.');
      } else {
        world.state.shopOpen = !world.state.shopOpen;
        if (world.state.shopOpen) announce('Shipyard open. Press 1 to 5 to buy.');
        else announce('Shipyard closed.');
      }
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY && !world.state.mapOpen) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    for (let i = 0; i < BUY_FLAGS.length; i += 1) {
      if (actions & BUY_FLAGS[i] && screen === SCREEN_PLAY) tryBuy(BUY_KEYS[i]);
    }
  }

  /** One shipyard purchase attempt, with a spoken result. */
  function tryBuy(key) {
    const result = world.purchase(key);
    if (result === RESULT_BOUGHT) {
      audio.buy();
      announce(`${UPGRADES[key].name} upgraded to level ${world.state.upgrades[key]}.`);
      return;
    }
    audio.deny();
    if (result === RESULT_NOT_DOCKED) announce('No shipyard in range.');
    else if (result === RESULT_MAXED) announce(`${UPGRADES[key].name} is already at maximum.`);
    else if (result === RESULT_NO_CREDITS) announce(`Not enough credits for the next ${UPGRADES[key].name}.`);
  }

  function control() {
    const waypoint = input.getWaypoint();
    if (waypoint) {
      world.state.waypoint = waypoint;
      const pilot = pilotControl(world.state, waypoint);
      if (pilot.arrived || world.state.scanTarget || world.state.ship.docked) {
        input.clearWaypoint();
        world.state.waypoint = null;
      }
      return pilot;
    }
    world.state.waypoint = null;
    return { turn: input.turn(), thrust: input.thrusting(), brake: input.braking() };
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { turn: 0, thrust: false, brake: false }, true);
      return;
    }
    const flown = control();
    lastThrust = flown.thrust;
    const events = world.step(STEP, flown, false);
    if (events & EVENT_SURVEY) audio.scan();
    if (events & EVENT_ANOMALY) audio.scan();
    if (events & EVENT_POD) audio.pod();
    if (events & EVENT_FUEL_LOW) audio.warn();
    if (events & EVENT_SELL) audio.sell();
    if (events & EVENT_HIT) {
      audio.hit();
      announce(`Asteroid strike. Hull ${Math.max(0, Math.round(world.state.ship.hull))}.`);
    }
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    // The chart is a planning screen: the sector holds still while it is open.
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      if (world.state.mapOpen) accumulator = 0;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY) && !world.state.mapOpen) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, screen === SCREEN_PLAY && lastThrust && !world.state.mapOpen);
  }

  // Leaving the tab pauses a running game rather than letting the ship drift unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Starlight Salvage. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
