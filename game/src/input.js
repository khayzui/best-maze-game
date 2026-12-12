// Keyboard and pointer input. Held keys give a steering direction (WASD
// and arrows, Shift to sprint); one-shot presses (confirm, pause, restart,
// mute) are queued as bit flags and taken once by the loop. The pointer
// reports field-space positions for click-to-walk paths, hover previews
// and button presses.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas, toField) {
  const held = { left: false, right: false, up: false, down: false, sprint: false };
  let actions = 0;
  const pointer = { x: -1, y: -1, downAt: null, clicked: null };

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (SPRINT.has(event.code)) held.sprint = true;
    else if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (RESTART.has(event.code)) { if (!event.repeat) actions |= ACTION_RESTART; }
    else if (MUTE.has(event.code)) { if (!event.repeat) actions |= ACTION_MUTE; }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (SPRINT.has(event.code)) held.sprint = false;
  });
  window.addEventListener('blur', () => {
    held.left = held.right = held.up = held.down = held.sprint = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = toField(event.clientX, event.clientY);
    if (p) { pointer.x = p.x; pointer.y = p.y; }
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toField(event.clientX, event.clientY);
    if (p) { pointer.x = p.x; pointer.y = p.y; pointer.downAt = p; }
  });
  canvas.addEventListener('pointerup', (event) => {
    const p = toField(event.clientX, event.clientY);
    if (p && pointer.downAt) pointer.clicked = p;
    pointer.downAt = null;
  });

  return {
    direction() {
      return {
        dx: (held.right ? 1 : 0) - (held.left ? 1 : 0),
        dy: (held.down ? 1 : 0) - (held.up ? 1 : 0),
        sprint: held.sprint,
      };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    pointer,
    takeClick() {
      const clicked = pointer.clicked;
      pointer.clicked = null;
      return clicked;
    },
  };
}
