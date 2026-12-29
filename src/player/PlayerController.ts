import * as THREE from 'three';
import { EventBus, globalEventBus } from '../core/EventBus';
import type {
  GameEventMap,
  PlayerSettings,
  SkinId,
  SuitUpgradeLevels,
  WeaponId,
} from '../types/contracts';
import { SurvivorRig } from './SurvivorRig';

export type CircleCollisionResolver = (
  position: THREE.Vector3,
  radius: number
) => void;

export interface InteractiveNode {
  id: string;
  position: THREE.Vector3;
  radius: number;
  prompt: string;
  enabled: boolean;
}

export interface PlayerDamageResult {
  applied: boolean;
  totalDamage: number;
  healthDamage: number;
  armorDamage: number;
  died: boolean;
  angleRad: number;
}

export interface PlayerUpdateInput {
  dt: number;
  /** Strafe [-1..1] */
  moveX: number;
  /** Forward [-1..1] */
  moveY: number;
  jumpPressed: boolean;
  isSprinting: boolean;
  isAiming: boolean;
  isShooting: boolean;
  isReloading: boolean;
  reloadProgress: number;
  cameraYaw: number;
  cameraPitch: number;
  cameraForwardPlanar: THREE.Vector3;
  cameraRightPlanar: THREE.Vector3;
}

export interface PlayerControllerOptions {
  spawnPosition?: THREE.Vector3;
  initialSkin?: SkinId;
  initialWeapon?: WeaponId;
  suitUpgrades?: Partial<SuitUpgradeLevels>;
  settings?: Partial<PlayerSettings>;
  eventBus?: EventBus<GameEventMap>;
  collisionResolver?: CircleCollisionResolver | null;
  arenaHalfExtent?: number;
}

const BASE_MAX_HEALTH = 100;
const HEALTH_PER_SUIT_TIER = 25;

const BASE_MAX_ARMOR = 50;
const ARMOR_PER_SUIT_TIER = 25;
/** Active armor absorbs 65% of incoming damage */
export const ARMOR_MITIGATION_RATIO = 0.65;
/** 0.35s post-hit invulnerability window */
export const POST_HIT_INVULNERABILITY_SEC = 0.35;

const BASE_WALK_SPEED = 5.5;
const BASE_ADS_SPEED = 3.45;
const BASE_SPRINT_SPEED = 8.35;

const MAX_STAMINA = 100;
const STAMINA_DRAIN_PER_SEC = 24;
const STAMINA_REGEN_PER_SEC = 22;
const STAMINA_REGEN_DELAY_SEC = 0.65;
const STAMINA_MIN_TO_RESUME_SPRINT = 18;

const JUMP_VELOCITY = 6.9;
const GRAVITY = -19.6;
const HEALTH_REGEN_DELAY_SEC = 3.8;

/**
 * PlayerController — 3D Tactical Survivor Movement, Physics, Health/Armor Mitigation,
 * Post-Hit Invulnerability, Configurable Health Regen, Revive, and Interaction Detection.
 */
export class PlayerController {
  public readonly rig: SurvivorRig;
  public readonly position = new THREE.Vector3(0, 0, 0);
  public readonly velocity = new THREE.Vector3(0, 0, 0);
  public readonly radius = 0.42;
  public readonly eyeHeight = 1.62;

  private maxHealth = BASE_MAX_HEALTH;
  private health = BASE_MAX_HEALTH;
  private maxArmor = BASE_MAX_ARMOR;
  private armor = BASE_MAX_ARMOR;
  private maxStamina = MAX_STAMINA;
  private stamina = MAX_STAMINA;

  private moveSpeedMultiplier = 1.0;
  private suitRegenTier = 0;
  /** OFF by default unless toggled in Settings or suit Bio-Regen upgrade is unlocked */
  private settingsHealthRegenEnabled = false;

