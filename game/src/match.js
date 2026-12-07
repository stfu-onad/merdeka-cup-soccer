// The match: state machine (title / countdown / play / goal / halftime /
// fulltime / paused), the 180-second clock, goals, stamina, tackles, human
// passes and charged shots, and the ?shot= scene staging. Pure logic — no
// DOM — so the Node harness can simulate whole matches headless.
import { FORMATION, GOAL, MATCH, PASS, PITCH, PLAYER, SHOT, STEP, TEAMS } from './config.js';
import { clamp, createRandom, dist, len } from './random.js';
import { aiDecide, attackGoal, choosePassTarget, formationSpot, ownGoal } from './ai.js';
import {
  createBall,
  dribbleBall,
  goalMouthBottom,
  goalMouthTop,
  kickBall,
  nearestPlayer,
  pitchCentreX,
  pitchCentreY,
  separatePlayers,
  stepBall,
  stepPlayer,
  tryBlockShot,
  tryPickup,
} from './physics.js';

/** A fresh player from one formation row. */
function makePlayer(team, row, index) {
  return {
    id: index,
    team,
    role: row.role,
    num: row.num,
    homeX: row.x,
    homeY: row.y,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    faceX: team === 0 ? 1 : -1,
    faceY: 0,
    stamina: PLAYER.staminaMax,
    sprinting: false,
    tackleCd: 0,
    diving: null,
    gotBallAt: -10,
    attackDir: team === 0 ? 1 : -1,
  };
}

/** A fresh match. `opts.autopilot` lets the AI drive the home team too. */
export function createMatch(seed, opts = {}) {
  const rng = createRandom(seed);
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let i = 0; i < FORMATION.length; i += 1) {
      players.push(makePlayer(team, FORMATION[i], team * FORMATION.length + i));
    }
  }
  const match = {
    seed,
    rng,
    time: 0,
    clock: MATCH.seconds,
    phase: 'title',
    prevPhase: 'title',
    phaseT: 0,
    halftimeDone: false,
    score: [0, 0],
    attackDir: 1,
    players,
    ball: createBall(),
    controlled: null,
    charge: 0,
    charging: false,
    autopilot: !!opts.autopilot,
    sound: null,
    stats: {
      shots: [0, 0],
      passes: [0, 0],
      tackles: [0, 0],
      saves: [0, 0],
      blocks: [0, 0],
      possession: [0, 0],
    },
    lastGoal: null,
    lastScorer: null,
    events: [],
    outOfBounds: 0,
  };
  resetPositions(match, 0);
  match.phase = 'title';
  return match;
}

/** Line every player up and put the ball at the centre for a kickoff. */
export function resetPositions(match, kickoffTeam) {
  const { players, ball } = match;
  for (const p of players) {
    const spot = formationSpot(p, p.attackDir);
    p.x = spot.x;
    p.y = spot.y;
    p.vx = 0;
    p.vy = 0;
    p.stamina = PLAYER.staminaMax;
    p.tackleCd = 0;
    p.diving = null;
    p.faceX = p.attackDir;
    p.faceY = 0;
  }
  const fw = players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  fw.x = pitchCentreX() - 24 * fw.attackDir;
  fw.y = pitchCentreY();
  fw.faceX = fw.attackDir;
  ball.x = pitchCentreX();
  ball.y = pitchCentreY();
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = fw;
  ball.lastTouch = fw;
  ball.passTarget = null;
  ball.isShot = false;
  ball.pickupDelay = 0;
  ball.trail.length = 0;
  fw.gotBallAt = match.time;
  pickControlled(match);
}

/** The home player the human drives: nearest outfielder to the ball. */
export function pickControlled(match) {
  const { ball, players } = match;
  const anchor = ball.owner || ball;
  const next = nearestPlayer(players, anchor.x, anchor.y, 0, true);
  if (next) match.controlled = next;
}

/** Which team scored when the ball crossed the named end of the pitch. */
function goalTeam(match, end) {
  const rightIsHome = match.attackDir > 0;
  if (end === 'goal-right') return rightIsHome ? 0 : 1;
  return rightIsHome ? 1 : 0;
}

