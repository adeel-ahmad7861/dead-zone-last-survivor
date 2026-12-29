import type { EventBus } from '../core/EventBus';
import type { GameEventMap } from '../types/contracts';

export type CrazyAdType = 'midroll' | 'rewarded';

export interface CrazyAdError {
  code?: string;
  message?: string;
}

export interface CrazyAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: CrazyAdError) => void;
}

export interface CrazyGamesSettings {
  muteAudio?: boolean;
  disableChat?: boolean;
}

export interface CrazyGamesSDKInstance {
  environment?: 'local' | 'crazygames' | 'disabled' | string;
  init: () => Promise<void>;
  game: {
    loadingStart: () => void;
    loadingStop: () => void;
    gameplayStart: () => void;
    gameplayStop: () => void;
    happytime: () => void;
    settings?: CrazyGamesSettings;
    addSettingsChangeListener?: (
      listener: (settings: CrazyGamesSettings) => void,
    ) => void;
    removeSettingsChangeListener?: (
      listener: (settings: CrazyGamesSettings) => void,
    ) => void;
  };
  ad: {
    requestAd: (
      adType: CrazyAdType,
      callbacks: {
        adStarted?: () => void;
        adFinished?: () => void;
        adError?: (error: CrazyAdError) => void;
      },
    ) => void;
    hasAdblock?: () => Promise<boolean>;
  };
  data?: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
    removeItem: (key: string) => void;
    clear: () => void;
  };
}

declare global {
  interface Window {
    CrazyGames?: {
      SDK?: CrazyGamesSDKInstance;
    };
  }
}

export interface CrazyGamesManagerOptions {
  eventBus?: EventBus<GameEventMap>;
  midrollCooldownMs?: number;
  nowFn?: () => number;
}

export interface GameplayLifecycleHooks {
  onPause?: () => void;
  onResume?: () => void;
  onMuteChange?: (muted: boolean) => void;
  isCombatActive?: () => boolean;
}

/**
 * Official CrazyGames HTML5 SDK v3 wrapper.
 * Provides 100% safe no-throw offline/local fallback, midroll cooldown enforcement,
 * combat-safe ad guarding, automatic gameplay pause/resume & mute synchronization,
 * and CrazyGames Data module persistence helpers.
 */
export class CrazyGamesManager {
  private readonly eventBus?: EventBus<GameEventMap>;
  private readonly midrollCooldownMs: number;
  private readonly nowFn: () => number;

  private initialized = false;
  private sdkAvailable = false;
  private gameplayActive = false;
  private adPlaying = false;
  private platformMuted = false;
  private effectiveMuted = false;
  private lastMidrollTimestamp = -Infinity;

  private hooks: GameplayLifecycleHooks = {};
  private readonly muteListeners = new Set<(muted: boolean) => void>();
  private settingsListenerBound?: (settings: CrazyGamesSettings) => void;

  constructor(options: CrazyGamesManagerOptions = {}) {
    this.eventBus = options.eventBus;
    this.midrollCooldownMs = options.midrollCooldownMs ?? 90_000;
    this.nowFn = options.nowFn ?? (() => Date.now());
  }

  private getSdk(): CrazyGamesSDKInstance | null {
    if (typeof window === 'undefined') return null;
    return window.CrazyGames?.SDK ?? null;
  }

