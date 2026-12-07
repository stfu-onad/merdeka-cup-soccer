// Merdeka Cup — every tuning number and colour in one place.
// The pitch is a fixed 1280x800 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const VIEW = { width: 1280, height: 800 };

// The pitch rectangle, in logical pixels. Goals sit on its left and right ends.
export const PITCH = { x: 70, y: 96, width: 1140, height: 608 };

// Goal mouth: centred vertically on the pitch, with a shallow net behind it.
export const GOAL = { mouth: 176, depth: 36, post: 7 };

// The simulation's fixed step, in seconds: 60 updates a second whatever the
// display's rate.
export const STEP = 1 / 60;

// A full match: 3 minutes, split into two 90-second halves.
export const MATCH = {
  seconds: 180,
  halftimeAt: 90,
  countdown: 3,
  goalBanner: 2.8,
  halftimeBanner: 3.2,
};

export const BALL = {
  radius: 11,
  // Exponential damping per second while the ball rolls free.
  friction: 1.15,
  wallBounce: 0.55,
  gravity: 1500,
  maxSpeed: 1000,
};

export const PLAYER = {
  radius: 15,
  walkSpeed: 242,
  sprintSpeed: 338,
  accel: 2600,
  staminaMax: 100,
  sprintDrain: 24,
  staminaRegen: 14,
  // Below this stamina a player cannot sprint at all.
  sprintFloor: 10,
  // Below this stamina the walk speed is tired.
  tiredBelow: 25,
  tiredFactor: 0.88,
  tackleRange: 30,
  tackleCooldown: 1.1,
  // How long after a kick nobody may pick the ball up again.
  pickupDelay: 0.35,
};

export const SHOT = {
  chargeTime: 0.9,
  minSpeed: 320,
  maxSpeed: 900,
  // A shot faster than this can be blocked by a defender or the keeper.
  blockableAbove: 500,
};

export const PASS = { speed: 540, catchRadius: 30 };

// The two teams. Home attacks to the right in the first half.
export const TEAMS = [
  {
    name: 'Garuda Merah',
    short: 'GARUDA',
    shirt: '#e63946',
    shirtDark: '#a91f2b',
    shorts: '#ffffff',
    skin: '#f2c89b',
    keeperShirt: '#f2c94c',
  },
  {
    name: 'Biru Samudra',
    short: 'SAMUDRA',
    shirt: '#2a6fd6',
    shirtDark: '#1c4e9e',
    shorts: '#ffffff',
    skin: '#8a5a3b',
    keeperShirt: '#ff8c42',
  },
];

// Kickoff shape, as fractions of the pitch (x from the team's own goal, y
// from the top). Five a side: keeper, two defenders, one midfielder, one
// forward. The away team mirrors it.
export const FORMATION = [
  { role: 'GK', x: 0.05, y: 0.5, num: 1 },
  { role: 'DF', x: 0.26, y: 0.28, num: 2 },
  { role: 'DF', x: 0.26, y: 0.72, num: 3 },
  { role: 'MF', x: 0.5, y: 0.5, num: 8 },
  { role: 'FW', x: 0.72, y: 0.5, num: 9 },
];

export const PALETTE = {
  backdrop: '#0d1b2e',
  stand: '#16283f',
  standRoof: '#0a1526',
  grassA: '#2f9e44',
  grassB: '#2a8f3d',
  line: 'rgba(255,255,255,0.92)',
  net: 'rgba(255,255,255,0.55)',
  post: '#f8f9fa',
  ball: '#ffffff',
  text: '#f8f9fa',
  muted: '#b8c4d4',
  panel: 'rgba(10,21,38,0.88)',
  accent: '#ffd43b',
  charge: '#ff922b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
