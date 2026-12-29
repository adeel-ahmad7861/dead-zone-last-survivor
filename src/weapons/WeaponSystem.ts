import * as THREE from 'three';
import { EventBus, globalEventBus } from '../core/EventBus';
import type {
  EnemyType,
  GameEventMap,
  WeaponId,
  WeaponUpgradeLevels,
} from '../types/contracts';
import {
  WEAPON_DEFINITIONS,
  WEAPON_SLOT_ORDER,
  computeUpgradedWeaponStats,
  type ComputedWeaponStats,
  type WeaponDefinition,
} from './WeaponConfig';

export interface EnvironmentRayHit {
  distance: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
}

export interface EnemyRayCandidate {
  enemyId: number;
  enemyType: EnemyType;
  distance: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  headshot: boolean;
}

export interface EnemyDamageOutcome {
  enemyId: number;
  enemyType: EnemyType;
  damageApplied: number;
  headshot: boolean;
  killed: boolean;
  hitPoint: THREE.Vector3;
  hitNormal: THREE.Vector3;
}

export interface WeaponBallisticsCallbacks {
  /** Raycast solid world obstacles (walls/buildings/vehicles) */
  raycastEnvironment?: (
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxDist: number
  ) => EnvironmentRayHit | null;

  /**
   * Finds enemy hits sorted closest-first along a ray up to maxDist.
   */
  raycastEnemies?: (
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxDist: number
  ) => EnemyRayCandidate[];

  /**
   * Applies direct projectile damage + knockback to a specific enemy.
   */
  damageEnemy?: (
    enemyId: number,
    damage: number,
    headshot: boolean,
    hitPoint: THREE.Vector3,
    impulseDir: THREE.Vector3,
    knockback: number
  ) => EnemyDamageOutcome | null;

  /**
   * Applies radial explosive damage (used by XM-90 Rotary Cannon & explosive barrels).
   */
  applySplashDamage?: (
    center: THREE.Vector3,
    radius: number,
    maxDamage: number,
    knockback: number
  ) => EnemyDamageOutcome[];
}

export interface WeaponTracerSegment {
  start: THREE.Vector3;
  end: THREE.Vector3;
  colorHex: number;
}

export interface WeaponEnvironmentImpact {
  point: THREE.Vector3;
  normal: THREE.Vector3;
}

export interface WeaponExplosionEvent {
  center: THREE.Vector3;
  radius: number;
}

export interface WeaponFireRequest {
  /** Camera / crosshair ray origin */
  aimOrigin: THREE.Vector3;
  /** Normalized camera / crosshair ray direction */
  aimDirection: THREE.Vector3;
  /** Optional 3D gun barrel tip position for visual tracer origin */
  muzzleOrigin?: THREE.Vector3;
  isAiming: boolean;
  triggerHeld: boolean;
  triggerJustPressed: boolean;
  callbacks?: WeaponBallisticsCallbacks;
}

export interface WeaponFireResult {
  fired: boolean;
  weaponId: WeaponId;
  pelletsFired: number;
  rayDirections: THREE.Vector3[];
  tracers: WeaponTracerSegment[];
  enemyHits: EnemyDamageOutcome[];
  environmentImpacts: WeaponEnvironmentImpact[];
  explosions: WeaponExplosionEvent[];
  anyHeadshot: boolean;
  anyKill: boolean;
  recoilPitchRad: number;
  recoilYawRad: number;
  cameraTrauma: number;
  muzzleColorHex: number;
  triggeredAutoReload: boolean;
}

interface PerWeaponRuntimeState {
  magAmmo: number;
  reserveAmmo: number;
  upgrades: WeaponUpgradeLevels;
  stats: ComputedWeaponStats;
}

const DEFAULT_UPGRADES: WeaponUpgradeLevels = {
  damage: 0,
  fireRate: 0,
  reloadSpeed: 0,
  magSize: 0,
};

const EMPTY_FIRE_RESULT = (weaponId: WeaponId): WeaponFireResult => ({
  fired: false,
  weaponId,
  pelletsFired: 0,
  rayDirections: [],
  tracers: [],
  enemyHits: [],
  environmentImpacts: [],
  explosions: [],
  anyHeadshot: false,
  anyKill: false,
  recoilPitchRad: 0,
  recoilYawRad: 0,
  cameraTrauma: 0,
  muzzleColorHex: WEAPON_DEFINITIONS[weaponId].muzzleColorHex,
  triggeredAutoReload: false,
});

