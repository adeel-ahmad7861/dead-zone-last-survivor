import * as THREE from 'three';
import type { EnemyType } from '../types/contracts';
import { ModelCache, type MixamoClipKey, type MixamoInstance } from '../graphics/ModelCache';
import { getZombieTexture } from '../graphics/CharacterTextures';
import { PBRTextureForge } from '../graphics/PBRTextureForge';

export interface EnemyArchetypeVisualSpec {
  type: EnemyType;
  displayName: string;
  scale: number;
  isBoss: boolean;
  bodyRadius: number;
  bodyHeight: number;
  headCenterY: number;
  headRadius: number;
  coreCenterY?: number;
  coreRadius?: number;
}

export const ENEMY_VISUAL_SPECS: Record<EnemyType, EnemyArchetypeVisualSpec> = {
  walker: {
    type: 'walker',
    displayName: 'Shambling Walker',
    scale: 1.0,
    isBoss: false,
    bodyRadius: 0.42,
    bodyHeight: 1.82,
    headCenterY: 1.6,
    headRadius: 0.23,
  },
  runner: {
    type: 'runner',
    displayName: 'Feral Runner',
    scale: 0.96,
    isBoss: false,
    bodyRadius: 0.39,
    bodyHeight: 1.66,
    headCenterY: 1.44,
    headRadius: 0.22,
  },
  tank: {
    type: 'tank',
    displayName: 'Armored Tank',
    scale: 1.7,
    isBoss: false,
    bodyRadius: 0.74,
    bodyHeight: 2.95,
    headCenterY: 2.62,
    headRadius: 0.34,
  },
  exploder: {
    type: 'exploder',
    displayName: 'Volatile Exploder',
    scale: 1.08,
    isBoss: false,
    bodyRadius: 0.48,
    bodyHeight: 1.9,
    headCenterY: 1.66,
    headRadius: 0.24,
    coreCenterY: 1.22,
    coreRadius: 0.3,
  },
  mutant: {
    type: 'mutant',
    displayName: 'Apex Mutant',
    scale: 1.22,
    isBoss: false,
    bodyRadius: 0.5,
    bodyHeight: 2.18,
    headCenterY: 1.9,
    headRadius: 0.26,
  },
  boss_warden: {
    type: 'boss_warden',
    displayName: 'The Riot Warden',
    scale: 2.3,
    isBoss: true,
    bodyRadius: 0.95,
    bodyHeight: 3.95,
    headCenterY: 3.52,
    headRadius: 0.44,
    coreCenterY: 2.48,
    coreRadius: 0.42,
  },
  boss_colossus: {
    type: 'boss_colossus',
    displayName: 'Siegebreaker Colossus',
    scale: 2.6,
    isBoss: true,
    bodyRadius: 1.08,
    bodyHeight: 4.45,
    headCenterY: 3.95,
    headRadius: 0.48,
    coreCenterY: 2.75,
    coreRadius: 0.52,
  },
  boss_matriarch: {
    type: 'boss_matriarch',
    displayName: 'Brood Matriarch',
    scale: 2.45,
    isBoss: true,
    bodyRadius: 0.98,
    bodyHeight: 4.2,
    headCenterY: 3.72,
    headRadius: 0.45,
    coreCenterY: 2.62,
    coreRadius: 0.48,
  },
  boss_zero: {
    type: 'boss_zero',
    displayName: 'Subject Zero',
    scale: 2.8,
    isBoss: true,
    bodyRadius: 1.14,
    bodyHeight: 4.78,
    headCenterY: 4.24,
    headRadius: 0.52,
    coreCenterY: 2.95,
    coreRadius: 0.56,
  },
};

interface SharedZombieMaterials {
  walkerSkin: THREE.MeshStandardMaterial;
  runnerSkin: THREE.MeshStandardMaterial;
  tankSkin: THREE.MeshStandardMaterial;
  mutantSkin: THREE.MeshStandardMaterial;
  tornJacket: THREE.MeshStandardMaterial;
  darkPants: THREE.MeshStandardMaterial;
  riotArmor: THREE.MeshStandardMaterial;
  chitinSpike: THREE.MeshStandardMaterial;
  redEyeGlow: THREE.MeshStandardMaterial;
  acidGreenGlow: THREE.MeshStandardMaterial;
  pustuleOrange: THREE.MeshStandardMaterial;
  hiveCoreCrimson: THREE.MeshStandardMaterial;
}

let cachedZombieMats: SharedZombieMaterials | null = null;

