import * as THREE from 'three';
import type { WeaponId, WeaponUpgradeLevels } from '../types/contracts';

export interface WeaponDefinition {
  id: WeaponId;
  name: string;
  shortName: string;
  category: string;
  description: string;
  slot: 1 | 2 | 3 | 4 | 5;
  unlockCost: number;
  requiredLevel: number;
  automatic: boolean;
  /** Base damage per pellet / projectile */
  baseDamage: number;
  /** Shots per minute */
  fireRateRpm: number;
  /** Base magazine capacity */
  magSize: number;
  /** Starting reserve ammo on run start */
  startingReserve: number;
  /** Maximum reserve ammo carried */
  maxReserve: number;
  /** True for M9 backup sidearm so player can never soft-lock out of ammo */
  infiniteReserve: boolean;
  /** Uses heavy_ammo pickups instead of standard ammo pickups */
  usesHeavyAmmo: boolean;
  /** Reload duration in seconds */
  reloadDurationSec: number;
  /** Projectiles per shot (8 for M870 Combat Shotgun, 1 for others) */
  pellets: number;
  /** Max targets a single ray can pierce through (3 for SR-50 Marksman) */
  pierceCount: number;
  /** Explosive radial damage radius in meters (3.8m for XM-90 Rotary Cannon) */
  splashRadius: number;
  /** Headshot / weakpoint damage multiplier */
  headshotMultiplier: number;
  /** Effective max range in meters */
  range: number;
  /** Hip-fire cone spread in radians */
  hipSpreadRad: number;
  /** ADS cone spread in radians */
  adsSpreadRad: number;
  /** Per-shot bloom added to dynamic crosshair spread */
  recoilBloom: number;
  /** Camera vertical pitch kick in radians */
  recoilPitchRad: number;
  /** Camera horizontal random yaw kick range in radians */
  recoilYawRad: number;
  /** Camera trauma added on shot */
  cameraTrauma: number;
  /** Knockback impulse applied to hit enemies in meters/sec */
  knockback: number;
  /** Target camera FOV while aiming down sights */
  adsFov: number;
  /** Ammo granted per standard/heavy pickup */
  pickupAmmoGrant: number;
  /** Base cost of Tier 1 stat upgrade */
  baseUpgradeCost: number;
  /** Muzzle flash & tracer tint hex */
  muzzleColorHex: number;
}

export interface ComputedWeaponStats {
  damage: number;
  fireRateRpm: number;
  fireIntervalSec: number;
  reloadDurationSec: number;
  magSize: number;
  maxReserve: number;
}

export const MAX_WEAPON_UPGRADE_TIER = 5;

