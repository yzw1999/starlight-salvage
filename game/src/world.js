// The game's rules and state, with no drawing and no browser in it: the ship, the sector's
// planets, stations, anomalies and asteroids, surveying, docking, cargo and credits, the
// discovery log, and winning or losing. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react without the world knowing about screens or
// sound. Nothing here allocates after createWorld returns.
import {
  ANOMALIES, ASTEROID, DOCK, PLANETS, PRICE, SHIP, STATIONS, SURVEY, WIN_SURVEYED, WORLD, YIELD,
} from './config.js';
import {
  buyUpgrade, cargoCap, damageFactor, fuelMax, hullMax, magnetScoop, RESULT_BOUGHT, RESULT_NOT_DOCKED,
  speedFactor, surveyRange, thrustFactor, UPGRADES,
} from './upgrades.js';
import { makePod, POD_COUNT, resetPods, scoopPods, updatePods } from './pods.js';

export const EVENT_HIT = 1;
export const EVENT_SURVEY = 2;
export const EVENT_DOCK = 4;
export const EVENT_SELL = 8;
export const EVENT_OVER = 16;
export const EVENT_ANOMALY = 32;
export const EVENT_FUEL_LOW = 64;
export const EVENT_POD = 128;

const STAR_COUNT = 380;
const NEBULA_COUNT = 9;
const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function speedOf(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

export function createWorld(random) {
  const ship = { x: 0, y: 0, vx: 0, vy: 0, angle: 0, fuel: SHIP.fuel, hull: SHIP.hull, invulnerable: 0, docked: null };
  const cargo = { ore: 0, ice: 0, gas: 0, biomass: 0, relic: 0 };
  const planets = PLANETS.map((p) => ({ ...p, surveyed: false }));
  const stations = STATIONS.map((s) => ({ ...s }));
  const anomalies = ANOMALIES.map((a) => ({ ...a, found: false }));
  const asteroids = [];
  for (let i = 0; i < ASTEROID.count; i += 1) {
    asteroids.push({ x: 0, y: 0, vx: 0, vy: 0, radius: 0, spin: 0, angle: 0 });
  }
  const stars = [];
  for (let i = 0; i < STAR_COUNT; i += 1) stars.push({ x: 0, y: 0, size: 0, phase: 0 });
  const nebulae = [];
  for (let i = 0; i < NEBULA_COUNT; i += 1) nebulae.push({ x: 0, y: 0, radius: 0, kind: 0 });
  const pods = [];
  for (let i = 0; i < POD_COUNT; i += 1) pods.push(makePod());

  const log = [];
  const state = {
    ship, cargo, planets, stations, anomalies, asteroids, stars, nebulae, log, pods,
    upgrades: { cargo: 0, tank: 0, plating: 0, drive: 0, magnet: 0 },
    mapOpen: false, shopOpen: false,
    credits: 0, earned: 0, surveyed: 0, found: 0, elapsed: 0,
    scanTarget: null, scanProgress: 0, waypoint: null, sellTimer: 0,
    over: null, fuelWarned: false,
  };

  function cargoTotal() {
    return cargo.ore + cargo.ice + cargo.gas + cargo.biomass + cargo.relic;
  }

  function addLog(text) {
    log.push({ t: state.elapsed, text });
    if (log.length > 40) log.shift();
  }

  function clearBody(bodies) {
    for (const body of bodies) {
      if (body.surveyed !== undefined) body.surveyed = false;
      if (body.found !== undefined) body.found = false;
    }
  }

  function reset() {
    ship.x = STATIONS[0].x + 110;
    ship.y = STATIONS[0].y;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = 0;
    ship.fuel = SHIP.fuel;
    ship.hull = SHIP.hull;
    ship.invulnerable = 0;
    ship.docked = null;
    cargo.ore = 0; cargo.ice = 0; cargo.gas = 0; cargo.biomass = 0; cargo.relic = 0;
    clearBody(planets);
    clearBody(anomalies);
    state.credits = 0;
    state.earned = 0;
    state.surveyed = 0;
    state.found = 0;
    state.elapsed = 0;
    state.scanTarget = null;
    state.scanProgress = 0;
    state.waypoint = null;
    state.sellTimer = 0;
    state.over = null;
    state.fuelWarned = false;
    state.mapOpen = false;
    state.shopOpen = false;
    state.upgrades.cargo = 0;
    state.upgrades.tank = 0;
    state.upgrades.plating = 0;
    state.upgrades.drive = 0;
    state.upgrades.magnet = 0;
    log.length = 0;
    for (const star of stars) {
      star.x = random() * WORLD.width;
      star.y = random() * WORLD.height;
      star.size = 0.6 + random() * 1.6;
      star.phase = random() * TAU;
    }
    for (const nebula of nebulae) {
      nebula.x = random() * WORLD.width;
      nebula.y = random() * WORLD.height;
      nebula.radius = 220 + random() * 320;
      nebula.kind = Math.floor(random() * 3);
    }
    for (const rock of asteroids) {
      let ok = false;
      let tries = 0;
      while (!ok && tries < 40) {
        tries += 1;
        rock.x = 120 + random() * (WORLD.width - 240);
        rock.y = 120 + random() * (WORLD.height - 240);
        ok = dist(rock.x, rock.y, ship.x, ship.y) > 320;
        for (const body of planets) if (ok && dist(rock.x, rock.y, body.x, body.y) < body.radius + 140) ok = false;
        for (const station of stations) if (ok && dist(rock.x, rock.y, station.x, station.y) < 220) ok = false;
      }
      const heading = random() * TAU;
      const pace = ASTEROID.minSpeed + random() * (ASTEROID.maxSpeed - ASTEROID.minSpeed);
      rock.vx = Math.cos(heading) * pace;
      rock.vy = Math.sin(heading) * pace;
      rock.radius = ASTEROID.minRadius + random() * (ASTEROID.maxRadius - ASTEROID.minRadius);
      rock.spin = (random() - 0.5) * 0.6;
      rock.angle = random() * TAU;
    }
    resetPods(pods, random, [...planets, ...stations]);
    addLog('Departed Port Meridian. Chart all 9 planets of Kestrel Reach.');
  }

  function nearestStation() {
    let best = stations[0];
    let bestDist = Infinity;
    for (const station of stations) {
      const d = dist(ship.x, ship.y, station.x, station.y);
      if (d < bestDist) { bestDist = d; best = station; }
    }
    return { station: best, distance: bestDist };
  }

  function scanTarget() {
    const speed = speedOf(ship);
    if (speed > SURVEY.maxSpeed) return null;
    const reach = surveyRange(state);
    for (const planet of planets) {
      if (planet.surveyed) continue;
      if (dist(ship.x, ship.y, planet.x, planet.y) < planet.radius + reach) return { kind: 'planet', body: planet };
    }
    const anomalyReach = 70 + (reach - SURVEY.range);
    for (const anomaly of anomalies) {
      if (anomaly.found) continue;
      if (dist(ship.x, ship.y, anomaly.x, anomaly.y) < anomaly.radius + anomalyReach) return { kind: 'anomaly', body: anomaly };
    }
    return null;
  }

  function finishScan(target) {
    const body = target.body;
    if (target.kind === 'planet') {
      body.surveyed = true;
      state.surveyed += 1;
      const resource = body.resource;
      const room = cargoCap(state) - cargoTotal();
      const taken = Math.min(YIELD[resource], Math.max(0, room));
      cargo[resource] += taken;
      addLog(`Surveyed ${body.name} (${body.type}) — +${taken} ${resource}${room < YIELD[resource] ? ' (hold full)' : ''}.`);
      if (resource === 'ice') {
        ship.fuel = Math.min(fuelMax(state), ship.fuel + 35);
        addLog('Melted surface ice — +35 fuel.');
      }
      return EVENT_SURVEY;
    }
    body.found = true;
    state.found += 1;
    const room = cargoCap(state) - cargoTotal();
    const taken = Math.min(YIELD.relic, Math.max(0, room));
    cargo.relic += taken;
    addLog(`Found ${body.name} — recovered +${taken} relic${taken === 1 ? '' : 's'}.`);
    return EVENT_ANOMALY;
  }

  function dockedStation() {
    for (const station of stations) {
      if (dist(ship.x, ship.y, station.x, station.y) < station.radius + DOCK.range) return station;
    }
    return null;
  }

  /**
   * One fixed step. `control` is { turn: -1|0|1, thrust: boolean, brake: boolean }.
   * With `harmless` set (the title screen's backdrop) the ship drifts but nothing is
   * surveyed, sold or lost. Returns EVENT_* flags.
   */
  function step(dt, control, harmless) {
    let events = 0;
    if (state.over) return events;
    state.elapsed += dt;

    // Steering and thrust. The ion drive multiplies both push and top speed.
    ship.angle += control.turn * SHIP.turn * dt;
    if (control.thrust && ship.fuel > 0) {
      ship.vx += Math.cos(ship.angle) * SHIP.thrust * thrustFactor(state) * dt;
      ship.vy += Math.sin(ship.angle) * SHIP.thrust * thrustFactor(state) * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelDrain * dt);
    }
    if (control.brake) {
      const speed = speedOf(ship);
      const cut = Math.min(speed, SHIP.brake * dt);
      if (speed > 0) {
        ship.vx -= (ship.vx / speed) * cut;
        ship.vy -= (ship.vy / speed) * cut;
      }
    }
    const drag = 1 - SHIP.drag * dt;
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = speedOf(ship);
    const topSpeed = SHIP.maxSpeed * speedFactor(state);
    if (speed > topSpeed) {
      ship.vx = (ship.vx / speed) * topSpeed;
      ship.vy = (ship.vy / speed) * topSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.4; }
    if (ship.x > WORLD.width - 40) { ship.x = WORLD.width - 40; ship.vx = -Math.abs(ship.vx) * 0.4; }
    if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.4; }
    if (ship.y > WORLD.height - 40) { ship.y = WORLD.height - 40; ship.vy = -Math.abs(ship.vy) * 0.4; }
    if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);

    // Planets and stations are solid: rest against them instead of flying through.
    for (const body of [...planets, ...stations]) {
      const d = dist(ship.x, ship.y, body.x, body.y);
      const min = body.radius + SHIP.radius;
      if (d < min && d > 0.01) {
        const nx = (ship.x - body.x) / d;
        const ny = (ship.y - body.y) / d;
        ship.x = body.x + nx * min;
        ship.y = body.y + ny * min;
        const inward = ship.vx * nx + ship.vy * ny;
        if (inward < 0) {
          ship.vx -= inward * nx;
          ship.vy -= inward * ny;
        }
      }
    }

    // Asteroids drift and wrap; a hit costs hull.
    for (const rock of asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      if (rock.x < -40) rock.x += WORLD.width + 80;
      if (rock.x > WORLD.width + 40) rock.x -= WORLD.width + 80;
      if (rock.y < -40) rock.y += WORLD.height + 80;
      if (rock.y > WORLD.height + 40) rock.y -= WORLD.height + 80;
      if (!harmless && ship.invulnerable === 0 && dist(ship.x, ship.y, rock.x, rock.y) < rock.radius + SHIP.radius) {
        ship.hull -= ASTEROID.damage * damageFactor(state);
        ship.invulnerable = 1.5;
        const away = Math.atan2(ship.y - rock.y, ship.x - rock.x);
        ship.vx += Math.cos(away) * 120;
        ship.vy += Math.sin(away) * 120;
        addLog(`Asteroid strike — hull ${Math.max(0, Math.round(ship.hull))}%.`);
        events |= EVENT_HIT;
        if (ship.hull <= 0) {
          state.over = 'wrecked';
          addLog('Hull breached. The salvage run ends here.');
          return events | EVENT_OVER;
        }
      }
    }

    // Pods bob even on the title screen so the backdrop stays honest; scooping waits.
    updatePods(pods, state.elapsed);
    if (harmless) return events;

    // Fuel warning, once per dip below 20.
    if (ship.fuel < 20 && !state.fuelWarned) {
      state.fuelWarned = true;
      addLog('Warning: fuel below 20. Reach a station or Glaciem.');
      events |= EVENT_FUEL_LOW;
    } else if (ship.fuel >= 40) state.fuelWarned = false;

    // Docking: refuel, repair, sell cargo — to the upgraded tank and hull ceilings.
    const station = dockedStation();
    ship.docked = station;
    if (station) {
      if (ship.fuel < fuelMax(state)) ship.fuel = Math.min(fuelMax(state), ship.fuel + DOCK.refuel * dt);
      if (ship.hull < hullMax(state)) ship.hull = Math.min(hullMax(state), ship.hull + 4 * dt);
      if (cargoTotal() > 0) {
        state.sellTimer += dt;
        if (state.sellTimer >= DOCK.sellDelay) {
          state.sellTimer = 0;
          let value = 0;
          const parts = [];
          for (const key of ['ore', 'ice', 'gas', 'biomass', 'relic']) {
            if (cargo[key] > 0) {
              value += cargo[key] * PRICE[key];
              parts.push(`${cargo[key]} ${key}`);
              cargo[key] = 0;
            }
          }
          state.credits += value;
          state.earned += value;
          addLog(`Sold ${parts.join(', ')} at ${station.name} — +${value} cr.`);
          events |= EVENT_SELL;
        }
      } else state.sellTimer = 0;
      if (events & EVENT_SELL) events |= EVENT_DOCK;
    } else state.sellTimer = 0;

    // Salvage pods: scoop when flown near, only into real hold room; the magnet widens the reach.
    const scoop = scoopPods(pods, ship, magnetScoop(state));
    if (scoop.pod) {
      const room = cargoCap(state) - cargoTotal();
      const taken = Math.min(scoop.gained, Math.max(0, room));
      if (taken > 0) cargo[scoop.pod.kind] += taken;
      addLog(`Scooped a drifting pod — +${taken} ${scoop.pod.kind}${taken < scoop.gained ? ' (hold full)' : ''}.`);
      events |= EVENT_POD;
    }

    // Surveying: hold still near a body and the scan completes.
    const target = scanTarget();
    if (target && state.scanTarget === target.body) {
      state.scanProgress += dt / SURVEY.seconds;
      if (state.scanProgress >= 1) {
        state.scanProgress = 0;
        state.scanTarget = null;
        events |= finishScan(target);
        if (state.surveyed >= WIN_SURVEYED) {
          state.over = 'win';
          addLog(`Sector charted: all ${WIN_SURVEYED} planets surveyed.`);
          return events | EVENT_OVER;
        }
      }
    } else {
      state.scanTarget = target ? target.body : null;
      state.scanProgress = target ? state.scanProgress : 0;
    }

    // Stranded: no fuel, barely moving, nowhere near a station.
    if (ship.fuel <= 0 && speedOf(ship) < 5 && nearestStation().distance > 500) {
      state.over = 'stranded';
      addLog('Fuel exhausted, adrift far from any station.');
      return events | EVENT_OVER;
    }
    return events;
  }

  /**
   * Try to buy the next level of a shipyard upgrade (`'cargo' | 'tank' | 'plating' | 'drive'`).
   * Passes the RESULT_* code straight through so the caller can say why a purchase failed;
   * a successful buy is logged here, where the credits were spent.
   */
  function purchase(key) {
    if (!UPGRADES[key]) return RESULT_NOT_DOCKED;
    const docked = dockedStation() !== null;
    const result = buyUpgrade(state, key, docked);
    if (result === RESULT_BOUGHT) addLog(`Shipyard: ${UPGRADES[key].name} now level ${state.upgrades[key]}.`);
    return result;
  }

  reset();
  return { state, reset, step, cargoTotal, nearestStation, purchase };
}