function getSharedZombieMaterials(): SharedZombieMaterials {
  if (!cachedZombieMats) {
    const isJsdom =
      typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
    if (isJsdom) {
      cachedZombieMats = {
        walkerSkin: new THREE.MeshStandardMaterial({ color: 0x5c6654, roughness: 0.82 }),
        runnerSkin: new THREE.MeshStandardMaterial({ color: 0x6b4c4c, roughness: 0.76 }),
        tankSkin: new THREE.MeshStandardMaterial({ color: 0x4d5449, roughness: 0.8 }),
        mutantSkin: new THREE.MeshStandardMaterial({ color: 0x3f364f, roughness: 0.7 }),
        tornJacket: new THREE.MeshStandardMaterial({ color: 0x252a30, roughness: 0.88, metalness: 0.06 }),
        darkPants: new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.9, metalness: 0.05 }),
        riotArmor: new THREE.MeshStandardMaterial({ color: 0x343a42, roughness: 0.42, metalness: 0.72 }),
        chitinSpike: new THREE.MeshStandardMaterial({ color: 0x1c1524, roughness: 0.42, metalness: 0.35 }),
        redEyeGlow: new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xff1e1e, emissiveIntensity: 2.4, roughness: 0.2 }),
        acidGreenGlow: new THREE.MeshStandardMaterial({ color: 0x74ff2e, emissive: 0x51cf66, emissiveIntensity: 2.2, roughness: 0.22 }),
        pustuleOrange: new THREE.MeshStandardMaterial({ color: 0xff6b1a, emissive: 0xff5500, emissiveIntensity: 2.4, roughness: 0.22 }),
        hiveCoreCrimson: new THREE.MeshStandardMaterial({ color: 0xff4d6d, emissive: 0xe03131, emissiveIntensity: 2.8, roughness: 0.16 }),
      };
      return cachedZombieMats;
    }

    const forge = PBRTextureForge.getInstance();
    cachedZombieMats = {
      walkerSkin: forge.getMaterial('zombie_skin'),
      runnerSkin: forge.getMaterial('zombie_skin_runner'),
      tankSkin: forge.getMaterial('zombie_skin_tank'),
      mutantSkin: forge.getMaterial('zombie_skin_mutant'),
      tornJacket: new THREE.MeshStandardMaterial({
        color: 0x252a30,
        roughness: 0.88,
        metalness: 0.06,
      }),
      darkPants: new THREE.MeshStandardMaterial({
        color: 0x181b20,
        roughness: 0.9,
        metalness: 0.05,
      }),
      riotArmor: forge.getMaterial('brushed_gunmetal'),
      chitinSpike: new THREE.MeshStandardMaterial({
        color: 0x1c1524,
        roughness: 0.42,
        metalness: 0.35,
      }),
      redEyeGlow: new THREE.MeshStandardMaterial({
        color: 0xff3b3b,
        emissive: 0xff1e1e,
        emissiveIntensity: 2.4,
        roughness: 0.2,
      }),
      acidGreenGlow: forge.getMaterial('bio_pustule_green'),
      pustuleOrange: forge.getMaterial('bio_pustule_orange'),
      hiveCoreCrimson: new THREE.MeshStandardMaterial({
        color: 0xff4d6d,
        emissive: 0xe03131,
        emissiveIntensity: 2.8,
        roughness: 0.16,
      }),
    };
  }
  return cachedZombieMats;
}

export interface ZombieRigAnimParams {
  dt: number;
  speedNormalized: number;
  attackProgress: number; // 0 when not attacking, 0..1 during swing/slam
  hitFlash: number; // 0..1
  exploderProximity?: number; // 0..1 inside 5m warning radius
  telegraphWindup?: number; // 0..1 during boss ground-slam windup
  deathProgress?: number; // 0..1 during brief death collapse
}

/**
 * Articulated 3D Enemy & Boss Rig (THREE.Group)
 * Supports all 5 Zombie Archetypes (walker, runner, tank, exploder, mutant)
 * and all 4 Towering Bosses (boss_warden, boss_colossus, boss_matriarch, boss_zero).
 */
export class ZombieRig {
  public readonly type: EnemyType;
  public readonly spec: EnemyArchetypeVisualSpec;
  public readonly root = new THREE.Group();

  private readonly scaleGroup = new THREE.Group();
  private readonly hipsGroup = new THREE.Group();
  private readonly torsoGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly leftArm = new THREE.Group();
  private readonly rightArm = new THREE.Group();
  private readonly leftLeg = new THREE.Group();
  private readonly rightLeg = new THREE.Group();

  // Optional GLB boss replacement (Dragon / Demon King)
  private glbGroup: THREE.Group | null = null;
  private modelLoadStarted = false;
  private glbMixer: THREE.AnimationMixer | null = null;
  private glbActions = new Map<string, THREE.AnimationAction>();
  private glbActiveClip: string | null = null;
  private dragonFireCone: THREE.Mesh | null = null;
  private dragonFireLight: THREE.PointLight | null = null;
  private visualElevation = 0;

  // Optional Mixamo FBX skeletal rig for zombies & humanoid bosses
  private mixamo: MixamoInstance | null = null;
  private mixamoClip: MixamoClipKey | null = null;

  private readonly pulsingNodes: THREE.Object3D[] = [];
  private pulseMaterial: THREE.MeshStandardMaterial | null = null;
  private locoPhase = 0;
  private clock = 0;

  constructor(type: EnemyType, phaseSeed = 0) {
    this.type = type;
    this.spec = ENEMY_VISUAL_SPECS[type];
    this.locoPhase = phaseSeed;
    this.clock = phaseSeed;

    this.root.name = `ZombieRig_${type}`;
    this.scaleGroup.scale.setScalar(this.spec.scale);
    this.root.add(this.scaleGroup);

    this.buildArchetypeMesh();
  }

