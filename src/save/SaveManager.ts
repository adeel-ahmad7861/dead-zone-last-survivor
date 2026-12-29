import type { EventBus } from '../core/EventBus';
import type { CrazyGamesManager } from '../sdk/CrazyGamesManager';
import {
  ALL_SKIN_IDS,
  ALL_SUIT_UPGRADE_STATS,
  ALL_UPGRADE_STATS,
  ALL_WEAPON_IDS,
  type AchievementState,
  type DailyMissionMetric,
  type DailyMissionState,
  type GameEventMap,
  type GraphicsQuality,
  type MobileControlsMode,
  type PlayerSettings,
  type SaveData,
  type SkinId,
  type SuitUpgradeLevels,
  type WeaponId,
  type WeaponUpgradeLevels,
} from '../types/contracts';

export const SAVE_STORAGE_KEY = 'dead_zone_last_survivor_save_v1';
export const MAX_WEAPON_TIER = 5;
export const MAX_SUIT_TIER = 4;

const VALID_WEAPONS = new Set<string>(ALL_WEAPON_IDS);
const VALID_SKINS = new Set<string>(ALL_SKIN_IDS);
const VALID_QUALITIES = new Set<string>(['low', 'medium', 'high']);
const VALID_MOBILE_MODES = new Set<string>(['auto', 'on', 'off']);
const VALID_DAILY_METRICS = new Set<string>([
  'kills',
  'headshots',
  'waves',
  'bosses',
  'missions',
]);

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const rounded = Math.trunc(value);
  if (rounded < min) return min;
  if (rounded > max) return max;
  return rounded;
}

function clampFloat(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function createDefaultWeaponUpgradeLevels(): WeaponUpgradeLevels {
  return {
    damage: 0,
    fireRate: 0,
    reloadSpeed: 0,
    magSize: 0,
  };
}

export function createDefaultWeaponUpgrades(): Record<
  WeaponId,
  WeaponUpgradeLevels
> {
  return {
    pistol: createDefaultWeaponUpgradeLevels(),
    rifle: createDefaultWeaponUpgradeLevels(),
    shotgun: createDefaultWeaponUpgradeLevels(),
    sniper: createDefaultWeaponUpgradeLevels(),
    heavy: createDefaultWeaponUpgradeLevels(),
  };
}

export function createDefaultSuitUpgrades(): SuitUpgradeLevels {
  return {
    maxHealth: 0,
    maxArmor: 0,
    moveSpeed: 0,
    healthRegen: 0,
  };
}

export function createDefaultSettings(): PlayerSettings {
  return {
    musicVolume: 0.65,
    sfxVolume: 0.85,
    mouseSensitivity: 1.0,
    graphicsQuality: 'high',
    mobileControls: 'auto',
    healthRegenEnabled: false,
    muted: false,
  };
}

export function createDefaultSaveData(): SaveData {
  return {
    version: 1,
    xp: 0,
    level: 1,
    credits: 0,
    unlockedWeapons: ['pistol'],
    equippedWeapon: 'pistol',
    weaponUpgrades: createDefaultWeaponUpgrades(),
    suitUpgrades: createDefaultSuitUpgrades(),
    unlockedSkins: ['spec_ops'],
    equippedSkin: 'spec_ops',
    completedCampaignMissions: [],
    bestSurvivalWave: 0,
    bestSurvivalScore: 0,
    bestSurvivalTimeSec: 0,
    bestBossRushCleared: 0,
    lifetimeKills: 0,
    lifetimeHeadshots: 0,
    totalRuns: 0,
    dailyMissions: [],
    achievements: [],
    settings: createDefaultSettings(),
  };
}

function sanitizeSettings(raw: unknown): PlayerSettings {
  const defaults = createDefaultSettings();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }
  const obj = raw as Record<string, unknown>;

  let mobileControls: MobileControlsMode = defaults.mobileControls;
  if (typeof obj.mobileControls === 'string' && VALID_MOBILE_MODES.has(obj.mobileControls)) {
    mobileControls = obj.mobileControls as MobileControlsMode;
  } else if (typeof obj.mobileControls === 'boolean') {
    mobileControls = obj.mobileControls ? 'on' : 'off';
  }

  const graphicsQuality: GraphicsQuality =
    typeof obj.graphicsQuality === 'string' && VALID_QUALITIES.has(obj.graphicsQuality)
      ? (obj.graphicsQuality as GraphicsQuality)
      : defaults.graphicsQuality;

  return {
    musicVolume: clampFloat(obj.musicVolume, 0, 1, defaults.musicVolume),
    sfxVolume: clampFloat(obj.sfxVolume, 0, 1, defaults.sfxVolume),
    mouseSensitivity: clampFloat(obj.mouseSensitivity, 0.1, 3.0, defaults.mouseSensitivity),
    graphicsQuality,
    mobileControls,
    healthRegenEnabled:
      typeof obj.healthRegenEnabled === 'boolean'
        ? obj.healthRegenEnabled
        : defaults.healthRegenEnabled,
    muted: typeof obj.muted === 'boolean' ? obj.muted : defaults.muted,
  };
}

