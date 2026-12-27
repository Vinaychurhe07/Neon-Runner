import type { DistrictId, GameSettings } from './types';

/**
 * Zero-asset Web Audio synthesizer.
 * Unlocks strictly after the first user interaction (browser autoplay policy).
 * Provides separate SFX and Music gain buses with clean mute control.
 */
export class SynthAudio {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private stepIdx = 0;
  private playingMusic = false;
  private district: DistrictId = 'rooftop';
  private sfxVolume = 0.72;
  private musicVolume = 0.34;
  private muted = false;
  private adSuspended = false;

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.connect(this.ctx.destination);
      this.musicGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (!this.adSuspended && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  configure(settings: Pick<GameSettings, 'sfxVolume' | 'musicVolume' | 'muted'>): void {
    this.sfxVolume = settings.sfxVolume;
    this.musicVolume = settings.musicVolume;
    this.muted = settings.muted;
    this.applyVolumes();
  }

  suspendForAd(): void {
    this.adSuspended = true;
    this.applyVolumes();
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  resumeFromAd(): void {
    this.adSuspended = false;
    this.applyVolumes();
    if (this.ctx && !this.muted && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setDistrict(district: DistrictId): void {
    this.district = district;
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const silent = this.muted || this.adSuspended;
    this.sfxGain.gain.setTargetAtTime(silent ? 0 : this.sfxVolume * 0.5, now, 0.02);
    this.musicGain.gain.setTargetAtTime(silent ? 0 : this.musicVolume * 0.32, now, 0.04);
  }

  startMusic(): void {
    if (this.playingMusic) return;
    this.playingMusic = true;
    this.scheduleLoop();
  }

  stopMusic(): void {
    this.playingMusic = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduleLoop(): void {
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    // Subtle 118 BPM 8th-note synth pulse
    this.musicTimer = window.setInterval(() => {
      if (!this.playingMusic || !this.ctx || !this.musicGain || this.muted || this.adSuspended) return;
      if (this.ctx.state !== 'running') return;

      const t = this.ctx.currentTime;
      const bassNotes =
        this.district === 'rooftop'
          ? [110, 110, 130.81, 110, 98, 98, 123.47, 130.81]
          : this.district === 'industrial'
          ? [92.5, 92.5, 110, 92.5, 82.41, 82.41, 103.83, 110]
          : [130.81, 130.81, 164.81, 146.83, 123.47, 123.47, 146.83, 196];

      const freq = bassNotes[this.stepIdx % bassNotes.length];
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = this.district === 'industrial' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(this.district === 'skyway' ? 920 : 580, t);
      filter.frequency.exponentialRampToValueAtTime(180, t + 0.19);

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.28, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.23);

      // Gentle off-beat chime shimmer on skyway / rooftop
      if (this.stepIdx % 2 === 1) {
        const arp = this.ctx.createOscillator();
        const ag = this.ctx.createGain();
        arp.type = 'sine';
        const mult = this.stepIdx % 4 === 1 ? 4 : 3;
        arp.frequency.setValueAtTime(freq * mult, t);
        ag.gain.setValueAtTime(0.001, t);
        ag.gain.linearRampToValueAtTime(0.055, t + 0.01);
        ag.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        arp.connect(ag);
        ag.connect(this.musicGain);
        arp.start(t);
        arp.stop(t + 0.15);
      }

      this.stepIdx += 1;
    }, 250);
  }

  private tone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    gainPeak: number,
    jitter = 0.06
  ): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.adSuspended || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const mult = 1 + (Math.random() * 2 - 1) * jitter;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq * mult, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq * mult), now + duration);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noiseBurst(duration: number, freq: number, gainPeak: number): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.adSuspended || this.ctx.state !== 'running') return;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gainPeak;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start();
  }

  playJump(double = false): void {
    if (double) {
      this.tone('triangle', 340, 720, 0.14, 0.24, 0.05);
      this.tone('sine', 520, 980, 0.11, 0.12, 0.05);
    } else {
      this.tone('triangle', 220, 520, 0.13, 0.24, 0.06);
    }
  }

  playLand(): void {
    this.noiseBurst(0.06, 260, 0.16);
    this.tone('sine', 120, 62, 0.07, 0.14, 0.05);
  }

  playSlide(): void {
    this.noiseBurst(0.18, 950, 0.14);
    this.tone('sawtooth', 190, 95, 0.14, 0.07, 0.04);
  }

  playDash(): void {
    this.noiseBurst(0.16, 1800, 0.2);
    this.tone('sawtooth', 260, 820, 0.16, 0.16, 0.04);
  }

  playShieldOn(): void {
    this.tone('sine', 330, 660, 0.18, 0.2, 0.02);
    this.tone('triangle', 495, 990, 0.22, 0.12, 0.02);
  }

  playShieldBreak(): void {
    this.noiseBurst(0.22, 2100, 0.28);
    this.tone('sawtooth', 620, 120, 0.26, 0.24, 0.04);
  }

  playCoin(combo = 1): void {
    const pitchBoost = Math.min(1.65, 1 + (combo - 1) * 0.055);
    this.tone('sine', 660 * pitchBoost, 990 * pitchBoost, 0.11, 0.16, 0.02);
    this.tone('triangle', 990 * pitchBoost, 1320 * pitchBoost, 0.09, 0.09, 0.02);
  }

  playNearMiss(): void {
    this.tone('triangle', 440, 660, 0.1, 0.11, 0.04);
  }

  playDroneWarn(): void {
    this.tone('square', 520, 480, 0.09, 0.04, 0.02);
  }

  playDistrictChange(): void {
    this.tone('triangle', 392, 523.25, 0.22, 0.14, 0);
    window.setTimeout(() => this.tone('triangle', 523.25, 783.99, 0.28, 0.14, 0), 110);
  }

  playCrash(): void {
    this.noiseBurst(0.32, 420, 0.34);
    this.tone('sawtooth', 180, 42, 0.36, 0.3, 0.02);
  }
}