export const WEAPON_DEFINITIONS: Record<WeaponId, WeaponDefinition> = {
  pistol: {
    id: 'pistol',
    name: 'M9 Tactical',
    shortName: 'M9 Pistol',
    category: 'Sidearm',
    description:
      'Reliable military 9mm sidearm with fast 1.3s reload, crisp 2.0x headshot multiplier, and unlimited reserve magazines.',
    slot: 1,
    unlockCost: 0,
    requiredLevel: 1,
    automatic: false,
    baseDamage: 28,
    fireRateRpm: 340,
    magSize: 15,
    startingReserve: 999,
    maxReserve: 999,
    infiniteReserve: true,
    usesHeavyAmmo: false,
    reloadDurationSec: 1.3,
    pellets: 1,
    pierceCount: 1,
    splashRadius: 0,
    headshotMultiplier: 2.0,
    range: 75,
    hipSpreadRad: 0.016,
    adsSpreadRad: 0.004,
    recoilBloom: 0.012,
    recoilPitchRad: 0.018,
    recoilYawRad: 0.006,
    cameraTrauma: 0.08,
    knockback: 1.1,
    adsFov: 48,
    pickupAmmoGrant: 45,
    baseUpgradeCost: 120,
    muzzleColorHex: 0xffc068,
  },
  rifle: {
    id: 'rifle',
    name: 'MK-18 Assault Rifle',
    shortName: 'MK-18 Rifle',
    category: 'Assault Rifle',
    description:
      '680 RPM tactical carbine fitted with holographic optic. Balanced sustained DPS against mixed hordes.',
    slot: 2,
    unlockCost: 450,
    requiredLevel: 1,
    automatic: true,
    baseDamage: 24,
    fireRateRpm: 680,
    magSize: 30,
    startingReserve: 180,
    maxReserve: 270,
    infiniteReserve: false,
    usesHeavyAmmo: false,
    reloadDurationSec: 1.85,
    pellets: 1,
    pierceCount: 1,
    splashRadius: 0,
    headshotMultiplier: 1.9,
    range: 95,
    hipSpreadRad: 0.024,
    adsSpreadRad: 0.006,
    recoilBloom: 0.009,
    recoilPitchRad: 0.014,
    recoilYawRad: 0.007,
    cameraTrauma: 0.07,
    knockback: 1.25,
    adsFov: 46,
    pickupAmmoGrant: 60,
    baseUpgradeCost: 180,
    muzzleColorHex: 0xffb347,
  },
  shotgun: {
    id: 'shotgun',
    name: 'M870 Combat Shotgun',
    shortName: 'M870 Shotgun',
    category: 'Shotgun',
    description:
      '12-gauge pump combat shotgun firing 8 buckshot pellets per blast with heavy close-quarters stagger knockback.',
    slot: 3,
    unlockCost: 750,
    requiredLevel: 2,
    automatic: false,
    baseDamage: 18, // 18 * 8 = 144 base point-blank blast
    fireRateRpm: 88,
    magSize: 8,
    startingReserve: 48,
    maxReserve: 72,
    infiniteReserve: false,
    usesHeavyAmmo: false,
    reloadDurationSec: 2.15,
    pellets: 8,
    pierceCount: 1,
    splashRadius: 0,
    headshotMultiplier: 1.55,
    range: 36,
    hipSpreadRad: 0.078,
    adsSpreadRad: 0.052,
    recoilBloom: 0.036,
    recoilPitchRad: 0.048,
    recoilYawRad: 0.016,
    cameraTrauma: 0.22,
    knockback: 4.8,
    adsFov: 48,
    pickupAmmoGrant: 16,
    baseUpgradeCost: 220,
    muzzleColorHex: 0xff9838,
  },
  sniper: {
    id: 'sniper',
    name: 'SR-50 Marksman',
    shortName: 'SR-50 Sniper',
    category: 'Sniper Rifle',
    description:
      'Anti-materiel precision rifle piercing up to 3 lined-up infected with devastating 3.0x weakpoint damage and 30° magnified scope.',
    slot: 4,
    unlockCost: 1200,
    requiredLevel: 3,
    automatic: false,
    baseDamage: 145,
    fireRateRpm: 54,
    magSize: 5,
    startingReserve: 30,
    maxReserve: 50,
    infiniteReserve: false,
    usesHeavyAmmo: false,
    reloadDurationSec: 2.4,
    pellets: 1,
    pierceCount: 3,
    splashRadius: 0,
    headshotMultiplier: 3.0,
    range: 160,
    hipSpreadRad: 0.048,
    adsSpreadRad: 0.0008,
    recoilBloom: 0.042,
    recoilPitchRad: 0.058,
    recoilYawRad: 0.012,
    cameraTrauma: 0.26,
    knockback: 5.5,
    adsFov: 30,
    pickupAmmoGrant: 10,
    baseUpgradeCost: 280,
    muzzleColorHex: 0xffe29a,
  },
  heavy: {
    id: 'heavy',
    name: 'XM-90 Rotary Cannon',
    shortName: 'XM-90 Heavy',
    category: 'Heavy Weapon',
    description:
      'Experimental multi-barrel rotary plasma-explosive cannon dealing radial splash damage across clustered swarms.',
    slot: 5,
    unlockCost: 1900,
    requiredLevel: 4,
    automatic: true,
    baseDamage: 62,
    fireRateRpm: 420,
    magSize: 36,
    startingReserve: 72,
    maxReserve: 144,
    infiniteReserve: false,
    usesHeavyAmmo: true,
    reloadDurationSec: 2.9,
    pellets: 1,
    pierceCount: 1,
    splashRadius: 3.8,
    headshotMultiplier: 1.4,
    range: 105,
    hipSpreadRad: 0.032,
    adsSpreadRad: 0.015,
    recoilBloom: 0.015,
    recoilPitchRad: 0.022,
    recoilYawRad: 0.011,
    cameraTrauma: 0.16,
    knockback: 3.6,
    adsFov: 46,
    pickupAmmoGrant: 36,
    baseUpgradeCost: 350,
    muzzleColorHex: 0x4deeea,
  },
};