function sanitizeDailyMissions(raw: unknown): DailyMissionState[] {
  if (!Array.isArray(raw)) return [];
  const sanitized: DailyMissionState[] = [];
  for (let i = 0; i < Math.min(raw.length, 6); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (
      typeof obj.id !== 'string' ||
      typeof obj.title !== 'string' ||
      typeof obj.description !== 'string' ||
      typeof obj.metric !== 'string' ||
      !VALID_DAILY_METRICS.has(obj.metric) ||
      typeof obj.dateKey !== 'string'
    ) {
      continue;
    }
    const target = clampInt(obj.target, 1, 100_000, 10);
    const progress = clampInt(obj.progress, 0, target, 0);
    const completed = progress >= target || obj.completed === true;
    sanitized.push({
      id: obj.id,
      title: obj.title,
      description: obj.description,
      metric: obj.metric as DailyMissionMetric,
      target,
      progress: completed ? target : progress,
      rewardCredits: clampInt(obj.rewardCredits, 0, 100_000, 100),
      rewardXp: clampInt(obj.rewardXp, 0, 100_000, 50),
      completed,
      claimed: completed && obj.claimed === true,
      dateKey: obj.dateKey,
    });
  }
  return sanitized;
}

function sanitizeAchievements(raw: unknown): AchievementState[] {
  if (!Array.isArray(raw)) return [];
  const sanitized: AchievementState[] = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < Math.min(raw.length, 32); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (
      typeof obj.id !== 'string' ||
      seenIds.has(obj.id) ||
      typeof obj.title !== 'string' ||
      typeof obj.description !== 'string'
    ) {
      continue;
    }
    seenIds.add(obj.id);
    const target = clampInt(obj.target, 1, 10_000_000, 1);
    const progress = clampInt(obj.progress, 0, target, 0);
    const unlocked = obj.unlocked === true || progress >= target;
    sanitized.push({
      id: obj.id,
      title: obj.title,
      description: obj.description,
      target,
      progress: unlocked ? target : progress,
      rewardCredits: clampInt(obj.rewardCredits, 0, 100_000, 100),
      rewardXp: clampInt(obj.rewardXp, 0, 100_000, 50),
      unlocked,
      unlockedAt:
        unlocked && typeof obj.unlockedAt === 'number' && Number.isFinite(obj.unlockedAt)
          ? obj.unlockedAt
          : null,
    });
  }
  return sanitized;
}

/**
 * Validates and clamps untrusted/loaded save data to prevent corruption or out-of-bounds values.
 */