  private invulnerabilityTimer = 0;
  private timeSinceLastDamage = 999;
  private sprintExhausted = false;
  private sprintRecoveryDelay = 0;
  private grounded = true;
  private dead = false;
  private activelySprinting = false;
  private reviveUsedThisRun = false;

  private headingYaw = 0;
  private lastDamageAngleRad = 0;
  private footstepAccumulator = 0;

  private collisionResolver: CircleCollisionResolver | null = null;
  private arenaHalfExtent = 51.2;
  private readonly eventBus: EventBus<GameEventMap>;

  private interactiveNodes: InteractiveNode[] = [];
  private nearestInteractive: InteractiveNode | null = null;

  private onFootstepCallback: ((isSprinting: boolean) => void) | null = null;

  // Scratch vectors for zero-GC update loop
  private readonly _moveDir = new THREE.Vector3();
  private readonly _planarVel = new THREE.Vector3();

  constructor(options: PlayerControllerOptions = {}) {
    this.eventBus = options.eventBus ?? globalEventBus;
    this.rig = new SurvivorRig(
      options.initialSkin ?? 'spec_ops',
      options.initialWeapon ?? 'pistol'
    );
    if (options.spawnPosition) {
      this.position.copy(options.spawnPosition);
    }
    if (options.collisionResolver) {
      this.collisionResolver = options.collisionResolver;
    }
    if (typeof options.arenaHalfExtent === 'number') {
      this.arenaHalfExtent = options.arenaHalfExtent;
    }

    this.applySuitUpgrades(options.suitUpgrades, options.settings, true);
    this.syncRigTransform();
  }

  public setCollisionResolver(resolver: CircleCollisionResolver | null): void {
    this.collisionResolver = resolver;
  }

  public setOnFootstep(cb: ((isSprinting: boolean) => void) | null): void {
    this.onFootstepCallback = cb;
  }

  /**
   * Configures operator suit upgrades & settings (including configurable health regen).
   * @param refillStats If true, refills health & armor to new maximums (used on run start).
   */
  public applySuitUpgrades(
    suitUpgrades?: Partial<SuitUpgradeLevels>,
    settings?: Partial<PlayerSettings>,
    refillStats = false
  ): void {
    const hpTier = this.clampSuitTier(suitUpgrades?.maxHealth);
    const armTier = this.clampSuitTier(suitUpgrades?.maxArmor);
    const spdTier = this.clampSuitTier(suitUpgrades?.moveSpeed);
    const regTier = this.clampSuitTier(suitUpgrades?.healthRegen);

    const prevMaxHp = this.maxHealth;
    const prevMaxArmor = this.maxArmor;

    this.maxHealth = BASE_MAX_HEALTH + hpTier * HEALTH_PER_SUIT_TIER;
    this.maxArmor = BASE_MAX_ARMOR + armTier * ARMOR_PER_SUIT_TIER;
    this.moveSpeedMultiplier = 1 + spdTier * 0.065;
    this.suitRegenTier = regTier;

    if (settings && typeof settings.healthRegenEnabled === 'boolean') {
      this.settingsHealthRegenEnabled = settings.healthRegenEnabled;
    }

    if (refillStats) {
      this.health = this.maxHealth;
      this.armor = this.maxArmor;
      this.stamina = this.maxStamina;
    } else {
      if (this.maxHealth > prevMaxHp && !this.dead) {
        this.health = Math.min(
          this.maxHealth,
          this.health + (this.maxHealth - prevMaxHp)
        );
      } else {
        this.health = Math.min(this.health, this.maxHealth);
      }
      if (this.maxArmor > prevMaxArmor && !this.dead) {
        this.armor = Math.min(
          this.maxArmor,
          this.armor + (this.maxArmor - prevMaxArmor)
        );
      } else {
        this.armor = Math.min(this.armor, this.maxArmor);
      }
    }
  }

  public setHealthRegenEnabled(enabled: boolean): void {
    this.settingsHealthRegenEnabled = Boolean(enabled);
  }

  public isHealthRegenActive(): boolean {
    return this.settingsHealthRegenEnabled || this.suitRegenTier > 0;
  }