/** Pass to the open teammate: a pass is never blocked, only a hard shot is. */
export function doPass(match, passer) {
  const target = choosePassTarget(passer, match.players, match.rng);
  if (!target) return false;
  const tx = target.x + target.vx * 0.3;
  const ty = target.y + target.vy * 0.3;
  kickBall(match.ball, tx - passer.x, ty - passer.y, PASS.speed, 70);
  match.ball.passTarget = target;
  match.ball.lastTouch = passer;
  match.stats.passes[passer.team] += 1;
  match.sound?.kick(0.4);
  return true;
}

/** Shoot at the goal the team attacks; full charge is about 900 px/s. */
export function doShoot(match, shooter, power, aimY) {
  const goal = attackGoal(shooter.team, shooter.attackDir);
  const speed = SHOT.minSpeed + clamp(power, 0, 1) * (SHOT.maxSpeed - SHOT.minSpeed);
  const targetY = aimY === undefined ? goal.y : aimY;
  kickBall(match.ball, goal.x - shooter.x, targetY - shooter.y, speed, 130 * power);
  match.ball.lastTouch = shooter;
  match.stats.shots[shooter.team] += 1;
  shooter.shotCd = 1.5;
  match.sound?.kick(power);
  return speed;
}

/** Start a keeper dive at a point on the goalmouth. */
export function doDive(match, keeper, x, y) {
  if (keeper.diving) return;
  keeper.diving = { x, y, t: 0.55 };
  keeper.vx = 0;
  keeper.vy = 0;
}

/**
 * A defender standing on the carrier tries to win the ball: about half the
 * attempts pop it loose away from the tackler; a failed attempt still costs
 * the defender their tackle cooldown, so tackles cannot be spammed.
 */
export function tryTackles(match) {
  const { ball, players } = match;
  const carrier = ball.owner;
  if (!carrier) return;
  for (const p of players) {
    if (p.team === carrier.team || p.tackleCd > 0 || p.diving) continue;
    if (dist(p.x, p.y, carrier.x, carrier.y) > PLAYER.tackleRange) continue;
    p.tackleCd = PLAYER.tackleCooldown;
    if (match.rng() > 0.5) return;
    // The ball pops back over the tackler, toward their own half — and only
    // the tackler may collect it while it is still fast, so a won tackle
    // actually changes possession instead of bouncing back to the carrier.
    // It pops AWAY from the tackler's own goal (upfield), never into it: a
    // tackle by the keeper must clear the danger, not score an own goal.
    const defended = ownGoal(p.team, p.attackDir);
    const away = Math.atan2(ball.y - defended.y, ball.x - defended.x);
    kickBall(ball, Math.cos(away), Math.sin(away), 280, 50);
    ball.passTarget = p;
    ball.lastTouch = p;
    match.stats.tackles[p.team] += 1;
    match.events.push(`${match.time.toFixed(1)} tackle team${p.team}`);
    match.sound?.kick(0.25);
    return;
  }
}

/** The ball crossed a goal line inside the mouth: celebrate, then kick off. */
function onGoal(match, end) {
  const team = goalTeam(match, end);
  match.score[team] += 1;
  match.lastGoal = { team, minute: Math.floor(match.time / 60) + 1 };
  match.lastScorer = team;
  const goalX = end === 'goal-right' ? PITCH.x + PITCH.width : PITCH.x;
  match.ball.x = goalX + (end === 'goal-right' ? GOAL.depth / 2 : -GOAL.depth / 2);
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.isShot = false;
  match.phase = 'goal';
  match.phaseT = 0;
  match.charge = 0;
  match.charging = false;
  match.events.push(`${match.time.toFixed(1)} GOAL team${team} ${match.score[0]}-${match.score[1]}`);
  match.sound?.cheer();
  match.sound?.whistle();
}

