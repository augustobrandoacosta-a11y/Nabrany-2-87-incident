class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientOsc: OscillatorNode | null = null;
  private ambientGain: GainNode | null = null;
  private muted = false;
  private lastFootstep = 0;
  private lastTtsAt = 0;
  private gunClip: HTMLAudioElement | null = null;
  private reloadClip: HTMLAudioElement | null = null;
  private t5CountdownClip: HTMLAudioElement | null = null;
  private gunShotBuffer: AudioBuffer | null = null;
  private gunShotLoading = false;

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
    if (this.ctx) {
      this.preloadGunShotBuffer(this.ctx);
    }
    return this.ctx;
  }

  private preloadGunShotBuffer(ctx: AudioContext) {
    if (this.gunShotBuffer || this.gunShotLoading || typeof fetch === 'undefined') return;
    this.gunShotLoading = true;
    fetch('/assets/aistudio/u_62htdrvg4y-gun-shot-359196_70c1038b.mp3')
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error('Failed to load gun SFX'))))
      .then((buf) => ctx.decodeAudioData(buf))
      .then((decoded) => {
        this.gunShotBuffer = decoded;
      })
      .catch(() => {
        this.gunShotLoading = false;
      });
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stopAllSpeech();
      this.stopT5Countdown();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public stopT5Countdown() {
    if (this.t5CountdownClip && !this.t5CountdownClip.paused) {
      try {
        this.t5CountdownClip.pause();
        this.t5CountdownClip.currentTime = 0;
      } catch {
        // Ignore pause errors
      }
    }
  }

  public stopAllSpeech() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore TTS cancel errors in restricted browser frames
      }
    }
    [this.gunClip, this.reloadClip].forEach((clip) => {
      if (clip && !clip.paused) {
        try {
          clip.pause();
          clip.currentTime = 0;
        } catch {
          // Ignore pause errors
        }
      }
    });
  }

  private playVoiceClip(
    existing: HTMLAudioElement | null,
    src: string,
    assign: (el: HTMLAudioElement) => void,
    fallbackText: string
  ) {
    if (this.muted || typeof window === 'undefined' || typeof Audio === 'undefined') return;
    this.stopAllSpeech();
    try {
      const clip = existing ?? new Audio(src);
      if (!existing) {
        clip.preload = 'auto';
        assign(clip);
      }
      clip.volume = 1.0;
      clip.currentTime = 0;
      const playPromise = clip.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          this.speakDialogue(fallbackText, 'SHOUT', true);
        });
      }
    } catch {
      this.speakDialogue(fallbackText, 'SHOUT', true);
    }
  }

  public playCaseOhGunClip() {
    this.playVoiceClip(
      this.gunClip,
      '/assets/aistudio/CaseOh-2026-11-27-17-25-_angry_-I-GOT-A-GUNNNN__e72e8c3a.mp3',
      (el) => {
        this.gunClip = el;
      },
      'I GOT A GUNN!!!'
    );
  }

  public playCaseOhReloadClip() {
    this.playVoiceClip(
      this.reloadClip,
      '/assets/aistudio/CaseOh-2026-11-27-17-26-_angry_RELOADING___bcb1483c.mp3',
      (el) => {
        this.reloadClip = el;
      },
      'RELOADING!'
    );
  }

  public playT5CountdownClip() {
    if (this.muted || typeof window === 'undefined' || typeof Audio === 'undefined') return;
    this.stopAllSpeech();
    try {
      const clip = this.t5CountdownClip ?? new Audio('/assets/aistudio/t5_countdown.mp3');
      if (!this.t5CountdownClip) {
        clip.preload = 'auto';
        this.t5CountdownClip = clip;
      }
      clip.volume = 1.0;
      clip.currentTime = 0;
      const playPromise = clip.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          this.speakCountdownNumber(5);
        });
      }
    } catch {
      this.speakCountdownNumber(5);
    }
  }

  public speakDialogue(
    text: string,
    tone: 'PEACEFUL' | 'PANIC' | 'DYING' | 'CREW' | 'POSSESSED' | 'SHOUT' = 'CREW',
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
      utter.volume = 0.9;
      if (tone === 'PEACEFUL') {
        utter.rate = 1.02;
        utter.pitch = 1.06 + Math.random() * 0.1;
      } else if (tone === 'PANIC') {
        utter.rate = 1.18;
        utter.pitch = 1.15 + Math.random() * 0.14;
      } else if (tone === 'DYING') {
        utter.rate = 1.02;
        utter.pitch = 0.84 + Math.random() * 0.12;
      } else if (tone === 'POSSESSED') {
        utter.rate = 0.78;
        utter.pitch = 0.56;
      } else if (tone === 'SHOUT') {
        const screamText = text
          .replace(/GUNN+!*/gi, 'GUUUUNNN!!!')
          .replace(/RELOADING!*/gi, 'REE-LOOOADING!!!');
        utter.text = screamText;
        utter.rate = 1.38;
        utter.pitch = 1.56;
        utter.volume = 1.0;
        this.playAngryScreamBoost();
      } else {
        utter.rate = 1.08;
        utter.pitch = 1.0;
      }

      window.speechSynthesis.speak(utter);
    } catch {
      // Gracefully ignore if browser blocks TTS before gesture
    }
  }

  private playAngryScreamBoost() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const dur = 0.48;

    const osc = ctx.createOscillator();
    const oscSub = ctx.createOscillator();
    osc.type = 'sawtooth';
    oscSub.type = 'sawtooth';

    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(340, now + dur);

    oscSub.frequency.setValueAtTime(122, now);
    oscSub.frequency.exponentialRampToValueAtTime(262, now + 0.08);
    oscSub.frequency.exponentialRampToValueAtTime(170, now + dur);

    // Harsh vocal fry jitter
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sawtooth';
    lfo.frequency.value = 42;
    lfoGain.gain.value = 46;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    // Aggressive throat formant filters
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(860, now);
    f1.frequency.linearRampToValueAtTime(1080, now + 0.12);
    f1.Q.value = 2.6;

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(1920, now);
    f2.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.03);
    gain.gain.setValueAtTime(0.22, now + dur * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(f1);
    oscSub.connect(f1);
    osc.connect(f2);
    f1.connect(gain);
    f2.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    oscSub.start(now);
    lfo.start(now);
    osc.stop(now + dur + 0.02);
    oscSub.stop(now + dur + 0.02);
    lfo.stop(now + dur + 0.02);
  }

  public speakCountdownNumber(seconds: number) {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (typeof SpeechSynthesisUtterance === 'undefined') return;

    try {
      if (window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
      }
      this.lastTtsAt = performance.now();

      const utter = new SpeechSynthesisUtterance(String(seconds));
      utter.volume = 0.95;
      utter.rate = 1.25;
      utter.pitch = seconds <= 1 ? 1.2 : 1.05;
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

  private lastScreamAt = 0;

  public playScream(variant: 'ATTACK' | 'KILL' | 'PANIC' = 'ATTACK') {
    const nowMs = performance.now();
    const minGap = variant === 'ATTACK' ? 250 : 1400;
    if (nowMs - this.lastScreamAt < minGap) return;
    this.lastScreamAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const dur = variant === 'KILL' ? 0.95 : variant === 'ATTACK' ? 0.85 : 0.62;
    const pitchScale = 0.88 + Math.random() * 0.34;
    const startFreq = (variant === 'PANIC' ? 540 : 620) * pitchScale;
    const peakFreq = (variant === 'KILL' ? 1160 : 1040) * pitchScale;
    const endFreq = (variant === 'KILL' ? 390 : 680) * pitchScale;

    // Glottal vocal source with frantic vibrato
    const voice = ctx.createOscillator();
    const voiceSub = ctx.createOscillator();
    voice.type = 'sawtooth';
    voiceSub.type = 'sawtooth';

    voice.frequency.setValueAtTime(startFreq, now);
    voice.frequency.exponentialRampToValueAtTime(peakFreq, now + 0.09);
    voice.frequency.exponentialRampToValueAtTime(endFreq, now + dur);

    voiceSub.frequency.setValueAtTime(startFreq * 0.505, now);
    voiceSub.frequency.exponentialRampToValueAtTime(peakFreq * 0.505, now + 0.09);
    voiceSub.frequency.exponentialRampToValueAtTime(endFreq * 0.505, now + dur);

    // Rapid jitter/vibrato on pitch for raw terror
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 34;
    lfoGain.gain.value = 38;
    lfo.connect(lfoGain);
    lfoGain.connect(voice.frequency);

    // Open-mouth "AAAH" formant filters (F1 ~ 880Hz, F2 ~ 1850Hz)
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(880, now);
    f1.frequency.linearRampToValueAtTime(1020, now + 0.14);
    f1.Q.value = 3.2;

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(1850, now);
    f2.frequency.linearRampToValueAtTime(2200, now + 0.14);
    f2.Q.value = 4.2;

    // Breath/raspy shriek noise burst
    const noiseLen = Math.floor(ctx.sampleRate * dur);
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 2300;
    noiseFilter.Q.value = 1.8;

    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(0.001, now);
    voiceGain.gain.linearRampToValueAtTime(variant === 'KILL' ? 0.34 : 0.28, now + 0.035);
    voiceGain.gain.setValueAtTime(variant === 'KILL' ? 0.28 : 0.22, now + dur * 0.45);
    voiceGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.14, now + 0.04);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.9);

    voice.connect(f1);
    voiceSub.connect(f1);
    voice.connect(f2);
    f1.connect(voiceGain);
    f2.connect(voiceGain);
    voiceGain.connect(this.masterGain);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.masterGain);

    voice.start(now);
    voiceSub.start(now);
    lfo.start(now);
    noise.start(now);

    voice.stop(now + dur + 0.03);
    voiceSub.stop(now + dur + 0.03);
    lfo.stop(now + dur + 0.03);
    noise.stop(now + dur + 0.03);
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

  public playGatlingAssemble(completed: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const notes = completed ? [280, 420, 560, 740] : [220, 330];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.15, now + idx * 0.055 + 0.07);

      gain.gain.setValueAtTime(0.001, now + idx * 0.055);
      gain.gain.linearRampToValueAtTime(0.18, now + idx * 0.055 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.14);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.16);
    });
  }

  private lastPlayerShotAt = 0;
  private lastDistantShotAt = 0;
  private lastKeyDeathAt = 0;

  public playGatlingShot(distant = false) {
    const nowMs = performance.now();
    if (distant) {
      if (nowMs - this.lastDistantShotAt < 180) return;
      this.lastDistantShotAt = nowMs;
    } else {
      if (nowMs - this.lastPlayerShotAt < 45) return;
      this.lastPlayerShotAt = nowMs;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    if (this.gunShotBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.gunShotBuffer;
      src.playbackRate.value = distant
        ? 0.94 + Math.random() * 0.08
        : 0.97 + Math.random() * 0.07;

      const gain = ctx.createGain();
      const peakGain = distant ? 0.16 : 0.62;
      const playDur = distant ? 0.65 : 1.05;
      gain.gain.setValueAtTime(peakGain, now);
      gain.gain.setValueAtTime(peakGain * 0.85, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + playDur);

      src.connect(gain);
      gain.connect(this.masterGain);
      const startOffset = Math.min(0.085, Math.max(0, this.gunShotBuffer.duration - 0.2));
      src.start(now, startOffset, playDur + 0.05);
      return;
    }

    const vol = distant ? 0.085 : 0.34;

    // 1. Heavy cannon breech thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sawtooth';
    thump.frequency.setValueAtTime(distant ? 145 : 220 + Math.random() * 32, now);
    thump.frequency.exponentialRampToValueAtTime(46, now + 0.075);
    thumpGain.gain.setValueAtTime(vol, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    thump.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.09);

    // 2. Crisp gunfire noise crack
    const len = Math.floor(ctx.sampleRate * 0.065);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.3);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = distant ? 1150 : 1750;
    filter.Q.value = 0.95;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(vol * 1.05, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.07);

    // 3. Rotary barrel / brass casing zing for player shots
    if (!distant) {
      const zing = ctx.createOscillator();
      const zingGain = ctx.createGain();
      zing.type = 'triangle';
      zing.frequency.setValueAtTime(980 + Math.random() * 240, now);
      zing.frequency.exponentialRampToValueAtTime(340, now + 0.045);
      zingGain.gain.setValueAtTime(0.11, now);
      zingGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      zing.connect(zingGain);
      zingGain.connect(this.masterGain);
      zing.start(now);
      zing.stop(now + 0.055);
    }
  }

  public playKeyDeath() {
    const nowMs = performance.now();
    if (nowMs - this.lastKeyDeathAt < 90) return;
    this.lastKeyDeathAt = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Metallic brass key-body collapse + descending alien screech
    const screech = ctx.createOscillator();
    const screechGain = ctx.createGain();
    screech.type = 'sawtooth';
    screech.frequency.setValueAtTime(620 + Math.random() * 140, now);
    screech.frequency.exponentialRampToValueAtTime(75, now + 0.38);
    screechGain.gain.setValueAtTime(0.24, now);
    screechGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    screech.connect(screechGain);
    screechGain.connect(this.masterGain);
    screech.start(now);
    screech.stop(now + 0.42);

    // Heavy floor slam clank at impact
    const clank = ctx.createOscillator();
    const clankGain = ctx.createGain();
    clank.type = 'triangle';
    clank.frequency.setValueAtTime(175, now + 0.22);
    clank.frequency.exponentialRampToValueAtTime(38, now + 0.5);
    clankGain.gain.setValueAtTime(0.001, now);
    clankGain.gain.setValueAtTime(0.26, now + 0.22);
    clankGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    clank.connect(clankGain);
    clankGain.connect(this.masterGain);
    clank.start(now + 0.22);
    clank.stop(now + 0.54);
  }

  public playChatPing(incoming = false) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(incoming ? 880 : 660, now);
    osc.frequency.setValueAtTime(incoming ? 1120 : 940, now + 0.045);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }
}

export const soundEngine = new SoundEngine();