export const WEAPON_SLOT_ORDER: readonly WeaponId[] = [
  'pistol',
  'rifle',
  'shotgun',
  'sniper',
  'heavy',
] as const;

function clampTier(level: number | undefined): number {
  if (typeof level !== 'number' || !Number.isFinite(level)) return 0;
  return Math.max(0, Math.min(MAX_WEAPON_UPGRADE_TIER, Math.floor(level)));
}

/**
 * Computes effective combat stats for a weapon given 0..5 tier upgrades.
 */
export function computeUpgradedWeaponStats(
  weaponId: WeaponId,
  upgrades?: Partial<WeaponUpgradeLevels>
): ComputedWeaponStats {
  const def = WEAPON_DEFINITIONS[weaponId];
  const dmgLvl = clampTier(upgrades?.damage);
  const rofLvl = clampTier(upgrades?.fireRate);
  const rldLvl = clampTier(upgrades?.reloadSpeed);
  const magLvl = clampTier(upgrades?.magSize);

  const damage = Number((def.baseDamage * (1 + dmgLvl * 0.16)).toFixed(2));
  const fireRateRpm = Number((def.fireRateRpm * (1 + rofLvl * 0.1)).toFixed(2));
  const fireIntervalSec = 60 / fireRateRpm;
  const reloadDurationSec = Number(
    (def.reloadDurationSec / (1 + rldLvl * 0.12)).toFixed(3)
  );
  // Guarantee strictly increasing magazine capacity for every tier even on 5-round sniper mags
  const magSize =
    magLvl === 0
      ? def.magSize
      : Math.max(
          def.magSize + magLvl,
          Math.round(def.magSize * (1 + magLvl * 0.16))
        );
  const maxReserve = def.infiniteReserve
    ? def.maxReserve
    : Math.round(def.maxReserve * (1 + magLvl * 0.12));

  return {
    damage,
    fireRateRpm,
    fireIntervalSec,
    reloadDurationSec,
    magSize,
    maxReserve,
  };
}

export interface WeaponMeshRig {
  root: THREE.Group;
  muzzleAnchor: THREE.Object3D;
  magazinePart?: THREE.Object3D;
  rotaryCluster?: THREE.Object3D;
}

// Shared low-overhead tactical PBR weapon materials
let sharedWeaponMaterials: {
  gunmetal: THREE.MeshStandardMaterial;
  darkPolymer: THREE.MeshStandardMaterial;
  chromeBarrel: THREE.MeshStandardMaterial;
  woodOrTan: THREE.MeshStandardMaterial;
  opticGlowRed: THREE.MeshStandardMaterial;
  plasmaGlowCyan: THREE.MeshStandardMaterial;
  brassAccent: THREE.MeshStandardMaterial;
} | null = null;

