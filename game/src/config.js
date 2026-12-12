// Lentera Terakhir — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 60;

/** The maze viewport (left) and the HUD panel (right) inside the field. */
export const VIEW = { x: 16, y: 16, width: 856, height: 688 };
export const PANEL = { x: 888, y: 16, width: 376, height: 688 };

export const TILE = 46; // pixels per maze tile in the viewport

export const PLAYER = {
  speed: 3.4, // tiles per second
  sprintSpeed: 5.6,
  radius: 0.32, // in tiles, for wall collision
  invulnerable: 1.6, // seconds after a guardian touch
  staminaMax: 100,
  staminaDrain: 34, // per second while sprinting
  staminaRegen: 22,
};

export const HEARTS = 3;
export const TOUCH_PENALTY = 5; // seconds added to the clock on a guardian touch
export const LIGHT = { base: 4.6, lanternBonus: 2.2, lanternSeconds: 22 };

export const SCORE = {
  coin: 100,
  key: 250,
  lantern: 50,
  exploredPerPercent: 5,
  noHitBonus: 300,
  timeBonusPerSecond: 10, // per second under twice the par time
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const SAVE_KEY = 'lentera-terakhir.save.v1';

export const UI = {
  backdrop: '#0a0e14',
  panel: '#141c28',
  panelEdge: '#2a3a52',
  ink: '#f4ecd8',
  muted: '#9db0c8',
  gold: '#f6c453',
  goldDeep: '#c98f1b',
  teal: '#3fd0c9',
  red: '#ef6461',
  green: '#7bd88a',
};