  public getHealthRegenRatePerSec(): number {
    if (!this.isHealthRegenActive()) return 0;
    const baseRate = this.settingsHealthRegenEnabled ? 2.5 : 0;
    const suitRate = this.suitRegenTier * 2.0;
    return baseRate + suitRate;
  }

  public resetForNewRun(
    spawnPosition = new THREE.Vector3(0, 0, 0),
    suitUpgrades?: Partial<SuitUpgradeLevels>,
    settings?: Partial<PlayerSettings>
  ): void {
    if (suitUpgrades || settings) {
      this.applySuitUpgrades(suitUpgrades, settings, true);
    }
    this.position.copy(spawnPosition);
    this.velocity.set(0, 0, 0);
    this.health = this.maxHealth;
    this.armor = this.maxArmor;
    this.stamina = this.maxStamina;
    this.invulnerabilityTimer = 0;
    this.timeSinceLastDamage = 999;
    this.sprintExhausted = false;
    this.sprintRecoveryDelay = 0;
    this.grounded = this.position.y <= 0.001;
    this.dead = false;
    this.activelySprinting = false;
    this.reviveUsedThisRun = false;
    this.lastDamageAngleRad = 0;
    this.nearestInteractive = null;
    this.rig.resetPose();
    this.syncRigTransform();
  }

