// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. Screens:
// title, level select (with the medal cabinet), play, paused, win, lose.
// Progress — unlocked chapters, best time/steps/score, and every medal
// ever earned — persists in localStorage, so the game remembers the
// player between visits.
//
// ?seed=N fixes the mazes. ?shot=play|exit|win|levels stages a screenshot
// scene and sets window.__shotReady. ?autotest=1 walks every chamber's
// solution (keys, then the gate) headlessly and reports PASS/FAIL in the
// status line and document title.
import { SAVE_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_COIN, EVENT_GATE_OPEN, EVENT_HIT, EVENT_KEY, EVENT_LANTERN,
  EVENT_LOSE, EVENT_WIN, createWorld,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput,
} from './input.js';
import {
  SCREEN_LEVELS, SCREEN_LOSE, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE,
  SCREEN_WIN, createRenderer, formatTime, getButtons,
} from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function emptySave() {
  return { unlocked: 0, best: {}, medals: {}, medalsTotal: 0, totalScore: 0 };
}

function loadSave() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return emptySave();
    const parsed = JSON.parse(raw);
    return { ...emptySave(), ...parsed };
  } catch {
    return emptySave();
  }
}

function storeSave(save) {
  save.medalsTotal = Object.values(save.medals).reduce(
    (sum, m) => sum + (m.cepat ? 1 : 0) + (m.hemat ? 1 : 0) + (m.utuh ? 1 : 0), 0,
  );
  save.totalScore = Object.values(save.best).reduce((sum, b) => sum + (b.score ?? 0), 0);
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Storage can be off (private windows): progress lasts this visit only.
  }
}

function recordWin(save, levelIndex, result) {
  const prev = save.best[levelIndex];
  save.best[levelIndex] = {
    time: prev ? Math.min(prev.time, Math.round(result.time)) : Math.round(result.time),
    steps: prev ? Math.min(prev.steps, result.steps) : result.steps,
    score: prev ? Math.max(prev.score, result.score) : result.score,
    explored: prev ? Math.max(prev.explored, result.explored) : result.explored,
  };
  const medals = save.medals[levelIndex] ?? { cepat: false, hemat: false, utuh: false };
  medals.cepat = medals.cepat || result.medals.cepat;
  medals.hemat = medals.hemat || result.medals.hemat;
  medals.utuh = medals.utuh || result.medals.utuh;
  save.medals[levelIndex] = medals;
  save.unlocked = Math.min(6, Math.max(save.unlocked, levelIndex + 1));
  storeSave(save);
}

function runShot(name) {
  const save = loadSave();
  const scene = stageShot(name, world, seed);
  const shownSave = scene.save ?? save;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, shownSave);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** Headless play-test: walk keys -> gate in all seven chambers. */
function runAutotest() {
  const IDLE = { dx: 0, dy: 0, sprint: false };
  const lines = [];
  let allPass = true;
  for (let level = 0; level < 7; level += 1) {
    world.loadLevel(level, 4242);
    world.state.guards = [];
    const walkTo = (cell) => {
      world.setPathTo(cell);
      for (let i = 0; i < 60 * 120; i += 1) {
        world.step(STEP, IDLE);
        const here = world.cellOf(world.state.player.x, world.state.player.y);
        if (here.x === cell.x && here.y === cell.y) return true;
        if (world.state.path.length === 0) world.setPathTo(cell);
        if (world.state.result) return world.state.result.win;
      }
      return false;
    };
    let ok = true;
    for (const key of world.state.maze.keys) ok = walkTo(key) && ok;
    ok = walkTo(world.state.maze.exit) && ok;
    const r = world.state.result;
    const pass = ok && r?.win === true;
    allPass = allPass && pass;
    lines.push(
      `L${level + 1}:${pass ? 'PASS' : 'FAIL'} t=${r ? formatTime(r.time) : '-'} steps=${r?.steps ?? '-'} sol=${world.state.maze.solutionSteps} map=${r?.explored ?? '-'}%`,
    );
  }
  const verdict = `AUTOTEST ${allPass ? 'PASS' : 'FAIL'} | ${lines.join(' | ')}`;
  document.title = verdict;
  status.textContent = verdict;
  window.__autotest = verdict;
  renderer.draw(world.state, SCREEN_WIN, loadSave());
}

