// The screenshot scenes behind ?shot=start|play|survey|end, and the autopilot that flies
// them (also what a mouse click's waypoint uses in the live game). Each scene plays the real
// rules forward from a fresh world for a fixed time or until a condition is met, steered by
// the autopilot, so the frame is what a short game really looks like and the same seed always
// gives the same frame.
import { SHIP, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 42;
const SURVEY_LIMIT_SECONDS = 180;
const END_LIMIT_SECONDS = 600;
const TAU = Math.PI * 2;

function wrapAngle(angle) {
  while (angle > Math.PI) angle -= TAU;
  while (angle < -Math.PI) angle += TAU;
  return angle;
}

/** The nearest unsurveyed planet, or null when all nine are charted. */
function nearestPlanet(state) {
  const ship = state.ship;
  let best = null;
  let bestDist = Infinity;
  for (const planet of state.planets) {
    if (planet.surveyed) continue;
    const d = Math.hypot(planet.x - ship.x, planet.y - ship.y);
    if (d < bestDist) { bestDist = d; best = planet; }
  }
  return best;
}

function nearestStation(state) {
  const ship = state.ship;
  let best = state.stations[0];
  let bestDist = Infinity;
  for (const station of state.stations) {
    const d = Math.hypot(station.x - ship.x, station.y - ship.y);
    if (d < bestDist) { bestDist = d; best = station; }
  }
  return best;
}

/**
 * Fly `state` toward `goal` ({x, y}) and stop there. Returns { turn, thrust, brake, arrived }.
 * The pilot brakes as it closes in, holds still while a scan runs, waits docked until the
 * tank is full, and turns away from any asteroid straight ahead.
 */
export function pilotControl(state, goal) {
  const ship = state.ship;
  const speed = Math.hypot(ship.vx, ship.vy);

  // Hold still while a scan runs: any thrust would break the survey.
  if (state.scanTarget) {
    return { turn: 0, thrust: false, brake: speed > 15, arrived: false };
  }
  // Wait docked until refuelled and the hold is sold: leaving early wastes the trip.
  if (ship.docked) {
    let total = 0;
    for (const key of ['ore', 'ice', 'gas', 'biomass', 'relic']) total += state.cargo[key];
    if (ship.fuel < 85 || total > 0) {
      return { turn: 0, thrust: false, brake: true, arrived: false };
    }
  }

  // An asteroid straight ahead: turn away from it and coast.
  for (const rock of state.asteroids) {
    const dx = rock.x - ship.x;
    const dy = rock.y - ship.y;
    const ahead = dx * Math.cos(ship.angle) + dy * Math.sin(ship.angle);
    const side = -dx * Math.sin(ship.angle) + dy * Math.cos(ship.angle);
    if (ahead > 0 && ahead < 230 && Math.abs(side) < rock.radius + 70) {
      return { turn: side >= 0 ? -1 : 1, thrust: false, brake: false, arrived: false };
    }
  }

  const dx = goal.x - ship.x;
  const dy = goal.y - ship.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 60 && speed < 30) return { turn: 0, thrust: false, brake: true, arrived: true };

  const wanted = Math.atan2(dy, dx);
  const diff = wrapAngle(wanted - ship.angle);
  const turn = diff > 0.18 ? 1 : diff < -0.18 ? -1 : 0;
  const aligned = Math.abs(diff) < 0.5;
  const brake = distance < 320 && speed > 90;
  const thrust = aligned && !brake && (distance > 130 || speed < 60);
  return { turn, thrust, brake, arrived: false };
}

/** Where the autopilot heads next: a station when fuel is low or the hold is full (a full
 * hold earns nothing), else the nearest unsurveyed planet. */
export function pilotGoal(state) {
  const ship = state.ship;
  if (ship.fuel < 30) return nearestStation(state);
  let total = 0;
  for (const key of ['ore', 'ice', 'gas', 'biomass', 'relic']) total += state.cargo[key];
  if (total >= SHIP.cargoCap) return nearestStation(state);
  const planet = nearestPlanet(state);
  if (planet) return planet;
  return nearestStation(state);
}

/** One autopilot step: pick the goal, fly it, and say whether the leg is done. */
function pilotStep(world, dt) {
  const state = world.state;
  const goal = state.waypoint ?? pilotGoal(state);
  const control = pilotControl(state, goal);
  const events = world.step(dt, control, false);
  if (control.arrived && state.waypoint) {
    state.waypoint = null;
  }
  return { events, control };
}

/**
 * Set `world` to the named scene (start, play, survey or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'survey' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { turn: 0, thrust: false, brake: false }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'survey') {
    for (let index = 0; index < SURVEY_LIMIT_SECONDS / STEP; index += 1) {
      pilotStep(world, STEP);
      const state = world.state;
      if (state.scanTarget && state.scanProgress > 0.45) {
        return { screen: SCREEN_PLAY, best: state.earned };
      }
      if (state.over) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.earned };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    const { events } = pilotStep(world, STEP);
    if (events & EVENT_OVER) break;
  }
  const state = world.state;
  const over = state.over !== null;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: state.earned };
}
