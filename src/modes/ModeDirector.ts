import * as THREE from 'three';
import { EventBus, globalEventBus } from '../core/EventBus';
import type {
  BossEnemyType,
  EnemyType,
  GameEventMap,
  GameMode,
  HUDObjectiveInfo,
  RunSummary,
} from '../types/contracts';
import type { InteractiveNode } from '../player/PlayerController';
import {
  ENEMY_COMBAT_CONFIGS,
  EnemyManager,
} from '../enemies/EnemyManager';
import type {
  MissionNodeState,
  MissionNodeType,
} from '../world/AbandonedCityMap';
import {
  CAMPAIGN_MISSIONS,
  getCampaignMissionById,
  isCampaignMissionUnlocked,
  type CampaignMissionConfig,
} from './CampaignMissions';

/**
 * Structural adapter matching `AbandonedCityMap`'s interactive mission nodes API
 * while allowing lightweight standalone simulation in headless unit tests.
 */
export interface MissionWorldMapAdapter {
  resetMissionNodes(): void;
  hideAllMissionNodes(): void;
  setMissionNodesActive(
    type: MissionNodeType | 'all',
    visible: boolean,
    highlighted?: boolean
  ): void;
  getMissionNodes(type?: MissionNodeType): MissionNodeState[];
  updateMissionNode(
    id: string,
    patch: Partial<
      Pick<
        MissionNodeState,
        'visible' | 'highlighted' | 'completed' | 'progress' | 'health'
      >
    >
  ): MissionNodeState | null;
  completeMissionNode(id: string): boolean;
  damageMissionNode(
    id: string,
    amount: number
  ): { destroyed: boolean; node: MissionNodeState } | null;
  raycastBioCysts?(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number
  ): { node: MissionNodeState; distance: number; point: THREE.Vector3 } | null;
}

export interface SurvivalWavePlan {
  wave: number;
  title: string;
  isBossWave: boolean;
  bossType: BossEnemyType | null;
  spawnQueue: EnemyType[];
  maxConcurrent: number;
  spawnIntervalSec: number;
  healthMultiplier: number;
  speedMultiplier: number;
  damageMultiplier: number;
  clearRewardCredits: number;
}

export const SURVIVAL_PREP_DURATION_SEC = 8.0;
export const BOSS_RUSH_PREP_DURATION_SEC = 6.0;

export const BOSS_RUSH_GAUNTLET: readonly BossEnemyType[] = [
  'boss_warden',
  'boss_colossus',
  'boss_matriarch',
  'boss_zero',
] as const;

/**
 * Builds deterministic Survival Wave composition matching the specification:
 * - Wave 1: Basic Walkers
 * - Wave 2: More Walkers
 * - Wave 3: Introduces Runners
 * - Wave 4: Introduces Tanks
 * - Wave 5: Mini-Boss (The Riot Warden)
 * - Waves 6-9: Mixed enemies + Exploders & Mutants
 * - Wave 10: Boss (Subject Zero)
 * - Wave 11+: Endless progressive scaling + rotating Bosses every 5 waves
 */
