import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../src/audio/AudioEngine';
import { EventBus } from '../src/core/EventBus';
import { ObjectPool } from '../src/core/ObjectPool';
import {
  ACHIEVEMENT_CATALOG,
  MAX_SUIT_UPGRADE_TIER,
  MAX_WEAPON_UPGRADE_TIER,
  ProgressionManager,
  WEAPON_UNLOCK_COSTS,
} from '../src/progression/ProgressionManager';
import {
  SAVE_STORAGE_KEY,
  SaveManager,
  createDefaultSaveData,
} from '../src/save/SaveManager';
import {
  CrazyGamesManager,
  type CrazyGamesSDKInstance,
  type CrazyGamesSettings,
} from '../src/sdk/CrazyGamesManager';
import {
  ALL_SKIN_IDS,
  ALL_WEAPON_IDS,
  type GameEventMap,
  type SaveData,
} from '../src/types/contracts';

class MemoryStorage implements Storage {
  private readonly map = new Map<string, string>();

  public get length(): number {
    return this.map.size;
  }

  public clear(): void {
    this.map.clear();
  }

  public getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }

  public key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }

  public removeItem(key: string): void {
    this.map.delete(key);
  }

  public setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

describe('Foundation Core: EventBus & ObjectPool', () => {
  it('reuses pooled objects with zero extra allocations and prevents double-release', () => {
    interface Bullet {
      active: boolean;
      x: number;
    }

    const pool = new ObjectPool<Bullet>({
      create: () => ({ active: false, x: 0 }),
      reset: (b) => {
        b.active = false;
        b.x = 0;
      },
      initialSize: 3,
    });

    expect(pool.totalCreated).toBe(3);
    expect(pool.availableCount).toBe(3);
    expect(pool.activeCount).toBe(0);

    const b1 = pool.acquire();
    const b2 = pool.acquire();
    b1.active = true;
    b1.x = 42;
    b2.active = true;

    expect(pool.activeCount).toBe(2);
    expect(pool.availableCount).toBe(1);
    expect(pool.totalCreated).toBe(3);

    // Release b1 and verify reset ran
    expect(pool.release(b1)).toBe(true);
    expect(b1.active).toBe(false);
    expect(b1.x).toBe(0);
    // Duplicate release is ignored safely
    expect(pool.release(b1)).toBe(false);

    // Re-acquiring returns the recycled instance without allocating a 4th object
    const recycled = pool.acquire();
    expect(recycled).toBe(b1);
    expect(pool.totalCreated).toBe(3);

    pool.releaseAll();
    expect(pool.activeCount).toBe(0);
    expect(pool.availableCount).toBe(3);
  });

  it('dispatches typed EventBus events and supports once / unsubscribe safely during emit', () => {
    const bus = new EventBus<GameEventMap>();
    const received: number[] = [];

    const unsub = bus.on('progression:credits_changed', ({ credits }) => {
      received.push(credits);
      unsub();
    });

    let onceCalls = 0;
    bus.once('progression:credits_changed', () => {
      onceCalls++;
    });

    bus.emit('progression:credits_changed', { credits: 250, delta: 250 });
    bus.emit('progression:credits_changed', { credits: 500, delta: 250 });

    expect(received).toEqual([250]);
    expect(onceCalls).toBe(1);
    expect(bus.listenerCount('progression:credits_changed')).toBe(0);
  });
});

