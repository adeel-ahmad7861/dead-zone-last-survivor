/**
 * Canonical shared TypeScript contracts for Dead Zone: Last Survivor.
 */

export type WeaponId = 'pistol' | 'rifle' | 'shotgun' | 'sniper' | 'heavy';

export const ALL_WEAPON_IDS: readonly WeaponId[] = [
  'pistol',
  'rifle',
  'shotgun',
  'sniper',
  'heavy',
] as const;

export type EnemyType =
  | 'walker'
  | 'runner'
  | 'tank'
  | 'exploder'
  | 'mutant'
  | 'boss_warden'
  | 'boss_colossus'
  | 'boss_matriarch'
  | 'boss_zero';

export type BossEnemyType =
  | 'boss_warden'
  | 'boss_colossus'
  | 'boss_matriarch'
  | 'boss_zero';

export const ALL_ENEMY_TYPES: readonly EnemyType[] = [
  'walker',
  'runner',
  'tank',
  'exploder',
  'mutant',
  'boss_warden',
  'boss_colossus',
  'boss_matriarch',
  'boss_zero',
] as const;

export type GameMode = 'survival' | 'campaign' | 'boss_rush';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type MobileControlsMode = 'auto' | 'on' | 'off';

export type SkinId =
  | 'spec_ops'
  | 'hazmat'
  | 'crimson_vanguard'
  | 'desert_ranger'
  | 'nightfall';

export const ALL_SKIN_IDS: readonly SkinId[] = [
  'spec_ops',
  'hazmat',
  'crimson_vanguard',
  'desert_ranger',
  'nightfall',
] as const;

export type PickupType = 'health' | 'armor' | 'ammo' | 'heavy_ammo' | 'credits';

export type UpgradeStat = 'damage' | 'fireRate' | 'reloadSpeed' | 'magSize';

export const ALL_UPGRADE_STATS: readonly UpgradeStat[] = [
  'damage',
  'fireRate',
  'reloadSpeed',
  'magSize',
] as const;

export type SuitUpgradeStat =
  | 'maxHealth'
  | 'maxArmor'
  | 'moveSpeed'
  | 'healthRegen';

export const ALL_SUIT_UPGRADE_STATS: readonly SuitUpgradeStat[] = [
  'maxHealth',
  'maxArmor',
  'moveSpeed',
  'healthRegen',
] as const;

/**
 * 5-tier upgrade levels per weapon stat (0 = stock, 5 = max tier).
 */
export interface WeaponUpgradeLevels {
  damage: number;
  fireRate: number;
  reloadSpeed: number;
  magSize: number;
}

/**
 * 4-tier operator suit upgrade levels (0 = stock, 4 = max tier).
 */
export interface SuitUpgradeLevels {
  maxHealth: number;
  maxArmor: number;
  moveSpeed: number;
  healthRegen: number;
}

export interface PlayerSettings {
  musicVolume: number;
  sfxVolume: number;
  mouseSensitivity: number;
  graphicsQuality: GraphicsQuality;
  mobileControls: MobileControlsMode;
  healthRegenEnabled: boolean;
  muted?: boolean;
}

export type DailyMissionMetric =
  | 'kills'
  | 'headshots'
  | 'waves'
  | 'bosses'
  | 'missions';

export interface DailyMissionState {
  id: string;
  title: string;
  description: string;
  metric: DailyMissionMetric;
  target: number;
  progress: number;
  rewardCredits: number;
  rewardXp: number;
  completed: boolean;
  claimed: boolean;
  dateKey: string;
}

export interface AchievementState {
  id: string;
  title: string;
  description: string;
  target: number;
  progress: number;
  rewardCredits: number;
  rewardXp: number;
  unlocked: boolean;
  unlockedAt: number | null;
}

export interface SkinDefinition {
  id: SkinId;
  name: string;
  description: string;
  cost: number;
  requiredLevel: number;
  primaryColor: string;
  secondaryColor: string;
  armorColor: string;
  accentColor: string;
  visorColor: string;
}

