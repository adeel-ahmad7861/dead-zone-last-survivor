import type { EventBus } from '../core/EventBus';
import {
  MAX_SUIT_TIER,
  MAX_WEAPON_TIER,
  type SaveManager,
} from '../save/SaveManager';
import {
  ALL_SKIN_IDS,
  ALL_WEAPON_IDS,
  type AchievementState,
  type DailyMissionMetric,
  type DailyMissionState,
  type GameEventMap,
  type RunSummary,
  type SaveData,
  type SkinDefinition,
  type SkinId,
  type SuitUpgradeStat,
  type UpgradeStat,
  type WeaponId,
} from '../types/contracts';

export const MAX_PLAYER_LEVEL = 50;
export const MAX_WEAPON_UPGRADE_TIER = MAX_WEAPON_TIER;
export const MAX_SUIT_UPGRADE_TIER = MAX_SUIT_TIER;

export const WEAPON_UNLOCK_COSTS: Readonly<Record<WeaponId, number>> = {
  pistol: 0,
  shotgun: 450,
  rifle: 750,
  sniper: 1200,
  heavy: 2200,
};

export const WEAPON_BASE_UPGRADE_COSTS: Readonly<Record<WeaponId, number>> = {
  pistol: 120,
  shotgun: 180,
  rifle: 220,
  sniper: 280,
  heavy: 360,
};

export const SUIT_BASE_UPGRADE_COSTS: Readonly<Record<SuitUpgradeStat, number>> = {
  maxHealth: 200,
  maxArmor: 220,
  moveSpeed: 240,
  healthRegen: 320,
};

export const MILITARY_RANKS: readonly { minLevel: number; title: string }[] = [
  { minLevel: 1, title: 'Recruit' },
  { minLevel: 3, title: 'Private' },
  { minLevel: 6, title: 'Corporal' },
  { minLevel: 9, title: 'Sergeant' },
  { minLevel: 13, title: 'Staff Sergeant' },
  { minLevel: 17, title: 'Master Sergeant' },
  { minLevel: 22, title: 'Lieutenant' },
  { minLevel: 27, title: 'Captain' },
  { minLevel: 33, title: 'Major' },
  { minLevel: 39, title: 'Colonel' },
  { minLevel: 45, title: 'Commander' },
  { minLevel: 50, title: 'Apex Survivor' },
];

export const SKIN_DEFINITIONS: Readonly<Record<SkinId, SkinDefinition>> = {
  spec_ops: {
    id: 'spec_ops',
    name: 'Spec Ops Charcoal',
    description: 'Standard-issue Quarantine Sector tactical operator gear.',
    cost: 0,
    requiredLevel: 1,
    primaryColor: '#1f242d',
    secondaryColor: '#30363d',
    armorColor: '#14181f',
    accentColor: '#c92a2a',
    visorColor: '#38bdf8',
  },
  hazmat: {
    id: 'hazmat',
    name: 'CBRN Bio-Response',
    description: 'Sealed biological containment suit rated for spore-heavy zones.',
    cost: 500,
    requiredLevel: 2,
    primaryColor: '#d99b26',
    secondaryColor: '#252a32',
    armorColor: '#1a1e24',
    accentColor: '#f59f00',
    visorColor: '#40c057',
  },
  crimson_vanguard: {
    id: 'crimson_vanguard',
    name: 'Crimson Vanguard',
    description: 'Heavy breach plating worn by Red Zone shock squads.',
    cost: 900,
    requiredLevel: 4,
    primaryColor: '#2d1519',
    secondaryColor: '#1c1d22',
    armorColor: '#7f1d1d',
    accentColor: '#ef4444',
    visorColor: '#ff6b6b',
  },
  desert_ranger: {
    id: 'desert_ranger',
    name: 'Dust Sector Ranger',
    description: 'Arid perimeter reconnaissance rig with reinforced kevlar.',
    cost: 1300,
    requiredLevel: 6,
    primaryColor: '#a68a64',
    secondaryColor: '#4a5240',
    armorColor: '#6b5a42',
    accentColor: '#f08c00',
    visorColor: '#ffd43b',
  },
  nightfall: {
    id: 'nightfall',
    name: 'Nightfall Phantom',
    description: 'Classified low-observable carbon weave with thermal HUD optics.',
    cost: 2000,
    requiredLevel: 10,
    primaryColor: '#0d1017',
    secondaryColor: '#171c26',
    armorColor: '#101521',
    accentColor: '#e03131',
    visorColor: '#ff3b3b',
  },
};

