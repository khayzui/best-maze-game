// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 field is scaled to fit the window. Left: the maze through
// Nara's lantern light, with explored corridors remembered dimly. Right:
// the run panel — clock, step counter, hearts, coins, keys, the map that
// fills as she explores, the objective checklist, medal pace and a compass
// to the next objective — so every still frame reads as a timed, counted
// run toward a marked gate.
import { FIELD, FONT, HEARTS, PANEL, TILE, UI, VIEW } from './config.js';
import { LEVELS, MEDALS } from './levels.js';
import { tileHash } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_LEVELS = 'levels';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_LOSE = 'lose';

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Clickable rectangles per screen; main.js hit-tests pointer events. */
export function getButtons(screen, save) {
  const cx = FIELD.width / 2;
  if (screen === SCREEN_TITLE) {
    return [
      { id: 'start', x: cx - 190, y: 470, w: 380, h: 62, label: save.unlocked > 0 ? `LANJUT — BAB ${save.unlocked + 1}` : 'MULAI BERMAIN' },
      { id: 'levels', x: cx - 190, y: 546, w: 380, h: 52, label: 'PILIH BAB & MEDALI' },
    ];
  }
  if (screen === SCREEN_LEVELS) {
    const buttons = LEVELS.map((level, i) => ({
      id: `level:${i}`,
      x: 90 + (i % 4) * 285,
      y: 150 + Math.floor(i / 4) * 235,
      w: 255,
      h: 205,
      label: level.name,
      locked: i > save.unlocked,
    }));
    buttons.push({ id: 'back', x: cx - 140, y: 640, w: 280, h: 48, label: 'KEMBALI' });
    return buttons;
  }
  if (screen === SCREEN_WIN) {
    return [
      { id: 'next', x: cx - 330, y: 556, w: 300, h: 58, label: 'BAB BERIKUTNYA →' },
      { id: 'replay', x: cx - 15, y: 556, w: 160, h: 58, label: 'ULANGI' },
      { id: 'levels', x: cx + 160, y: 556, w: 170, h: 58, label: 'PILIH BAB' },
    ];
  }
  if (screen === SCREEN_LOSE) {
    return [
      { id: 'replay', x: cx - 250, y: 520, w: 240, h: 58, label: 'COBA LAGI' },
      { id: 'levels', x: cx + 10, y: 520, w: 240, h: 58, label: 'PILIH BAB' },
    ];
  }
  if (screen === SCREEN_PAUSED) {
    return [
      { id: 'resume', x: cx - 250, y: 430, w: 240, h: 56, label: 'LANJUT' },
      { id: 'levels', x: cx + 10, y: 430, w: 240, h: 56, label: 'PILIH BAB' },
    ];
  }
  return [];
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }
  resize();
  window.addEventListener('resize', resize);

  /** Screen (client) point -> logical field point, or null outside. */
  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * canvas.width;
    const py = ((clientY - rect.top) / rect.height) * canvas.height;
    const x = (px - view.x) / view.scale;
    const y = (py - view.y) / view.scale;
    if (x < 0 || y < 0 || x > FIELD.width || y > FIELD.height) return null;
    return { x, y };
  }

  function text(value, x, y, size, color, align = 'left', weight = '') {
    const key = `${weight}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    ctx.font = fonts.get(key);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function cameraFor(state) {
    const maze = state.maze;
    const viewTilesX = VIEW.width / TILE;
    const viewTilesY = VIEW.height / TILE;
    let camX = state.player.x - viewTilesX / 2;
    let camY = state.player.y - viewTilesY / 2;
    camX = Math.min(Math.max(camX, 0), Math.max(0, maze.cols - viewTilesX));
    camY = Math.min(Math.max(camY, 0), Math.max(0, maze.rows - viewTilesY));
    if (maze.cols < viewTilesX) camX = (maze.cols - viewTilesX) / 2;
    if (maze.rows < viewTilesY) camY = (maze.rows - viewTilesY) / 2;
    return { camX, camY };
  }

  function tileToScreen(state, tx, ty) {
    const { camX, camY } = cameraFor(state);
    return { x: VIEW.x + (tx - camX) * TILE, y: VIEW.y + (ty - camY) * TILE };
  }

  /** Field point -> maze cell under it (for mouse paths), or null. */
  function cellAtField(state, fx, fy) {
    if (fx < VIEW.x || fy < VIEW.y || fx > VIEW.x + VIEW.width || fy > VIEW.y + VIEW.height) return null;
    const { camX, camY } = cameraFor(state);
    const cx = Math.floor(camX + (fx - VIEW.x) / TILE);
    const cy = Math.floor(camY + (fy - VIEW.y) / TILE);
    if (cx < 0 || cy < 0 || cx >= state.maze.cols || cy >= state.maze.rows) return null;
    return state.maze.cells[cy * state.maze.cols + cx];
  }

  function drawCoin(x, y, t) {
    const squash = Math.abs(Math.cos(t * 3 + x));
    ctx.fillStyle = UI.goldDeep;
    ctx.beginPath();
    ctx.ellipse(x, y, 9 * Math.max(0.25, squash), 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = UI.gold;
    ctx.beginPath();
    ctx.ellipse(x, y, 6.5 * Math.max(0.25, squash), 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawKey(x, y, t) {
    const bob = Math.sin(t * 2.6 + x * 0.1) * 3;
    const glow = ctx.createRadialGradient(x, y + bob, 2, x, y + bob, 26);
    glow.addColorStop(0, 'rgba(255,233,163,0.55)');
    glow.addColorStop(1, 'rgba(255,233,163,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 26, y + bob - 26, 52, 52);
    ctx.strokeStyle = UI.gold;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x - 6, y + bob, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y + bob);
    ctx.lineTo(x + 14, y + bob);
    ctx.moveTo(x + 9, y + bob);
    ctx.lineTo(x + 9, y + bob + 6);
    ctx.moveTo(x + 14, y + bob);
    ctx.lineTo(x + 14, y + bob + 7);
    ctx.stroke();
  }

  function drawLanternPickup(x, y, t) {
    const bob = Math.sin(t * 2.2 + y * 0.1) * 2.5;
    ctx.fillStyle = '#3a2c14';
    roundRect(x - 8, y - 12 + bob, 16, 22, 3);
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    roundRect(x - 5, y - 8 + bob, 10, 13, 2);
    ctx.fill();
    ctx.strokeStyle = UI.goldDeep;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y - 15 + bob, 5, Math.PI, 0);
    ctx.stroke();
  }

  function drawGate(state, x, y, t) {
    const open = state.keysGot >= state.maze.keys.length;
    const w = TILE * 0.86;
    const h = TILE * 0.95;
    const gx = x - w / 2;
    const gy = y - h / 2;
    // Light spilling from the gate.
    const glow = ctx.createRadialGradient(x, y, 4, x, y, TILE * (open ? 2.4 : 1.2));
    glow.addColorStop(0, open ? 'rgba(255,233,163,0.75)' : 'rgba(246,196,83,0.30)');
    glow.addColorStop(1, 'rgba(246,196,83,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - TILE * 2.4, y - TILE * 2.4, TILE * 4.8, TILE * 4.8);
    // Arch and door.
    ctx.fillStyle = '#6b4a12';
    roundRect(gx - 3, gy - 6, w + 6, h + 6, 10);
    ctx.fill();
    ctx.fillStyle = open ? '#ffe9a3' : '#a8741f';
    roundRect(gx, gy, w, h, 8);
    ctx.fill();
    if (open) {
      ctx.fillStyle = '#fff7d6';
      roundRect(gx + 5, gy + 5, w - 10, h - 5, 6);
      ctx.fill();
      // Rays.
      ctx.strokeStyle = 'rgba(255,233,163,0.65)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 5; i += 1) {
        const a = -Math.PI / 2 + (i - 2) * 0.5 + Math.sin(t * 2 + i) * 0.06;
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.lineTo(x + Math.cos(a) * TILE * 1.5, gy + Math.sin(a) * TILE * 1.5);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = '#5e3f0e';
      ctx.lineWidth = 3;
      for (let i = 1; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(gx + (w / 4) * i, gy + 4);
        ctx.lineTo(gx + (w / 4) * i, gy + h - 4);
        ctx.stroke();
      }
      // One keyhole per missing key.
      const missing = state.maze.keys.length - state.keysGot;
      for (let i = 0; i < missing; i += 1) {
        const kx = x + (i - (missing - 1) / 2) * 13;
        ctx.fillStyle = '#2c1d05';
        ctx.beginPath();
        ctx.arc(kx, y - 3, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(kx - 2, y - 3, 4, 8);
      }
    }
    // Sign.
    ctx.fillStyle = '#2c1d05';
    roundRect(x - 34, gy - 26, 68, 19, 4);
    ctx.fill();
    text(open ? 'KELUAR!' : 'KELUAR', x, gy - 12, 13, UI.gold, 'center', 'bold');
  }

  function drawPlayer(state, x, y, t) {
    const p = state.player;
    if (p.invulnerable > 0 && Math.floor(p.invulnerable * 12) % 2 === 0) ctx.globalAlpha = 0.45;
    const bob = p.moving ? Math.abs(Math.sin(t * 11)) * 2.5 : Math.sin(t * 2) * 0.8;
    // Lantern light pool.
    const flicker = 1 + Math.sin(t * 9) * 0.05 + Math.sin(t * 23) * 0.03;
    const pool = ctx.createRadialGradient(x, y, 4, x, y, TILE * 1.7 * flicker);
    pool.addColorStop(0, 'rgba(255,217,138,0.42)');
    pool.addColorStop(1, 'rgba(255,217,138,0)');
    ctx.fillStyle = pool;
    ctx.fillRect(x - TILE * 1.7, y - TILE * 1.7, TILE * 3.4, TILE * 3.4);
    // Cloak.
    ctx.fillStyle = '#14635f';
    ctx.beginPath();
    ctx.moveTo(x, y - 12 - bob);
    ctx.quadraticCurveTo(x + 11, y + 2 - bob, x + 9, y + 13 - bob);
    ctx.lineTo(x - 9, y + 13 - bob);
    ctx.quadraticCurveTo(x - 11, y + 2 - bob, x, y - 12 - bob);
    ctx.fill();
    ctx.fillStyle = '#1b857f';
    ctx.beginPath();
    ctx.moveTo(x, y - 12 - bob);
    ctx.quadraticCurveTo(x + 8, y - bob, x + 6, y + 12 - bob);
    ctx.lineTo(x - 6, y + 12 - bob);
    ctx.quadraticCurveTo(x - 8, y - bob, x, y - 12 - bob);
    ctx.fill();
    // Face and hood.
    ctx.fillStyle = '#f2c79b';
    ctx.beginPath();
    ctx.arc(x, y - 9 - bob, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5b3a1e';
    ctx.beginPath();
    ctx.arc(x, y - 11.5 - bob, 6.5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    ctx.fillStyle = '#23303f';
    ctx.beginPath();
    ctx.arc(x + p.faceX * 2 - 2.2, y - 9 - bob + p.faceY, 1.1, 0, Math.PI * 2);
    ctx.arc(x + p.faceX * 2 + 2.2, y - 9 - bob + p.faceY, 1.1, 0, Math.PI * 2);
    ctx.fill();
    // Lantern in hand, toward the facing side.
    const lx = x + (p.faceX >= 0 ? 12 : -12);
    const ly = y + 3 - bob + Math.sin(t * 5) * 1.2;
    ctx.fillStyle = '#3a2c14';
    roundRect(lx - 5, ly - 7, 10, 13, 2);
    ctx.fill();
    ctx.fillStyle = '#ffd98a';
    roundRect(lx - 3, ly - 4, 6, 7, 1);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawGuard(guard, x, y, t) {
    const wob = Math.sin(t * 3.2 + guard.phase) * 2;
    const aura = ctx.createRadialGradient(x, y, 3, x, y, TILE * 0.9);
    aura.addColorStop(0, guard.chase ? 'rgba(239,100,97,0.35)' : 'rgba(150,110,220,0.28)');
    aura.addColorStop(1, 'rgba(120,90,200,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(x - TILE * 0.9, y - TILE * 0.9, TILE * 1.8, TILE * 1.8);
    ctx.fillStyle = '#1b1428';
    ctx.beginPath();
    ctx.moveTo(x - 11, y + 12 + wob * 0.4);
    ctx.quadraticCurveTo(x - 13, y - 10 + wob, x, y - 13 + wob);
    ctx.quadraticCurveTo(x + 13, y - 10 + wob, x + 11, y + 12 + wob * 0.4);
    for (let i = 0; i < 4; i += 1) {
      const sx = x + 11 - i * 5.5;
      ctx.lineTo(sx - 2.7, y + 8 + wob * 0.4);
      ctx.lineTo(sx - 5.5, y + 12 + wob * 0.4);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = guard.chase ? '#ff5d5a' : '#e8e4ff';
    ctx.beginPath();
    ctx.arc(x - 4, y - 4 + wob, 2.1, 0, Math.PI * 2);
    ctx.arc(x + 4, y - 4 + wob, 2.1, 0, Math.PI * 2);
    ctx.fill();
    if (guard.chase) text('!', x, y - 20 + wob, 18, UI.red, 'center', 'bold');
  }

  function drawMaze(state) {
    const maze = state.maze;
    const theme = state.level.theme;
    const t = state.elapsed;
    const { camX, camY } = cameraFor(state);
    ctx.save();
    ctx.beginPath();
    ctx.rect(VIEW.x, VIEW.y, VIEW.width, VIEW.height);
    ctx.clip();
    ctx.fillStyle = theme.fog;
    ctx.fillRect(VIEW.x, VIEW.y, VIEW.width, VIEW.height);

    const x0 = Math.max(0, Math.floor(camX) - 1);
    const y0 = Math.max(0, Math.floor(camY) - 1);
    const x1 = Math.min(maze.cols - 1, Math.ceil(camX + VIEW.width / TILE) + 1);
    const y1 = Math.min(maze.rows - 1, Math.ceil(camY + VIEW.height / TILE) + 1);
    const sx = (tx) => VIEW.x + (tx - camX) * TILE;
    const sy = (ty) => VIEW.y + (ty - camY) * TILE;

    // Floors.
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        ctx.fillStyle = (x + y) % 2 === 0 ? theme.floorA : theme.floorB;
        ctx.fillRect(sx(x), sy(y), TILE, TILE);
        const h = tileHash(x, y, state.levelIndex);
        if (h < 0.18) {
          ctx.fillStyle = 'rgba(255,255,255,0.05)';
          ctx.beginPath();
          ctx.arc(sx(x) + 8 + h * 120, sy(y) + 10 + h * 90, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        if (h > 0.86) {
          ctx.strokeStyle = 'rgba(0,0,0,0.25)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(sx(x) + 8, sy(y) + TILE - 10);
          ctx.lineTo(sx(x) + TILE / 2, sy(y) + TILE / 2);
          ctx.lineTo(sx(x) + TILE - 9, sy(y) + TILE - 14);
          ctx.stroke();
        }
      }
    }

    // Start marker.
    ctx.fillStyle = 'rgba(127,212,255,0.16)';
    ctx.beginPath();
    ctx.arc(sx(maze.start.x + 0.5), sy(maze.start.y + 0.5), TILE * 0.34, 0, Math.PI * 2);
    ctx.fill();
    text('MULAI', sx(maze.start.x + 0.5), sy(maze.start.y + 0.5) + 4, 10, '#bfe9ff', 'center', 'bold');

    // Mouse path preview and active path.
    const drawPath = (path, color, size) => {
      ctx.fillStyle = color;
      for (const cell of path) {
        ctx.beginPath();
        ctx.arc(sx(cell.x + 0.5), sy(cell.y + 0.5), size, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    drawPath(state.hoverPath, 'rgba(255,255,255,0.35)', 3.5);
    drawPath(state.path, 'rgba(246,196,83,0.85)', 4.5);

    // Pickups.
    for (const coin of maze.coins) {
      if (state.taken.has(`${coin.x},${coin.y}`)) continue;
      drawCoin(sx(coin.x + 0.5), sy(coin.y + 0.5), t);
    }
    for (const lantern of maze.lanterns) {
      if (state.taken.has(`${lantern.x},${lantern.y}`)) continue;
      drawLanternPickup(sx(lantern.x + 0.5), sy(lantern.y + 0.5), t);
    }
    for (const key of maze.keys) {
      if (state.taken.has(`${key.x},${key.y}`)) continue;
      drawKey(sx(key.x + 0.5), sy(key.y + 0.5), t);
    }

    // The gate.
    drawGate(state, sx(maze.exit.x + 0.5), sy(maze.exit.y + 0.5), t);

    // Walls: thick segments with a lit top edge, drawn per standing wall.
    ctx.lineCap = 'square';
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const cell = maze.cells[y * maze.cols + x];
        const px = sx(x);
        const py = sy(y);
        const segs = [];
        if (cell.walls[0]) segs.push([px, py, px + TILE, py]);
        if (cell.walls[3]) segs.push([px, py, px, py + TILE]);
        if (x === maze.cols - 1 && cell.walls[1]) segs.push([px + TILE, py, px + TILE, py + TILE]);
        if (y === maze.rows - 1 && cell.walls[2]) segs.push([px, py + TILE, px + TILE, py + TILE]);
        for (const [ax, ay, bx, by] of segs) {
          ctx.strokeStyle = 'rgba(0,0,0,0.45)';
          ctx.lineWidth = 11;
          ctx.beginPath();
          ctx.moveTo(ax, ay + 3);
          ctx.lineTo(bx, by + 3);
          ctx.stroke();
          ctx.strokeStyle = theme.wall;
          ctx.lineWidth = 9;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.strokeStyle = theme.wallTop;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(ax, ay - 3);
          ctx.lineTo(bx, by - 3);
          ctx.stroke();
        }
        // Torches on some north walls.
        if (cell.walls[0] && tileHash(x, y, 77) < 0.16) {
          const fx = px + TILE / 2;
          const fy = py + 9;
          const fl = Math.sin(t * 11 + x * 2.1 + y) * 1.6;
          const glow = ctx.createRadialGradient(fx, fy, 2, fx, fy, 34);
          glow.addColorStop(0, 'rgba(255,180,80,0.5)');
          glow.addColorStop(1, 'rgba(255,180,80,0)');
          ctx.fillStyle = glow;
          ctx.fillRect(fx - 34, fy - 34, 68, 68);
          ctx.fillStyle = '#ffb054';
          ctx.beginPath();
          ctx.ellipse(fx, fy, 3.4, 5.5 + fl, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffe9a3';
          ctx.beginPath();
          ctx.ellipse(fx, fy + 1, 1.8, 3 + fl * 0.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Actors.
    for (const guard of state.guards) drawGuard(guard, sx(guard.x), sy(guard.y), t);
    drawPlayer(state, sx(state.player.x), sy(state.player.y), t);

    // Particles.
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.max);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(sx(pt.x), sy(pt.y), 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Fog of war: bright inside the lantern radius, remembered dimly
    // beyond it, black where Nara has never been. The open gate's beacon
    // still glows faintly through the dark.
    const radius = state.lanternLeft > 0 ? 6.8 : 4.6;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const dx = x + 0.5 - state.player.x;
        const dy = y + 0.5 - state.player.y;
        const d = Math.hypot(dx, dy);
        const explored = state.explored[y * maze.cols + x] === 1;
        let alpha;
        if (d <= radius * 0.62) alpha = 0;
        else if (d <= radius) alpha = ((d - radius * 0.62) / (radius * 0.38)) * 0.55;
        else alpha = explored ? 0.66 : 0.97;
        if (alpha > 0) {
          ctx.fillStyle = `rgba(3,5,9,${alpha})`;
          ctx.fillRect(sx(x), sy(y), TILE, TILE);
        }
      }
    }
    if (state.keysGot >= maze.keys.length) {
      const ex = sx(maze.exit.x + 0.5);
      const ey = sy(maze.exit.y + 0.5);
      const pulse = 0.22 + Math.sin(t * 3) * 0.08;
      const beacon = ctx.createRadialGradient(ex, ey, 4, ex, ey, TILE * 1.6);
      beacon.addColorStop(0, `rgba(255,233,163,${pulse})`);
      beacon.addColorStop(1, 'rgba(255,233,163,0)');
      ctx.fillStyle = beacon;
      ctx.fillRect(ex - TILE * 1.6, ey - TILE * 1.6, TILE * 3.2, TILE * 3.2);
    }

    ctx.restore();
    ctx.strokeStyle = UI.panelEdge;
    ctx.lineWidth = 2;
    roundRect(VIEW.x, VIEW.y, VIEW.width, VIEW.height, 10);
    ctx.stroke();

    // Chapter label inside the viewport corner.
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    roundRect(VIEW.x + 12, VIEW.y + 12, 330, 34, 8);
    ctx.fill();
    text(`BAB ${state.levelIndex + 1} — ${state.level.name.toUpperCase()}`, VIEW.x + 24, VIEW.y + 35, 17, UI.ink, 'left', 'bold');

    // Story / event banner.
    if (state.bannerLeft > 0 && state.banner) {
      ctx.globalAlpha = Math.min(1, state.bannerLeft / 0.6);
      ctx.fillStyle = 'rgba(10,14,20,0.82)';
      roundRect(VIEW.x + 90, VIEW.y + VIEW.height - 64, VIEW.width - 180, 46, 10);
      ctx.fill();
      ctx.strokeStyle = UI.goldDeep;
      ctx.lineWidth = 1.5;
      roundRect(VIEW.x + 90, VIEW.y + VIEW.height - 64, VIEW.width - 180, 46, 10);
      ctx.stroke();
      text(state.banner, VIEW.x + VIEW.width / 2, VIEW.y + VIEW.height - 34, 17, UI.ink, 'center');
      ctx.globalAlpha = 1;
    }
  }

  function drawHeart(x, y, filled) {
    ctx.fillStyle = filled ? UI.red : '#3a4658';
    ctx.beginPath();
    ctx.moveTo(x, y + 7);
    ctx.bezierCurveTo(x - 11, y - 4, x - 5, y - 12, x, y - 5);
    ctx.bezierCurveTo(x + 5, y - 12, x + 11, y - 4, x, y + 7);
    ctx.fill();
  }

  function drawMinimap(state, x, y, w, h) {
    const maze = state.maze;
    ctx.fillStyle = '#0a0f16';
    roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = UI.panelEdge;
    ctx.lineWidth = 1.5;
    roundRect(x, y, w, h, 8);
    ctx.stroke();
    const cw = w / maze.cols;
    const ch = h / maze.rows;
    for (let cy = 0; cy < maze.rows; cy += 1) {
      for (let cx = 0; cx < maze.cols; cx += 1) {
        if (!state.explored[cy * maze.cols + cx]) continue;
        ctx.fillStyle = 'rgba(180,205,235,0.20)';
        ctx.fillRect(x + cx * cw, y + cy * ch, cw, ch);
      }
    }
    ctx.strokeStyle = 'rgba(220,235,255,0.75)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let cy = 0; cy < maze.rows; cy += 1) {
      for (let cx = 0; cx < maze.cols; cx += 1) {
        if (!state.explored[cy * maze.cols + cx]) continue;
        const cell = maze.cells[cy * maze.cols + cx];
        const px = x + cx * cw;
        const py = y + cy * ch;
        if (cell.walls[0]) { ctx.moveTo(px, py); ctx.lineTo(px + cw, py); }
        if (cell.walls[3]) { ctx.moveTo(px, py); ctx.lineTo(px, py + ch); }
        if (cx === maze.cols - 1 && cell.walls[1]) { ctx.moveTo(px + cw, py); ctx.lineTo(px + cw, py + ch); }
        if (cy === maze.rows - 1 && cell.walls[2]) { ctx.moveTo(px, py + ch); ctx.lineTo(px + cw, py + ch); }
      }
    }
    ctx.stroke();
    const dot = (cx, cy, color, r) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + (cx + 0.5) * cw, y + (cy + 0.5) * ch, r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const key of maze.keys) {
      if (!state.taken.has(`${key.x},${key.y}`) && state.explored[key.y * maze.cols + key.x]) dot(key.x, key.y, UI.gold, 3.4);
    }
    const gateOpenNow = state.keysGot >= maze.keys.length;
    if (gateOpenNow || state.explored[maze.exit.y * maze.cols + maze.exit.x]) {
      ctx.fillStyle = UI.gold;
      ctx.fillRect(x + maze.exit.x * cw - 1, y + maze.exit.y * ch - 1, cw + 2, ch + 2);
      const labelY = maze.exit.y === 0 ? y + (maze.exit.y + 1) * ch + 11 : y + maze.exit.y * ch - 5;
      text('KELUAR', x + (maze.exit.x + 0.5) * cw, labelY, 10, UI.gold, 'center', 'bold');
    }
    for (const guard of state.guards) {
      const gx = Math.floor(guard.x);
      const gy = Math.floor(guard.y);
      if (state.explored[gy * maze.cols + gx]) dot(gx, gy, UI.red, 3);
    }
    const pulse = 3.6 + Math.sin(state.elapsed * 5) * 0.9;
    dot(state.player.x - 0.5, state.player.y - 0.5, '#ffffff', pulse);
    dot(state.player.x - 0.5, state.player.y - 0.5, UI.teal, pulse * 0.55);
  }

  function drawPanel(state, save) {
    const maze = state.maze;
    const px = PANEL.x;
    const py = PANEL.y;
    ctx.fillStyle = UI.panel;
    roundRect(px, py, PANEL.width, PANEL.height, 12);
    ctx.fill();
    ctx.strokeStyle = UI.panelEdge;
    ctx.lineWidth = 2;
    roundRect(px, py, PANEL.width, PANEL.height, 12);
    ctx.stroke();
    const ix = px + 18;
    const iw = PANEL.width - 36;
    let y = py + 34;
    text('LENTERA TERAKHIR', ix, y, 21, UI.gold, 'left', 'bold');
    text(`Bab ${state.levelIndex + 1}/7`, px + PANEL.width - 18, y, 16, UI.muted, 'right');
    y += 24;
    text(state.level.name, ix, y, 16, UI.ink);
    text(`${maze.cols}×${maze.rows} • ${maze.guards ?? state.guards.length} penjaga`, px + PANEL.width - 18, y, 13, UI.muted, 'right');
    y += 16;
    ctx.strokeStyle = UI.panelEdge;
    ctx.beginPath();
    ctx.moveTo(ix, y);
    ctx.lineTo(ix + iw, y);
    ctx.stroke();

    // Clock and step counter: the run is timed and counted, big.
    y += 14;
    const boxW = (iw - 10) / 2;
    ctx.fillStyle = '#0d1420';
    roundRect(ix, y, boxW, 64, 8);
    ctx.fill();
    roundRect(ix + boxW + 10, y, boxW, 64, 8);
    ctx.fill();
    text('WAKTU', ix + 12, y + 20, 12, UI.muted, 'left', 'bold');
    text(formatTime(state.time), ix + 12, y + 50, 30, state.time <= state.pars.time ? UI.ink : UI.red, 'left', 'bold');
    text(`par ${formatTime(state.pars.time)}`, ix + boxW - 10, y + 20, 12, UI.muted, 'right');
    text('LANGKAH', ix + boxW + 22, y + 20, 12, UI.muted, 'left', 'bold');
    text(String(state.steps), ix + boxW + 22, y + 50, 30, state.steps <= state.pars.steps ? UI.ink : UI.red, 'left', 'bold');
    text(`par ${state.pars.steps}`, ix + iw - 10, y + 20, 12, UI.muted, 'right');
    y += 78;

    // Hearts, coins, keys.
    for (let i = 0; i < HEARTS; i += 1) drawHeart(ix + 14 + i * 30, y + 10, i < state.hearts);
    drawCoin(ix + 128, y + 8, state.elapsed);
    text(`${state.coinsGot}/${maze.coins.length}`, ix + 144, y + 15, 19, UI.ink, 'left', 'bold');
    drawKey(ix + 212, y + 8, state.elapsed);
    text(`${state.keysGot}/${maze.keys.length}`, ix + 236, y + 15, 19, UI.ink, 'left', 'bold');
    const open = state.keysGot >= maze.keys.length;
    ctx.fillStyle = open ? '#1d4d2a' : '#4d2a1d';
    roundRect(ix + 282, y - 4, 62, 24, 6);
    ctx.fill();
    text(open ? 'TERBUKA' : 'TERKUNCI', ix + 313, y + 13, 11, open ? UI.green : '#ffb37a', 'center', 'bold');
    y += 30;
    // Stamina.
    text('STAMINA', ix, y + 4, 11, UI.muted, 'left', 'bold');
    ctx.fillStyle = '#0d1420';
    roundRect(ix + 74, y - 6, iw - 74, 10, 5);
    ctx.fill();
    ctx.fillStyle = UI.teal;
    roundRect(ix + 74, y - 6, (iw - 74) * (state.player.stamina / 100), 10, 5);
    ctx.fill();
    y += 18;
    if (state.lanternLeft > 0) {
      text(`Cahaya melebar: ${Math.ceil(state.lanternLeft)} dtk`, ix, y + 6, 13, '#ffd98a');
      y += 16;
    }

    // The map that fills as she goes.
    y += 8;
    text('PETA — TERISI SAAT KAU MENJELAJAH', ix, y, 12, UI.muted, 'left', 'bold');
    y += 10;
    const mapH = 172;
    drawMinimap(state, ix, y, iw, mapH);
    y += mapH + 10;
    const pct = Math.round((state.exploredCount / (maze.cols * maze.rows)) * 100);
    ctx.fillStyle = '#0d1420';
    roundRect(ix, y, iw, 16, 6);
    ctx.fill();
    ctx.fillStyle = UI.teal;
    if (pct > 0) {
      roundRect(ix, y, (iw * pct) / 100, 16, 6);
      ctx.fill();
    }
    text(`PETA TERISI ${pct}%`, ix + iw / 2, y + 13, 12, '#0a0e14', 'center', 'bold');
    y += 32;

    // Objectives.
    text('TUJUAN', ix, y, 12, UI.muted, 'left', 'bold');
    y += 20;
    const line = (done, label) => {
      ctx.strokeStyle = done ? UI.green : UI.muted;
      ctx.lineWidth = 1.6;
      roundRect(ix, y - 12, 15, 15, 3);
      ctx.stroke();
      if (done) {
        ctx.strokeStyle = UI.green;
        ctx.beginPath();
        ctx.moveTo(ix + 3, y - 5);
        ctx.lineTo(ix + 6.5, y - 1);
        ctx.lineTo(ix + 12, y - 10);
        ctx.stroke();
      }
      text(label, ix + 24, y, 15, done ? UI.green : UI.ink);
      y += 20;
    };
    line(open, `Ambil semua kunci (${state.keysGot}/${maze.keys.length})`);
    line(false, 'Capai Gerbang Keluar emas');
    line(state.coinsGot === maze.coins.length, `Bonus: semua koin (${state.coinsGot}/${maze.coins.length})`);

    // Medal pace.
    y += 4;
    text('MEDALI BAB INI', ix, y, 12, UI.muted, 'left', 'bold');
    y += 12;
    const pace = {
      cepat: state.time <= state.pars.time,
      hemat: state.steps <= state.pars.steps,
      utuh: state.hits === 0,
    };
    MEDALS.forEach((medal, i) => {
      const mx = ix + 34 + i * 116;
      ctx.fillStyle = pace[medal.id] ? UI.gold : '#2c3646';
      ctx.beginPath();
      ctx.arc(mx, y + 16, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pace[medal.id] ? '#6b4a12' : UI.muted;
      ctx.beginPath();
      ctx.arc(mx, y + 16, 10, 0, Math.PI * 2);
      ctx.fill();
      text('★', mx, y + 21, 13, pace[medal.id] ? UI.gold : '#5a6a80', 'center', 'bold');
      text(medal.label, mx, y + 46, 12, pace[medal.id] ? UI.ink : UI.muted, 'center');
    });
    y += 52;

    // Compass to the current objective.
    const target = open
      ? maze.exit
      : maze.keys.filter((k) => !state.taken.has(`${k.x},${k.y}`))
          .sort((a, b) => Math.hypot(a.x - state.player.x, a.y - state.player.y) - Math.hypot(b.x - state.player.x, b.y - state.player.y))[0] ?? maze.exit;
    const ang = Math.atan2(target.y + 0.5 - state.player.y, target.x + 0.5 - state.player.x);
    const distTiles = Math.round(Math.hypot(target.x + 0.5 - state.player.x, target.y + 0.5 - state.player.y));
    ctx.fillStyle = '#0d1420';
    roundRect(ix, y, iw, 44, 8);
    ctx.fill();
    ctx.save();
    ctx.translate(ix + 26, y + 22);
    ctx.rotate(ang);
    ctx.fillStyle = UI.gold;
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-8, -7);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    text(open ? `Gerbang Keluar: ${distTiles} petak` : `Kunci terdekat: ${distTiles} petak`, ix + 50, y + 28, 15, UI.ink);
    text(`Skor bab terbaik: ${save.best[state.levelIndex]?.score ?? 0}`, ix + iw - 10, y + 28, 12, UI.muted, 'right');
    y += 54;
    text('WASD/Panah: gerak • Klik: jalan ke sana • Shift: lari', ix, y, 12.5, UI.muted);
    y += 16;
    text('P: jeda • R: ulang bab • M: suara • Enter: lanjut', ix, y, 12.5, UI.muted);
  }

  function drawButtons(buttons, hoverId) {
    for (const b of buttons) {
      const hover = b.id === hoverId;
      ctx.fillStyle = b.locked ? '#232c3a' : hover ? UI.gold : '#1d2a3f';
      roundRect(b.x, b.y, b.w, b.h, 12);
      ctx.fill();
      ctx.strokeStyle = b.locked ? UI.panelEdge : UI.goldDeep;
      ctx.lineWidth = 2;
      roundRect(b.x, b.y, b.w, b.h, 12);
      ctx.stroke();
      text(b.label, b.x + b.w / 2, b.y + b.h / 2 + 8, b.h > 54 ? 22 : 19, b.locked ? UI.muted : hover ? '#2c1d05' : UI.ink, 'center', 'bold');
    }
  }

  function dimField(alpha = 0.62) {
    ctx.fillStyle = `rgba(4,7,12,${alpha})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawTitle(state, save, hoverId) {
    dimField(0.45);
    const cx = FIELD.width / 2;
    // Seven beacons: lit ones gold.
    for (let i = 0; i < 7; i += 1) {
      const bx = cx + (i - 3) * 64;
      const lit = save.best[i] !== undefined;
      ctx.fillStyle = lit ? UI.gold : '#33445e';
      ctx.beginPath();
      ctx.moveTo(bx, 96);
      ctx.lineTo(bx + 9, 122);
      ctx.lineTo(bx - 9, 122);
      ctx.closePath();
      ctx.fill();
      if (lit) {
        const glow = ctx.createRadialGradient(bx, 108, 2, bx, 108, 30);
        glow.addColorStop(0, 'rgba(255,233,163,0.7)');
        glow.addColorStop(1, 'rgba(255,233,163,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(bx - 30, 78, 60, 60);
      }
    }
    text('LENTERA TERAKHIR', cx, 190, 64, UI.gold, 'center', 'bold');
    text('Labirin 7 Gerbang — nyalakan suar sebelum fajar', cx, 226, 22, UI.ink, 'center');
    const lines = [
      'Air pasang fajar akan menyegel tujuh gerbang pantai. Nara, putri penjaga suar,',
      'membawa lentera terakhir menembus labirin: ambil kuncinya, hindari penjaga bayangan,',
      'dan capai Gerbang Keluar emas sebelum waktumu habis.',
      '',
      '7 bab labirin (13×10 → 25×16) • 3 cara labirin dibuat • 42 koin & 15 kunci',
      '21 medali (Cepat • Hemat Langkah • Tanpa Luka) • peta terisi saat kau menjelajah',
      'Setiap lari dihitung: waktu, langkah, koin, dan persen peta.',
    ];
    lines.forEach((line, i) => text(line, cx, 268 + i * 26, 17, i < 3 ? UI.ink : UI.muted, 'center'));
    text(`Medali terkumpul: ${save.medalsTotal}/21 • Skor total terbaik: ${save.totalScore}`, cx, 452, 16, UI.teal, 'center');
    drawButtons(getButtons(SCREEN_TITLE, save), hoverId);
    text('Gerak: WASD / tombol panah • Klik di labirin: Nara jalan ke sana • Shift: lari • P: jeda', cx, 640, 15, UI.muted, 'center');
  }

  function drawLevels(state, save, hoverId) {
    dimField(0.55);
    const cx = FIELD.width / 2;
    text('PILIH BAB', cx, 74, 42, UI.gold, 'center', 'bold');
    text(`Medali ${save.medalsTotal}/21 • Bab terbuka sampai Bab ${save.unlocked + 1} • Skor total ${save.totalScore}`, cx, 108, 17, UI.muted, 'center');
    const buttons = getButtons(SCREEN_LEVELS, save);
    LEVELS.forEach((level, i) => {
      const b = buttons[i];
      const locked = i > save.unlocked;
      const best = save.best[i];
      ctx.fillStyle = locked ? '#161e2a' : b.id === hoverId ? '#2a3c58' : '#1a2638';
      roundRect(b.x, b.y, b.w, b.h, 12);
      ctx.fill();
      ctx.strokeStyle = level.theme.wallTop;
      ctx.lineWidth = 2.5;
      roundRect(b.x, b.y, b.w, b.h, 12);
      ctx.stroke();
      // Theme stripe.
      ctx.fillStyle = level.theme.wall;
      roundRect(b.x, b.y, b.w, 34, 12);
      ctx.fill();
      ctx.fillRect(b.x, b.y + 20, b.w, 14);
      text(`BAB ${i + 1}`, b.x + 14, b.y + 24, 15, '#0a0e14', 'left', 'bold');
      text(locked ? '🔒' : best ? '✓ SELESAI' : 'TERBUKA', b.x + b.w - 14, b.y + 24, 13, locked ? UI.muted : UI.green, 'right', 'bold');
      text(level.name, b.x + 14, b.y + 66, 21, locked ? UI.muted : UI.ink, 'left', 'bold');
      text(`${level.cols}×${level.rows} • ${level.guards} penjaga • ${level.keys} kunci`, b.x + 14, b.y + 90, 13.5, UI.muted);
      text(`${level.coins} koin • ${level.lanterns} lentera cadangan`, b.x + 14, b.y + 110, 13.5, UI.muted);
      // Medals.
      MEDALS.forEach((medal, mi) => {
        const mx = b.x + 30 + mi * 44;
        const got = save.medals?.[i]?.[medal.id] ?? best?.medals?.[medal.id];
        ctx.fillStyle = got ? UI.gold : '#2c3646';
        ctx.beginPath();
        ctx.arc(mx, b.y + 140, 13, 0, Math.PI * 2);
        ctx.fill();
        text('★', mx, b.y + 145, 12, got ? '#6b4a12' : '#5a6a80', 'center', 'bold');
      });
      if (best) {
        text(`Terbaik: ${formatTime(best.time)} • ${best.steps} langkah`, b.x + 14, b.y + 176, 13.5, UI.teal);
        text(`Skor ${best.score} • Peta ${best.explored}%`, b.x + 14, b.y + 194, 13.5, UI.teal);
      } else {
        text(locked ? 'Selesaikan bab sebelumnya' : 'Belum dimainkan', b.x + 14, b.y + 182, 13.5, UI.muted);
      }
    });
    drawButtons(buttons.slice(LEVELS.length), hoverId);
  }

  function drawResult(state, save, hoverId, win) {
    dimField(0.58);
    const cx = FIELD.width / 2;
    const r = state.result;
    ctx.fillStyle = UI.panel;
    roundRect(cx - 360, 120, 720, 400, 16);
    ctx.fill();
    ctx.strokeStyle = win ? UI.goldDeep : UI.red;
    ctx.lineWidth = 2.5;
    roundRect(cx - 360, 120, 720, 400, 16);
    ctx.stroke();
    text(win ? 'GERBANG TERLEWATI!' : 'LENTERA PADAM', cx, 182, 42, win ? UI.gold : UI.red, 'center', 'bold');
    text(
      win
        ? state.levelIndex === 6
          ? 'Suar menyala. Pantai aman sampai fajar berikutnya.'
          : `Bab ${state.levelIndex + 1} selesai — suar berikutnya menunggu.`
        : 'Penjaga bayangan memadamkan lentera. Coba lagi, Nara.',
      cx, 216, 17, UI.ink, 'center',
    );
    if (r) {
      const stats = [
        ['WAKTU', `${formatTime(r.time)}  (par ${formatTime(state.pars.time)})`],
        ['LANGKAH', `${r.steps}  (par ${state.pars.steps})`],
        ['KOIN', `${r.coins}/${r.coinsTotal}`],
        ['PETA TERISI', `${r.explored}%`],
        ['TERSENTUH PENJAGA', `${r.hits}×`],
        ['SKOR BAB', String(r.score)],
      ];
      stats.forEach(([label, value], i) => {
        const colX = cx - 320 + (i % 2) * 340;
        const rowY = 258 + Math.floor(i / 2) * 44;
        text(label, colX, rowY, 13, UI.muted, 'left', 'bold');
        text(value, colX, rowY + 24, 21, UI.ink, 'left', 'bold');
      });
      // Medals big.
      MEDALS.forEach((medal, i) => {
        const mx = cx + (i - 1) * 150;
        const got = r.medals[medal.id];
        ctx.fillStyle = got ? UI.gold : '#2c3646';
        ctx.beginPath();
        ctx.arc(mx, 428, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = got ? '#6b4a12' : '#46536a';
        ctx.beginPath();
        ctx.arc(mx, 428, 19, 0, Math.PI * 2);
        ctx.fill();
        text('★', mx, 437, 22, got ? UI.gold : '#5a6a80', 'center', 'bold');
        text(medal.label, mx, 476, 15, got ? UI.ink : UI.muted, 'center', 'bold');
        text(medal.hint, mx, 496, 11.5, UI.muted, 'center');
      });
    }
    drawButtons(getButtons(win ? SCREEN_WIN : SCREEN_LOSE, save), hoverId);
  }

  function drawPaused(save, hoverId) {
    dimField(0.55);
    const cx = FIELD.width / 2;
    text('JEDA', cx, 330, 52, UI.gold, 'center', 'bold');
    text('Lentera tetap menyala. Waktu berhenti.', cx, 368, 18, UI.ink, 'center');
    drawButtons(getButtons(SCREEN_PAUSED, save), hoverId);
  }

  /** Paint one frame for the current screen. */
  function draw(state, screen, save, hoverId = null) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = UI.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE || screen === SCREEN_LEVELS) {
      drawMaze(state);
      drawPanel(state, save);
      if (screen === SCREEN_TITLE) drawTitle(state, save, hoverId);
      else drawLevels(state, save, hoverId);
      return;
    }
    drawMaze(state);
    drawPanel(state, save);
    if (screen === SCREEN_PAUSED) drawPaused(save, hoverId);
    else if (screen === SCREEN_WIN) drawResult(state, save, hoverId, true);
    else if (screen === SCREEN_LOSE) drawResult(state, save, hoverId, false);
  }

  return { draw, toField, cellAtField, tileToScreen, cameraFor };
}