function getWeaponMaterials() {
  if (!sharedWeaponMaterials) {
    sharedWeaponMaterials = {
      gunmetal: new THREE.MeshStandardMaterial({
        color: 0x2a2f37,
        metalness: 0.78,
        roughness: 0.34,
      }),
      darkPolymer: new THREE.MeshStandardMaterial({
        color: 0x16191e,
        metalness: 0.2,
        roughness: 0.72,
      }),
      chromeBarrel: new THREE.MeshStandardMaterial({
        color: 0x525a66,
        metalness: 0.88,
        roughness: 0.24,
      }),
      woodOrTan: new THREE.MeshStandardMaterial({
        color: 0x4c3f32,
        metalness: 0.15,
        roughness: 0.76,
      }),
      opticGlowRed: new THREE.MeshStandardMaterial({
        color: 0xff3b3b,
        emissive: 0xe03131,
        emissiveIntensity: 1.8,
        roughness: 0.2,
      }),
      plasmaGlowCyan: new THREE.MeshStandardMaterial({
        color: 0x72f7ff,
        emissive: 0x22d3ee,
        emissiveIntensity: 2.2,
        roughness: 0.18,
      }),
      brassAccent: new THREE.MeshStandardMaterial({
        color: 0xb08946,
        metalness: 0.82,
        roughness: 0.32,
      }),
    };
  }
  return sharedWeaponMaterials;
}

/**
 * Builds a distinct multi-part 3D mesh for each of the 5 tactical weapons.
 * Local forward axis is +Z so right-hand attachment aligns naturally with character forward (+Z).
 */