export function buildSurvivalWavePlan(waveNumber: number): SurvivalWavePlan {
  const wave = Math.max(1, Math.floor(waveNumber));
  const queue: EnemyType[] = [];
  let title = `WAVE ${wave}`;
  let isBossWave = false;
  let bossType: BossEnemyType | null = null;

  const pushCount = (type: EnemyType, count: number) => {
    for (let i = 0; i < count; i++) queue.push(type);
  };

  if (wave === 1) {
    title = 'WAVE 1 — OUTBREAK PERIMETER';
    pushCount('walker', 8);
  } else if (wave === 2) {
    title = 'WAVE 2 — RISING DEAD';
    pushCount('walker', 13);
  } else if (wave === 3) {
    title = 'WAVE 3 — FERAL SPRINTERS';
    pushCount('walker', 10);
    pushCount('runner', 6);
  } else if (wave === 4) {
    title = 'WAVE 4 — HEAVY BREACH';
    pushCount('walker', 10);
    pushCount('runner', 6);
    pushCount('tank', 2);
  } else if (wave === 5) {
    title = 'WAVE 5 — MINI-BOSS: THE RIOT WARDEN';
    isBossWave = true;
    bossType = 'boss_warden';
    pushCount('boss_warden', 1);
    pushCount('walker', 8);
    pushCount('runner', 5);
  } else if (wave === 6) {
    title = 'WAVE 6 — VOLATILE CARRIERS';
    pushCount('walker', 10);
    pushCount('runner', 7);
    pushCount('exploder', 4);
    pushCount('tank', 2);
  } else if (wave === 7) {
    title = 'WAVE 7 — APEX MUTATION';
    pushCount('walker', 9);
    pushCount('runner', 8);
    pushCount('exploder', 4);
    pushCount('mutant', 3);
    pushCount('tank', 2);
  } else if (wave === 8) {
    title = 'WAVE 8 — QUARANTINE OVERRUN';
    pushCount('walker', 10);
    pushCount('runner', 9);
    pushCount('exploder', 5);
    pushCount('mutant', 4);
    pushCount('tank', 3);
  } else if (wave === 9) {
    title = 'WAVE 9 — NIGHTMARE SURGE';
    pushCount('walker', 11);
    pushCount('runner', 10);
    pushCount('exploder', 6);
    pushCount('mutant', 5);
    pushCount('tank', 3);
  } else if (wave === 10) {
    title = 'WAVE 10 — BOSS: SUBJECT ZERO';
    isBossWave = true;
    bossType = 'boss_zero';
    pushCount('boss_zero', 1);
    pushCount('mutant', 3);
    pushCount('exploder', 4);
    pushCount('runner', 8);
    pushCount('tank', 2);
  } else {
    // Wave 11+ Endless progressive difficulty scaling
    const extra = wave - 10;
    if (wave % 5 === 0) {
      isBossWave = true;
      const bossIndex = (Math.floor(wave / 5) - 1) % BOSS_RUSH_GAUNTLET.length;
      bossType = BOSS_RUSH_GAUNTLET[bossIndex];
      title = `WAVE ${wave} — APEX BOSS ASSAULT`;
      pushCount(bossType, 1);
    } else {
      title = `WAVE ${wave} — ENDLESS HORDE`;
    }
    pushCount('walker', Math.min(22, 10 + Math.floor(extra * 1.1)));
    pushCount('runner', Math.min(20, 9 + Math.floor(extra * 1.0)));
    pushCount('exploder', Math.min(12, 4 + Math.floor(extra * 0.6)));
    pushCount('mutant', Math.min(12, 4 + Math.floor(extra * 0.65)));
    pushCount('tank', Math.min(8, 2 + Math.floor(extra * 0.4)));
  }

  // Interleave queue deterministically so mixed enemy types arrive in dynamic squads
  const interleaved: EnemyType[] = [];
  if (bossType) {
    const bossPos = queue.indexOf(bossType);
    if (bossPos >= 0) {
      queue.splice(bossPos, 1);
      interleaved.push(bossType);
    }
  }
  while (queue.length > 0) {
    interleaved.push(queue.shift()!);
    if (queue.length > 0) {
      interleaved.push(queue.pop()!);
    }
  }

  const tierSteps = Math.max(0, wave - 1);
  const healthMultiplier = Number(
    (1 + tierSteps * 0.085 + Math.max(0, wave - 10) * 0.04).toFixed(3)
  );
  const speedMultiplier = Number(
    Math.min(1.48, 1 + tierSteps * 0.018).toFixed(3)
  );
  const damageMultiplier = Number(
    Math.min(2.2, 1 + tierSteps * 0.045).toFixed(3)
  );
  const maxConcurrent = Math.min(26, 8 + Math.floor(wave * 1.35));
  const spawnIntervalSec = Math.max(0.48, 1.35 - wave * 0.055);
  const clearRewardCredits = 80 + wave * 32 + (isBossWave ? 180 : 0);

  return {
    wave,
    title,
    isBossWave,
    bossType,
    spawnQueue: interleaved,
    maxConcurrent,
    spawnIntervalSec,
    healthMultiplier,
    speedMultiplier,
    damageMultiplier,
    clearRewardCredits,
  };
}

export interface ModeDirectorUpdateParams {
  dt: number;
  playerPosition: THREE.Vector3;
  playerDead: boolean;
  interactPressed: boolean;
}

export interface ModeAnnouncement {
  title: string;
  subtitle: string;
  timestampSec: number;
}

/**
 * ModeDirector — Orchestrates all 3 playable modes:
 * 1. Survival (Endless progressive waves, 8s prep countdown + [Skip Prep] + supply drops)
 * 2. Campaign (10 handcrafted missions with real interactive & combat objectives)
 * 3. Boss Rush (4-round Boss Gauntlet with rationed supply cache drops between rounds)
 */
export class ModeDirector {
  private readonly enemyManager: EnemyManager;
  private worldMap: MissionWorldMapAdapter | null;
  private readonly eventBus: EventBus<GameEventMap>;

  private mode: GameMode = 'survival';
  private active = false;
  private finished = false;
  private victory = false;

  // Shared run telemetry
  private wave = 1;
  private elapsedTimeSec = 0;
  private kills = 0;
  private headshots = 0;
  private bossesDefeated = 0;
  private score = 0;
  private runCreditsEarned = 0;
  private runXpEarned = 0;

  // Wave & Spawning state
  private spawnQueue: EnemyType[] = [];
  private spawnTimer = 0;
  private spawnIntervalSec = 1.2;
  private maxConcurrentEnemies = 10;
  private currentHealthScale = 1.0;
  private currentSpeedScale = 1.0;
  private currentDamageScale = 1.0;
  private currentWaveClearCredits = 100;

  // Preparation countdown between Survival waves / Boss Rush rounds
  private isPrepPhaseFlag = false;
  private prepCountdownSec = 0;

