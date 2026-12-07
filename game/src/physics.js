// Pure ball and player physics: no DOM, no rendering, so the Node simulation
// harness can run whole matches headless. The match owns the players and the
// ball; this module moves them and reports what happened.
import { BALL, GOAL, PITCH, PLAYER } from './config.js';
import { clamp, dist, len } from './random.js';

export function goalMouthTop() {
  return PITCH.y + (PITCH.height - GOAL.mouth) / 2;
}

export function goalMouthBottom() {
  return PITCH.y + (PITCH.height + GOAL.mouth) / 2;
}

export function pitchCentreX() {
  return PITCH.x + PITCH.width / 2;
}

export function pitchCentreY() {
  return PITCH.y + PITCH.height / 2;
}

/** A fresh ball at the centre spot. */
export function createBall() {
  return {
    x: pitchCentreX(),
    y: pitchCentreY(),
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    // The player dribbling it, or null while it is free.
    owner: null,
    // Who touched it last (a player object), for possession stats.
    lastTouch: null,
    // Who it was passed to, or null; only that player may collect a fast pass.
    passTarget: null,
    // Seconds until anyone may pick it up again (after a kick or tackle).
    pickupDelay: 0,
    // True while it is a shot: defenders and the keeper may block it.
    isShot: false,
    // Fading trail points, newest first: {x, y, life}.
    trail: [],
  };
}

/** Where the ball will be `seconds` from now if it keeps rolling. */
export function predictBall(ball, seconds) {
  return {
    x: ball.x + ball.vx * seconds,
    y: ball.y + ball.vy * seconds,
  };
}

/**
 * Move a free ball one step. Returns 'goal-left', 'goal-right', 'post' or null.
 * A goal counts the moment the ball's centre crosses a goal line inside the
 * mouth; outside the mouth the end walls bounce it back. Which team a goal
 * belongs to depends on who attacks that end — the match decides that.
 */
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.isShot) ball.shotAge = (ball.shotAge || 0) + dt;
  const damp = Math.exp(-BALL.friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }
  const speed = len(ball.vx, ball.vy);
  if (speed < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }
  ball.trail.unshift({ x: ball.x, y: ball.y, life: 1 });
  if (ball.trail.length > 14) ball.trail.pop();
  for (const p of ball.trail) p.life -= dt * 2.2;

  const left = PITCH.x;
  const right = PITCH.x + PITCH.width;
  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.height;
  const inMouth = ball.y > goalMouthTop() && ball.y < goalMouthBottom();
  let event = null;
  if (ball.x < left) {
    if (inMouth) return 'goal-left';
    ball.x = left;
    ball.vx = Math.abs(ball.vx) * BALL.wallBounce;
    event = 'post';
  } else if (ball.x > right) {
    if (inMouth) return 'goal-right';
    ball.x = right;
    ball.vx = -Math.abs(ball.vx) * BALL.wallBounce;
    event = 'post';
  }
  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy) * BALL.wallBounce;
  } else if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy) * BALL.wallBounce;
  }
  return event;
}

/** Kick the ball free in a direction, with speed and a little lift. */
export function kickBall(ball, dirX, dirY, speed, lift = 0) {
  const d = len(dirX, dirY) || 1;
  ball.vx = (dirX / d) * speed;
  ball.vy = (dirY / d) * speed;
  ball.vz = lift;
  ball.owner = null;
  ball.pickupDelay = PLAYER.pickupDelay;
  // Age of the current shot, in seconds: a shot cannot be blocked in its
  // first instants, while it is still leaving the shooter's foot — a
  // defender draped on the shooter must not swallow every pressured shot.
  ball.shotAge = 0;
  // Every real shot counts as one (a pass is 540; a shot starts at 581), so
  // the keeper can dive at it and a defender can block it. Passes are kept
  // out of blocking separately, by their passTarget.
  ball.isShot = speed >= 500;
}

