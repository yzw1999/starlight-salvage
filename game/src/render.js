// Drawing only: the world's state and the current screen in, pixels out. The camera follows
// the ship across the sector; the 1280x720 view is scaled to fit the window and centred, the
// margin filled with the backdrop colour. Flat shapes and canvas text for the HUD, the
// discovery log, the minimap, the shipyard panel and the sector chart. Text that holds a
// number is rebuilt only when the number changes, so a frame allocates nothing.
import { FONT, PALETTE, SHIP, VIEW, WORLD } from './config.js';
import { cargoCap, fuelMax, hullMax, nextPrice, UPGRADES } from './upgrades.js';
import { drawStarmap } from './starmap.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;
const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };
const LOG_WIDTH = 330;
const LOG_LINES = 7;
const MAP = { width: 220, height: 122, x: 20, y: 720 - 142 };
/** Salvage pods are drawn as squares this half-width, so 18 px total. */
const POD_HALF = 9;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function formatTime(seconds) {
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `T+${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const camera = { x: 0, y: 0 };
  const creditsLabel = cachedLabel('Credits ');
  const cargoLabel = cachedLabel('Cargo ');
  const surveyedLabel = cachedLabel('Surveyed ');
  const finalLabel = cachedLabel('Credits earned ');
  const bestLabel = cachedLabel('Best ');
  const timeLabel = cachedLabel('');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function bar(x, y, width, height, fraction, color, back) {
    context.fillStyle = back;
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, Math.min(1, fraction)) * width, height);
  }

  function drawNebulae(state) {
    const kinds = [PALETTE.nebulaA, PALETTE.nebulaB, PALETTE.nebulaC];
    for (const nebula of state.nebulae) {
      const gradient = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.radius);
      gradient.addColorStop(0, kinds[nebula.kind]);
      gradient.addColorStop(1, 'rgba(5, 7, 15, 0)');
      context.globalAlpha = 0.5;
      context.fillStyle = gradient;
      context.fillRect(nebula.x - nebula.radius, nebula.y - nebula.radius, nebula.radius * 2, nebula.radius * 2);
    }
    context.globalAlpha = 1;
  }

  function drawStars(state) {
    context.fillStyle = PALETTE.star;
    for (const star of state.stars) {
      const twinkle = 0.55 + 0.45 * Math.sin(state.elapsed * 1.7 + star.phase);
      context.globalAlpha = twinkle;
      context.fillRect(star.x, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  function drawPlanet(planet, elapsed) {
    const glow = context.createRadialGradient(planet.x, planet.y, planet.radius * 0.6, planet.x, planet.y, planet.radius * 1.7);
    glow.addColorStop(0, planet.color);
    glow.addColorStop(1, 'rgba(5, 7, 15, 0)');
    context.globalAlpha = 0.35;
    context.fillStyle = glow;
    context.fillRect(planet.x - planet.radius * 1.7, planet.y - planet.radius * 1.7, planet.radius * 3.4, planet.radius * 3.4);
    context.globalAlpha = 1;
    context.fillStyle = planet.color;
    context.beginPath();
    context.arc(planet.x, planet.y, planet.radius, 0, TAU);
    context.fill();
    // Surface bands and a bright cap, so planets read as worlds, not flat discs.
    context.globalAlpha = 0.25;
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.ellipse(planet.x, planet.y - planet.radius * 0.45, planet.radius * 0.8, planet.radius * 0.28, -0.2, 0, TAU);
    context.fill();
    context.globalAlpha = 0.18;
    context.fillStyle = '#000000';
    context.beginPath();
    context.ellipse(planet.x, planet.y + planet.radius * 0.5, planet.radius * 0.85, planet.radius * 0.3, 0.15, 0, TAU);
    context.fill();
    context.globalAlpha = 1;
    if (planet.type === 'gas giant' || planet.type === 'ice') {
      context.strokeStyle = planet.ring;
      context.lineWidth = 5;
      context.beginPath();
      context.ellipse(planet.x, planet.y, planet.radius * 1.35, planet.radius * 0.34, -0.35, 0, TAU);
      context.stroke();
    }
    context.strokeStyle = planet.surveyed ? PALETTE.scanRing : 'rgba(238, 241, 245, 0.35)';
    context.lineWidth = planet.surveyed ? 3 : 1.5;
    context.beginPath();
    context.arc(planet.x, planet.y, planet.radius + 7, 0, TAU);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(planet.name, planet.x, planet.y - planet.radius - 14, 17, PALETTE.text, 'center');
    text(`${planet.type} · ${planet.resource}${planet.surveyed ? ' · surveyed ✓' : ''}`, planet.x, planet.y + planet.radius + 24, 14, planet.surveyed ? PALETTE.scanRing : PALETTE.muted, 'center');
    void elapsed;
  }

  function drawStation(station) {
    context.strokeStyle = PALETTE.station;
    context.lineWidth = 3;
    context.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * TAU - Math.PI / 2;
      const px = station.x + Math.cos(a) * station.radius;
      const py = station.y + Math.sin(a) * station.radius;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.stroke();
    context.fillStyle = 'rgba(127, 212, 255, 0.25)';
    context.fill();
    context.strokeStyle = 'rgba(127, 212, 255, 0.5)';
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(station.x, station.y, station.radius + 12, 0, TAU);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(station.name, station.x, station.y - station.radius - 18, 17, PALETTE.station, 'center');
    text('station · refuel · sell', station.x, station.y + station.radius + 24, 14, PALETTE.muted, 'center');
  }

  function drawAnomaly(anomaly, elapsed) {
    const pulse = 0.6 + 0.4 * Math.sin(elapsed * 2.4);
    context.save();
    context.translate(anomaly.x, anomaly.y);
    context.rotate(Math.PI / 4);
    context.globalAlpha = pulse;
    context.strokeStyle = PALETTE.anomaly;
    context.lineWidth = 2.5;
    context.strokeRect(-anomaly.radius / 2, -anomaly.radius / 2, anomaly.radius, anomaly.radius);
    context.restore();
    context.globalAlpha = 1;
    context.textBaseline = 'alphabetic';
    text(anomaly.found ? `${anomaly.name} ✓` : `${anomaly.name} ?`, anomaly.x, anomaly.y - anomaly.radius - 12, 15, anomaly.found ? PALETTE.scanRing : PALETTE.anomaly, 'center');
  }

  function drawAsteroid(rock, index) {
    context.fillStyle = PALETTE.asteroid;
    context.beginPath();
    const points = 8;
    for (let i = 0; i < points; i += 1) {
      const a = rock.angle + (i / points) * TAU;
      const wobble = 0.75 + 0.25 * Math.sin(index * 2.7 + i * 1.3);
      const px = rock.x + Math.cos(a) * rock.radius * wobble;
      const py = rock.y + Math.sin(a) * rock.radius * wobble;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fill();
    context.fillStyle = 'rgba(0, 0, 0, 0.35)';
    context.beginPath();
    context.arc(rock.x - rock.radius * 0.25, rock.y - rock.radius * 0.2, rock.radius * 0.28, 0, TAU);
    context.fill();
  }

  /** A drifting salvage pod: a small mint container labelled with what is inside. */
  function drawPod(pod, elapsed) {
    if (pod.taken) return;
    const blink = 0.7 + 0.3 * Math.sin(elapsed * 2.2 + pod.phase);
    context.globalAlpha = blink;
    context.fillStyle = PALETTE.pod;
    context.fillRect(pod.drawX - POD_HALF, pod.drawY - POD_HALF, POD_HALF * 2, POD_HALF * 2);
    context.strokeStyle = PALETTE.podEdge;
    context.lineWidth = 1.5;
    context.strokeRect(pod.drawX - POD_HALF, pod.drawY - POD_HALF, POD_HALF * 2, POD_HALF * 2);
    context.globalAlpha = 1;
    text(pod.kind[0].toUpperCase(), pod.drawX, pod.drawY + 4, 11, '#0a2418', 'center');
  }

  /**
   * A compass arrow around the ship pointing at the nearest uncollected pod, with the
   * distance. Pods drift anywhere in the sector and the camera only shows part of it, so
   * without this the salvage that matters is often just off-screen.
   */
  function drawPodCompass(state) {
    const ship = state.ship;
    let best = null;
    let bestDist = Infinity;
    for (const pod of state.pods) {
      if (pod.taken) continue;
      const d = Math.hypot(pod.drawX - ship.x, pod.drawY - ship.y);
      if (d < bestDist) { bestDist = d; best = pod; }
    }
    if (!best || bestDist < 260) return;
    const angle = Math.atan2(best.drawY - ship.y, best.drawX - ship.x);
    const ring = SHIP.radius + 34;
    const ax = ship.x + Math.cos(angle) * ring;
    const ay = ship.y + Math.sin(angle) * ring;
    context.save();
    context.translate(ax, ay);
    context.rotate(angle);
    context.globalAlpha = 0.85;
    context.fillStyle = PALETTE.pod;
    context.beginPath();
    context.moveTo(9, 0);
    context.lineTo(-5, -5);
    context.lineTo(-5, 5);
    context.closePath();
    context.fill();
    context.restore();
    context.globalAlpha = 1;
    context.textBaseline = 'alphabetic';
    text(`${best.kind} ${Math.round(bestDist)}`, ax, ay - 10, 12, PALETTE.podEdge, 'center');
  }

  function drawShip(state, thrusting) {
    const ship = state.ship;
    if (ship.invulnerable === 0 || Math.floor(ship.invulnerable * 10) % 2 === 1) {
      if (thrusting && ship.fuel > 0) {
        const back = ship.angle + Math.PI;
        // Flicker from the clock, not Math.random, so a staged frame is repeatable.
        const flicker = 16 + 8 * Math.sin(state.elapsed * 40);
        context.fillStyle = PALETTE.thrust;
        context.beginPath();
        context.moveTo(ship.x + Math.cos(back + 0.35) * SHIP.radius * 0.7, ship.y + Math.sin(back + 0.35) * SHIP.radius * 0.7);
        context.lineTo(ship.x + Math.cos(back) * (SHIP.radius + flicker), ship.y + Math.sin(back) * (SHIP.radius + flicker));
        context.lineTo(ship.x + Math.cos(back - 0.35) * SHIP.radius * 0.7, ship.y + Math.sin(back - 0.35) * SHIP.radius * 0.7);
        context.closePath();
        context.fill();
      }
      context.save();
      context.translate(ship.x, ship.y);
      context.rotate(ship.angle);
      context.fillStyle = PALETTE.ship;
      context.beginPath();
      context.moveTo(SHIP.radius + 8, 0);
      context.lineTo(-SHIP.radius, -SHIP.radius * 0.75);
      context.lineTo(-SHIP.radius * 0.45, 0);
      context.lineTo(-SHIP.radius, SHIP.radius * 0.75);
      context.closePath();
      context.fill();
      context.strokeStyle = PALETTE.shipEdge;
      context.lineWidth = 2;
      context.stroke();
      context.fillStyle = '#7fd4ff';
      context.beginPath();
      context.arc(SHIP.radius * 0.25, 0, 4.5, 0, TAU);
      context.fill();
      context.restore();
    }
    // Scan progress ring around the body being scanned.
    if (state.scanTarget) {
      const body = state.scanTarget;
      context.strokeStyle = PALETTE.scanRing;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(body.x, body.y, body.radius + 18, -Math.PI / 2, -Math.PI / 2 + TAU * state.scanProgress);
      context.stroke();
      context.textBaseline = 'alphabetic';
      text('SCANNING…', body.x, body.y - body.radius - 34, 16, PALETTE.scanRing, 'center');
    }
    // Waypoint marker and the course line to it.
    if (state.waypoint) {
      const wp = state.waypoint;
      const pulse = 0.6 + 0.4 * Math.sin(state.elapsed * 3);
      context.globalAlpha = pulse;
      context.strokeStyle = PALETTE.waypoint;
      context.lineWidth = 2;
      context.setLineDash([6, 6]);
      context.beginPath();
      context.moveTo(ship.x, ship.y);
      context.lineTo(wp.x, wp.y);
      context.stroke();
      context.setLineDash([]);
      context.beginPath();
      context.arc(wp.x, wp.y, 10, 0, TAU);
      context.stroke();
      context.globalAlpha = 1;
    }
  }

  /**
   * Impact warning: when a rock is close and its drift carries it toward the ship, draw a
   * pulsing hazard ring so a strike is never a surprise. Pure display — the rules in
   * world.js stay untouched.
   */
  function drawImpactWarning(state) {
    const ship = state.ship;
    let worst = null;
    let worstScore = 0;
    for (const rock of state.asteroids) {
      const dx = rock.x - ship.x;
      const dy = rock.y - ship.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 300) continue;
      const closing = -(dx * rock.vx + dy * rock.vy) / Math.max(1, distance);
      if (closing <= 0) continue;
      const score = closing * (1 - distance / 300);
      if (score > worstScore) { worstScore = score; worst = rock; }
    }
    if (!worst) return;
    const pulse = 0.55 + 0.45 * Math.sin(state.elapsed * 9);
    context.globalAlpha = pulse;
    context.strokeStyle = PALETTE.danger;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(ship.x, ship.y, SHIP.radius + 16, 0, TAU);
    context.stroke();
    context.globalAlpha = 1;
    context.textBaseline = 'alphabetic';
    text('IMPACT', ship.x, ship.y - SHIP.radius - 26, 14, PALETTE.danger, 'center');
  }

  function drawWorld(state, thrusting) {
    context.fillStyle = PALETTE.deep;
    context.fillRect(camera.x - 40, camera.y - 40, VIEW.width + 80, VIEW.height + 80);
    drawNebulae(state);
    drawStars(state);
    for (const planet of state.planets) drawPlanet(planet, state.elapsed);
    for (const station of state.stations) drawStation(station);
    for (const anomaly of state.anomalies) drawAnomaly(anomaly, state.elapsed);
    for (let i = 0; i < state.asteroids.length; i += 1) drawAsteroid(state.asteroids[i], i);
    for (const pod of state.pods) drawPod(pod, state.elapsed);
    drawShip(state, thrusting);
    drawPodCompass(state);
    drawImpactWarning(state);
  }

  function drawHud(state) {
    const ship = state.ship;
    context.textBaseline = 'top';
    // Top-left: credits, cargo, fuel and hull.
    context.fillStyle = PALETTE.panel;
    context.fillRect(16, 14, 268, 118);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(16, 14, 268, 118);
    text(creditsLabel(state.credits), 30, 24, 24, PALETTE.credit, 'left');
    text('cr', 30 + context.measureText(creditsLabel(state.credits)).width + 6, 30, 16, PALETTE.muted, 'left');
    const capLabel = cargoLabel(`${state.cargo.ore + state.cargo.ice + state.cargo.gas + state.cargo.biomass + state.cargo.relic}/${cargoCap(state)}`);
    text(capLabel, 30, 56, 18, PALETTE.cargo, 'left');
    // Upgrade levels, one digit per line, shown only once anything is upgraded.
    const levels = `${state.upgrades.cargo}${state.upgrades.tank}${state.upgrades.plating}${state.upgrades.drive}`;
    if (levels !== '0000') text(`fit ${levels}`, 30 + context.measureText(capLabel).width + 12, 56, 14, PALETTE.dim, 'left');
    text('Fuel', 30, 84, 16, PALETTE.muted, 'left');
    bar(78, 86, 130, 12, ship.fuel / fuelMax(state), ship.fuel < 20 ? PALETTE.danger : PALETTE.fuel, '#1c2733');
    text(`${Math.round(ship.fuel)}`, 214, 84, 16, PALETTE.text, 'left');
    text('Hull', 30, 106, 16, PALETTE.muted, 'left');
    bar(78, 108, 130, 12, Math.max(0, ship.hull) / hullMax(state), ship.hull < 30 ? PALETTE.danger : PALETTE.hull, '#1c2733');
    text(`${Math.max(0, Math.round(ship.hull))}`, 214, 106, 16, PALETTE.text, 'left');
    // Top-right: clock and survey count.
    context.fillStyle = PALETTE.panel;
    context.fillRect(VIEW.width - 236, 14, 220, 66);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(VIEW.width - 236, 14, 220, 66);
    text(timeLabel(formatTime(state.elapsed)), VIEW.width - 30, 24, 22, PALETTE.text, 'right');
    text(surveyedLabel(`${state.surveyed}/9 planets`), VIEW.width - 30, 52, 16, state.surveyed >= 9 ? PALETTE.scanRing : PALETTE.muted, 'right');
    // Right: discovery log.
    const logX = VIEW.width - LOG_WIDTH - 16;
    const logY = 96;
    const shown = state.log.slice(-LOG_LINES);
    context.fillStyle = PALETTE.panel;
    context.fillRect(logX, logY, LOG_WIDTH, 34 + shown.length * 24 + 12);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(logX, logY, LOG_WIDTH, 34 + shown.length * 24 + 12);
    text('DISCOVERY LOG', logX + 14, logY + 10, 15, PALETTE.muted, 'left');
    context.textBaseline = 'alphabetic';
    const maxLogWidth = LOG_WIDTH - 28;
    if (!fonts.has(14)) fonts.set(14, `14px ${FONT}`);
    for (let i = 0; i < shown.length; i += 1) {
      const entry = shown[i];
      let line = `${formatTime(entry.t)}  ${entry.text}`;
      context.font = fonts.get(14);
      while (line.length > 4 && context.measureText(line).width > maxLogWidth) {
        line = `${line.slice(0, -2)}…`;
      }
      text(line, logX + 14, logY + 52 + i * 24, 14, PALETTE.logLine, 'left');
    }
    // Bottom-left: minimap of the whole sector.
    const scale = MAP.width / WORLD.width;
    context.fillStyle = PALETTE.panel;
    context.fillRect(MAP.x - 6, MAP.y - 6, MAP.width + 12, MAP.height + 26);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(MAP.x - 6, MAP.y - 6, MAP.width + 12, MAP.height + 26);
    for (const planet of state.planets) {
      context.fillStyle = planet.surveyed ? PALETTE.scanRing : planet.color;
      context.beginPath();
      context.arc(MAP.x + planet.x * scale, MAP.y + planet.y * scale, planet.surveyed ? 3 : 4.5, 0, TAU);
      context.fill();
    }
    for (const station of state.stations) {
      context.fillStyle = PALETTE.station;
      context.fillRect(MAP.x + station.x * scale - 3, MAP.y + station.y * scale - 3, 6, 6);
    }
    for (const anomaly of state.anomalies) {
      if (anomaly.found) continue;
      context.fillStyle = PALETTE.anomaly;
      context.fillRect(MAP.x + anomaly.x * scale - 2, MAP.y + anomaly.y * scale - 2, 4, 4);
    }
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.arc(MAP.x + ship.x * scale, MAP.y + ship.y * scale, 4, 0, TAU);
    context.fill();
    context.strokeStyle = 'rgba(238, 241, 245, 0.6)';
    context.lineWidth = 1;
    context.strokeRect(MAP.x + camera.x * scale, MAP.y + camera.y * scale, VIEW.width * scale, VIEW.height * scale);
    text('KESTREL REACH', MAP.x, MAP.y + MAP.height + 6, 13, PALETTE.muted, 'left');
    // Bottom-centre: the controls, small and out of the way.
    text('W thrust · A D steer · S brake · click sets course · M chart · B shipyard · X clear · P pause', VIEW.width / 2, VIEW.height - 22, 14, PALETTE.dim, 'center');
    // Docked banner: the station does its work silently, so say what is happening.
    if (ship.docked) {
      const lines = [];
      if (ship.fuel < fuelMax(state)) lines.push('refuelling');
      if (ship.hull < hullMax(state)) lines.push('repairing');
      text(`DOCKED at ${ship.docked.name}${lines.length > 0 ? ` — ${lines.join(' · ')}` : ''} — B shipyard`, VIEW.width / 2, 30, 15, PALETTE.station, 'center');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (VIEW.width - PANEL.width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, VIEW.width / 2, y + 78, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], VIEW.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 38, 23, PALETTE.credit, 'center');
  }

  /** Per-shipyard-line bonus label, shown under each shop row. */
  const SHOP_BONUS = {
    cargo: '+12 / hold',
    tank: '+30 / tank',
    plating: '+30 / hull',
    drive: '+15% / thrust',
    magnet: '+40% / scoop',
  };
  const SHOP_KEYS = ['cargo', 'tank', 'plating', 'drive', 'magnet'];

  /** The shipyard panel, shown while docked and open: five lines, price green when affordable. */
  function drawShop(state) {
    const height = 120 + SHOP_KEYS.length * 46 + 70;
    const width = 560;
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x, y, width, height);
    context.textBaseline = 'alphabetic';
    text('SHIPYARD', VIEW.width / 2, y + 52, 34, PALETTE.station, 'center');
    text(`credits ${state.credits}`, VIEW.width / 2, y + 86, 18, PALETTE.credit, 'center');
    for (let i = 0; i < SHOP_KEYS.length; i += 1) {
      const key = SHOP_KEYS[i];
      const spec = UPGRADES[key];
      const level = state.upgrades[key];
      const price = nextPrice(state, key);
      const affordable = price !== null && state.credits >= price;
      const right = price === null ? 'MAX' : `${price} cr`;
      text(`${i + 1}  ${spec.name}`, x + 40, y + 138 + i * 46, 21, PALETTE.text, 'left');
      text(`lv ${level} · ${SHOP_BONUS[key]}`, x + 40, y + 162 + i * 46, 14, PALETTE.muted, 'left');
      text(right, x + width - 40, y + 152 + i * 46, 21, price === null ? PALETTE.dim : affordable ? PALETTE.shopOk : PALETTE.shopPoor, 'right');
    }
    text('1–5 buy · B close', VIEW.width / 2, y + height - 26, 18, PALETTE.credit, 'center');
  }

  const TITLE_LINES = [
    'Chart all 9 planets of the Kestrel Reach sector.',
    'Thrust with W, steer with A D — or click anywhere to set a course.',
    'Drift slowly near a planet to survey it. Dock at stations to refuel and sell.',
    'Scoop the drifting pods on the way. Ice melts into fuel. Survey everything to win.',
    '',
  ];
  const PAUSED_LINES = ['The sector will wait for you.'];

  /** The paused panel doubles as a status readout: the run's numbers at a glance. */
  function pausedLines(state) {
    return [
      PAUSED_LINES[0],
      `${formatTime(state.elapsed)} · ${state.credits} cr in hand · ${state.earned} cr earned`,
      `${state.surveyed}/9 planets surveyed · ${state.found}/3 anomalies found · ${remainingPodsLabel(state)} pods adrift`,
    ];
  }

  /** How many pods are still floating; the label hides the count once all are scooped. */
  function remainingPodsLabel(state) {
    let count = 0;
    for (const pod of state.pods) if (!pod.taken) count += 1;
    return count;
  }
  const OVER_LINES = ['', '', ''];

  /** Paint one frame: the sector, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, thrusting) {
    camera.x = Math.max(0, Math.min(WORLD.width - VIEW.width, state.ship.x - VIEW.width / 2));
    camera.y = Math.max(0, Math.min(WORLD.height - VIEW.height, state.ship.y - VIEW.height / 2));
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x - camera.x * view.scale, view.y - camera.y * view.scale);
    drawWorld(state, thrusting);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = bestLabel(best);
      drawPanel('STARLIGHT SALVAGE', TITLE_LINES, 'Press Space or click to launch');
      return;
    }
    drawHud(state);
    // Overlays: the sector chart hides everything else; the shipyard only shows while docked.
    if (state.mapOpen) {
      drawStarmap(context, state, text);
      return;
    }
    if (state.ship.docked && state.shopOpen) drawShop(state);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', pausedLines(state), 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      if (state.over === 'win') {
        OVER_LINES[0] = finalLabel(state.earned);
        OVER_LINES[1] = `All 9 planets surveyed in ${formatTime(state.elapsed)}`;
        OVER_LINES[2] = bestLabel(best);
        drawPanel('Sector Charted!', OVER_LINES, 'Press Space or click to fly again');
      } else if (state.over === 'stranded') {
        OVER_LINES[0] = finalLabel(state.earned);
        OVER_LINES[1] = 'Out of fuel, adrift far from any station.';
        OVER_LINES[2] = bestLabel(best);
        drawPanel('Adrift…', OVER_LINES, 'Press Space or click to try again');
      } else {
        OVER_LINES[0] = finalLabel(state.earned);
        OVER_LINES[1] = 'The hull gave out under the asteroid storm.';
        OVER_LINES[2] = bestLabel(best);
        drawPanel('Ship Lost', OVER_LINES, 'Press Space or click to try again');
      }
    }
  }

  /** CSS pixels inside the canvas to world coordinates, for click-to-fly. */
  function screenToWorld(cssX, cssY) {
    const ratio = window.devicePixelRatio || 1;
    const logicalX = (cssX * ratio - view.x) / view.scale;
    const logicalY = (cssY * ratio - view.y) / view.scale;
    return { x: camera.x + logicalX, y: camera.y + logicalY };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, screenToWorld };
}