describe('SaveManager: Validation, Clamping & Corruption Recovery', () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
  });

  it('persists valid save data and keeps health regeneration disabled by default', () => {
    const manager = new SaveManager({ storage });
    const initial = manager.getData();

    expect(initial.version).toBe(1);
    expect(initial.level).toBe(1);
    expect(initial.unlockedWeapons).toEqual(['pistol']);
    expect(initial.settings.healthRegenEnabled).toBe(false);

    manager.update((draft) => {
      draft.credits = 1400;
      draft.bestSurvivalWave = 8;
      draft.unlockedWeapons.push('rifle');
      draft.equippedWeapon = 'rifle';
    });

    const reloaded = new SaveManager({ storage });
    const loaded = reloaded.getData();
    expect(loaded.credits).toBe(1400);
    expect(loaded.bestSurvivalWave).toBe(8);
    expect(loaded.equippedWeapon).toBe('rifle');
    expect(reloaded.wasRecoveredFromCorruption()).toBe(false);

    const summary = reloaded.getPersonalRecordsSummary();
    expect(summary.isVerifiedLeaderboard).toBe(false);
    expect(summary.bestSurvivalWave).toBe(8);
  });

  it('recovers gracefully from malformed or tampered JSON strings', () => {
    storage.setItem(SAVE_STORAGE_KEY, '{{{not_valid_json!!!');

    const manager = new SaveManager({ storage });
    expect(manager.wasRecoveredFromCorruption()).toBe(true);
    expect(manager.getData()).toEqual(createDefaultSaveData());

    // Also recovers when root schema version is wrong
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify({ version: 99, credits: 999 }));
    const loaded = manager.load();
    expect(manager.wasRecoveredFromCorruption()).toBe(true);
    expect(loaded.credits).toBe(0);
  });

  it('clamps out-of-bounds numerical fields and invalid references safely', () => {
    const tampered = {
      version: 1,
      xp: -500,
      level: 999,
      credits: -120,
      unlockedWeapons: ['pistol', 'laser_sword'],
      equippedWeapon: 'sniper', // Not unlocked!
      weaponUpgrades: {
        pistol: { damage: 99, fireRate: -3, reloadSpeed: 2, magSize: 8 },
      },
      suitUpgrades: {
        maxHealth: 20,
        maxArmor: -2,
        moveSpeed: 3,
        healthRegen: 9,
      },
      unlockedSkins: ['invalid_skin'],
      equippedSkin: 'nightfall', // Not unlocked!
      completedCampaignMissions: [0, 1, 2, 2, 11, -4, 10],
      bestSurvivalWave: -5,
      bestSurvivalScore: 1_500_000_000,
      bestSurvivalTimeSec: -30,
      bestBossRushCleared: 12,
      lifetimeKills: -10,
      lifetimeHeadshots: 45,
      totalRuns: 3,
      dailyMissions: [],
      achievements: [],
      settings: {
        musicVolume: 4.5,
        sfxVolume: -1.0,
        mouseSensitivity: 99,
        graphicsQuality: 'ultra_fake',
        mobileControls: true,
        healthRegenEnabled: 'yes',
      },
    };

    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(tampered));
    const manager = new SaveManager({ storage });
    const clean = manager.getData();

    expect(clean.xp).toBe(0);
    expect(clean.level).toBe(50);
    expect(clean.credits).toBe(0);
    expect(clean.unlockedWeapons).toEqual(['pistol']);
    expect(clean.equippedWeapon).toBe('pistol');
    expect(clean.weaponUpgrades.pistol.damage).toBe(5);
    expect(clean.weaponUpgrades.pistol.fireRate).toBe(0);
    expect(clean.weaponUpgrades.pistol.reloadSpeed).toBe(2);
    expect(clean.weaponUpgrades.pistol.magSize).toBe(5);
    expect(clean.suitUpgrades.maxHealth).toBe(4);
    expect(clean.suitUpgrades.maxArmor).toBe(0);
    expect(clean.suitUpgrades.healthRegen).toBe(4);
    expect(clean.unlockedSkins).toEqual(['spec_ops']);
    expect(clean.equippedSkin).toBe('spec_ops');
    expect(clean.completedCampaignMissions).toEqual([1, 2, 10]);
    expect(clean.bestBossRushCleared).toBe(4);
    expect(clean.settings.musicVolume).toBe(1);
    expect(clean.settings.sfxVolume).toBe(0);
    expect(clean.settings.mouseSensitivity).toBe(3.0);
    expect(clean.settings.graphicsQuality).toBe('high');
    expect(clean.settings.mobileControls).toBe('on');
    expect(clean.settings.healthRegenEnabled).toBe(false);

    // Reset restores factory defaults
    const afterReset = manager.reset();
    expect(afterReset).toEqual(createDefaultSaveData());
  });
});

