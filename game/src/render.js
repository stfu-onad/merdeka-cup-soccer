// Everything the player sees, drawn on one 2D canvas: stands and crowd,
// the striped pitch with its lines, two goals with nets, numbered players,
// the ball with its shadow, lift and trail, and the scoreboard, clock and
// banners. Rendering never changes the match state.
import { GOAL, MATCH, PALETTE, PITCH, PLAYER, TEAMS, VIEW } from './config.js';
import { clamp, createRandom } from './random.js';
import { goalMouthBottom, goalMouthTop } from './physics.js';

/** The crowd: fixed dots in the stands, seeded once so every frame matches. */
const CROWD = (() => {
  const rng = createRandom(20261207);
  const dots = [];
  const colours = ['#e63946', '#f2c94c', '#2a6fd6', '#f8f9fa', '#ff8c42', '#95d5b2'];
  for (let i = 0; i < 900; i += 1) {
    const top = rng() < 0.5;
    dots.push({
      x: 30 + rng() * (VIEW.width - 60),
      y: top ? 8 + rng() * 62 : VIEW.height - 66 + rng() * 58,
      r: 2.5 + rng() * 3.5,
      c: colours[Math.floor(rng() * colours.length)],
      bob: rng() * Math.PI * 2,
    });
  }
  return dots;
})();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStands(ctx, time) {
  ctx.fillStyle = PALETTE.backdrop;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = PALETTE.standRoof;
  ctx.fillRect(0, 0, VIEW.width, 78);
  ctx.fillRect(0, VIEW.height - 78, VIEW.width, 78);
  ctx.fillStyle = PALETTE.stand;
  ctx.fillRect(0, 8, VIEW.width, 66);
  ctx.fillRect(0, VIEW.height - 74, VIEW.width, 66);
  for (const d of CROWD) {
    const lift = Math.sin(time * 2 + d.bob) * 1.5;
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.x, d.y + lift, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Advertising boards between the stands and the pitch.
  ctx.fillStyle = '#f8f9fa';
  ctx.fillRect(0, 78, VIEW.width, 10);
  ctx.fillRect(0, VIEW.height - 88, VIEW.width, 10);
  ctx.fillStyle = '#0d1b2e';
  ctx.font = 'bold 8px ' + 'system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('MERDEKA CUP  •  GARUDA MERAH vs BIRU SAMUDRA  •  STADION UTAMA', 14, 83);
}

function drawPitch(ctx) {
  // Mown stripes.
  for (let i = 0; i < 12; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
    ctx.fillRect(PITCH.x + (i * PITCH.width) / 12, PITCH.y, PITCH.width / 12 + 1, PITCH.height);
  }
  ctx.strokeStyle = PALETTE.line;
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
  // Halfway line and centre circle.
  const cx = PITCH.x + PITCH.width / 2;
  const cy = PITCH.y + PITCH.height / 2;
  ctx.beginPath();
  ctx.moveTo(cx, PITCH.y);
  ctx.lineTo(cx, PITCH.y + PITCH.height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.line;
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes and corner arcs, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 150), cy - 190, 150, 380);
    ctx.strokeRect(Math.min(x0, x0 + dir * 62), cy - 110, 62, 220);
    ctx.beginPath();
    ctx.arc(x0 + dir * 108, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x0, PITCH.y, 16, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x0, PITCH.y + PITCH.height, 16, side === 0 ? -Math.PI / 2 : Math.PI, side === 0 ? 0 : Math.PI * 1.5);
    ctx.stroke();
  }
}

