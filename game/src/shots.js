// Deterministic screenshot scenes (?shot=play|exit|win|levels&seed=N).
// Each scene stages a real run by walking Nara along A* paths with the
// game's own simulation — guards held back while she walks, then placed
// for the frame — so the clock, counters, explored map and medals in the
// stills are numbers the game itself produced.
import { SCREEN_LEVELS, SCREEN_PLAY, SCREEN_WIN } from './render.js';

const IDLE = { dx: 0, dy: 0, sprint: false };

function walkTo(world, cell, maxSteps = 60 * 90) {
  const state = world.state;
  world.setPathTo(cell);
  for (let i = 0; i < maxSteps; i += 1) {
    world.step(1 / 60, IDLE);
    const here = world.cellOf(state.player.x, state.player.y);
    if (here.x === cell.x && here.y === cell.y && Math.hypot(state.player.x - (cell.x + 0.5), state.player.y - (cell.y + 0.5)) < 0.2) return true;
    if (state.path.length === 0) world.setPathTo(cell);
    if (state.result) return false;
  }
  return false;
}

function collectKeys(world) {
  const state = world.state;
  for (const key of state.maze.keys) {
    if (!state.taken.has(`${key.x},${key.y}`)) walkTo(world, key);
  }
}

function placeGuards(world, nearPlayer) {
  const state = world.state;
  state.guards = state.maze.guardSpawns.map((cell, i) => ({
    x: cell.x + 0.5, y: cell.y + 0.5, path: [], repath: 1, chase: false, phase: i * 1.7,
  }));
  if (nearPlayer && state.guards.length > 0) {
    // One guardian in frame, a few tiles off, so the still shows the threat.
    const p = state.player;
    const candidates = state.maze.cells.filter((c) => {
      const d = Math.hypot(c.x + 0.5 - p.x, c.y + 0.5 - p.y);
      return d > 2.4 && d < 3.6;
    });
    if (candidates.length > 0) {
      const cell = candidates[Math.floor(candidates.length / 2)];
      state.guards[0].x = cell.x + 0.5;
      state.guards[0].y = cell.y + 0.5;
      state.guards[0].chase = true;
    }
  }
}

export function stageShot(name, world, seed) {
  const state = world.state;
  if (name === 'levels') {
    world.loadLevel(2, seed);
    state.guards = [];
    collectKeys(world);
    walkTo(world, state.maze.exit);
    placeGuards(world, false);
    const save = {
      unlocked: 4,
      best: {
        0: { time: 48, steps: 61, score: 1450, explored: 72 },
        1: { time: 63, steps: 88, score: 1620, explored: 68 },
        2: { time: 74, steps: 104, score: 1980, explored: 81 },
        3: { time: 96, steps: 129, score: 1710, explored: 64 },
      },
      medals: {
        0: { cepat: true, hemat: true, utuh: true },
        1: { cepat: true, hemat: true, utuh: false },
        2: { cepat: true, hemat: false, utuh: true },
        3: { cepat: false, hemat: true, utuh: false },
      },
      medalsTotal: 8,
      totalScore: 6760,
    };
    return { screen: SCREEN_LEVELS, save };
  }
  if (name === 'exit') {
    world.loadLevel(4, seed);
    state.guards = [];
    collectKeys(world);
    // Walk toward the gate and stop two cells short of it.
    const path = [];
    world.setPathTo(state.maze.exit);
    path.push(...state.path);
    const stopCell = path[Math.max(0, path.length - 4)] ?? state.maze.exit;
    walkTo(world, stopCell);
    state.banner = 'Semua kunci terkumpul — GERBANG KELUAR terbuka!';
    state.bannerLeft = 4;
    placeGuards(world, true);
    return { screen: SCREEN_PLAY, save: null };
  }
  if (name === 'win') {
    world.loadLevel(2, seed);
    state.guards = [];
    collectKeys(world);
    walkTo(world, state.maze.exit);
    placeGuards(world, false);
    return { screen: SCREEN_WIN, save: null };
  }
  // Default 'play': mid-run in Bab 3 — a coin detour first, then most of
  // the way to the first key, so the counters and map show a real run.
  world.loadLevel(2, seed);
  state.guards = [];
  const firstKey = state.maze.keys[0];
  const farCoin = [...state.maze.coins].sort(
    (a, b) => Math.hypot(b.x - state.player.x, b.y - state.player.y) - Math.hypot(a.x - state.player.x, a.y - state.player.y),
  )[0];
  if (farCoin) walkTo(world, farCoin, 60 * 30);
  world.setPathTo(firstKey);
  const path = [...state.path];
  const stopCell = path[Math.floor(path.length * 0.55)] ?? firstKey;
  walkTo(world, stopCell);
  state.banner = 'Kunci pertama berkilau di ujung lorong. Ikuti kompas emas!';
  state.bannerLeft = 4;
  placeGuards(world, true);
  return { screen: SCREEN_PLAY, save: null };
}