  public ensureModelLoaded(): void {
    if (this.modelLoadStarted) return;
    this.modelLoadStarted = true;
    this.loadBossGLBIfApplicable();
  }

  public getVisualElevation(): number {
    return this.visualElevation;
  }

  private loadBossGLBIfApplicable(): void {
    if (this.type !== 'boss_zero' && this.type !== 'boss_colossus') {
      this.loadMixamoZombie();
      return;
    }
    const url = this.type === 'boss_zero' ? './models/dragon.glb' : './models/demon_king.glb';
    const targetH = this.type === 'boss_zero' ? 2.6 : 2.15;
    void ModelCache.load(url).then((entry) => {
      if (!entry) return;
      const model = ModelCache.instantiate(entry, targetH);
      this.glbGroup = model;
      this.scaleGroup.add(model);
      this.hipsGroup.visible = false;

      if (this.type === 'boss_zero' && entry.animations.length > 0) {
        this.glbMixer = new THREE.AnimationMixer(model);
        for (const clip of entry.animations) {
          this.glbActions.set(clip.name.toLowerCase(), this.glbMixer.clipAction(clip));
        }
        this.playGlbClip('flying');

        // Fiery dragon breath cone + mouth glow
        const fireGeo = new THREE.ConeGeometry(0.62, 3.6, 10, 1, true);
        fireGeo.rotateX(Math.PI * 0.5);
        const fireMat = new THREE.MeshBasicMaterial({
          color: 0xff5a18,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        this.dragonFireCone = new THREE.Mesh(fireGeo, fireMat);
        this.dragonFireCone.position.set(0, 1.5, 2.9);
        this.dragonFireCone.visible = false;
        model.add(this.dragonFireCone);

        this.dragonFireLight = new THREE.PointLight(0xff5511, 0, 14, 1.5);
        this.dragonFireLight.position.set(0, 1.6, 2.2);
        model.add(this.dragonFireLight);
      } else if (this.type === 'boss_colossus') {
        const aura = new THREE.PointLight(0xff2a1a, 3.5, 11, 1.6);
        aura.position.set(0, 1.4, 0.4);
        model.add(aura);
      }
    });
  }

  private loadMixamoZombie(): void {
    const tintMap: Partial<Record<EnemyType, { tint: number; emissive?: number; eye: number }>> = {
      walker: { tint: 0x6f8264, emissive: 0x1a2614, eye: 0xff2a22 },
      runner: { tint: 0x8a3430, emissive: 0x4a0c08, eye: 0xff3b22 },
      tank: { tint: 0x4b535c, emissive: 0x1a1414, eye: 0xff5522 },
      exploder: { tint: 0x5ca828, emissive: 0x39ff14, eye: 0x8cff3a },
      mutant: { tint: 0x644075, emissive: 0x34cc3a, eye: 0x7dff3a },
      boss_warden: { tint: 0x3a3236, emissive: 0x661212, eye: 0xff2211 },
      boss_matriarch: { tint: 0x541e36, emissive: 0x991444, eye: 0xff44aa },
    };
    const cfg = tintMap[this.type] ?? { tint: 0x6f8264, eye: 0xff2a22 };
    void ModelCache.loadMixamoBundle().then((bundle) => {
      if (!bundle) return;
      this.mixamo = ModelCache.instantiateMixamo(
        bundle,
        1.74,
        cfg.tint,
        cfg.emissive,
        getZombieTexture(this.type),
      );
      this.scaleGroup.add(this.mixamo.group);
      this.hipsGroup.visible = false;

      // Attach glowing zombie eyes to head bone so zombies are instantly recognizable from afar
      let headBone: THREE.Object3D | null = null;
      this.mixamo.group.traverse((o) => {
        if (!headBone && o.name.toLowerCase().includes('head') && !o.name.toLowerCase().includes('top')) {
          headBone = o;
        }
      });
      if (headBone) {
        const eyeMat = new THREE.MeshBasicMaterial({ color: cfg.eye });
        const eyeGeo = new THREE.SphereGeometry(2.4, 6, 6);
        const lEye = new THREE.Mesh(eyeGeo, eyeMat);
        lEye.position.set(-3.2, 10, 9.5);
        const rEye = new THREE.Mesh(eyeGeo, eyeMat);
        rEye.position.set(3.2, 10, 9.5);
        (headBone as THREE.Object3D).add(lEye, rEye);
      }

      this.playMixamoClip('idle');
    });
  }

  private playMixamoClip(key: MixamoClipKey): void {
    if (!this.mixamo || this.mixamoClip === key) return;
    const next = this.mixamo.actions[key];
    if (!next) return;
    const prev = this.mixamoClip ? this.mixamo.actions[this.mixamoClip] : undefined;
    // Stop any third stray action that might still be fading
    for (const [k, act] of Object.entries(this.mixamo.actions)) {
      if (act && k !== key && k !== this.mixamoClip) {
        act.stop();
      }
    }
    next.enabled = true;
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    next.reset();
    if (key === 'walk' || key === 'run' || key === 'idle') {
      // Offset loop start so hordes don't step in robotic unison
      next.time = (Math.abs(this.locoPhase) % 1) * next.getClip().duration;
    }
    next.play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, 0.16, false);
    }
    this.mixamoClip = key;
  }

