import * as THREE from 'three';

export interface CameraRaycastHit {
  distance: number;
  point?: THREE.Vector3;
  normal?: THREE.Vector3;
}

export type CameraRaycastCallback = (
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  maxDist: number
) => CameraRaycastHit | null;

export interface ThirdPersonCameraUpdateParams {
  dt: number;
  targetPosition: THREE.Vector3;
  lookDeltaX: number;
  lookDeltaY: number;
  isAiming: boolean;
  isSprinting: boolean;
  adsFov?: number;
}

const MIN_PITCH = -0.85;
const MAX_PITCH = 0.95;
const BASE_MOUSE_RAD_PER_PX = 0.0022;

const HIP_FOV = 62;
const DEFAULT_ADS_FOV = 46;

const HIP_DISTANCE = 3.35;
const ADS_DISTANCE = 1.9;
const SPRINT_DISTANCE = 3.68;

const HIP_SHOULDER_X = 0.66;
const ADS_SHOULDER_X = 0.52;
const PIVOT_HEIGHT = 1.56;
const WALL_PADDING = 0.28;
const MIN_CAMERA_DIST = 0.48;

/**
 * Over-the-shoulder PS5 tactical spring-arm camera.
 * Features pitch clamping [-0.85, 0.95], smooth ADS FOV interpolation (62° -> 46° or 30° Sniper),
 * spring-arm raycast anti-clipping against buildings/walls, per-shot recoil kick + recovery,
 * and quadratic trauma shake.
 */
export class ThirdPersonCamera {
  public readonly camera: THREE.PerspectiveCamera;

  private yaw = 0;
  private pitch = -0.08;
  private sensitivity = 1.0;

  private currentDistance = HIP_DISTANCE;
  private currentShoulderX = HIP_SHOULDER_X;
  private currentFov = HIP_FOV;

  // Per-shot recoil offset & spring recovery
  private recoilPitchOffset = 0;
  private recoilYawOffset = 0;

  // Quadratic trauma shake [0..1]
  private trauma = 0;
  private shakeTime = 0;

  private environmentRaycast: CameraRaycastCallback | null = null;

  // Smoothed follow pivot
  private readonly smoothedPivot = new THREE.Vector3(0, PIVOT_HEIGHT, 0);
  private pivotInitialized = false;

  // Reusable scratch vectors (zero per-frame allocations)
  private readonly _desiredPivot = new THREE.Vector3();
  private readonly _shoulderOffset = new THREE.Vector3();
  private readonly _camAnchor = new THREE.Vector3();
  private readonly _backwardDir = new THREE.Vector3();
  private readonly _rayDir = new THREE.Vector3();
  private readonly _finalCamPos = new THREE.Vector3();
  private readonly _lookTarget = new THREE.Vector3();
  private readonly _forward = new THREE.Vector3();
  private readonly _euler = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(
    camera?: THREE.PerspectiveCamera,
    environmentRaycast?: CameraRaycastCallback | null
  ) {
    this.camera =
      camera ?? new THREE.PerspectiveCamera(HIP_FOV, 16 / 9, 0.1, 320);
    this.environmentRaycast = environmentRaycast ?? null;
  }

  public setEnvironmentRaycast(cb: CameraRaycastCallback | null): void {
    this.environmentRaycast = cb;
  }

  public setSensitivity(sensitivity: number): void {
    if (Number.isFinite(sensitivity)) {
      this.sensitivity = Math.max(0.1, Math.min(4.0, sensitivity));
    }
  }

  public getSensitivity(): number {
    return this.sensitivity;
  }

  public getYaw(): number {
    return this.yaw + this.recoilYawOffset;
  }

  public getPitch(): number {
    return THREE.MathUtils.clamp(
      this.pitch + this.recoilPitchOffset,
      MIN_PITCH,
      MAX_PITCH
    );
  }

  public setAngles(yaw: number, pitch = -0.08): void {
    this.yaw = yaw;
    this.pitch = THREE.MathUtils.clamp(pitch, MIN_PITCH, MAX_PITCH);
    this.recoilPitchOffset = 0;
    this.recoilYawOffset = 0;
  }

  public snapToTarget(targetPosition: THREE.Vector3): void {
    this.smoothedPivot.set(
      targetPosition.x,
      targetPosition.y + PIVOT_HEIGHT,
      targetPosition.z
    );
    this.pivotInitialized = true;
    this.currentDistance = HIP_DISTANCE;
    this.currentShoulderX = HIP_SHOULDER_X;
    this.currentFov = HIP_FOV;
  }