  public update(input: PlayerUpdateInput): void {
    const dt = Math.min(0.1, Math.max(0.0001, input.dt));

    if (this.invulnerabilityTimer > 0) {
      this.invulnerabilityTimer = Math.max(0, this.invulnerabilityTimer - dt);
    }
    this.timeSinceLastDamage += dt;

    if (this.dead) {
      this.activelySprinting = false;
      this.velocity.x = 0;
      this.velocity.z = 0;
      if (!this.grounded) {
        this.velocity.y += GRAVITY * dt;
        this.position.y += this.velocity.y * dt;
        if (this.position.y <= 0) {
          this.position.y = 0;
          this.velocity.y = 0;
          this.grounded = true;
        }
      }
      this.syncRigTransform();
      this.rig.update({
        dt,
        moveSpeedNormalized: 0,
        isSprinting: false,
        isAiming: false,
        isReloading: false,
        reloadProgress: 0,
        aimPitch: 0,
        isDead: true,
      });
      return;
    }

    // 1. Configurable Health Regeneration (OFF by default)
    const regenRate = this.getHealthRegenRatePerSec();
    if (
      regenRate > 0 &&
      this.health < this.maxHealth &&
      this.timeSinceLastDamage >= HEALTH_REGEN_DELAY_SEC
    ) {
      this.health = Math.min(this.maxHealth, this.health + regenRate * dt);
    }

    // 2. Compute world-space planar movement desire
    this._moveDir
      .set(0, 0, 0)
      .addScaledVector(input.cameraRightPlanar, input.moveX)
      .addScaledVector(input.cameraForwardPlanar, input.moveY);

    const inputMag = Math.min(1, this._moveDir.length());
    if (inputMag > 0.0001) {
      this._moveDir.normalize();
    }

    // 3. Sprint & Stamina hysteresis
    const wantsToSprint =
      input.isSprinting &&
      !input.isAiming &&
      !input.isShooting &&
      inputMag > 0.18 &&
      input.moveY >= -0.15;

    if (this.sprintExhausted && this.stamina >= STAMINA_MIN_TO_RESUME_SPRINT) {
      this.sprintExhausted = false;
    }

    this.activelySprinting =
      wantsToSprint && !this.sprintExhausted && this.stamina > 0;

    if (this.activelySprinting) {
      this.stamina = Math.max(0, this.stamina - STAMINA_DRAIN_PER_SEC * dt);
      this.sprintRecoveryDelay = STAMINA_REGEN_DELAY_SEC;
      if (this.stamina <= 0) {
        this.sprintExhausted = true;
        this.activelySprinting = false;
      }
    } else {
      if (this.sprintRecoveryDelay > 0) {
        this.sprintRecoveryDelay = Math.max(0, this.sprintRecoveryDelay - dt);
      } else if (this.stamina < this.maxStamina) {
        this.stamina = Math.min(
          this.maxStamina,
          this.stamina + STAMINA_REGEN_PER_SEC * dt
        );
      }
    }

    // 4. Planar velocity acceleration / damping
    const baseSpeed = this.activelySprinting
      ? BASE_SPRINT_SPEED
      : input.isAiming
        ? BASE_ADS_SPEED
        : BASE_WALK_SPEED;
    const targetSpeed = baseSpeed * this.moveSpeedMultiplier * inputMag;

    this._planarVel.copy(this._moveDir).multiplyScalar(targetSpeed);
    const accelAlpha = 1 - Math.exp(-(this.grounded ? 18 : 7) * dt);
    this.velocity.x = THREE.MathUtils.lerp(
      this.velocity.x,
      this._planarVel.x,
      accelAlpha
    );
    this.velocity.z = THREE.MathUtils.lerp(
      this.velocity.z,
      this._planarVel.z,
      accelAlpha
    );

    // 5. Jump & Gravity
    if (input.jumpPressed && this.grounded) {
      this.velocity.y = JUMP_VELOCITY;
      this.grounded = false;
    }

    if (!this.grounded || this.position.y > 0) {
      this.velocity.y += GRAVITY * dt;
      this.position.y += this.velocity.y * dt;
      if (this.position.y <= 0) {
        this.position.y = 0;
        this.velocity.y = 0;
        this.grounded = true;
      }
    }

    // 6. Apply displacement & environment circle collision resolution
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;

    if (this.collisionResolver) {
      this.collisionResolver(this.position, this.radius);
    }

    // Arena safety clamp
    this.position.x = THREE.MathUtils.clamp(
      this.position.x,
      -this.arenaHalfExtent,
      this.arenaHalfExtent
    );
    this.position.z = THREE.MathUtils.clamp(
      this.position.z,
      -this.arenaHalfExtent,
      this.arenaHalfExtent
    );

    // 7. Smooth rotation toward camera aim or sprint heading
    // Local rig faces +Z, so headingYaw = atan2(dir.x, dir.z)
    let desiredHeadingYaw: number;
    if (this.activelySprinting && inputMag > 0.15) {
      desiredHeadingYaw = Math.atan2(this._moveDir.x, this._moveDir.z);
    } else {
      desiredHeadingYaw = Math.atan2(
        input.cameraForwardPlanar.x,
        input.cameraForwardPlanar.z
      );
    }

    const turnRate = input.isAiming || input.isShooting ? 24 : 15;
    this.headingYaw = this.lerpAngle(
      this.headingYaw,
      desiredHeadingYaw,
      1 - Math.exp(-turnRate * dt)
    );

    // 8. Footstep cadence callback
    const planarSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.grounded && planarSpeed > 0.9) {
      const stepStride = this.activelySprinting ? 2.45 : 1.85;
      this.footstepAccumulator += planarSpeed * dt;
      if (this.footstepAccumulator >= stepStride) {
        this.footstepAccumulator = 0;
        this.onFootstepCallback?.(this.activelySprinting);
      }
    } else {
      this.footstepAccumulator = 0.9;
    }

    // 9. Update nearby interactive prompt detection
    this.updateNearestInteractive();

