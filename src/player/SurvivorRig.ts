import * as THREE from 'three';
import type { SkinId, WeaponId } from '../types/contracts';
import {
  WEAPON_SLOT_ORDER,
  buildWeaponMesh,
  type WeaponMeshRig,
} from '../weapons/WeaponConfig';
import { ModelCache, type MixamoClipKey, type MixamoInstance } from '../graphics/ModelCache';
import { getTacticalFabricTexture } from '../graphics/CharacterTextures';

export type SurvivorAnimState =
  | 'idle'
  | 'walk'
  | 'sprint'
  | 'aim'
  | 'shoot'
  | 'reload'
  | 'damage'
  | 'death';

export interface SkinPalette {
  jacketHex: number;
  pantsHex: number;
  armorHex: number;
  accentHex: number;
  visorHex: number;
}

export const SURVIVOR_SKIN_PALETTES: Record<SkinId, SkinPalette> = {
  spec_ops: {
    jacketHex: 0x526146,
    pantsHex: 0x484c3d,
    armorHex: 0x384132,
    accentHex: 0x7c5c3e,
    visorHex: 0x2a3338,
  },
  hazmat: {
    jacketHex: 0xd99b26,
    pantsHex: 0x3a3d42,
    armorHex: 0x272b30,
    accentHex: 0xf08c00,
    visorHex: 0x69db7c,
  },
  crimson_vanguard: {
    jacketHex: 0x4a161b,
    pantsHex: 0x1d191c,
    armorHex: 0x2b2024,
    accentHex: 0xff4d4d,
    visorHex: 0xff6b6b,
  },
  desert_ranger: {
    jacketHex: 0x8d795d,
    pantsHex: 0x5c4f3d,
    armorHex: 0x4c4335,
    accentHex: 0xe67700,
    visorHex: 0xffd43b,
  },
  nightfall: {
    jacketHex: 0x0e1117,
    pantsHex: 0x090b10,
    armorHex: 0x181d27,
    accentHex: 0x4dabf7,
    visorHex: 0x22b8cf,
  },
};

export interface SurvivorAnimUpdate {
  dt: number;
  moveSpeedNormalized: number; // 0..1
  isSprinting: boolean;
  isAiming: boolean;
  isReloading: boolean;
  reloadProgress: number; // 0..1
  aimPitch: number; // camera vertical pitch in radians
  isDead: boolean;
}

/**
 * Articulated 3D Tactical Operator Rig (THREE.Group)
 *
 * Includes tactical ballistic helmet with illuminated visor strip, plate carrier vest with magazine
 * pouches, radio backpack with whip antenna, articulated shoulders/elbows/hands mounting all 5
 * 3D weapons, articulated hips/thighs/knees/shins/boots, 5 SkinId material palettes, and smooth
 * procedural animation state machine.
 */
export class SurvivorRig {
  public readonly root = new THREE.Group();

  // Dynamic skin materials
  private readonly jacketMat: THREE.MeshStandardMaterial;
  private readonly pantsMat: THREE.MeshStandardMaterial;
  private readonly armorMat: THREE.MeshStandardMaterial;
  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly visorMat: THREE.MeshStandardMaterial;
  private readonly bootMat: THREE.MeshStandardMaterial;
  private readonly skinGloveMat: THREE.MeshStandardMaterial;

  // Articulated joints
  private readonly hipsGroup = new THREE.Group();
  private readonly torsoGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();

  private readonly leftShoulder = new THREE.Group();
  private readonly leftElbow = new THREE.Group();
  private readonly rightShoulder = new THREE.Group();
  private readonly rightElbow = new THREE.Group();
  private readonly weaponSocket = new THREE.Group();

  private readonly leftHip = new THREE.Group();
  private readonly leftKnee = new THREE.Group();
  private readonly rightHip = new THREE.Group();
  private readonly rightKnee = new THREE.Group();