export function buildWeaponMesh(weaponId: WeaponId): WeaponMeshRig {
  const mats = getWeaponMaterials();
  const root = new THREE.Group();
  root.name = `weapon_${weaponId}`;
  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.name = 'muzzle_anchor';

  let magazinePart: THREE.Object3D | undefined;
  let rotaryCluster: THREE.Object3D | undefined;

  switch (weaponId) {
    case 'pistol': {
      // M9 Tactical: pistol grip, upper slide, protruding barrel, tritium iron sights, tactical under-barrel light
      const grip = new THREE.Mesh(
        new THREE.BoxGeometry(0.042, 0.12, 0.055),
        mats.darkPolymer
      );
      grip.position.set(0, -0.04, -0.01);
      grip.rotation.x = -0.22;
      root.add(grip);

      const slide = new THREE.Mesh(
        new THREE.BoxGeometry(0.046, 0.048, 0.21),
        mats.gunmetal
      );
      slide.position.set(0, 0.032, 0.065);
      root.add(slide);

      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.011, 0.06, 8),
        mats.chromeBarrel
      );
      barrel.rotation.x = Math.PI * 0.5;
      barrel.position.set(0, 0.034, 0.185);
      root.add(barrel);

      const tacLight = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.024, 0.075),
        mats.darkPolymer
      );
      tacLight.position.set(0, 0.002, 0.115);
      root.add(tacLight);

      const rearSight = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.012, 0.014),
        mats.opticGlowRed
      );
      rearSight.position.set(0, 0.06, -0.02);
      root.add(rearSight);

      const mag = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.11, 0.042),
        mats.chromeBarrel
      );
      mag.position.set(0, -0.048, -0.012);
      mag.rotation.x = -0.22;
      root.add(mag);
      magazinePart = mag;

      muzzleAnchor.position.set(0, 0.034, 0.22);
      root.add(muzzleAnchor);
      break;
    }

    case 'rifle': {
      // MK-18 Assault Rifle: buttstock, upper/lower receiver, quad-rail handguard, holo sight, foregrip, STANAG mag
      const stock = new THREE.Mesh(
        new THREE.BoxGeometry(0.052, 0.105, 0.22),
        mats.darkPolymer
      );
      stock.position.set(0, 0.01, -0.2);
      root.add(stock);

      const receiver = new THREE.Mesh(
        new THREE.BoxGeometry(0.058, 0.088, 0.26),
        mats.gunmetal
      );
      receiver.position.set(0, 0.025, 0.03);
      root.add(receiver);

      const grip = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.115, 0.05),
        mats.darkPolymer
      );
      grip.position.set(0, -0.055, -0.02);
      grip.rotation.x = -0.26;
      root.add(grip);

      const handguard = new THREE.Mesh(
        new THREE.BoxGeometry(0.054, 0.068, 0.26),
        mats.darkPolymer
      );
      handguard.position.set(0, 0.032, 0.28);
      root.add(handguard);

      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.013, 0.014, 0.22, 10),
        mats.chromeBarrel
      );
      barrel.rotation.x = Math.PI * 0.5;
      barrel.position.set(0, 0.034, 0.49);
      root.add(barrel);

      const suppressorTip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.08, 10),
        mats.gunmetal
      );
      suppressorTip.rotation.x = Math.PI * 0.5;
      suppressorTip.position.set(0, 0.034, 0.6);
      root.add(suppressorTip);

      // Holographic sight housing + glowing reticle lens
      const holoHousing = new THREE.Mesh(
        new THREE.BoxGeometry(0.048, 0.052, 0.085),
        mats.gunmetal
      );
      holoHousing.position.set(0, 0.095, 0.06);
      root.add(holoHousing);

      const holoLens = new THREE.Mesh(
        new THREE.BoxGeometry(0.028, 0.026, 0.01),
        mats.opticGlowRed
      );
      holoLens.position.set(0, 0.096, 0.02);
      root.add(holoLens);

      const foregrip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.018, 0.09, 8),
        mats.darkPolymer
      );
      foregrip.position.set(0, -0.038, 0.28);
      root.add(foregrip);

      const mag = new THREE.Mesh(
        new THREE.BoxGeometry(0.036, 0.165, 0.068),
        mats.gunmetal
      );
      mag.position.set(0, -0.085, 0.11);
      mag.rotation.x = 0.18;
      root.add(mag);
      magazinePart = mag;

      muzzleAnchor.position.set(0, 0.034, 0.65);
      root.add(muzzleAnchor);
      break;
    }

    case 'shotgun': {
      // M870 Combat Shotgun: tactical stock, heavy receiver, long upper barrel + lower mag tube, ribbed pump slide, side shell rack
      const stock = new THREE.Mesh(
        new THREE.BoxGeometry(0.054, 0.11, 0.26),
        mats.woodOrTan
      );
      stock.position.set(0, -0.015, -0.21);
      stock.rotation.x = 0.12;
      root.add(stock);

      const receiver = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.085, 0.25),
        mats.gunmetal
      );
      receiver.position.set(0, 0.028, 0.03);
      root.add(receiver);

      const upperBarrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.019, 0.54, 10),
        mats.chromeBarrel
      );
      upperBarrel.rotation.x = Math.PI * 0.5;
      upperBarrel.position.set(0, 0.048, 0.42);
      root.add(upperBarrel);

      const lowerTube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.016, 0.48, 10),
        mats.gunmetal
      );
      lowerTube.rotation.x = Math.PI * 0.5;
      lowerTube.position.set(0, 0.012, 0.39);
      root.add(lowerTube);

      const pumpHandle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.19, 10),
        mats.woodOrTan
      );
      pumpHandle.rotation.x = Math.PI * 0.5;
      pumpHandle.position.set(0, 0.012, 0.32);
      root.add(pumpHandle);
      magazinePart = pumpHandle;

      // Side saddle 12g shells accent
      const shellRack = new THREE.Mesh(
        new THREE.BoxGeometry(0.014, 0.042, 0.11),
        mats.brassAccent
      );
      shellRack.position.set(0.036, 0.03, 0.04);
      root.add(shellRack);

      muzzleAnchor.position.set(0, 0.048, 0.71);
      root.add(muzzleAnchor);
      break;
    }

    case 'sniper': {
      // SR-50 Marksman: precision cheek-pad stock, long chassis, fluted bull barrel + dual-baffle muzzle brake, magnified scope, folded bipod
      const stock = new THREE.Mesh(
        new THREE.BoxGeometry(0.052, 0.115, 0.28),
        mats.darkPolymer
      );
      stock.position.set(0, 0.008, -0.24);
      root.add(stock);

      const chassis = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.085, 0.42),
        mats.woodOrTan
      );
      chassis.position.set(0, 0.024, 0.1);
      root.add(chassis);

      const longBarrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.018, 0.62, 10),
        mats.chromeBarrel
      );
      longBarrel.rotation.x = Math.PI * 0.5;
      longBarrel.position.set(0, 0.038, 0.6);
      root.add(longBarrel);

      const muzzleBrake = new THREE.Mesh(
        new THREE.BoxGeometry(0.042, 0.032, 0.095),
        mats.gunmetal
      );
      muzzleBrake.position.set(0, 0.038, 0.93);
      root.add(muzzleBrake);

      // Long variable zoom optic scope
      const scopeTube = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.02, 0.28, 12),
        mats.darkPolymer
      );
      scopeTube.rotation.x = Math.PI * 0.5;
      scopeTube.position.set(0, 0.105, 0.08);
      root.add(scopeTube);

      const scopeBell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.022, 0.07, 12),
        mats.gunmetal
      );
      scopeBell.rotation.x = Math.PI * 0.5;
      scopeBell.position.set(0, 0.105, 0.24);
      root.add(scopeBell);

      const scopeLens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 0.01, 10),
        mats.opticGlowRed
      );
      scopeLens.rotation.x = Math.PI * 0.5;
      scopeLens.position.set(0, 0.105, -0.062);
      root.add(scopeLens);

      const mag = new THREE.Mesh(
        new THREE.BoxGeometry(0.042, 0.12, 0.115),
        mats.gunmetal
      );
      mag.position.set(0, -0.062, 0.1);
      root.add(mag);
      magazinePart = mag;

      muzzleAnchor.position.set(0, 0.038, 0.99);
      root.add(muzzleAnchor);
      break;
    }

    case 'heavy': {
      // XM-90 Rotary Plasma Cannon: heavy armored housing, glowing cyan plasma core, 4-barrel rotary cluster, underslung ammo drum
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.115, 0.135, 0.36),
        mats.gunmetal
      );
      body.position.set(0, 0.015, 0.04);
      root.add(body);

      const rearHandle = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.11, 0.16),
        mats.darkPolymer
      );
      rearHandle.position.set(0, -0.01, -0.19);
      root.add(rearHandle);

      const topCarryBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.025, 0.22),
        mats.darkPolymer
      );
      topCarryBar.position.set(0, 0.105, 0.12);
      root.add(topCarryBar);

      const plasmaCore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.048, 0.16, 12),
        mats.plasmaGlowCyan
      );
      plasmaCore.rotation.x = Math.PI * 0.5;
      plasmaCore.position.set(0, 0.022, 0.16);
      root.add(plasmaCore);

      const cluster = new THREE.Group();
      cluster.position.set(0, 0.02, 0.45);
      const barrelOffsets: Array<[number, number]> = [
        [0.026, 0.026],
        [-0.026, 0.026],
        [0.026, -0.026],
        [-0.026, -0.026],
      ];
      for (const [bx, by] of barrelOffsets) {
        const b = new THREE.Mesh(
          new THREE.CylinderGeometry(0.013, 0.013, 0.46, 8),
          mats.chromeBarrel
        );
        b.rotation.x = Math.PI * 0.5;
        b.position.set(bx, by, 0);
        cluster.add(b);
      }
      const clampRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.052, 0.035, 12),
        mats.gunmetal
      );
      clampRing.rotation.x = Math.PI * 0.5;
      clampRing.position.set(0, 0, 0.16);
      cluster.add(clampRing);

      root.add(cluster);
      rotaryCluster = cluster;

      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.075, 0.14, 14),
        mats.darkPolymer
      );
      drum.rotation.z = Math.PI * 0.5;
      drum.position.set(0, -0.1, 0.07);
      root.add(drum);
      magazinePart = drum;

      muzzleAnchor.position.set(0, 0.02, 0.71);
      root.add(muzzleAnchor);
      break;
    }
  }

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return {
    root,
    muzzleAnchor,
    magazinePart,
    rotaryCluster,
  };
}