  /**
   * Adds camera shake trauma in [0..1]. Shake scales quadratically (trauma^2).
   */
  public addTrauma(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.trauma = Math.min(1.0, this.trauma + amount);
  }

  public getTrauma(): number {
    return this.trauma;
  }

  /**
   * Applies crisp per-shot vertical/horizontal weapon recoil kick with smooth spring recovery.
   */
  public applyRecoil(pitchKickRad: number, yawKickRad = 0): void {
    // Positive pitchKick looks slightly upward (negative pitch in Three.js YXZ right-handed or positive depending on convention).
    // Here positive pitch tilts view UPWARD (forward.y = sin(pitch)), so positive pitchKick kicks view up!
    this.recoilPitchOffset = Math.min(
      0.32,
      this.recoilPitchOffset + Math.abs(pitchKickRad)
    );
    this.recoilYawOffset = THREE.MathUtils.clamp(
      this.recoilYawOffset + yawKickRad,
      -0.2,
      0.2
    );
  }

  public update(params: ThirdPersonCameraUpdateParams): void {
    const dt = Math.min(0.1, Math.max(0.0001, params.dt));

    // 1. Apply mouse / touch look deltas
    const radScale = BASE_MOUSE_RAD_PER_PX * this.sensitivity;
    this.yaw -= params.lookDeltaX * radScale;
    // Moving mouse UP (negative lookDeltaY) increases pitch (looks up)
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - params.lookDeltaY * radScale,
      MIN_PITCH,
      MAX_PITCH
    );

    // 2. Smoothly recover recoil offsets back toward 0
    const recoilDamp = Math.exp(-13.5 * dt);
    this.recoilPitchOffset *= recoilDamp;
    this.recoilYawOffset *= recoilDamp;
    if (Math.abs(this.recoilPitchOffset) < 1e-5) this.recoilPitchOffset = 0;
    if (Math.abs(this.recoilYawOffset) < 1e-5) this.recoilYawOffset = 0;

