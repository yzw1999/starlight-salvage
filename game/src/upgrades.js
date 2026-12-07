// The shipyard: four upgrade lines the captain can buy with credits while docked at any
// station. Each line has three levels and a flat price per level; every stat the simulation
// reads (hold size, tank size, plating, drive power) is derived here in one place, so the
// world never hard-codes a capped number again. Buying is a pure state mutation plus a
// result code — the shop UI and the log entries are the caller's business.

/** Levels are 1-based here: index 0 is the price to go from level 0 to 1, and so on. */
export const UPGRADES = {
  cargo: {
    name: 'Cargo Hold',
    blurb: ' enlarges the hold by 12 units per level.',
    prices: [90, 210, 420],
  },
  tank: {
    name: 'Fuel Tank',
    blurb: ' holds 30 more fuel per level.',
    prices: [70, 160, 340],
  },
  plating: {
    name: 'Hull Plating',
    blurb: ' adds 30 max hull and softens asteroid strikes by 25% per level.',
    prices: [110, 240, 460],
  },
  drive: {
    name: 'Ion Drive',
    blurb: ' pushes 15% harder, raises top speed, and widens the scanner 40% per level.',
    prices: [130, 300, 560],
  },
  magnet: {
    name: 'Salvage Magnet',
    blurb: ' pulls pods in from 40% further away per level.',
    prices: [80, 190, 380],
  },
};

export const MAX_LEVEL = 3;

/** Per-level bonuses. */
export const BONUS = {
  cargo: 12,
  tank: 30,
  plating: 30,
  platingSoftening: 0.25,
  driveThrust: 0.15,
  driveSpeed: 0.08,
  driveScan: 0.4,
  magnet: 0.4,
};

export const RESULT_BOUGHT = 0;
export const RESULT_NOT_DOCKED = 1;
export const RESULT_MAXED = 2;
export const RESULT_NO_CREDITS = 3;

/** The hold size this run can carry, upgrades included. */
export function cargoCap(state) {
  return 40 + BONUS.cargo * state.upgrades.cargo;
}

/** The tank size this run refuels to, upgrades included. */
export function fuelMax(state) {
  return 100 + BONUS.tank * state.upgrades.tank;
}

/** The hull ceiling this run can be repaired to, upgrades included. */
export function hullMax(state) {
  return 100 + BONUS.plating * state.upgrades.plating;
}

/** Fraction of an asteroid's strike damage that gets through the plating. */
export function damageFactor(state) {
  return 1 - BONUS.platingSoftening * state.upgrades.plating;
}

/** Multiplier the ion drive applies to raw thrust. */
export function thrustFactor(state) {
  return 1 + BONUS.driveThrust * state.upgrades.drive;
}

/** Multiplier the ion drive applies to the top speed. */
export function speedFactor(state) {
  return 1 + BONUS.driveSpeed * state.upgrades.drive;
}

/** Survey reach in pixels beyond a body's radius, sensors included. */
export function surveyRange(state) {
  return Math.round(110 * (1 + BONUS.driveScan * state.upgrades.drive));
}

/** The radius a pod can be scooped from, magnet included. */
export function magnetScoop(state) {
  return 26 * (1 + BONUS.magnet * state.upgrades.magnet);
}

/** Price of the next level of `key`, or null when the line is maxed. */
export function nextPrice(state, key) {
  const level = state.upgrades[key];
  if (level >= MAX_LEVEL) return null;
  return UPGRADES[key].prices[level];
}

/**
 * Try to buy the next level of `key`. Returns a RESULT_* code; when it went through the
 * state is already updated and the credits are spent.
 */
export function buyUpgrade(state, key, docked) {
  if (!docked) return RESULT_NOT_DOCKED;
  const price = nextPrice(state, key);
  if (price === null) return RESULT_MAXED;
  if (state.credits < price) return RESULT_NO_CREDITS;
  state.credits -= price;
  state.upgrades[key] += 1;
  return RESULT_BOUGHT;
}

/** The shop panel's lines, one per upgrade, ready to draw. */
export function shopLines(state) {
  const lines = [];
  for (const [key, spec] of Object.entries(UPGRADES)) {
    const level = state.upgrades[key];
    const price = nextPrice(state, key);
    const status = price === null ? 'MAX' : `${price} cr`;
    lines.push(`[${key === 'cargo' ? 1 : key === 'tank' ? 2 : key === 'plating' ? 3 : 4}] ${spec.name} lv${level} → ${status}`);
  }
  return lines;
}