/**
 * WeaponSystem — Manages all 5 tactical weapons, magazine & reserve pools,
 * 5-tier stat upgrade scaling, reload state machine, empty-mag auto-reload,
 * 8-pellet shotgun buckshot cone, 3-target sniper piercing, and heavy explosive splash.
 */
export class WeaponSystem {
  private readonly states = new Map<WeaponId, PerWeaponRuntimeState>();
  private unlockedWeapons: WeaponId[] = ['pistol'];
  private activeWeaponId: WeaponId = 'pistol';

  private fireCooldownSec = 0;
  private isReloadingFlag = false;
  private reloadElapsedSec = 0;
  private reloadDurationSec = 1.3;

  private dynamicSpreadBloom = 0;
  private shotCounter = 0;
  private readonly eventBus: EventBus<GameEventMap>;

  // Reusable math helpers for cone dispersion
  private readonly _upRef = new THREE.Vector3(0, 1, 0);
  private readonly _altRef = new THREE.Vector3(1, 0, 0);
  private readonly _tangentU = new THREE.Vector3();
  private readonly _tangentV = new THREE.Vector3();

  constructor(
    unlockedWeapons: WeaponId[] = ['pistol'],
    equippedWeapon: WeaponId = 'pistol',
    weaponUpgrades?: Partial<Record<WeaponId, Partial<WeaponUpgradeLevels>>>,
    eventBus: EventBus<GameEventMap> = globalEventBus
  ) {
    this.eventBus = eventBus;
    this.configureLoadout(unlockedWeapons, equippedWeapon, weaponUpgrades, true);
  }

  /**
   * Applies unlocked weapons, active equipped weapon, and 5-tier weapon upgrades.
   */
  public configureLoadout(
    unlockedWeapons: WeaponId[],
    equippedWeapon: WeaponId,
    weaponUpgrades?: Partial<Record<WeaponId, Partial<WeaponUpgradeLevels>>>,
    resetAmmo = true
  ): void {
    const validUnlocked = WEAPON_SLOT_ORDER.filter((id) =>
      unlockedWeapons.includes(id)
    );
    if (!validUnlocked.includes('pistol')) {
      validUnlocked.unshift('pistol');
    }
    this.unlockedWeapons = validUnlocked;

    for (const id of WEAPON_SLOT_ORDER) {
      const def = WEAPON_DEFINITIONS[id];
      const rawUpg = weaponUpgrades?.[id];
      const upgrades: WeaponUpgradeLevels = {
        damage: rawUpg?.damage ?? DEFAULT_UPGRADES.damage,
        fireRate: rawUpg?.fireRate ?? DEFAULT_UPGRADES.fireRate,
        reloadSpeed: rawUpg?.reloadSpeed ?? DEFAULT_UPGRADES.reloadSpeed,
        magSize: rawUpg?.magSize ?? DEFAULT_UPGRADES.magSize,
      };
      const stats = computeUpgradedWeaponStats(id, upgrades);
      const existing = this.states.get(id);

      if (resetAmmo || !existing) {
        const startReserve = def.infiniteReserve
          ? stats.maxReserve
          : Math.min(
              stats.maxReserve,
              Math.round(def.startingReserve * (1 + upgrades.magSize * 0.12))
            );
        this.states.set(id, {
          magAmmo: stats.magSize,
          reserveAmmo: startReserve,
          upgrades,
          stats,
        });
      } else {
        existing.upgrades = upgrades;
        existing.stats = stats;
        existing.magAmmo = Math.min(existing.magAmmo, stats.magSize);
        existing.reserveAmmo = def.infiniteReserve
          ? stats.maxReserve
          : Math.min(existing.reserveAmmo, stats.maxReserve);
      }
    }

    const nextActive = this.unlockedWeapons.includes(equippedWeapon)
      ? equippedWeapon
      : this.unlockedWeapons[0];
    this.activeWeaponId = nextActive;

    if (resetAmmo) {
      this.fireCooldownSec = 0;
      this.isReloadingFlag = false;
      this.reloadElapsedSec = 0;
      this.dynamicSpreadBloom = 0;
    }
  }

