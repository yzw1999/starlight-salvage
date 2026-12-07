// Every tuning number, colour and world definition in one place. The view is a fixed
// 1280x720 logical area; the camera follows the ship across a 3600x2000 sector, so no rule
// below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 3600, height: 2000 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SHIP = {
  radius: 14,
  turn: 3.4, // radians per second
  thrust: 240, // px per second squared
  brake: 320,
  drag: 0.12, // velocity kept per second is (1 - drag) while coasting
  maxSpeed: 300,
  fuelDrain: 1.1, // fuel per second of thrust
  hull: 100,
  fuel: 100,
  cargoCap: 40,
};

export const SURVEY = {
  range: 110, // beyond a body's radius: close enough to scan
  maxSpeed: 70, // must be drifting this slowly to hold a scan
  seconds: 1.6, // a scan takes this long
};

export const DOCK = { range: 130, refuel: 26, sellDelay: 0.5 };

export const ASTEROID = { count: 22, minRadius: 9, maxRadius: 20, minSpeed: 10, maxSpeed: 30, damage: 14 };

/** Credits paid per unit of cargo when it is sold at a station. */
export const PRICE = { ore: 6, ice: 4, gas: 8, biomass: 10, relic: 25 };

/** What a survey hauls in, by body type. */
export const YIELD = { ore: 8, ice: 8, gas: 6, biomass: 6, relic: 2 };

/** Win when this many planets are surveyed. */
export const WIN_SURVEYED = 9;

export const PLANETS = [
  { name: 'Aurelia Prime', type: 'terran', resource: 'biomass', x: 620, y: 420, radius: 64, color: '#5fae6e', ring: '#8fd0a0' },
  { name: 'Kethra', type: 'desert', resource: 'ore', x: 1180, y: 260, radius: 52, color: '#d9a05b', ring: '#e8c48d' },
  { name: 'Glaciem', type: 'ice', resource: 'ice', x: 1750, y: 520, radius: 58, color: '#a8d8e8', ring: '#d4edf5' },
  { name: 'Vorth', type: 'volcanic', resource: 'ore', x: 2350, y: 300, radius: 48, color: '#e05b4b', ring: '#f08a6e' },
  { name: 'Nereid', type: 'ocean', resource: 'biomass', x: 2950, y: 620, radius: 66, color: '#4b8fd9', ring: '#7fb5e8' },
  { name: 'Thalos', type: 'gas giant', resource: 'gas', x: 900, y: 1150, radius: 92, color: '#c9a86a', ring: '#e0c896' },
  { name: 'Cinder', type: 'barren', resource: 'relic', x: 1520, y: 1420, radius: 44, color: '#9a8f85', ring: '#b8ada1' },
  { name: 'Verdant', type: 'jungle', resource: 'biomass', x: 2200, y: 1250, radius: 60, color: '#4da34d', ring: '#7cc47c' },
  { name: 'Halcyon', type: 'crystal', resource: 'relic', x: 3050, y: 1480, radius: 50, color: '#b48ae0', ring: '#cfaef0' },
];

export const STATIONS = [
  { name: 'Port Meridian', x: 340, y: 950, radius: 46 },
  { name: 'Outpost K-7', x: 2650, y: 980, radius: 40 },
];

export const ANOMALIES = [
  { name: 'Derelict Freighter', x: 1450, y: 850, radius: 26 },
  { name: 'Ancient Signal', x: 2050, y: 700, radius: 24 },
  { name: 'Abandoned Relay', x: 3300, y: 1150, radius: 24 },
];

export const PALETTE = {
  backdrop: '#05070f',
  deep: '#0a0e1e',
  nebulaA: '#1c2a55',
  nebulaB: '#3a1c4d',
  nebulaC: '#123f3a',
  star: '#eef1f5',
  text: '#eef1f5',
  muted: '#9aa5b8',
  dim: '#6b7688',
  panel: 'rgba(10, 16, 32, 0.88)',
  panelEdge: '#2a3a5c',
  ship: '#ffd166',
  shipEdge: '#f4a259',
  thrust: '#ff9f43',
  fuel: '#4fc3f7',
  hull: '#7ee787',
  danger: '#ff6b6b',
  credit: '#f2c94c',
  cargo: '#b48ae0',
  waypoint: '#4fc3f7',
  station: '#7fd4ff',
  anomaly: '#e0aaff',
  asteroid: '#8b93a3',
  scanRing: '#7ee787',
  logLine: '#c8d2e0',
  pod: '#8fe3c0',
  podEdge: '#c4f2df',
  shopOk: '#7ee787',
  shopPoor: '#ff6b6b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'starlight-salvage.best';

/** The sector's display name. */
export const SECTOR = 'Kestrel Reach';
