// The sector chart: a full-screen overlay the captain opens with M to plan the next leg.
// It draws the whole 3600x2000 sector to scale — planets with their survey state and
// resource, stations, unfound anomalies as faint question marks, the ship with its heading,
// and a dotted line to the target the chart recommends next (the nearest unsurveyed planet,
// or the nearest station when fuel runs low). Drawing only: it reads state and paints, it
// never mutates anything, and it shares the palette and font cache with the main renderer.

import { PALETTE, VIEW, WORLD } from './config.js';

const TAU = Math.PI * 2;
/** The chart's on-screen size: the sector fits a box this wide, centred. */
const CHART_WIDTH = 760;

function fitScale() {
  return CHART_WIDTH / WORLD.width;
}

/** The nearest unsurveyed planet, or null when the sector is fully charted. */
function nextPlanet(state) {
  let best = null;
  let bestDist = Infinity;
  for (const planet of state.planets) {
    if (planet.surveyed) continue;
    const d = Math.hypot(planet.x - state.ship.x, planet.y - state.ship.y);
    if (d < bestDist) { bestDist = d; best = planet; }
  }
  return best;
}

/** The nearest station, for the low-fuel recommendation. */
function nextStation(state) {
  let best = state.stations[0];
  let bestDist = Infinity;
  for (const station of state.stations) {
    const d = Math.hypot(station.x - state.ship.x, station.y - state.ship.y);
    if (d < bestDist) { bestDist = d; best = station; }
  }
  return best;
}

/**
 * Paint the chart over whatever is already on screen. `state` is the world's state and
 * `text` is the renderer's cached-label text helper. All coordinates are view-logical.
 */
export function drawStarmap(context, state, text) {
  const scale = fitScale();
  const chartHeight = WORLD.height * scale;
  const x0 = (VIEW.width - CHART_WIDTH) / 2;
  const y0 = (VIEW.height - chartHeight) / 2;

  // Dim the sector behind the chart.
  context.fillStyle = 'rgba(3, 5, 10, 0.82)';
  context.fillRect(0, 0, VIEW.width, VIEW.height);

  context.fillStyle = PALETTE.panel;
  context.fillRect(x0, y0, CHART_WIDTH, chartHeight);
  context.strokeStyle = PALETTE.panelEdge;
  context.lineWidth = 1;
  context.strokeRect(x0, y0, CHART_WIDTH, chartHeight);

  const px = (wx) => x0 + wx * scale;
  const py = (wy) => y0 + wy * scale;

  // Recommended target first, drawn under everything else so bodies sit on top of it.
  const lowFuel = state.ship.fuel < 30;
  const target = lowFuel ? nextStation(state) : nextPlanet(state);
  if (target) {
    context.strokeStyle = PALETTE.waypoint;
    context.lineWidth = 1.5;
    context.setLineDash([5, 7]);
    context.beginPath();
    context.moveTo(px(state.ship.x), py(state.ship.y));
    context.lineTo(px(target.x), py(target.y));
    context.stroke();
    context.setLineDash([]);
  }

  // Unfound anomalies as faint question marks — the chart promises something is there.
  for (const anomaly of state.anomalies) {
    if (anomaly.found) continue;
    text('?', px(anomaly.x), py(anomaly.y) + 6, 16, 'rgba(224, 170, 255, 0.5)', 'center');
  }

  // Drifting pods as small mint dots, so a far-off scoop can be planned into the leg.
  for (const pod of state.pods) {
    if (pod.taken) continue;
    context.fillStyle = PALETTE.pod;
    context.fillRect(px(pod.drawX) - 2, py(pod.drawY) - 2, 4, 4);
  }

  for (const planet of state.planets) {
    context.fillStyle = planet.surveyed ? PALETTE.scanRing : planet.color;
    context.beginPath();
    context.arc(px(planet.x), py(planet.y), Math.max(3, planet.radius * scale * 1.6), 0, TAU);
    context.fill();
    text(planet.name, px(planet.x), py(planet.y) - planet.radius * scale * 1.6 - 6, 13, planet.surveyed ? PALETTE.scanRing : PALETTE.text, 'center');
    text(planet.surveyed ? '✓' : planet.resource, px(planet.x), py(planet.y) + planet.radius * scale * 1.6 + 15, 12, planet.surveyed ? PALETTE.scanRing : PALETTE.muted, 'center');
  }

  for (const station of state.stations) {
    context.fillStyle = PALETTE.station;
    context.fillRect(px(station.x) - 4, py(station.y) - 4, 8, 8);
    text(station.name, px(station.x), py(station.y) + 20, 12, PALETTE.station, 'center');
  }

  // The ship as an arrow pointing where it is headed.
  context.save();
  context.translate(px(state.ship.x), py(state.ship.y));
  context.rotate(state.ship.angle);
  context.fillStyle = PALETTE.ship;
  context.beginPath();
  context.moveTo(9, 0);
  context.lineTo(-6, -5);
  context.lineTo(-6, 5);
  context.closePath();
  context.fill();
  context.restore();

  if (target) {
    const distance = Math.round(Math.hypot(target.x - state.ship.x, target.y - state.ship.y));
    const advice = lowFuel ? `Next leg: ${target.name} (station — fuel low)` : `Next leg: ${target.name}, ${distance} px out`;
    text(advice, VIEW.width / 2, y0 + chartHeight + 24, 16, PALETTE.credit, 'center');
  } else {
    text('Every planet charted. Fly home and cash in.', VIEW.width / 2, y0 + chartHeight + 24, 16, PALETTE.scanRing, 'center');
  }
  text(`${state.surveyed}/9 surveyed · ${state.found}/3 anomalies · M to close`, VIEW.width / 2, y0 - 12, 14, PALETTE.muted, 'center');
  text('KESTREL REACH — SECTOR CHART', VIEW.width / 2, y0 - 34, 20, PALETTE.text, 'center');

  // The legend, bottom-left of the chart: what each mark on the plot means.
  const legendX = x0 + 18;
  const legendY = y0 + chartHeight - 24 - LEGEND_ROWS.length * 20;
  text('LEGEND', legendX, legendY - 12, 14, PALETTE.muted, 'left');
  for (let i = 0; i < LEGEND_ROWS.length; i += 1) {
    const row = LEGEND_ROWS[i];
    context.fillStyle = row.color;
    context.beginPath();
    context.arc(legendX + 6, legendY + i * 20 - 4, 4, 0, TAU);
    context.fill();
    text(row.label, legendX + 18, legendY + i * 20, 13, PALETTE.muted, 'left');
  }
}

/** One legend row per chart mark, in the order the plot draws them. */
const LEGEND_ROWS = [
  { color: PALETTE.pod, label: 'salvage pod' },
  { color: PALETTE.anomaly, label: 'unfound anomaly (?)' },
  { color: PALETTE.station, label: 'station (square)' },
  { color: PALETTE.ship, label: 'your ship (arrow)' },
  { color: PALETTE.scanRing, label: 'surveyed planet ✓' },
];