  public update(dt: number, isAiming = false, isMoving = false): void {
    const clampedDt = Number.isFinite(dt) ? Math.max(0, dt) : 0;

    if (this.fireCooldownSec > 0) {
      this.fireCooldownSec = Math.max(0, this.fireCooldownSec - clampedDt);
    }

    // Decay dynamic recoil bloom smoothly
    const bloomDecayRate = isAiming ? 7.5 : 5.2;
    this.dynamicSpreadBloom *= Math.exp(-bloomDecayRate * clampedDt);
    if (isMoving && this.dynamicSpreadBloom < 0.004) {
      this.dynamicSpreadBloom = 0.004;
    }
    if (this.dynamicSpreadBloom < 0.0001) {
      this.dynamicSpreadBloom = 0;
    }

    // Advance reload timer
    if (this.isReloadingFlag) {
      this.reloadElapsedSec += clampedDt;
      if (this.reloadElapsedSec >= this.reloadDurationSec) {
        this.completeReload();
      }
    }
  }

  /**
   * Attempts to fire the active weapon and resolves multi-pellet, piercing, and explosive ballistics.
   */
  public tryFire(request: WeaponFireRequest): WeaponFireResult {
    const weaponId = this.activeWeaponId;
    const def = WEAPON_DEFINITIONS[weaponId];
    const state = this.getState(weaponId);

    const wantsToShoot = request.triggerHeld || request.triggerJustPressed;
    if (!wantsToShoot) {
      return EMPTY_FIRE_RESULT(weaponId);
    }

    if (this.isReloadingFlag || this.fireCooldownSec > 0) {
      return EMPTY_FIRE_RESULT(weaponId);
    }

    // Empty magazine -> trigger auto-reload if reserve ammo is available
    if (state.magAmmo <= 0) {
      const started = this.startReload();
      const emptyRes = EMPTY_FIRE_RESULT(weaponId);
      emptyRes.triggeredAutoReload = started;
      return emptyRes;
    }

    // Consume 1 round from magazine
    state.magAmmo -= 1;
    this.fireCooldownSec = state.stats.fireIntervalSec;
    this.shotCounter += 1;

    this.eventBus.emit('weapon:fired', {
      weaponId,
      magAmmo: state.magAmmo,
      reserveAmmo: state.reserveAmmo,
    });

    // Compute cone spread angle (radians)
    const baseSpread = request.isAiming ? def.adsSpreadRad : def.hipSpreadRad;
    const effectiveSpread =
      baseSpread + (request.isAiming ? this.dynamicSpreadBloom * 0.45 : this.dynamicSpreadBloom);

    this.dynamicSpreadBloom = Math.min(
      0.085,
      this.dynamicSpreadBloom + def.recoilBloom
    );

    const tracerStart = request.muzzleOrigin
      ? request.muzzleOrigin.clone()
      : request.aimOrigin.clone();

    const baseDir = request.aimDirection.clone().normalize();
    this.buildOrthoBasis(baseDir);

    const rayDirections: THREE.Vector3[] = [];
    const tracers: WeaponTracerSegment[] = [];
    const enemyHits: EnemyDamageOutcome[] = [];
    const environmentImpacts: WeaponEnvironmentImpact[] = [];
    const explosions: WeaponExplosionEvent[] = [];

    const callbacks = request.callbacks;
    let anyHeadshot = false;
    let anyKill = false;

    for (let pelletIdx = 0; pelletIdx < def.pellets; pelletIdx++) {
      const pelletDir = this.computePelletDirection(
        baseDir,
        effectiveSpread,
        pelletIdx,
        def.pellets
      );
      rayDirections.push(pelletDir);

      // 1. Check solid environment occlusion first
      const envHit =
        callbacks?.raycastEnvironment?.(
          request.aimOrigin,
          pelletDir,
          def.range
        ) ?? null;
      const maxEnemyDist = envHit ? Math.min(def.range, envHit.distance) : def.range;

      // 2. Check enemy intersections up to environment wall distance
      const candidates =
        callbacks?.raycastEnemies?.(
          request.aimOrigin,
          pelletDir,
          maxEnemyDist
        ) ?? [];

      let terminalPoint = envHit
        ? envHit.point.clone()
        : request.aimOrigin.clone().addScaledVector(pelletDir, def.range);
      let stoppedBeforeWall = false;

      if (candidates.length > 0) {
        const maxTargets = Math.max(1, def.pierceCount);
        const hitCount = Math.min(maxTargets, candidates.length);

        for (let h = 0; h < hitCount; h++) {
          const candidate = candidates[h];
          // Piercing shots retain high lethality across up to 3 lined-up infected
          const pierceFalloff = h === 0 ? 1.0 : h === 1 ? 0.88 : 0.76;
          const headshotMult = candidate.headshot ? def.headshotMultiplier : 1.0;
          const finalDamage = Number(
            (state.stats.damage * headshotMult * pierceFalloff).toFixed(2)
          );

          const outcome =
            callbacks?.damageEnemy?.(
              candidate.enemyId,
              finalDamage,
              candidate.headshot,
              candidate.point,
              pelletDir,
              def.knockback
            ) ?? {
              enemyId: candidate.enemyId,
              enemyType: candidate.enemyType,
              damageApplied: finalDamage,
              headshot: candidate.headshot,
              killed: false,
              hitPoint: candidate.point.clone(),
              hitNormal: candidate.normal.clone(),
            };

          enemyHits.push(outcome);
          if (outcome.headshot) anyHeadshot = true;
          if (outcome.killed) anyKill = true;

          // Non-piercing rounds terminate on first hit; sniper piercing continues through up to 3 targets
          if (hitCount < maxTargets || def.pierceCount <= 1) {
            terminalPoint = candidate.point.clone();
            stoppedBeforeWall = true;
            break;
          } else if (h === maxTargets - 1) {
            terminalPoint = candidate.point.clone();
            stoppedBeforeWall = true;
          }
        }
      }

      if (!stoppedBeforeWall && envHit) {
        environmentImpacts.push({
          point: envHit.point.clone(),
          normal: envHit.normal.clone(),
        });
      }

      // 3. Heavy weapon explosive splash at impact point
      if (def.splashRadius > 0) {
        explosions.push({
          center: terminalPoint.clone(),
          radius: def.splashRadius,
        });
        if (callbacks?.applySplashDamage) {
          const splashOutcomes = callbacks.applySplashDamage(
            terminalPoint,
            def.splashRadius,
            state.stats.damage * 0.85,
            def.knockback * 1.15
          );
          for (let s = 0; s < splashOutcomes.length; s++) {
            enemyHits.push(splashOutcomes[s]);
            if (splashOutcomes[s].killed) anyKill = true;
          }
        }
      }

      tracers.push({
        start: tracerStart.clone(),
        end: terminalPoint,
        colorHex: def.muzzleColorHex,
      });
    }

    // Trigger immediate empty-magazine auto-reload when last round in mag is fired
    let triggeredAutoReload = false;
    if (state.magAmmo === 0) {
      triggeredAutoReload = this.startReload();
    }

    // Alternate/slight random yaw kick
    const yawSign = ((this.shotCounter * 7919) % 100) / 50 - 1; // [-1..1]
    const recoilYawRad = def.recoilYawRad * yawSign;

    return {
      fired: true,
      weaponId,
      pelletsFired: def.pellets,
      rayDirections,
      tracers,
      enemyHits,
      environmentImpacts,
      explosions,
      anyHeadshot,
      anyKill,
      recoilPitchRad: request.isAiming
        ? def.recoilPitchRad * 0.72
        : def.recoilPitchRad,
      recoilYawRad,
      cameraTrauma: def.cameraTrauma,
      muzzleColorHex: def.muzzleColorHex,
      triggeredAutoReload,
    };
  }

