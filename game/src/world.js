// The simulation: Nara, the guardians, the clock and the counters. Pure
// logic with no DOM, so the same code the browser plays can be driven by
// the headless play-test that walks the solution path to the exit.
//
// Positions are in tile units (cell centres at x+0.5). Movement is smooth
// with wall collision against the cell grid; a click sets an A* path that
// Nara walks until a key press takes over. The run is timed (seconds,
// with guardian-touch penalties) and counted (steps, coins, keys, and the
// share of the map explored, which fills the minimap as she goes).

import { HEARTS, LIGHT, PLAYER, SCORE, TOUCH_PENALTY } from './config.js';
import { LEVELS, parsFor } from './levels.js';
import { buildMaze, findPath, openNeighbours } from './maze.js';

export const EVENT_COIN = 1;
export const EVENT_KEY = 2;
export const EVENT_LANTERN = 4;
export const EVENT_HIT = 8;
export const EVENT_WIN = 16;
export const EVENT_LOSE = 32;
export const EVENT_GATE_OPEN = 64;

function cellOf(maze, px, py) {
  const x = Math.min(maze.cols - 1, Math.max(0, Math.floor(px)));
  const y = Math.min(maze.rows - 1, Math.max(0, Math.floor(py)));
  return maze.cells[y * maze.cols + x];
}

/** Can a circle of PLAYER.radius centred at (px,py) stand there? */
function passable(maze, px, py) {
  const r = PLAYER.radius;
  const cell = cellOf(maze, px, py);
  const fx = px - cell.x;
  const fy = py - cell.y;
  if (fx < r && cell.walls[3]) return false;
  if (fx > 1 - r && cell.walls[1]) return false;
  if (fy < r && cell.walls[0]) return false;
  if (fy > 1 - r && cell.walls[2]) return false;
  // Corners: only block when both meeting walls stand.
  if (fx < r && fy < r && cell.walls[3] && cell.walls[0]) return false;
  if (fx > 1 - r && fy < r && cell.walls[1] && cell.walls[0]) return false;
  if (fx < r && fy > 1 - r && cell.walls[3] && cell.walls[2]) return false;
  if (fx > 1 - r && fy > 1 - r && cell.walls[1] && cell.walls[2]) return false;
  return px >= r && py >= r && px <= maze.cols - r && py <= maze.rows - r;
}

function moveActor(maze, actor, vx, vy, dt) {
  const nx = actor.x + vx * dt;
  const ny = actor.y + vy * dt;
  if (passable(maze, nx, actor.y)) actor.x = nx;
  if (passable(maze, actor.x, ny)) actor.y = ny;
}