describe('ProgressionManager: XP, Economy, Weapons, Suit, Skins, Dailies & Achievements', () => {
  let storage: MemoryStorage;
  let bus: EventBus<GameEventMap>;
  let saveManager: SaveManager;
  let progression: ProgressionManager;

  beforeEach(() => {
    storage = new MemoryStorage();
    bus = new EventBus<GameEventMap>();
    saveManager = new SaveManager({ storage, eventBus: bus });
    progression = new ProgressionManager(saveManager, bus, '2026-12-25');
  });

  it('handles XP progression, military ranks, and level-up event emission', () => {
    const levelUps: number[] = [];
    bus.on('progression:level_up', ({ newLevel }) => levelUps.push(newLevel));

    expect(progression.getRankTitle(1)).toBe('Recruit');
    const res = progression.addXp(1000);
    expect(res.leveledUp).toBe(true);
    expect(res.newLevel).toBeGreaterThan(1);
    expect(levelUps).toContain(res.newLevel);

    const xpInfo = progression.getXpProgress();
    expect(xpInfo.level).toBe(res.newLevel);
    expect(xpInfo.progressRatio).toBeGreaterThanOrEqual(0);
    expect(xpInfo.progressRatio).toBeLessThanOrEqual(1);
  });

  it('manages Survival Credits, weapon unlocks, and 5-tier weapon upgrades', () => {
    expect(progression.spendCredits(100)).toBe(false);
    progression.addCredits(10_000);
    expect(progression.getCredits()).toBe(10_000);

    // Cannot equip locked rifle
    expect(progression.equipWeapon('rifle')).toBe(false);
    expect(progression.unlockWeapon('rifle')).toBe(true);
    expect(progression.isWeaponUnlocked('rifle')).toBe(true);
    expect(progression.getCredits()).toBe(10_000 - WEAPON_UNLOCK_COSTS.rifle);
    expect(progression.equipWeapon('rifle')).toBe(true);

    // Upgrade rifle damage through all 5 tiers
    for (let tier = 1; tier <= MAX_WEAPON_UPGRADE_TIER; tier++) {
      expect(progression.upgradeWeapon('rifle', 'damage')).toBe(true);
      expect(progression.getWeaponUpgradeLevel('rifle', 'damage')).toBe(tier);
    }
    // 6th upgrade is blocked
    expect(progression.getWeaponUpgradeCost('rifle', 'damage')).toBeNull();
    expect(progression.upgradeWeapon('rifle', 'damage')).toBe(false);

    const mults = progression.getWeaponMultipliers('rifle');
    expect(mults.damageMultiplier).toBeCloseTo(1.7, 3);

    // Master Armorer achievement should have unlocked at Tier 5!
    const masterArmorer = progression
      .getAchievements()
      .find((a) => a.id === 'master_armorer');
    expect(masterArmorer?.unlocked).toBe(true);
  });

  it('manages 4-tier suit upgrades and all 5 character skins', () => {
    progression.addCredits(15_000);
    progression.addXp(50_000); // Ensure high enough level for all skins

    for (let tier = 1; tier <= MAX_SUIT_UPGRADE_TIER; tier++) {
      expect(progression.upgradeSuit('maxHealth')).toBe(true);
      expect(progression.upgradeSuit('maxArmor')).toBe(true);
    }
    expect(progression.upgradeSuit('maxHealth')).toBe(false);

    const suitStats = progression.getSuitStats();
    expect(suitStats.maxHealth).toBe(200);
    expect(suitStats.maxArmor).toBe(150);

    const skins = progression.getSkinDefinitions();
    expect(skins).toHaveLength(5);
    for (const skinId of ALL_SKIN_IDS) {
      expect(progression.unlockSkin(skinId)).toBe(true);
      expect(progression.equipSkin(skinId)).toBe(true);
      expect(progression.getEquippedSkin().id).toBe(skinId);
    }
  });

  it('rotates 3 distinct Daily Missions, tracks combat progress, claims rewards once, and unlocks all 12 achievements', () => {
    const unlockedAchIds: string[] = [];
    bus.on('progression:achievement_unlocked', ({ achievement }) => {
      unlockedAchIds.push(achievement.id);
    });

    const dailiesDay1 = progression.getDailyMissions('2026-12-25');
    expect(dailiesDay1).toHaveLength(3);
    const metrics = new Set(dailiesDay1.map((m) => m.metric));
    expect(metrics.size).toBe(3);

    // Verify all 12 achievements exist
    expect(progression.getAchievements()).toHaveLength(ACHIEVEMENT_CATALOG.length);

    // Complete combat milestones
    progression.recordCombatProgress({
      kills: 520,
      headshots: 60,
      wavesSurvived: 10,
      highestWaveReached: 10,
      bossesDefeated: 4,
      bossRushCleared: 4,
      completedCampaignMissionId: 1,
    });

    expect(unlockedAchIds).toContain('first_blood');
    expect(unlockedAchIds).toContain('street_sweeper');
    expect(unlockedAchIds).toContain('exterminator');
    expect(unlockedAchIds).toContain('deadeye_marksman');
    expect(unlockedAchIds).toContain('hold_the_line');
    expect(unlockedAchIds).toContain('last_survivor');
    expect(unlockedAchIds).toContain('giant_killer');
    expect(unlockedAchIds).toContain('apex_predator');
    expect(unlockedAchIds).toContain('sector_operative');

    // Claim completed daily missions
    const updatedDailies = progression.getDailyMissions('2026-12-25');
    const completedDaily = updatedDailies.find((d) => d.completed);
    expect(completedDaily).toBeDefined();

    const creditsBeforeClaim = progression.getCredits();
    const claimResult = progression.claimDailyMissionReward(completedDaily!.id);
    expect(claimResult.claimed).toBe(true);
    expect(progression.getCredits()).toBe(creditsBeforeClaim + claimResult.credits);

    // Cannot double-claim
    expect(progression.claimDailyMissionReward(completedDaily!.id).claimed).toBe(
      false,
    );

    // Rotating to a new date generates fresh unclaimed missions
    const dailiesDay2 = progression.getDailyMissions('2026-12-26');
    expect(dailiesDay2).toHaveLength(3);
    expect(dailiesDay2.every((d) => d.dateKey === '2026-12-26' && !d.claimed)).toBe(
      true,
    );

    // Unlock remaining weapons to verify 'full_arsenal'
    progression.addCredits(20_000);
    for (const w of ALL_WEAPON_IDS) {
      progression.unlockWeapon(w);
    }
    expect(unlockedAchIds).toContain('full_arsenal');
  });
});

