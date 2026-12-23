/**
 * MUSKAN Audio Engine
 * Manages music playback (HTMLAudioElement), real-time synthesized ambient
 * Wind and Flowing River layers (Web Audio API), and 30-second sleep timer fade-out.
 * All audio remains entirely client-side.
 */
class MuskanAudioEngine {
  private audio: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private windGain: GainNode | null = null;
  private riverGain: GainNode | null = null;
  private ambientReady = false;
  private fadeMultiplier = 1.0;
  private userVolume = 0.7;
  private userMuted = false;
  private windTarget = 0;
  private riverTarget = 0;
  private loadedUrl = '';

  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.audio.volume = this.userVolume;
  }

  get element(): HTMLAudioElement {
    return this.audio;
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      this.ctx = new AudioCtx();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private initAmbientNodes() {
    if (this.ambientReady) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // 4-second seamless pink/brown noise buffer
    const sr = ctx.sampleRate;
    const len = sr * 4;
    const noiseBuf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const out = noiseBuf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
        b6 = white * 0.115926;
      }
      // Crossfade ends so looping is click-free
      const fade = Math.floor(sr * 0.25);
      for (let i = 0; i < fade; i++) {
        const a = i / fade;
        out[i] = out[i] * a + out[len - fade + i] * (1 - a);
      }
    }

    // --- Mountain Wind Layer (gentle bandpassed breeze with slow gust LFO) ---
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;

    const windLp = ctx.createBiquadFilter();
    windLp.type = 'lowpass';
    windLp.frequency.value = 380;
    windLp.Q.value = 1.6;

    const windHp = ctx.createBiquadFilter();
    windHp.type = 'highpass';
    windHp.frequency.value = 95;

    const gustLfo = ctx.createOscillator();
    gustLfo.type = 'sine';
    gustLfo.frequency.value = 0.085;
    const gustDepth = ctx.createGain();
    gustDepth.gain.value = 165;
    gustLfo.connect(gustDepth);
    gustDepth.connect(windLp.frequency);

    const windLfo2 = ctx.createOscillator();
    windLfo2.type = 'sine';
    windLfo2.frequency.value = 0.17;
    const windLfo2Gain = ctx.createGain();
    windLfo2Gain.gain.value = 0.22;

    const windModGain = ctx.createGain();
    windModGain.gain.value = 0.78;
    windLfo2.connect(windLfo2Gain);
    windLfo2Gain.connect(windModGain.gain);

    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;

    windSrc.connect(windHp);
    windHp.connect(windLp);
    windLp.connect(windModGain);
    windModGain.connect(this.windGain);
    this.windGain.connect(ctx.destination);

    windSrc.start();
    gustLfo.start();
    windLfo2.start();

    // --- Flowing River Layer (shimmering dual-band brook texture) ---
    const riverSrc = ctx.createBufferSource();
    riverSrc.buffer = noiseBuf;
    riverSrc.loop = true;
    riverSrc.playbackRate.value = 1.25;

    const rLow = ctx.createBiquadFilter();
    rLow.type = 'bandpass';
    rLow.frequency.value = 520;
    rLow.Q.value = 0.75;

    const rHigh = ctx.createBiquadFilter();
    rHigh.type = 'bandpass';
    rHigh.frequency.value = 1850;
    rHigh.Q.value = 0.9;

    const rHighMix = ctx.createGain();
    rHighMix.gain.value = 0.34;

    const rLfo = ctx.createOscillator();
    rLfo.type = 'sine';
    rLfo.frequency.value = 0.31;
    const rLfoDepth = ctx.createGain();
    rLfoDepth.gain.value = 180;
    rLfo.connect(rLfoDepth);
    rLfoDepth.connect(rHigh.frequency);

    this.riverGain = ctx.createGain();
    this.riverGain.gain.value = 0;

    riverSrc.connect(rLow);
    riverSrc.connect(rHigh);
    rLow.connect(this.riverGain);
    rHigh.connect(rHighMix);
    rHighMix.connect(this.riverGain);
    this.riverGain.connect(ctx.destination);

    riverSrc.start();
    rLfo.start();

    this.ambientReady = true;
  }

  private applyGains() {
    this.audio.volume = Math.max(0, Math.min(1, this.userVolume * this.fadeMultiplier));
    this.audio.muted = this.userMuted;

    if (this.ctx && this.ambientReady) {
      const now = this.ctx.currentTime;
      const muteMult = this.userMuted ? 0 : this.fadeMultiplier;
      if (this.windGain) {
        this.windGain.gain.setTargetAtTime(this.windTarget * 0.55 * muteMult, now, 0.08);
      }
      if (this.riverGain) {
        this.riverGain.gain.setTargetAtTime(this.riverTarget * 0.5 * muteMult, now, 0.08);
      }
    }
  }

  load(url: string, seekTo = 0) {
    if (!url) {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.loadedUrl = '';
      return;
    }
    if (this.loadedUrl !== url) {
      this.loadedUrl = url;
      this.audio.src = url;
      if (seekTo > 0) {
        const onReady = () => {
          if (Number.isFinite(this.audio.duration) && seekTo < this.audio.duration) {
            this.audio.currentTime = seekTo;
          }
          this.audio.removeEventListener('loadedmetadata', onReady);
        };
        this.audio.addEventListener('loadedmetadata', onReady);
      }
    } else if (seekTo >= 0 && Math.abs(this.audio.currentTime - seekTo) > 0.5) {
      if (Number.isFinite(this.audio.duration)) {
        this.audio.currentTime = Math.min(seekTo, this.audio.duration);
      }
    }
  }

  async play(): Promise<boolean> {
    if (!this.loadedUrl) return false;
    this.ensureContext();
    try {
      await this.audio.play();
      return true;
    } catch {
      return false;
    }
  }

  pause() {
    this.audio.pause();
  }

  seek(seconds: number) {
    if (!Number.isFinite(this.audio.duration) || this.audio.duration <= 0) return;
    this.audio.currentTime = Math.max(0, Math.min(this.audio.duration, seconds));
  }

  setVolume(v: number) {
    this.userVolume = Math.max(0, Math.min(1, v));
    this.applyGains();
  }

  setMuted(m: boolean) {
    this.userMuted = m;
    this.applyGains();
  }

  setWindVolume(v: number) {
    this.windTarget = Math.max(0, Math.min(1, v));
    if (this.windTarget > 0) {
      this.initAmbientNodes();
      this.ensureContext();
    }
    this.applyGains();
  }

  setRiverVolume(v: number) {
    this.riverTarget = Math.max(0, Math.min(1, v));
    if (this.riverTarget > 0) {
      this.initAmbientNodes();
      this.ensureContext();
    }
    this.applyGains();
  }

  setFadeMultiplier(mult: number) {
    this.fadeMultiplier = Math.max(0, Math.min(1, mult));
    this.applyGains();
  }
}

export const audioEngine = new MuskanAudioEngine();