export interface SaveData {
  version: 1;
  xp: number;
  level: number;
  credits: number;
  unlockedWeapons: WeaponId[];
  equippedWeapon: WeaponId;
  weaponUpgrades: Record<WeaponId, WeaponUpgradeLevels>;
  suitUpgrades: SuitUpgradeLevels;
  unlockedSkins: SkinId[];
  equippedSkin: SkinId;
  completedCampaignMissions: number[];
  bestSurvivalWave: number;
  bestSurvivalScore: number;
  bestSurvivalTimeSec: number;
  bestBossRushCleared: number;
  lifetimeKills: number;
  lifetimeHeadshots: number;
  totalRuns: number;
  dailyMissions: DailyMissionState[];
  achievements: AchievementState[];
  settings: PlayerSettings;
}

export interface HUDObjectiveInfo {
  title: string;
  description: string;
  current: number;
  target: number;
  completed: boolean;
}

export interface HUDBossInfo {
  name: string;
  type: EnemyType;
  health: number;
  maxHealth: number;
}

export interface RadarBlip {
  dx: number;
  dz: number;
  kind: 'enemy' | 'boss' | 'objective';
}

export interface HUDState {
  mode: GameMode;
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  stamina: number;
  maxStamina: number;
  activeWeapon: WeaponId;
  weaponName: string;
  unlockedWeapons: WeaponId[];
  magAmmo: number;
  magCapacity: number;
  reserveAmmo: number;
  isReloading: boolean;
  reloadProgress: number;
  isAiming: boolean;
  crosshairSpread: number;
  wave: number;
  remainingEnemies: number;
  isPrepPhase: boolean;
  prepCountdownSec: number;
  elapsedTimeSec: number;
  kills: number;
  headshots: number;
  score: number;
  credits: number;
  runCreditsEarned: number;
  interactPrompt: string | null;
  objective?: HUDObjectiveInfo | null;
  boss?: HUDBossInfo | null;
  fps?: number;
  cameraYaw?: number;
  zoomFactor?: number;
  radarBlips?: RadarBlip[];
}

export interface RunSummary {
  mode: GameMode;
  victory: boolean;
  missionId?: number;
  missionTitle?: string;
  score: number;
  wavesSurvived: number;
  bossesDefeated: number;
  kills: number;
  headshots: number;
  survivalTimeSec: number;
  creditsEarned: number;
  xpEarned: number;
  unlockedNextMission?: number | null;
  newAchievements?: string[];
  canRevive?: boolean;
}

export interface GameEventMap {
  'save:updated': { save: SaveData };
  'save:reset': { save: SaveData };
  'progression:level_up': { previousLevel: number; newLevel: number; rankTitle: string };
  'progression:credits_changed': { credits: number; delta: number };
  'progression:weapon_unlocked': { weaponId: WeaponId };
  'progression:weapon_upgraded': { weaponId: WeaponId; stat: UpgradeStat; level: number };
  'progression:suit_upgraded': { stat: SuitUpgradeStat; level: number };
  'progression:skin_unlocked': { skinId: SkinId };
  'progression:skin_equipped': { skinId: SkinId };
  'progression:daily_completed': { mission: DailyMissionState };
  'progression:daily_claimed': { mission: DailyMissionState; credits: number; xp: number };
  'progression:achievement_unlocked': { achievement: AchievementState };
  'sdk:mute_changed': { muted: boolean };
  'sdk:ad_started': { adType: 'midroll' | 'rewarded' };
  'sdk:ad_finished': { adType: 'midroll' | 'rewarded'; rewarded: boolean };
  'player:damaged': { amount: number; health: number; armor: number; angleRad?: number };
  'player:healed': { amount: number; health: number };
  'player:died': Record<string, never>;
  'weapon:fired': { weaponId: WeaponId; magAmmo: number; reserveAmmo: number };
  'weapon:reload_start': { weaponId: WeaponId; durationSec: number };
  'weapon:reload_complete': { weaponId: WeaponId; magAmmo: number; reserveAmmo: number };
  'weapon:switched': { weaponId: WeaponId };
  'enemy:hit': { enemyType: EnemyType; damage: number; headshot: boolean };
  'enemy:killed': { enemyType: EnemyType; headshot: boolean; creditsReward: number; xpReward: number };
  'wave:started': { wave: number; totalEnemies: number; isBossWave: boolean };
  'wave:cleared': { wave: number; rewardCredits: number; prepDurationSec: number };
  'pickup:collected': { type: PickupType; amount: number };
  [event: string]: unknown;
}