  // Campaign Mission state
  private activeMission: CampaignMissionConfig | null = null;
  private missionActiveNodes: MissionNodeState[] = [];
  private virtualFallbackNodes: MissionNodeState[] = [];
  private objectiveProgress = 0;
  private objectiveTarget = 1;
  private objectiveCompleted = false;
  private generatorStarted = false;
  private holdTimerSec = 0;
  private activeUplinkId: string | null = null;
  private specificTargetKills = 0;
  private missionBossKilled = false;
  private trickleTimer = 0;

  private latestAnnouncement: ModeAnnouncement | null = null;
  private readonly unsubEnemyKilled: () => void;

  constructor(
    enemyManager: EnemyManager,
    worldMap: MissionWorldMapAdapter | null = null,
    eventBus: EventBus<GameEventMap> = globalEventBus
  ) {
    this.enemyManager = enemyManager;
    this.worldMap = worldMap;
    this.eventBus = eventBus;

    this.unsubEnemyKilled = this.eventBus.on('enemy:killed', (payload) => {
      if (!this.active || this.finished) return;
      this.onEnemyKilled(
        payload.enemyType,
        payload.headshot,
        payload.creditsReward,
        payload.xpReward
      );
    });
  }

  public dispose(): void {
    this.unsubEnemyKilled();
  }

  public setWorldMap(worldMap: MissionWorldMapAdapter | null): void {
    this.worldMap = worldMap;
  }

  // ============================================================================
  // Mode Launchers
  // ============================================================================

  public startSurvival(): void {
    this.resetCommonState('survival');
    this.worldMap?.hideAllMissionNodes();
    this.beginSurvivalWave(1);
  }

  public startCampaignMission(missionId: number): CampaignMissionConfig {
    const config = getCampaignMissionById(missionId) ?? CAMPAIGN_MISSIONS[0];
    this.resetCommonState('campaign');
    this.activeMission = config;
    this.wave = config.id;
    this.objectiveProgress = 0;
    this.objectiveTarget = config.objectiveTarget;
    this.objectiveCompleted = false;
    this.generatorStarted = false;
    this.holdTimerSec = 0;
    this.activeUplinkId = null;
    this.specificTargetKills = 0;
    this.missionBossKilled = false;
    this.trickleTimer = 4.0;

    // Build mission enemy spawn queue
    this.spawnQueue = [];
    for (const entry of config.enemyRoster) {
      for (let i = 0; i < entry.count; i++) {
        this.spawnQueue.push(entry.type);
      }
    }
    this.maxConcurrentEnemies = config.maxConcurrentEnemies;
    this.spawnIntervalSec = config.spawnIntervalSec;
    this.currentHealthScale = config.healthScale;
    this.currentSpeedScale = config.speedScale;
    this.currentDamageScale = config.damageScale;
    this.spawnTimer = 0.25;

    this.setupMissionInteractiveNodes(config);

    this.pushAnnouncement(
      `${config.codeName}: ${config.title.toUpperCase()}`,
      config.objectiveTitle
    );

    this.eventBus.emit('wave:started', {
      wave: config.id,
      totalEnemies: this.spawnQueue.length,
      isBossWave: Boolean(config.bossType),
    });

    return config;
  }

  public startBossRush(): void {
    this.resetCommonState('boss_rush');
    this.worldMap?.hideAllMissionNodes();
    this.beginBossRushRound(1);
  }

  private resetCommonState(mode: GameMode): void {
    this.enemyManager.clearAll();
    this.mode = mode;
    this.active = true;
    this.finished = false;
    this.victory = false;
    this.wave = 1;
    this.elapsedTimeSec = 0;
    this.kills = 0;
    this.headshots = 0;
    this.bossesDefeated = 0;
    this.score = 0;
    this.runCreditsEarned = 0;
    this.runXpEarned = 0;
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.isPrepPhaseFlag = false;
    this.prepCountdownSec = 0;
    this.activeMission = null;
    this.missionActiveNodes = [];
    this.virtualFallbackNodes = [];
  }

  // ============================================================================
  // Frame Update Loop
  // ============================================================================

  public update(params: ModeDirectorUpdateParams): void {
    if (!this.active || this.finished) return;
    const dt = Number.isFinite(params.dt) ? Math.max(0.0001, params.dt) : 0.016;
    this.elapsedTimeSec += dt;

    if (params.playerDead) {
      return;
    }

    // 1. Handle Preparation Phase countdown (Survival & Boss Rush)
    if (this.isPrepPhaseFlag) {
      this.prepCountdownSec -= dt;
      if (this.prepCountdownSec <= 0) {
        this.advanceFromPrepPhase();
      }
      return;
    }

    // 2. Drain Spawn Queue respecting maxConcurrentEnemies & fair spawn distance >= 20m
    if (this.spawnQueue.length > 0) {
      this.spawnTimer -= dt;
      if (
        this.spawnTimer <= 0 &&
        this.enemyManager.getAliveEnemyCount() < this.maxConcurrentEnemies
      ) {
        const nextType = this.spawnQueue.shift()!;
        this.enemyManager.spawnEnemy(
          nextType,
          null,
          {
            healthMultiplier: this.currentHealthScale,
            speedMultiplier: this.currentSpeedScale,
            damageMultiplier: this.currentDamageScale,
          },
          params.playerPosition
        );
        this.spawnTimer = this.spawnIntervalSec;
      }
    }

    // 3. Mode-Specific Progression & Victory/Wave-Clear Evaluation
    if (this.mode === 'survival') {
      this.updateSurvivalProgress(params.playerPosition);
    } else if (this.mode === 'campaign') {
      this.updateCampaignProgress(dt, params.playerPosition, params.interactPressed);
    } else if (this.mode === 'boss_rush') {
      this.updateBossRushProgress(params.playerPosition);
    }
  }

