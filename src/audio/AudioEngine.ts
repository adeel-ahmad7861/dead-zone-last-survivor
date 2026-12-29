import type { PickupType, PlayerSettings, WeaponId } from '../types/contracts';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export type ReloadStage = 'mag_out' | 'mag_in' | 'rack' | 'full';
export type UiClickVariant = 'confirm' | 'back' | 'error' | 'upgrade';

/**
 * Rich procedural WebAudio API sound engine for Dead Zone: Last Survivor.
 * Zero external audio file dependencies — synthesizes layered realistic weapon ballistics,
 * mechanical reloads, 3D stereo-panned zombie vocalizations, exploder alarms, sub-bass blasts,
 * low-HP heartbeat, tactical UI clicks, and dynamic dark-military ambient drone + combat pulse.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private musicVolume = 0.65;
  private sfxVolume = 0.85;
  private userMuted = false;
  private sdkMuted = false;
  private unlocked = false;
  private gestureBound = false;

  // Dynamic ambient synth & combat percussion state
  private ambientRunning = false;
  private combatIntensity = 0; // 0..1
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;
  private pulseTimerId: ReturnType<typeof setInterval> | null = null;
  private pulseStep = 0;

  // Low-HP heartbeat loop
  private heartbeatTimerId: ReturnType<typeof setInterval> | null = null;

  constructor(initialSettings?: Partial<PlayerSettings>) {
    if (initialSettings) {
      this.applySettings(initialSettings);
    }
  }

  private getAudioContextConstructor(): typeof AudioContext | null {
    if (typeof window === 'undefined') return null;
    const win = window as Window &
      typeof globalThis & {
        webkitAudioContext?: typeof AudioContext;
      };
    return win.AudioContext ?? win.webkitAudioContext ?? null;
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx = this.getAudioContextConstructor();
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      const music = ctx.createGain();
      const sfx = ctx.createGain();

      master.gain.value = this.isEffectivelyMuted() ? 0 : 1;
      music.gain.value = this.musicVolume;
      sfx.gain.value = this.sfxVolume;

      music.connect(master);
      sfx.connect(master);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.musicGain = music;
      this.sfxGain = sfx;
      this.noiseBuffer = this.buildWhiteNoiseBuffer(ctx, 1.5);
      return ctx;
    } catch {
      return null;
    }
  }

  private buildWhiteNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /**
   * Bind automatic one-time browser user-gesture listeners to unlock WebAudio cleanly.
   */
  public bindUserGestureUnlock(): void {
    if (this.gestureBound || typeof window === 'undefined') return;
    this.gestureBound = true;

    const handler = () => {
      void this.unlock();
      if (this.unlocked) {
        window.removeEventListener('pointerdown', handler);
        window.removeEventListener('keydown', handler);
        window.removeEventListener('touchstart', handler);
      }
    };

    window.addEventListener('pointerdown', handler, { passive: true });
    window.addEventListener('keydown', handler, { passive: true });
    window.addEventListener('touchstart', handler, { passive: true });
  }

  /**
   * Unlock / resume AudioContext after a user interaction.
   */
  public async unlock(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      this.unlocked = ctx.state === 'running';
      this.syncGains();
      return this.unlocked;
    } catch {
      return false;
    }
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public isEffectivelyMuted(): boolean {
    return this.userMuted || this.sdkMuted;
  }

  public applySettings(settings: Partial<PlayerSettings>): void {
    if (typeof settings.musicVolume === 'number' && Number.isFinite(settings.musicVolume)) {
      this.musicVolume = Math.max(0, Math.min(1, settings.musicVolume));
    }
    if (typeof settings.sfxVolume === 'number' && Number.isFinite(settings.sfxVolume)) {
      this.sfxVolume = Math.max(0, Math.min(1, settings.sfxVolume));
    }
    if (typeof settings.muted === 'boolean') {
      this.userMuted = settings.muted;
    }
    this.syncGains();
  }

  public setMusicVolume(volume: number): void {
    this.musicVolume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.65));
    this.syncGains();
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public setSfxVolume(volume: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.85));
    this.syncGains();
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public setUserMuted(muted: boolean): void {
    this.userMuted = muted;
    this.syncGains();
  }

  /**
   * CrazyGames SDK mute override (e.g. during video ads or platform mute setting).
   */
  public setSdkMuted(muted: boolean): void {
    this.sdkMuted = muted;
    this.syncGains();
  }

  private syncGains(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const masterTarget = this.isEffectivelyMuted() ? 0 : 1;
    this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.015);
    this.musicGain.gain.setTargetAtTime(this.musicVolume, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.02);
  }

  /**
   * Compute 3D stereo panning (-1..1) and distance attenuation (0..1),
   * returning an input AudioNode routed into `sfxGain` (or null if out of earshot).
   */
  public createSpatialSfxBus(
    sourcePos?: Vec3Like,
    listenerPos?: Vec3Like,
    listenerRight?: Vec3Like,
    maxDistance = 48,
  ): AudioNode | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return null;

    if (!sourcePos || !listenerPos) {
      return this.sfxGain;
    }

    const dx = sourcePos.x - listenerPos.x;
    const dy = sourcePos.y - listenerPos.y;
    const dz = sourcePos.z - listenerPos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist >= maxDistance) return null;

    const attenuation = Math.pow(1 - dist / maxDistance, 1.45);
    const distGain = ctx.createGain();
    distGain.gain.value = Math.max(0.03, Math.min(1, attenuation));

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      let pan = 0;
      if (dist > 0.05) {
        const rx = listenerRight?.x ?? 1;
        const rz = listenerRight?.z ?? 0;
        const dot = (dx * rx + dz * rz) / dist;
        pan = Math.max(-0.92, Math.min(0.92, dot));
      }
      panner.pan.value = pan;
      distGain.connect(panner);
      panner.connect(this.sfxGain);
    } else {
      distGain.connect(this.sfxGain);
    }

    return distGain;
  }

  private playNoiseBurst(
    dest: AudioNode,
    startTime: number,
    durationSec: number,
    filterType: BiquadFilterType,
    freqHz: number,
    q: number,
    peakGain: number,
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqHz, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    src.connect(filter);
    filter.connect(env);
    env.connect(dest);

    src.start(startTime);
    src.stop(startTime + durationSec + 0.02);
  }

  private playToneSweep(
    dest: AudioNode,
    startTime: number,
    durationSec: number,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    peakGain: number,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(15, startFreq), startTime);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(15, endFreq),
      startTime + durationSec,
    );

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(peakGain, startTime);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(env);
    env.connect(dest);

    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
  }

  // ============================================================================
  // 5 Layered Realistic Weapon Gunshots & Reloads
  // ============================================================================

  public playWeaponFire(
    weaponId: WeaponId,
    sourcePos?: Vec3Like,
    listenerPos?: Vec3Like,
    listenerRight?: Vec3Like,
  ): void {
    if (this.isEffectivelyMuted()) return;
    const bus = this.createSpatialSfxBus(sourcePos, listenerPos, listenerRight, 65);
    if (!bus || !this.ctx) return;

    const t = this.ctx.currentTime;
    const jitter = 0.96 + Math.random() * 0.08;

    switch (weaponId) {
      case 'pistol': {
        // Sub punch + sharp crack + slide click
        this.playToneSweep(bus, t, 0.09, 'sine', 175 * jitter, 46, 0.48);
        this.playNoiseBurst(bus, t, 0.11, 'bandpass', 1850 * jitter, 1.1, 0.42);
        this.playToneSweep(bus, t + 0.015, 0.03, 'triangle', 3400, 1900, 0.14);
        break;
      }
      case 'rifle': {
        // Carbine chest thump + supersonic crack + bolt clack
        this.playToneSweep(bus, t, 0.1, 'triangle', 205 * jitter, 52, 0.52);
        this.playNoiseBurst(bus, t, 0.13, 'highpass', 1200 * jitter, 0.8, 0.46);
        this.playToneSweep(bus, t + 0.012, 0.025, 'square', 4100, 2200, 0.09);
        break;
      }
      case 'shotgun': {
        // Devastating 12-gauge sub-boom + wide blast roar + pump echo
        this.playToneSweep(bus, t, 0.24, 'sine', 135 * jitter, 30, 0.78);
        this.playNoiseBurst(bus, t, 0.32, 'lowpass', 2600 * jitter, 0.7, 0.68);
        this.playNoiseBurst(bus, t + 0.02, 0.22, 'bandpass', 850, 0.9, 0.38);
        break;
      }
      case 'sniper': {
        // .50 cal massive punch + razor supersonic whip + street canyon echo tail
        this.playToneSweep(bus, t, 0.28, 'sine', 230 * jitter, 32, 0.82);
        this.playNoiseBurst(bus, t, 0.18, 'highpass', 2400 * jitter, 1.2, 0.65);
        this.playNoiseBurst(bus, t + 0.12, 0.26, 'bandpass', 1100, 1.0, 0.22);
        this.playNoiseBurst(bus, t + 0.25, 0.32, 'lowpass', 750, 0.8, 0.12);
        break;
      }
      case 'heavy': {
        // XM-90 Plasma/Rotary Explosive Cannon roar
        this.playToneSweep(bus, t, 0.2, 'sawtooth', 540 * jitter, 95, 0.42);
        this.playToneSweep(bus, t, 0.18, 'sine', 155 * jitter, 38, 0.64);
        this.playNoiseBurst(bus, t, 0.19, 'bandpass', 1500 * jitter, 1.4, 0.48);
        break;
      }
    }
  }

  public playGunshot(
    weaponId: WeaponId,
    sourcePos?: Vec3Like,
    listenerPos?: Vec3Like,
    listenerRight?: Vec3Like,
  ): void {
    this.playWeaponFire(weaponId, sourcePos, listenerPos, listenerRight);
  }

  public playReload(stage: ReloadStage = 'full', durationSec = 1.4): void {
    if (this.isEffectivelyMuted()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const bus = this.sfxGain;
    const t = ctx.currentTime;

    const triggerMagOut = (at: number) => {
      this.playToneSweep(bus, at, 0.06, 'triangle', 920, 420, 0.2);
      this.playNoiseBurst(bus, at, 0.05, 'bandpass', 2400, 2.0, 0.16);
    };

    const triggerMagIn = (at: number) => {
      this.playToneSweep(bus, at, 0.05, 'sine', 180, 95, 0.28);
      this.playToneSweep(bus, at + 0.02, 0.035, 'square', 1900, 2600, 0.12);
    };

    const triggerRack = (at: number) => {
      this.playNoiseBurst(bus, at, 0.04, 'highpass', 2800, 1.5, 0.2);
      this.playToneSweep(bus, at + 0.055, 0.04, 'triangle', 2600, 1500, 0.18);
    };

    if (stage === 'mag_out') {
      triggerMagOut(t);
    } else if (stage === 'mag_in') {
      triggerMagIn(t);
    } else if (stage === 'rack') {
      triggerRack(t);
    } else {
      const clampedDur = Math.max(0.4, durationSec);
      triggerMagOut(t + 0.04);
      triggerMagIn(t + clampedDur * 0.52);
      triggerRack(t + clampedDur * 0.82);
    }
  }

  // ============================================================================
  // Movement, Zombie Archetypes, Explosions & Combat Feedback
  // ============================================================================

  public playFootstep(sprinting = false): void {
    if (this.isEffectivelyMuted()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;
    const gain = sprinting ? 0.18 : 0.11;
    const pitch = (sprinting ? 1.12 : 0.95) * (0.92 + Math.random() * 0.16);

    this.playToneSweep(this.sfxGain, t, 0.055, 'sine', 120 * pitch, 48, gain);
    this.playNoiseBurst(this.sfxGain, t, 0.05, 'bandpass', 1100 * pitch, 1.4, gain * 0.7);
  }

  public playZombieGroan(
    sourcePos?: Vec3Like,
    listenerPos?: Vec3Like,
    listenerRight?: Vec3Like,
  ): void {
    if (this.isEffectivelyMuted()) return;
    const bus = this.createSpatialSfxBus(sourcePos, listenerPos, listenerRight, 38);
    if (!bus || !this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 85 + Math.random() * 30;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.linearRampToValueAtTime(base * 0.76, t + 0.48);

    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(420, t);
    formant.Q.setValueAtTime(3.2, t);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.22, t + 0.08);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);

    osc.connect(formant);
    formant.connect(env);
    env.connect(bus);
    osc.start(t);
    osc.stop(t + 0.55);
  }

  public playRunnerScreech(
    sourcePos?: Vec3Like,
    listenerPos?: Vec3Like,
    listenerRight?: Vec3Like,
  ): void {
    if (this.isEffectivelyMuted()) return;
    const bus = this.createSpatialSfxBus(sourcePos, listenerPos, listenerRight, 42);
    if (!bus || !this.ctx) return;
    const t = this.ctx.currentTime;

    this.playToneSweep(bus, t, 0.28, 'sawtooth', 680, 1180, 0.22);
    this.playNoiseBurst(bus, t, 0.26, 'bandpass', 2200, 2.5, 0.2);
  }

  public playTankThud(
    sourcePos?: Vec3Like,
    listenerPos?: Vec3Like,
    listenerRight?: Vec3Like,
  ): void {
    if (this.isEffectivelyMuted()) return;
    const bus = this.createSpatialSfxBus(sourcePos, listenerPos, listenerRight, 50);
    if (!bus || !this.ctx) return;
    const t = this.ctx.currentTime;

    this.playToneSweep(bus, t, 0.34, 'sine', 82, 24, 0.65);
    this.playNoiseBurst(bus, t, 0.24, 'lowpass', 420, 0.9, 0.42);
  }

  public playExploderBeep(
    urgency = 0.5,
    sourcePos?: Vec3Like,
    listenerPos?: Vec3Like,
    listenerRight?: Vec3Like,
  ): void {
    if (this.isEffectivelyMuted()) return;
    const bus = this.createSpatialSfxBus(sourcePos, listenerPos, listenerRight, 40);
    if (!bus || !this.ctx) return;
    const t = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, urgency));
    const freq = 1050 + clamped * 950;

    this.playToneSweep(bus, t, 0.075, 'square', freq, freq * 1.08, 0.2);
    this.playNoiseBurst(bus, t, 0.09, 'highpass', 3600, 1.8, 0.09 + clamped * 0.08);
  }

  public playExplosion(
    intensity = 1.0,
    sourcePos?: Vec3Like,
    listenerPos?: Vec3Like,
    listenerRight?: Vec3Like,
  ): void {
    if (this.isEffectivelyMuted()) return;
    const bus = this.createSpatialSfxBus(sourcePos, listenerPos, listenerRight, 75);
    if (!bus || !this.ctx) return;
    const t = this.ctx.currentTime;
    const scale = Math.max(0.3, Math.min(1.5, intensity));

    // Sub-bass shockwave + fiery mid roar + debris tail
    this.playToneSweep(bus, t, 0.72, 'sine', 105, 20, 0.85 * scale);
    this.playNoiseBurst(bus, t, 0.65, 'lowpass', 1100, 0.7, 0.75 * scale);
    this.playNoiseBurst(bus, t + 0.06, 0.8, 'bandpass', 480, 0.8, 0.45 * scale);
  }

  public playBossRoar(
    sourcePos?: Vec3Like,
    listenerPos?: Vec3Like,
    listenerRight?: Vec3Like,
  ): void {
    if (this.isEffectivelyMuted()) return;
    const bus = this.createSpatialSfxBus(sourcePos, listenerPos, listenerRight, 80);
    if (!bus || !this.ctx) return;
    const t = this.ctx.currentTime;

    this.playToneSweep(bus, t, 0.9, 'sawtooth', 145, 52, 0.48);
    this.playToneSweep(bus, t + 0.02, 0.9, 'triangle', 74, 34, 0.55);
    this.playNoiseBurst(bus, t, 0.85, 'bandpass', 560, 1.8, 0.36);
  }

  public playPlayerHurt(): void {
    if (this.isEffectivelyMuted()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;

    this.playToneSweep(this.sfxGain, t, 0.18, 'sine', 140, 42, 0.55);
    this.playNoiseBurst(this.sfxGain, t, 0.14, 'bandpass', 900, 1.2, 0.36);
  }

  public playLowHpHeartbeat(): void {
    if (this.isEffectivelyMuted()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;

    // Lub-dub sub-pulse
    this.playToneSweep(this.sfxGain, t, 0.11, 'sine', 64, 34, 0.42);
    this.playToneSweep(this.sfxGain, t + 0.16, 0.13, 'sine', 54, 28, 0.34);
  }

  public setLowHealthLoop(active: boolean): void {
    if (active) {
      if (this.heartbeatTimerId !== null) return;
      this.playLowHpHeartbeat();
      this.heartbeatTimerId = setInterval(() => {
        this.playLowHpHeartbeat();
      }, 920);
    } else if (this.heartbeatTimerId !== null) {
      clearInterval(this.heartbeatTimerId);
      this.heartbeatTimerId = null;
    }
  }

  public playHeadshotPing(): void {
    if (this.isEffectivelyMuted()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;

    this.playToneSweep(this.sfxGain, t, 0.14, 'sine', 2180, 2120, 0.32);
    this.playToneSweep(this.sfxGain, t + 0.015, 0.18, 'triangle', 3260, 3180, 0.22);
  }

  public playHitMarker(): void {
    if (this.isEffectivelyMuted()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    this.playToneSweep(this.sfxGain, ctx.currentTime, 0.028, 'triangle', 1550, 1100, 0.18);
  }

  public playPickup(type: PickupType = 'ammo'): void {
    if (this.isEffectivelyMuted()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;

    if (type === 'health' || type === 'armor') {
      this.playToneSweep(this.sfxGain, t, 0.09, 'sine', 580, 880, 0.24);
      this.playToneSweep(this.sfxGain, t + 0.07, 0.12, 'sine', 880, 1180, 0.22);
    } else if (type === 'credits') {
      this.playToneSweep(this.sfxGain, t, 0.08, 'triangle', 1320, 1760, 0.22);
      this.playToneSweep(this.sfxGain, t + 0.06, 0.11, 'sine', 1760, 2240, 0.2);
    } else {
      // Ammo mechanical latch
      this.playToneSweep(this.sfxGain, t, 0.05, 'triangle', 900, 1450, 0.22);
      this.playNoiseBurst(this.sfxGain, t + 0.03, 0.04, 'highpass', 2500, 1.5, 0.15);
    }
  }

  public playWaveHorn(isBossWave = false): void {
    if (this.isEffectivelyMuted()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;

    const root = isBossWave ? 73.42 : 110.0; // Low D2 for boss, A2 for wave
    const second = isBossWave ? 77.78 : 164.81; // Minor 2nd dread vs tactical 5th

    const playBrassVoice = (freq: number, gainPeak: number) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * 0.97, t);
      osc.frequency.linearRampToValueAtTime(freq, t + 0.25);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(260, t);
      filter.frequency.linearRampToValueAtTime(920, t + 0.45);
      filter.frequency.exponentialRampToValueAtTime(220, t + 1.5);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(gainPeak, t + 0.3);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 1.55);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.sfxGain as GainNode);
      osc.start(t);
      osc.stop(t + 1.6);
    };

    playBrassVoice(root, 0.32);
    playBrassVoice(second, 0.24);
  }

  // ============================================================================
  // Tactical UI Feedback
  // ============================================================================

  public playUiHover(): void {
    if (this.isEffectivelyMuted()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    this.playToneSweep(this.sfxGain, ctx.currentTime, 0.02, 'sine', 1850, 2100, 0.07);
  }

  public playUiClick(variant: UiClickVariant = 'confirm'): void {
    if (this.isEffectivelyMuted()) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime;

    switch (variant) {
      case 'confirm':
        this.playToneSweep(this.sfxGain, t, 0.055, 'triangle', 740, 1120, 0.18);
        break;
      case 'back':
        this.playToneSweep(this.sfxGain, t, 0.055, 'triangle', 880, 560, 0.16);
        break;
      case 'error':
        this.playToneSweep(this.sfxGain, t, 0.09, 'sawtooth', 240, 175, 0.18);
        break;
      case 'upgrade':
        this.playToneSweep(this.sfxGain, t, 0.06, 'triangle', 660, 990, 0.2);
        this.playToneSweep(this.sfxGain, t + 0.055, 0.09, 'sine', 990, 1480, 0.22);
        break;
    }
  }

  // ============================================================================
  // Dynamic Procedural Dark-Military Ambient Synth Drone + Combat Pulse
  // ============================================================================

  public startAmbientMusic(): void {
    if (this.ambientRunning) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;

    try {
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const droneGain = ctx.createGain();

      oscA.type = 'sawtooth';
      oscA.frequency.value = 55.0; // A1 dark military root
      oscB.type = 'triangle';
      oscB.frequency.value = 55.35; // Slow beating detune

      filter.type = 'lowpass';
      filter.frequency.value = 190;
      filter.Q.value = 2.0;

      droneGain.gain.value = 0.16;

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(droneGain);
      droneGain.connect(this.musicGain);

      oscA.start();
      oscB.start();

      this.droneOscA = oscA;
      this.droneOscB = oscB;
      this.droneFilter = filter;
      this.droneGain = droneGain;
      this.ambientRunning = true;
      this.pulseStep = 0;

      // 116 BPM sixteenth/eighth tactical pulse scheduler
      this.pulseTimerId = setInterval(() => {
        this.triggerCombatPulseStep();
      }, 260);
    } catch {
      this.ambientRunning = false;
    }
  }

  public setCombatIntensity(intensity: number): void {
    this.combatIntensity = Math.max(0, Math.min(1, Number.isFinite(intensity) ? intensity : 0));
    if (this.ctx && this.droneFilter) {
      const cutoff = 180 + this.combatIntensity * 260;
      this.droneFilter.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.25);
    }
  }

  private triggerCombatPulseStep(): void {
    if (!this.ambientRunning || !this.ctx || !this.musicGain || this.isEffectivelyMuted()) {
      return;
    }
    if (this.ctx.state !== 'running') return;

    const step = this.pulseStep++ % 8;
    const t = this.ctx.currentTime;

    // Subtle heartbeat-like industrial sub pulse even at low intensity, driving harder in combat
    if (step === 0 || (this.combatIntensity > 0.35 && step === 3) || (this.combatIntensity > 0.7 && step === 6)) {
      const kickGain = 0.08 + this.combatIntensity * 0.18;
      this.playToneSweep(this.musicGain, t, 0.14, 'sine', 78, 34, kickGain);
    }

    if (this.combatIntensity > 0.25 && step % 2 === 1) {
      const tickGain = 0.03 + this.combatIntensity * 0.07;
      this.playNoiseBurst(this.musicGain, t, 0.035, 'bandpass', 2600, 3.0, tickGain);
    }
  }

  public stopAmbientMusic(): void {
    if (this.pulseTimerId !== null) {
      clearInterval(this.pulseTimerId);
      this.pulseTimerId = null;
    }
    try {
      this.droneOscA?.stop();
      this.droneOscB?.stop();
      this.droneOscA?.disconnect();
      this.droneOscB?.disconnect();
      this.droneFilter?.disconnect();
      this.droneGain?.disconnect();
    } catch {
      // Ignore already stopped nodes
    }
    this.droneOscA = null;
    this.droneOscB = null;
    this.droneFilter = null;
    this.droneGain = null;
    this.ambientRunning = false;
  }

  // --- Mission ambient bed (looped filtered noise + optional drone) ---
  private bedNodes: AudioNode[] = [];
  private bedSources: AudioScheduledSourceNode[] = [];

  public setAmbientBed(
    cfg: { freq: number; q: number; gain: number; lfoHz: number; droneHz?: number } | null,
  ): void {
    this.stopAmbientBed();
    const ctx = this.ensureContext();
    if (!cfg || !ctx || !this.noiseBuffer || !this.sfxGain) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = cfg.freq;
      filter.Q.value = cfg.q;
      const g = ctx.createGain();
      g.gain.value = cfg.gain;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = cfg.lfoHz;
      const lfoAmt = ctx.createGain();
      lfoAmt.gain.value = cfg.gain * 0.6;
      lfo.connect(lfoAmt);
      lfoAmt.connect(g.gain);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      src.start();
      lfo.start();
      this.bedSources.push(src, lfo);
      this.bedNodes.push(filter, g, lfoAmt);
      if (cfg.droneHz) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = cfg.droneHz;
        const dg = ctx.createGain();
        dg.gain.value = cfg.gain * 0.5;
        osc.connect(dg);
        dg.connect(this.sfxGain);
        osc.start();
        this.bedSources.push(osc);
        this.bedNodes.push(dg);
      }
    } catch {
      // audio optional
    }
  }

  public stopAmbientBed(): void {
    for (const s of this.bedSources) {
      try {
        s.stop();
        s.disconnect();
      } catch {
        // already stopped
      }
    }
    for (const n of this.bedNodes) n.disconnect();
    this.bedSources = [];
    this.bedNodes = [];
  }

  public playThunder(): void {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer || !this.sfxGain) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 220;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.9, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 2.5);
  }

  public dispose(): void {
    this.stopAmbientMusic();
    this.stopAmbientBed();
    this.setLowHealthLoop(false);
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