interface DailyMissionTemplate {
  idPrefix: string;
  title: string;
  description: string;
  metric: DailyMissionMetric;
  target: number;
  rewardCredits: number;
  rewardXp: number;
}

const DAILY_MISSION_TEMPLATES: readonly DailyMissionTemplate[] = [
  {
    idPrefix: 'daily_kills_50',
    title: 'Perimeter Sweep',
    description: 'Eliminate 50 Zombies across any mode.',
    metric: 'kills',
    target: 50,
    rewardCredits: 250,
    rewardXp: 150,
  },
  {
    idPrefix: 'daily_headshots_15',
    title: 'Surgical Precision',
    description: 'Land 15 Headshot kills.',
    metric: 'headshots',
    target: 15,
    rewardCredits: 275,
    rewardXp: 160,
  },
  {
    idPrefix: 'daily_waves_3',
    title: 'Hold The Sector',
    description: 'Survive 3 Waves in Survival mode.',
    metric: 'waves',
    target: 3,
    rewardCredits: 225,
    rewardXp: 140,
  },
  {
    idPrefix: 'daily_boss_1',
    title: 'Apex Elimination',
    description: 'Defeat 1 Mini-Boss or Boss.',
    metric: 'bosses',
    target: 1,
    rewardCredits: 350,
    rewardXp: 220,
  },
  {
    idPrefix: 'daily_campaign_1',
    title: 'Tactical Deployment',
    description: 'Complete 1 Campaign Mission.',
    metric: 'missions',
    target: 1,
    rewardCredits: 300,
    rewardXp: 180,
  },
  {
    idPrefix: 'daily_kills_80',
    title: 'Quarantine Purge',
    description: 'Eliminate 80 Infected in the Dead Zone.',
    metric: 'kills',
    target: 80,
    rewardCredits: 340,
    rewardXp: 200,
  },
];

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  target: number;
  rewardCredits: number;
  rewardXp: number;
}

export const ACHIEVEMENT_CATALOG: readonly AchievementDefinition[] = [
  {
    id: 'first_blood',
    title: 'First Blood',
    description: 'Eliminate your first zombie in the Dead Zone.',
    target: 1,
    rewardCredits: 100,
    rewardXp: 50,
  },
  {
    id: 'street_sweeper',
    title: 'Street Sweeper',
    description: 'Reach 100 lifetime zombie kills.',
    target: 100,
    rewardCredits: 300,
    rewardXp: 180,
  },
  {
    id: 'exterminator',
    title: 'Quarantine Exterminator',
    description: 'Reach 500 lifetime zombie kills.',
    target: 500,
    rewardCredits: 750,
    rewardXp: 450,
  },
  {
    id: 'deadeye_marksman',
    title: 'Deadeye Marksman',
    description: 'Land 50 lifetime headshots.',
    target: 50,
    rewardCredits: 350,
    rewardXp: 220,
  },
  {
    id: 'hold_the_line',
    title: 'Hold The Line',
    description: 'Reach Wave 5 in Survival mode.',
    target: 5,
    rewardCredits: 300,
    rewardXp: 200,
  },
  {
    id: 'last_survivor',
    title: 'Last Survivor',
    description: 'Reach Wave 10 in Survival mode.',
    target: 10,
    rewardCredits: 700,
    rewardXp: 500,
  },
  {
    id: 'giant_killer',
    title: 'Giant Killer',
    description: 'Defeat a Boss abomination.',
    target: 1,
    rewardCredits: 400,
    rewardXp: 250,
  },
  {
    id: 'apex_predator',
    title: 'Apex Predator',
    description: 'Clear all 4 rounds of Boss Rush.',
    target: 4,
    rewardCredits: 1200,
    rewardXp: 800,
  },
  {
    id: 'sector_operative',
    title: 'Sector Operative',
    description: 'Complete your first Campaign Mission.',
    target: 1,
    rewardCredits: 250,
    rewardXp: 150,
  },
  {
    id: 'dead_zone_liberator',
    title: 'Dead Zone Liberator',
    description: 'Complete all 10 Campaign Missions.',
    target: 10,
    rewardCredits: 1500,
    rewardXp: 1000,
  },
  {
    id: 'full_arsenal',
    title: 'Full Arsenal',
    description: 'Unlock all 5 tactical weapons.',
    target: 5,
    rewardCredits: 800,
    rewardXp: 500,
  },
  {
    id: 'master_armorer',
    title: 'Master Armorer',
    description: 'Upgrade any weapon stat to maximum Tier 5.',
    target: 5,
    rewardCredits: 500,
    rewardXp: 350,
  },
];