  /**
   * Immediately skips the between-wave 8s preparation countdown (`[Skip Prep]` HUD button).
   */
  public skipPrepPhase(): boolean {
    if (!this.active || !this.isPrepPhaseFlag) return false;
    this.advanceFromPrepPhase();
    return true;
  }

  private advanceFromPrepPhase(): void {
    this.isPrepPhaseFlag = false;
    this.prepCountdownSec = 0;
    if (this.mode === 'survival') {
      this.beginSurvivalWave(this.wave + 1);
    } else if (this.mode === 'boss_rush') {
      this.beginBossRushRound(this.wave + 1);
    }
  }

  // ============================================================================
  // 1. Survival Mode Logic
  // ============================================================================

  private beginSurvivalWave(waveNumber: number): void {
    const plan = buildSurvivalWavePlan(waveNumber);
    this.wave = plan.wave;
    this.spawnQueue = [...plan.spawnQueue];
    this.maxConcurrentEnemies = plan.maxConcurrent;
    this.spawnIntervalSec = plan.spawnIntervalSec;
    this.currentHealthScale = plan.healthMultiplier;
    this.currentSpeedScale = plan.speedMultiplier;
    this.currentDamageScale = plan.damageMultiplier;
    this.currentWaveClearCredits = plan.clearRewardCredits;
    this.spawnTimer = 0.2;
    this.isPrepPhaseFlag = false;
    this.prepCountdownSec = 0;

    this.pushAnnouncement(
      plan.title,
      `${this.spawnQueue.length} HOSTILES INBOUND`
    );

    this.eventBus.emit('wave:started', {
      wave: plan.wave,
      totalEnemies: this.spawnQueue.length,
      isBossWave: plan.isBossWave,
    });
  }

  private updateSurvivalProgress(playerPosition: THREE.Vector3): void {
    if (
      this.spawnQueue.length === 0 &&
      this.enemyManager.getAliveEnemyCount() === 0
    ) {
      // Wave Cleared! Award survival bonus, drop supply cache, start 8s prep phase
      const reward = this.currentWaveClearCredits;
      this.runCreditsEarned += reward;
      this.runXpEarned += Math.round(reward * 0.9);
      this.score += this.wave * 250;

      this.enemyManager.spawnSupplyCache(playerPosition);

      this.isPrepPhaseFlag = true;
      this.prepCountdownSec = SURVIVAL_PREP_DURATION_SEC;

      this.pushAnnouncement(
        `WAVE ${this.wave} CLEARED`,
        `+${reward} CREDITS — SUPPLY DROP DEPLOYED`
      );

      this.eventBus.emit('wave:cleared', {
        wave: this.wave,
        rewardCredits: reward,
        prepDurationSec: SURVIVAL_PREP_DURATION_SEC,
      });
    }
  }

  // ============================================================================
  // 2. Campaign Mode Logic (10 Handcrafted Missions)
  // ============================================================================

  private setupMissionInteractiveNodes(config: CampaignMissionConfig): void {
    this.missionActiveNodes = [];
    this.virtualFallbackNodes = [];

    if (this.worldMap) {
      this.worldMap.resetMissionNodes();
      if (config.activeNodeType && config.activeNodeCount > 0) {
        const candidates = this.worldMap.getMissionNodes(config.activeNodeType);
        const subset = candidates.slice(0, config.activeNodeCount);
        for (const node of subset) {
          this.worldMap.updateMissionNode(node.id, {
            visible: true,
            highlighted: true,
            completed: false,
            progress: 0,
          });
          this.missionActiveNodes.push(node);
        }
      }
      return;
    }

    // Fallback virtual nodes when running without 3D world map (e.g. unit tests)
    if (config.activeNodeType && config.activeNodeCount > 0) {
      const presetOffsets: Array<[number, number]> = [
        [14, -10],
        [-16, 12],
        [6, 18],
      ];
      for (let i = 0; i < config.activeNodeCount; i++) {
        const [ox, oz] = presetOffsets[i % presetOffsets.length];
        const vNode: MissionNodeState = {
          id: `${config.activeNodeType}_${i + 1}`,
          type: config.activeNodeType,
          index: i,
          label: `${config.activeNodeType.toUpperCase()} #${i + 1}`,
          position: new THREE.Vector3(ox, 0, oz),
          interactRadius: 3.2,
          hitRadius: 1.15,
          visible: true,
          highlighted: true,
          completed: false,
          progress: 0,
          health: 180,
          maxHealth: 180,
        };
        this.virtualFallbackNodes.push(vNode);
        this.missionActiveNodes.push(vNode);
      }
    }
  }

