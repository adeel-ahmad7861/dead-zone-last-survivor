import * as THREE from 'three';
import { EventBus, globalEventBus } from '../core/EventBus';
import { ObjectPool } from '../core/ObjectPool';
import type {
  EnemyType,
  GameEventMap,
  HUDBossInfo,
  PickupType,
} from '../types/contracts';
import type { CircleCollisionResolver } from '../player/PlayerController';
import type {
  EnemyDamageOutcome,
  EnemyRayCandidate,
  EnvironmentRayHit,
  WeaponBallisticsCallbacks,
} from '../weapons/WeaponSystem';
import {
  ENEMY_VISUAL_SPECS,
  ZombieRig,
  type EnemyArchetypeVisualSpec,
} from './ZombieRig';

export interface EnemyArchetypeCombatConfig {
  type: EnemyType;
  displayName: string;
  isBoss: boolean;
  baseHealth: number;
  moveSpeed: number;
  meleeRange: number;
  meleeDamage: number;
  attackCooldownSec: number;
  knockbackResistance: number; // 0..1 (1 = immovable)
  creditsReward: number;
  xpReward: number;
  scoreReward: number;
  dropChance: number;
}

export const ENEMY_COMBAT_CONFIGS: Record<EnemyType, EnemyArchetypeCombatConfig> = {
  walker: {
    type: 'walker',
    displayName: 'Shambling Walker',
    isBoss: false,
    baseHealth: 75,
    moveSpeed: 2.35,
    meleeRange: 1.55,
    meleeDamage: 12,
    attackCooldownSec: 1.25,
    knockbackResistance: 0.15,
    creditsReward: 14,
    xpReward: 18,
    scoreReward: 100,
    dropChance: 0.22,
  },
  runner: {
    type: 'runner',
    displayName: 'Feral Runner',
    isBoss: false,
    baseHealth: 58,
    moveSpeed: 4.85,
    meleeRange: 1.5,
    meleeDamage: 10,
    attackCooldownSec: 0.78,
    knockbackResistance: 0.05,
    creditsReward: 18,
    xpReward: 24,
    scoreReward: 140,
    dropChance: 0.24,
  },
  tank: {
    type: 'tank',
    displayName: 'Armored Tank',
    isBoss: false,
    baseHealth: 340,
    moveSpeed: 1.75,
    meleeRange: 2.25,
    meleeDamage: 28,
    attackCooldownSec: 1.85,
    knockbackResistance: 0.82,
    creditsReward: 48,
    xpReward: 65,
    scoreReward: 380,
    dropChance: 0.55,
  },
  exploder: {
    type: 'exploder',
    displayName: 'Volatile Exploder',
    isBoss: false,
    baseHealth: 85,
    moveSpeed: 3.35,
    meleeRange: 2.4, // Proximity detonation threshold!
    meleeDamage: 42,
    attackCooldownSec: 1.0,
    knockbackResistance: 0.25,
    creditsReward: 26,
    xpReward: 34,
    scoreReward: 210,
    dropChance: 0.3,
  },
  mutant: {
    type: 'mutant',
    displayName: 'Apex Mutant',
    isBoss: false,
    baseHealth: 210,
    moveSpeed: 3.7,
    meleeRange: 1.85,
    meleeDamage: 20,
    attackCooldownSec: 1.05,
    knockbackResistance: 0.45,
    creditsReward: 40,
    xpReward: 55,
    scoreReward: 320,
    dropChance: 0.42,
  },
  boss_warden: {
    type: 'boss_warden',
    displayName: 'THE RIOT WARDEN',
    isBoss: true,
    baseHealth: 1650,
    moveSpeed: 2.55,
    meleeRange: 2.75,
    meleeDamage: 32,
    attackCooldownSec: 1.65,
    knockbackResistance: 0.95,
    creditsReward: 240,
    xpReward: 320,
    scoreReward: 2000,
    dropChance: 1.0,
  },
  boss_colossus: {
    type: 'boss_colossus',
    displayName: 'DEMON KING',
    isBoss: true,
    baseHealth: 2600,
    moveSpeed: 2.4,
    meleeRange: 3.0,
    meleeDamage: 38,
    attackCooldownSec: 1.75,
    knockbackResistance: 0.98,
    creditsReward: 360,
    xpReward: 480,
    scoreReward: 3200,
    dropChance: 1.0,
  },
  boss_matriarch: {
    type: 'boss_matriarch',
    displayName: 'BROOD MATRIARCH',
    isBoss: true,
    baseHealth: 2950,
    moveSpeed: 2.65,
    meleeRange: 2.8,
    meleeDamage: 30,
    attackCooldownSec: 1.55,
    knockbackResistance: 0.94,
    creditsReward: 450,
    xpReward: 600,
    scoreReward: 4200,
    dropChance: 1.0,
  },
  boss_zero: {
    type: 'boss_zero',
    displayName: 'INFERNO DRAGON',
    isBoss: true,
    baseHealth: 4100,
    moveSpeed: 2.85,
    meleeRange: 3.15,
    meleeDamage: 42,
    attackCooldownSec: 1.45,
    knockbackResistance: 0.98,
    creditsReward: 700,
    xpReward: 950,
    scoreReward: 6500,
    dropChance: 1.0,
  },
};

/** Minimum guaranteed fair spawn distance from player (spec >= 18m) */
export const MIN_FAIR_SPAWN_DISTANCE = 20;
export const EXPLODER_WARNING_RADIUS = 5.0;
export const EXPLODER_DETONATION_RADIUS = 2.4;
export const EXPLODER_BLAST_RADIUS = 4.6;

export interface ActiveEnemy {
  id: number;
  type: EnemyType;
  visualSpec: EnemyArchetypeVisualSpec;
  combatConfig: EnemyArchetypeCombatConfig;
  rig: ZombieRig;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  knockbackVel: THREE.Vector3;
  steerDir: THREE.Vector3;
  headingYaw: number;
  health: number;
  maxHealth: number;
  speedMultiplier: number;
  damageMultiplier: number;
  alive: boolean;
  dyingTimer: number;
  hitFlashTimer: number;
  attackCooldown: number;
  attackAnimTimer: number;
  // Special ability timers
  specialCooldown: number;
  rangedCooldown: number;
  summonCooldown: number;
  leapTimer: number;
  slamWindupTimer: number;
  exploderBeepTimer: number;
  groanTimer: number;
}

export interface LootPickupEntity {
  id: number;
  type: PickupType;
  amount: number;
  position: THREE.Vector3;
  mesh: THREE.Group;
  beaconMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  ageSec: number;
  ttlSec: number;
  active: boolean;
}

interface AcidProjectile {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  damage: number;
  ageSec: number;
  mesh: THREE.Mesh;
  active: boolean;
}

interface ShockwaveRing {
  center: THREE.Vector3;
  currentRadius: number;
  maxRadius: number;
  expandSpeed: number;
  damage: number;
  hitPlayer: boolean;
  mesh: THREE.Mesh;
  active: boolean;
}

export interface ScreenProjectedEnemyBar {
  enemyId: number;
  type: EnemyType;
  name: string;
  isBoss: boolean;
  health: number;
  maxHealth: number;
  screenX: number;
  screenY: number;
}

export interface EnemyUpdateContext {
  dt: number;
  playerPosition: THREE.Vector3;
  playerGrounded: boolean;
  playerDead: boolean;
  onDamagePlayer?: (
    damage: number,
    attackerPosition: THREE.Vector3,
    knockbackImpulse?: THREE.Vector3
  ) => void;
  onPickupCollected?: (type: PickupType, amount: number) => void;
  onExplosion?: (center: THREE.Vector3, radius: number) => void;
  onExploderBeep?: (position: THREE.Vector3, urgency01: number) => void;
  onZombieSound?: (type: EnemyType, position: THREE.Vector3) => void;
}