  private playGlbClip(name: string): void {
    if (!this.glbMixer || this.glbActiveClip === name) return;
    const next = this.glbActions.get(name);
    if (!next) return;
    if (this.glbActiveClip) {
      this.glbActions.get(this.glbActiveClip)?.fadeOut(0.25);
    }
    next.reset().fadeIn(0.25).play();
    this.glbActiveClip = name;
  }

  private buildArchetypeMesh(): void {
    const mats = getSharedZombieMaterials();
    const skinMat =
      this.type === 'runner'
        ? mats.runnerSkin
        : this.type === 'tank' || this.type === 'boss_warden' || this.type === 'boss_colossus'
          ? mats.tankSkin
          : this.type === 'mutant' || this.type === 'boss_matriarch' || this.type === 'boss_zero'
            ? mats.mutantSkin
            : mats.walkerSkin;

    const isHunched = this.type === 'runner' || this.type === 'mutant';
    const isBulky =
      this.type === 'tank' ||
      this.type === 'boss_warden' ||
      this.type === 'boss_colossus';

    this.hipsGroup.position.set(0, 0.9, 0);
    this.scaleGroup.add(this.hipsGroup);

    const pelvisRadius = isBulky ? 0.21 : 0.155;
    const pelvis = new THREE.Mesh(
      new THREE.CylinderGeometry(pelvisRadius, pelvisRadius * 0.92, 0.17, 10),
      mats.darkPants
    );
    pelvis.scale.set(1.12, 1, 0.72);
    this.hipsGroup.add(pelvis);

    // Organic Articulated Legs
    const legOffset = isBulky ? 0.145 : 0.105;
    const legRadius = isBulky ? 0.092 : 0.068;
    this.leftLeg.position.set(-legOffset, -0.06, 0);
    this.rightLeg.position.set(legOffset, -0.06, 0);
    this.hipsGroup.add(this.leftLeg, this.rightLeg);

    for (const leg of [this.leftLeg, this.rightLeg]) {
      const thigh = new THREE.Mesh(
        new THREE.CapsuleGeometry(legRadius, 0.28, 5, 8),
        mats.darkPants
      );
      thigh.position.y = -0.22;
      leg.add(thigh);

      const shin = new THREE.Mesh(
        new THREE.CapsuleGeometry(legRadius * 0.84, 0.27, 5, 8),
        skinMat
      );
      shin.position.y = -0.62;
      leg.add(shin);
    }

    // Organic Torso
    this.torsoGroup.position.set(0, 0.08, 0);
    this.hipsGroup.add(this.torsoGroup);

    const chestW = isBulky ? 0.54 : this.type === 'exploder' ? 0.48 : 0.37;
    const chestD = isBulky ? 0.34 : this.type === 'exploder' ? 0.35 : 0.23;
    const chestMat =
      this.type === 'walker' || this.type === 'boss_warden' || this.type === 'runner'
        ? mats.tornJacket
        : skinMat;

    const torsoMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(chestW * 0.52, chestW * 0.42, 0.48, 12),
      chestMat
    );
    torsoMesh.scale.set(1, 1, chestD / chestW);
    torsoMesh.position.set(0, 0.24, isHunched ? 0.04 : 0);
    this.torsoGroup.add(torsoMesh);

