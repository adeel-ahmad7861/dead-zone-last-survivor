import type { BossEnemyType, EnemyType } from '../types/contracts';
import type { MissionNodeType } from '../world/AbandonedCityMap';

export type CampaignObjectiveKind =
  | 'exterminate'
  | 'collect_crates'
  | 'generator_holdout'
  | 'tank_siege'
  | 'boss_hunt'
  | 'purge_cysts'
  | 'uplink_hold'
  | 'survive_ambush'
  | 'barricade_defense'
  | 'final_boss';

export interface MissionEnemyWaveEntry {
  type: EnemyType;
  count: number;
}

export interface CampaignMissionConfig {
  id: number; // 1..10
  codeName: string;
  title: string;
  sectorLocation: string;
  briefing: string;
  objectiveTitle: string;
  objectiveDescription: string;
  objectiveKind: CampaignObjectiveKind;
  /** Target count or seconds required to satisfy primary objective */
  objectiveTarget: number;
  /** Interactive 3D map nodes activated for this mission, if any */
  activeNodeType: MissionNodeType | null;
  /** Number of interactive nodes used from the map (e.g. 1 or 3 generators, 3 crates, 3 cysts, 2 uplinks) */
  activeNodeCount: number;
  /** Holdout duration in seconds if objective includes a timer */
  holdDurationSec?: number;
  /** Specific boss spawned during or at climax of mission */
  bossType?: BossEnemyType;
  /** Specific elite target enemy type counted by objective (e.g., 'tank' or 'mutant') */
  targetEnemyType?: EnemyType;
  /** Initial & reinforcement enemy roster */
  enemyRoster: MissionEnemyWaveEntry[];
  /** Continuous trickle spawns while an objective (crates/uplinks/holdout) remains unfinished */
  ambientTrickleTypes?: EnemyType[];
  maxConcurrentEnemies: number;
  spawnIntervalSec: number;
  healthScale: number;
  speedScale: number;
  damageScale: number;
  rewardCredits: number;
  rewardXp: number;
}

