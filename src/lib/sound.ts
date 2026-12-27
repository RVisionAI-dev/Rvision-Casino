/**
 * Casino audio engine — Web Audio SFX + generated background music loops.
 *
 * Music: four generated instrumental loops in /audio (slots, tables, arcade,
 * fishing), crossfaded per game category and ducked under big-win stingers.
 * SFX: synthesized with Web Audio (chips, cards, reels, coins, combos,
 * scatters, free spins, big/mega wins) so there are no extra downloads.
 * Everything respects the mute toggle and browser autoplay rules: audio
 * only starts after the first user interaction.
 */

export type AmbienceMode = 'slots' | 'tables' | 'fishing' | 'arcade' | 'off';

const MUSIC_SRC: Record<Exclude<AmbienceMode, 'off'>, string> = {
  slots: `${import.meta.env.BASE_URL}audio/slots-loop.mp3`,
  tables: `${import.meta.env.BASE_URL}audio/tables-loop.mp3`,
  fishing: `${import.meta.env.BASE_URL}audio/fishing-loop.mp3`,
  arcade: `${import.meta.env.BASE_URL}audio/arcade-loop.mp3`,
};

const MUSIC_VOLUME = 0.32;

class CasinoAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicEl: HTMLAudioElement | null = null;
  private currentMode: AmbienceMode = 'off';
  private duckUntil = 0;
  private lastPlayAt = new Map<string, number>();
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.setValueAtTime(this.muted ? 0 : 1, this.ctx.currentTime);
      this.master.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(1, this.ctx.currentTime);
      this.sfxGain.connect(this.master);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.setValueAtTime(MUSIC_VOLUME, this.ctx.currentTime);
      this.musicGain.connect(this.master);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  /** Rate-limit identical rapid sounds (e.g. chip clicks) to avoid harsh stacking. */
  private throttle(key: string, ms: number): boolean {
    const now = Date.now();
    const last = this.lastPlayAt.get(key) ?? 0;
    if (now - last < ms) return true;
    this.lastPlayAt.set(key, now);
    return false;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.06,
    delay = 0,
    dest?: AudioNode
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(volume, 0.0002), now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(dest ?? this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** Short filtered noise burst — clicks, coin clinks, reel thunks, splashes. */
  private noise(duration: number, volume: number, delay = 0, freq = 3200, type: BiquadFilterType = 'bandpass') {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(1.1, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
  }

  /** Briefly lower the music bed under a big stinger, then restore. */
  private duckMusic(ms: number) {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;
    const now = ctx.currentTime;
    this.duckUntil = performance.now() + ms;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setValueAtTime(MUSIC_VOLUME, now);
    this.musicGain.gain.linearRampToValueAtTime(MUSIC_VOLUME * 0.35, now + 0.08);
    this.musicGain.gain.linearRampToValueAtTime(MUSIC_VOLUME, now + ms / 1000);
  }

  // ---------------------------------------------------------------- SFX --

  chip() {
    if (this.throttle('chip', 55)) return;
    this.noise(0.045, 0.16, 0, 5200, 'highpass');
    this.tone(920, 0.055, 'triangle', 0.045, 0);
    this.tone(1260, 0.04, 'sine', 0.028, 0.022);
  }

  coins() {
    if (this.throttle('coins', 90)) return;
    for (let i = 0; i < 5; i++) {
      this.noise(0.05, 0.1, i * 0.055, 4200 + Math.random() * 1800, 'highpass');
      this.tone(1800 + Math.random() * 900, 0.07, 'sine', 0.028, i * 0.055);
    }
  }

  card() {
    if (this.throttle('card', 60)) return;
    this.noise(0.07, 0.11, 0, 2400, 'bandpass');
    this.tone(360, 0.05, 'triangle', 0.032, 0);
  }

  button() {
    this.tone(660, 0.06, 'triangle', 0.04, 0);
    this.tone(990, 0.08, 'sine', 0.03, 0.045);
  }

  spinTick() {
    if (this.throttle('tick', 70)) return;
    this.tone(640, 0.035, 'square', 0.018, 0);
  }

  reelStop(index = 0) {
    this.noise(0.06, 0.12, 0, 900, 'lowpass');
    this.tone(190 + index * 24, 0.09, 'triangle', 0.06, 0);
    this.tone(420 + index * 32, 0.045, 'sine', 0.022, 0.01);
  }

  win() {
    [523.25, 659.25, 783.99].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.058, i * 0.085));
    this.coins();
  }

  bigWin() {
    this.duckMusic(2200);
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
      this.tone(f, 0.3, 'triangle', 0.07, i * 0.09)
    );
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      this.tone(f * 2, 0.18, 'sine', 0.028, i * 0.09)
    );
    this.coins();
    window.setTimeout(() => this.coins(), 260);
  }

  megaWin() {
    this.duckMusic(3400);
    const seq = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5, 1567.98];
    seq.forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.072, i * 0.11));
    seq.forEach((f, i) => this.tone(f / 2, 0.4, 'sine', 0.045, i * 0.11));
    this.coins();
    window.setTimeout(() => this.coins(), 350);
    window.setTimeout(() => this.coins(), 750);
  }

  jackpot() {
    this.megaWin();
  }

  loss() {
    this.tone(280, 0.14, 'sine', 0.045, 0);
    this.tone(210, 0.22, 'sine', 0.04, 0.1);
  }

  push() {
    this.tone(440, 0.1, 'triangle', 0.04, 0);
    this.tone(440, 0.14, 'triangle', 0.04, 0.12);
  }

  notification() {
    this.tone(784, 0.12, 'sine', 0.05, 0);
    this.tone(1046.5, 0.18, 'sine', 0.05, 0.1);
  }

  /** Rising pitch per cascade/combo step — the higher the combo, the higher it sings. */
  cascade(comboStep = 0) {
    if (this.throttle('cascade', 120)) return;
    const step = Math.min(Math.max(comboStep, 0), 10);
    const base = 440 * Math.pow(1.12246, step);
    this.tone(base, 0.12, 'triangle', 0.055, 0);
    this.tone(base * 1.25, 0.16, 'sine', 0.05, 0.07);
    this.tone(base * 1.5, 0.18, 'sine', 0.035, 0.14);
    if (step >= 3) this.noise(0.08, 0.05, 0.05, 5200, 'highpass');
  }

  /** Combo milestone sting (3+ cascades / streaks). */
  combo(level = 3) {
    this.duckMusic(1400);
    const base = 587.33;
    [1, 1.26, 1.5, 2].forEach((m, i) => this.tone(base * m, 0.22, 'triangle', 0.06, i * 0.07));
    this.coins();
  }

  /** Scatter anticipation — rising tension as scatters land (count = scatters so far). */
  scatter(count = 1) {
    const n = Math.min(Math.max(count, 1), 5);
    this.duckMusic(1200);
    const base = 392 * Math.pow(1.26, n - 1);
    this.tone(base, 0.16, 'triangle', 0.06, 0);
    this.tone(base * 1.5, 0.2, 'sine', 0.05, 0.09);
    this.tone(base * 2, 0.26, 'sine', 0.045, 0.18);
    this.noise(0.12, 0.05, 0.02, 3600, 'bandpass');
  }

  /** Scatter trigger — free spins awarded. */
  freeSpins() {
    this.duckMusic(2600);
    [659.25, 783.99, 987.77, 1318.5].forEach((f, i) =>
      this.tone(f, 0.3, 'triangle', 0.065, i * 0.1)
    );
    [1318.5, 1567.98, 1975.53].forEach((f, i) => this.tone(f, 0.34, 'sine', 0.04, 0.42 + i * 0.11));
    this.coins();
    window.setTimeout(() => this.coins(), 500);
  }

  /** Free-spin round start flourish. */
  bonusStart() {
    this.freeSpins();
  }

  goldenTransform() {
    this.tone(587.33, 0.14, 'sine', 0.055, 0);
    this.tone(880, 0.18, 'triangle', 0.05, 0.06);
    this.tone(1174.66, 0.22, 'sine', 0.045, 0.12);
    this.noise(0.14, 0.04, 0.04, 4800, 'highpass');
  }

  splash() {
    this.noise(0.22, 0.09, 0, 1100, 'lowpass');
    this.tone(520, 0.16, 'sine', 0.035, 0.03);
    this.tone(780, 0.2, 'sine', 0.03, 0.1);
  }

  explosion() {
    this.noise(0.35, 0.16, 0, 420, 'lowpass');
    this.tone(120, 0.3, 'sine', 0.1, 0);
    this.tone(64, 0.38, 'triangle', 0.09, 0.02);
  }

  cashout() {
    this.coins();
    [783.99, 987.77, 1174.66].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.055, i * 0.08));
  }

  // -------------------------------------------------------------- Music --

  private ensureMusicEl(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.musicEl) {
      const el = new Audio();
      el.loop = true;
      el.preload = 'auto';
      el.volume = MUSIC_VOLUME;
      this.musicEl = el;
    }
    return this.musicEl;
  }

  private fadeMusicTo(target: number, seconds = 0.6) {
    const el = this.musicEl;
    if (!el) return;
    const start = el.volume;
    const t0 = performance.now();
    const tick = () => {
      if (this.musicEl !== el) return;
      const p = Math.min(1, (performance.now() - t0) / (seconds * 1000));
      el.volume = Math.max(0, Math.min(1, start + (target - start) * p));
      if (p < 1) window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
  }

  startAmbience(mode: AmbienceMode) {
    if (mode === 'off') {
      this.stopAmbience();
      return;
    }
    const sameTrack = this.currentMode === mode && this.musicEl && !this.musicEl.paused;
    this.currentMode = mode;
    if (this.muted) return;
    this.ensureContext();
    const el = this.ensureMusicEl();
    if (!el) return;
    const src = MUSIC_SRC[mode];
    if (el.dataset.mode !== mode) {
      el.dataset.mode = mode;
      el.src = src;
      el.volume = 0;
      el.play().then(() => this.fadeMusicTo(MUSIC_VOLUME, 0.9)).catch(() => {
        // Autoplay blocked until first interaction — retried on next start.
      });
    } else if (el.paused) {
      el.play().then(() => this.fadeMusicTo(MUSIC_VOLUME, 0.7)).catch(() => undefined);
    } else if (!sameTrack) {
      this.fadeMusicTo(MUSIC_VOLUME, 0.5);
    }
  }

  stopAmbience() {
    this.currentMode = 'off';
    const el = this.musicEl;
    if (!el) return;
    this.fadeMusicTo(0, 0.35);
    const snapshot = el;
    window.setTimeout(() => {
      if (this.musicEl === snapshot && this.currentMode === 'off') snapshot.pause();
    }, 380);
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    const ctx = this.ensureContext();
    if (ctx && this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.03);
    }
    if (muted) {
      this.musicEl?.pause();
    } else if (this.currentMode !== 'off') {
      const m = this.currentMode;
      this.startAmbience(m);
    }
  }

  /** Call on first user gesture so browser autoplay policies allow music. */
  unlock() {
    this.ensureContext();
    if (!this.muted && this.currentMode !== 'off') {
      this.startAmbience(this.currentMode);
    }
  }
}

export const casinoAudio = new CasinoAudio();