  /**
   * Starts reloading the active weapon if not full and reserve ammo exists.
   */
  public startReload(): boolean {
    if (this.isReloadingFlag) return false;
    const def = WEAPON_DEFINITIONS[this.activeWeaponId];
    const state = this.getState(this.activeWeaponId);

    if (state.magAmmo >= state.stats.magSize) return false;
    if (!def.infiniteReserve && state.reserveAmmo <= 0) return false;

    this.isReloadingFlag = true;
    this.reloadElapsedSec = 0;
    this.reloadDurationSec = state.stats.reloadDurationSec;

    this.eventBus.emit('weapon:reload_start', {
      weaponId: this.activeWeaponId,
      durationSec: this.reloadDurationSec,
    });
    return true;
  }

  public cancelReload(): void {
    this.isReloadingFlag = false;
    this.reloadElapsedSec = 0;
  }

  private completeReload(): void {
    const def = WEAPON_DEFINITIONS[this.activeWeaponId];
    const state = this.getState(this.activeWeaponId);

    const needed = Math.max(0, state.stats.magSize - state.magAmmo);
    if (def.infiniteReserve) {
      state.magAmmo = state.stats.magSize;
      state.reserveAmmo = state.stats.maxReserve;
    } else {
      const toLoad = Math.min(needed, state.reserveAmmo);
      state.magAmmo += toLoad;
      state.reserveAmmo -= toLoad;
    }

    this.isReloadingFlag = false;
    this.reloadElapsedSec = 0;

    this.eventBus.emit('weapon:reload_complete', {
      weaponId: this.activeWeaponId,
      magAmmo: state.magAmmo,
      reserveAmmo: state.reserveAmmo,
    });
  }