  /**
   * Initialize the official CrazyGames SDK v3 safely.
   * Never throws if offline, blocked, or running outside CrazyGames.
   */
  public async init(): Promise<boolean> {
    if (this.initialized) {
      return this.sdkAvailable;
    }

    const sdk = this.getSdk();
    if (!sdk || typeof sdk.init !== 'function') {
      this.initialized = true;
      this.sdkAvailable = false;
      return false;
    }

    try {
      await sdk.init();
      const env = sdk.environment;
      if (env === 'disabled') {
        this.initialized = true;
        this.sdkAvailable = false;
        return false;
      }

      this.initialized = true;
      this.sdkAvailable = true;

      if (sdk.game?.settings && typeof sdk.game.settings.muteAudio === 'boolean') {
        this.platformMuted = sdk.game.settings.muteAudio;
        this.applyEffectiveMute(this.platformMuted || this.adPlaying);
      }

      if (typeof sdk.game?.addSettingsChangeListener === 'function') {
        this.settingsListenerBound = (newSettings: CrazyGamesSettings) => {
          if (typeof newSettings?.muteAudio === 'boolean') {
            this.platformMuted = newSettings.muteAudio;
            this.applyEffectiveMute(this.platformMuted || this.adPlaying);
          }
        };
        sdk.game.addSettingsChangeListener(this.settingsListenerBound);
      }

      return true;
    } catch {
      this.initialized = true;
      this.sdkAvailable = false;
      return false;
    }
  }

  public setGameplayHooks(hooks: GameplayLifecycleHooks): void {
    this.hooks = { ...this.hooks, ...hooks };
  }

  public onMuteChange(listener: (muted: boolean) => void): () => void {
    this.muteListeners.add(listener);
    return () => {
      this.muteListeners.delete(listener);
    };
  }

  private applyEffectiveMute(muted: boolean): void {
    if (this.effectiveMuted === muted) return;
    this.effectiveMuted = muted;
    this.hooks.onMuteChange?.(muted);
    for (const listener of this.muteListeners) {
      try {
        listener(muted);
      } catch {
        // Ignore individual listener faults
      }
    }
    this.eventBus?.emit('sdk:mute_changed', { muted });
  }

  public isInitialized(): boolean {
    return this.initialized;
  }

  public isAvailable(): boolean {
    return this.sdkAvailable && this.getSdk() !== null;
  }

  public isMuted(): boolean {
    return this.effectiveMuted;
  }

  public isAdPlaying(): boolean {
    return this.adPlaying;
  }

  public isGameplayActive(): boolean {
    return this.gameplayActive;
  }

  public loadingStart(): void {
    if (!this.isAvailable()) return;
    try {
      this.getSdk()?.game?.loadingStart?.();
    } catch {
      // Safe no-op on SDK failure
    }
  }

  public loadingStop(): void {
    if (!this.isAvailable()) return;
    try {
      this.getSdk()?.game?.loadingStop?.();
    } catch {
      // Safe no-op on SDK failure
    }
  }

  public gameplayStart(): void {
    if (this.adPlaying || this.gameplayActive) return;
    this.gameplayActive = true;
    if (!this.isAvailable()) return;
    try {
      this.getSdk()?.game?.gameplayStart?.();
    } catch {
      // Safe no-op
    }
  }

  public gameplayStop(): void {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    if (!this.isAvailable()) return;
    try {
      this.getSdk()?.game?.gameplayStop?.();
    } catch {
      // Safe no-op
    }
  }

  public happytime(): void {
    if (!this.isAvailable()) return;
    try {
      this.getSdk()?.game?.happytime?.();
    } catch {
      // Safe no-op
    }
  }

