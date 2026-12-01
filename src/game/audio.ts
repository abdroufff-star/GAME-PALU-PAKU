import type { SoundEvent } from './types';

class WorkshopAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private pitchJitter(base: number, range = 0.08): number {
    return base * (1 + (Math.random() * 2 - 1) * range);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(duration: number, filterFreq: number, volume: number, delay = 0): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const sampleRate = this.ctx.sampleRate;
    const frameCount = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, frameCount, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / frameCount);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.2;

    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime + delay;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  public play(event: SoundEvent): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;

    switch (event) {
      case 'jump':
        this.playTone(this.pitchJitter(240), this.pitchJitter(490), 0.12, 'triangle', 0.11);
        break;
      case 'land':
        this.playTone(this.pitchJitter(120), 58, 0.07, 'sine', 0.09);
        break;
      case 'nail_shoot':
        this.playNoise(0.06, 1900, 0.12);
        this.playTone(this.pitchJitter(680), this.pitchJitter(280), 0.09, 'sawtooth', 0.08);
        break;
      case 'nail_stick':
        // Wood thunk + metallic ring
        this.playTone(this.pitchJitter(190), 85, 0.09, 'triangle', 0.16);
        this.playTone(this.pitchJitter(1180), this.pitchJitter(920), 0.14, 'sine', 0.09, 0.015);
        break;
      case 'nail_bounce':
        this.playTone(this.pitchJitter(1500), this.pitchJitter(1100), 0.12, 'square', 0.07);
        break;
      case 'hammer_swing':
        this.playNoise(0.11, 520, 0.13);
        this.playTone(this.pitchJitter(210), 110, 0.11, 'sine', 0.09);
        break;
      case 'crate_smash':
        this.playNoise(0.24, 650, 0.24);
        this.playTone(150, 48, 0.18, 'sawtooth', 0.16);
        this.playTone(320, 120, 0.14, 'square', 0.09, 0.02);
        break;
      case 'grapple_latch':
        this.playTone(this.pitchJitter(760), this.pitchJitter(1140), 0.09, 'triangle', 0.12);
        break;
      case 'grapple_release':
        this.playTone(this.pitchJitter(360), this.pitchJitter(620), 0.12, 'sine', 0.1);
        break;
      case 'button_press':
        this.playTone(520, 780, 0.09, 'square', 0.09);
        this.playTone(780, 1040, 0.11, 'triangle', 0.1, 0.06);
        break;
      case 'bridge_open':
        this.playTone(140, 220, 0.26, 'sawtooth', 0.07);
        break;
      case 'checkpoint':
        this.playTone(523.25, 523.25, 0.14, 'triangle', 0.11, 0);
        this.playTone(659.25, 659.25, 0.16, 'triangle', 0.11, 0.09);
        this.playTone(783.99, 783.99, 0.24, 'triangle', 0.12, 0.18);
        break;
      case 'respawn':
        this.playTone(380, 130, 0.22, 'sawtooth', 0.11);
        this.playNoise(0.18, 800, 0.12);
        break;
      case 'level_clear':
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          this.playTone(freq, freq, 0.22, 'triangle', 0.12, idx * 0.09);
        });
        break;
      case 'victory':
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, idx) => {
          this.playTone(freq, freq, 0.34, 'triangle', 0.13, idx * 0.1);
        });
        break;
    }
  }
}

export const audio = new WorkshopAudio();