  // ============================================================================
  // Weapon Switching & Ammo Restock Pickups
  // ============================================================================

  public switchWeapon(weaponId: WeaponId): boolean {
    if (!this.unlockedWeapons.includes(weaponId)) return false;
    if (this.activeWeaponId === weaponId) return true;

    this.cancelReload();
    this.activeWeaponId = weaponId;
    this.fireCooldownSec = Math.min(this.fireCooldownSec, 0.14);
    this.dynamicSpreadBloom = 0;

    this.eventBus.emit('weapon:switched', { weaponId });
    return true;
  }

  /**
   * Switches by 1-indexed slot key (1=pistol, 2=rifle, 3=shotgun, 4=sniper, 5=heavy).
   */
  public switchWeaponBySlot(slotNumber: number): boolean {
    const idx = Math.round(slotNumber) - 1;
    if (idx < 0 || idx >= WEAPON_SLOT_ORDER.length) return false;
    return this.switchWeapon(WEAPON_SLOT_ORDER[idx]);
  }

  /**
   * Cycles forward (+1) or backward (-1) among currently unlocked weapons.
   */
  public cycleWeapon(direction: 1 | -1 = 1): WeaponId {
    if (this.unlockedWeapons.length <= 1) return this.activeWeaponId;
    const currIdx = this.unlockedWeapons.indexOf(this.activeWeaponId);
    const step = direction >= 0 ? 1 : -1;
    const nextIdx =
      (currIdx + step + this.unlockedWeapons.length) %
      this.unlockedWeapons.length;
    this.switchWeapon(this.unlockedWeapons[nextIdx]);
    return this.activeWeaponId;
  }

  public unlockWeaponDuringRun(weaponId: WeaponId): void {
    if (!this.unlockedWeapons.includes(weaponId)) {
      this.unlockedWeapons = WEAPON_SLOT_ORDER.filter(
        (id) => this.unlockedWeapons.includes(id) || id === weaponId
      );
    }
  }

  /**
   * Restocks standard or heavy reserve ammo across unlocked matching weapons.
   * Returns total rounds added.
   */
  public addAmmoPickup(
    pickupType: 'ammo' | 'heavy_ammo',
    scale = 1.0
  ): number {
    let totalAdded = 0;
    for (const id of this.unlockedWeapons) {
      const def = WEAPON_DEFINITIONS[id];
      if (def.infiniteReserve) continue;
      if (pickupType === 'heavy_ammo' && !def.usesHeavyAmmo) continue;
      if (pickupType === 'ammo' && def.usesHeavyAmmo) continue;

      const state = this.getState(id);
      const grant = Math.max(1, Math.round(def.pickupAmmoGrant * scale));
      const before = state.reserveAmmo;
      state.reserveAmmo = Math.min(state.stats.maxReserve, state.reserveAmmo + grant);
      totalAdded += state.reserveAmmo - before;
    }

    // Auto-reload active weapon if its magazine was sitting completely dry
    const activeState = this.getState(this.activeWeaponId);
    if (activeState.magAmmo === 0 && activeState.reserveAmmo > 0 && !this.isReloadingFlag) {
      this.startReload();
    }
    return totalAdded;
  }

  public refillAllAmmo(): void {
    for (const id of WEAPON_SLOT_ORDER) {
      const state = this.getState(id);
      state.magAmmo = state.stats.magSize;
      state.reserveAmmo = state.stats.maxReserve;
    }
    this.cancelReload();
  }

  // ============================================================================
  // State Inspection Getters (for HUD, Camera ADS FOV, and Tests)
  // ============================================================================

  public getActiveWeaponId(): WeaponId {
    return this.activeWeaponId;
  }