function runGame() {
  const input = createInput(canvas, renderer.toField);
  const save = loadSave();
  storeSave(save);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let lastSteps = 0;
  let lastHoverCell = -1;

  function announce(message) {
    status.textContent = message;
  }

  function startLevel(index) {
    world.loadLevel(index, seed);
    accumulator = 0;
    lastSteps = 0;
    screen = SCREEN_PLAY;
    announce(`Bab ${index + 1}: ${world.state.level.name}. Ambil ${world.state.maze.keys.length} kunci, lalu capai Gerbang Keluar.`);
  }

  function onWin() {
    recordWin(save, world.state.levelIndex, world.state.result);
    screen = SCREEN_WIN;
    sound.win();
    const r = world.state.result;
    announce(`Gerbang terlewati! Waktu ${formatTime(r.time)}, ${r.steps} langkah, skor ${r.score}.`);
  }

  function onLose() {
    screen = SCREEN_LOSE;
    sound.lose();
    announce('Lentera padam. Tekan Enter untuk coba lagi.');
  }

  function pressButton(id) {
    sound.unlock();
    sound.click();
    if (id === 'start') startLevel(Math.min(save.unlocked, 6));
    else if (id === 'levels') { screen = SCREEN_LEVELS; announce('Pilih bab.'); }
    else if (id === 'back') { screen = SCREEN_TITLE; }
    else if (id === 'resume') { screen = SCREEN_PLAY; }
    else if (id === 'replay') startLevel(world.state.levelIndex);
    else if (id === 'next') {
      if (world.state.levelIndex < 6) startLevel(world.state.levelIndex + 1);
      else screen = SCREEN_LEVELS;
    } else if (id.startsWith('level:')) {
      const index = Number.parseInt(id.slice(6), 10);
      if (index <= save.unlocked) startLevel(index);
    }
  }

  function hoverButtonId() {
    if (screen === SCREEN_PLAY) return null;
    const { x, y } = input.pointer;
    for (const b of getButtons(screen, save)) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
    }
    return null;
  }

  function handleClick() {
    const click = input.takeClick();
    if (!click) return;
    sound.unlock();
    if (screen === SCREEN_PLAY) {
      const cell = renderer.cellAtField(world.state, click.x, click.y);
      if (cell) {
        world.setPathTo(cell);
        sound.click();
      }
      return;
    }
    for (const b of getButtons(screen, save)) {
      if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
        if (!b.locked) pressButton(b.id);
        return;
      }
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (!actions) return;
    sound.unlock();
    if (actions & ACTION_MUTE) {
      announce(sound.toggleMute() ? 'Suara mati.' : 'Suara menyala.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_LOSE)) {
      startLevel(world.state.levelIndex);
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) { screen = SCREEN_PAUSED; announce('Jeda.'); return; }
      if (screen === SCREEN_PAUSED) { screen = SCREEN_PLAY; announce('Lanjut.'); return; }
      if (screen === SCREEN_LEVELS) { screen = SCREEN_TITLE; return; }
    }
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE) startLevel(Math.min(save.unlocked, 6));
      else if (screen === SCREEN_WIN) pressButton('next');
      else if (screen === SCREEN_LOSE) startLevel(world.state.levelIndex);
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
  }

  function step() {
    const events = world.step(STEP, input.direction());
    if (world.state.steps !== lastSteps) {
      lastSteps = world.state.steps;
      if (lastSteps % 2 === 0) sound.step();
    }
    if (events & EVENT_COIN) sound.coin();
    if (events & EVENT_KEY) { sound.key(); announce(`Kunci ${world.state.keysGot} dari ${world.state.maze.keys.length}.`); }
    if (events & EVENT_LANTERN) sound.lantern();
    if (events & EVENT_GATE_OPEN) { sound.gateOpen(); announce('Gerbang Keluar terbuka!'); }
    if (events & EVENT_HIT) { sound.hit(); announce(`Tersentuh penjaga! Hati tersisa ${world.state.hearts}.`); }
    if (events & EVENT_WIN) onWin();
    else if (events & EVENT_LOSE) onLose();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClick();
    if (screen === SCREEN_PLAY) {
      // Hover preview: the dotted route to the cell under the mouse.
      const cell = renderer.cellAtField(world.state, input.pointer.x, input.pointer.y);
      const cellIndex = cell ? cell.y * world.state.maze.cols + cell.x : -1;
      if (cellIndex !== lastHoverCell) {
        lastHoverCell = cellIndex;
        if (cell) world.previewPathTo(cell);
        else world.state.hoverPath = [];
      }
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      // Keep the backdrop alive behind menus (torch flicker, particles).
      world.state.elapsed += 1 / 60;
    }
    renderer.draw(world.state, screen, save, hoverButtonId());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    }
  });

  world.loadLevel(0, seed);
  announce('Lentera Terakhir. Tekan Enter atau klik Mulai Bermain.');
  requestAnimationFrame(frame);
}

if (params.get('autotest')) runAutotest();
else if (shot) runShot(shot);
else runGame();