export function validateAndSanitizeSave(
  raw: unknown,
): { data: SaveData; validSchema: boolean } {
  const defaults = createDefaultSaveData();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { data: defaults, validSchema: false };
  }

  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) {
    return { data: defaults, validSchema: false };
  }

  // Unlocked weapons (always contains 'pistol')
  const unlockedWeaponsSet = new Set<WeaponId>(['pistol']);
  if (Array.isArray(obj.unlockedWeapons)) {
    for (const w of obj.unlockedWeapons) {
      if (typeof w === 'string' && VALID_WEAPONS.has(w)) {
        unlockedWeaponsSet.add(w as WeaponId);
      }
    }
  }
  const unlockedWeapons = Array.from(unlockedWeaponsSet);

  const equippedWeapon: WeaponId =
    typeof obj.equippedWeapon === 'string' &&
    VALID_WEAPONS.has(obj.equippedWeapon) &&
    unlockedWeaponsSet.has(obj.equippedWeapon as WeaponId)
      ? (obj.equippedWeapon as WeaponId)
      : 'pistol';

  // Weapon upgrades (0..5)
  const weaponUpgrades = createDefaultWeaponUpgrades();
  if (obj.weaponUpgrades && typeof obj.weaponUpgrades === 'object') {
    const rawUpgrades = obj.weaponUpgrades as Record<string, unknown>;
    for (const weaponId of ALL_WEAPON_IDS) {
      const entry = rawUpgrades[weaponId];
      if (entry && typeof entry === 'object') {
        const entryObj = entry as Record<string, unknown>;
        for (const stat of ALL_UPGRADE_STATS) {
          weaponUpgrades[weaponId][stat] = clampInt(
            entryObj[stat],
            0,
            MAX_WEAPON_TIER,
            0,
          );
        }
      }
    }
  }

  // Suit upgrades (0..4)
  const suitUpgrades = createDefaultSuitUpgrades();
  if (obj.suitUpgrades && typeof obj.suitUpgrades === 'object') {
    const rawSuit = obj.suitUpgrades as Record<string, unknown>;
    for (const stat of ALL_SUIT_UPGRADE_STATS) {
      suitUpgrades[stat] = clampInt(rawSuit[stat], 0, MAX_SUIT_TIER, 0);
    }
  }

  // Unlocked skins (always contains 'spec_ops')
  const unlockedSkinsSet = new Set<SkinId>(['spec_ops']);
  if (Array.isArray(obj.unlockedSkins)) {
    for (const s of obj.unlockedSkins) {
      if (typeof s === 'string' && VALID_SKINS.has(s)) {
        unlockedSkinsSet.add(s as SkinId);
      }
    }
  }
  const unlockedSkins = Array.from(unlockedSkinsSet);

  const equippedSkin: SkinId =
    typeof obj.equippedSkin === 'string' &&
    VALID_SKINS.has(obj.equippedSkin) &&
    unlockedSkinsSet.has(obj.equippedSkin as SkinId)
      ? (obj.equippedSkin as SkinId)
      : 'spec_ops';

  // Completed campaign missions (1..10)
  const missionsSet = new Set<number>();
  if (Array.isArray(obj.completedCampaignMissions)) {
    for (const m of obj.completedCampaignMissions) {
      if (typeof m === 'number' && Number.isInteger(m) && m >= 1 && m <= 10) {
        missionsSet.add(m);
      }
    }
  }
  const completedCampaignMissions = Array.from(missionsSet).sort((a, b) => a - b);

  const data: SaveData = {
    version: 1,
    xp: clampInt(obj.xp, 0, 100_000_000, 0),
    level: clampInt(obj.level, 1, 50, 1),
    credits: clampInt(obj.credits, 0, 99_999_999, 0),
    unlockedWeapons,
    equippedWeapon,
    weaponUpgrades,
    suitUpgrades,
    unlockedSkins,
    equippedSkin,
    completedCampaignMissions,
    bestSurvivalWave: clampInt(obj.bestSurvivalWave, 0, 10_000, 0),
    bestSurvivalScore: clampInt(obj.bestSurvivalScore, 0, 999_999_999, 0),
    bestSurvivalTimeSec: clampFloat(obj.bestSurvivalTimeSec, 0, 9_999_999, 0),
    bestBossRushCleared: clampInt(obj.bestBossRushCleared, 0, 4, 0),
    lifetimeKills: clampInt(obj.lifetimeKills, 0, 999_999_999, 0),
    lifetimeHeadshots: clampInt(obj.lifetimeHeadshots, 0, 999_999_999, 0),
    totalRuns: clampInt(obj.totalRuns, 0, 99_999_999, 0),
    dailyMissions: sanitizeDailyMissions(obj.dailyMissions),
    achievements: sanitizeAchievements(obj.achievements),
    settings: sanitizeSettings(obj.settings),
  };

  return { data, validSchema: true };
}

export interface SaveManagerOptions {
  storageKey?: string;
  storage?: Storage | null;
  crazyGames?: CrazyGamesManager | null;
  eventBus?: EventBus<GameEventMap>;
}

export interface PersonalRecordsSummary {
  /**
   * Local/CrazyGames Data personal records only — never presented as verified
   * competitive multiplayer leaderboard scores.
   */
  readonly isVerifiedLeaderboard: false;
  readonly recordScopeLabel: string;
  bestSurvivalWave: number;
  bestSurvivalScore: number;
  bestSurvivalTimeSec: number;
  bestBossRushCleared: number;
  lifetimeKills: number;
  lifetimeHeadshots: number;
  totalRuns: number;
}

/**
 * LocalStorage + optional CrazyGames Data module persistence manager with strict
 * schema validation, out-of-bounds clamping, and automatic corruption recovery.
 */
export class SaveManager {
  private readonly storageKey: string;
  private readonly storage: Storage | null;
  private crazyGames: CrazyGamesManager | null;
  private readonly eventBus?: EventBus<GameEventMap>;
  private currentData: SaveData;
  private recoveredFromCorruption = false;

  constructor(options: SaveManagerOptions = {}) {
    this.storageKey = options.storageKey ?? SAVE_STORAGE_KEY;
    this.storage =
      options.storage !== undefined
        ? options.storage
        : typeof window !== 'undefined' && window.localStorage
          ? window.localStorage
          : null;
    this.crazyGames = options.crazyGames ?? null;
    this.eventBus = options.eventBus;
    this.currentData = createDefaultSaveData();
    this.load();
  }