function drawGoal(ctx, side) {
  const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
  const dir = side === 0 ? -1 : 1;
  const top = goalMouthTop();
  const bottom = goalMouthBottom();
  // Net: a shallow box behind the line, drawn with a grid.
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(Math.min(x0, x0 + dir * GOAL.depth), top, GOAL.depth, GOAL.mouth);
  ctx.strokeStyle = PALETTE.net;
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= GOAL.depth; gx += 9) {
    ctx.beginPath();
    ctx.moveTo(x0 + dir * gx, top);
    ctx.lineTo(x0 + dir * gx, bottom);
    ctx.stroke();
  }
  for (let gy = top; gy <= bottom; gy += 12) {
    ctx.beginPath();
    ctx.moveTo(x0, gy);
    ctx.lineTo(x0 + dir * GOAL.depth, gy);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = PALETTE.post;
  ctx.lineWidth = GOAL.post;
  ctx.beginPath();
  ctx.moveTo(x0, top);
  ctx.lineTo(x0 + dir * GOAL.depth, top);
  ctx.lineTo(x0 + dir * GOAL.depth, bottom);
  ctx.lineTo(x0, bottom);
  ctx.stroke();
}

function drawPlayer(ctx, p, controlled, time) {
  const team = TEAMS[p.team];
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + PLAYER.radius * 0.85, PLAYER.radius, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: shirt circle with a darker ring, keeper in a bright shirt.
  const shirt = p.role === 'GK' ? team.keeperShirt : team.shirt;
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.shirtDark;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + p.faceX * (PLAYER.radius + 5), p.y + p.faceY * (PLAYER.radius + 5));
  ctx.stroke();
  // Number.
  ctx.fillStyle = p.role === 'GK' ? '#1a1a1a' : '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);
  // Controlled player: a gold ring, a marker, and a stamina bar.
  if (p === controlled) {
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2);
    ctx.stroke();
    const bounce = Math.sin(time * 5) * 3;
    ctx.fillStyle = PALETTE.accent;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER.radius - 14 + bounce);
    ctx.lineTo(p.x - 7, p.y - PLAYER.radius - 24 + bounce);
    ctx.lineTo(p.x + 7, p.y - PLAYER.radius - 24 + bounce);
    ctx.closePath();
    ctx.fill();
    const bw = 44;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(p.x - bw / 2, p.y + PLAYER.radius + 8, bw, 5);
    ctx.fillStyle = p.stamina < 25 ? '#ff6b6b' : '#69db7c';
    ctx.fillRect(p.x - bw / 2, p.y + PLAYER.radius + 8, bw * clamp(p.stamina / 100, 0, 1), 5);
  }
}