    // 10. Sync 3D articulated rig
    this.syncRigTransform();
    const normalizedSpeed = THREE.MathUtils.clamp(
      planarSpeed / (BASE_WALK_SPEED * this.moveSpeedMultiplier),
      0,
      1
    );
    this.rig.update({
      dt,
      moveSpeedNormalized: normalizedSpeed,
      isSprinting: this.activelySprinting,
      isAiming: input.isAiming,
      isReloading: input.isReloading,
      reloadProgress: input.reloadProgress,
      aimPitch: input.cameraPitch,
      isDead: false,
    });
  }

  /**
   * Applies damage to the player with 65% active armor mitigation, 0.35s post-hit
   * invulnerability window, and directional hit angle calculation for the HUD indicator.
   */
  public takeDamage(
    rawAmount: number,
    attackerWorldPos?: THREE.Vector3 | null,
    cameraYaw?: number,
    bypassInvulnerability = false
  ): PlayerDamageResult {
    if (this.dead || !Number.isFinite(rawAmount) || rawAmount <= 0) {
      return {
        applied: false,
        totalDamage: 0,
        healthDamage: 0,
        armorDamage: 0,
        died: this.dead,
        angleRad: this.lastDamageAngleRad,
      };
    }

    if (!bypassInvulnerability && this.invulnerabilityTimer > 0) {
      return {
        applied: false,
        totalDamage: 0,
        healthDamage: 0,
        armorDamage: 0,
        died: false,
        angleRad: this.lastDamageAngleRad,
      };
    }

    // Compute directional hit angle relative to camera/player forward:
    // 0 = front, +PI/2 = right, -PI/2 = left, +-PI = behind
    let angleRad = 0;
    if (attackerWorldPos) {
      const dx = attackerWorldPos.x - this.position.x;
      const dz = attackerWorldPos.z - this.position.z;
      if (dx * dx + dz * dz > 0.0001) {
        const refYaw =
          typeof cameraYaw === 'number'
            ? cameraYaw
            : Math.atan2(-Math.sin(this.headingYaw), -Math.cos(this.headingYaw));
        // Forward in Three.js camera yaw is (-sin(refYaw), 0, -cos(refYaw)), right is (cos(refYaw), 0, -sin(refYaw))
        const fwdX =
          typeof cameraYaw === 'number'
            ? -Math.sin(refYaw)
            : Math.sin(this.headingYaw);
        const fwdZ =
          typeof cameraYaw === 'number'
            ? -Math.cos(refYaw)
            : Math.cos(this.headingYaw);
        const rightX = -fwdZ;
        const rightZ = fwdX;

        const forwardDot = dx * fwdX + dz * fwdZ;
        const rightDot = dx * rightX + dz * rightZ;
        angleRad = Math.atan2(rightDot, forwardDot);
      }
    }
    this.lastDamageAngleRad = angleRad;

    // 65% Armor mitigation while armor > 0
    let armorDamage = 0;
    if (this.armor > 0) {
      const desiredAbsorb = rawAmount * ARMOR_MITIGATION_RATIO;
      armorDamage = Math.min(this.armor, desiredAbsorb);
      this.armor = Math.max(0, Number((this.armor - armorDamage).toFixed(2)));
    }

    const healthDamage = Math.max(0, rawAmount - armorDamage);
    this.health = Math.max(0, Number((this.health - healthDamage).toFixed(2)));

    this.invulnerabilityTimer = POST_HIT_INVULNERABILITY_SEC;
    this.timeSinceLastDamage = 0;
    this.rig.triggerDamageFlinch();

    this.eventBus.emit('player:damaged', {
      amount: rawAmount,
      health: this.health,
      armor: this.armor,
      angleRad,
    });

    let diedNow = false;
    if (this.health <= 0) {
      this.health = 0;
      this.dead = true;
      diedNow = true;
      this.eventBus.emit('player:died', {});
    }

    return {
      applied: true,
      totalDamage: rawAmount,
      healthDamage,
      armorDamage,
      died: diedNow,
      angleRad,
    };
  }

  public heal(amount: number): number {
    if (this.dead || !Number.isFinite(amount) || amount <= 0) return 0;
    const prev = this.health;
    this.health = Math.min(
      this.maxHealth,
      Number((this.health + amount).toFixed(2))
    );
    const gained = Number((this.health - prev).toFixed(2));
    if (gained > 0) {
      this.eventBus.emit('player:healed', {
        amount: gained,
        health: this.health,
      });
    }
    return gained;
  }

  public addArmor(amount: number): number {
    if (this.dead || !Number.isFinite(amount) || amount <= 0) return 0;
    const prev = this.armor;
    this.armor = Math.min(
      this.maxArmor,
      Number((this.armor + amount).toFixed(2))
    );
    return Number((this.armor - prev).toFixed(2));
  }

  /**
   * Emergency Revive (1x per run via Rewarded Ad or mission checkpoint).
   */
  public emergencyRevive(): boolean {
    if (!this.dead) return false;
    this.dead = false;
    this.reviveUsedThisRun = true;
    this.health = this.maxHealth;
    this.armor = Math.max(this.armor, Math.round(this.maxArmor * 0.5));
    this.stamina = this.maxStamina;
    this.invulnerabilityTimer = 2.5; // Post-revive safety shield
    this.timeSinceLastDamage = 999;
    this.rig.resetPose();
    return true;
  }

  public canEmergencyRevive(): boolean {
    return this.dead && !this.reviveUsedThisRun;
  }

  // ============================================================================
  // Interactive World Targets ([E] Supply Crates, Generators, Radio Uplinks)
  // ============================================================================

  public setInteractiveNodes(nodes: InteractiveNode[]): void {
    this.interactiveNodes = nodes;
    this.updateNearestInteractive();
  }

  public getNearestInteractive(): InteractiveNode | null {
    return this.nearestInteractive;
  }

  public getInteractPrompt(): string | null {
    return this.nearestInteractive ? this.nearestInteractive.prompt : null;
  }

  private updateNearestInteractive(): void {
    if (this.dead || this.interactiveNodes.length === 0) {
      this.nearestInteractive = null;
      return;
    }
    let best: InteractiveNode | null = null;
    let bestDistSq = Number.POSITIVE_INFINITY;
    for (let i = 0; i < this.interactiveNodes.length; i++) {
      const node = this.interactiveNodes[i];
      if (!node.enabled) continue;
      const dx = node.position.x - this.position.x;
      const dz = node.position.z - this.position.z;
      const distSq = dx * dx + dz * dz;
      const maxR = node.radius + this.radius;
      if (distSq <= maxR * maxR && distSq < bestDistSq) {
        best = node;
        bestDistSq = distSq;
      }
    }
    this.nearestInteractive = best;
  }

  // ============================================================================
  // Getters & Helpers
  // ============================================================================

  public getHealth(): number {
    return this.health;
  }

  public getMaxHealth(): number {
    return this.maxHealth;
  }

  public getArmor(): number {
    return this.armor;
  }

  public getMaxArmor(): number {
    return this.maxArmor;
  }

  public getStamina(): number {
    return this.stamina;
  }

  public getMaxStamina(): number {
    return this.maxStamina;
  }

  public isDead(): boolean {
    return this.dead;
  }

  public isGrounded(): boolean {
    return this.grounded;
  }

  public isSprinting(): boolean {
    return this.activelySprinting;
  }

  public isInvulnerable(): boolean {
    return this.invulnerabilityTimer > 0;
  }

  public getInvulnerabilityRemaining(): number {
    return this.invulnerabilityTimer;
  }

  public getLastDamageAngleRad(): number {
    return this.lastDamageAngleRad;
  }

  public getHeadingYaw(): number {
    return this.headingYaw;
  }

  public setSkin(skinId: SkinId): void {
    this.rig.setSkin(skinId);
  }

  public setActiveWeaponVisual(weaponId: WeaponId): void {
    this.rig.setActiveWeapon(weaponId);
  }

  private syncRigTransform(): void {
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.set(0, this.headingYaw, 0);
  }

  private clampSuitTier(tier: number | undefined): number {
    if (typeof tier !== 'number' || !Number.isFinite(tier)) return 0;
    return Math.max(0, Math.min(4, Math.floor(tier)));
  }

  private lerpAngle(current: number, target: number, alpha: number): number {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * alpha;
  }
}