  public getActiveDefinition(): WeaponDefinition {
    return WEAPON_DEFINITIONS[this.activeWeaponId];
  }

  public getActiveStats(): ComputedWeaponStats {
    return this.getState(this.activeWeaponId).stats;
  }

  public getStatsForWeapon(weaponId: WeaponId): ComputedWeaponStats {
    return this.getState(weaponId).stats;
  }

  public getUnlockedWeapons(): WeaponId[] {
    return [...this.unlockedWeapons];
  }

  public getMagAmmo(weaponId: WeaponId = this.activeWeaponId): number {
    return this.getState(weaponId).magAmmo;
  }

  public getMagCapacity(weaponId: WeaponId = this.activeWeaponId): number {
    return this.getState(weaponId).stats.magSize;
  }

  public getReserveAmmo(weaponId: WeaponId = this.activeWeaponId): number {
    return this.getState(weaponId).reserveAmmo;
  }

  public isReloading(): boolean {
    return this.isReloadingFlag;
  }

  public getReloadProgress(): number {
    if (!this.isReloadingFlag || this.reloadDurationSec <= 0) return 0;
    return THREE.MathUtils.clamp(
      this.reloadElapsedSec / this.reloadDurationSec,
      0,
      1
    );
  }

  /**
   * Normalized crosshair spread [0..1] for dynamic HUD reticle expansion.
   */
  public getCrosshairSpread(isAiming = false): number {
    const def = this.getActiveDefinition();
    const base = isAiming ? def.adsSpreadRad : def.hipSpreadRad;
    const raw = base + (isAiming ? this.dynamicSpreadBloom * 0.45 : this.dynamicSpreadBloom);
    return THREE.MathUtils.clamp(raw / 0.1, 0.02, 1.0);
  }

  public getAdsFov(): number {
    return this.getActiveDefinition().adsFov;
  }

  private getState(weaponId: WeaponId): PerWeaponRuntimeState {
    let st = this.states.get(weaponId);
    if (!st) {
      const stats = computeUpgradedWeaponStats(weaponId, DEFAULT_UPGRADES);
      st = {
        magAmmo: stats.magSize,
        reserveAmmo: stats.maxReserve,
        upgrades: { ...DEFAULT_UPGRADES },
        stats,
      };
      this.states.set(weaponId, st);
    }
    return st;
  }

  private buildOrthoBasis(forward: THREE.Vector3): void {
    const ref = Math.abs(forward.y) < 0.92 ? this._upRef : this._altRef;
    this._tangentU.crossVectors(forward, ref).normalize();
    this._tangentV.crossVectors(this._tangentU, forward).normalize();
  }

  private computePelletDirection(
    baseDir: THREE.Vector3,
    maxSpreadRad: number,
    pelletIdx: number,
    totalPellets: number
  ): THREE.Vector3 {
    if (maxSpreadRad <= 0.00001) {
      return baseDir.clone();
    }

    let theta: number;
    let radiusFactor: number;

    if (totalPellets > 1) {
      // Structured 8-pellet combat buckshot pattern: 1 tight inner core pellet + 7 radial ring pellets with organic jitter
      if (pelletIdx === 0) {
        theta = (this.shotCounter * 2.39996) % (Math.PI * 2);
        radiusFactor = 0.22;
      } else {
        const ringCount = totalPellets - 1;
        const ringIdx = pelletIdx - 1;
        const jitterA = (((this.shotCounter * 31 + pelletIdx * 17) % 29) / 29 - 0.5) * 0.35;
        const jitterR = 0.68 + (((this.shotCounter * 13 + pelletIdx * 23) % 19) / 19) * 0.32;
        theta = (ringIdx / ringCount) * Math.PI * 2 + jitterA;
        radiusFactor = jitterR;
      }
    } else {
      // Single-projectile spread
      theta = (((this.shotCounter * 73 + 19) % 360) / 360) * Math.PI * 2;
      radiusFactor = ((this.shotCounter * 41 + 7) % 100) / 100;
    }

    const angle = maxSpreadRad * radiusFactor;
    const offsetU = Math.cos(theta) * Math.tan(angle);
    const offsetV = Math.sin(theta) * Math.tan(angle);

    return baseDir
      .clone()
      .addScaledVector(this._tangentU, offsetU)
      .addScaledVector(this._tangentV, offsetV)
      .normalize();
  }
}