export const CAMPAIGN_MISSIONS: readonly CampaignMissionConfig[] = [
  {
    id: 1,
    codeName: 'OP-01',
    title: 'Sector 07 Breach',
    sectorLocation: 'Checkpoint Alpha Perimeter',
    briefing:
      'Quarantine containment has failed along the northern boulevard. Sweep Checkpoint Alpha and eliminate every breach infected.',
    objectiveTitle: 'Exterminate Breach Infected',
    objectiveDescription: 'Eliminate all 14 infected inside Checkpoint Alpha.',
    objectiveKind: 'exterminate',
    objectiveTarget: 14,
    activeNodeType: null,
    activeNodeCount: 0,
    enemyRoster: [
      { type: 'walker', count: 11 },
      { type: 'runner', count: 3 },
    ],
    maxConcurrentEnemies: 8,
    spawnIntervalSec: 1.15,
    healthScale: 0.95,
    speedScale: 0.96,
    damageScale: 0.9,
    rewardCredits: 220,
    rewardXp: 260,
  },
  {
    id: 2,
    codeName: 'OP-02',
    title: 'Scavenger Run',
    sectorLocation: 'Abandoned Transit Plaza',
    briefing:
      'Medical and ordnance caches were abandoned during the evacuation. Recover all 3 Military Supply Crates under infected pressure.',
    objectiveTitle: 'Recover Military Supply Crates',
    objectiveDescription: 'Approach and collect 3 Supply Crates with [E].',
    objectiveKind: 'collect_crates',
    objectiveTarget: 3,
    activeNodeType: 'supply_crate',
    activeNodeCount: 3,
    enemyRoster: [
      { type: 'walker', count: 10 },
      { type: 'runner', count: 6 },
    ],
    ambientTrickleTypes: ['walker', 'runner'],
    maxConcurrentEnemies: 9,
    spawnIntervalSec: 1.35,
    healthScale: 1.0,
    speedScale: 1.0,
    damageScale: 0.95,
    rewardCredits: 280,
    rewardXp: 320,
  },
  {
    id: 3,
    codeName: 'OP-03',
    title: 'Blackout Protocol',
    sectorLocation: 'Substation Auxiliary Grid',
    briefing:
      'Sector floodlights are failing. Restart the primary Emergency Power Generator and defend the grid until voltage stabilizes.',
    objectiveTitle: 'Repair & Defend Generator',
    objectiveDescription:
      'Start the Generator with [E], then hold out for 30 seconds.',
    objectiveKind: 'generator_holdout',
    objectiveTarget: 30,
    activeNodeType: 'generator',
    activeNodeCount: 1,
    holdDurationSec: 30,
    enemyRoster: [
      { type: 'walker', count: 12 },
      { type: 'runner', count: 8 },
    ],
    ambientTrickleTypes: ['walker', 'runner'],
    maxConcurrentEnemies: 10,
    spawnIntervalSec: 1.25,
    healthScale: 1.02,
    speedScale: 1.02,
    damageScale: 1.0,
    rewardCredits: 340,
    rewardXp: 400,
  },
  {
    id: 4,
    codeName: 'OP-04',
    title: 'Iron Checkpoint',
    sectorLocation: 'Military Checkpoint Bravo',
    briefing:
      'Heavily armored riot-infected Juggernauts have breached the southern barricade. Eliminate all 3 Armored Tanks and clear their vanguard.',
    objectiveTitle: 'Neutralize Armored Tanks',
    objectiveDescription: 'Eliminate all 3 Armored Tank juggernauts.',
    objectiveKind: 'tank_siege',
    objectiveTarget: 3,
    activeNodeType: null,
    activeNodeCount: 0,
    targetEnemyType: 'tank',
    enemyRoster: [
      { type: 'tank', count: 3 },
      { type: 'walker', count: 9 },
      { type: 'runner', count: 6 },
    ],
    maxConcurrentEnemies: 10,
    spawnIntervalSec: 1.3,
    healthScale: 1.05,
    speedScale: 1.02,
    damageScale: 1.02,
    rewardCredits: 420,
    rewardXp: 490,
  },
  {
    id: 5,
    codeName: 'OP-05',
    title: 'The Riot Warden',
    sectorLocation: 'Central Quarantine Plaza',
    briefing:
      'Former quarantine commander Marcus Vance has mutated into an armored colossus leading the horde. Terminate The Riot Warden.',
    objectiveTitle: 'Defeat The Riot Warden',
    objectiveDescription: 'Eliminate The Riot Warden mini-boss and surviving escorts.',
    objectiveKind: 'boss_hunt',
    objectiveTarget: 1,
    activeNodeType: null,
    activeNodeCount: 0,
    bossType: 'boss_warden',
    enemyRoster: [
      { type: 'boss_warden', count: 1 },
      { type: 'walker', count: 8 },
      { type: 'runner', count: 5 },
    ],
    maxConcurrentEnemies: 9,
    spawnIntervalSec: 1.4,
    healthScale: 1.05,
    speedScale: 1.04,
    damageScale: 1.04,
    rewardCredits: 550,
    rewardXp: 650,
  },
  {
    id: 6,
    codeName: 'OP-06',
    title: 'Bio-Hazard Purge',
    sectorLocation: 'Contaminated Alleyways',
    briefing:
      'Bioluminescent spore cysts are spawning volatile Exploders across the district. Shoot or purge all 3 Bio-Nest Cysts.',
    objectiveTitle: 'Destroy 3 Bio-Nest Cysts',
    objectiveDescription:
      'Destroy all 3 pulsing Bio-Nest Cysts by shooting them or pressing [E].',
    objectiveKind: 'purge_cysts',
    objectiveTarget: 3,
    activeNodeType: 'bio_cyst',
    activeNodeCount: 3,
    enemyRoster: [
      { type: 'exploder', count: 7 },
      { type: 'walker', count: 9 },
      { type: 'runner', count: 6 },
    ],
    ambientTrickleTypes: ['exploder', 'walker', 'runner'],
    maxConcurrentEnemies: 11,
    spawnIntervalSec: 1.3,
    healthScale: 1.08,
    speedScale: 1.05,
    damageScale: 1.05,
    rewardCredits: 620,
    rewardXp: 740,
  },
  {
    id: 7,
    codeName: 'OP-07',
    title: 'Signal in the Dark',
    sectorLocation: 'Recon Relay Towers',
    briefing:
      'High Command needs telemetry from inside the Dead Zone. Activate and hold proximity uplink at both Radio Uplink Terminals.',
    objectiveTitle: 'Transmit 2 Radio Uplinks',
    objectiveDescription:
      'Activate each Radio Uplink with [E] and stay nearby until upload reaches 100%.',
    objectiveKind: 'uplink_hold',
    objectiveTarget: 2,
    activeNodeType: 'radio_uplink',
    activeNodeCount: 2,
    holdDurationSec: 12, // 12s upload per terminal
    enemyRoster: [
      { type: 'runner', count: 9 },
      { type: 'exploder', count: 5 },
      { type: 'tank', count: 2 },
      { type: 'walker', count: 8 },
    ],
    ambientTrickleTypes: ['runner', 'walker', 'exploder'],
    maxConcurrentEnemies: 11,
    spawnIntervalSec: 1.25,
    healthScale: 1.12,
    speedScale: 1.06,
    damageScale: 1.06,
    rewardCredits: 720,
    rewardXp: 860,
  },
  {
    id: 8,
    codeName: 'OP-08',
    title: 'Nightfall Predators',
    sectorLocation: 'Overturned Bus Choke Point',
    briefing:
      'Chitin-armored Apex Mutants with acid projectiles have entered Sector 07. Survive the ambush and kill 5 Apex Mutants.',
    objectiveTitle: 'Eliminate 5 Apex Mutants',
    objectiveDescription:
      'Hunt down 5 ranged Apex Mutants during the nightfall ambush.',
    objectiveKind: 'survive_ambush',
    objectiveTarget: 5,
    activeNodeType: null,
    activeNodeCount: 0,
    targetEnemyType: 'mutant',
    enemyRoster: [
      { type: 'mutant', count: 5 },
      { type: 'runner', count: 10 },
      { type: 'exploder', count: 4 },
      { type: 'tank', count: 2 },
    ],
    maxConcurrentEnemies: 12,
    spawnIntervalSec: 1.15,
    healthScale: 1.16,
    speedScale: 1.08,
    damageScale: 1.08,
    rewardCredits: 840,
    rewardXp: 1000,
  },
  {
    id: 9,
    codeName: 'OP-09',
    title: 'Last Barricade',
    sectorLocation: 'Full Sector Perimeter Grid',
    briefing:
      'A massive multi-front horde is converging. Bring all 3 Perimeter Power Generators online and clear the 26-infected siege force.',
    objectiveTitle: 'Power All 3 Generators & Repel Siege',
    objectiveDescription:
      'Activate all 3 Power Generators with [E] and eliminate remaining siege forces.',
    objectiveKind: 'barricade_defense',
    objectiveTarget: 3,
    activeNodeType: 'generator',
    activeNodeCount: 3,
    enemyRoster: [
      { type: 'walker', count: 8 },
      { type: 'runner', count: 8 },
      { type: 'exploder', count: 4 },
      { type: 'mutant', count: 4 },
      { type: 'tank', count: 2 },
    ],
    ambientTrickleTypes: ['runner', 'mutant', 'walker'],
    maxConcurrentEnemies: 13,
    spawnIntervalSec: 1.1,
    healthScale: 1.2,
    speedScale: 1.1,
    damageScale: 1.1,
    rewardCredits: 980,
    rewardXp: 1200,
  },
  {
    id: 10,
    codeName: 'OP-10',
    title: 'Operation Dead Zone',
    sectorLocation: 'Ground Zero Hive Epicenter',
    briefing:
      'The Demon King and Inferno Dragon have breached Sector 07. Defeat the ground Demon King and the fire-breathing Dragon to reclaim the city.',
    objectiveTitle: 'Slay the Demon King & Inferno Dragon',
    objectiveDescription:
      'Defeat the Demon King ground boss and the flying Inferno Dragon to clear Sector 07.',
    objectiveKind: 'final_boss',
    objectiveTarget: 1,
    activeNodeType: null,
    activeNodeCount: 0,
    bossType: 'boss_zero',
    enemyRoster: [
      { type: 'boss_colossus', count: 1 },
      { type: 'boss_zero', count: 1 },
      { type: 'mutant', count: 3 },
      { type: 'exploder', count: 4 },
      { type: 'runner', count: 8 },
      { type: 'tank', count: 2 },
    ],
    maxConcurrentEnemies: 12,
    spawnIntervalSec: 1.2,
    healthScale: 1.22,
    speedScale: 1.1,
    damageScale: 1.12,
    rewardCredits: 1500,
    rewardXp: 2000,
  },
] as const;

export function getCampaignMissionById(
  missionId: number
): CampaignMissionConfig | undefined {
  return CAMPAIGN_MISSIONS.find((m) => m.id === missionId);
}

/**
 * Progressive Campaign Unlocking:
 * Mission 1 is always unlocked; Mission N (2..10) requires Mission N-1 completed.
 */
export function isCampaignMissionUnlocked(
  missionId: number,
  completedMissionIds: readonly number[]
): boolean {
  if (missionId <= 1) return true;
  if (missionId > CAMPAIGN_MISSIONS.length) return false;
  return completedMissionIds.includes(missionId - 1);
}