  /**
   * Returns active interactive targets formatted for `PlayerController.setInteractiveNodes(...)`
   * so the HUD automatically displays contextual `[E] ...` prompts!
   */
  public getInteractivePromptsForPlayer(): InteractiveNode[] {
    if (this.mode !== 'campaign' || !this.activeMission || this.finished) {
      return [];
    }

    const kind = this.activeMission.objectiveKind;
    const out: InteractiveNode[] = [];

    for (const node of this.missionActiveNodes) {
      if (!node.visible || node.completed) continue;

      if (kind === 'collect_crates' && node.type === 'supply_crate') {
        out.push({
          id: node.id,
          position: node.position,
          radius: node.interactRadius,
          prompt: '[E] COLLECT MILITARY SUPPLY CRATE',
          enabled: true,
        });
      } else if (kind === 'generator_holdout' && node.type === 'generator') {
        if (!this.generatorStarted) {
          out.push({
            id: node.id,
            position: node.position,
            radius: node.interactRadius,
            prompt: '[E] START EMERGENCY GENERATOR',
            enabled: true,
          });
        }
      } else if (kind === 'purge_cysts' && node.type === 'bio_cyst') {
        out.push({
          id: node.id,
          position: node.position,
          radius: node.interactRadius,
          prompt: '[E] PURGE BIO-NEST CYST (OR SHOOT)',
          enabled: true,
        });
      } else if (kind === 'uplink_hold' && node.type === 'radio_uplink') {
        if (this.activeUplinkId !== node.id) {
          out.push({
            id: node.id,
            position: node.position,
            radius: node.interactRadius,
            prompt: '[E] INITIATE RADIO UPLINK',
            enabled: true,
          });
        }
      } else if (kind === 'barricade_defense' && node.type === 'generator') {
        out.push({
          id: node.id,
          position: node.position,
          radius: node.interactRadius,
          prompt: '[E] ACTIVATE BARRICADE GENERATOR',
          enabled: true,
        });
      }
    }

    return out;
  }

  /**
   * Handles gunfire ray hits against Campaign Mission 6 destructible Bio-Nest Cysts!
   */
  public tryShootMissionObjects(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxDist: number,
    damage: number
  ): { hit: boolean; point?: THREE.Vector3; destroyed?: boolean } {
    if (
      this.mode !== 'campaign' ||
      this.activeMission?.objectiveKind !== 'purge_cysts' ||
      this.finished
    ) {
      return { hit: false };
    }

    if (this.worldMap?.raycastBioCysts) {
      const cystHit = this.worldMap.raycastBioCysts(origin, direction, maxDist);
      if (cystHit) {
        const res = this.worldMap.damageMissionNode(cystHit.node.id, damage);
        this.refreshCompletedNodeObjectiveCount();
        return {
          hit: true,
          point: cystHit.point,
          destroyed: res?.destroyed ?? false,
        };
      }
      return { hit: false };
    }

    // Fallback analytical hit against virtual bio_cyst nodes
    for (const node of this.missionActiveNodes) {
      if (node.type !== 'bio_cyst' || node.completed || !node.visible) continue;
      const dx = node.position.x - origin.x;
      const dy = node.position.y + 1.0 - origin.y;
      const dz = node.position.z - origin.z;
      const proj = dx * direction.x + dy * direction.y + dz * direction.z;
      if (proj < 0 || proj > maxDist) continue;
      const perpSq = dx * dx + dy * dy + dz * dz - proj * proj;
      if (perpSq <= node.hitRadius * node.hitRadius) {
        node.health = Math.max(0, node.health - damage);
        node.progress = 1 - node.health / node.maxHealth;
        if (node.health <= 0) {
          node.completed = true;
          node.progress = 1;
        }
        this.refreshCompletedNodeObjectiveCount();
        return {
          hit: true,
          point: origin.clone().addScaledVector(direction, proj),
          destroyed: node.completed,
        };
      }
    }

    return { hit: false };
  }

