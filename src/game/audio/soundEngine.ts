class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientOsc: OscillatorNode | null = null;
  private ambientGain: GainNode | null = null;
  private muted = false;
  private lastFootstep = 0;
  private lastTtsAt = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.42;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stopAllSpeech();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public stopAllSpeech() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore TTS cancel errors in restricted browser frames
      }
    }
  }

  public speakDialogue(
    text: string,
    tone: 'PANIC' | 'DYING' | 'CREW' | 'POSSESSED' = 'CREW',
    priority = false
  ) {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (typeof SpeechSynthesisUtterance === 'undefined') return;

    const nowMs = performance.now();
    const minInterval = priority ? 1200 : 2800;
    if (!priority && (window.speechSynthesis.speaking || nowMs - this.lastTtsAt < minInterval)) {
      return;
    }

    try {
      if (priority && window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
      }
      this.lastTtsAt = nowMs;

      const utter = new SpeechSynthesisUtterance(text);
      utter.volume = 0.88;
      if (tone === 'PANIC') {
        utter.rate = 1.18;
        utter.pitch = 1.15 + Math.random() * 0.14;
      } else if (tone === 'DYING') {
        utter.rate = 1.02;
        utter.pitch = 0.84 + Math.random() * 0.12;
      } else if (tone === 'POSSESSED') {
        utter.rate = 0.78;
        utter.pitch = 0.56;
      } else {
        utter.rate = 1.08;
        utter.pitch = 1.0;
      }

      window.speechSynthesis.speak(utter);
    } catch {
      // Gracefully ignore if browser blocks TTS before gesture
    }
  }

  public startAmbient() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.ambientOsc) return;

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.value = 46;
    osc2.type = 'triangle';
    osc2.frequency.value = 69.2;

    filter.type = 'lowpass';
    filter.frequency.value = 140;

    gain.gain.value = 0.08;

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start();
    osc2.start();
    this.ambientOsc = osc;
    this.ambientGain = gain;
  }

  public playTeleport() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(1120, now + 1.4);
    osc.frequency.exponentialRampToValueAtTime(220, now + 2.1);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(210, now);
    osc2.frequency.exponentialRampToValueAtTime(1680, now + 1.4);

    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.35, now + 0.5);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.2);

    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 2.25);
    osc2.stop(now + 2.25);
  }

  public playWarpTransit() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(55, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 2.5);
    osc.frequency.exponentialRampToValueAtTime(48, now + 4.8);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(900, now + 2.5);
    filter.frequency.exponentialRampToValueAtTime(160, now + 4.8);

    gain.gain.setValueAtTime(0.02, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 1.5);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 4.9);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 5.0);
  }

  public playCameraReveal() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Eerie metallic chord + CRT power-on chirp
    [320, 478, 642].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.85, now + 1.6);

      gain.gain.setValueAtTime(0.001, now + i * 0.08);
      gain.gain.linearRampToValueAtTime(0.14, now + i * 0.08 + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + i * 0.08);
      osc.stop(now + 1.85);
    });
  }

  public playNaBranyoChant() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 5-syllable eerie alien formant cadence for "Na bran-yo 2-7-8"
    const syllables = [
      { t: 0.0, f1: 210, f2: 720, dur: 0.22 },
      { t: 0.24, f1: 185, f2: 540, dur: 0.25 },
      { t: 0.52, f1: 240, f2: 960, dur: 0.2 },
      { t: 0.78, f1: 165, f2: 490, dur: 0.22 },
      { t: 1.04, f1: 150, f2: 680, dur: 0.36 },
    ];

    syllables.forEach((s) => {
      const osc = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(s.f1, now + s.t);
      osc.frequency.linearRampToValueAtTime(s.f1 * 0.88, now + s.t + s.dur);

      mod.type = 'sine';
      mod.frequency.value = 28;
      modGain.gain.value = 18;
      mod.connect(modGain);
      modGain.connect(osc.frequency);

      filter.type = 'bandpass';
      filter.Q.value = 5.5;
      filter.frequency.setValueAtTime(s.f2, now + s.t);

      gain.gain.setValueAtTime(0.001, now + s.t);
      gain.gain.linearRampToValueAtTime(0.28, now + s.t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + s.t + s.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);

      osc.start(now + s.t);
      mod.start(now + s.t);
      osc.stop(now + s.t + s.dur + 0.02);
      mod.stop(now + s.t + s.dur + 0.02);
    });
  }

  public playTerminalComplete() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);

      gain.gain.setValueAtTime(0.001, now + idx * 0.09);
      gain.gain.linearRampToValueAtTime(0.22, now + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.28);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.3);
    });
  }

  public playSonicPulse() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.45);

    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  public playCountdownBeep(urgent: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = urgent ? 'square' : 'sine';
    osc.frequency.setValueAtTime(urgent ? 940 : 620, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(urgent ? 0.14 : 0.09, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playGrabAlert() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    [190, 277, 415].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.35, now + 0.25);

      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 0.48);
    });
  }

  public playKeyStab() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Metallic blade swipe + deep body impact
    const blade = ctx.createOscillator();
    const bladeGain = ctx.createGain();
    blade.type = 'sawtooth';
    blade.frequency.setValueAtTime(1450, now);
    blade.frequency.exponentialRampToValueAtTime(160, now + 0.22);
    bladeGain.gain.setValueAtTime(0.32, now);
    bladeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    blade.connect(bladeGain);
    bladeGain.connect(this.masterGain);
    blade.start(now);
    blade.stop(now + 0.28);

    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(125, now + 0.04);
    thud.frequency.exponentialRampToValueAtTime(28, now + 0.45);
    thudGain.gain.setValueAtTime(0.45, now + 0.04);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now + 0.04);
    thud.stop(now + 0.5);
  }

  public playEscapeBreakFree() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    [330, 520, 740].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.04);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.25, now + i * 0.04 + 0.18);

      gain.gain.setValueAtTime(0.24, now + i * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.22);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + i * 0.04);
      osc.stop(now + i * 0.04 + 0.24);
    });
  }

  public playGrabDeath() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    [110, 146, 233, 622].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + 0.85);

      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 0.92);
    });
  }

  public playLaunchVictory() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(65, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 1.8);

    gain.gain.setValueAtTime(0.05, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.6);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.2);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 2.25);
  }

  public playFootstep(sprinting: boolean) {
    const nowMs = performance.now();
    const interval = sprinting ? 290 : 450;
    if (nowMs - this.lastFootstep < interval) return;
    this.lastFootstep = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(sprinting ? 115 : 88, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.06);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }
}

export const soundEngine = new SoundEngine();
