/**
 * High-fidelity Web Audio API synthesizer for VIP car engine acoustic ambiance & music beats.
 * Generates an authentic low-frequency V8 twin-turbo rumble and rhythmic lounge synth pulse.
 */

class AudioService {
  private ctx: AudioContext | null = null;
  private isPlaying = false;
  private engineOsc: OscillatorNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private intervalId: number | null = null;
  private masterBusGain: GainNode | null = null;
  private stateChangeListeners: ((isPlaying: boolean) => void)[] = [];

  public onStateChange(listener: (isPlaying: boolean) => void) {
    this.stateChangeListeners.push(listener);
    return () => {
      this.stateChangeListeners = this.stateChangeListeners.filter((l) => l !== listener);
    };
  }

  private notifyStateListeners(playing: boolean) {
    this.isPlaying = playing;
    for (const listener of this.stateChangeListeners) {
      try {
        listener(playing);
      } catch {}
    }
  }

  private initContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.masterBusGain && this.ctx) {
      this.masterBusGain = this.ctx.createGain();
      this.masterBusGain.gain.setValueAtTime(1, this.ctx.currentTime);
      this.masterBusGain.connect(this.ctx.destination);
    } else if (this.masterBusGain && this.ctx) {
      try {
        this.masterBusGain.gain.cancelScheduledValues(0);
        this.masterBusGain.gain.setValueAtTime(1, this.ctx.currentTime);
      } catch {}
    }
  }

  public getMasterBus(): AudioNode {
    this.initContext();
    if (!this.masterBusGain && this.ctx) {
      this.masterBusGain = this.ctx.createGain();
      this.masterBusGain.gain.setValueAtTime(1, this.ctx.currentTime);
      this.masterBusGain.connect(this.ctx.destination);
    }
    if (this.masterBusGain && this.ctx) {
      try {
        this.masterBusGain.gain.cancelScheduledValues(0);
        this.masterBusGain.gain.setValueAtTime(1, this.ctx.currentTime);
      } catch {}
    }
    return this.masterBusGain || this.ctx!.destination;
  }

  public togglePlay(): boolean {
    if (this.isPlaying) {
      this.stop();
      return false;
    } else {
      this.start();
      return true;
    }
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public start() {
    try {
      this.stopAllAudioImmediate();
      this.initContext();
      if (!this.ctx) return;

      this.isPlaying = true;
      const now = this.ctx.currentTime;

      // Master gain
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.setValueAtTime(0.001, now);
      this.engineGain.gain.exponentialRampToValueAtTime(0.25, now + 0.3);

      // Low pass filter to simulate deep exhaust note
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.setValueAtTime(160, now);
      this.filter.Q.setValueAtTime(3, now);

      // Deep V8 rumble oscillator (sawtooth)
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.setValueAtTime(45, now); // ~45 Hz deep idle

      // Sub-bass sine
      this.subOsc = this.ctx.createOscillator();
      this.subOsc.type = 'sine';
      this.subOsc.frequency.setValueAtTime(30, now);

      this.engineOsc.connect(this.filter);
      this.subOsc.connect(this.filter);
      this.filter.connect(this.engineGain);
      this.engineGain.connect(this.getMasterBus());

      this.engineOsc.start();
      this.subOsc.start();
      this.notifyStateListeners(true);

      // Subtle engine throttle pulse / rev modulation every 1.8s
      let pulseStep = 0;
      this.intervalId = window.setInterval(() => {
        if (!this.ctx || !this.engineOsc || !this.filter) return;
        const t = this.ctx.currentTime;
        pulseStep = (pulseStep + 1) % 4;

        if (pulseStep === 1) {
          // Rev up
          this.engineOsc.frequency.exponentialRampToValueAtTime(95, t + 0.4);
          this.filter.frequency.exponentialRampToValueAtTime(320, t + 0.4);
        } else if (pulseStep === 2) {
          // Settling down
          this.engineOsc.frequency.exponentialRampToValueAtTime(45, t + 0.8);
          this.filter.frequency.exponentialRampToValueAtTime(160, t + 0.8);
        }
      }, 1800);
    } catch {
      this.isPlaying = false;
      this.notifyStateListeners(false);
    }
  }

  public stop() {
    this.stopAllAudioImmediate();
  }

  // Play a brief touch haptic acoustic sound on Like / Save
  public playClickSound() {
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(580, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);

      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      osc.connect(gain);
      gain.connect(this.getMasterBus());

      osc.start(now);
      osc.stop(now + 0.08);
    } catch {
      // Audio not permitted yet
    }
  }

  // Camera shutter snap acoustic cue
  public playShutterSound() {
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1200, now);
      osc.frequency.exponentialRampToValueAtTime(300, now + 0.05);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

      osc.connect(gain);
      gain.connect(this.getMasterBus());

      osc.start(now);
      osc.stop(now + 0.06);
    } catch {
      // Audio not permitted yet
    }
  }

  // Video recording start / stop beep cue
  public playRecordBeep(isStarting = true) {
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(isStarting ? 880 : 440, now);
      osc.frequency.setValueAtTime(isStarting ? 1200 : 330, now + 0.05);

      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc.connect(gain);
      gain.connect(this.getMasterBus());

      osc.start(now);
      osc.stop(now + 0.12);
    } catch {
      // Audio not permitted yet
    }
  }

  // DJ Air Horn for Live Stream Battles & Highlights
  public playAirHorn() {
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(466.16, now); // Bb4
      osc.frequency.setValueAtTime(554.37, now + 0.08); // Db5
      osc.frequency.setValueAtTime(466.16, now + 0.16);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc.connect(gain);
      gain.connect(this.getMasterBus());

      osc.start(now);
      osc.stop(now + 0.35);
    } catch {
      // Audio not permitted
    }
  }

  // Celebration chime for Live Goal or Big Gifts
  public playCelebrationSound() {
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
      notes.forEach((freq, idx) => {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.07);
        gain.gain.setValueAtTime(0.12, now + idx * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.25);
        osc.connect(gain);
        gain.connect(this.getMasterBus());
        osc.start(now + idx * 0.07);
        osc.stop(now + idx * 0.07 + 0.25);
      });
    } catch {
      // Audio not permitted
    }
  }

  // =========================================================================
  // SARI X LIVE PLATFORM & MARKETPLACE SOUNDBOARD FX
  // =========================================================================

  // 1. «رذاذ العطر» — Delicate filtered mist shimmer + soft sparkle chime
  public playPerfumeSprayFx() {
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const duration = 0.55;
      const bufferSize = Math.floor(this.ctx.sampleRate * duration);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(4200, now);
      filter.frequency.exponentialRampToValueAtTime(7500, now + duration);
      filter.Q.setValueAtTime(1.4, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.getMasterBus());
      noise.start(now);
      noise.stop(now + duration);

      // Subtle luxury sparkle overtone
      [1318.5, 1760].forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const oGain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + 0.08 + idx * 0.07);
        oGain.gain.setValueAtTime(0.05, now + 0.08 + idx * 0.07);
        oGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.42 + idx * 0.07);
        osc.connect(oGain);
        oGain.connect(this.getMasterBus());
        osc.start(now + 0.08 + idx * 0.07);
        osc.stop(now + 0.45 + idx * 0.07);
      });
    } catch {}
  }

  // 2. «إيقاع هادئ» — Modern warm ambient lo-fi beat & chord pulse
  public playCalmBeatFx() {
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      // Soft lo-fi Maj7 chord swell + gentle sub groove
      const chord = [261.63, 329.63, 392.0, 493.88]; // Cmaj7
      chord.forEach((freq) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(900, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.045, now + 0.18);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.getMasterBus());
        osc.start(now);
        osc.stop(now + 1.52);
      });

      // Two warm muted kick pulses
      [0, 0.55, 1.1].forEach((offset) => {
        if (!this.ctx) return;
        const sub = this.ctx.createOscillator();
        const sGain = this.ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(110, now + offset);
        sub.frequency.exponentialRampToValueAtTime(48, now + offset + 0.16);

        sGain.gain.setValueAtTime(0.16, now + offset);
        sGain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.22);

        sub.connect(sGain);
        sGain.connect(this.getMasterBus());
        sub.start(now + offset);
        sub.stop(now + offset + 0.24);
      });
    } catch {}
  }

  // 3. «نغمة المتجر» — Crisp luxury boutique / order alert chime
  public playStoreChimeFx() {
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const notes = [659.25, 987.77, 1318.51]; // E5 -> B5 -> E6
      notes.forEach((freq, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.11, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.38);
        osc.connect(gain);
        gain.connect(this.getMasterBus());
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.4);
      });
    } catch {}
  }

  // 4. «ترحيب وتصفيق» — Layered crowd applause burst + warm uplifting swell
  public playWelcomeApplauseFx() {
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const burstOffsets = [0, 0.09, 0.16, 0.24, 0.31, 0.4, 0.5, 0.62, 0.74];

      burstOffsets.forEach((offset, idx) => {
        if (!this.ctx) return;
        const dur = 0.16;
        const bufSize = Math.floor(this.ctx.sampleRate * dur);
        const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) {
          ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.4));
        }

        const src = this.ctx.createBufferSource();
        src.buffer = buf;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1400 + (idx % 3) * 450, now + offset);
        bp.Q.setValueAtTime(1.1, now + offset);

        const g = this.ctx.createGain();
        const amp = idx < 6 ? 0.13 : 0.08;
        g.gain.setValueAtTime(amp, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);

        src.connect(bp);
        bp.connect(g);
        g.connect(this.getMasterBus());
        src.start(now + offset);
        src.stop(now + offset + dur);
      });
    } catch {}
  }

  // 5. «نبضة حماس» — Energetic rhythmic synth riser & drop pulse for challenges
  public playHypePulseFx() {
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Energetic 3-pulse synth beat
      [0, 0.16, 0.32].forEach((offset, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        const baseFreq = idx === 2 ? 440 : 220 + idx * 55;
        osc.frequency.setValueAtTime(baseFreq, now + offset);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.4, now + offset + 0.12);

        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1600, now + offset);

        gain.gain.setValueAtTime(0.14, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.22);

        osc.connect(lp);
        lp.connect(gain);
        gain.connect(this.getMasterBus());
        osc.start(now + offset);
        osc.stop(now + offset + 0.24);
      });
    } catch {}
  }

  // 6. «تنبيه نقاش» — Clear resonant studio ping for Q&A & guest interventions
  public playDiscussionPingFx() {
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const freqs = [880, 1174.66]; // A5 -> D6
      freqs.forEach((f, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.09);
        gain.gain.setValueAtTime(0.14, now + idx * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.32);
        osc.connect(gain);
        gain.connect(this.getMasterBus());
        osc.start(now + idx * 0.09);
        osc.stop(now + idx * 0.09 + 0.34);
      });
    } catch {}
  }

  // 7. «صدى احترافي» — Balanced studio echo tail demonstration chime
  public playProEchoFx() {
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const echoes = [
        { delay: 0, gain: 0.14, freq: 587.33 },
        { delay: 0.16, gain: 0.085, freq: 587.33 },
        { delay: 0.32, gain: 0.045, freq: 587.33 },
        { delay: 0.48, gain: 0.02, freq: 587.33 },
      ];
      echoes.forEach((tap) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(tap.freq, now + tap.delay);
        gain.gain.setValueAtTime(tap.gain, now + tap.delay);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + tap.delay + 0.25);
        osc.connect(gain);
        gain.connect(this.getMasterBus());
        osc.start(now + tap.delay);
        osc.stop(now + tap.delay + 0.27);
      });
    } catch {}
  }

  // =========================================================================
  // B2B AUTOMOTIVE BRAND ENGINE SOUND FX & EXHAUST HUB (Zero-Overlap & Auto-Mute)
  // =========================================================================
  private activeEngineOscs: OscillatorNode[] = [];
  private activeEngineGains: GainNode[] = [];
  private activeEngineTimeouts: number[] = [];
  private activeEngineSoundKey: string | null = null;

  /**
   * Complete, immediate zero-latency stop of ALL audio output (MediaPlayer.stop / pause equivalent).
   * Mutes master bus, clears all intervals/timeouts, disconnects oscillators/gains, and suspends ctx.
   */
  public stopAllAudioImmediate() {
    this.isPlaying = false;
    this.activeEngineSoundKey = null;

    // 1. Immediately mute master bus gain to silence any ongoing output
    if (this.masterBusGain && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        this.masterBusGain.gain.cancelScheduledValues(0);
        this.masterBusGain.gain.setValueAtTime(0, now);
      } catch {}
    }

    // 2. Clear background engine interval and disconnect oscillators
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.engineOsc) {
      try { this.engineOsc.disconnect(); } catch {}
      try { this.engineOsc.stop(0); } catch {}
      this.engineOsc = null;
    }
    if (this.subOsc) {
      try { this.subOsc.disconnect(); } catch {}
      try { this.subOsc.stop(0); } catch {}
      this.subOsc = null;
    }
    if (this.filter) {
      try { this.filter.disconnect(); } catch {}
      this.filter = null;
    }
    if (this.engineGain) {
      try {
        this.engineGain.gain.cancelScheduledValues(0);
        this.engineGain.gain.setValueAtTime(0, 0);
        this.engineGain.disconnect();
      } catch {}
      this.engineGain = null;
    }

    // 3. Clear all engine timeouts (crackles, farts, duration timers)
    for (const tid of this.activeEngineTimeouts) {
      window.clearTimeout(tid);
    }
    this.activeEngineTimeouts = [];

    // 4. Immediately disconnect and stop all active engine oscillators
    for (const osc of this.activeEngineOscs) {
      try { osc.disconnect(); } catch {}
      try { osc.stop(0); } catch {}
    }
    this.activeEngineOscs = [];

    // 5. Zero and disconnect all active engine gains
    for (const g of this.activeEngineGains) {
      try {
        g.gain.cancelScheduledValues(0);
        g.gain.setValueAtTime(0, 0);
        g.disconnect();
      } catch {}
    }
    this.activeEngineGains = [];

    // 6. Stop interactive gas pedal simulator & call engine ambiance
    this.stopInteractiveEnginePedal();
    this.stopCallEngineAmbiance();

    // 7. Suspend the AudioContext directly (browser hardware halt like MediaPlayer.pause/stop)
    if (this.ctx && this.ctx.state === 'running') {
      try {
        this.ctx.suspend().catch(() => {});
      } catch {}
    }

    // 8. Notify listeners
    this.notifyStateListeners(false);
  }

  /**
   * Stop all active engine sounds immediately
   */
  public stopAllEngineAudio() {
    this.stopAllAudioImmediate();
  }

  /**
   * Public alias for explicitly stopping the current sound from any UI button (Stop / Mute)
   */
  public stopCurrentSound() {
    this.stopAllAudioImmediate();
  }

  /**
   * MediaPlayer.pause semantic equivalent
   */
  public pause() {
    this.stopAllAudioImmediate();
  }

  /**
   * Immediate mute all
   */
  public muteAll() {
    this.stopAllAudioImmediate();
  }

  public getActiveEngineSoundKey(): string | null {
    return this.activeEngineSoundKey;
  }

  // 1. صوت شكمان ومحرك مرسيدس AMG V8 Biturbo (هدير عميق وفرقعات شكمان)
  public playMercedesAmgExhaust(duration = 2.4) {
    try {
      this.stopAllEngineAudio();
      this.stopInteractiveEnginePedal();
      this.initContext();
      if (!this.ctx) return;
      this.activeEngineSoundKey = 'mercedes';
      const now = this.ctx.currentTime;

      // Master Gain
      const masterGain = this.ctx.createGain();
      masterGain.gain.setValueAtTime(0.001, now);
      masterGain.gain.exponentialRampToValueAtTime(0.35, now + 0.15);
      masterGain.gain.exponentialRampToValueAtTime(0.28, now + 1.2);
      masterGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      // Low-pass filter for deep V8 resonance
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(140, now);
      filter.frequency.exponentialRampToValueAtTime(380, now + 0.8);
      filter.frequency.exponentialRampToValueAtTime(150, now + 1.8);
      filter.Q.setValueAtTime(4, now);

      // V8 Crossplane primary rumble (sawtooth)
      const v8Osc = this.ctx.createOscillator();
      v8Osc.type = 'sawtooth';
      v8Osc.frequency.setValueAtTime(42, now); // Idle rumble
      v8Osc.frequency.exponentialRampToValueAtTime(135, now + 0.8); // Rev up
      v8Osc.frequency.exponentialRampToValueAtTime(48, now + 1.8); // Settle

      // Sub-bass rumble
      const subOsc = this.ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(28, now);
      subOsc.frequency.exponentialRampToValueAtTime(70, now + 0.8);
      subOsc.frequency.exponentialRampToValueAtTime(32, now + 1.8);

      // Secondary harmonic for growl
      const growlOsc = this.ctx.createOscillator();
      growlOsc.type = 'triangle';
      growlOsc.frequency.setValueAtTime(84, now);
      growlOsc.frequency.exponentialRampToValueAtTime(260, now + 0.8);
      growlOsc.frequency.exponentialRampToValueAtTime(96, now + 1.8);

      v8Osc.connect(filter);
      subOsc.connect(filter);
      growlOsc.connect(filter);
      filter.connect(masterGain);
      masterGain.connect(this.getMasterBus());

      v8Osc.start(now);
      subOsc.start(now);
      growlOsc.start(now);

      v8Osc.stop(now + duration);
      subOsc.stop(now + duration);
      growlOsc.stop(now + duration);

      this.activeEngineOscs.push(v8Osc, subOsc, growlOsc);
      this.activeEngineGains.push(masterGain);
      this.notifyStateListeners(true);

      // AMG Exhaust Pops & Crackles on deceleration (1.4s - 2.0s)
      this.playExhaustCrackles(now + 1.3, 4);

      const tid = window.setTimeout(() => {
        if (this.activeEngineSoundKey === 'mercedes') {
          this.activeEngineSoundKey = null;
        }
      }, duration * 1000);
      this.activeEngineTimeouts.push(tid);
    } catch {
      // Audio context handling
    }
  }

  // 2. صوت محرك BMW M TwinPower Turbo (نغمة حادة ومعدنية مع دوران عالي)
  public playBmwMExhaust(duration = 2.2) {
    try {
      this.stopAllEngineAudio();
      this.stopInteractiveEnginePedal();
      this.initContext();
      if (!this.ctx) return;
      this.activeEngineSoundKey = 'bmw';
      const now = this.ctx.currentTime;

      const masterGain = this.ctx.createGain();
      masterGain.gain.setValueAtTime(0.001, now);
      masterGain.gain.exponentialRampToValueAtTime(0.32, now + 0.1);
      masterGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      // Bandpass filter for signature metallic inline-6 howl
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(280, now);
      filter.frequency.exponentialRampToValueAtTime(650, now + 0.7);
      filter.frequency.exponentialRampToValueAtTime(260, now + 1.6);
      filter.Q.setValueAtTime(2.5, now);

      const mOsc = this.ctx.createOscillator();
      mOsc.type = 'sawtooth';
      mOsc.frequency.setValueAtTime(75, now);
      mOsc.frequency.exponentialRampToValueAtTime(280, now + 0.7); // High scream
      mOsc.frequency.exponentialRampToValueAtTime(80, now + 1.6);

      const harmonicOsc = this.ctx.createOscillator();
      harmonicOsc.type = 'sawtooth';
      harmonicOsc.frequency.setValueAtTime(150, now);
      harmonicOsc.frequency.exponentialRampToValueAtTime(560, now + 0.7);
      harmonicOsc.frequency.exponentialRampToValueAtTime(160, now + 1.6);

      mOsc.connect(filter);
      harmonicOsc.connect(filter);
      filter.connect(masterGain);
      masterGain.connect(this.getMasterBus());

      mOsc.start(now);
      harmonicOsc.start(now);

      mOsc.stop(now + duration);
      harmonicOsc.stop(now + duration);

      this.activeEngineOscs.push(mOsc, harmonicOsc);
      this.activeEngineGains.push(masterGain);
      this.notifyStateListeners(true);

      // BMW M crisp overrun crackle
      this.playExhaustCrackles(now + 1.2, 3);

      const tid = window.setTimeout(() => {
        if (this.activeEngineSoundKey === 'bmw') {
          this.activeEngineSoundKey = null;
        }
      }, duration * 1000);
      this.activeEngineTimeouts.push(tid);
    } catch {
      // Audio error handling
    }
  }

  // 3. صوت محرك الشاص من تويوتا (Land Cruiser 70 4.0L 1GR / V8 Diesel - هدير صحراوي خشن وقوي)
  public playToyotaShasExhaust(duration = 2.6) {
    try {
      this.stopAllEngineAudio();
      this.stopInteractiveEnginePedal();
      this.initContext();
      if (!this.ctx) return;
      this.activeEngineSoundKey = 'toyota';
      const now = this.ctx.currentTime;

      const masterGain = this.ctx.createGain();
      masterGain.gain.setValueAtTime(0.001, now);
      masterGain.gain.exponentialRampToValueAtTime(0.38, now + 0.2);
      masterGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      // Low-pass filter for heavy rugged desert tone
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(180, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.9);
      filter.frequency.exponentialRampToValueAtTime(190, now + 1.9);
      filter.Q.setValueAtTime(3.2, now);

      // Heavy 1GR V6 desert roar
      const shasOsc = this.ctx.createOscillator();
      shasOsc.type = 'sawtooth';
      shasOsc.frequency.setValueAtTime(50, now);
      shasOsc.frequency.exponentialRampToValueAtTime(165, now + 0.9); // Throaty rev
      shasOsc.frequency.exponentialRampToValueAtTime(55, now + 1.9);

      // Deep mechanical intake rumble
      const intakeOsc = this.ctx.createOscillator();
      intakeOsc.type = 'triangle';
      intakeOsc.frequency.setValueAtTime(95, now);
      intakeOsc.frequency.exponentialRampToValueAtTime(310, now + 0.9);
      intakeOsc.frequency.exponentialRampToValueAtTime(105, now + 1.9);

      // Turbo spool whistle (distinctive to the diesel/turbo tuned Shas)
      const turboWhistle = this.ctx.createOscillator();
      turboWhistle.type = 'sine';
      turboWhistle.frequency.setValueAtTime(1200, now + 0.3);
      turboWhistle.frequency.exponentialRampToValueAtTime(2400, now + 0.9);
      turboWhistle.frequency.exponentialRampToValueAtTime(1400, now + 1.5);

      const whistleGain = this.ctx.createGain();
      whistleGain.gain.setValueAtTime(0.001, now);
      whistleGain.gain.setValueAtTime(0.06, now + 0.4);
      whistleGain.gain.exponentialRampToValueAtTime(0.001, now + 1.6);

      shasOsc.connect(filter);
      intakeOsc.connect(filter);
      filter.connect(masterGain);

      turboWhistle.connect(whistleGain);
      whistleGain.connect(masterGain);

      masterGain.connect(this.getMasterBus());

      shasOsc.start(now);
      intakeOsc.start(now);
      turboWhistle.start(now + 0.3);

      shasOsc.stop(now + duration);
      intakeOsc.stop(now + duration);
      turboWhistle.stop(now + 1.6);

      this.activeEngineOscs.push(shasOsc, intakeOsc, turboWhistle);
      this.activeEngineGains.push(masterGain, whistleGain);
      this.notifyStateListeners(true);

      const tid = window.setTimeout(() => {
        if (this.activeEngineSoundKey === 'toyota') {
          this.activeEngineSoundKey = null;
        }
      }, duration * 1000);
      this.activeEngineTimeouts.push(tid);
    } catch {
      // Audio safety
    }
  }

  // 4. صوت محرك وشكمان فولكس فاجن Golf R / VR6 (شكمان أكريبوفيك وفرقعة الجير DSG Fart)
  public playVolkswagenGolfRExhaust(duration = 2.2) {
    try {
      this.stopAllEngineAudio();
      this.stopInteractiveEnginePedal();
      this.initContext();
      if (!this.ctx) return;
      this.activeEngineSoundKey = 'volkswagen';
      const now = this.ctx.currentTime;

      const masterGain = this.ctx.createGain();
      masterGain.gain.setValueAtTime(0.001, now);
      masterGain.gain.exponentialRampToValueAtTime(0.34, now + 0.12);
      masterGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      // 2.0L TSI 4-cylinder engine rev
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(220, now);
      filter.frequency.exponentialRampToValueAtTime(520, now + 0.6);
      filter.frequency.exponentialRampToValueAtTime(230, now + 1.4);
      filter.Q.setValueAtTime(3, now);

      const tsiOsc = this.ctx.createOscillator();
      tsiOsc.type = 'sawtooth';
      tsiOsc.frequency.setValueAtTime(65, now);
      tsiOsc.frequency.exponentialRampToValueAtTime(240, now + 0.6);
      tsiOsc.frequency.exponentialRampToValueAtTime(70, now + 1.4);

      tsiOsc.connect(filter);
      filter.connect(masterGain);
      masterGain.connect(this.getMasterBus());

      tsiOsc.start(now);
      tsiOsc.stop(now + duration);

      this.activeEngineOscs.push(tsiOsc);
      this.activeEngineGains.push(masterGain);
      this.notifyStateListeners(true);

      // The Iconic VW Golf R DSG Upshift "Fart" at 0.65s (Immediate ignition-cut burble)
      this.playDsgUpshiftFart(now + 0.65);
      // Secondary exhaust burble on lift-off
      this.playExhaustCrackles(now + 1.1, 3);

      const tid = window.setTimeout(() => {
        if (this.activeEngineSoundKey === 'volkswagen') {
          this.activeEngineSoundKey = null;
        }
      }, duration * 1000);
      this.activeEngineTimeouts.push(tid);
    } catch {
      // Audio safety
    }
  }

  // 5. صوت محرك بورش إيه جي 911 GT3 RS (4.0L Flat-6 9,000 RPM صرخة الحلبات الأيقونية)
  public playPorscheFlat6Exhaust(duration = 2.4) {
    try {
      this.stopAllEngineAudio();
      this.stopInteractiveEnginePedal();
      this.initContext();
      if (!this.ctx) return;
      this.activeEngineSoundKey = 'porsche';
      const now = this.ctx.currentTime;

      const masterGain = this.ctx.createGain();
      masterGain.gain.setValueAtTime(0.001, now);
      masterGain.gain.exponentialRampToValueAtTime(0.34, now + 0.12);
      masterGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      // Flat-6 high-revving metallic howl filter
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.exponentialRampToValueAtTime(880, now + 0.78);
      filter.frequency.exponentialRampToValueAtTime(340, now + 1.85);
      filter.Q.setValueAtTime(2.2, now);

      const flat6Osc = this.ctx.createOscillator();
      flat6Osc.type = 'sawtooth';
      flat6Osc.frequency.setValueAtTime(88, now);
      flat6Osc.frequency.exponentialRampToValueAtTime(340, now + 0.78); // 9,000 RPM scream
      flat6Osc.frequency.exponentialRampToValueAtTime(92, now + 1.85);

      const overtoneOsc = this.ctx.createOscillator();
      overtoneOsc.type = 'triangle';
      overtoneOsc.frequency.setValueAtTime(176, now);
      overtoneOsc.frequency.exponentialRampToValueAtTime(680, now + 0.78);
      overtoneOsc.frequency.exponentialRampToValueAtTime(184, now + 1.85);

      flat6Osc.connect(filter);
      overtoneOsc.connect(filter);
      filter.connect(masterGain);
      masterGain.connect(this.getMasterBus());

      flat6Osc.start(now);
      overtoneOsc.start(now);
      flat6Osc.stop(now + duration);
      overtoneOsc.stop(now + duration);

      this.activeEngineOscs.push(flat6Osc, overtoneOsc);
      this.activeEngineGains.push(masterGain);
      this.notifyStateListeners(true);

      this.playExhaustCrackles(now + 1.35, 3);

      const tid = window.setTimeout(() => {
        if (this.activeEngineSoundKey === 'porsche') {
          this.activeEngineSoundKey = null;
        }
      }, duration * 1000);
      this.activeEngineTimeouts.push(tid);
    } catch {
      // Audio safety
    }
  }

  // Realistic DSG Upshift Fart burst
  private playDsgUpshiftFart(startTime: number) {
    if (!this.ctx) return;
    try {
      const popOsc = this.ctx.createOscillator();
      const popGain = this.ctx.createGain();
      popOsc.type = 'sawtooth';
      popOsc.frequency.setValueAtTime(85, startTime);
      popOsc.frequency.exponentialRampToValueAtTime(35, startTime + 0.08);

      popGain.gain.setValueAtTime(0.4, startTime);
      popGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.09);

      popOsc.connect(popGain);
      popGain.connect(this.getMasterBus());

      popOsc.start(startTime);
      popOsc.stop(startTime + 0.09);

      this.activeEngineOscs.push(popOsc);
      this.activeEngineGains.push(popGain);
    } catch {
      // Ignore
    }
  }

  // Realistic exhaust crackles & pops generator (for AMG, BMW, and Akrapovic maps)
  private playExhaustCrackles(startTime: number, count = 3) {
    if (!this.ctx) return;
    try {
      for (let i = 0; i < count; i++) {
        const popTime = startTime + i * 0.12 + (Math.random() * 0.04);
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(110 + Math.random() * 60, popTime);
        osc.frequency.exponentialRampToValueAtTime(40, popTime + 0.05);

        gain.gain.setValueAtTime(0.22, popTime);
        gain.gain.exponentialRampToValueAtTime(0.001, popTime + 0.06);

        osc.connect(gain);
        gain.connect(this.getMasterBus());

        osc.start(popTime);
        osc.stop(popTime + 0.06);

        this.activeEngineOscs.push(osc);
        this.activeEngineGains.push(gain);
      }
    } catch {
      // Ignore
    }
  }

  // Interactive Continuous Engine Revving (Gas Pedal Simulator)
  private activePedalOsc: OscillatorNode | null = null;
  private activePedalSub: OscillatorNode | null = null;
  private activePedalGain: GainNode | null = null;
  private activePedalFilter: BiquadFilterNode | null = null;

  public startInteractiveEnginePedal(brand: 'mercedes' | 'bmw' | 'toyota' | 'volkswagen' | 'porsche') {
    try {
      this.stopInteractiveEnginePedal();
      this.initContext();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      this.activePedalGain = this.ctx.createGain();
      this.activePedalGain.gain.setValueAtTime(0.01, now);
      this.activePedalGain.gain.exponentialRampToValueAtTime(0.3, now + 0.1);

      this.activePedalFilter = this.ctx.createBiquadFilter();
      this.activePedalFilter.type = 'lowpass';
      this.activePedalFilter.frequency.setValueAtTime(brand === 'bmw' || brand === 'porsche' ? 280 : 160, now);
      this.activePedalFilter.Q.setValueAtTime(3, now);

      this.activePedalOsc = this.ctx.createOscillator();
      this.activePedalOsc.type = 'sawtooth';
      const baseFreq =
        brand === 'porsche' ? 82 : brand === 'bmw' ? 70 : brand === 'toyota' ? 48 : brand === 'volkswagen' ? 60 : 42;
      this.activePedalOsc.frequency.setValueAtTime(baseFreq, now);

      this.activePedalSub = this.ctx.createOscillator();
      this.activePedalSub.type = 'sine';
      this.activePedalSub.frequency.setValueAtTime(baseFreq * 0.6, now);

      this.activePedalOsc.connect(this.activePedalFilter);
      this.activePedalSub.connect(this.activePedalFilter);
      this.activePedalFilter.connect(this.activePedalGain);
      this.activePedalGain.connect(this.getMasterBus());

      this.activePedalOsc.start(now);
      this.activePedalSub.start(now);
      this.notifyStateListeners(true);
    } catch {
      // Safe fallback
    }
  }

  public updatePedalRpm(ratio: number, brand: 'mercedes' | 'bmw' | 'toyota' | 'volkswagen' | 'porsche') {
    if (!this.ctx || !this.activePedalOsc || !this.activePedalFilter) return;
    try {
      const now = this.ctx.currentTime;
      const baseFreq =
        brand === 'porsche' ? 82 : brand === 'bmw' ? 70 : brand === 'toyota' ? 48 : brand === 'volkswagen' ? 60 : 42;
      const maxFreq =
        brand === 'porsche' ? 360 : brand === 'bmw' ? 320 : brand === 'toyota' ? 180 : brand === 'volkswagen' ? 260 : 160;
      const targetFreq = baseFreq + (maxFreq - baseFreq) * ratio;

      this.activePedalOsc.frequency.setTargetAtTime(targetFreq, now, 0.05);
      if (this.activePedalSub) {
        this.activePedalSub.frequency.setTargetAtTime(targetFreq * 0.5, now, 0.05);
      }
      this.activePedalFilter.frequency.setTargetAtTime(140 + ratio * 480, now, 0.05);
    } catch {
      // Safe fallback
    }
  }

  public stopInteractiveEnginePedal() {
    if (this.activePedalOsc) {
      try { this.activePedalOsc.disconnect(); } catch {}
      try { this.activePedalOsc.stop(0); } catch {}
      this.activePedalOsc = null;
    }
    if (this.activePedalSub) {
      try { this.activePedalSub.disconnect(); } catch {}
      try { this.activePedalSub.stop(0); } catch {}
      this.activePedalSub = null;
    }
    if (this.activePedalFilter) {
      try { this.activePedalFilter.disconnect(); } catch {}
      this.activePedalFilter = null;
    }
    if (this.activePedalGain) {
      try {
        this.activePedalGain.gain.cancelScheduledValues(0);
        this.activePedalGain.gain.setValueAtTime(0, 0);
        this.activePedalGain.disconnect();
      } catch {}
      this.activePedalGain = null;
    }
  }

  // =========================================================================
  // SUBTLE IN-CALL CABIN ENGINE RUMBLE AMBIANCE (Exclusive Automotive VIP Feature)
  // =========================================================================
  private callEngineOsc: OscillatorNode | null = null;
  private callEngineSub: OscillatorNode | null = null;
  private callEngineGain: GainNode | null = null;
  private callEngineFilter: BiquadFilterNode | null = null;

  public startCallEngineAmbiance(volume = 0.04, engineType: 'amg_v8' | 'twinturbo' | 'supercharged' = 'amg_v8') {
    try {
      this.stopCallEngineAmbiance();
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      this.callEngineGain = this.ctx.createGain();
      this.callEngineGain.gain.setValueAtTime(0.001, now);
      this.callEngineGain.gain.exponentialRampToValueAtTime(volume, now + 0.5);

      this.callEngineFilter = this.ctx.createBiquadFilter();
      this.callEngineFilter.type = 'lowpass';
      const cutoff = engineType === 'supercharged' ? 140 : 100;
      this.callEngineFilter.frequency.setValueAtTime(cutoff, now);
      this.callEngineFilter.Q.setValueAtTime(2.5, now);

      this.callEngineOsc = this.ctx.createOscillator();
      this.callEngineOsc.type = 'sawtooth';
      const baseFreq = engineType === 'amg_v8' ? 38 : engineType === 'twinturbo' ? 44 : 52;
      this.callEngineOsc.frequency.setValueAtTime(baseFreq, now);

      this.callEngineSub = this.ctx.createOscillator();
      this.callEngineSub.type = 'sine';
      this.callEngineSub.frequency.setValueAtTime(baseFreq * 0.55, now);

      this.callEngineOsc.connect(this.callEngineFilter);
      this.callEngineSub.connect(this.callEngineFilter);
      this.callEngineFilter.connect(this.callEngineGain);
      this.callEngineGain.connect(this.getMasterBus());

      this.callEngineOsc.start(now);
      this.callEngineSub.start(now);
    } catch {
      // Audio safety
    }
  }

  public stopCallEngineAmbiance() {
    if (this.callEngineOsc) {
      try { this.callEngineOsc.disconnect(); } catch {}
      try { this.callEngineOsc.stop(0); } catch {}
      this.callEngineOsc = null;
    }
    if (this.callEngineSub) {
      try { this.callEngineSub.disconnect(); } catch {}
      try { this.callEngineSub.stop(0); } catch {}
      this.callEngineSub = null;
    }
    if (this.callEngineFilter) {
      try { this.callEngineFilter.disconnect(); } catch {}
      this.callEngineFilter = null;
    }
    if (this.callEngineGain) {
      try {
        this.callEngineGain.gain.cancelScheduledValues(0);
        this.callEngineGain.gain.setValueAtTime(0, 0);
        this.callEngineGain.disconnect();
      } catch {}
      this.callEngineGain = null;
    }
  }

  // Phone call outgoing ring tone
  public playCallRingTone() {
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(440, now);
      osc2.frequency.setValueAtTime(480, now);

      gain.gain.setValueAtTime(0.08, now);
      gain.gain.setValueAtTime(0.08, now + 0.8);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(this.getMasterBus());

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.9);
      osc2.stop(now + 0.9);
    } catch {}
  }

  // Phone call disconnect sound
  public playCallEndSound() {
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.setValueAtTime(440, now + 0.12);
      osc.frequency.setValueAtTime(360, now + 0.24);

      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

      osc.connect(gain);
      gain.connect(this.getMasterBus());

      osc.start(now);
      osc.stop(now + 0.4);
    } catch {}
  }

  // Quick helper to play engine rev for any brand
  public playEngineRevSound(brand = 'amg_v8') {
    if (brand.includes('porsche')) {
      this.playPorscheFlat6Exhaust(2.4);
    } else if (brand.includes('bmw')) {
      this.playBmwMExhaust(2.4);
    } else if (brand.includes('toyota')) {
      this.playToyotaShasExhaust(2.5);
    } else if (brand.includes('volkswagen')) {
      this.playVolkswagenGolfRExhaust(2.4);
    } else {
      this.playMercedesAmgExhaust(2.5);
    }
  }

  // Quick helper to stop engine sounds immediately
  public stopEngineSound() {
    this.stopAllAudioImmediate();
  }
}

export const audioService = new AudioService();