/** Drive one player for a tick: AI, or the human's controlled player. */
function drivePlayer(match, p, dt, input) {
  const ctx = {
    ball: match.ball,
    players: match.players,
    rng: match.rng,
    phase: match.phase,
    time: match.time,
  };
  const human = !match.autopilot && match.controlled === p && p.team === 0;
  if (p.diving) {
    const d = p.diving;
    const dx = d.x - p.x;
    const dy = d.y - p.y;
    const dd = len(dx, dy);
    d.t -= dt;
    if (dd > 8 && d.t > 0) {
      p.vx = (dx / dd) * 640;
      p.vy = (dy / dd) * 640;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    if (d.t <= 0) p.diving = null;
    return;
  }
  if (human) {
    const sprint = !!(input && input.sprint);
    stepPlayer(p, dt, input ? input.moveX : 0, input ? input.moveY : 0, sprint);
    return;
  }
  const decision = aiDecide(p, ctx);
  if (decision.action?.type === 'pass') doPass(match, p);
  else if (decision.action?.type === 'shoot') {
    doShoot(match, p, decision.action.power, decision.action.aimY);
  } else if (decision.action?.type === 'dive') {
    doDive(match, p, decision.action.x, decision.action.y);
  }
  stepPlayer(p, dt, decision.moveX, decision.moveY, decision.sprint);
}

/** One tick of open play: players, ball, tackles, goals, clock. */
function playStep(match, dt, input) {
  match.time += dt;
  match.clock -= dt;
  const { ball, players } = match;
  if (ball.pickupDelay > 0) ball.pickupDelay -= dt;
  for (const p of players) {
    if (p.tackleCd > 0) p.tackleCd -= dt;
    if (p.shotCd > 0) p.shotCd -= dt;
  }

  // Human input: charge a shot while Space is held, fire on release.
  const human = match.controlled;
  if (!match.autopilot && human && ball.owner === human) {
    if (input?.shootHeld) {
      match.charging = true;
      match.charge = Math.min(1, match.charge + dt / SHOT.chargeTime);
    } else if (match.charging && input?.shootReleased) {
      const aimY = pitchCentreY() + (input.moveY || 0) * 110;
      doShoot(match, human, match.charge, aimY);
      match.charge = 0;
      match.charging = false;
    }
    if (input?.pass) doPass(match, human);
    if (input?.switch) {
      const next = players
        .filter((q) => q.team === 0 && q.role !== 'GK' && q !== human)
        .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))[0];
      if (next) match.controlled = next;
    }
  } else {
    match.charge = 0;
    match.charging = false;
  }

  for (const p of players) drivePlayer(match, p, dt, input);
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) separatePlayers(players[i], players[j]);
  }
  tryTackles(match);

  if (ball.owner) {
    dribbleBall(ball, ball.owner);
    match.stats.possession[ball.owner.team] += dt;
    if (ball.owner.role === 'GK') ball.owner.gotBallAt = match.time;
  } else {
    const event = stepBall(ball, dt);
    if (event === 'goal-left' || event === 'goal-right') {
      onGoal(match, event);
      return;
    }
    if (event === 'post') match.sound?.post();
    if (ball.isShot) {
      const shooterTeam = ball.lastTouch ? ball.lastTouch.team : -1;
      if (tryBlockShot(ball, players, shooterTeam)) {
        match.stats.blocks[1 - shooterTeam] += 1;
        const keeper = players.find((q) => q.team === 1 - shooterTeam && q.role === 'GK');
        if (keeper && dist(keeper.x, keeper.y, ball.x, ball.y) < 90) match.stats.saves[1 - shooterTeam] += 1;
        match.events.push(`${match.time.toFixed(1)} block team${1 - shooterTeam}`);
      }
    }
    const got = tryPickup(ball, players);
    if (got) {
      got.gotBallAt = match.time;
      if (got.team === 0 && !match.autopilot) pickControlled(match);
    }
  }

  // Sanity: the ball may only leave the pitch through a goal mouth.
  if (ball.x < PITCH.x - GOAL.depth - 4 || ball.x > PITCH.x + PITCH.width + GOAL.depth + 4
    || ball.y < PITCH.y - BALL_RADIUS_MARGIN || ball.y > PITCH.y + PITCH.height + BALL_RADIUS_MARGIN) {
    match.outOfBounds += 1;
    match.events.push(`${match.time.toFixed(1)} OUT-OF-BOUNDS ${ball.x.toFixed(0)},${ball.y.toFixed(0)}`);
    ball.x = clamp(ball.x, PITCH.x, PITCH.x + PITCH.width);
    ball.y = clamp(ball.y, PITCH.y, PITCH.y + PITCH.height);
  }

  // Halftime at 90 seconds, full time at 0.
  if (!match.halftimeDone && match.clock <= MATCH.halftimeAt) {
    match.halftimeDone = true;
    match.phase = 'halftime';
    match.phaseT = 0;
    match.sound?.whistle();
    return;
  }
  if (match.clock <= 0) {
    match.clock = 0;
    match.phase = 'fulltime';
    match.phaseT = 0;
    match.sound?.whistle(true);
  }
}