  private readonly weaponRigs = new Map<WeaponId, WeaponMeshRig>();
  private mixamo: MixamoInstance | null = null;
  private mixamoClip: MixamoClipKey | null = null;
  private activeWeapon: WeaponId = 'pistol';
  private activeSkin: SkinId = 'spec_ops';
  private animState: SurvivorAnimState = 'idle';

  // Procedural timers & impulses
  private idleClock = 0;
  private locoPhase = 0;
  private shootRecoilImpulse = 0;
  private damageFlinchImpulse = 0;
  private deathCollapseProgress = 0;

  private readonly _worldPos = new THREE.Vector3();
  private readonly _worldQuat = new THREE.Quaternion();

  constructor(initialSkin: SkinId = 'spec_ops', initialWeapon: WeaponId = 'pistol') {
    this.root.name = 'SurvivorRig';

    const palette = SURVIVOR_SKIN_PALETTES[initialSkin];
    this.jacketMat = new THREE.MeshStandardMaterial({
      color: palette.jacketHex,
      map: getTacticalFabricTexture('jacket'),
      roughness: 0.88,
      metalness: 0.06,
    });
    this.pantsMat = new THREE.MeshStandardMaterial({
      color: palette.pantsHex,
      map: getTacticalFabricTexture('pants'),
      roughness: 0.9,
      metalness: 0.05,
    });
    this.armorMat = new THREE.MeshStandardMaterial({
      color: palette.armorHex,
      map: getTacticalFabricTexture('pack'),
      roughness: 0.82,
      metalness: 0.14,
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: palette.accentHex,
      roughness: 0.45,
      metalness: 0.35,
    });
    this.visorMat = new THREE.MeshStandardMaterial({
      color: palette.visorHex,
      emissive: palette.visorHex,
      emissiveIntensity: 1.65,
      roughness: 0.18,
      metalness: 0.6,
    });
    this.bootMat = new THREE.MeshStandardMaterial({
      color: 0x2d241d,
      roughness: 0.78,
      metalness: 0.12,
    });
    this.skinGloveMat = new THREE.MeshStandardMaterial({
      color: 0xc99c7c,
      roughness: 0.72,
      metalness: 0.04,
    });

    this.buildBodyHierarchy();
    this.mountAllWeapons();
    this.setSkin(initialSkin);
    this.setActiveWeapon(initialWeapon);
    this.resetPose();
  }