  /**
   * Request a 'midroll' or 'rewarded' video ad.
   * - Never interrupts active combat (`isCombatActive()` check blocks midroll ads).
   * - Enforces midroll cooldowns so players are never spammed.
   * - Safely stops gameplay & mutes audio on `adStarted`, restoring state on finish/error.
   * - Never fakes rewarded ad success when the SDK is unavailable/offline.
   */
  public requestAd(
    adType: CrazyAdType,
    callbacks: CrazyAdCallbacks = {},
  ): Promise<boolean> {
    if (this.adPlaying) {
      const err: CrazyAdError = {
        code: 'ad_in_progress',
        message: 'An ad is already playing.',
      };
      callbacks.adError?.(err);
      return Promise.resolve(false);
    }

    // Never allow an ad during active live combat
    if (this.hooks.isCombatActive?.() === true) {
      const err: CrazyAdError = {
        code: 'combat_active',
        message: 'Ads are blocked during active combat.',
      };
      callbacks.adError?.(err);
      return Promise.resolve(false);
    }

    const now = this.nowFn();
    if (
      adType === 'midroll' &&
      now - this.lastMidrollTimestamp < this.midrollCooldownMs
    ) {
      const err: CrazyAdError = {
        code: 'ad_cooldown',
        message: 'Midroll ad cooldown active.',
      };
      callbacks.adError?.(err);
      return Promise.resolve(false);
    }

    const sdk = this.getSdk();
    if (!this.isAvailable() || !sdk?.ad || typeof sdk.ad.requestAd !== 'function') {
      const err: CrazyAdError = {
        code: 'sdk_unavailable',
        message: 'CrazyGames SDK ad module is unavailable.',
      };
      callbacks.adError?.(err);
      return Promise.resolve(false);
    }

    return new Promise<boolean>((resolve) => {
      let wasGameplayRunningBeforeAd = false;
      let settled = false;

      const restoreState = () => {
        this.adPlaying = false;
        this.applyEffectiveMute(this.platformMuted);
        this.hooks.onResume?.();
        if (wasGameplayRunningBeforeAd) {
          this.gameplayStart();
        }
      };

      try {
        sdk.ad.requestAd(adType, {
          adStarted: () => {
            wasGameplayRunningBeforeAd = this.gameplayActive;
            if (this.gameplayActive) {
              this.gameplayStop();
            }
            this.adPlaying = true;
            this.hooks.onPause?.();
            this.applyEffectiveMute(true);
            this.eventBus?.emit('sdk:ad_started', { adType });
            callbacks.adStarted?.();
          },
          adFinished: () => {
            if (settled) return;
            settled = true;
            if (adType === 'midroll') {
              this.lastMidrollTimestamp = this.nowFn();
            }
            restoreState();
            this.eventBus?.emit('sdk:ad_finished', {
              adType,
              rewarded: adType === 'rewarded',
            });
            callbacks.adFinished?.();
            resolve(true);
          },
          adError: (error: CrazyAdError) => {
            if (settled) return;
            settled = true;
            if (this.adPlaying) {
              restoreState();
            }
            this.eventBus?.emit('sdk:ad_finished', {
              adType,
              rewarded: false,
            });
            callbacks.adError?.(error ?? { code: 'ad_error', message: 'Ad failed' });
            resolve(false);
          },
        });
      } catch (e) {
        if (!settled) {
          settled = true;
          if (this.adPlaying) {
            restoreState();
          }
          const err: CrazyAdError = {
            code: 'ad_exception',
            message: e instanceof Error ? e.message : 'Ad request threw error',
          };
          callbacks.adError?.(err);
          resolve(false);
        }
      }
    });
  }

  public requestMidrollAd(callbacks?: CrazyAdCallbacks): Promise<boolean> {
    return this.requestAd('midroll', callbacks);
  }

  public requestRewardedAd(callbacks?: CrazyAdCallbacks): Promise<boolean> {
    return this.requestAd('rewarded', callbacks);
  }

  public dataGetItem(key: string): string | null {
    if (!this.isAvailable()) return null;
    try {
      const val = this.getSdk()?.data?.getItem?.(key);
      return typeof val === 'string' ? val : null;
    } catch {
      return null;
    }
  }

  public dataSetItem(key: string, value: string): boolean {
    if (!this.isAvailable()) return false;
    try {
      const dataModule = this.getSdk()?.data;
      if (!dataModule || typeof dataModule.setItem !== 'function') {
        return false;
      }
      dataModule.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  public dataRemoveItem(key: string): boolean {
    if (!this.isAvailable()) return false;
    try {
      const dataModule = this.getSdk()?.data;
      if (!dataModule || typeof dataModule.removeItem !== 'function') {
        return false;
      }
      dataModule.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }

  public dataClear(): boolean {
    if (!this.isAvailable()) return false;
    try {
      const dataModule = this.getSdk()?.data;
      if (!dataModule || typeof dataModule.clear !== 'function') {
        return false;
      }
      dataModule.clear();
      return true;
    } catch {
      return false;
    }
  }
}