describe('CrazyGamesManager: SDK v3 Lifecycle, Ad Mute/Pause Safety & Offline Fallback', () => {
  afterEach(() => {
    delete window.CrazyGames;
  });

  it('operates safely with zero throws when offline / SDK unavailable and never fakes rewarded ads', async () => {
    delete window.CrazyGames;
    const cg = new CrazyGamesManager();
    const available = await cg.init();

    expect(available).toBe(false);
    expect(cg.isAvailable()).toBe(false);

    // Lifecycle calls must not throw
    expect(() => {
      cg.loadingStart();
      cg.loadingStop();
      cg.gameplayStart();
      cg.gameplayStop();
      cg.happytime();
    }).not.toThrow();

    expect(cg.dataGetItem('k')).toBeNull();
    expect(cg.dataSetItem('k', 'v')).toBe(false);

    let errorCalled = false;
    const rewarded = await cg.requestRewardedAd({
      adError: () => {
        errorCalled = true;
      },
    });
    expect(rewarded).toBe(false);
    expect(errorCalled).toBe(true);
  });

  it('integrates SDK v3 lifecycle, mutes/pauses around ads, enforces midroll cooldowns, and blocks mid-combat ads', async () => {
    let settingsListener: ((s: CrazyGamesSettings) => void) | undefined;
    const cloudData = new Map<string, string>();
    let nextAdShouldFail = false;

    const mockSdk: CrazyGamesSDKInstance = {
      environment: 'local',
      init: vi.fn().mockResolvedValue(undefined),
      game: {
        loadingStart: vi.fn(),
        loadingStop: vi.fn(),
        gameplayStart: vi.fn(),
        gameplayStop: vi.fn(),
        happytime: vi.fn(),
        settings: { muteAudio: false },
        addSettingsChangeListener: vi.fn((cb) => {
          settingsListener = cb;
        }),
      },
      ad: {
        requestAd: vi.fn((_type, callbacks) => {
          callbacks.adStarted?.();
          if (nextAdShouldFail) {
            callbacks.adError?.({ code: 'ad_unfilled', message: 'No fill' });
          } else {
            callbacks.adFinished?.();
          }
        }),
      },
      data: {
        getItem: (k) => cloudData.get(k) ?? null,
        setItem: (k, v) => {
          cloudData.set(k, v);
        },
        removeItem: (k) => {
          cloudData.delete(k);
        },
        clear: () => {
          cloudData.clear();
        },
      },
    };

    window.CrazyGames = { SDK: mockSdk };

    let fakeNow = 100_000;
    let inCombat = false;
    const events: string[] = [];

    const cg = new CrazyGamesManager({
      midrollCooldownMs: 60_000,
      nowFn: () => fakeNow,
    });
    cg.setGameplayHooks({
      isCombatActive: () => inCombat,
      onPause: () => events.push('pause'),
      onResume: () => events.push('resume'),
      onMuteChange: (muted) => events.push(muted ? 'mute' : 'unmute'),
    });

    expect(await cg.init()).toBe(true);
    cg.loadingStart();
    cg.loadingStop();
    cg.gameplayStart();
    cg.gameplayStart(); // Duplicate call guarded
    expect(mockSdk.game.gameplayStart).toHaveBeenCalledTimes(1);

    // Block ads during active combat
    inCombat = true;
    expect(await cg.requestMidrollAd()).toBe(false);
    expect(mockSdk.ad.requestAd).not.toHaveBeenCalled();

    // Safe moment between waves/runs: midroll pauses gameplay, mutes audio, then restores
    inCombat = false;
    const midrollOk = await cg.requestMidrollAd({
      adStarted: () => {
        expect(cg.isMuted()).toBe(true);
        expect(cg.isAdPlaying()).toBe(true);
      },
    });
    expect(midrollOk).toBe(true);
    expect(cg.isMuted()).toBe(false);
    expect(cg.isGameplayActive()).toBe(true);
    expect(events).toEqual(['pause', 'mute', 'unmute', 'resume']);

    // Cooldown blocks immediate second midroll
    fakeNow += 10_000;
    expect(await cg.requestMidrollAd()).toBe(false);

    // Rewarded ad still works independently of midroll cooldown and recovers on adError
    nextAdShouldFail = true;
    expect(await cg.requestRewardedAd()).toBe(false);
    expect(cg.isMuted()).toBe(false);
    expect(cg.isAdPlaying()).toBe(false);

    // Settings mute sync from CrazyGames platform bar
    settingsListener?.({ muteAudio: true });
    expect(cg.isMuted()).toBe(true);
    settingsListener?.({ muteAudio: false });
    expect(cg.isMuted()).toBe(false);

    // Cloud data sync with SaveManager
    const saveMgr = new SaveManager({
      storage: new MemoryStorage(),
      crazyGames: cg,
    });
    saveMgr.update((d: SaveData) => {
      d.credits = 777;
    });
    expect(cloudData.get(SAVE_STORAGE_KEY)).toContain('777');
  });
});