  private loadMixamoPlayer(): void {
    void ModelCache.loadMixamoBundle().then((bundle) => {
      if (!bundle) return;
      const palette = SURVIVOR_SKIN_PALETTES[this.activeSkin] ?? SURVIVOR_SKIN_PALETTES.spec_ops;
      this.mixamo = ModelCache.instantiateMixamo(bundle, 1.78, palette.jacketHex);
      this.root.add(this.mixamo.group);
      this.hipsGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !this.isInsideWeaponSocket(obj)) {
          obj.visible = false;
        }
      });
      this.playMixamoClip('shoot');
    });
  }

  private isInsideWeaponSocket(obj: THREE.Object3D): boolean {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur === this.weaponSocket) return true;
      cur = cur.parent;
    }
    return false;
  }

  private playMixamoClip(key: MixamoClipKey): void {
    if (!this.mixamo || this.mixamoClip === key) return;
    const next = this.mixamo.actions[key];
    if (!next) return;
    if (this.mixamoClip) {
      this.mixamo.actions[this.mixamoClip]?.fadeOut(0.18);
    }
    next.reset().fadeIn(0.18).play();
    this.mixamoClip = key;
  }

  private buildBodyHierarchy(): void {
    // Character faces +Z in local rig space (29_Ref_Player_FrontSideBack)
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x251c16,
      roughness: 0.9,
      metalness: 0.04,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0x141414,
      roughness: 0.25,
      metalness: 0.1,
    });
    const strapMat = new THREE.MeshStandardMaterial({
      color: 0x242820,
      roughness: 0.85,
      metalness: 0.12,
    });

    this.hipsGroup.position.set(0, 0.94, 0);
    this.root.add(this.hipsGroup);

    // Organic pelvis + tactical belt
    const pelvis = new THREE.Mesh(
      new THREE.CylinderGeometry(0.165, 0.155, 0.18, 12),
      this.pantsMat
    );
    pelvis.scale.set(1.08, 1, 0.74);
    this.hipsGroup.add(pelvis);

    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.172, 0.172, 0.055, 14),
      this.bootMat
    );
    belt.scale.set(1.08, 1, 0.76);
    belt.position.y = 0.065;
    this.hipsGroup.add(belt);

    const beltBuckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.048, 0.02),
      this.accentMat
    );
    beltBuckle.position.set(0, 0.065, 0.128);
    this.hipsGroup.add(beltBuckle);

    // Legs (Left & Right)
    this.buildLeg(this.leftHip, this.leftKnee, -0.105, true);
    this.buildLeg(this.rightHip, this.rightKnee, 0.105, false);

    // Torso / Spine (tapered athletic jacket silhouette)
    this.torsoGroup.position.set(0, 0.08, 0);
    this.hipsGroup.add(this.torsoGroup);

    const chestCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.195, 0.155, 0.47, 14),
      this.jacketMat
    );
    chestCore.scale.set(1.06, 1, 0.68);
    chestCore.position.set(0, 0.24, 0);
    this.torsoGroup.add(chestCore);

    // Upper shoulder yoke & jacket collar
    const yoke = new THREE.Mesh(
      new THREE.SphereGeometry(0.205, 14, 10),
      this.jacketMat
    );
    yoke.scale.set(1.12, 0.48, 0.66);
    yoke.position.set(0, 0.43, 0);
    this.torsoGroup.add(yoke);

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.115, 0.08, 12),
      this.jacketMat
    );
    collar.position.set(0, 0.49, -0.01);
    this.torsoGroup.add(collar);

    // Front jacket zipper & chest pockets
    const zipper = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.42, 0.015),
      strapMat
    );
    zipper.position.set(0, 0.24, 0.128);
    this.torsoGroup.add(zipper);

    for (const sx of [-0.09, 0.09]) {
      const pocket = new THREE.Mesh(
        new THREE.BoxGeometry(0.082, 0.095, 0.025),
        this.armorMat
      );
      pocket.position.set(sx, 0.31, 0.126);
      this.torsoGroup.add(pocket);

      // Backpack shoulder straps over front chest
      const strap = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.02, 0.34, 4, 8),
        strapMat
      );
      strap.position.set(sx * 1.15, 0.28, 0.112);
      this.torsoGroup.add(strap);
    }

    // Ergonomic tactical backpack (rounded, with side pouches & bedroll — no robot beacon)
    const backpack = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.135, 0.22, 6, 12),
      this.armorMat
    );
    backpack.scale.set(1.12, 1, 0.66);
    backpack.position.set(0, 0.27, -0.195);
    this.torsoGroup.add(backpack);

    const packPocket = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.095, 0.11, 5, 10),
      strapMat
    );
    packPocket.scale.set(1.1, 1, 0.52);
    packPocket.position.set(0, 0.21, -0.27);
    this.torsoGroup.add(packPocket);

    const bedroll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.3, 10),
      this.accentMat
    );
    bedroll.rotation.z = Math.PI * 0.5;
    bedroll.position.set(0, 0.45, -0.2);
    this.torsoGroup.add(bedroll);

    // Human Head (sculpted cranium, hair, beard, face — no neon robot visor)
    this.headGroup.position.set(0, 0.5, 0);
    this.torsoGroup.add(this.headGroup);

    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.066, 0.1, 10),
      this.skinGloveMat
    );
    neck.position.y = 0.04;
    this.headGroup.add(neck);

    const headSkull = new THREE.Mesh(
      new THREE.SphereGeometry(0.118, 16, 14),
      this.skinGloveMat
    );
    headSkull.scale.set(0.92, 1.08, 0.98);
    headSkull.position.set(0, 0.175, 0.005);
    this.headGroup.add(headSkull);

    // Short dark hair cap + back/sides
    const hairTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.123, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hairTop.scale.set(0.94, 1.04, 1.0);
    hairTop.position.set(0, 0.19, -0.008);
    this.headGroup.add(hairTop);

    const hairBack = new THREE.Mesh(
      new THREE.SphereGeometry(0.121, 12, 10, Math.PI * 0.65, Math.PI * 1.7, 0.3, Math.PI * 0.55),
      hairMat
    );
    hairBack.scale.set(0.94, 1.0, 0.98);
    hairBack.position.set(0, 0.175, -0.014);
    this.headGroup.add(hairBack);

    // Subtle beard / jawline stubble
    const beard = new THREE.Mesh(
      new THREE.SphereGeometry(0.112, 12, 8, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.42),
      hairMat
    );
    beard.scale.set(0.88, 0.98, 0.95);
    beard.position.set(0, 0.155, 0.015);
    this.headGroup.add(beard);

    // Nose & ears
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.016, 0.036, 6),
      this.skinGloveMat
    );
    nose.rotation.x = Math.PI * 0.5;
    nose.position.set(0, 0.17, 0.122);
    this.headGroup.add(nose);

    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(
        new THREE.SphereGeometry(0.022, 8, 8),
        this.skinGloveMat
      );
      ear.scale.set(0.55, 1.2, 0.8);
      ear.position.set(sx * 0.108, 0.175, -0.005);
      this.headGroup.add(ear);

      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.013, 8, 8),
        eyeMat
      );
      eye.position.set(sx * 0.038, 0.19, 0.105);
      this.headGroup.add(eye);
    }

    // Articulated Left & Right Arms
    this.buildArm(this.leftShoulder, this.leftElbow, -0.235, false);
    this.buildArm(this.rightShoulder, this.rightElbow, 0.235, true);

    // Shadow flags on all body parts
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }

  private buildLeg(
    hipJoint: THREE.Group,
    kneeJoint: THREE.Group,
    offsetX: number,
    hasHolster: boolean
  ): void {
    hipJoint.position.set(offsetX, -0.05, 0);
    this.hipsGroup.add(hipJoint);

    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.078, 0.28, 6, 10),
      this.pantsMat
    );
    thigh.position.set(0, -0.21, 0);
    hipJoint.add(thigh);

    if (hasHolster) {
      const holster = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.032, 0.09, 4, 8),
        this.armorMat
      );
      holster.position.set(offsetX < 0 ? -0.075 : 0.075, -0.19, 0.01);
      hipJoint.add(holster);
    }

    kneeJoint.position.set(0, -0.42, 0);
    hipJoint.add(kneeJoint);

    const kneePad = new THREE.Mesh(
      new THREE.SphereGeometry(0.074, 10, 8),
      this.armorMat
    );
    kneePad.scale.set(1.0, 0.85, 0.72);
    kneePad.position.set(0, -0.01, 0.036);
    kneeJoint.add(kneePad);

    const shin = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.064, 0.26, 6, 10),
      this.pantsMat
    );
    shin.position.set(0, -0.2, 0);
    kneeJoint.add(shin);

    const boot = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.062, 0.11, 5, 10),
      this.bootMat
    );
    boot.rotation.x = Math.PI * 0.5;
    boot.position.set(0, -0.4, 0.042);
    kneeJoint.add(boot);
  }

  private buildArm(
    shoulderJoint: THREE.Group,
    elbowJoint: THREE.Group,
    offsetX: number,
    attachWeapon: boolean
  ): void {
    shoulderJoint.position.set(offsetX, 0.41, 0.01);
    this.torsoGroup.add(shoulderJoint);

    const shoulderCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.076, 10, 8),
      this.jacketMat
    );
    shoulderCap.position.set(0, -0.02, 0);
    shoulderJoint.add(shoulderCap);

    const upperArm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.058, 0.17, 5, 10),
      this.jacketMat
    );
    upperArm.position.set(0, -0.15, 0);
    shoulderJoint.add(upperArm);

    elbowJoint.position.set(0, -0.28, 0);
    shoulderJoint.add(elbowJoint);

    const forearm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.05, 0.16, 5, 10),
      this.jacketMat
    );
    forearm.position.set(0, -0.125, 0);
    elbowJoint.add(forearm);

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 10, 8),
      this.skinGloveMat
    );
    hand.scale.set(0.88, 1.15, 0.82);
    hand.position.set(0, -0.265, 0.01);
    elbowJoint.add(hand);

    if (attachWeapon) {
      // When arm hangs straight down (-Y), pitching shoulder forward by -PI/2 brings forearm along +Z.
      // Rotate weaponSocket by +PI/2 around X so weapon's +Z points forward along forearm's -Y!
      this.weaponSocket.position.set(-0.02, -0.28, 0.03);
      this.weaponSocket.rotation.set(Math.PI * 0.5, 0, 0);
      elbowJoint.add(this.weaponSocket);
    }
  }

  private mountAllWeapons(): void {
    for (const id of WEAPON_SLOT_ORDER) {
      const rig = buildWeaponMesh(id);
      rig.root.visible = id === this.activeWeapon;
      this.weaponSocket.add(rig.root);
      this.weaponRigs.set(id, rig);
    }
  }

  public setSkin(skinId: SkinId): void {
    const palette = SURVIVOR_SKIN_PALETTES[skinId] ?? SURVIVOR_SKIN_PALETTES.spec_ops;
    this.activeSkin = skinId;
    this.jacketMat.color.setHex(palette.jacketHex);
    this.pantsMat.color.setHex(palette.pantsHex);
    this.armorMat.color.setHex(palette.armorHex);
    this.accentMat.color.setHex(palette.accentHex);
    this.visorMat.color.setHex(palette.visorHex);
    this.visorMat.emissive.setHex(palette.visorHex);
    if (this.mixamo) {
      const tint = new THREE.Color(palette.jacketHex);
      for (const m of this.mixamo.materials) {
        m.color.copy(tint).lerp(new THREE.Color(0xffffff), 0.35);
      }
    }
  }

  public getSkin(): SkinId {
    return this.activeSkin;
  }

  public setActiveWeapon(weaponId: WeaponId): void {
    this.activeWeapon = weaponId;
    for (const [id, rig] of this.weaponRigs.entries()) {
      rig.root.visible = id === weaponId;
    }
  }

  public getActiveWeapon(): WeaponId {
    return this.activeWeapon;
  }

  public getAnimationState(): SurvivorAnimState {
    return this.animState;
  }

  public triggerShootKick(strength = 1.0): void {
    this.shootRecoilImpulse = Math.min(1.4, this.shootRecoilImpulse + 0.75 * strength);
    const activeRig = this.weaponRigs.get(this.activeWeapon);
    if (activeRig?.rotaryCluster) {
      activeRig.rotaryCluster.rotation.z += 0.65;
    }
  }

  public triggerDamageFlinch(): void {
    this.damageFlinchImpulse = 1.0;
  }

  public resetPose(): void {
    this.shootRecoilImpulse = 0;
    this.damageFlinchImpulse = 0;
    this.deathCollapseProgress = 0;
    this.animState = 'idle';
    this.hipsGroup.position.set(0, 0.94, 0);
    this.hipsGroup.rotation.set(0, 0, 0);
    this.torsoGroup.rotation.set(0, 0.08, 0);
    this.headGroup.rotation.set(0, -0.05, 0);
    this.rightShoulder.rotation.set(-1.15, -0.04, -0.08);
    this.rightElbow.rotation.set(-0.34, 0, 0);
    this.leftShoulder.rotation.set(-1.1, -0.5, 0.16);
    this.leftElbow.rotation.set(-0.38, 0, 0);
    this.leftHip.rotation.set(0, 0, 0);
    this.rightHip.rotation.set(0, 0, 0);
    this.leftKnee.rotation.set(0.06, 0, 0);
    this.rightKnee.rotation.set(0.06, 0, 0);
  }

  /**
   * Returns world-space position of the active weapon's barrel muzzle tip (for tracers & muzzle flash).
   */
  public getMuzzleWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    const rig = this.weaponRigs.get(this.activeWeapon);
    if (rig) {
      this.root.updateMatrixWorld(true);
      rig.muzzleAnchor.getWorldPosition(out);
      return out;
    }
    this.root.getWorldPosition(this._worldPos);
    return out.copy(this._worldPos).add(new THREE.Vector3(0, 1.35, 0));
  }

  /**
   * Returns world-space forward direction of the active weapon's barrel.
   */
  public getMuzzleWorldDirection(out = new THREE.Vector3()): THREE.Vector3 {
    const rig = this.weaponRigs.get(this.activeWeapon);
    if (rig) {
      this.root.updateMatrixWorld(true);
      rig.muzzleAnchor.getWorldQuaternion(this._worldQuat);
      return out.set(0, 0, 1).applyQuaternion(this._worldQuat).normalize();
    }
    this.root.getWorldQuaternion(this._worldQuat);
    return out.set(0, 0, 1).applyQuaternion(this._worldQuat).normalize();
  }

  public update(state: SurvivorAnimUpdate): void {
    const dt = Math.min(0.1, Math.max(0.0001, state.dt));
    this.idleClock += dt;

    // Decay transient impulses
    this.shootRecoilImpulse *= Math.exp(-16 * dt);
    this.damageFlinchImpulse *= Math.exp(-11 * dt);
    if (this.shootRecoilImpulse < 0.001) this.shootRecoilImpulse = 0;
    if (this.damageFlinchImpulse < 0.001) this.damageFlinchImpulse = 0;

    // Spin rotary barrels slightly when heavy cannon is equipped
    const heavyRig = this.weaponRigs.get('heavy');
    if (heavyRig?.rotaryCluster && this.activeWeapon === 'heavy' && this.shootRecoilImpulse > 0.05) {
      heavyRig.rotaryCluster.rotation.z += dt * 22 * this.shootRecoilImpulse;
    }

    // Determine high-level animation state
    if (state.isDead) {
      this.animState = 'death';
    } else if (this.damageFlinchImpulse > 0.35) {
      this.animState = 'damage';
    } else if (state.isReloading) {
      this.animState = 'reload';
    } else if (this.shootRecoilImpulse > 0.28) {
      this.animState = 'shoot';
    } else if (state.isAiming) {
      this.animState = 'aim';
    } else if (state.isSprinting && state.moveSpeedNormalized > 0.2) {
      this.animState = 'sprint';
    } else if (state.moveSpeedNormalized > 0.08) {
      this.animState = 'walk';
    } else {
      this.animState = 'idle';
    }

    // Drive real Mixamo skeletal animation when loaded
    if (this.mixamo) {
      if (state.isDead) {
        this.playMixamoClip('death');
      } else if (
        this.animState === 'shoot' ||
        this.animState === 'aim' ||
        this.animState === 'reload'
      ) {
        this.playMixamoClip('shoot');
      } else if (this.animState === 'sprint' || this.animState === 'walk') {
        this.playMixamoClip('run');
      } else {
        this.playMixamoClip('shoot');
      }
      const speedScale =
        this.animState === 'sprint' ? 1.35 : this.animState === 'walk' ? 0.95 : 1.0;
      this.mixamo.mixer.update(dt * speedScale);
    }

    // Death collapse animation
    if (state.isDead) {
      this.deathCollapseProgress = Math.min(1, this.deathCollapseProgress + dt * 2.4);
      const t = 1 - Math.pow(1 - this.deathCollapseProgress, 3);
      this.hipsGroup.position.y = THREE.MathUtils.lerp(0.94, 0.22, t);
      this.hipsGroup.rotation.x = THREE.MathUtils.lerp(0, 1.42, t);
      this.hipsGroup.rotation.z = THREE.MathUtils.lerp(0, 0.28, t);
      this.torsoGroup.rotation.x = THREE.MathUtils.lerp(0, 0.22, t);
      this.leftHip.rotation.x = THREE.MathUtils.lerp(0, -0.35, t);
      this.rightHip.rotation.x = THREE.MathUtils.lerp(0, 0.25, t);
      this.leftKnee.rotation.x = THREE.MathUtils.lerp(0, 0.65, t);
      this.rightKnee.rotation.x = THREE.MathUtils.lerp(0, 0.4, t);
      this.rightShoulder.rotation.set(-0.4 * t, 0, -0.55 * t);
      this.leftShoulder.rotation.set(-0.3 * t, 0, 0.55 * t);
      return;
    } else if (this.deathCollapseProgress > 0) {
      this.deathCollapseProgress = 0;
      this.hipsGroup.rotation.set(0, 0, 0);
    }

    // Locomotion leg cycle
    const speed = THREE.MathUtils.clamp(state.moveSpeedNormalized, 0, 1);
    const cadence = state.isSprinting ? 13.5 : 9.2;
    if (speed > 0.04) {
      this.locoPhase += dt * cadence * (0.45 + 0.55 * speed);
    } else {
      // Settle smoothly to neutral stance
      this.locoPhase = THREE.MathUtils.lerp(
        this.locoPhase,
        Math.round(this.locoPhase / Math.PI) * Math.PI,
        1 - Math.exp(-8 * dt)
      );
    }

    const strideAmp = (state.isSprinting ? 0.78 : 0.52) * speed;
    const leftSwing = Math.sin(this.locoPhase) * strideAmp;
    const rightSwing = Math.sin(this.locoPhase + Math.PI) * strideAmp;

    this.leftHip.rotation.x = -leftSwing;
    this.rightHip.rotation.x = -rightSwing;
    // Knee bends backward (+X in local space since -Y is down and +Z is forward)
    this.leftKnee.rotation.x = Math.max(0.06, Math.sin(this.locoPhase - 0.7) * strideAmp * 1.15);
    this.rightKnee.rotation.x = Math.max(
      0.06,
      Math.sin(this.locoPhase + Math.PI - 0.7) * strideAmp * 1.15
    );

    // Subtle vertical bob + breathing
    const breath = Math.sin(this.idleClock * 2.3) * 0.012;
    const walkBob = Math.abs(Math.cos(this.locoPhase)) * 0.038 * speed;
    this.hipsGroup.position.y = 0.94 + breath + walkBob;
    this.hipsGroup.rotation.y = Math.sin(this.locoPhase) * 0.06 * speed;

    // Upper-body pitch & sprint lean
    const aimPitch = THREE.MathUtils.clamp(state.aimPitch, -0.7, 0.75);
    const sprintLean = state.isSprinting && !state.isAiming ? 0.24 * speed : 0.05 * speed;
    const flinchTwist = Math.sin(this.damageFlinchImpulse * Math.PI) * 0.28;

    this.torsoGroup.rotation.x =
      sprintLean - (state.isAiming ? aimPitch * 0.38 : aimPitch * 0.18) - this.shootRecoilImpulse * 0.12;
    this.torsoGroup.rotation.y =
      (state.isAiming ? 0.18 : 0.08) + flinchTwist - Math.sin(this.locoPhase) * 0.05 * speed;
    this.torsoGroup.rotation.z = -this.damageFlinchImpulse * 0.14;

    this.headGroup.rotation.x = -aimPitch * 0.45 + breath * 0.4;
    this.headGroup.rotation.y = state.isAiming ? -0.14 : -0.05;

    // Upper-body weapon arm poses
    const isOneHanded = this.activeWeapon === 'pistol';
    const swayX = Math.sin(this.idleClock * 1.8) * 0.022;
    const swayY = Math.cos(this.idleClock * 1.3) * 0.018;

    if (state.isReloading) {
      // Tactical magazine swap motion: rifle tilted inward while left hand reaches chest pouch -> magwell
      const p = THREE.MathUtils.clamp(state.reloadProgress, 0, 1);
      const pouchReach = Math.sin(p * Math.PI);

      this.rightShoulder.rotation.set(-0.95 + swayX, -0.22, -0.12);
      this.rightElbow.rotation.set(-0.55, 0, 0.28);

      this.leftShoulder.rotation.set(
        -0.75 - pouchReach * 0.45,
        0.42 - pouchReach * 0.25,
        0.15
      );
      this.leftElbow.rotation.set(-0.75 - pouchReach * 0.35, 0, 0);

      const activeRig = this.weaponRigs.get(this.activeWeapon);
      if (activeRig?.magazinePart) {
        activeRig.magazinePart.visible = !(p > 0.22 && p < 0.62);
      }
    } else {
      // Ensure magazine is visible outside reload window
      const activeRig = this.weaponRigs.get(this.activeWeapon);
      if (activeRig?.magazinePart) {
        activeRig.magazinePart.visible = true;
      }

      if (state.isSprinting && !state.isAiming && speed > 0.2) {
        // Tactical sprint dash: lowered diagonal rifle across chest
        const sprintSwing = Math.sin(this.locoPhase) * 0.14;
        this.rightShoulder.rotation.set(-0.72 + sprintSwing, 0.48, -0.18);
        this.rightElbow.rotation.set(-0.78, 0, 0);
        this.leftShoulder.rotation.set(-0.82 - sprintSwing, -0.52, 0.18);
        this.leftElbow.rotation.set(-0.72, 0, 0);
      } else if (state.isAiming) {
        // Crisp ADS raised cheek-weld stance aligned with camera pitch
        const kick = this.shootRecoilImpulse;
        this.rightShoulder.rotation.set(
          -1.46 - aimPitch * 0.62 + kick * 0.24,
          -0.08,
          -0.05
        );
        this.rightElbow.rotation.set(-0.18 - kick * 0.16, 0, 0);

        this.leftShoulder.rotation.set(
          isOneHanded ? -1.35 - aimPitch * 0.58 : -1.38 - aimPitch * 0.58 + kick * 0.18,
          isOneHanded ? -0.45 : -0.52,
          0.14
        );
        this.leftElbow.rotation.set(isOneHanded ? -0.35 : -0.32, 0, 0);
      } else {
        // Ready combat hip/high-ready stance
        const kick = this.shootRecoilImpulse;
        this.rightShoulder.rotation.set(
          -1.15 - aimPitch * 0.45 + swayX + kick * 0.28,
          -0.04 + swayY,
          -0.08
        );
        this.rightElbow.rotation.set(-0.34 - kick * 0.18, 0, 0);

        if (isOneHanded) {
          this.leftShoulder.rotation.set(-0.85 + swayX, -0.38, 0.16);
          this.leftElbow.rotation.set(-0.52, 0, 0);
        } else {
          this.leftShoulder.rotation.set(
            -1.12 - aimPitch * 0.42 + swayX + kick * 0.2,
            -0.54,
            0.16
          );
          this.leftElbow.rotation.set(-0.38, 0, 0);
        }
      }
    }
  }
}