  private updateCampaignProgress(
    dt: number,
    playerPosition: THREE.Vector3,
    interactPressed: boolean
  ): void {
    const mission = this.activeMission;
    if (!mission) return;

    // Handle [E] interaction with mission nodes
    if (interactPressed) {
      this.handleMissionInteraction(playerPosition);
    }

    // Ambient trickle spawns while interactive objective is still incomplete
    if (
      !this.objectiveCompleted &&
      mission.ambientTrickleTypes &&
      mission.ambientTrickleTypes.length > 0 &&
      this.spawnQueue.length === 0
    ) {
      this.trickleTimer -= dt;
      if (
        this.trickleTimer <= 0 &&
        this.enemyManager.getAliveEnemyCount() <
          Math.max(4, Math.floor(mission.maxConcurrentEnemies * 0.65))
      ) {
        const idx =
          Math.floor(this.elapsedTimeSec * 7) %
          mission.ambientTrickleTypes.length;
        this.spawnQueue.push(mission.ambientTrickleTypes[idx]);
        this.trickleTimer = 3.6;
      }
    }

    switch (mission.objectiveKind) {
      case 'exterminate': {
        this.objectiveProgress = Math.min(mission.objectiveTarget, this.kills);
        if (
          this.kills >= mission.objectiveTarget &&
          this.spawnQueue.length === 0 &&
          this.enemyManager.getAliveEnemyCount() === 0
        ) {
          this.completeCampaignMission(mission);
        }
        break;
      }

      case 'collect_crates':
      case 'purge_cysts': {
        this.refreshCompletedNodeObjectiveCount();
        if (this.objectiveProgress >= mission.objectiveTarget) {
          this.completeCampaignMission(mission);
        }
        break;
      }

      case 'generator_holdout': {
        if (this.generatorStarted) {
          const targetSec = mission.holdDurationSec ?? mission.objectiveTarget;
          this.holdTimerSec = Math.min(targetSec, this.holdTimerSec + dt);
          this.objectiveProgress = Math.floor(this.holdTimerSec);
          const genNode = this.missionActiveNodes[0];
          if (genNode) {
            this.patchNode(genNode, {
              progress: this.holdTimerSec / targetSec,
              completed: this.holdTimerSec >= targetSec,
            });
          }
          if (this.holdTimerSec >= targetSec) {
            this.completeCampaignMission(mission);
          }
        }
        break;
      }

      case 'tank_siege':
      case 'survive_ambush': {
        this.objectiveProgress = Math.min(
          mission.objectiveTarget,
          this.specificTargetKills
        );
        if (this.specificTargetKills >= mission.objectiveTarget) {
          this.completeCampaignMission(mission);
        }
        break;
      }

      case 'boss_hunt':
      case 'final_boss': {
        this.objectiveProgress = this.missionBossKilled ? 1 : 0;
        if (
          this.missionBossKilled &&
          this.enemyManager.getAliveEnemyCount() === 0
        ) {
          this.completeCampaignMission(mission);
        } else if (
          this.missionBossKilled &&
          mission.objectiveKind === 'boss_hunt'
        ) {
          // Mission 5 completes as soon as Riot Warden falls or escorts cleared
          this.completeCampaignMission(mission);
        }
        break;
      }

      case 'uplink_hold': {
        const perTerminalSec = mission.holdDurationSec ?? 12;
        if (this.activeUplinkId) {
          const node = this.missionActiveNodes.find(
            (n) => n.id === this.activeUplinkId
          );
          if (node && !node.completed) {
            const dist = Math.hypot(
              playerPosition.x - node.position.x,
              playerPosition.z - node.position.z
            );
            // Hold within 8.5m signal radius to advance upload
            if (dist <= 8.5) {
              const nextProg = Math.min(1, node.progress + dt / perTerminalSec);
              const done = nextProg >= 1;
              this.patchNode(node, { progress: nextProg, completed: done });
              if (done) {
                this.activeUplinkId = null;
              }
            }
          }
        }
        this.refreshCompletedNodeObjectiveCount();
        if (this.objectiveProgress >= mission.objectiveTarget) {
          this.completeCampaignMission(mission);
        }
        break;
      }

      case 'barricade_defense': {
        this.refreshCompletedNodeObjectiveCount();
        if (
          this.objectiveProgress >= mission.objectiveTarget &&
          this.spawnQueue.length === 0 &&
          this.enemyManager.getAliveEnemyCount() === 0
        ) {
          this.completeCampaignMission(mission);
        }
        break;
      }
    }
  }

  private handleMissionInteraction(playerPosition: THREE.Vector3): void {
    const mission = this.activeMission;
    if (!mission) return;

    let nearest: MissionNodeState | null = null;
    let bestDistSq = Number.POSITIVE_INFINITY;
    for (const node of this.missionActiveNodes) {
      if (!node.visible || node.completed) continue;
      const dx = playerPosition.x - node.position.x;
      const dz = playerPosition.z - node.position.z;
      const dSq = dx * dx + dz * dz;
      const maxR = node.interactRadius + 0.65;
      if (dSq <= maxR * maxR && dSq < bestDistSq) {
        bestDistSq = dSq;
        nearest = node;
      }
    }

    if (!nearest) return;

    switch (mission.objectiveKind) {
      case 'collect_crates':
      case 'purge_cysts':
      case 'barricade_defense': {
        this.patchNode(nearest, { completed: true, progress: 1, health: 0 });
        this.refreshCompletedNodeObjectiveCount();
        break;
      }
      case 'generator_holdout': {
        if (!this.generatorStarted) {
          this.generatorStarted = true;
          this.pushAnnouncement(
            'GENERATOR RESTARTING',
            'DEFEND PERIMETER UNTIL POWER STABILIZES'
          );
        }
        break;
      }
      case 'uplink_hold': {
        this.activeUplinkId = nearest.id;
        this.pushAnnouncement(
          'UPLINK TRANSMISSION ACTIVE',
          'STAY WITHIN 8M OF TERMINAL TO UPLOAD'
        );
        break;
      }
    }
  }

