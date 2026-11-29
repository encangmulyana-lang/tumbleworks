// audio.js — every sound in Tumbleworks is synthesized with WebAudio.
// No audio files are shipped; the context is created on the first user gesture.
export class SoundBank {
  constructor() {
    this.context = null;
    this.master = null;
    this.muted = false;
  }

  /** Call from a user gesture so the browser allows audio. */
  unlock() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.context = new Ctx();
      this.master = this.context.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.context.destination);
    } catch (err) {
      this.context = null;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  _noiseBuffer(seconds) {
    const ctx = this.context;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  _tone({ type = 'sine', from = 440, to = 440, duration = 0.15, gain = 0.4, delay = 0 }) {
    if (!this.context || this.muted) return;
    const ctx = this.context;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + duration);
    amp.gain.setValueAtTime(0, t0);
    amp.gain.linearRampToValueAtTime(gain, t0 + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(amp);
    amp.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  _noise({ duration = 0.2, gain = 0.4, filterFreq = 800, delay = 0 }) {
    if (!this.context || this.muted) return;
    const ctx = this.context;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer(duration + 0.05);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(this.master);
    src.start(t0);
    src.stop(t0 + duration + 0.05);
  }

  /** Wood-on-wood knock; strength 0..1 scales the volume and pitch drop. */
  thud(strength) {
    const s = Math.min(1, Math.max(0.08, strength));
    this._tone({ type: 'sine', from: 150 + 60 * (1 - s), to: 55, duration: 0.14, gain: 0.35 * s + 0.08 });
    this._noise({ duration: 0.07, gain: 0.2 * s, filterFreq: 500 });
  }

  /** Metal clang for bars and crates. */
  clang(strength) {
    const s = Math.min(1, Math.max(0.08, strength));
    this._tone({ type: 'triangle', from: 620, to: 380, duration: 0.22, gain: 0.16 * s });
    this._tone({ type: 'square', from: 1240, to: 900, duration: 0.08, gain: 0.05 * s });
  }

  /** Soft rubber bounce. */
  boing(strength) {
    const s = Math.min(1, Math.max(0.08, strength));
    this._tone({ type: 'sine', from: 180, to: 420, duration: 0.16, gain: 0.3 * s });
  }

  /** Balloon pop. */
  pop() {
    this._noise({ duration: 0.09, gain: 0.5, filterFreq: 2400 });
    this._tone({ type: 'sine', from: 900, to: 120, duration: 0.1, gain: 0.3 });
  }

  /** Bomb detonation: deep boom plus a crack. */
  boom() {
    this._noise({ duration: 0.55, gain: 0.7, filterFreq: 320 });
    this._tone({ type: 'sine', from: 110, to: 32, duration: 0.5, gain: 0.6 });
    this._noise({ duration: 0.12, gain: 0.35, filterFreq: 3000 });
  }

  /** Placing a part: a short wooden click. */
  place() {
    this._tone({ type: 'triangle', from: 520, to: 340, duration: 0.06, gain: 0.22 });
  }

  /** UI click. */
  click() {
    this._tone({ type: 'triangle', from: 700, to: 500, duration: 0.05, gain: 0.14 });
  }

  /** Gravity flip whoosh. */
  flip() {
    this._noise({ duration: 0.3, gain: 0.25, filterFreq: 1400 });
    this._tone({ type: 'sine', from: 220, to: 660, duration: 0.28, gain: 0.12 });
  }

  /** Win fanfare: a little rising arpeggio. */
  chime() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this._tone({ type: 'triangle', from: freq, to: freq, duration: 0.35, gain: 0.22, delay: i * 0.11 });
    });
  }

  /** Lose cue: two falling notes. */
  sad() {
    this._tone({ type: 'triangle', from: 392, to: 392, duration: 0.25, gain: 0.2 });
    this._tone({ type: 'triangle', from: 311, to: 294, duration: 0.4, gain: 0.2, delay: 0.22 });
  }
}
