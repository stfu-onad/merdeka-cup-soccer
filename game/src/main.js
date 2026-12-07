// Boot and the frame loop: fit the 1280x800 canvas to the window, run the
// match on a fixed 1/60 step whatever the display rate, and render. With
// ?shot=start|play|goal|end the game instead stages that scene from the real
// rules, renders it once, and stops — that is how the screenshots are taken.
import { STEP, VIEW } from './config.js';
import { SoundBank } from './audio.js';
import { createInput, attachInput, clearEdges } from './input.js';
import { createMatch, stageShot, stepMatch } from './match.js';
import { render } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 5) || 5;

const sound = new SoundBank();
const input = createInput();
attachInput(canvas, input, () => sound.resume());

let match = createMatch(seed, { autopilot: !!shotName });
match.sound = sound;

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function announce() {
  if (!statusEl) return;
  const s = match.score;
  statusEl.textContent = `Merdeka Cup: Garuda Merah ${s[0]}, Biru Samudra ${s[1]}. ${match.phase}.`;
}

/** Stage one screenshot scene, retrying seeds for 'goal' until one lands. */
function stageScene(name) {
  if (name !== 'goal') return stageShot(name, match);
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const candidate = createMatch(seed + attempt * 20, { autopilot: true });
    if (stageShot('goal', candidate)) {
      match = candidate;
      match.sound = sound;
      return true;
    }
  }
  return false;
}

if (shotName) {
  // Screenshot mode: no animation loop, one deterministic frame.
  const ok = stageScene(shotName);
  document.title = `Merdeka Cup — ${shotName}${ok ? '' : ' (scene missed)'}`;
  render(ctx, match, 1.234);
  announce();
  window.__merdekaShotDone = ok;
} else {
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      // A click on the title screen kicks off, like Enter does.
      if (input.clicked && match.phase === 'title') input.start = true;
      stepMatch(match, STEP, input);
      clearEdges(input);
      acc -= STEP;
    }
    render(ctx, match, now / 1000);
    announce();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