  private patchNode(
    node: MissionNodeState,
    patch: Partial<
      Pick<MissionNodeState, 'completed' | 'progress' | 'health' | 'visible'>
    >
  ): void {
    if (this.worldMap) {
      this.worldMap.updateMissionNode(node.id, patch);
    } else {
      Object.assign(node, patch);
    }
  }

  private refreshCompletedNodeObjectiveCount(): void {
    let doneCount = 0;
    for (const node of this.missionActiveNodes) {
      if (node.completed) doneCount++;
    }
    this.objectiveProgress = doneCount;
    if (this.activeMission && doneCount >= this.activeMission.objectiveTarget) {
      this.objectiveCompleted = true;
    }
  }

  private completeCampaignMission(mission: CampaignMissionConfig): void {
    if (this.finished) return;
    this.objectiveCompleted = true;
    this.objectiveProgress = mission.objectiveTarget;
    this.finished = true;
    this.victory = true;
    this.active = false;

    this.runCreditsEarned += mission.rewardCredits;
    this.runXpEarned += mission.rewardXp;
    this.score += mission.rewardCredits * 3;

    this.enemyManager.clearAll();
    this.worldMap?.hideAllMissionNodes();

    this.pushAnnouncement(
      'MISSION ACCOMPLISHED',
      `${mission.title} — +${mission.rewardCredits} CREDITS`
    );
  }

  // ============================================================================
  // 3. Boss Rush Mode Logic (4-Round Boss Gauntlet)
  // ============================================================================

  private beginBossRushRound(roundNumber: number): void {
    const idx = Math.max(
      0,
      Math.min(BOSS_RUSH_GAUNTLET.length - 1, roundNumber - 1)
    );
    const bossType = BOSS_RUSH_GAUNTLET[idx];
    const bossConfig = ENEMY_COMBAT_CONFIGS[bossType];

    this.wave = idx + 1;
    // Boss + small tactical escort to create dynamic ammo/movement pressure
    this.spawnQueue = [bossType];
    if (roundNumber >= 2) this.spawnQueue.push('runner', 'runner');
    if (roundNumber >= 3) this.spawnQueue.push('exploder');
    if (roundNumber >= 4) this.spawnQueue.push('mutant', 'runner');

    this.maxConcurrentEnemies = 8;
    this.spawnIntervalSec = 0.65;
    this.currentHealthScale = 1 + idx * 0.1;
    this.currentSpeedScale = 1 + idx * 0.04;
    this.currentDamageScale = 1 + idx * 0.06;
    this.spawnTimer = 0.15;
    this.isPrepPhaseFlag = false;
    this.prepCountdownSec = 0;

    this.pushAnnouncement(
      `BOSS RUSH ${this.wave}/${BOSS_RUSH_GAUNTLET.length}`,
      bossConfig.displayName
    );

    this.eventBus.emit('wave:started', {
      wave: this.wave,
      totalEnemies: this.spawnQueue.length,
      isBossWave: true,
    });
  }

  private updateBossRushProgress(playerPosition: THREE.Vector3): void {
    if (
      this.spawnQueue.length === 0 &&
      this.enemyManager.getAliveEnemyCount() === 0
    ) {
      if (this.wave >= BOSS_RUSH_GAUNTLET.length) {
        // Completed all 4 Boss Rush rounds -> Victory!
        this.finished = true;
        this.victory = true;
        this.active = false;
        const gauntletBonus = 900;
        this.runCreditsEarned += gauntletBonus;
        this.runXpEarned += 1200;
        this.score += 5000;
        this.pushAnnouncement(
          'BOSS GAUNTLET CONQUERED',
          `ALL 4 APEX BOSSES ELIMINATED — +${gauntletBonus} BONUS CREDITS`
        );
      } else {
        // Rationed supply cache drop + 6s breather before next Boss!
        const roundBonus = 180 + this.wave * 60;
        this.runCreditsEarned += roundBonus;
        this.runXpEarned += roundBonus;
        this.enemyManager.spawnSupplyCache(playerPosition);

        this.isPrepPhaseFlag = true;
        this.prepCountdownSec = BOSS_RUSH_PREP_DURATION_SEC;

        this.pushAnnouncement(
          `ROUND ${this.wave} BOSS ELIMINATED`,
          'RATIONED SUPPLY CACHE DEPLOYED'
        );

        this.eventBus.emit('wave:cleared', {
          wave: this.wave,
          rewardCredits: roundBonus,
          prepDurationSec: BOSS_RUSH_PREP_DURATION_SEC,
        });
      }
    }
  }

  // ============================================================================
  // Kill Accounting & Run Summary Generation
  // ============================================================================

