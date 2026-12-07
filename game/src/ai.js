// The brain for every player the human does not control: pressing, marking,
// support runs, keeper positioning and dives, and when to pass or shoot.
// Pure functions over the match state, so the Node harness can run them.
import { GOAL, PITCH, PLAYER } from './config.js';
import { clamp, dist, len, randRange } from './random.js';
import { goalMouthBottom, goalMouthTop, nearestPlayer, pitchCentreY, predictBall } from './physics.js';

/** The goal a team attacks: the far end in its attack direction. */
export function attackGoal(team, attackDir) {
  const x = attackDir > 0 ? PITCH.x + PITCH.width : PITCH.x;
  return { x, y: pitchCentreY() };
}

/** The goal a team defends. */
export function ownGoal(team, attackDir) {
  return attackGoal(team, -attackDir);
}

/** Where a player stands at kickoff, from the formation table. */
export function formationSpot(p, attackDir) {
  const fx = attackDir > 0 ? p.homeX : 1 - p.homeX;
  return {
    x: PITCH.x + fx * PITCH.width,
    y: PITCH.y + p.homeY * PITCH.height,
  };
}

/** The teammate a pass should go to: open, forward, and not too far. */
export function choosePassTarget(passer, players, rng) {
  const mates = players.filter((q) => q.team === passer.team && q !== passer);
  let best = null;
  let bestScore = -Infinity;
  const goal = attackGoal(passer.team, passer.attackDir);
  for (const m of mates) {
    const forward = (m.x - passer.x) * passer.attackDir;
    let nearestFoe = Infinity;
    for (const f of players) {
      if (f.team === passer.team) continue;
      nearestFoe = Math.min(nearestFoe, dist(m.x, m.y, f.x, f.y));
    }
    const d = dist(passer.x, passer.y, m.x, m.y);
    const score = nearestFoe * 1.4 + forward * 0.9 - d * 0.55 + rng() * 40;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

/** Steer toward a point, with a little wobble so runs never look robotic. */
function steer(p, tx, ty, rng, sprint = false) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = len(dx, dy);
  if (d < 6) return { moveX: 0, moveY: 0, sprint: false, action: null };
  return {
    moveX: dx / d + randRange(rng, -0.06, 0.06),
    moveY: dy / d + randRange(rng, -0.06, 0.06),
    sprint: sprint && d > 90,
    action: null,
  };
}

/** The keeper: hold the line between ball and goal, dive at hard shots. */
function decideKeeper(p, ctx) {
  const { ball, rng } = ctx;
  const goal = ownGoal(p.team, p.attackDir);
  const lineX = goal.x + (p.attackDir > 0 ? -44 : 44);
  const t = clamp((ball.x - goal.x) / (PITCH.width * 0.5), -1, 1);
  const holdY = clamp(
    pitchCentreY() + (ball.y - pitchCentreY()) * 0.7,
    goalMouthTop() + 24,
    goalMouthBottom() - 24,
  );
  // A shot is flying at our goal: dive at where it will be.
  if (ball.isShot && ball.owner === null) {
    const toGoal = (goal.x - ball.x) * (ball.vx === 0 ? 0 : Math.sign(ball.vx));
    const headingIn = ball.vx !== 0 && Math.sign(ball.vx) === Math.sign(goal.x - ball.x);
    const willArriveY = ball.y + (ball.vy / (ball.vx || 1)) * (goal.x - ball.x);
    if (headingIn && Math.abs(ball.x - goal.x) < 620 && willArriveY > goalMouthTop() - 30 && willArriveY < goalMouthBottom() + 30) {
      const arriveIn = Math.abs((goal.x - ball.x) / (ball.vx || 1));
      const ix = clamp(ball.x + ball.vx * arriveIn * 0.85, PITCH.x, PITCH.x + PITCH.width);
      const iy = clamp(ball.y + ball.vy * arriveIn * 0.85, goalMouthTop(), goalMouthBottom());
      return {
        moveX: 0,
        moveY: 0,
        sprint: false,
        action: { type: 'dive', x: ix, y: iy },
      };
    }
  }
  // Shuffle along the line as the ball moves; step out only for a slow ball
  // close to our own goal — never chase it to the far corner, that is the
  // outfielders' job and it leaves the goal empty.
  if (ball.owner === null && Math.abs(ball.x - goal.x) < 300 && dist(p.x, p.y, ball.x, ball.y) < 130 && len(ball.vx, ball.vy) < 260) {
    const predicted = predictBall(ball, 0.3);
    return steer(p, predicted.x, predicted.y, rng, true);
  }
  return steer(p, lineX + (p.attackDir > 0 ? -t * 8 : t * 8), holdY, rng);
}

/** The ball carrier: dribble at goal, pass when pressed, shoot in range. */
function decideCarrier(p, ctx) {
  const { ball, players, rng } = ctx;
  const goal = attackGoal(p.team, p.attackDir);
  const goalDist = dist(p.x, p.y, goal.x, goal.y);
  const foe = nearestPlayer(players, p.x, p.y, 1 - p.team);
  const pressed = foe && dist(p.x, p.y, foe.x, foe.y) < 52;
  // In range with a sight of goal: shoot. Power grows as we get closer.
  // Shots are not automatic: range is short, the chance is modest, the aim
  // wanders, and a shot costs a cooldown — so a blocked shot cannot be
  // re-taken the instant the rebound comes back.
  if (goalDist < 270 && Math.abs(p.y - pitchCentreY()) < 260 && (p.shotCd || 0) <= 0) {
    const power = clamp(1.15 - goalDist / 420, 0.45, 1);
    if (rng() < 0.3 + power * 0.2) {
      return {
        moveX: 0,
        moveY: 0,
        sprint: false,
        action: { type: 'shoot', power, aimY: goal.y + randRange(rng, -130, 130) },
      };
    }
  }
  // Pressed, or no lane forward: lay it off to the open teammate — but only
  // after holding the ball a beat, so a team never hot-potatoes it away the
  // instant it arrives.
  const heldFor = ctx.time - (p.gotBallAt || 0);
  if (pressed && heldFor > 0.6 && rng() < 0.45) {
    return { moveX: 0, moveY: 0, sprint: false, action: { type: 'pass' } };
  }
  // Dribble at the goal, bending away from the nearest defender.
  let tx = goal.x;
  let ty = goal.y + (p.y - goal.y) * 0.15;
  if (foe) {
    const away = Math.atan2(p.y - foe.y, p.x - foe.x);
    tx += Math.cos(away) * 70;
    ty += Math.sin(away) * 70;
  }
  return steer(p, tx, ty, rng, goalDist > 200);
}

/** One decision for one AI player this tick. */
export function aiDecide(p, ctx) {
  const { ball, players, rng, phase } = ctx;
  if (phase !== 'play') {
    const spot = formationSpot(p, p.attackDir);
    return steer(p, spot.x, spot.y, rng);
  }
  if (p.role === 'GK' && ball.owner !== p) return decideKeeper(p, ctx);
  if (p.role === 'GK' && ball.owner === p) {
    // The keeper has it: clear it upfield after a beat.
    if (ctx.time - (p.gotBallAt || 0) > 0.9) {
      return { moveX: 0, moveY: 0, sprint: false, action: { type: 'pass' } };
    }
    return { moveX: 0, moveY: 0, sprint: false, action: null };
  }
  if (ball.owner === p) return decideCarrier(p, ctx);

  const myTeamHasIt = ball.owner !== null && ball.owner.team === p.team;
  const spot = formationSpot(p, p.attackDir);
  if (myTeamHasIt) {
    // Support run: push upfield of the ball, spread wide of the carrier.
    const carrier = ball.owner;
    const lane = p.role === 'FW' ? 0.42 : p.role === 'MF' ? 0.28 : 0.12;
    const tx = clamp(carrier.x + lane * PITCH.width * p.attackDir, PITCH.x + 40, PITCH.x + PITCH.width - 40);
    const spreadY = p.homeY < 0.5 ? PITCH.y + PITCH.height * 0.18 : PITCH.y + PITCH.height * 0.82;
    const ty = spot.y * 0.5 + spreadY * 0.5;
    return steer(p, tx, ty, rng, dist(p.x, p.y, tx, ty) > 160);
  }

  if (ball.owner === null) {
    // Loose ball: the nearest outfielder chases where it will be.
    const predicted = predictBall(ball, 0.35);
    const chaser = nearestPlayer(players, predicted.x, predicted.y, p.team, true);
    if (chaser === p) return steer(p, predicted.x, predicted.y, rng, true);
    // Everyone else drops goal-side of the ball.
    const goal = ownGoal(p.team, p.attackDir);
    const tx = spot.x * 0.6 + ball.x * 0.25 + goal.x * 0.15;
    const ty = spot.y * 0.6 + ball.y * 0.25 + pitchCentreY() * 0.15;
    return steer(p, tx, ty, rng);
  }

  // Opponents have it: nearest presses the carrier, the next marks a runner.
  const carrier = ball.owner;
  const predicted = { x: carrier.x + carrier.vx * 0.25, y: carrier.y + carrier.vy * 0.25 };
  const presser = nearestPlayer(players, predicted.x, predicted.y, p.team, true);
  if (presser === p) return steer(p, predicted.x, predicted.y, rng, true);
  const runners = players
    .filter((q) => q.team !== p.team && q.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, attackGoal(a.team, a.attackDir).x, attackGoal(a.team, a.attackDir).y) - dist(b.x, b.y, attackGoal(b.team, b.attackDir).x, attackGoal(b.team, b.attackDir).y));
  const mark = runners[0];
  if (mark) {
    const goal = ownGoal(p.team, p.attackDir);
    const mx = mark.x + (goal.x - mark.x) * 0.14;
    const my = mark.y + (goal.y - mark.y) * 0.14;
    return steer(p, mx, my, rng, dist(p.x, p.y, mx, my) > 200);
  }
  return steer(p, spot.x, spot.y, rng);
}