export interface EnemySpawnOptions {
  healthMultiplier?: number;
  speedMultiplier?: number;
  damageMultiplier?: number;
}

export interface EnemyManagerOptions {
  scene?: THREE.Scene;
  eventBus?: EventBus<GameEventMap>;
  collisionResolver?: CircleCollisionResolver | null;
  environmentRaycast?: (
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxDist: number
  ) => EnvironmentRayHit | null;
  fairSpawnFinder?: (
    playerPos: THREE.Vector3,
    minDistance?: number
  ) => THREE.Vector3;
  arenaHalfExtent?: number;
}

const PICKUP_COLORS: Record<PickupType, number> = {
  health: 0x40c057,
  armor: 0x3bc9db,
  ammo: 0xffa94d,
  heavy_ammo: 0xd0bfff,
  credits: 0xffd43b,
};

/**
 * EnemyManager — Pooled 3D Zombie Horde & Boss AI Director
 *
 * Manages all 5 zombie archetypes + 4 bosses with object pooling, 4-bucket staggered
 * steering/separation updates, obstacle sliding, Exploder proximity & volatile death
 * detonations, Mutant leaps & acid projectiles, Boss telegraphed shockwave rings &
 * minion summons, fast analytical weak-point raycasting, and pooled glowing loot drops.
 */
export class EnemyManager {
  public readonly rootGroup = new THREE.Group();

  private readonly eventBus: EventBus<GameEventMap>;
  private collisionResolver: CircleCollisionResolver | null = null;
  private environmentRaycast:
    | ((
        origin: THREE.Vector3,
        direction: THREE.Vector3,
        maxDist: number
      ) => EnvironmentRayHit | null)
    | null = null;
  private fairSpawnFinder:
    | ((playerPos: THREE.Vector3, minDistance?: number) => THREE.Vector3)
    | null = null;
  private arenaHalfExtent = 51.0;

  private readonly rigPools = new Map<EnemyType, ObjectPool<ZombieRig>>();
  private readonly activeEnemies: ActiveEnemy[] = [];
  private readonly enemiesById = new Map<number, ActiveEnemy>();

  private readonly pickupPool: ObjectPool<LootPickupEntity>;
  private readonly activePickups: LootPickupEntity[] = [];

  private readonly acidPool: ObjectPool<AcidProjectile>;
  private readonly activeAcidProjectiles: AcidProjectile[] = [];

  private readonly shockwavePool: ObjectPool<ShockwaveRing>;
  private readonly activeShockwaves: ShockwaveRing[] = [];

  private nextEnemyId = 1;
  private nextPickupId = 1;
  private frameBucketCursor = 0;
  private rngSeed = 1337;

  // Scratch math objects (zero runtime GC)
  private readonly _toPlayer = new THREE.Vector3();
  private readonly _sepVec = new THREE.Vector3();
  private readonly _probePos = new THREE.Vector3();
  private readonly _tangent = new THREE.Vector3();
  private readonly _projVec = new THREE.Vector3();
  private readonly _knockImpulse = new THREE.Vector3();

  constructor(options: EnemyManagerOptions = {}) {
    this.rootGroup.name = 'EnemyManagerRoot';
    this.eventBus = options.eventBus ?? globalEventBus;
    this.collisionResolver = options.collisionResolver ?? null;
    this.environmentRaycast = options.environmentRaycast ?? null;
    this.fairSpawnFinder = options.fairSpawnFinder ?? null;
    if (typeof options.arenaHalfExtent === 'number') {
      this.arenaHalfExtent = options.arenaHalfExtent;
    }
    if (options.scene) {
      options.scene.add(this.rootGroup);
    }

    this.initRigPools();
    this.pickupPool = this.createPickupPool();
    this.acidPool = this.createAcidProjectilePool();
    this.shockwavePool = this.createShockwavePool();
  }

  private initRigPools(): void {
    const prewarmCounts: Record<EnemyType, number> = {
      walker: 14,
      runner: 8,
      tank: 4,
      exploder: 5,
      mutant: 5,
      boss_warden: 1,
      boss_colossus: 1,
      boss_matriarch: 1,
      boss_zero: 1,
    };

    for (const type of Object.keys(ENEMY_COMBAT_CONFIGS) as EnemyType[]) {
      let seedCounter = 0;
      const pool = new ObjectPool<ZombieRig>({
        create: () => {
          seedCounter += 1.37;
          const rig = new ZombieRig(type, seedCounter);
          rig.root.visible = false;
          this.rootGroup.add(rig.root);
          return rig;
        },
        reset: (rig) => {
          rig.root.visible = false;
          rig.reset();
        },
        initialSize: prewarmCounts[type],
        maxSize: type.startsWith('boss_') ? 4 : 64,
      });
      this.rigPools.set(type, pool);
    }
  }

  private createPickupPool(): ObjectPool<LootPickupEntity> {
    return new ObjectPool<LootPickupEntity>({
      create: () => {
        const group = new THREE.Group();
        group.visible = false;

        const coreMat = new THREE.MeshStandardMaterial({
          color: 0x40c057,
          emissive: 0x40c057,
          emissiveIntensity: 1.4,
          roughness: 0.3,
          metalness: 0.4,
        });
        const coreMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.34, 0.24, 0.34),
          coreMat
        );
        coreMesh.position.y = 0.28;
        group.add(coreMesh);

        const beaconMat = new THREE.MeshBasicMaterial({
          color: 0x40c057,
          transparent: true,
          opacity: 0.26,
          depthWrite: false,
        });
        const beaconMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.22, 1.35, 10, 1, true),
          beaconMat
        );
        beaconMesh.position.y = 0.72;
        group.add(beaconMesh);