  private onEnemyKilled(
    enemyType: EnemyType,
    headshot: boolean,
    creditsReward: number,
    xpReward: number
  ): void {
    this.kills += 1;
    if (headshot) {
      this.headshots += 1;
    }

    const cfg = ENEMY_COMBAT_CONFIGS[enemyType];
    if (cfg.isBoss) {
      this.bossesDefeated += 1;
    }

    const headshotBonusCredits = headshot ? 5 : 0;
    this.runCreditsEarned += creditsReward + headshotBonusCredits;
    this.runXpEarned += xpReward + (headshot ? 8 : 0);
    this.score += cfg.scoreReward + (headshot ? 50 : 0);

    if (this.mode === 'campaign' && this.activeMission) {
      if (
        this.activeMission.targetEnemyType &&
        enemyType === this.activeMission.targetEnemyType
      ) {
        this.specificTargetKills += 1;
      }
      if (
        this.activeMission.bossType &&
        enemyType === this.activeMission.bossType
      ) {
        this.missionBossKilled = true;
      }
    }
  }

  public addCollectedCredits(amount: number): void {
    if (amount > 0) {
      this.runCreditsEarned += amount;
      this.score += amount * 2;
    }
  }

  /**
   * Builds a complete `RunSummary` when the player dies (Game Over) or completes Campaign / Boss Rush (Victory).
   */
  public buildRunSummary(
    didWin = this.victory,
    completedCampaignMissions: readonly number[] = [],
    canRevive = false
  ): RunSummary {
    let unlockedNextMission: number | null = null;
    if (
      didWin &&
      this.mode === 'campaign' &&
      this.activeMission &&
      this.activeMission.id < CAMPAIGN_MISSIONS.length
    ) {
      const nextId = this.activeMission.id + 1;
      if (!isCampaignMissionUnlocked(nextId, completedCampaignMissions)) {
        unlockedNextMission = nextId;
      }
    }

    const wavesSurvived =
      this.mode === 'survival'
        ? Math.max(0, this.isPrepPhaseFlag ? this.wave : this.wave - 1)
        : this.wave;

    return {
      mode: this.mode,
      victory: didWin,
      missionId: this.activeMission?.id,
      missionTitle: this.activeMission?.title,
      score: this.score,
      wavesSurvived,
      bossesDefeated: this.bossesDefeated,
      kills: this.kills,
      headshots: this.headshots,
      survivalTimeSec: Number(this.elapsedTimeSec.toFixed(1)),
      creditsEarned: this.runCreditsEarned,
      xpEarned: this.runXpEarned,
      unlockedNextMission,
      canRevive,
    };
  }

  // ============================================================================
  // HUD Telemetry Getters
  // ============================================================================

  public getMode(): GameMode {
    return this.mode;
  }

  public isActive(): boolean {
    return this.active;
  }

  public isFinished(): boolean {
    return this.finished;
  }

  public isVictory(): boolean {
    return this.victory;
  }

  public getWave(): number {
    return this.wave;
  }

  public getRemainingEnemies(): number {
    return this.spawnQueue.length + this.enemyManager.getAliveEnemyCount();
  }

  public isPrepPhase(): boolean {
    return this.isPrepPhaseFlag;
  }

  public getPrepCountdownSec(): number {
    return Math.max(0, Number(this.prepCountdownSec.toFixed(1)));
  }

  public getElapsedTimeSec(): number {
    return this.elapsedTimeSec;
  }

  public getKills(): number {
    return this.kills;
  }

  public getHeadshots(): number {
    return this.headshots;
  }

  public getBossesDefeated(): number {
    return this.bossesDefeated;
  }

  public getScore(): number {
    return this.score;
  }

  public getRunCreditsEarned(): number {
    return this.runCreditsEarned;
  }

  public getRunXpEarned(): number {
    return this.runXpEarned;
  }

  public getActiveCampaignMission(): CampaignMissionConfig | null {
    return this.activeMission;
  }

  public getObjectiveInfo(): HUDObjectiveInfo | null {
    if (this.mode === 'campaign' && this.activeMission) {
      return {
        title: this.activeMission.objectiveTitle,
        description: this.activeMission.objectiveDescription,
        current: this.objectiveProgress,
        target: this.objectiveTarget,
        completed: this.objectiveCompleted,
      };
    }

    if (this.mode === 'boss_rush') {
      const idx = Math.max(
        0,
        Math.min(BOSS_RUSH_GAUNTLET.length - 1, this.wave - 1)
      );
      const bossName = ENEMY_COMBAT_CONFIGS[BOSS_RUSH_GAUNTLET[idx]].displayName;
      return {
        title: `Boss Gauntlet — Round ${this.wave}/${BOSS_RUSH_GAUNTLET.length}`,
        description: this.isPrepPhaseFlag
          ? 'Collect supply cache before next Boss arrives.'
          : `Eliminate ${bossName}.`,
        current: this.bossesDefeated,
        target: BOSS_RUSH_GAUNTLET.length,
        completed: this.victory,
      };
    }

    return null;
  }

  public consumeAnnouncement(): ModeAnnouncement | null {
    const a = this.latestAnnouncement;
    this.latestAnnouncement = null;
    return a;
  }

  private pushAnnouncement(title: string, subtitle: string): void {
    this.latestAnnouncement = {
      title,
      subtitle,
      timestampSec: this.elapsedTimeSec,
    };
  }
}
