// Salvage pods: sealed cargo containers knocked loose by old wrecks, drifting in slow,
// fixed orbits around the sector. Flying within tractor range scoops one up for a few
// units of whatever it is marked as carrying — the same resources the planets yield, so
// picking a pod up on the way to a scan is always a small win. Positions come from the
// world's seeded random stream, so every run of a seed lays the same pods in the same
// places and nothing here allocates after the reset.

import { WORLD } from './config.js';

export const POD_COUNT = 11;
export const POD_RADIUS = 9;
/** Close enough to scoop a pod, ship centre to pod centre. */
export const POD_SCOOP = 26;

const KINDS = ['ore', 'ice', 'gas', 'biomass', 'relic'];
/** How many units each kind's pod holds; relics are rarer cargo so pods carry fewer. */
const AMOUNTS = { ore: 3, ice: 4, gas: 2, biomass: 2, relic: 1 };
/** Weighted pick table: common resources more often, relics once in a while. */
const KIND_TABLE = ['ore', 'ore', 'ice', 'ice', 'gas', 'gas', 'biomass', 'biomass', 'relic'];

function clearSpots(pods) {
  for (const pod of pods) pod.clear = false;
}

/**
 * Lay every pod out from the seeded stream. `blocked` is the list of bodies pods must not
 * spawn inside (planets and stations) — each spawn keeps trying until it finds a clear
 * spot, exactly like the asteroids do.
 */
export function resetPods(pods, random, blocked) {
  clearSpots(pods);
  for (const pod of pods) {
    let ok = false;
    let tries = 0;
    while (!ok && tries < 60) {
      tries += 1;
      pod.x = 90 + random() * (WORLD.width - 180);
      pod.y = 90 + random() * (WORLD.height - 180);
      ok = true;
      for (const body of blocked) {
        if (ok && Math.hypot(pod.x - body.x, pod.y - body.y) < body.radius + 120) ok = false;
      }
    }
    pod.kind = KIND_TABLE[Math.floor(random() * KIND_TABLE.length)];
    pod.amount = AMOUNTS[pod.kind];
    pod.taken = false;
    pod.phase = random() * Math.PI * 2;
    pod.drawX = pod.x;
    pod.drawY = pod.y;
  }
}

/** Advance the pods' gentle bobbing; `elapsed` is the run clock, so it stays repeatable. */
export function updatePods(pods, elapsed) {
  for (const pod of pods) {
    if (pod.taken) continue;
    pod.drawX = pod.x;
    pod.drawY = pod.y + Math.sin(elapsed * 1.3 + pod.phase) * 4;
  }
}

/**
 * Scoop any pod the ship is overlapping. `scoop` is the reach radius (the salvage
 * magnet widens it). Returns { pod, gained } — `pod` is the scooped pod (already marked
 * taken) or null, `gained` the resource units awarded. The caller adds them to the hold:
 * this module never touches cargo.
 */
export function scoopPods(pods, ship, scoop) {
  const reach = scoop + 14;
  for (const pod of pods) {
    if (pod.taken) continue;
    if (Math.hypot(ship.x - pod.drawX, ship.y - pod.drawY) < reach) {
      pod.taken = true;
      return { pod, gained: pod.amount };
    }
  }
  return { pod: null, gained: 0 };
}

/** How many pods are still floating. */
export function remainingPods(pods) {
  let count = 0;
  for (const pod of pods) if (!pod.taken) count += 1;
  return count;
}

/** One fresh pod slot; the geometry is filled in by resetPods. */
export function makePod() {
  return { x: 0, y: 0, drawX: 0, drawY: 0, kind: 'ore', amount: 0, taken: false, phase: 0 };
}
