// Local honest test: 5 full AI-vs-AI matches, different seeds, headless.
// Prints a table: score, shots, passes, tackles, saves, blocks, possession,
// out-of-bounds events, and whether each match reached full time.
// Also checks a full-charge human shot is ~900 px/s, and that the same seed
// replays byte-identically (same score and event log).
import { createMatch, doShoot, stepMatch, matchSummary } from '../game/src/match.js';
import { STEP } from '../game/src/config.js';

function runMatch(seed) {
  const m = createMatch(seed, { autopilot: true });
  m.phase = 'countdown';
  m.phaseT = 0;
  let steps = 0;
  while (m.phase !== 'fulltime' && steps < 60 * 400) {
    stepMatch(m, STEP);
    steps += 1;
  }
  return { m, steps, summary: matchSummary(m), events: [...m.events] };
}

const seeds = [11, 12, 13, 14, 15];
console.log('seed | score | shots | passes | tackles | saves | blocks | possession | oob | fulltime | steps');
for (const s of seeds) {
  const { summary, steps } = runMatch(s);
  console.log(
    `${s} | ${summary.score} | ${summary.shots} | ${summary.passes} | ${summary.tackles} | ${summary.saves} | ${summary.blocks} | ${summary.possession} | ${summary.outOfBounds} | ${summary.fulltime} | ${steps}`,
  );
}

// Full-charge human shot speed.
const shot = createMatch(11, { autopilot: true });
const shooter = shot.players.find((p) => p.team === 0 && p.role === 'FW');
const speed = doShoot(shot, shooter, 1.0, 400);
console.log(`full-charge shot speed: ${speed.toFixed(0)} px/s (target ~900)`);

// Determinism: same seed twice must give the same score and event log.
const a = runMatch(11);
const b = runMatch(11);
const same = a.summary.score === b.summary.score && JSON.stringify(a.events) === JSON.stringify(b.events);
console.log(`determinism seed 11: score ${a.summary.score} vs ${b.summary.score}, events identical: ${same}`);
if (!same) process.exitCode = 1;

// Every match must reach full time with zero out-of-bounds.
const bad = seeds.map(runMatch).filter((r) => !r.summary.fulltime || r.summary.outOfBounds > 0);
if (bad.length > 0) {
  console.log('FAIL: some match did not reach fulltime or left the pitch');
  process.exitCode = 1;
} else {
  console.log('OK: 5/5 matches reached fulltime, 0 out-of-bounds');
}