describe('AudioEngine: Procedural WebAudio Synthesis & Mute Override', () => {
  it('operates safely without AudioContext and synthesizes all weapon/zombie/music nodes when available', async () => {
    const engineNoCtx = new AudioEngine({ musicVolume: 0.5, sfxVolume: 0.7 });
    expect(() => {
      engineNoCtx.playWeaponFire('pistol');
      engineNoCtx.playReload('full');
      engineNoCtx.playZombieGroan();
      engineNoCtx.playUiClick('confirm');
    }).not.toThrow();

    // Provide a lightweight WebAudio mock on window
    const makeParam = () => ({
      value: 1,
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      setTargetAtTime: vi.fn(),
    });

    class MockAudioContext {
      public state: AudioContextState = 'running';
      public currentTime = 0;
      public sampleRate = 22050;
      public destination = {};
      public resume = vi.fn().mockResolvedValue(undefined);
      public close = vi.fn().mockResolvedValue(undefined);
      public createGain = vi.fn(() => ({
        gain: makeParam(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      }));
      public createStereoPanner = vi.fn(() => ({
        pan: makeParam(),
        connect: vi.fn(),
      }));
      public createBiquadFilter = vi.fn(() => ({
        type: 'lowpass',
        frequency: makeParam(),
        Q: makeParam(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      }));
      public createOscillator = vi.fn(() => ({
        type: 'sine',
        frequency: makeParam(),
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }));
      public createBuffer = vi.fn((_ch: number, len: number) => ({
        getChannelData: () => new Float32Array(len),
      }));
      public createBufferSource = vi.fn(() => ({
        buffer: null,
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }));
    }

    const win = window as unknown as { AudioContext?: unknown };
    const prevCtx = win.AudioContext;
    win.AudioContext = MockAudioContext;

    try {
      const audio = new AudioEngine();
      expect(await audio.unlock()).toBe(true);

      for (const weapon of ALL_WEAPON_IDS) {
        audio.playWeaponFire(
          weapon,
          { x: 10, y: 0, z: -5 },
          { x: 0, y: 0, z: 0 },
          { x: 1, y: 0, z: 0 },
        );
      }
      audio.playReload('full', 1.2);
      audio.playFootstep(true);
      audio.playZombieGroan({ x: -8, y: 0, z: 4 }, { x: 0, y: 0, z: 0 });
      audio.playRunnerScreech();
      audio.playTankThud();
      audio.playExploderBeep(0.9);
      audio.playExplosion(1.2);
      audio.playPlayerHurt();
      audio.playHeadshotPing();
      audio.playWaveHorn(true);
      audio.playUiHover();
      audio.playUiClick('upgrade');
      audio.startAmbientMusic();
      audio.setCombatIntensity(0.8);

      audio.setSdkMuted(true);
      expect(audio.isEffectivelyMuted()).toBe(true);
      audio.setSdkMuted(false);
      expect(audio.isEffectivelyMuted()).toBe(false);

      audio.dispose();
    } finally {
      win.AudioContext = prevCtx;
    }
  });
});