  public setCrazyGamesManager(manager: CrazyGamesManager | null): void {
    this.crazyGames = manager;
  }

  public wasRecoveredFromCorruption(): boolean {
    return this.recoveredFromCorruption;
  }

  private readRawString(): string | null {
    const cloudRaw = this.crazyGames?.dataGetItem(this.storageKey);
    if (typeof cloudRaw === 'string' && cloudRaw.trim().length > 0) {
      return cloudRaw;
    }
    if (!this.storage) return null;
    try {
      return this.storage.getItem(this.storageKey);
    } catch {
      return null;
    }
  }

  private writeRawString(serialized: string): void {
    if (this.storage) {
      try {
        this.storage.setItem(this.storageKey, serialized);
      } catch {
        // Ignore storage quota or private-browsing exceptions
      }
    }
    this.crazyGames?.dataSetItem(this.storageKey, serialized);
  }

  /**
   * Load and validate save data from CrazyGames Data or LocalStorage.
   * Malformed or tampered payloads recover cleanly to defaults.
   */
  public load(): SaveData {
    this.recoveredFromCorruption = false;
    const rawString = this.readRawString();
    if (rawString === null || rawString.trim() === '') {
      this.currentData = createDefaultSaveData();
      return this.getData();
    }

    try {
      const parsed: unknown = JSON.parse(rawString);
      const { data, validSchema } = validateAndSanitizeSave(parsed);
      this.currentData = data;
      if (!validSchema) {
        this.recoveredFromCorruption = true;
        this.writeRawString(JSON.stringify(this.currentData));
      }
    } catch {
      this.recoveredFromCorruption = true;
      this.currentData = createDefaultSaveData();
      this.writeRawString(JSON.stringify(this.currentData));
    }

    return this.getData();
  }

  /**
   * Return a defensive snapshot of the current validated SaveData.
   */
  public getData(): SaveData {
    return structuredClone(this.currentData);
  }

  public getSave(): SaveData {
    return this.getData();
  }

  /**
   * Validate, clamp, and persist `nextData` (or current state if omitted).
   */
  public save(nextData?: SaveData): SaveData {
    const candidate = nextData ?? this.currentData;
    const { data } = validateAndSanitizeSave(candidate);
    this.currentData = data;
    this.writeRawString(JSON.stringify(this.currentData));
    const snapshot = this.getData();
    this.eventBus?.emit('save:updated', { save: snapshot });
    return snapshot;
  }

  /**
   * Apply a synchronous mutation callback on a draft copy, validate, and persist.
   */
  public update(mutator: (draft: SaveData) => void): SaveData {
    const draft = this.getData();
    mutator(draft);
    return this.save(draft);
  }

  /**
   * Update player settings partially and persist immediately.
   */
  public updateSettings(partial: Partial<PlayerSettings>): PlayerSettings {
    const updated = this.update((draft) => {
      draft.settings = {
        ...draft.settings,
        ...partial,
      };
    });
    return updated.settings;
  }

  public getSettings(): PlayerSettings {
    return { ...this.currentData.settings };
  }

  /**
   * Wipe persisted progress and restore factory defaults.
   */
  public reset(): SaveData {
    this.recoveredFromCorruption = false;
    this.currentData = createDefaultSaveData();
    if (this.storage) {
      try {
        this.storage.removeItem(this.storageKey);
      } catch {
        // Ignore storage error
      }
    }
    this.crazyGames?.dataRemoveItem(this.storageKey);
    this.writeRawString(JSON.stringify(this.currentData));
    const snapshot = this.getData();
    this.eventBus?.emit('save:reset', { save: snapshot });
    this.eventBus?.emit('save:updated', { save: snapshot });
    return snapshot;
  }

  /**
   * Honest personal records summary — explicitly marked as unverified personal stats,
   * never misrepresented as a verified global multiplayer leaderboard.
   */
  public getPersonalRecordsSummary(): PersonalRecordsSummary {
    return {
      isVerifiedLeaderboard: false,
      recordScopeLabel: 'Personal Records (Local / Cloud Synced)',
      bestSurvivalWave: this.currentData.bestSurvivalWave,
      bestSurvivalScore: this.currentData.bestSurvivalScore,
      bestSurvivalTimeSec: this.currentData.bestSurvivalTimeSec,
      bestBossRushCleared: this.currentData.bestBossRushCleared,
      lifetimeKills: this.currentData.lifetimeKills,
      lifetimeHeadshots: this.currentData.lifetimeHeadshots,
      totalRuns: this.currentData.totalRuns,
    };
  }
}