        this.rootGroup.add(group);
        return {
          id: 0,
          type: 'ammo',
          amount: 1,
          position: new THREE.Vector3(),
          mesh: group,
          beaconMesh,
          coreMesh,
          ageSec: 0,
          ttlSec: 32,
          active: false,
        };
      },
      reset: (item) => {
        item.active = false;
        item.mesh.visible = false;
      },
      initialSize: 12,
      maxSize: 48,
    });
  }

  private createAcidProjectilePool(): ObjectPool<AcidProjectile> {
    const acidMat = new THREE.MeshStandardMaterial({
      color: 0x8ce99a,
      emissive: 0x51cf66,
      emissiveIntensity: 2.6,
      roughness: 0.15,
    });
    const acidGeo = new THREE.SphereGeometry(0.18, 8, 6);

    return new ObjectPool<AcidProjectile>({
      create: () => {
        const mesh = new THREE.Mesh(acidGeo, acidMat);
        mesh.visible = false;
        this.rootGroup.add(mesh);
        return {
          position: new THREE.Vector3(),
          velocity: new THREE.Vector3(),
          damage: 16,
          ageSec: 0,
          mesh,
          active: false,
        };
      },
      reset: (proj) => {
        proj.active = false;
        proj.mesh.visible = false;
      },
      initialSize: 10,
      maxSize: 40,
    });
  }

  private createShockwavePool(): ObjectPool<ShockwaveRing> {
    const ringGeo = new THREE.RingGeometry(0.82, 1.0, 28);
    ringGeo.rotateX(-Math.PI * 0.5);

    return new ObjectPool<ShockwaveRing>({
      create: () => {
        const mat = new THREE.MeshBasicMaterial({
          color: 0xff4d4d,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(ringGeo, mat);
        mesh.visible = false;
        this.rootGroup.add(mesh);
        return {
          center: new THREE.Vector3(),
          currentRadius: 0.5,
          maxRadius: 7.5,
          expandSpeed: 9.5,
          damage: 26,
          hitPlayer: false,
          mesh,
          active: false,
        };
      },
      reset: (ring) => {
        ring.active = false;
        ring.mesh.visible = false;
      },
      initialSize: 3,
      maxSize: 12,
    });
  }

  public setCollisionResolver(resolver: CircleCollisionResolver | null): void {
    this.collisionResolver = resolver;
  }

  public setEnvironmentRaycast(
    cb:
      | ((
          origin: THREE.Vector3,
          direction: THREE.Vector3,
          maxDist: number
        ) => EnvironmentRayHit | null)
      | null
  ): void {
    this.environmentRaycast = cb;
  }

  public setFairSpawnFinder(
    finder:
      | ((playerPos: THREE.Vector3, minDistance?: number) => THREE.Vector3)
      | null
  ): void {
    this.fairSpawnFinder = finder;
  }

  /**
   * Computes a guaranteed fair spawn coordinate >= minDistance (default 22m, strictly >= 18m)
   * away from the player inside the playable arena.
   */
  public computeFairSpawnPosition(
    playerPosition: THREE.Vector3,
    minDistance = MIN_FAIR_SPAWN_DISTANCE
  ): THREE.Vector3 {
    const safeMin = Math.max(18.5, minDistance);

    if (this.fairSpawnFinder) {
      const candidate = this.fairSpawnFinder(playerPosition, safeMin);
      const dist = Math.hypot(
        candidate.x - playerPosition.x,
        candidate.z - playerPosition.z
      );
      if (dist >= safeMin - 0.01) {
        return candidate.clone();
      }
    }

    // 12 perimeter breach points around Quarantine Sector 07
    const perimeterRadius = Math.min(this.arenaHalfExtent - 3.5, 46);
    let bestPoint = new THREE.Vector3();
    let bestScore = -1;

    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2 + this.nextRandom() * 0.25;
      const r = perimeterRadius - this.nextRandom() * 5.5;
      const px = THREE.MathUtils.clamp(
        Math.cos(angle) * r,
        -this.arenaHalfExtent + 2,
        this.arenaHalfExtent - 2
      );
      const pz = THREE.MathUtils.clamp(
        Math.sin(angle) * r,
        -this.arenaHalfExtent + 2,
        this.arenaHalfExtent - 2
      );
      const dist = Math.hypot(px - playerPosition.x, pz - playerPosition.z);
      if (dist >= safeMin) {
        // Prefer points 22m..38m away so zombies engage promptly without unfair pop-in
        const score = dist <= 40 ? 100 - Math.abs(dist - 28) : 50;
        if (score > bestScore) {
          bestScore = score;
          bestPoint.set(px, 0, pz);
        }
      } else if (bestScore < 0 && dist > bestScore) {
        bestPoint.set(px, 0, pz);
      }
    }

    // Final mathematical guarantee >= safeMin
    const finalDx = bestPoint.x - playerPosition.x;
    const finalDz = bestPoint.z - playerPosition.z;
    const finalDist = Math.hypot(finalDx, finalDz);
    if (finalDist < safeMin) {
      const awayAngle =
        Math.abs(playerPosition.x) + Math.abs(playerPosition.z) > 0.5
          ? Math.atan2(-playerPosition.z, -playerPosition.x)
          : this.nextRandom() * Math.PI * 2;
      bestPoint.set(
        playerPosition.x + Math.cos(awayAngle) * (safeMin + 2),
        0,
        playerPosition.z + Math.sin(awayAngle) * (safeMin + 2)
      );
    }

    if (this.collisionResolver) {
      this.collisionResolver(bestPoint, 0.85);
    }
    bestPoint.y = 0;
    return bestPoint;
  }

  /**
   * Spawns an enemy from its archetype pool at `spawnPosition` (or automatically selects a fair
   * position >= 20m from `playerPosForFairSpawn` if `spawnPosition` is omitted or too close).
   */
  public spawnEnemy(
    type: EnemyType,
    spawnPosition?: THREE.Vector3 | null,
    options: EnemySpawnOptions = {},
    playerPosForFairSpawn?: THREE.Vector3
  ): ActiveEnemy {
    const pool = this.rigPools.get(type)!;
    const rig = pool.acquire();
    const visualSpec = ENEMY_VISUAL_SPECS[type];
    const combatConfig = ENEMY_COMBAT_CONFIGS[type];

    let pos: THREE.Vector3;
    if (spawnPosition) {
      pos = spawnPosition.clone();
      if (playerPosForFairSpawn) {
        const d = Math.hypot(
          pos.x - playerPosForFairSpawn.x,
          pos.z - playerPosForFairSpawn.z
        );
        if (d < 18.0) {
          pos = this.computeFairSpawnPosition(playerPosForFairSpawn, 20);
        }
      }
    } else {
      pos = this.computeFairSpawnPosition(
        playerPosForFairSpawn ?? new THREE.Vector3(0, 0, 0),
        20
      );
    }
    pos.y = 0;

    const hpMult = Math.max(0.2, options.healthMultiplier ?? 1.0);
    const spdMult = Math.max(0.4, options.speedMultiplier ?? 1.0);
    const dmgMult = Math.max(0.3, options.damageMultiplier ?? 1.0);
    const maxHealth = Math.round(combatConfig.baseHealth * hpMult);

    rig.reset();
    rig.root.position.copy(pos);
    rig.root.visible = true;

    const entity: ActiveEnemy = {
      id: this.nextEnemyId++,
      type,
      visualSpec,
      combatConfig,
      rig,
      position: pos,
      velocity: new THREE.Vector3(),
      knockbackVel: new THREE.Vector3(),
      steerDir: new THREE.Vector3(0, 0, 1),
      headingYaw: 0,
      health: maxHealth,
      maxHealth,
      speedMultiplier: spdMult,
      damageMultiplier: dmgMult,
      alive: true,
      dyingTimer: 0,
      hitFlashTimer: 0,
      attackCooldown: 0.35,
      attackAnimTimer: 0,
      specialCooldown: 3.2 + this.nextRandom() * 2.0,
      rangedCooldown: 2.4 + this.nextRandom() * 1.8,
      summonCooldown: 7.5,
      leapTimer: 0,
      slamWindupTimer: 0,
      exploderBeepTimer: 0.25,
      groanTimer: 2.0 + this.nextRandom() * 5.0,
    };

    this.activeEnemies.push(entity);
    this.enemiesById.set(entity.id, entity);
    return entity;
  }

  public clearAll(): void {
    for (let i = 0; i < this.activeEnemies.length; i++) {
      const e = this.activeEnemies[i];
      this.rigPools.get(e.type)?.release(e.rig);
    }
    this.activeEnemies.length = 0;
    this.enemiesById.clear();

    for (let i = 0; i < this.activePickups.length; i++) {
      this.pickupPool.release(this.activePickups[i]);
    }
    this.activePickups.length = 0;

    for (let i = 0; i < this.activeAcidProjectiles.length; i++) {
      this.acidPool.release(this.activeAcidProjectiles[i]);
    }
    this.activeAcidProjectiles.length = 0;

    for (let i = 0; i < this.activeShockwaves.length; i++) {
      this.shockwavePool.release(this.activeShockwaves[i]);
    }
    this.activeShockwaves.length = 0;
  }

  public update(ctx: EnemyUpdateContext): void {
    const dt = Math.min(0.1, Math.max(0.0001, ctx.dt));
    this.frameBucketCursor = (this.frameBucketCursor + 1) & 3; // 4-frame staggered steering bucket

    // 1. Update Active Enemies
    for (let i = this.activeEnemies.length - 1; i >= 0; i--) {
      const enemy = this.activeEnemies[i];

      // Dying collapse animation before releasing rig back into ObjectPool
      if (!enemy.alive) {
        enemy.dyingTimer += dt;
        enemy.rig.updateAnimation({
          dt,
          speedNormalized: 0,
          attackProgress: 0,
          hitFlash: 0,
          deathProgress: enemy.dyingTimer / 0.48,
        });
        if (enemy.dyingTimer >= 0.48) {
          this.releaseEnemyAtIndex(i);
        }
        continue;
      }

      if (enemy.hitFlashTimer > 0) {
        enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt * 5);
      }
      if (enemy.attackCooldown > 0) {
        enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
      }
      if (enemy.attackAnimTimer > 0) {
        enemy.attackAnimTimer = Math.max(0, enemy.attackAnimTimer - dt * 2.4);
      }
      if (enemy.specialCooldown > 0) {
        enemy.specialCooldown = Math.max(0, enemy.specialCooldown - dt);
      }
      if (enemy.rangedCooldown > 0) {
        enemy.rangedCooldown = Math.max(0, enemy.rangedCooldown - dt);
      }
      if (enemy.summonCooldown > 0) {
        enemy.summonCooldown = Math.max(0, enemy.summonCooldown - dt);
      }

      // Ambient zombie vocalizations
      enemy.groanTimer -= dt;
      if (enemy.groanTimer <= 0) {
        enemy.groanTimer = 4.5 + this.nextRandom() * 6.5;
        ctx.onZombieSound?.(enemy.type, enemy.position);
      }

      this._toPlayer.set(
        ctx.playerPosition.x - enemy.position.x,
        0,
        ctx.playerPosition.z - enemy.position.z
      );
      const distToPlayer = this._toPlayer.length();

      // Exploder proximity warning beep (< 5m) & proximity detonation (<= 2.4m)
      let exploderProximity = 0;
      if (enemy.type === 'exploder' && !ctx.playerDead) {
        if (distToPlayer <= EXPLODER_DETONATION_RADIUS) {
          this.detonateExploder(enemy, ctx);
          continue;
        }
        if (distToPlayer < EXPLODER_WARNING_RADIUS) {
          exploderProximity =
            1 -
            (distToPlayer - EXPLODER_DETONATION_RADIUS) /
              (EXPLODER_WARNING_RADIUS - EXPLODER_DETONATION_RADIUS);
          exploderProximity = THREE.MathUtils.clamp(exploderProximity, 0.05, 1);
          enemy.exploderBeepTimer -= dt;
          if (enemy.exploderBeepTimer <= 0) {
            enemy.exploderBeepTimer = THREE.MathUtils.lerp(
              0.44,
              0.11,
              exploderProximity
            );
            ctx.onExploderBeep?.(enemy.position, exploderProximity);
          }
        }
      }

      // Boss Ground-Slam Telegraphed Windup
      if (enemy.slamWindupTimer > 0) {
        enemy.slamWindupTimer -= dt;
        if (enemy.slamWindupTimer <= 0) {
          enemy.slamWindupTimer = 0;
          const maxR =
            enemy.type === 'boss_zero'
              ? 9.2
              : enemy.type === 'boss_colossus'
                ? 8.5
                : 7.4;
          this.spawnShockwaveRing(
            enemy.position,
            maxR,
            Math.round(enemy.combatConfig.meleeDamage * 0.85 * enemy.damageMultiplier)
          );
          ctx.onExplosion?.(enemy.position.clone(), 3.0);
        }
        enemy.rig.updateAnimation({
          dt,
          speedNormalized: 0,
          attackProgress: 0,
          hitFlash: enemy.hitFlashTimer,
          telegraphWindup: 1 - enemy.slamWindupTimer / 0.85,
        });
        continue;
      }

      // Staggered steering & neighbor separation update across 4 frame buckets
      if ((enemy.id & 3) === this.frameBucketCursor || enemy.leapTimer > 0) {
        this.computeSteeringDirection(enemy, ctx.playerPosition, distToPlayer);
      }

      // Special abilities for Mutant & Bosses
      if (!ctx.playerDead) {
        this.updateSpecialAbilities(enemy, distToPlayer, ctx);
      }

      // Movement integration
      const desiredStopDist = enemy.combatConfig.meleeRange * 0.82;
      let moveSpeed =
        distToPlayer > desiredStopDist && !ctx.playerDead
          ? enemy.combatConfig.moveSpeed * enemy.speedMultiplier
          : 0;

      if (enemy.leapTimer > 0) {
        enemy.leapTimer = Math.max(0, enemy.leapTimer - dt);
        moveSpeed = enemy.combatConfig.moveSpeed * enemy.speedMultiplier * 2.55;
      }

      enemy.velocity.x = enemy.steerDir.x * moveSpeed;
      enemy.velocity.z = enemy.steerDir.z * moveSpeed;

      // Decay knockback impulse
      enemy.knockbackVel.multiplyScalar(Math.exp(-10 * dt));

      enemy.position.x += (enemy.velocity.x + enemy.knockbackVel.x) * dt;
      enemy.position.z += (enemy.velocity.z + enemy.knockbackVel.z) * dt;

      if (this.collisionResolver) {
        this.collisionResolver(enemy.position, enemy.visualSpec.bodyRadius);
      }
      enemy.position.x = THREE.MathUtils.clamp(
        enemy.position.x,
        -this.arenaHalfExtent,
        this.arenaHalfExtent
      );
      enemy.position.z = THREE.MathUtils.clamp(
        enemy.position.z,
        -this.arenaHalfExtent,
        this.arenaHalfExtent
      );

      // Melee Attack check
      if (
        !ctx.playerDead &&
        enemy.type !== 'exploder' &&
        distToPlayer <= enemy.combatConfig.meleeRange &&
        enemy.attackCooldown <= 0
      ) {
        enemy.attackCooldown = enemy.combatConfig.attackCooldownSec;
        enemy.attackAnimTimer = 1.0;

        const dmg = Math.round(
          enemy.combatConfig.meleeDamage * enemy.damageMultiplier
        );
        let knockbackImpulse: THREE.Vector3 | undefined;
        if (enemy.type === 'tank' || enemy.combatConfig.isBoss) {
          this._knockImpulse
            .copy(this._toPlayer)
            .setY(0)
            .normalize()
            .multiplyScalar(enemy.combatConfig.isBoss ? 7.5 : 5.5);
          knockbackImpulse = this._knockImpulse;
        }
        ctx.onDamagePlayer?.(dmg, enemy.position, knockbackImpulse);
      }

      // Smooth facing rotation toward movement or player
      if (distToPlayer > 0.05) {
        const targetYaw =
          moveSpeed > 0.2
            ? Math.atan2(enemy.steerDir.x, enemy.steerDir.z)
            : Math.atan2(this._toPlayer.x, this._toPlayer.z);
        enemy.headingYaw = this.lerpAngle(
          enemy.headingYaw,
          targetYaw,
          1 - Math.exp(-10 * dt)
        );
      }

      enemy.rig.root.position.copy(enemy.position);
      enemy.rig.root.rotation.set(0, enemy.headingYaw, 0);

      const speedNorm =
        moveSpeed / Math.max(0.5, enemy.combatConfig.moveSpeed);
      enemy.rig.updateAnimation({
        dt,
        speedNormalized: speedNorm,
        attackProgress: enemy.attackAnimTimer > 0 ? 1 - enemy.attackAnimTimer : 0,
        hitFlash: enemy.hitFlashTimer,
        exploderProximity,
      });
    }

    // 2. Update Ranged Acid Projectiles
    this.updateAcidProjectiles(dt, ctx);

    // 3. Update Expanding Boss Ground-Slam Shockwave Rings
    this.updateShockwaves(dt, ctx);

    // 4. Update Pooled Glowing Loot Drops
    this.updatePickups(dt, ctx);
  }

  private computeSteeringDirection(
    enemy: ActiveEnemy,
    playerPos: THREE.Vector3,
    distToPlayer: number
  ): void {
    const desired = enemy.steerDir;
    if (distToPlayer > 0.001) {
      desired
        .set(playerPos.x - enemy.position.x, 0, playerPos.z - enemy.position.z)
        .divideScalar(distToPlayer);
    } else {
      desired.set(0, 0, 1);
    }

    // Neighbor separation to keep hordes fanned out cleanly
    this._sepVec.set(0, 0, 0);
    const minSepBase = enemy.visualSpec.bodyRadius * 2.15;
    let checked = 0;
    for (let i = 0; i < this.activeEnemies.length && checked < 18; i++) {
      const other = this.activeEnemies[i];
      if (other.id === enemy.id || !other.alive) continue;
      const dx = enemy.position.x - other.position.x;
      const dz = enemy.position.z - other.position.z;
      const minSep = minSepBase + other.visualSpec.bodyRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq > 0.0001 && distSq < minSep * minSep) {
        const d = Math.sqrt(distSq);
        const weight = (minSep - d) / minSep;
        this._sepVec.x += (dx / d) * weight;
        this._sepVec.z += (dz / d) * weight;
        checked++;
      }
    }
    desired.addScaledVector(this._sepVec, 0.85);

    // Obstacle probe + tangential sliding around parked vehicles & barricades
    if (this.collisionResolver && distToPlayer > 2.2) {
      const probeStep = enemy.visualSpec.bodyRadius + 0.75;
      this._probePos.set(
        enemy.position.x + desired.x * probeStep,
        0,
        enemy.position.z + desired.z * probeStep
      );
      const beforeX = this._probePos.x;
      const beforeZ = this._probePos.z;
      this.collisionResolver(this._probePos, enemy.visualSpec.bodyRadius);
      const pushX = this._probePos.x - beforeX;
      const pushZ = this._probePos.z - beforeZ;
      if (pushX * pushX + pushZ * pushZ > 0.0004) {
        // Slide along obstacle tangent choosing side closer to player
        const sideSign = enemy.id % 2 === 0 ? 1 : -1;
        this._tangent.set(-desired.z * sideSign, 0, desired.x * sideSign);
        desired.addScaledVector(this._tangent, 0.95);
        desired.x += pushX * 1.5;
        desired.z += pushZ * 1.5;
      }
    }

    if (desired.lengthSq() > 0.0001) {
      desired.normalize();
    }
  }

  private updateSpecialAbilities(
    enemy: ActiveEnemy,
    distToPlayer: number,
    ctx: EnemyUpdateContext
  ): void {
    // Runner sudden lunge inside 5.5m
    if (
      enemy.type === 'runner' &&
      enemy.specialCooldown <= 0 &&
      distToPlayer >= 2.3 &&
      distToPlayer <= 5.8
    ) {
      enemy.leapTimer = 0.32;
      enemy.specialCooldown = 3.4;
      return;
    }

    // Mutant sudden dash leap + ranged acid-spit projectile
    if (enemy.type === 'mutant') {
      if (
        enemy.specialCooldown <= 0 &&
        distToPlayer >= 4.5 &&
        distToPlayer <= 10.5
      ) {
        enemy.leapTimer = 0.44;
        enemy.specialCooldown = 5.2;
      } else if (
        enemy.rangedCooldown <= 0 &&
        distToPlayer >= 7.0 &&
        distToPlayer <= 24.0
      ) {
        enemy.rangedCooldown = 4.0;
        this.fireAcidVolley(
          enemy,
          ctx.playerPosition,
          1,
          0,
          Math.round(16 * enemy.damageMultiplier)
        );
      }
      return;
    }

    if (!enemy.combatConfig.isBoss) return;

    // Boss Ground-Slam Shockwave (Warden, Colossus, Subject Zero)
    if (
      (enemy.type === 'boss_warden' ||
        enemy.type === 'boss_colossus' ||
        enemy.type === 'boss_zero') &&
      enemy.specialCooldown <= 0 &&
      distToPlayer <= 8.2
    ) {
      enemy.slamWindupTimer = 0.85;
      enemy.specialCooldown = enemy.type === 'boss_zero' ? 5.8 : 7.0;
      if (enemy.type === 'boss_colossus') {
        enemy.leapTimer = 0.5;
      }
      return;
    }

    // Boss Ranged Acid Volley (Brood Matriarch & Subject Zero)
    if (
      (enemy.type === 'boss_matriarch' || enemy.type === 'boss_zero') &&
      enemy.rangedCooldown <= 0 &&
      distToPlayer >= 5.5 &&
      distToPlayer <= 30.0
    ) {
      const count = enemy.type === 'boss_zero' ? 5 : 3;
      enemy.rangedCooldown = enemy.type === 'boss_zero' ? 4.2 : 4.6;
      this.fireAcidVolley(
        enemy,
        ctx.playerPosition,
        count,
        0.16,
        Math.round(20 * enemy.damageMultiplier)
      );
    }

    // Boss Minion Summons (Matriarch & <65% HP Subject Zero)
    if (
      (enemy.type === 'boss_matriarch' ||
        (enemy.type === 'boss_zero' && enemy.health < enemy.maxHealth * 0.65)) &&
      enemy.summonCooldown <= 0 &&
      this.getAliveEnemyCount() < 22
    ) {
      enemy.summonCooldown = 12.5;
      const minionType: EnemyType =
        this.nextRandom() < 0.35 ? 'exploder' : 'runner';
      const spawnPos = this.computeFairSpawnPosition(ctx.playerPosition, 20);
      this.spawnEnemy(
        minionType,
        spawnPos,
        {
          healthMultiplier: 0.9,
          speedMultiplier: 1.05,
          damageMultiplier: enemy.damageMultiplier,
        },
        ctx.playerPosition
      );
    }
  }

  private fireAcidVolley(
    shooter: ActiveEnemy,
    targetPos: THREE.Vector3,
    orbCount: number,
    spreadStepRad: number,
    damage: number
  ): void {
    const startY = shooter.visualSpec.headCenterY * 0.85 + shooter.rig.getVisualElevation();
    const dx = targetPos.x - shooter.position.x;
    const dz = targetPos.z - shooter.position.z;
    const baseYaw = Math.atan2(dx, dz);
    const planarDist = Math.max(1, Math.hypot(dx, dz));
    const targetY = targetPos.y + 1.15;
    const speed = 17.5;
    const flightTime = planarDist / speed;
    const vy = (targetY - startY) / flightTime;

    const half = (orbCount - 1) * 0.5;
    for (let i = 0; i < orbCount; i++) {
      const yaw = baseYaw + (i - half) * spreadStepRad;
      const proj = this.acidPool.acquire();
      proj.active = true;
      proj.ageSec = 0;
      proj.damage = damage;
      proj.position.set(shooter.position.x, startY, shooter.position.z);
      proj.velocity.set(Math.sin(yaw) * speed, vy, Math.cos(yaw) * speed);
      proj.mesh.position.copy(proj.position);
      proj.mesh.visible = true;
      this.activeAcidProjectiles.push(proj);
    }
  }

  private spawnShockwaveRing(
    center: THREE.Vector3,
    maxRadius: number,
    damage: number
  ): void {
    const ring = this.shockwavePool.acquire();
    ring.active = true;
    ring.center.set(center.x, 0.08, center.z);
    ring.currentRadius = 0.7;
    ring.maxRadius = maxRadius;
    ring.expandSpeed = 9.8;
    ring.damage = damage;
    ring.hitPlayer = false;
    ring.mesh.position.copy(ring.center);
    ring.mesh.scale.setScalar(ring.currentRadius);
    (ring.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85;
    ring.mesh.visible = true;
    this.activeShockwaves.push(ring);
  }

  private updateAcidProjectiles(dt: number, ctx: EnemyUpdateContext): void {
    for (let i = this.activeAcidProjectiles.length - 1; i >= 0; i--) {
      const p = this.activeAcidProjectiles[i];
      p.ageSec += dt;
      if (p.ageSec > 3.2 || p.position.y < 0.05) {
        this.releaseAcidAtIndex(i);
        continue;
      }

      const stepDist = p.velocity.length() * dt;
      if (this.environmentRaycast && stepDist > 0.001) {
        this._projVec.copy(p.velocity).normalize();
        const wallHit = this.environmentRaycast(
          p.position,
          this._projVec,
          stepDist
        );
        if (wallHit) {
          this.releaseAcidAtIndex(i);
          continue;
        }
      }

      p.position.addScaledVector(p.velocity, dt);
      p.mesh.position.copy(p.position);

      if (!ctx.playerDead) {
        const dx = p.position.x - ctx.playerPosition.x;
        const dz = p.position.z - ctx.playerPosition.z;
        const dy = p.position.y - (ctx.playerPosition.y + 1.0);
        if (dx * dx + dz * dz < 0.62 * 0.62 && Math.abs(dy) < 1.05) {
          ctx.onDamagePlayer?.(p.damage, p.position);
          this.releaseAcidAtIndex(i);
        }
      }
    }
  }

  private updateShockwaves(dt: number, ctx: EnemyUpdateContext): void {
    for (let i = this.activeShockwaves.length - 1; i >= 0; i--) {
      const ring = this.activeShockwaves[i];
      ring.currentRadius += ring.expandSpeed * dt;
      if (ring.currentRadius >= ring.maxRadius) {
        this.shockwavePool.release(ring);
        this.activeShockwaves.splice(i, 1);
        continue;
      }

      ring.mesh.scale.setScalar(ring.currentRadius);
      const lifeRatio = ring.currentRadius / ring.maxRadius;
      (ring.mesh.material as THREE.MeshBasicMaterial).opacity =
        0.85 * (1 - lifeRatio);

      // Hits player if player is grounded on the shockwave ring wavefront (jumping dodges it!)
      if (!ring.hitPlayer && !ctx.playerDead && ctx.playerGrounded) {
        const d = Math.hypot(
          ctx.playerPosition.x - ring.center.x,
          ctx.playerPosition.z - ring.center.z
        );
        if (Math.abs(d - ring.currentRadius) <= 0.65) {
          ring.hitPlayer = true;
          ctx.onDamagePlayer?.(ring.damage, ring.center);
        }
      }
    }
  }

  // ============================================================================
  // Ballistics Raycasting, Weak-Point Detection & Explosions
  // ============================================================================

  /**
   * Returns pre-bound `WeaponBallisticsCallbacks` ready to pass directly into `WeaponSystem.tryFire`.
   */
  public createBallisticsCallbacks(
    onExplosion?: (center: THREE.Vector3, radius: number) => void,
    onDamagePlayerFromVolatile?: (
      damage: number,
      blastOrigin: THREE.Vector3
    ) => void,
    playerPositionRef?: () => THREE.Vector3
  ): WeaponBallisticsCallbacks {
    return {
      raycastEnvironment: (origin, dir, maxDist) =>
        this.environmentRaycast
          ? this.environmentRaycast(origin, dir, maxDist)
          : null,
      raycastEnemies: (origin, dir, maxDist) =>
        this.raycastEnemies(origin, dir, maxDist),
      damageEnemy: (
        enemyId,
        damage,
        headshot,
        hitPoint,
        impulseDir,
        knockback
      ) =>
        this.damageEnemy(
          enemyId,
          damage,
          headshot,
          hitPoint,
          impulseDir,
          knockback,
          onExplosion,
          onDamagePlayerFromVolatile,
          playerPositionRef?.()
        ),
      applySplashDamage: (center, radius, maxDamage, knockback) =>
        this.applyRadialDamage(
          center,
          radius,
          maxDamage,
          knockback,
          onExplosion,
          onDamagePlayerFromVolatile,
          playerPositionRef?.(),
          false // weapon splash damages enemies, not self
        ),
    };
  }

  /**
   * Fast zero-scene-graph analytical ray intersection against all alive enemies,
   * testing Head & Boss Core weak-point spheres + Body vertical cylinder, sorted closest-first.
   */
  public raycastEnemies(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxDist: number
  ): EnemyRayCandidate[] {
    const hits: EnemyRayCandidate[] = [];

    for (let i = 0; i < this.activeEnemies.length; i++) {
      const enemy = this.activeEnemies[i];
      if (!enemy.alive) continue;

      const spec = enemy.visualSpec;
      const elev = enemy.rig.getVisualElevation();

      // Broadphase sphere check around enemy center
      const midY = enemy.position.y + elev + spec.bodyHeight * 0.5;
      const toCenterX = enemy.position.x - origin.x;
      const toCenterY = midY - origin.y;
      const toCenterZ = enemy.position.z - origin.z;
      const proj =
        toCenterX * direction.x +
        toCenterY * direction.y +
        toCenterZ * direction.z;
      const broadRadius = spec.bodyHeight * 0.65 + spec.bodyRadius;
      if (proj < -broadRadius || proj > maxDist + broadRadius) continue;

      // 1. Test Head Weak-Point Sphere
      const headHitDist = this.intersectSphere(
        origin,
        direction,
        enemy.position.x,
        enemy.position.y + elev + spec.headCenterY,
        enemy.position.z,
        spec.headRadius * 1.12
      );

      // 2. Test Optional Glowing Hive Core / Bio-Pustule Weak-Point Sphere
      let coreHitDist: number | null = null;
      if (spec.coreCenterY !== undefined && spec.coreRadius !== undefined) {
        coreHitDist = this.intersectSphere(
          origin,
          direction,
          enemy.position.x,
          enemy.position.y + elev + spec.coreCenterY,
          enemy.position.z,
          spec.coreRadius * 1.08
        );
      }

      let bestWeakDist: number | null = null;
      if (headHitDist !== null && headHitDist <= maxDist) {
        bestWeakDist = headHitDist;
      }
      if (
        coreHitDist !== null &&
        coreHitDist <= maxDist &&
        (bestWeakDist === null || coreHitDist < bestWeakDist)
      ) {
        bestWeakDist = coreHitDist;
      }

      if (bestWeakDist !== null) {
        const hitPoint = origin
          .clone()
          .addScaledVector(direction, bestWeakDist);
        const normal = direction.clone().negate();
        hits.push({
          enemyId: enemy.id,
          enemyType: enemy.type,
          distance: bestWeakDist,
          point: hitPoint,
          normal,
          headshot: true,
        });
        continue;
      }

      // 3. Test Vertical Body Cylinder [y .. y + bodyHeight]
      const bodyHitDist = this.intersectVerticalCylinder(
        origin,
        direction,
        enemy.position.x,
        enemy.position.z,
        enemy.position.y,
        enemy.position.y + spec.bodyHeight,
        spec.bodyRadius + 0.06
      );

      if (bodyHitDist !== null && bodyHitDist <= maxDist) {
        const hitPoint = origin.clone().addScaledVector(direction, bodyHitDist);
        const relY = hitPoint.y - enemy.position.y;
        const isUpperHeadBand = relY >= spec.bodyHeight * 0.8;
        const normal = new THREE.Vector3(
          hitPoint.x - enemy.position.x,
          0,
          hitPoint.z - enemy.position.z
        );
        if (normal.lengthSq() > 0.0001) {
          normal.normalize();
        } else {
          normal.copy(direction).negate();
        }
        hits.push({
          enemyId: enemy.id,
          enemyType: enemy.type,
          distance: bodyHitDist,
          point: hitPoint,
          normal,
          headshot: isUpperHeadBand,
        });
      }
    }

    hits.sort((a, b) => a.distance - b.distance);
    return hits;
  }

  public damageEnemy(
    enemyId: number,
    damage: number,
    headshot: boolean,
    hitPoint: THREE.Vector3,
    impulseDir: THREE.Vector3,
    knockback: number,
    onExplosion?: (center: THREE.Vector3, radius: number) => void,
    onDamagePlayer?: (damage: number, blastOrigin: THREE.Vector3) => void,
    playerPosition?: THREE.Vector3
  ): EnemyDamageOutcome | null {
    const enemy = this.enemiesById.get(enemyId);
    if (!enemy || !enemy.alive) return null;

    const applied = Math.max(0, Number(damage.toFixed(2)));
    enemy.health = Math.max(0, Number((enemy.health - applied).toFixed(2)));
    enemy.hitFlashTimer = 1.0;

    // Apply stagger knockback scaled by knockbackResistance
    const kbScale = Math.max(0, 1 - enemy.combatConfig.knockbackResistance);
    if (knockback > 0 && kbScale > 0) {
      enemy.knockbackVel.x += impulseDir.x * knockback * kbScale;
      enemy.knockbackVel.z += impulseDir.z * knockback * kbScale;
    }

    this.eventBus.emit('enemy:hit', {
      enemyType: enemy.type,
      damage: applied,
      headshot,
    });

    let killed = false;
    if (enemy.health <= 0) {
      killed = true;
      this.handleEnemyKilled(
        enemy,
        headshot,
        onExplosion,
        onDamagePlayer,
        playerPosition
      );
    }

    return {
      enemyId: enemy.id,
      enemyType: enemy.type,
      damageApplied: applied,
      headshot,
      killed,
      hitPoint: hitPoint.clone(),
      hitNormal: impulseDir.clone().negate(),
    };
  }

  /**
   * Applies radial explosion damage to all alive enemies within `radius` (and optionally player).
   */
  public applyRadialDamage(
    center: THREE.Vector3,
    radius: number,
    maxDamage: number,
    knockback = 4.5,
    onExplosion?: (center: THREE.Vector3, radius: number) => void,
    onDamagePlayer?: (damage: number, blastOrigin: THREE.Vector3) => void,
    playerPosition?: THREE.Vector3,
    canHurtPlayer = false,
    maxPlayerDamage = 38
  ): EnemyDamageOutcome[] {
    const outcomes: EnemyDamageOutcome[] = [];
    const rSq = radius * radius;

    // Snapshot array because volatile Exploder chain-deaths may trigger inside loop
    const snapshot = [...this.activeEnemies];
    for (let i = 0; i < snapshot.length; i++) {
      const enemy = snapshot[i];
      if (!enemy.alive) continue;

      const dx = enemy.position.x - center.x;
      const dz = enemy.position.z - center.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > rSq) continue;

      const dist = Math.sqrt(distSq);
      const falloff = 1 - (dist / radius) * 0.65;
      const dmg = Math.max(4, Number((maxDamage * falloff).toFixed(2)));
      const dir =
        dist > 0.01
          ? new THREE.Vector3(dx / dist, 0, dz / dist)
          : new THREE.Vector3(0, 0, 1);

      const res = this.damageEnemy(
        enemy.id,
        dmg,
        false,
        enemy.position.clone().setY(1.0),
        dir,
        knockback * falloff,
        onExplosion,
        onDamagePlayer,
        playerPosition
      );
      if (res) {
        outcomes.push(res);
      }
    }

    if (canHurtPlayer && onDamagePlayer && playerPosition) {
      const pdx = playerPosition.x - center.x;
      const pdz = playerPosition.z - center.z;
      const pDist = Math.hypot(pdx, pdz);
      if (pDist <= radius) {
        const pFalloff = 1 - (pDist / radius) * 0.6;
        onDamagePlayer(Math.round(maxPlayerDamage * pFalloff), center);
      }
    }

    return outcomes;
  }

  private detonateExploder(
    exploder: ActiveEnemy,
    ctx: EnemyUpdateContext
  ): void {
    if (!exploder.alive) return;
    exploder.alive = false;
    exploder.health = 0;
    exploder.dyingTimer = 0.48; // Immediately release on next tick

    const blastCenter = exploder.position.clone();
    ctx.onExplosion?.(blastCenter, EXPLODER_BLAST_RADIUS);

    this.applyRadialDamage(
      blastCenter,
      EXPLODER_BLAST_RADIUS,
      140,
      6.0,
      ctx.onExplosion,
      (dmg, origin) => ctx.onDamagePlayer?.(dmg, origin),
      ctx.playerPosition,
      true,
      Math.round(exploder.combatConfig.meleeDamage * exploder.damageMultiplier)
    );
  }

  private handleEnemyKilled(
    enemy: ActiveEnemy,
    headshot: boolean,
    onExplosion?: (center: THREE.Vector3, radius: number) => void,
    onDamagePlayer?: (damage: number, blastOrigin: THREE.Vector3) => void,
    playerPosition?: THREE.Vector3
  ): void {
    enemy.alive = false;
    enemy.dyingTimer = 0;

    this.eventBus.emit('enemy:killed', {
      enemyType: enemy.type,
      headshot,
      creditsReward: enemy.combatConfig.creditsReward,
      xpReward: enemy.combatConfig.xpReward,
    });

    // Spawn loot drop
    this.maybeSpawnEnemyLoot(enemy);

    // Non-headshot Exploder kill bursts violently, hurting nearby zombies & close player!
    if (enemy.type === 'exploder' && !headshot) {
      const blastCenter = enemy.position.clone();
      enemy.dyingTimer = 0.45;
      onExplosion?.(blastCenter, 4.0);
      this.applyRadialDamage(
        blastCenter,
        4.0,
        120,
        5.2,
        onExplosion,
        onDamagePlayer,
        playerPosition,
        true,
        28
      );
    }
  }

  // ============================================================================
  // Pooled Glowing Loot Drops
  // ============================================================================

  private maybeSpawnEnemyLoot(enemy: ActiveEnemy): void {
    if (enemy.combatConfig.isBoss) {
      // Bosses drop guaranteed tactical cache around defeat point
      this.spawnPickup('health', 45, enemy.position.clone().add(new THREE.Vector3(0.8, 0, 0.4)));
      this.spawnPickup('armor', 40, enemy.position.clone().add(new THREE.Vector3(-0.8, 0, 0.4)));
      this.spawnPickup('ammo', 1, enemy.position.clone().add(new THREE.Vector3(0, 0, -0.8)));
      this.spawnPickup('heavy_ammo', 1, enemy.position.clone().add(new THREE.Vector3(0.5, 0, -0.7)));
      return;
    }

    if (this.nextRandom() > enemy.combatConfig.dropChance) return;

    const roll = this.nextRandom();
    let type: PickupType;
    let amount: number;
    if (roll < 0.34) {
      type = 'ammo';
      amount = 1;
    } else if (roll < 0.54) {
      type = 'health';
      amount = 25;
    } else if (roll < 0.72) {
      type = 'credits';
      amount = 25 + Math.floor(this.nextRandom() * 25);
    } else if (roll < 0.88) {
      type = 'armor';
      amount = 25;
    } else {
      type = 'heavy_ammo';
      amount = 1;
    }

    this.spawnPickup(type, amount, enemy.position);
  }

  public spawnPickup(
    type: PickupType,
    amount: number,
    position: THREE.Vector3
  ): LootPickupEntity {
    const item = this.pickupPool.acquire();
    item.id = this.nextPickupId++;
    item.type = type;
    item.amount = amount;
    item.position.set(position.x, 0, position.z);
    item.ageSec = 0;
    item.ttlSec = 35;
    item.active = true;

    const hex = PICKUP_COLORS[type];
    const coreMat = item.coreMesh.material as THREE.MeshStandardMaterial;
    coreMat.color.setHex(hex);
    coreMat.emissive.setHex(hex);

    const beaconMat = item.beaconMesh.material as THREE.MeshBasicMaterial;
    beaconMat.color.setHex(hex);

    item.mesh.position.copy(item.position);
    item.mesh.visible = true;
    this.activePickups.push(item);
    return item;
  }

  /**
   * Spawns a rationed tactical supply drop (used between Survival waves & Boss Rush rounds).
   */
  public spawnSupplyCache(aroundPosition: THREE.Vector3): void {
    const offsets: Array<[PickupType, number, number, number]> = [
      ['health', 40, 1.8, 0.8],
      ['armor', 35, -1.8, 0.8],
      ['ammo', 1, 0, 2.1],
      ['heavy_ammo', 1, 0, -2.0],
    ];
    for (const [type, amount, ox, oz] of offsets) {
      const pos = new THREE.Vector3(
        THREE.MathUtils.clamp(
          aroundPosition.x + ox,
          -this.arenaHalfExtent + 2,
          this.arenaHalfExtent - 2
        ),
        0,
        THREE.MathUtils.clamp(
          aroundPosition.z + oz,
          -this.arenaHalfExtent + 2,
          this.arenaHalfExtent - 2
        )
      );
      if (this.collisionResolver) {
        this.collisionResolver(pos, 0.45);
      }
      this.spawnPickup(type, amount, pos);
    }
  }

  private updatePickups(dt: number, ctx: EnemyUpdateContext): void {
    for (let i = this.activePickups.length - 1; i >= 0; i--) {
      const p = this.activePickups[i];
      p.ageSec += dt;
      if (p.ageSec >= p.ttlSec) {
        this.pickupPool.release(p);
        this.activePickups.splice(i, 1);
        continue;
      }

      // Bobbing + rotating beacon visual
      p.coreMesh.rotation.y += dt * 2.2;
      p.coreMesh.position.y = 0.28 + Math.sin(p.ageSec * 3.4) * 0.08;

      if (!ctx.playerDead) {
        const dx = ctx.playerPosition.x - p.position.x;
        const dz = ctx.playerPosition.z - p.position.z;
        const distSq = dx * dx + dz * dz;

        // Magnetic pull within 2.5m
        if (distSq < 2.5 * 2.5 && distSq > 0.01) {
          const dist = Math.sqrt(distSq);
          p.position.x += (dx / dist) * 6.5 * dt;
          p.position.z += (dz / dist) * 6.5 * dt;
          p.mesh.position.copy(p.position);
        }

        // Collect within 1.35m
        if (distSq <= 1.35 * 1.35) {
          this.eventBus.emit('pickup:collected', {
            type: p.type,
            amount: p.amount,
          });
          ctx.onPickupCollected?.(p.type, p.amount);
          this.pickupPool.release(p);
          this.activePickups.splice(i, 1);
        }
      }
    }
  }

  // ============================================================================
  // HUD Telemetry & Boss Health Queries
  // ============================================================================

  public getAliveEnemyCount(): number {
    let count = 0;
    for (let i = 0; i < this.activeEnemies.length; i++) {
      if (this.activeEnemies[i].alive) count++;
    }
    return count;
  }

  public getAliveEnemies(): readonly ActiveEnemy[] {
    return this.activeEnemies.filter((e) => e.alive);
  }

  public getActivePickups(): readonly LootPickupEntity[] {
    return this.activePickups;
  }

  /**
   * Returns active Boss HUD info if a Mini-Boss or Boss is currently alive.
   */
  public getActiveBossInfo(): HUDBossInfo | null {
    for (let i = 0; i < this.activeEnemies.length; i++) {
      const e = this.activeEnemies[i];
      if (e.alive && e.combatConfig.isBoss) {
        return {
          name: e.combatConfig.displayName,
          type: e.type,
          health: Math.ceil(e.health),
          maxHealth: e.maxHealth,
        };
      }
    }
    return null;
  }

  /**
   * Projects damaged enemies into 2D screen coordinates for optional floating health bars.
   */
  public getScreenProjectedHealthBars(
    camera: THREE.Camera,
    viewportWidth: number,
    viewportHeight: number
  ): ScreenProjectedEnemyBar[] {
    const bars: ScreenProjectedEnemyBar[] = [];
    for (let i = 0; i < this.activeEnemies.length; i++) {
      const e = this.activeEnemies[i];
      if (!e.alive) continue;
      if (!e.combatConfig.isBoss && e.health >= e.maxHealth) continue;

      this._projVec.set(
        e.position.x,
        e.position.y + e.visualSpec.bodyHeight + 0.28,
        e.position.z
      );
      this._projVec.project(camera);
      if (this._projVec.z < -1 || this._projVec.z > 1) continue;

      const sx = (this._projVec.x * 0.5 + 0.5) * viewportWidth;
      const sy = (-this._projVec.y * 0.5 + 0.5) * viewportHeight;
      bars.push({
        enemyId: e.id,
        type: e.type,
        name: e.combatConfig.displayName,
        isBoss: e.combatConfig.isBoss,
        health: e.health,
        maxHealth: e.maxHealth,
        screenX: sx,
        screenY: sy,
      });
    }
    return bars;
  }

  // ============================================================================
  // Low-level Geometry & Pool Release Helpers
  // ============================================================================

  private releaseEnemyAtIndex(index: number): void {
    const enemy = this.activeEnemies[index];
    this.enemiesById.delete(enemy.id);
    this.rigPools.get(enemy.type)?.release(enemy.rig);
    this.activeEnemies.splice(index, 1);
  }

  private releaseAcidAtIndex(index: number): void {
    const proj = this.activeAcidProjectiles[index];
    this.acidPool.release(proj);
    this.activeAcidProjectiles.splice(index, 1);
  }

  private intersectSphere(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    cx: number,
    cy: number,
    cz: number,
    radius: number
  ): number | null {
    const ocx = origin.x - cx;
    const ocy = origin.y - cy;
    const ocz = origin.z - cz;
    const b = ocx * dir.x + ocy * dir.y + ocz * dir.z;
    const c = ocx * ocx + ocy * ocy + ocz * ocz - radius * radius;
    const disc = b * b - c;
    if (disc < 0) return null;
    const sqrtD = Math.sqrt(disc);
    const t0 = -b - sqrtD;
    if (t0 >= 0) return t0;
    const t1 = -b + sqrtD;
    return t1 >= 0 ? 0 : null;
  }

  private intersectVerticalCylinder(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    cx: number,
    cz: number,
    minY: number,
    maxY: number,
    radius: number
  ): number | null {
    const ox = origin.x - cx;
    const oz = origin.z - cz;
    const a = dir.x * dir.x + dir.z * dir.z;
    const b = 2 * (ox * dir.x + oz * dir.z);
    const c = ox * ox + oz * oz - radius * radius;

    if (a < 1e-7) {
      // Ray nearly vertical
      if (c > 0) return null;
      if (dir.y > 0 && origin.y <= maxY) {
        return Math.max(0, (minY - origin.y) / dir.y);
      }
      if (dir.y < 0 && origin.y >= minY) {
        return Math.max(0, (maxY - origin.y) / dir.y);
      }
      return null;
    }

    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    const sqrtD = Math.sqrt(disc);
    const t0 = (-b - sqrtD) / (2 * a);
    const t1 = (-b + sqrtD) / (2 * a);

    if (t1 < 0) return null;
    const tCandidate = t0 >= 0 ? t0 : 0;
    const yAtT = origin.y + dir.y * tCandidate;
    if (yAtT >= minY && yAtT <= maxY) {
      return tCandidate;
    }

    // Check top/bottom cap entry
    if (Math.abs(dir.y) > 1e-6) {
      const capY = yAtT < minY ? minY : maxY;
      const tCap = (capY - origin.y) / dir.y;
      if (tCap >= Math.max(0, t0) && tCap <= t1) {
        return tCap;
      }
    }
    return null;
  }

  private nextRandom(): number {
    this.rngSeed = (this.rngSeed * 1664525 + 1013904223) >>> 0;
    return this.rngSeed / 0xffffffff;
  }

  private lerpAngle(current: number, target: number, alpha: number): number {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * alpha;
  }
}