export function createWorld(random) {
  const state = {
    levelIndex: 0,
    level: LEVELS[0],
    maze: null,
    pars: { steps: 0, time: 0 },
    player: { x: 0.5, y: 0.5, faceX: 0, faceY: -1, moving: false, invulnerable: 0, stamina: PLAYER.staminaMax, sprinting: false },
    guards: [],
    path: [], // remaining A* cells to walk (mouse control)
    hoverPath: [], // preview under the mouse
    time: 0,
    penalty: 0,
    steps: 0,
    lastCell: -1,
    coinsGot: 0,
    keysGot: 0,
    hits: 0,
    hearts: HEARTS,
    lanternLeft: 0,
    explored: new Uint8Array(0),
    exploredCount: 0,
    taken: new Set(), // "x,y" of collected pickups
    banner: '',
    bannerLeft: 0,
    result: null, // filled on win/lose
    elapsed: 0, // total animation clock, runs even on menus
    particles: [],
  };

  function loadLevel(index, seedOffset = 0) {
    state.levelIndex = index;
    state.level = LEVELS[index];
    // A fresh sub-stream per chamber keeps each maze stable for a seed.
    let s = (seedOffset + index * 7919) | 0;
    const levelRandom = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    void random;
    state.maze = buildMaze(state.level, levelRandom);
    state.pars = parsFor(state.maze);
    const p = state.player;
    p.x = state.maze.start.x + 0.5;
    p.y = state.maze.start.y + 0.5;
    p.faceX = 0; p.faceY = -1; p.moving = false; p.invulnerable = 0;
    p.stamina = PLAYER.staminaMax; p.sprinting = false;
    state.guards = state.maze.guardSpawns.map((cell, i) => ({
      x: cell.x + 0.5, y: cell.y + 0.5, path: [], repath: i * 0.13, chase: false, phase: i * 1.7,
    }));
    state.path = [];
    state.hoverPath = [];
    state.time = 0; state.penalty = 0; state.steps = 0; state.lastCell = -1;
    state.coinsGot = 0; state.keysGot = 0; state.hits = 0; state.hearts = HEARTS;
    state.lanternLeft = 0;
    state.explored = new Uint8Array(state.maze.cols * state.maze.rows);
    state.exploredCount = 0;
    state.taken = new Set();
    state.banner = state.level.story;
    state.bannerLeft = 4.5;
    state.result = null;
    state.particles = [];
    markExplored();
  }

  function lightRadius() {
    return LIGHT.base + (state.lanternLeft > 0 ? LIGHT.lanternBonus : 0);
  }

  function markExplored() {
    const maze = state.maze;
    // The map fills from what Nara can actually make out around her —
    // a tighter radius than the lantern's glow, so filling the map
    // takes real exploring (a spare lantern widens it a little).
    const radius = 2.7 + (state.lanternLeft > 0 ? 0.9 : 0);
    const cx = Math.floor(state.player.x);
    const cy = Math.floor(state.player.y);
    const r = Math.ceil(radius);
    for (let y = cy - r; y <= cy + r; y += 1) {
      for (let x = cx - r; x <= cx + r; x += 1) {
        if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) continue;
        const dx = x + 0.5 - state.player.x;
        const dy = y + 0.5 - state.player.y;
        if (dx * dx + dy * dy > radius * radius) continue;
        const i = y * maze.cols + x;
        if (!state.explored[i]) {
          state.explored[i] = 1;
          state.exploredCount += 1;
        }
      }
    }
  }

  function exploredPercent() {
    return Math.round((state.exploredCount / (state.maze.cols * state.maze.rows)) * 100);
  }

  function gateOpen() {
    return state.keysGot >= state.maze.keys.length;
  }

  function spark(x, y, color, count = 10) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = 0.8 + Math.random() * 1.8;
      state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6, life: 0.55, max: 0.55, color });
    }
  }

  function setPathTo(cell) {
    const from = cellOf(state.maze, state.player.x, state.player.y);
    const path = findPath(state.maze, from, cell);
    state.path = path ?? [];
    return path !== null;
  }

  function previewPathTo(cell) {
    const from = cellOf(state.maze, state.player.x, state.player.y);
    state.hoverPath = findPath(state.maze, from, cell) ?? [];
  }

  function guardStep(guard, dt) {
    const maze = state.maze;
    const p = state.player;
    const dx = p.x - guard.x;
    const dy = p.y - guard.y;
    const dist = Math.hypot(dx, dy);
    guard.chase = dist < 3.6;
    guard.repath -= dt;
    if (guard.repath <= 0) {
      guard.repath = guard.chase ? 0.35 : 1.4;
      const from = cellOf(maze, guard.x, guard.y);
      let target;
      if (guard.chase) target = cellOf(maze, p.x, p.y);
      else {
        // Patrol: wander to a reachable cell a few steps away.
        let cursor = from;
        for (let i = 0; i < 5; i += 1) {
          const options = openNeighbours(maze, cursor);
          if (options.length === 0) break;
          cursor = options[Math.floor(Math.random() * options.length)];
        }
        target = cursor;
      }
      guard.path = findPath(maze, from, target) ?? [];
    }
    const speed = state.level.guardSpeed * (guard.chase ? 1.22 : 0.78);
    if (guard.path.length > 0) {
      const next = guard.path[0];
      const tx = next.x + 0.5;
      const ty = next.y + 0.5;
      const vx = tx - guard.x;
      const vy = ty - guard.y;
      const d = Math.hypot(vx, vy);
      if (d < 0.08) guard.path.shift();
      else moveActor(maze, guard, (vx / d) * speed, (vy / d) * speed, dt);
    }
  }

  function finish(win) {
    const maze = state.maze;
    const timeBonus = Math.max(0, Math.round((state.pars.time * 2 - state.time) * SCORE.timeBonusPerSecond));
    const score = win
      ? state.coinsGot * SCORE.coin + state.keysGot * SCORE.key +
        exploredPercent() * SCORE.exploredPerPercent + timeBonus +
        (state.hits === 0 ? SCORE.noHitBonus : 0)
      : state.coinsGot * SCORE.coin;
    state.result = {
      win,
      time: state.time,
      steps: state.steps,
      coins: state.coinsGot,
      coinsTotal: maze.coins.length,
      explored: exploredPercent(),
      hits: state.hits,
      score,
      medals: win
        ? {
            cepat: state.time <= state.pars.time,
            hemat: state.steps <= state.pars.steps,
            utuh: state.hits === 0,
          }
        : { cepat: false, hemat: false, utuh: false },
    };
  }

  /**
   * Advance one fixed step. `input` = { dx, dy, sprint } from the keys;
   * a non-zero direction cancels any mouse path. Returns EVENT_* flags.
   */
  function step(dt, input) {
    state.elapsed += dt;
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const pt = state.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 2.2 * dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
    if (state.result) return 0;
    let events = 0;
    const maze = state.maze;
    const p = state.player;
    state.time += dt;
    if (state.bannerLeft > 0) state.bannerLeft -= dt;
    if (state.lanternLeft > 0) state.lanternLeft -= dt;
    if (p.invulnerable > 0) p.invulnerable -= dt;

    // Movement: keys win over the mouse path.
    let vx = 0;
    let vy = 0;
    if (input.dx !== 0 || input.dy !== 0) {
      state.path = [];
      const len = Math.hypot(input.dx, input.dy);
      vx = input.dx / len;
      vy = input.dy / len;
    } else if (state.path.length > 0) {
      const next = state.path[0];
      const tx = next.x + 0.5;
      const ty = next.y + 0.5;
      const dx = tx - p.x;
      const dy = ty - p.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.07) state.path.shift();
      else { vx = dx / d; vy = dy / d; }
    }
    p.sprinting = input.sprint && (vx !== 0 || vy !== 0) && p.stamina > 1;
    if (p.sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
    else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
    const speed = p.sprinting ? PLAYER.sprintSpeed : PLAYER.speed;
    p.moving = vx !== 0 || vy !== 0;
    if (p.moving) {
      p.faceX = vx;
      p.faceY = vy;
      moveActor(maze, p, vx * speed, vy * speed, dt);
    }

    const cell = cellOf(maze, p.x, p.y);
    const cellIndex = cell.y * maze.cols + cell.x;
    if (state.lastCell !== -1 && cellIndex !== state.lastCell) state.steps += 1;
    state.lastCell = cellIndex;
    markExplored();

    // Pickups on the player's cell.
    const key = `${cell.x},${cell.y}`;
    if (!state.taken.has(key)) {
      if (maze.coins.some((c) => c.x === cell.x && c.y === cell.y)) {
        state.taken.add(key);
        state.coinsGot += 1;
        events |= EVENT_COIN;
        spark(cell.x + 0.5, cell.y + 0.5, '#f6c453', 8);
      } else if (maze.keys.some((c) => c.x === cell.x && c.y === cell.y)) {
        state.taken.add(key);
        state.keysGot += 1;
        events |= EVENT_KEY;
        spark(cell.x + 0.5, cell.y + 0.5, '#ffe9a3', 16);
        if (gateOpen()) {
          events |= EVENT_GATE_OPEN;
          state.banner = 'Semua kunci terkumpul — GERBANG KELUAR terbuka!';
          state.bannerLeft = 3.5;
        } else {
          state.banner = `Kunci dapat! Masih ${maze.keys.length - state.keysGot} kunci lagi.`;
          state.bannerLeft = 3;
        }
      } else if (maze.lanterns.some((c) => c.x === cell.x && c.y === cell.y)) {
        state.taken.add(key);
        state.lanternLeft = LIGHT.lanternSeconds;
        events |= EVENT_LANTERN;
        spark(cell.x + 0.5, cell.y + 0.5, '#ffd98a', 12);
        state.banner = 'Lentera cadangan: cahaya melebar 22 detik!';
        state.bannerLeft = 2.5;
      }
    }

    // Guardians.
    for (const guard of state.guards) {
      guardStep(guard, dt);
      const d = Math.hypot(p.x - guard.x, p.y - guard.y);
      if (d < 0.52 && p.invulnerable <= 0) {
        state.hearts -= 1;
        state.hits += 1;
        state.penalty += TOUCH_PENALTY;
        state.time += TOUCH_PENALTY;
        p.invulnerable = PLAYER.invulnerable;
        events |= EVENT_HIT;
        spark(p.x, p.y, '#ef6461', 14);
        // Knock Nara back toward where she came from.
        moveActor(maze, p, -p.faceX * 3.2, -p.faceY * 3.2, 0.16);
        state.path = [];
        if (state.hearts <= 0) {
          finish(false);
          events |= EVENT_LOSE;
          return events;
        }
        state.banner = `Tersentuh penjaga! +${TOUCH_PENALTY} detik. Hati tersisa ${state.hearts}.`;
        state.bannerLeft = 2.5;
      }
    }

    // The gate.
    if (cell.x === maze.exit.x && cell.y === maze.exit.y) {
      if (gateOpen()) {
        finish(true);
        events |= EVENT_WIN;
        spark(cell.x + 0.5, cell.y + 0.5, '#ffe9a3', 30);
      } else if (state.bannerLeft <= 0) {
        state.banner = `Gerbang terkunci. Cari ${maze.keys.length - state.keysGot} kunci lagi!`;
        state.bannerLeft = 2.2;
      }
    }
    return events;
  }

  loadLevel(0, 0);
  return { state, loadLevel, step, setPathTo, previewPathTo, exploredPercent, gateOpen, lightRadius, cellOf: (px, py) => cellOf(state.maze, px, py) };
}