    // 3. Decay trauma shake
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.85);
      this.shakeTime += dt * 42;
    }

    const effectiveYaw = this.getYaw();
    const effectivePitch = this.getPitch();

    // 4. Smoothly track player head/chest pivot
    this._desiredPivot.set(
      params.targetPosition.x,
      params.targetPosition.y + PIVOT_HEIGHT,
      params.targetPosition.z
    );
    if (!this.pivotInitialized) {
      this.smoothedPivot.copy(this._desiredPivot);
      this.pivotInitialized = true;
    } else {
      const followAlpha = 1 - Math.exp(-22 * dt);
      this.smoothedPivot.lerp(this._desiredPivot, followAlpha);
    }

    // 5. Interpolate tactical distance, shoulder offset, and FOV
    const desiredDist = params.isAiming
      ? ADS_DISTANCE
      : params.isSprinting
        ? SPRINT_DISTANCE
        : HIP_DISTANCE;
    const desiredShoulderX = params.isAiming ? ADS_SHOULDER_X : HIP_SHOULDER_X;
    const desiredFov = params.isAiming
      ? (params.adsFov ?? DEFAULT_ADS_FOV)
      : HIP_FOV;

    const blendAlpha = 1 - Math.exp(-14 * dt);
    this.currentShoulderX = THREE.MathUtils.lerp(
      this.currentShoulderX,
      desiredShoulderX,
      blendAlpha
    );
    this.currentFov = THREE.MathUtils.lerp(
      this.currentFov,
      desiredFov,
      blendAlpha
    );
    if (Math.abs(this.camera.fov - this.currentFov) > 0.02) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Compute camera forward direction from yaw & pitch
    // At yaw = 0, pitch = 0: character/camera looks toward +Z or -Z?
    // Standard Three.js camera looks down -Z when rotation = (0,0,0), so with Euler(pitch, yaw, 0, 'YXZ'):
    // forward = (-sin(yaw)*cos(pitch), sin(pitch), -cos(yaw)*cos(pitch))
    // right   = (cos(yaw), 0, -sin(yaw))
    const cosPitch = Math.cos(effectivePitch);
    const sinPitch = Math.sin(effectivePitch);
    const sinYaw = Math.sin(effectiveYaw);
    const cosYaw = Math.cos(effectiveYaw);

    this._forward.set(-sinYaw * cosPitch, sinPitch, -cosYaw * cosPitch).normalize();
    this._shoulderOffset.set(
      cosYaw * this.currentShoulderX,
      0.08,
      -sinYaw * this.currentShoulderX
    );

    // Anchor is over right shoulder, first raycast sideways from spine pivot to shoulder so right wall cannot be penetrated
    this._camAnchor.copy(this.smoothedPivot).add(this._shoulderOffset);
    if (this.environmentRaycast) {
      this._rayDir.copy(this._shoulderOffset);
      const shoulderLen = this._rayDir.length();
      if (shoulderLen > 0.001) {
        this._rayDir.divideScalar(shoulderLen);
        const sideHit = this.environmentRaycast(
          this.smoothedPivot,
          this._rayDir,
          shoulderLen + 0.2
        );
        if (sideHit && sideHit.distance < shoulderLen + 0.18) {
          const safeSide = Math.max(0.05, sideHit.distance - 0.18);
          this._camAnchor
            .copy(this.smoothedPivot)
            .addScaledVector(this._rayDir, safeSide);
        }
      }
    }

    // Spring-arm backward raycast so camera NEVER clips through walls or buildings
    this._backwardDir.copy(this._forward).negate();
    let unobstructedDist = desiredDist;
    if (this.environmentRaycast) {
      const hit = this.environmentRaycast(
        this._camAnchor,
        this._backwardDir,
        desiredDist + WALL_PADDING
      );
      if (hit && Number.isFinite(hit.distance)) {
        const clampedHit = Math.max(MIN_CAMERA_DIST, hit.distance - WALL_PADDING);
        if (clampedHit < unobstructedDist) {
          unobstructedDist = clampedHit;
        }
      }
    }

    // Pull forward quickly when obstructed, push back smoothly when clear
    if (unobstructedDist < this.currentDistance) {
      const pullInAlpha = 1 - Math.exp(-34 * dt);
      this.currentDistance = THREE.MathUtils.lerp(
        this.currentDistance,
        unobstructedDist,
        pullInAlpha
      );
    } else {
      const pushOutAlpha = 1 - Math.exp(-10 * dt);
      this.currentDistance = THREE.MathUtils.lerp(
        this.currentDistance,
        unobstructedDist,
        pushOutAlpha
      );
    }

    this._finalCamPos
      .copy(this._camAnchor)
      .addScaledVector(this._backwardDir, this.currentDistance);

    // Apply subtle quadratic trauma shake
    let shakeRoll = 0;
    if (this.trauma > 0.001) {
      const mag = this.trauma * this.trauma;
      const sx = Math.sin(this.shakeTime * 1.13) * 0.075 * mag;
      const sy = Math.cos(this.shakeTime * 1.47) * 0.065 * mag;
      shakeRoll = Math.sin(this.shakeTime * 0.93) * 0.024 * mag;
      this._finalCamPos.x += cosYaw * sx;
      this._finalCamPos.y += sy;
      this._finalCamPos.z += -sinYaw * sx;
    }

    this.camera.position.copy(this._finalCamPos);
    this._euler.set(effectivePitch, effectiveYaw, shakeRoll, 'YXZ');
    this.camera.quaternion.setFromEuler(this._euler);
    this.camera.updateMatrixWorld();
  }

  /**
   * Orbiting showcase camera update for the live 3D Main Menu background.
   */
  /**
   * 6-shot live 3D cinematic intro camera (2s per shot, 12s total).
   */
  public updateIntroCinematic(elapsedSec: number, heroPos: THREE.Vector3): void {
    const shot = Math.min(5, Math.floor(Math.max(0, elapsedSec) / 2));
    const u = Math.max(0, Math.min(1, (elapsedSec - shot * 2) / 2));
    // Smooth ease in-out for cinematic camera motion
    const s = u * u * (3 - 2 * u);

    let fov = 50;
    if (shot === 0) {
      // Shot 1: Quarantine fails — low boulevard fly-through toward Checkpoint Alpha
      this.camera.position.set(
        THREE.MathUtils.lerp(-14, -4, s),
        THREE.MathUtils.lerp(2.2, 2.8, s),
        THREE.MathUtils.lerp(26, 12, s),
      );
      this._lookTarget.set(0, 2.0, -4);
      fov = 54;
    } else if (shot === 1) {
      // Shot 2: The outbreak — fast street-level tracking pan across plaza
      this.camera.position.set(
        THREE.MathUtils.lerp(18, -6, s),
        2.0 + Math.sin(u * Math.PI) * 0.25,
        THREE.MathUtils.lerp(10, 14, s),
      );
      this._lookTarget.set(THREE.MathUtils.lerp(2, -10, s), 1.6, -12);
      fov = 56;
    } else if (shot === 2) {
      // Shot 3: City falls — dramatic crane rise over burning skyline
      this.camera.position.set(
        THREE.MathUtils.lerp(-18, -10, s),
        THREE.MathUtils.lerp(5.5, 19.0, s),
        THREE.MathUtils.lerp(22, 28, s),
      );
      this._lookTarget.set(4, THREE.MathUtils.lerp(2.5, 6.0, s), -14);
      fov = 58;
    } else if (shot === 3) {
      // Shot 4: Last survivor — slow close-up dolly toward the hero's face
      this.camera.position.set(
        heroPos.x + THREE.MathUtils.lerp(1.4, 0.75, s),
        heroPos.y + THREE.MathUtils.lerp(1.62, 1.56, s),
        heroPos.z + THREE.MathUtils.lerp(2.4, 1.35, s),
      );
      this._lookTarget.set(heroPos.x, heroPos.y + 1.52, heroPos.z);
      fov = 40;
    } else if (shot === 4) {
      // Shot 5: Arm up — tight orbit around the hero's rifle as he reloads
      const ang = THREE.MathUtils.lerp(-0.45, 0.95, s);
      const r = 1.95;
      this.camera.position.set(
        heroPos.x + Math.sin(ang) * r,
        heroPos.y + 1.25,
        heroPos.z + Math.cos(ang) * r,
      );
      this._lookTarget.set(heroPos.x + 0.15, heroPos.y + 1.18, heroPos.z + 0.15);
      fov = 42;
    } else {
      // Shot 6: DEAD ZONE — dramatic pull-back hero reveal over Quarantine Sector 07
      this.camera.position.set(
        heroPos.x + THREE.MathUtils.lerp(1.6, 5.2, s),
        heroPos.y + THREE.MathUtils.lerp(1.6, 3.6, s),
        heroPos.z + THREE.MathUtils.lerp(2.8, 8.8, s),
      );
      this._lookTarget.set(heroPos.x, heroPos.y + 1.4, heroPos.z - 2);
      fov = THREE.MathUtils.lerp(46, 56, s);
    }

    this.camera.lookAt(this._lookTarget);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();
  }

  public updateMenuShowcase(
    timeSec: number,
    focusTarget: THREE.Vector3,
    radius = 3.6,
    heightOffset = 1.55
  ): void {
    const angle = Math.sin(timeSec * 0.25) * 0.55 + 0.35;
    const bob = Math.sin(timeSec * 0.9) * 0.06;
    this.camera.position.set(
      focusTarget.x + Math.sin(angle) * radius,
      focusTarget.y + heightOffset + bob,
      focusTarget.z + Math.cos(angle) * radius
    );
    this._lookTarget.set(
      focusTarget.x,
      focusTarget.y + 1.28,
      focusTarget.z
    );
    this.camera.lookAt(this._lookTarget);
    if (Math.abs(this.camera.fov - 52) > 0.05) {
      this.camera.fov = 52;
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();
  }

  /**
   * Returns world-space center-crosshair aim ray (origin at camera, direction along camera view).
   */
  public getAimRay(
    outOrigin = new THREE.Vector3(),
    outDirection = new THREE.Vector3()
  ): { origin: THREE.Vector3; direction: THREE.Vector3 } {
    outOrigin.copy(this.camera.position);
    this.camera.getWorldDirection(outDirection);
    outDirection.normalize();
    return { origin: outOrigin, direction: outDirection };
  }

  /**
   * Planar (XZ) forward unit vector aligned with camera yaw.
   */
  public getForwardPlanar(out = new THREE.Vector3()): THREE.Vector3 {
    const y = this.getYaw();
    out.set(-Math.sin(y), 0, -Math.cos(y)).normalize();
    return out;
  }

  /**
   * Planar (XZ) right unit vector aligned with camera yaw.
   */
  public getRightPlanar(out = new THREE.Vector3()): THREE.Vector3 {
    const y = this.getYaw();
    out.set(Math.cos(y), 0, -Math.sin(y)).normalize();
    return out;
  }

  public getCurrentDistance(): number {
    return this.currentDistance;
  }
}
