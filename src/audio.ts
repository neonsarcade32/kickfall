import type { GunMod } from './constants';

const COMBO_NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0];

export class ArcadeAudio {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;

  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.noiseBuf = this.makeNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private makeNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.25);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private tone(freq: number, endFreq: number, dur: number, type: OscillatorType, vol: number, delay = 0): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    }
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }

  private noise(dur: number, vol: number, filterFreq: number, delay = 0): void {
    if (this.muted || !this.ctx || !this.noiseBuf) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, t);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t);
    src.stop(t + dur + 0.01);
  }

  playJump(): void {
    this.tone(240, 520, 0.08, 'square', 0.08);
  }

  playShoot(mod: GunMod): void {
    if (mod === 'laser') {
      this.tone(920, 180, 0.14, 'sawtooth', 0.12);
      this.noise(0.06, 0.07, 1800);
    } else if (mod === 'shotgun') {
      this.tone(170, 48, 0.12, 'square', 0.14);
      this.noise(0.11, 0.15, 700);
    } else if (mod === 'triple') {
      this.tone(360, 120, 0.07, 'square', 0.1);
      this.noise(0.05, 0.08, 1200);
    } else {
      this.tone(310, 95, 0.055, 'square', 0.09);
      this.noise(0.04, 0.07, 1400);
    }
  }

  playStomp(combo: number): void {
    const idx = Math.min(COMBO_NOTES.length - 1, Math.max(0, combo - 1));
    const note = COMBO_NOTES[idx];
    this.tone(140, 65, 0.06, 'triangle', 0.14);
    this.tone(note, note * 1.12, 0.11, 'square', 0.1, 0.015);
  }

  playEnemyKill(combo: number): void {
    const idx = Math.min(COMBO_NOTES.length - 1, Math.max(0, combo - 1));
    const note = COMBO_NOTES[idx];
    this.noise(0.06, 0.09, 900);
    this.tone(note * 0.75, note, 0.09, 'square', 0.09);
  }

  playBlockBreak(): void {
    this.noise(0.055, 0.08, 600);
    this.tone(190, 75, 0.05, 'triangle', 0.08);
  }

  playGem(): void {
    this.tone(1180, 1560, 0.045, 'square', 0.05);
  }

  playReload(): void {
    this.tone(620, 880, 0.035, 'triangle', 0.045);
  }

  playComboReward(): void {
    this.tone(659.25, 659.25, 0.07, 'square', 0.09, 0);
    this.tone(880.0, 880.0, 0.07, 'square', 0.09, 0.065);
    this.tone(1318.51, 1318.51, 0.14, 'square', 0.11, 0.13);
  }

  playHurt(): void {
    this.tone(160, 42, 0.22, 'sawtooth', 0.16);
    this.noise(0.18, 0.14, 420);
  }

  playUpgrade(): void {
    this.tone(440, 440, 0.06, 'square', 0.09, 0);
    this.tone(554.37, 554.37, 0.06, 'square', 0.09, 0.06);
    this.tone(659.25, 659.25, 0.06, 'square', 0.09, 0.12);
    this.tone(880, 880, 0.16, 'square', 0.11, 0.18);
  }
}