/** Glue the ball to its owner's feet, a step ahead of where they run. */
export function dribbleBall(ball, owner) {
  ball.x = owner.x + owner.faceX * 24;
  ball.y = owner.y + owner.faceY * 24;
  // The dribbled ball never leaves the pitch: a keeper fetching a ball on
  // their own line, facing their own goal, must not carry it over the line
  // and concede the moment they pass.
  ball.x = clamp(ball.x, PITCH.x, PITCH.x + PITCH.width);
  ball.y = clamp(ball.y, PITCH.y, PITCH.y + PITCH.height);
  ball.z = 0;
  ball.vx = owner.vx;
  ball.vy = owner.vy;
  ball.vz = 0;
}

/**
 * Accelerate a player toward a target velocity, then clamp them inside the
 * pitch. `sprint` only takes effect while the player still has stamina.
 */
export function stepPlayer(p, dt, moveX, moveY, sprint) {
  const tired = p.stamina < PLAYER.tiredBelow;
  let speed = PLAYER.walkSpeed * (tired ? PLAYER.tiredFactor : 1);
  let sprinting = false;
  if (sprint && p.stamina > PLAYER.sprintFloor && (moveX !== 0 || moveY !== 0)) {
    speed = PLAYER.sprintSpeed;
    sprinting = true;
    p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
  } else {
    p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
  }
  const m = len(moveX, moveY);
  const wantX = m > 0 ? (moveX / m) * speed : 0;
  const wantY = m > 0 ? (moveY / m) * speed : 0;
  p.vx += clamp(wantX - p.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
  p.vy += clamp(wantY - p.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  if (m > 0.05) {
    p.faceX = moveX / m;
    p.faceY = moveY / m;
  }
  const r = PLAYER.radius;
  p.x = clamp(p.x, PITCH.x + r, PITCH.x + PITCH.width - r);
  p.y = clamp(p.y, PITCH.y + r, PITCH.y + PITCH.height - r);
  p.sprinting = sprinting;
}

/** Push two overlapping players apart so they never stand inside each other. */
export function separatePlayers(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = len(dx, dy);
  const min = PLAYER.radius * 2 - 2;
  if (d === 0 || d >= min) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
}

/**
 * The nearest player to a point, optionally only from one team and only
 * outfielders. `exclude` skips one player (the ball carrier, say).
 */
export function nearestPlayer(players, x, y, team = -1, outfieldOnly = false, exclude = null) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p === exclude) continue;
    if (team !== -1 && p.team !== team) continue;
    if (outfieldOnly && p.role === 'GK') continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/**
 * Try to give a free ball to a player standing on it. A fast pass may only
 * be collected by its target (passes are never blocked); a shot may only be
 * collected by a player of the shooting team behind it. Returns the new
 * owner or null.
 */
export function tryPickup(ball, players) {
  if (ball.owner || ball.pickupDelay > 0) return null;
  const speed = len(ball.vx, ball.vy);
  for (const p of players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d > PLAYER.radius + BALL.radius + 6) continue;
    if (ball.passTarget && speed > 120 && p !== ball.passTarget) continue;
    ball.owner = p;
    ball.passTarget = null;
    ball.isShot = false;
    ball.lastTouch = p;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    return p;
  }
  return null;
}

/**
 * A hard shot flying past a defender or a diving keeper is deflected, not
 * scored: the ball bounces away at reduced speed. Returns true on a block.
 */
export function tryBlockShot(ball, players, shooterTeam) {
  if (!ball.isShot) return false;
  // A pass is never blocked, however hard it is hit: only shots are.
  if (ball.passTarget) return false;
  // Not in the first instants after the kick, while the ball is still
  // leaving the shooter's foot.
  if ((ball.shotAge || 0) < 0.12) return false;
  for (const p of players) {
    if (p.team === shooterTeam) continue;
    // A diving keeper reaches further than a standing player.
    const reach = PLAYER.radius + BALL.radius + 12 + (p.diving ? 16 : 0);
    if (dist(p.x, p.y, ball.x, ball.y) > reach) continue;
    const away = Math.atan2(ball.y - p.y, ball.x - p.x);
    const speed = len(ball.vx, ball.vy) * 0.45;
    ball.vx = Math.cos(away) * speed;
    ball.vy = Math.sin(away) * speed;
    ball.vz = 160;
    ball.isShot = false;
    ball.pickupDelay = PLAYER.pickupDelay;
    return true;
  }
  return false;
}