export interface WeaponStatMultipliers {
  damageMultiplier: number;
  fireRateMultiplier: number;
  reloadSpeedMultiplier: number;
  reloadTimeMultiplier: number;
  magSizeMultiplier: number;
}

export interface CalculatedSuitStats {
  maxHealth: number;
  maxArmor: number;
  moveSpeedMultiplier: number;
  healthRegenPerSec: number;
}

export interface XpProgressInfo {
  level: number;
  totalXp: number;
  currentLevelXp: number;
  xpForNextLevel: number;
  progressRatio: number;
  rankTitle: string;
}

export function formatUtcDateKey(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Manages XP, military ranks, Survival Credits, weapon unlocks & 5-tier upgrades,
 * 4-tier suit upgrades, 5 character skins, 3 rotating Daily Missions, and 12 Achievements.
 */
export class ProgressionManager {
  private readonly saveManager: SaveManager;
  private readonly eventBus?: EventBus<GameEventMap>;

  constructor(
    saveManager: SaveManager,
    eventBus?: EventBus<GameEventMap>,
    initialDateKey?: string,
  ) {
    this.saveManager = saveManager;
    this.eventBus = eventBus;
    this.syncCatalogs(initialDateKey ?? formatUtcDateKey());
  }

  /**
   * Ensure all 12 achievements exist in save data and daily missions match `dateKey`.
   */
  public syncCatalogs(dateKey = formatUtcDateKey()): SaveData {
    const save = this.saveManager.update((draft) => {
      this.mergeAchievementCatalogInPlace(draft);
      this.ensureDailyMissionsInPlace(draft, dateKey);
      draft.level = this.computeLevelFromTotalXp(draft.xp);
    });
    return save;
  }

  /**
   * XP required to advance from `level` to `level + 1`.
   */
  public getXpRequiredForNextLevel(level: number): number {
    const clamped = Math.max(1, Math.min(MAX_PLAYER_LEVEL, Math.trunc(level)));
    return Math.floor(250 * Math.pow(clamped, 1.32));
  }

  /**
   * Cumulative total XP threshold required to reach `targetLevel` (Level 1 starts at 0 XP).
   */
  public getCumulativeXpForLevel(targetLevel: number): number {
    const clamped = Math.max(1, Math.min(MAX_PLAYER_LEVEL, Math.trunc(targetLevel)));
    let total = 0;
    for (let lvl = 1; lvl < clamped; lvl++) {
      total += this.getXpRequiredForNextLevel(lvl);
    }
    return total;
  }

  public computeLevelFromTotalXp(totalXp: number): number {
    const xp = Math.max(0, Math.trunc(totalXp));
    let level = 1;
    let accumulated = 0;
    while (level < MAX_PLAYER_LEVEL) {
      const needed = this.getXpRequiredForNextLevel(level);
      if (xp < accumulated + needed) {
        break;
      }
      accumulated += needed;
      level++;
    }
    return level;
  }

  public getRankTitle(level?: number): string {
    const lvl = level ?? this.saveManager.getData().level;
    let title = MILITARY_RANKS[0].title;
    for (const entry of MILITARY_RANKS) {
      if (lvl >= entry.minLevel) {
        title = entry.title;
      }
    }
    return title;
  }

  public getXpProgress(): XpProgressInfo {
    const data = this.saveManager.getData();
    const level = this.computeLevelFromTotalXp(data.xp);
    const rankTitle = this.getRankTitle(level);
    if (level >= MAX_PLAYER_LEVEL) {
      return {
        level,
        totalXp: data.xp,
        currentLevelXp: 0,
        xpForNextLevel: 0,
        progressRatio: 1,
        rankTitle,
      };
    }
    const floorXp = this.getCumulativeXpForLevel(level);
    const xpForNextLevel = this.getXpRequiredForNextLevel(level);
    const currentLevelXp = Math.max(0, data.xp - floorXp);
    return {
      level,
      totalXp: data.xp,
      currentLevelXp,
      xpForNextLevel,
      progressRatio: Math.min(1, currentLevelXp / xpForNextLevel),
      rankTitle,
    };
  }

  /**
   * Award XP, compute any level-ups, and emit `'progression:level_up'` when advancing.
   */
  public addXp(amount: number): {
    totalXp: number;
    previousLevel: number;
    newLevel: number;
    leveledUp: boolean;
  } {
    const delta = Math.max(0, Math.trunc(amount));
    const before = this.saveManager.getData();
    const previousLevel = before.level;
    if (delta === 0) {
      return {
        totalXp: before.xp,
        previousLevel,
        newLevel: previousLevel,
        leveledUp: false,
      };
    }

    let newLevel = previousLevel;
    const updated = this.saveManager.update((draft) => {
      draft.xp += delta;
      newLevel = this.computeLevelFromTotalXp(draft.xp);
      draft.level = newLevel;
    });

    if (newLevel > previousLevel) {
      this.eventBus?.emit('progression:level_up', {
        previousLevel,
        newLevel,
        rankTitle: this.getRankTitle(newLevel),
      });
    }

    return {
      totalXp: updated.xp,
      previousLevel,
      newLevel,
      leveledUp: newLevel > previousLevel,
    };
  }

  // ============================================================================
  // Survival Credits Economy
  // ============================================================================

  public getCredits(): number {
    return this.saveManager.getData().credits;
  }

  public addCredits(amount: number): number {
    const delta = Math.max(0, Math.trunc(amount));
    if (delta === 0) return this.getCredits();

    const updated = this.saveManager.update((draft) => {
      draft.credits += delta;
    });
    this.eventBus?.emit('progression:credits_changed', {
      credits: updated.credits,
      delta,
    });
    return updated.credits;
  }

  public spendCredits(amount: number): boolean {
    const cost = Math.max(0, Math.trunc(amount));
    const current = this.getCredits();
    if (cost > current) {
      return false;
    }
    if (cost === 0) {
      return true;
    }
    const updated = this.saveManager.update((draft) => {
      draft.credits = Math.max(0, draft.credits - cost);
    });
    this.eventBus?.emit('progression:credits_changed', {
      credits: updated.credits,
      delta: -cost,
    });
    return true;
  }

  // ============================================================================
  // Weapons Unlock & 5-Tier Upgrades
  // ============================================================================

  public isWeaponUnlocked(weaponId: WeaponId): boolean {
    return this.saveManager.getData().unlockedWeapons.includes(weaponId);
  }

  public getWeaponUnlockCost(weaponId: WeaponId): number {
    return WEAPON_UNLOCK_COSTS[weaponId];
  }

  public unlockWeapon(weaponId: WeaponId): boolean {
    if (!ALL_WEAPON_IDS.includes(weaponId)) return false;
    if (this.isWeaponUnlocked(weaponId)) return true;

    const cost = this.getWeaponUnlockCost(weaponId);
    if (!this.spendCredits(cost)) {
      return false;
    }

    const newlyUnlockedAchievements: AchievementState[] = [];
    this.saveManager.update((draft) => {
      if (!draft.unlockedWeapons.includes(weaponId)) {
        draft.unlockedWeapons.push(weaponId);
      }
      this.evaluateAchievementsInPlace(draft, newlyUnlockedAchievements);
    });

    this.eventBus?.emit('progression:weapon_unlocked', { weaponId });
    this.emitUnlockedAchievements(newlyUnlockedAchievements);
    return true;
  }

  public equipWeapon(weaponId: WeaponId): boolean {
    if (!this.isWeaponUnlocked(weaponId)) return false;
    this.saveManager.update((draft) => {
      draft.equippedWeapon = weaponId;
    });
    this.eventBus?.emit('weapon:switched', { weaponId });
    return true;
  }

  public getWeaponUpgradeLevel(weaponId: WeaponId, stat: UpgradeStat): number {
    return this.saveManager.getData().weaponUpgrades[weaponId][stat];
  }

  public getWeaponUpgradeCost(
    weaponId: WeaponId,
    stat: UpgradeStat,
  ): number | null {
    const currentTier = this.getWeaponUpgradeLevel(weaponId, stat);
    if (currentTier >= MAX_WEAPON_UPGRADE_TIER) {
      return null;
    }
    const base = WEAPON_BASE_UPGRADE_COSTS[weaponId];
    return Math.round(base * Math.pow(1.45, currentTier));
  }

  public upgradeWeapon(weaponId: WeaponId, stat: UpgradeStat): boolean {
    if (!this.isWeaponUnlocked(weaponId)) return false;
    const cost = this.getWeaponUpgradeCost(weaponId, stat);
    if (cost === null) return false;
    if (!this.spendCredits(cost)) return false;

    let newTier = 0;
    const newlyUnlockedAchievements: AchievementState[] = [];
    this.saveManager.update((draft) => {
      const next = Math.min(
        MAX_WEAPON_UPGRADE_TIER,
        draft.weaponUpgrades[weaponId][stat] + 1,
      );
      draft.weaponUpgrades[weaponId][stat] = next;
      newTier = next;
      this.evaluateAchievementsInPlace(draft, newlyUnlockedAchievements);
    });

    this.eventBus?.emit('progression:weapon_upgraded', {
      weaponId,
      stat,
      level: newTier,
    });
    this.emitUnlockedAchievements(newlyUnlockedAchievements);
    return true;
  }

  public getWeaponMultipliers(weaponId: WeaponId): WeaponStatMultipliers {
    const levels = this.saveManager.getData().weaponUpgrades[weaponId];
    return {
      damageMultiplier: Number((1 + levels.damage * 0.14).toFixed(4)),
      fireRateMultiplier: Number((1 + levels.fireRate * 0.09).toFixed(4)),
      reloadSpeedMultiplier: Number((1 + levels.reloadSpeed * 0.14).toFixed(4)),
      reloadTimeMultiplier: Number(
        Math.max(0.45, 1 - levels.reloadSpeed * 0.09).toFixed(4),
      ),
      magSizeMultiplier: Number((1 + levels.magSize * 0.12).toFixed(4)),
    };
  }

  // ============================================================================
  // 4-Tier Operator Suit Upgrades
  // ============================================================================

  public getSuitUpgradeLevel(stat: SuitUpgradeStat): number {
    return this.saveManager.getData().suitUpgrades[stat];
  }

  public getSuitUpgradeCost(stat: SuitUpgradeStat): number | null {
    const currentTier = this.getSuitUpgradeLevel(stat);
    if (currentTier >= MAX_SUIT_UPGRADE_TIER) {
      return null;
    }
    const base = SUIT_BASE_UPGRADE_COSTS[stat];
    return Math.round(base * Math.pow(1.55, currentTier));
  }

  public upgradeSuit(stat: SuitUpgradeStat): boolean {
    const cost = this.getSuitUpgradeCost(stat);
    if (cost === null) return false;
    if (!this.spendCredits(cost)) return false;

    let newTier = 0;
    this.saveManager.update((draft) => {
      const next = Math.min(MAX_SUIT_UPGRADE_TIER, draft.suitUpgrades[stat] + 1);
      draft.suitUpgrades[stat] = next;
      newTier = next;
    });

    this.eventBus?.emit('progression:suit_upgraded', {
      stat,
      level: newTier,
    });
    return true;
  }

  public getSuitStats(): CalculatedSuitStats {
    const suit = this.saveManager.getData().suitUpgrades;
    return {
      maxHealth: 100 + suit.maxHealth * 25,
      maxArmor: 50 + suit.maxArmor * 25,
      moveSpeedMultiplier: Number((1 + suit.moveSpeed * 0.06).toFixed(4)),
      healthRegenPerSec: Number((suit.healthRegen * 1.5).toFixed(2)),
    };
  }

  // ============================================================================
  // 5 Character Skins
  // ============================================================================

  public getSkinDefinitions(): SkinDefinition[] {
    return ALL_SKIN_IDS.map((id) => SKIN_DEFINITIONS[id]);
  }

  public getSkinDefinition(skinId: SkinId): SkinDefinition {
    return SKIN_DEFINITIONS[skinId];
  }

  public isSkinUnlocked(skinId: SkinId): boolean {
    return this.saveManager.getData().unlockedSkins.includes(skinId);
  }

  public unlockSkin(skinId: SkinId): boolean {
    if (!ALL_SKIN_IDS.includes(skinId)) return false;
    if (this.isSkinUnlocked(skinId)) return true;

    const def = SKIN_DEFINITIONS[skinId];
    const data = this.saveManager.getData();
    if (data.level < def.requiredLevel) {
      return false;
    }
    if (!this.spendCredits(def.cost)) {
      return false;
    }

    this.saveManager.update((draft) => {
      if (!draft.unlockedSkins.includes(skinId)) {
        draft.unlockedSkins.push(skinId);
      }
    });
    this.eventBus?.emit('progression:skin_unlocked', { skinId });
    return true;
  }

  public equipSkin(skinId: SkinId): boolean {
    if (!this.isSkinUnlocked(skinId)) return false;
    this.saveManager.update((draft) => {
      draft.equippedSkin = skinId;
    });
    this.eventBus?.emit('progression:skin_equipped', { skinId });
    return true;
  }

  public getEquippedSkin(): SkinDefinition {
    const equipped = this.saveManager.getData().equippedSkin;
    return SKIN_DEFINITIONS[equipped] ?? SKIN_DEFINITIONS.spec_ops;
  }

  // ============================================================================
  // 3 Rotating Daily Missions
  // ============================================================================

  private ensureDailyMissionsInPlace(draft: SaveData, dateKey: string): void {
    const hasValidCurrentSet =
      draft.dailyMissions.length === 3 &&
      draft.dailyMissions.every((m) => m.dateKey === dateKey);
    if (hasValidCurrentSet) {
      return;
    }

    const seed = hashDateKey(dateKey);
    const selected: DailyMissionTemplate[] = [];
    const usedMetrics = new Set<DailyMissionMetric>();

    for (let offset = 0; offset < DAILY_MISSION_TEMPLATES.length && selected.length < 3; offset++) {
      const candidate =
        DAILY_MISSION_TEMPLATES[(seed + offset) % DAILY_MISSION_TEMPLATES.length];
      if (!usedMetrics.has(candidate.metric)) {
        usedMetrics.add(candidate.metric);
        selected.push(candidate);
      }
    }

    draft.dailyMissions = selected.map((tpl) => ({
      id: `${tpl.idPrefix}_${dateKey}`,
      title: tpl.title,
      description: tpl.description,
      metric: tpl.metric,
      target: tpl.target,
      progress: 0,
      rewardCredits: tpl.rewardCredits,
      rewardXp: tpl.rewardXp,
      completed: false,
      claimed: false,
      dateKey,
    }));
  }

  public getDailyMissions(dateKey = formatUtcDateKey()): DailyMissionState[] {
    const current = this.saveManager.getData().dailyMissions;
    if (current.length !== 3 || current.some((m) => m.dateKey !== dateKey)) {
      return this.syncCatalogs(dateKey).dailyMissions;
    }
    return current;
  }

  public claimDailyMissionReward(missionId: string): {
    claimed: boolean;
    credits: number;
    xp: number;
  } {
    const current = this.saveManager.getData();
    const targetMission = current.dailyMissions.find((m) => m.id === missionId);
    if (!targetMission || !targetMission.completed || targetMission.claimed) {
      return { claimed: false, credits: 0, xp: 0 };
    }

    let claimedMissionSnapshot: DailyMissionState | null = null;
    this.saveManager.update((draft) => {
      const mission = draft.dailyMissions.find((m) => m.id === missionId);
      if (mission && mission.completed && !mission.claimed) {
        mission.claimed = true;
        claimedMissionSnapshot = { ...mission };
      }
    });

    if (!claimedMissionSnapshot) {
      return { claimed: false, credits: 0, xp: 0 };
    }

    this.addCredits(targetMission.rewardCredits);
    this.addXp(targetMission.rewardXp);
    this.eventBus?.emit('progression:daily_claimed', {
      mission: claimedMissionSnapshot,
      credits: targetMission.rewardCredits,
      xp: targetMission.rewardXp,
    });

    return {
      claimed: true,
      credits: targetMission.rewardCredits,
      xp: targetMission.rewardXp,
    };
  }

  // ============================================================================
  // 12 Achievements & Combat Progress Tracking
  // ============================================================================

  private mergeAchievementCatalogInPlace(draft: SaveData): void {
    const existingById = new Map<string, AchievementState>();
    for (const ach of draft.achievements) {
      existingById.set(ach.id, ach);
    }

    draft.achievements = ACHIEVEMENT_CATALOG.map((def) => {
      const existing = existingById.get(def.id);
      const progress = existing
        ? Math.min(def.target, Math.max(0, existing.progress))
        : 0;
      const unlocked = existing?.unlocked === true || progress >= def.target;
      return {
        id: def.id,
        title: def.title,
        description: def.description,
        target: def.target,
        progress: unlocked ? def.target : progress,
        rewardCredits: def.rewardCredits,
        rewardXp: def.rewardXp,
        unlocked,
        unlockedAt: unlocked ? (existing?.unlockedAt ?? Date.now()) : null,
      };
    });
  }

  private evaluateAchievementsInPlace(
    draft: SaveData,
    newlyUnlocked: AchievementState[],
    extraBossKills = 0,
  ): void {
    this.mergeAchievementCatalogInPlace(draft);

    let highestWeaponTier = 0;
    for (const w of ALL_WEAPON_IDS) {
      const u = draft.weaponUpgrades[w];
      highestWeaponTier = Math.max(
        highestWeaponTier,
        u.damage,
        u.fireRate,
        u.reloadSpeed,
        u.magSize,
      );
    }

    const metricById: Record<string, number> = {
      first_blood: draft.lifetimeKills,
      street_sweeper: draft.lifetimeKills,
      exterminator: draft.lifetimeKills,
      deadeye_marksman: draft.lifetimeHeadshots,
      hold_the_line: draft.bestSurvivalWave,
      last_survivor: draft.bestSurvivalWave,
      giant_killer: Math.max(
        extraBossKills,
        draft.bestBossRushCleared,
        draft.bestSurvivalWave >= 5 ? 1 : 0,
      ),
      apex_predator: draft.bestBossRushCleared,
      sector_operative: draft.completedCampaignMissions.length,
      dead_zone_liberator: draft.completedCampaignMissions.length,
      full_arsenal: draft.unlockedWeapons.length,
      master_armorer: highestWeaponTier,
    };

    for (const ach of draft.achievements) {
      const computedProgress = metricById[ach.id];
      if (typeof computedProgress === 'number') {
        ach.progress = Math.min(
          ach.target,
          Math.max(ach.progress, computedProgress),
        );
      }
      if (!ach.unlocked && ach.progress >= ach.target) {
        ach.unlocked = true;
        ach.progress = ach.target;
        ach.unlockedAt = Date.now();
        draft.credits += ach.rewardCredits;
        draft.xp += ach.rewardXp;
        draft.level = this.computeLevelFromTotalXp(draft.xp);
        newlyUnlocked.push({ ...ach });
      }
    }
  }

  private emitUnlockedAchievements(unlockedList: AchievementState[]): void {
    for (const achievement of unlockedList) {
      this.eventBus?.emit('progression:achievement_unlocked', { achievement });
    }
  }

  public getAchievements(): AchievementState[] {
    return this.saveManager.getData().achievements;
  }

  /**
   * Record incremental combat metrics (kills, headshots, waves, bosses, missions),
   * advancing Daily Missions and Achievements automatically.
   */
  public recordCombatProgress(delta: {
    kills?: number;
    headshots?: number;
    wavesSurvived?: number;
    highestWaveReached?: number;
    bossesDefeated?: number;
    bossRushCleared?: number;
    completedCampaignMissionId?: number;
  }): AchievementState[] {
    const kills = Math.max(0, Math.trunc(delta.kills ?? 0));
    const headshots = Math.max(0, Math.trunc(delta.headshots ?? 0));
    const wavesSurvived = Math.max(0, Math.trunc(delta.wavesSurvived ?? 0));
    const highestWaveReached = Math.max(
      0,
      Math.trunc(delta.highestWaveReached ?? 0),
    );
    const bossesDefeated = Math.max(0, Math.trunc(delta.bossesDefeated ?? 0));
    const bossRushCleared = Math.max(0, Math.trunc(delta.bossRushCleared ?? 0));

    const newlyCompletedDailies: DailyMissionState[] = [];
    const newlyUnlockedAchievements: AchievementState[] = [];
    const beforeLevel = this.saveManager.getData().level;
    let afterLevel = beforeLevel;

    this.saveManager.update((draft) => {
      draft.lifetimeKills += kills;
      draft.lifetimeHeadshots += headshots;
      if (highestWaveReached > draft.bestSurvivalWave) {
        draft.bestSurvivalWave = highestWaveReached;
      }
      if (bossRushCleared > draft.bestBossRushCleared) {
        draft.bestBossRushCleared = Math.min(4, bossRushCleared);
      }

      let campaignCompletedCountDelta = 0;
      if (
        typeof delta.completedCampaignMissionId === 'number' &&
        delta.completedCampaignMissionId >= 1 &&
        delta.completedCampaignMissionId <= 10
      ) {
        campaignCompletedCountDelta = 1;
        if (
          !draft.completedCampaignMissions.includes(
            delta.completedCampaignMissionId,
          )
        ) {
          draft.completedCampaignMissions.push(delta.completedCampaignMissionId);
          draft.completedCampaignMissions.sort((a, b) => a - b);
        }
      }

      // Advance Daily Missions
      for (const mission of draft.dailyMissions) {
        if (mission.completed) continue;
        let inc = 0;
        switch (mission.metric) {
          case 'kills':
            inc = kills;
            break;
          case 'headshots':
            inc = headshots;
            break;
          case 'waves':
            inc = wavesSurvived;
            break;
          case 'bosses':
            inc = bossesDefeated;
            break;
          case 'missions':
            inc = campaignCompletedCountDelta;
            break;
        }
        if (inc > 0) {
          mission.progress = Math.min(mission.target, mission.progress + inc);
          if (mission.progress >= mission.target) {
            mission.completed = true;
            newlyCompletedDailies.push({ ...mission });
          }
        }
      }

      this.evaluateAchievementsInPlace(
        draft,
        newlyUnlockedAchievements,
        bossesDefeated,
      );
      afterLevel = draft.level;
    });

    for (const mission of newlyCompletedDailies) {
      this.eventBus?.emit('progression:daily_completed', { mission });
    }
    this.emitUnlockedAchievements(newlyUnlockedAchievements);
    if (afterLevel > beforeLevel) {
      this.eventBus?.emit('progression:level_up', {
        previousLevel: beforeLevel,
        newLevel: afterLevel,
        rankTitle: this.getRankTitle(afterLevel),
      });
    }

    return newlyUnlockedAchievements;
  }

  /**
   * Commit a completed run summary (Survival, Campaign, or Boss Rush),
   * updating personal records, lifetime stats, credits, XP, daily missions, and achievements.
   */
  public recordRunSummary(summary: RunSummary): {
    newAchievements: AchievementState[];
    leveledUp: boolean;
    newLevel: number;
  } {
    this.saveManager.update((draft) => {
      draft.totalRuns += 1;
      if (summary.mode === 'survival') {
        draft.bestSurvivalWave = Math.max(
          draft.bestSurvivalWave,
          summary.wavesSurvived,
        );
        draft.bestSurvivalScore = Math.max(
          draft.bestSurvivalScore,
          summary.score,
        );
        draft.bestSurvivalTimeSec = Math.max(
          draft.bestSurvivalTimeSec,
          summary.survivalTimeSec,
        );
      } else if (summary.mode === 'boss_rush') {
        draft.bestBossRushCleared = Math.max(
          draft.bestBossRushCleared,
          Math.min(4, summary.bossesDefeated),
        );
      }
    });

    const newAchievements = this.recordCombatProgress({
      kills: summary.kills,
      headshots: summary.headshots,
      wavesSurvived: summary.mode === 'survival' ? summary.wavesSurvived : 0,
      highestWaveReached:
        summary.mode === 'survival' ? summary.wavesSurvived : 0,
      bossesDefeated: summary.bossesDefeated,
      bossRushCleared:
        summary.mode === 'boss_rush' ? summary.bossesDefeated : 0,
      completedCampaignMissionId:
        summary.mode === 'campaign' && summary.victory
          ? summary.missionId
          : undefined,
    });

    if (summary.creditsEarned > 0) {
      this.addCredits(summary.creditsEarned);
    }
    const xpRes = this.addXp(summary.xpEarned);

    return {
      newAchievements,
      leveledUp: xpRes.leveledUp,
      newLevel: xpRes.newLevel,
    };
  }
}
