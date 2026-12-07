// Keyboard and mouse input: held keys become a movement vector, and presses
// become one-shot edges (pass, switch, pause, restart, start, shot release)
// that the match consumes once. The canvas listens; the match never touches
// the DOM, so the Node harness can feed it a plain input object instead.
import { VIEW } from './config.js';

const KEYMAP = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
  Space: 'shoot',
};

export function createInput() {
  return {
    keys: new Set(),
    moveX: 0,
    moveY: 0,
    sprint: false,
    shootHeld: false,
    shootReleased: false,
    pass: false,
    switch: false,
    pause: false,
    restart: false,
    start: false,
    // Mouse position in logical canvas pixels, and a click edge.
    mouseX: 0,
    mouseY: 0,
    clicked: false,
  };
}

/** Recompute the held movement vector from the key set. */
export function refreshHeld(input) {
  const k = input.keys;
  input.moveX = (k.has('right') ? 1 : 0) - (k.has('left') ? 1 : 0);
  input.moveY = (k.has('down') ? 1 : 0) - (k.has('up') ? 1 : 0);
  input.sprint = k.has('sprint');
  input.shootHeld = k.has('shoot');
}

/** Clear the one-shot edges after the match has consumed them. */
export function clearEdges(input) {
  input.shootReleased = false;
  input.pass = false;
  input.switch = false;
  input.pause = false;
  input.restart = false;
  input.start = false;
  input.clicked = false;
}

/** Wire a canvas and the window to an input state. Returns a detach function. */
export function attachInput(canvas, input, onFirstGesture) {
  const down = (e) => {
    if (e.repeat) return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (KEYMAP[e.code]) input.keys.add(KEYMAP[e.code]);
    if (e.code === 'KeyX') input.pass = true;
    if (e.code === 'KeyQ' || e.code === 'Tab') {
      e.preventDefault();
      input.switch = true;
    }
    if (e.code === 'KeyP' || e.code === 'Escape') input.pause = true;
    if (e.code === 'KeyR') input.restart = true;
    if (e.code === 'Enter') input.start = true;
    if (e.code === 'Space') input.shootHeld = true;
    refreshHeld(input);
    onFirstGesture?.();
  };
  const up = (e) => {
    if (KEYMAP[e.code]) input.keys.delete(KEYMAP[e.code]);
    if (e.code === 'Space') {
      input.shootHeld = false;
      input.shootReleased = true;
    }
    refreshHeld(input);
  };
  const mouse = (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - rect.left) / rect.width) * VIEW.width;
    input.mouseY = ((e.clientY - rect.top) / rect.height) * VIEW.height;
    input.clicked = true;
    input.pass = true;
    onFirstGesture?.();
  };
  const blur = () => {
    input.keys.clear();
    refreshHeld(input);
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  canvas.addEventListener('pointerdown', mouse);
  window.addEventListener('blur', blur);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    canvas.removeEventListener('pointerdown', mouse);
    window.removeEventListener('blur', blur);
  };
}