    if (this.type === 'exploder') {
      // Bloated toxic belly (30_Ref_Zombies_5Types)
      const belly = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 10),
        skinMat
      );
      belly.scale.set(1.0, 0.95, 1.15);
      belly.position.set(0, 0.16, 0.12);
      this.torsoGroup.add(belly);
    }

    // Organic Rounded Head + Glowing Infected Eyes
    this.headGroup.position.set(0, 0.5, isHunched ? 0.09 : 0.02);
    this.torsoGroup.add(this.headGroup);

    const headMesh = new THREE.Mesh(
      new THREE.SphereGeometry(isBulky ? 0.145 : 0.122, 12, 10),
      skinMat
    );
    headMesh.scale.set(0.92, 1.1, 0.98);
    headMesh.position.y = 0.13;
    this.headGroup.add(headMesh);

    const jaw = new THREE.Mesh(
      new THREE.SphereGeometry(isBulky ? 0.095 : 0.075, 8, 6),
      skinMat
    );
    jaw.position.set(0, 0.05, 0.035);
    this.headGroup.add(jaw);

    const eyeGlowMat =
      this.type === 'exploder' || this.type === 'mutant' || this.type === 'boss_matriarch'
        ? mats.acidGreenGlow
        : mats.redEyeGlow;

    const leftEye = new THREE.Mesh(
      new THREE.SphereGeometry(0.02, 6, 6),
      eyeGlowMat
    );
    leftEye.position.set(-0.044, 0.145, 0.108);
    const rightEye = new THREE.Mesh(
      new THREE.SphereGeometry(0.02, 6, 6),
      eyeGlowMat
    );
    rightEye.position.set(0.044, 0.145, 0.108);
    this.headGroup.add(leftEye, rightEye);

    // Organic Capsule Arms (Mutant has one huge elongated mutated right arm)
    const shoulderX = chestW * 0.5 + (isBulky ? 0.09 : 0.055);
    const armRadius = isBulky ? 0.088 : 0.055;
    const armLen = this.type === 'mutant' || this.spec.isBoss ? 0.66 : 0.56;
    this.leftArm.position.set(-shoulderX, 0.42, 0.02);
    this.rightArm.position.set(shoulderX, 0.42, 0.02);
    this.torsoGroup.add(this.leftArm, this.rightArm);

    for (const arm of [this.leftArm, this.rightArm]) {
      const isMutantBigArm = this.type === 'mutant' && arm === this.rightArm;
      const r = isMutantBigArm ? armRadius * 1.65 : armRadius;
      const len = isMutantBigArm ? armLen * 1.25 : armLen;
      const limb = new THREE.Mesh(
        new THREE.CapsuleGeometry(r, Math.max(0.2, len - r * 2), 5, 8),
        this.type === 'walker' || this.type === 'runner' ? mats.tornJacket : skinMat
      );
      limb.position.y = -len * 0.5;
      arm.add(limb);

      const clawHand = new THREE.Mesh(
        new THREE.SphereGeometry(r * 1.15, 8, 6),
        skinMat
      );
      clawHand.scale.set(0.9, 1.35, 1.1);
      clawHand.position.set(0, -len - 0.02, 0.02);
      arm.add(clawHand);
    }

    // Archetype-specific visual silhouettes
    this.attachArchetypeFeatures(mats, chestW, chestD);

    // Enable shadow casting on primary meshes
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }

  private attachArchetypeFeatures(
    mats: SharedZombieMaterials,
    chestW: number,
    chestD: number
  ): void {
    switch (this.type) {
      case 'walker': {
        // Torn jacket collar & ragged lapel
        const collar = new THREE.Mesh(
          new THREE.BoxGeometry(0.39, 0.08, 0.25),
          mats.darkPants
        );
        collar.position.set(0, 0.44, 0);
        this.torsoGroup.add(collar);
        break;
      }

      case 'runner': {
        // Glowing red bio-veins across shoulders & spine
        for (const sx of [-0.14, 0.14]) {
          const vein = new THREE.Mesh(
            new THREE.BoxGeometry(0.035, 0.34, 0.035),
            mats.redEyeGlow
          );
          vein.position.set(sx, 0.26, 0.12);
          vein.rotation.z = sx * 0.4;
          this.torsoGroup.add(vein);
        }
        break;
      }

      case 'tank': {
        // Heavy riot shoulder pauldrons + chest riot armor plate + cracked helmet
        const chestPlate = new THREE.Mesh(
          new THREE.BoxGeometry(chestW + 0.06, 0.34, chestD + 0.06),
          mats.riotArmor
        );
        chestPlate.position.set(0, 0.28, 0.01);
        this.torsoGroup.add(chestPlate);

        for (const side of [-1, 1]) {
          const pauldron = new THREE.Mesh(
            new THREE.BoxGeometry(0.22, 0.2, 0.28),
            mats.riotArmor
          );
          pauldron.position.set(side * (chestW * 0.5 + 0.1), 0.44, 0);
          this.torsoGroup.add(pauldron);
        }

        const riotHelm = new THREE.Mesh(
          new THREE.BoxGeometry(0.27, 0.15, 0.27),
          mats.riotArmor
        );
        riotHelm.position.set(0, 0.21, 0);
        this.headGroup.add(riotHelm);
        break;
      }

      case 'exploder': {
        // Clone emissive material per Exploder instance so proximity pulse intensity scales independently!
        this.pulseMaterial = mats.pustuleOrange.clone();
        const pustuleSpecs: Array<[number, number, number, number]> = [
          [0, 0.28, -0.18, 0.15],
          [0.14, 0.36, -0.15, 0.11],
          [-0.13, 0.19, -0.15, 0.12],
          [0.09, 0.26, 0.16, 0.11],
          [-0.11, 0.34, 0.14, 0.095],
          [0, 0.14, 0.17, 0.105],
        ];
        for (const [px, py, pz, r] of pustuleSpecs) {
          const sac = new THREE.Mesh(
            new THREE.SphereGeometry(r, 10, 8),
            this.pulseMaterial
          );
          sac.position.set(px, py, pz);
          this.torsoGroup.add(sac);
          this.pulsingNodes.push(sac);
        }
        break;
      }

      case 'mutant': {
        // Dorsal chitin spikes + glowing toxic mandible sacs
        for (let i = 0; i < 4; i++) {
          const spike = new THREE.Mesh(
            new THREE.ConeGeometry(0.048, 0.24 + i * 0.03, 6),
            mats.chitinSpike
          );
          spike.position.set(0, 0.14 + i * 0.1, -0.16);
          spike.rotation.x = -0.78;
          this.torsoGroup.add(spike);
        }
        for (const side of [-1, 1]) {
          const shoulderHorn = new THREE.Mesh(
            new THREE.ConeGeometry(0.05, 0.26, 6),
            mats.chitinSpike
          );
          shoulderHorn.position.set(side * 0.24, 0.52, -0.02);
          shoulderHorn.rotation.z = -side * 0.45;
          this.torsoGroup.add(shoulderHorn);

          const toxicSac = new THREE.Mesh(
            new THREE.SphereGeometry(0.055, 8, 6),
            mats.acidGreenGlow
          );
          toxicSac.position.set(side * 0.1, 0.07, 0.11);
          this.headGroup.add(toxicSac);
        }
        break;
      }

      case 'boss_warden': {
        // Towering Riot Warden: double riot pauldrons, glowing chest breach core, horned tactical riot helm, rebar maul fist
        const armor = new THREE.Mesh(
          new THREE.BoxGeometry(chestW + 0.08, 0.38, chestD + 0.07),
          mats.riotArmor
        );
        armor.position.set(0, 0.27, 0);
        this.torsoGroup.add(armor);

        const core = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 10, 8),
          mats.hiveCoreCrimson
        );
        core.position.set(0, 0.27, chestD * 0.5 + 0.04);
        this.torsoGroup.add(core);
        this.pulsingNodes.push(core);

        for (const side of [-1, 1]) {
          const shieldShoulder = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 0.26, 0.32),
            mats.riotArmor
          );
          shieldShoulder.position.set(side * 0.36, 0.45, 0);
          this.torsoGroup.add(shieldShoulder);
        }

        const visor = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.06, 0.04),
          mats.hiveCoreCrimson
        );
        visor.position.set(0, 0.15, 0.13);
        this.headGroup.add(visor);

        const maulClub = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.42, 0.18),
          mats.riotArmor
        );
        maulClub.position.set(0, -0.78, 0.08);
        this.rightArm.add(maulClub);
        break;
      }

      case 'boss_colossus': {
        // Siegebreaker Colossus: massive asymmetric bone-iron plates + blazing molten chest core + oversized crusher forearms
        const moltenCore = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 12, 10),
          mats.pustuleOrange
        );
        moltenCore.position.set(0, 0.26, chestD * 0.5 + 0.03);
        this.torsoGroup.add(moltenCore);
        this.pulsingNodes.push(moltenCore);

        for (let i = -1; i <= 1; i++) {
          const dorsalRidge = new THREE.Mesh(
            new THREE.ConeGeometry(0.08, 0.36, 6),
            mats.chitinSpike
          );
          dorsalRidge.position.set(i * 0.14, 0.52, -0.14);
          dorsalRidge.rotation.x = -0.45;
          this.torsoGroup.add(dorsalRidge);
        }

        for (const arm of [this.leftArm, this.rightArm]) {
          const crusher = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 0.34, 0.26),
            mats.riotArmor
          );
          crusher.position.set(0, -0.56, 0.03);
          arm.add(crusher);
        }
        break;
      }

      case 'boss_matriarch': {
        // Brood Matriarch: swept crown horns + bioluminescent green brood sacs + whip tendrils
        for (const side of [-1, 1]) {
          const crownHorn = new THREE.Mesh(
            new THREE.ConeGeometry(0.055, 0.38, 7),
            mats.chitinSpike
          );
          crownHorn.position.set(side * 0.12, 0.34, -0.02);
          crownHorn.rotation.z = -side * 0.42;
          crownHorn.rotation.x = -0.2;
          this.headGroup.add(crownHorn);

          const broodSac = new THREE.Mesh(
            new THREE.SphereGeometry(0.15, 10, 8),
            mats.acidGreenGlow
          );
          broodSac.position.set(side * 0.18, 0.34, -0.17);
          this.torsoGroup.add(broodSac);
          this.pulsingNodes.push(broodSac);
        }

        const chestCore = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 10, 8),
          mats.acidGreenGlow
        );
        chestCore.position.set(0, 0.26, 0.15);
        this.torsoGroup.add(chestCore);
        this.pulsingNodes.push(chestCore);
        break;
      }

      case 'boss_zero': {
        // Subject Zero — Hive Apex: grand triple-horn crown, split armor plates revealing blazing Hive Core, dorsal tendrils
        const apexCore = new THREE.Mesh(
          new THREE.SphereGeometry(0.155, 12, 10),
          mats.hiveCoreCrimson
        );
        apexCore.position.set(0, 0.27, chestD * 0.5 + 0.04);
        this.torsoGroup.add(apexCore);
        this.pulsingNodes.push(apexCore);

        for (const side of [-1, 1]) {
          const ribPlate = new THREE.Mesh(
            new THREE.BoxGeometry(0.16, 0.38, 0.28),
            mats.chitinSpike
          );
          ribPlate.position.set(side * 0.21, 0.27, 0.02);
          ribPlate.rotation.z = side * 0.14;
          this.torsoGroup.add(ribPlate);

          const grandHorn = new THREE.Mesh(
            new THREE.ConeGeometry(0.06, 0.44, 7),
            mats.chitinSpike
          );
          grandHorn.position.set(side * 0.13, 0.36, 0.02);
          grandHorn.rotation.z = -side * 0.52;
          grandHorn.rotation.x = 0.22;
          this.headGroup.add(grandHorn);

          const dorsalTendril = new THREE.Mesh(
            new THREE.ConeGeometry(0.055, 0.52, 6),
            mats.hiveCoreCrimson
          );
          dorsalTendril.position.set(side * 0.22, 0.54, -0.18);
          dorsalTendril.rotation.x = -0.62;
          dorsalTendril.rotation.z = -side * 0.35;
          this.torsoGroup.add(dorsalTendril);
        }
        break;
      }
    }
  }

  public reset(): void {
    this.ensureModelLoaded();
    this.scaleGroup.rotation.set(0, 0, 0);
    this.scaleGroup.position.set(0, 0, 0);
    this.visualElevation = 0;
    if (this.glbGroup) {
      this.glbGroup.position.set(0, 0, 0);
      this.glbGroup.rotation.set(0, 0, 0);
    }
    if (this.dragonFireCone) this.dragonFireCone.visible = false;
    if (this.dragonFireLight) this.dragonFireLight.intensity = 0;
    if (this.mixamo) {
      this.mixamoClip = null;
      this.playMixamoClip('idle');
    }
    this.hipsGroup.position.set(0, 0.9, 0);
    this.hipsGroup.rotation.set(0, 0, 0);
    this.torsoGroup.rotation.set(0, 0, 0);
    this.headGroup.rotation.set(0, 0, 0);
    this.leftArm.rotation.set(0, 0, 0);
    this.rightArm.rotation.set(0, 0, 0);
    this.leftLeg.rotation.set(0, 0, 0);
    this.rightLeg.rotation.set(0, 0, 0);
    if (this.pulseMaterial) {
      this.pulseMaterial.emissiveIntensity = 2.2;
    }
  }

  public updateAnimation(params: ZombieRigAnimParams): void {
    const dt = Math.min(0.1, Math.max(0.0001, params.dt));
    this.clock += dt;

    // Brief death collapse before returning to pool
    if (params.deathProgress && params.deathProgress > 0) {
      const t = Math.min(1, params.deathProgress);
      this.visualElevation = THREE.MathUtils.lerp(this.visualElevation, 0, t);
      this.scaleGroup.position.y = this.visualElevation;
      if (this.glbGroup) {
        this.glbGroup.rotation.x = THREE.MathUtils.lerp(0, 1.25, t);
      }
      if (this.mixamo) {
        this.playMixamoClip('death');
        this.mixamo.mixer.update(dt * 1.4);
      }
      if (this.dragonFireCone) this.dragonFireCone.visible = false;
      if (this.dragonFireLight) this.dragonFireLight.intensity = 0;
      this.hipsGroup.position.y = THREE.MathUtils.lerp(0.9, 0.22, t);
      this.hipsGroup.rotation.x = THREE.MathUtils.lerp(0, 1.38, t);
      return;
    }

    // Real Mixamo skeletal zombie animations (idle, walk, run, attack, death)
    if (this.mixamo) {
      const speed = THREE.MathUtils.clamp(params.speedNormalized, 0, 1.5);
      const windup = params.telegraphWindup ?? 0;
      const isFastType = this.type === 'runner' || this.type === 'mutant';

      if (params.attackProgress > 0.04 || windup > 0.05) {
        this.playMixamoClip('attack');
        this.mixamo.mixer.update(dt * 1.15);
      } else if (speed > 0.08) {
        if (isFastType || speed > 1.05) {
          this.playMixamoClip('run');
          this.mixamo.mixer.update(dt * Math.max(0.95, speed * 1.25));
        } else {
          // zombie_walk.fbx is a 4.0s slow stride; speed up timeScale so feet match ground speed (no ice-skating)
          this.playMixamoClip('walk');
          const walkRate = this.type === 'tank' ? Math.max(1.25, speed * 1.75) : Math.max(1.65, speed * 2.35);
          this.mixamo.mixer.update(dt * walkRate);
        }
      } else {
        this.playMixamoClip('idle');
        this.mixamo.mixer.update(dt);
      }
      return;
    }

    // Real GLB Boss animation & flight/dive/fire-breath/landing cycle
    if (this.glbGroup) {
      const speed = THREE.MathUtils.clamp(params.speedNormalized, 0, 1.5);
      if (this.type === 'boss_zero') {
        // 16s Inferno Dragon phase cycle: 0..6s FLY, 6..8.5s DIVE, 8.5..16s LAND & FIRE BREATH
        const phase = this.clock % 16;
        let targetY = 0;
        let pitchX = 0;
        let breathingFire = false;
        if (phase < 6.0) {
          targetY = 4.6 + Math.sin(this.clock * 2.2) * 0.55;
          pitchX = 0.08;
          breathingFire = phase > 2.2 && phase < 4.8;
          this.playGlbClip('flying');
        } else if (phase < 8.5) {
          const u = (phase - 6.0) / 2.5;
          targetY = THREE.MathUtils.lerp(4.6, 0.1, u * u);
          pitchX = 0.42 * (1 - u * 0.6);
          breathingFire = true;
          this.playGlbClip('flying');
        } else {
          targetY = 0;
          pitchX = 0;
          breathingFire = (phase > 10.0 && phase < 12.6) || params.attackProgress > 0.1;
          this.playGlbClip(speed > 0.2 ? 'running' : 'idle');
        }
        this.visualElevation = THREE.MathUtils.lerp(
          this.visualElevation,
          targetY,
          1 - Math.exp(-5 * dt),
        );
        this.scaleGroup.position.y = this.visualElevation;
        this.glbGroup.rotation.x = THREE.MathUtils.lerp(
          this.glbGroup.rotation.x,
          pitchX,
          1 - Math.exp(-6 * dt),
        );
        if (this.dragonFireCone && this.dragonFireLight) {
          this.dragonFireCone.visible = breathingFire;
          if (breathingFire) {
            const flick = 0.85 + Math.sin(this.clock * 32) * 0.25;
            this.dragonFireCone.scale.set(flick, flick, 0.9 + Math.cos(this.clock * 24) * 0.2);
            this.dragonFireLight.intensity = 6.5 * flick;
          } else {
            this.dragonFireLight.intensity = 0;
          }
        }
        this.glbMixer?.update(dt);
        return;
      } else if (this.type === 'boss_colossus') {
        this.visualElevation = 0;
        this.scaleGroup.position.y = 0;
        this.locoPhase += dt * 6.5 * (0.25 + 0.75 * speed);
        const windup = params.telegraphWindup ?? 0;
        this.glbGroup.position.y = Math.abs(Math.sin(this.locoPhase)) * 0.12 * Math.min(1, speed);
        this.glbGroup.rotation.z = Math.sin(this.locoPhase) * 0.05 * Math.min(1, speed);
        this.glbGroup.rotation.x =
          -windup * 0.24 + (params.attackProgress > 0.01 ? Math.sin(params.attackProgress * Math.PI) * 0.35 : 0);
        return;
      }
    }

    const speed = THREE.MathUtils.clamp(params.speedNormalized, 0, 1.5);
    const cadence =
      this.type === 'runner'
        ? 15.5
        : this.type === 'mutant'
          ? 12.5
          : this.type === 'tank' || this.spec.isBoss
            ? 6.8
            : 7.6;

    this.locoPhase += dt * cadence * (0.25 + 0.75 * speed);

    const strideAmp =
      (this.type === 'runner' ? 0.85 : this.spec.isBoss ? 0.46 : 0.55) *
      Math.min(1.15, speed);
    const lSwing = Math.sin(this.locoPhase) * strideAmp;
    const rSwing = Math.sin(this.locoPhase + Math.PI) * strideAmp;

    this.leftLeg.rotation.x = -lSwing;
    this.rightLeg.rotation.x = -rSwing;

    // Shambling lateral limp on walkers; aggressive forward crouch on runners/mutants
    const shambleTilt =
      this.type === 'walker'
        ? Math.sin(this.locoPhase) * 0.11 + 0.07
        : Math.sin(this.locoPhase) * 0.04;
    const forwardHunch =
      this.type === 'runner'
        ? 0.36
        : this.type === 'mutant'
          ? 0.28
          : this.type === 'walker'
            ? 0.16
            : 0.1;

    const hitJolt = params.hitFlash * 0.28;
    const windup = params.telegraphWindup ?? 0;

    this.hipsGroup.position.y =
      0.9 + Math.abs(Math.cos(this.locoPhase)) * 0.04 * Math.min(1, speed);
    this.torsoGroup.rotation.x = forwardHunch - hitJolt - windup * 0.38;
    this.torsoGroup.rotation.z = shambleTilt;
    this.headGroup.rotation.x = -forwardHunch * 0.45 + Math.sin(this.clock * 3.1) * 0.06;

    // Arms reach forward shambling, raise high during boss ground-slam windup, and swipe down on attack!
    if (windup > 0.01) {
      const raise = Math.sin(windup * Math.PI * 0.5);
      this.leftArm.rotation.set(-2.55 * raise, 0, -0.25 * raise);
      this.rightArm.rotation.set(-2.55 * raise, 0, 0.25 * raise);
    } else if (params.attackProgress > 0.01) {
      const swing = Math.sin(params.attackProgress * Math.PI);
      this.leftArm.rotation.set(-1.35 + swing * 1.1, 0.15, -0.1);
      this.rightArm.rotation.set(-1.65 + swing * 1.45, -0.15, 0.1);
    } else {
      const armReach = this.type === 'runner' ? -1.05 : -1.25;
      const armSway = Math.sin(this.locoPhase) * 0.24 * Math.min(1, speed);
      this.leftArm.rotation.set(armReach + armSway, 0.08, -0.06);
      this.rightArm.rotation.set(armReach - armSway, -0.08, 0.06);
    }

    // Bioluminescent pustule / boss hive-core pulsing
    if (this.pulsingNodes.length > 0) {
      const prox = THREE.MathUtils.clamp(params.exploderProximity ?? 0, 0, 1);
      const pulseFreq = 3.5 + prox * 18.0;
      const wave = 0.5 + 0.5 * Math.sin(this.clock * pulseFreq);
      const scaleBoost = 1 + wave * (0.1 + prox * 0.24);
      for (let i = 0; i < this.pulsingNodes.length; i++) {
        this.pulsingNodes[i].scale.setScalar(scaleBoost);
      }
      if (this.pulseMaterial) {
        this.pulseMaterial.emissiveIntensity = 1.8 + wave * (1.4 + prox * 3.5);
      }
    }
  }
}
