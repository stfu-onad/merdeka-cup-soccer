// Synthesised sound effects through WebAudio: whistle, kick, crowd cheer and
// UI clicks. No audio files, no network. Everything is a no-op when the
// browser has no AudioContext (or the page never had a user gesture), so the
// game never depends on sound working.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }

  /** Create the context lazily, on the first user gesture if needed. */
  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    try {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  resume() {
    this.ensure();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  /** A short tone: an oscillator swept from `from` Hz to `to` Hz. */
  tone(from, to, seconds, type, volume, when = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  /** Filtered noise, for kicks and crowd swells. */
  noise(seconds, volume, freq, when = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const size = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i += 1) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
    src.stop(t0 + seconds);
  }

  /** A referee whistle: two sharp blasts. */
  whistle(long = false) {
    this.tone(2350, 2250, 0.22, 'square', 0.12);
    this.tone(2350, 2250, long ? 0.7 : 0.22, 'square', 0.12, 0.28);
    if (long) this.tone(2350, 2250, 0.5, 'square', 0.12, 1.05);
  }

  /** A boot striking the ball; `power` is 0..1. */
  kick(power) {
    this.noise(0.09, 0.15 + 0.35 * power, 320 + 500 * power);
    this.tone(160 + 120 * power, 60, 0.1, 'sine', 0.25);
  }

  /** The crowd rising for a goal: a swell, then a long roar. */
  cheer() {
    this.noise(1.6, 0.5, 900);
    this.noise(1.2, 0.3, 1400, 0.15);
    this.tone(660, 880, 0.5, 'triangle', 0.06, 0.1);
  }

  /** A soft thud when the ball hits a post. */
  post() {
    this.tone(420, 180, 0.16, 'triangle', 0.3);
    this.noise(0.05, 0.2, 1800);
  }

  click() {
    this.tone(880, 660, 0.06, 'sine', 0.12);
  }
}