function drawBall(ctx, ball) {
  // Trail, newest brightest.
  for (const p of ball.trail) {
    if (p.life <= 0) continue;
    ctx.fillStyle = `rgba(255,255,255,${(p.life * 0.35).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 11 * p.life, 0, Math.PI * 2);
    ctx.fill();
  }
  // Shadow shrinks and fades as the ball lifts.
  const lift = ball.z;
  const shadowScale = clamp(1 - lift / 320, 0.45, 1);
  ctx.fillStyle = `rgba(0,0,0,${(0.32 * shadowScale).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 8, 12 * shadowScale, 4.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball itself, lifted off the ground by z.
  const by = ball.y - lift * 0.55;
  ctx.fillStyle = PALETTE.ball;
  ctx.beginPath();
  ctx.arc(ball.x, by, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath();
  ctx.arc(ball.x - 3, by - 2, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x + 4, by + 3, 2, 0, Math.PI * 2);
  ctx.fill();
}

function clockText(clock) {
  const total = Math.max(0, Math.ceil(clock));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function drawScoreboard(ctx, match) {
  const w = 560;
  const x = (VIEW.width - w) / 2;
  const y = 6;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, 52, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = TEAMS[0].shirt;
  ctx.fillText(TEAMS[0].short, x + 195, y + 19);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`${match.score[0]} - ${match.score[1]}`, x + w / 2, y + 19);
  ctx.textAlign = 'left';
  ctx.fillStyle = TEAMS[1].shirt;
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(TEAMS[1].short, x + w - 195, y + 19);
  // Clock and half sit on the panel's second line, centred.
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const half = match.halftimeDone ? 'BABAK 2' : 'BABAK 1';
  ctx.fillText(`${clockText(match.clock)}  •  ${half}`, x + w / 2, y + 41);
}

function banner(ctx, big, small, colour) {
  const cx = VIEW.width / 2;
  const cy = VIEW.height / 2 - 40;
  ctx.fillStyle = 'rgba(10,21,38,0.72)';
  ctx.fillRect(0, cy - 78, VIEW.width, 156);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour || PALETTE.accent;
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText(big, cx, cy - 12);
  if (small) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(small, cx, cy + 48);
  }
}

function drawTitle(ctx, match, time) {
  ctx.fillStyle = 'rgba(10,21,38,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 96px system-ui, sans-serif';
  ctx.fillText('MERDEKA CUP', VIEW.width / 2, 240);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('Garuda Merah  vs  Biru Samudra', VIEW.width / 2, 310);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '20px system-ui, sans-serif';
  const lines = [
    'WASD / Panah — bergerak      Shift — sprint      Spasi (tahan, lepas) — tembak',
    'X / klik — oper      Q / Tab — ganti pemain      P — jeda      R — ulang',
    'Satu pertandingan penuh: 3 menit, 2 babak. Cetak gol lebih banyak dari Biru Samudra!',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 400 + i * 32));
  const pulse = 0.65 + Math.sin(time * 4) * 0.35;
  ctx.fillStyle = `rgba(255,212,59,${pulse.toFixed(2)})`;
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText('Tekan ENTER atau klik untuk kick-off', VIEW.width / 2, 530);
}

function drawChargeBar(ctx, match) {
  if (!match.charging) return;
  const w = 260;
  const x = (VIEW.width - w) / 2;
  const y = VIEW.height - 120;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, x - 8, y - 8, w + 16, 30, 8);
  ctx.fill();
  ctx.fillStyle = '#333';
  ctx.fillRect(x, y, w, 14);
  ctx.fillStyle = match.charge > 0.85 ? '#ff6b6b' : PALETTE.charge;
  ctx.fillRect(x, y, w * match.charge, 14);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(match.charge >= 1 ? 'TEMBAKAN MAKSIMAL!' : 'Menahan tembakan… lepas Spasi!', x + w / 2, y + 7);
}

/** Draw one frame of the match. `time` is wall seconds, for crowd bobbing. */
export function render(ctx, match, time) {
  drawStands(ctx, time);
  drawPitch(ctx);
  drawGoal(ctx, 0);
  drawGoal(ctx, 1);
  for (const p of match.players) drawPlayer(ctx, p, match.controlled, time);
  drawBall(ctx, match.ball);
  drawScoreboard(ctx, match);
  drawChargeBar(ctx, match);

  switch (match.phase) {
    case 'title':
      drawTitle(ctx, match, time);
      break;
    case 'countdown': {
      const n = Math.ceil(MATCH.countdown - match.phaseT);
      banner(ctx, n > 0 ? String(n) : 'GO!', 'Siap-siap…', '#ffffff');
      break;
    }
    case 'goal': {
      const scorer = TEAMS[match.lastGoal?.team ?? 0];
      banner(ctx, 'GOOOL!', `${scorer.name} mencetak gol — ${match.score[0]} - ${match.score[1]}`);
      break;
    }
    case 'halftime':
      banner(ctx, 'PARUH WAKTU', `${match.score[0]} - ${match.score[1]}  •  babak kedua segera dimulai`, '#ffffff');
      break;
    case 'fulltime': {
      const winner = match.score[0] === match.score[1]
        ? 'SERI!'
        : `${TEAMS[match.score[0] > match.score[1] ? 0 : 1].name} MENANG!`;
      banner(ctx, 'FULL TIME', `${winner}  •  skor akhir ${match.score[0]} - ${match.score[1]}  •  tekan R untuk main lagi`);
      break;
    }
    case 'paused':
      banner(ctx, 'JEDA', 'Tekan P untuk lanjut', '#ffffff');
      break;
    default:
      break;
  }
}