const BALL_RADIUS_MARGIN = 16;

/** Advance the match one fixed step. `input` may be null (autopilot). */
export function stepMatch(match, dt, input = null) {
  // A tab that was hidden for seconds must not jump the simulation forward
  // in one huge step: clamp, and count the steps the harness reports.
  dt = Math.min(dt, 1 / 20);
  match.steps = (match.steps || 0) + 1;
  if (input?.restart) {
    const fresh = createMatch(match.seed, { autopilot: match.autopilot });
    fresh.sound = match.sound;
    Object.assign(match, fresh);
    match.phase = 'countdown';
    match.phaseT = 0;
    return;
  }
  if (input?.pause && match.phase !== 'paused' && match.phase !== 'title' && match.phase !== 'fulltime') {
    match.prevPhase = match.phase;
    match.phase = 'paused';
    return;
  }
  if (input?.pause && match.phase === 'paused') {
    match.phase = match.prevPhase;
    return;
  }
  switch (match.phase) {
    case 'title':
      if (input?.start) {
        match.phase = 'countdown';
        match.phaseT = 0;
        match.sound?.whistle();
      }
      break;
    case 'countdown':
      match.phaseT += dt;
      if (match.phaseT >= MATCH.countdown) {
        match.phase = 'play';
        match.phaseT = 0;
      }
      break;
    case 'play':
      playStep(match, dt, input);
      break;
    case 'goal':
      match.phaseT += dt;
      if (match.phaseT >= MATCH.goalBanner) {
        const conceded = 1 - (match.lastScorer ?? 0);
        resetPositions(match, conceded);
        match.phase = 'play';
        match.phaseT = 0;
      }
      break;
    case 'halftime': {
      match.phaseT += dt;
      if (match.phaseT >= MATCH.halftimeBanner) {
        match.attackDir *= -1;
        for (const p of match.players) p.attackDir *= -1;
        resetPositions(match, 1);
        match.phase = 'play';
        match.phaseT = 0;
      }
      break;
    }
    case 'paused':
    case 'fulltime':
      break;
    default:
      break;
  }
}

/**
 * Stage a screenshot scene: run the real rules forward from a fresh match
 * until the scene is reached. Returns true when the scene was reached.
 * 'start' is the title screen, 'play' is mid-match, 'goal' freezes on the
 * goal banner, 'end' is the full-time whistle.
 */
export function stageShot(name, match) {
  const maxSteps = 60 * 400;
  if (name === 'start') {
    match.phase = 'title';
    return true;
  }
  match.autopilot = true;
  match.phase = 'countdown';
  match.phaseT = 0;
  if (name === 'play') {
    for (let i = 0; i < maxSteps; i += 1) {
      stepMatch(match, STEP);
      if (match.phase === 'play' && match.time >= 45) return true;
      if (match.phase === 'fulltime') return false;
    }
    return false;
  }
  if (name === 'goal') {
    for (let i = 0; i < maxSteps; i += 1) {
      stepMatch(match, STEP);
      if (match.phase === 'goal') return true;
      if (match.phase === 'fulltime') return false;
    }
    return false;
  }
  // 'end': run the whole match to the whistle.
  for (let i = 0; i < maxSteps; i += 1) {
    stepMatch(match, STEP);
    if (match.phase === 'fulltime') return true;
  }
  return false;
}

/** A one-line summary of a finished match, for the local test table. */
export function matchSummary(match) {
  return {
    score: `${match.score[0]}-${match.score[1]}`,
    shots: `${match.stats.shots[0]}-${match.stats.shots[1]}`,
    passes: `${match.stats.passes[0]}-${match.stats.passes[1]}`,
    tackles: `${match.stats.tackles[0]}-${match.stats.tackles[1]}`,
    saves: `${match.stats.saves[0]}-${match.stats.saves[1]}`,
    blocks: `${match.stats.blocks[0]}-${match.stats.blocks[1]}`,
    possession: `${Math.round(match.stats.possession[0])}s-${Math.round(match.stats.possession[1])}s`,
    outOfBounds: match.outOfBounds,
    fulltime: match.phase === 'fulltime',
  };
}
