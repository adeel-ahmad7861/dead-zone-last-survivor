import * as THREE from 'three';
import { PBRTextureForge } from '../graphics/PBRTextureForge';
import { BattleRoyaleExpansion } from './BattleRoyaleExpansion';

export interface EnvironmentRaycastHit {
  distance: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
}

export type MissionNodeType =
  | 'generator'
  | 'supply_crate'
  | 'bio_cyst'
  | 'radio_uplink';

export interface MissionNodeState {
  id: string;
  type: MissionNodeType;
  index: number;
  label: string;
  position: THREE.Vector3;
  interactRadius: number;
  hitRadius: number;
  visible: boolean;
  highlighted: boolean;
  completed: boolean;
  progress: number; // 0..1
  health: number;
  maxHealth: number;
}

export interface ExplosiveBarrelState {
  id: string;
  index: number;
  position: THREE.Vector3;
  radius: number;
  health: number;
  maxHealth: number;
  blastRadius: number;
  active: boolean;
  respawnTimer: number;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  blocksMovement: boolean;
  blocksRay: boolean;
}

interface CylinderCollider {
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
  blocksMovement: boolean;
  blocksRay: boolean;
}

interface BurningDrumVisual {
  light: THREE.PointLight;
  outerFlame: THREE.Mesh;
  innerFlame: THREE.Mesh;
  baseIntensity: number;
  phase: number;
}

interface MissionNodeVisual {
  state: MissionNodeState;
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  beaconMat: THREE.MeshStandardMaterial;
  animatedPart?: THREE.Object3D;
}

interface BarrelVisual {
  state: ExplosiveBarrelState;
  group: THREE.Group;
  colliderIndex: number;
}

/**
 * Handcrafted 3D Abandoned City Combat Arena — "QUARANTINE SECTOR 07" (~110m x 110m).
 * Includes multi-story ruined buildings, wet reflective asphalt avenues, sidewalks,
 * Military Checkpoints Alpha & Bravo, burned sedans, APC/Humvee wreck, overturned city bus
 * tactical choke point, abandoned ambulance with flashing red/blue emergency beacon,
 * flickering burning oil drums, Campaign interactive mission nodes, destructible/respawning
 * explosive red barrels, 12 perimeter breach spawn alleys, and zero-allocation collision/raycast APIs.
 */
export class AbandonedCityMap {
  public readonly scene: THREE.Scene;
  public readonly root: THREE.Group;
  public readonly forge: PBRTextureForge;

  /** Half-extent of the enclosed playable 250x250m Battle Royale arena. */
  public readonly halfExtent = 124;
  private expansion!: BattleRoyaleExpansion;

  private readonly boxColliders: BoxCollider[] = [];
  private readonly cylinderColliders: CylinderCollider[] = [];
  private readonly breachSpawnPoints: THREE.Vector3[] = [];
  private readonly validSpawnCandidates: number[] = [];

  private readonly burningDrums: BurningDrumVisual[] = [];
  private ambulanceRedLight!: THREE.PointLight;
  private ambulanceBlueLight!: THREE.PointLight;
  private ambulanceRedBulbMat!: THREE.MeshBasicMaterial;
  private ambulanceBlueBulbMat!: THREE.MeshBasicMaterial;
  private flickeringStreetLight: THREE.PointLight | null = null;
  private flickeringBulbMat: THREE.MeshBasicMaterial | null = null;

  private readonly missionNodes = new Map<string, MissionNodeVisual>();
  private readonly missionNodeList: MissionNodeVisual[] = [];
  private objectiveLight!: THREE.PointLight;

  private readonly barrels: BarrelVisual[] = [];
  private readonly barrelStates: ExplosiveBarrelState[] = [];

  private elapsedTime = 0;

  // Reusable zero-GC scratch objects for raycasts & collisions
  private readonly _rayHit: EnvironmentRaycastHit = {
    distance: 0,
    point: new THREE.Vector3(),
    normal: new THREE.Vector3(),
  };
  private readonly _normDir = new THREE.Vector3();
  private readonly _tmpNormal = new THREE.Vector3();
  private readonly _menuCamPos = new THREE.Vector3();
  private readonly _menuLookAt = new THREE.Vector3();

  constructor(scene: THREE.Scene, textureForge?: PBRTextureForge) {
    this.scene = scene;
    this.forge = textureForge ?? PBRTextureForge.getInstance();
    this.root = new THREE.Group();
    this.root.name = 'QuarantineSector07';
    this.scene.add(this.root);

    this.buildGroundAndStreets();
    this.buildPerimeterAndRuinedBlocks();
    this.buildBreachSpawnAlleys();
    this.buildCheckpointsAlphaAndBravo();
    this.buildDestroyedVehicles();
    this.buildStreetlampsAndSignage();
    this.buildBurningOilDrums();
    this.buildInteractiveMissionNodes();
    this.buildExplosiveBarrels();

    // 250x250m multi-biome Battle Royale expansion (Military Base, Forest, Bridge, Ruins, Enterable Buildings, Wrecked Cars)
    this.expansion = new BattleRoyaleExpansion(this.forge, {
      addSolidBox: (x, y, z, w, h, d, mat, bm, br) =>
        this.addSolidBox(x, y, z, w, h, d, mat, bm ?? true, br ?? true),
      addBoxColliderOnly: (x, y, z, w, h, d, bm, br) =>
        this.addBoxColliderOnly(x, y, z, w, h, d, bm, br),
      addCylinderCollider: (x, z, r, minY, maxY, bm, br) => {
        this.cylinderColliders.push({
          x,
          z,
          radius: r,
          minY,
          maxY,
          blocksMovement: bm ?? true,
          blocksRay: br ?? true,
        });
      },
      addSpawnPoint: (x, z) => {
        this.breachSpawnPoints.push(new THREE.Vector3(x, 0, z));
      },
    });
    this.root.add(this.expansion.group);
  }

  public setLowQualityMode(isLow: boolean): void {
    this.expansion?.setLowQuality(isLow);
  }

  public loadGameplayModels(): void {
    this.expansion?.loadWreckedCarVisuals();
  }

  // ---------------------------------------------------------------------------
  // 1. Streets, Wet Asphalt Crossroads, Sidewalks & Central Plaza
  // ---------------------------------------------------------------------------

  private buildGroundAndStreets(): void {
    // Base wet cracked asphalt ground plane (116m x 116m)
    const asphaltPlain = this.forge.getAsphaltMaterial(18, 18, false);
    const groundGeo = new THREE.PlaneGeometry(116, 116);
    groundGeo.rotateX(-Math.PI * 0.5);
    const ground = new THREE.Mesh(groundGeo, asphaltPlain);
    ground.receiveShadow = true;
    this.root.add(ground);

    // North-South & East-West marked arterial avenues (16m wide)
    const laneMatNS = this.forge.getAsphaltMaterial(1, 14, true);
    const roadNSGeo = new THREE.PlaneGeometry(15.5, 104);
    roadNSGeo.rotateX(-Math.PI * 0.5);
    const roadNS = new THREE.Mesh(roadNSGeo, laneMatNS);
    roadNS.position.y = 0.012;
    roadNS.receiveShadow = true;
    this.root.add(roadNS);

    const laneMatEW = this.forge.getAsphaltMaterial(1, 14, true);
    const roadEWGeo = new THREE.PlaneGeometry(15.5, 104);
    roadEWGeo.rotateX(-Math.PI * 0.5);
    roadEWGeo.rotateY(Math.PI * 0.5);
    const roadEW = new THREE.Mesh(roadEWGeo, laneMatEW);
    roadEW.position.y = 0.014;
    roadEW.receiveShadow = true;
    this.root.add(roadEW);

    // Central Quarantine Plaza octagon pavement apron (radius 13m, leaves center clear for combat)
    const sidewalkMat = this.forge.getSidewalkMaterial(8, 8);
    const plazaGeo = new THREE.CylinderGeometry(12.5, 12.8, 0.08, 8);
    const plaza = new THREE.Mesh(plazaGeo, sidewalkMat);
    plaza.position.set(0, 0.015, 0);
    plaza.receiveShadow = true;
    this.root.add(plaza);

    // Raised concrete sidewalks framing the 4 city quadrants (low height 0.14m -> walkable, non-blocking)
    const quadrantSigns: [number, number][] = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    const blockSidewalkMat = this.forge.getSidewalkMaterial(10, 10);
    const swGeo = new THREE.BoxGeometry(40, 0.14, 40);

    for (const [sx, sz] of quadrantSigns) {
      const sw = new THREE.Mesh(swGeo, blockSidewalkMat);
      sw.position.set(sx * 30.5, 0.07, sz * 30.5);
      sw.receiveShadow = true;
      this.root.add(sw);
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Ruined Multi-Story Buildings, Perimeter Walls, Broken Columns & Rubble
  // ---------------------------------------------------------------------------

  private buildPerimeterAndRuinedBlocks(): void {
    const facadeDim = this.forge.getBuildingFacadeMaterial(2, 3, 0.12);
    const facadeWarm = this.forge.getBuildingFacadeMaterial(2, 3, 0.25);
    const brickMat = this.forge.getBrickMaterial(4, 3);
    const concreteMat = this.forge.getWeatheredConcreteMaterial(3, 2);
    const hazardMat = this.forge.getHazardStripeMaterial(6, 1);

    // Outer Quarantine Containment Walls at +/- 52.5m (with recessed dark breach gates)
    const wallSegments: {
      x: number;
      z: number;
      w: number;
      h: number;
      d: number;
      mat: THREE.Material;
    }[] = [
      // Inner City Containment Ring (open 18m highway gates N/S/E/W into outer 250x250m biomes)
      // North inner ring
      { x: -30, z: -53, w: 42, h: 7.5, d: 3, mat: concreteMat },
      { x: 30, z: -53, w: 42, h: 7.5, d: 3, mat: concreteMat },
      // South inner ring
      { x: -30, z: 53, w: 42, h: 7.5, d: 3, mat: concreteMat },
      { x: 30, z: 53, w: 42, h: 7.5, d: 3, mat: concreteMat },
      // West inner ring
      { x: -53, z: -30, w: 3, h: 7.5, d: 42, mat: concreteMat },
      { x: -53, z: 30, w: 3, h: 7.5, d: 42, mat: concreteMat },
      // East inner ring
      { x: 53, z: -30, w: 3, h: 7.5, d: 42, mat: concreteMat },
      { x: 53, z: 30, w: 3, h: 7.5, d: 42, mat: concreteMat },
    ];

    for (const seg of wallSegments) {
      this.addSolidBox(seg.x, seg.h * 0.5, seg.z, seg.w, seg.h, seg.d, seg.mat, true, true);
      // Hazard stripe base trim facing inward
      if (seg.w > seg.d) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(seg.w, 0.55, 0.2), hazardMat);
        trim.position.set(seg.x, 0.35, seg.z + (seg.z < 0 ? seg.d * 0.52 : -seg.d * 0.52));
        this.root.add(trim);
      }
    }

    // 8 Multi-Story Ruined Urban Buildings framing the 4 city blocks while leaving tactical side-alleys!
    const buildings: {
      x: number;
      z: number;
      w: number;
      h: number;
      d: number;
      mat: THREE.Material;
      ruinCrown: boolean;
    }[] = [
      // NW Industrial & Office Towers
      { x: -25, z: -26, w: 17, h: 16.5, d: 15, mat: facadeDim, ruinCrown: true },
      { x: -39, z: -41, w: 16, h: 22.0, d: 14, mat: brickMat, ruinCrown: true },
      // NE Quarantine Hospital Annex
      { x: 25, z: -26, w: 17, h: 18.0, d: 15, mat: facadeWarm, ruinCrown: true },
      { x: 39, z: -40, w: 16, h: 24.0, d: 15, mat: facadeDim, ruinCrown: false },
      // SW Residential Tenement Ruins
      { x: -26, z: 26, w: 16, h: 15.0, d: 16, mat: brickMat, ruinCrown: true },
      { x: -40, z: 40, w: 15, h: 20.5, d: 15, mat: facadeDim, ruinCrown: false },
      // SE Metro Commercial Plaza Towers
      { x: 26, z: 26, w: 16, h: 17.5, d: 16, mat: facadeWarm, ruinCrown: true },
      { x: 40, z: 40, w: 15, h: 23.0, d: 15, mat: facadeDim, ruinCrown: true },
    ];

    for (const b of buildings) {
      this.addSolidBox(b.x, b.h * 0.5, b.z, b.w, b.h, b.d, b.mat, true, true);

      // Rooftop concrete parapet ledge
      const ledge = new THREE.Mesh(
        new THREE.BoxGeometry(b.w + 0.6, 0.7, b.d + 0.6),
        concreteMat
      );
      ledge.position.set(b.x, b.h + 0.35, b.z);
      ledge.castShadow = true;
      ledge.receiveShadow = true;
      this.root.add(ledge);

      // Ruined collapsed corner / rooftop HVAC penthouse
      if (b.ruinCrown) {
        const hvac = new THREE.Mesh(
          new THREE.BoxGeometry(b.w * 0.38, 2.4, b.d * 0.35),
          concreteMat
        );
        hvac.position.set(b.x - b.w * 0.18, b.h + 1.5, b.z + b.d * 0.16);
        hvac.castShadow = true;
        this.root.add(hvac);
      }
    }

    // Broken Brutalist Concrete Columns & Rubble Mounds providing mid-range cover
    const columnCoords: [number, number, number][] = [
      [-11.5, -11.5, 4.2],
      [11.5, -11.5, 3.6],
      [-11.5, 11.5, 3.9],
      [11.5, 11.5, 4.5],
      [-32, -13, 3.2],
      [32, 13, 3.5],
    ];

    for (const [cx, cz, ch] of columnCoords) {
      this.addSolidBox(cx, ch * 0.5, cz, 1.5, ch, 1.5, concreteMat, true, true);
      // Exposed rebar rods protruding from shattered column top
      const rebarMat = this.forge.getGunmetalMaterial();
      for (let r = 0; r < 3; r++) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 5), rebarMat);
        rod.position.set(cx + (r - 1) * 0.32, ch + 0.45, cz + (r % 2 === 0 ? 0.22 : -0.22));
        rod.rotation.z = (r - 1) * 0.24;
        this.root.add(rod);
      }
    }

    // Rubble mounds near ruined corners
    const rubbleLocations: [number, number, number][] = [
      [-16.2, -17.5, 1.4],
      [16.5, -17.2, 1.3],
      [-16.8, 17.4, 1.5],
      [16.4, 17.6, 1.35],
      [-34, 2, 1.6],
      [35, -3, 1.5],
    ];

    for (const [rx, rz, rad] of rubbleLocations) {
      const mound = new THREE.Mesh(
        new THREE.DodecahedronGeometry(rad, 1),
        concreteMat
      );
      mound.position.set(rx, rad * 0.38, rz);
      mound.scale.set(1.3, 0.62, 1.15);
      mound.rotation.y = rx * 0.7;
      mound.castShadow = true;
      mound.receiveShadow = true;
      this.root.add(mound);
      this.cylinderColliders.push({
        x: rx,
        z: rz,
        radius: rad * 1.05,
        minY: 0,
        maxY: rad * 0.95,
        blocksMovement: true,
        blocksRay: true,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Twelve Perimeter Breach Spawn Alleys (Fair >= 20m Spawn System)
  // ---------------------------------------------------------------------------

  private buildBreachSpawnAlleys(): void {
    // 12 perimeter breach positions around North, South, East, West & diagonal alleys (~43..48m out)
    const coords: [number, number][] = [
      [0, -47.5],    // 1. North Main Gate Breach
      [-22, -46.5],  // 2. NW North Alley
      [22, -46.5],   // 3. NE North Alley
      [47.5, -22],   // 4. East-North Alley
      [47.5, 0],     // 5. East Main Gate Breach
      [47.5, 22],    // 6. East-South Alley
      [22, 46.5],    // 7. SE South Alley
      [0, 47.5],     // 8. South Main Gate Breach
      [-22, 46.5],   // 9. SW South Alley
      [-47.5, 22],   // 10. West-South Alley
      [-47.5, 0],    // 11. West Main Gate Breach
      [-47.5, -22],  // 12. West-North Alley
    ];

    const metalMat = this.forge.getCorrugatedMetalMaterial(2, 2);
    const darkVoidMat = new THREE.MeshBasicMaterial({ color: 0x040508 });

    for (const [bx, bz] of coords) {
      this.breachSpawnPoints.push(new THREE.Vector3(bx, 0, bz));

      // Visual dark breach archway frame on nearby perimeter wall so spawns look grounded
      const isNorthSouth = Math.abs(bz) >= Math.abs(bx);
      const frame = new THREE.Group();
      const wallOffset = 3.2;
      frame.position.set(
        bx + (isNorthSouth ? 0 : Math.sign(bx) * wallOffset),
        0,
        bz + (isNorthSouth ? Math.sign(bz) * wallOffset : 0)
      );
      if (!isNorthSouth) {
        frame.rotation.y = Math.PI * 0.5;
      }

      const portal = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.8), darkVoidMat);
      portal.position.set(0, 1.9, 0);
      if (bz > 0 || bx > 0) portal.rotation.y = Math.PI;
      frame.add(portal);

      const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.5, 0.8), metalMat);
      lintel.position.set(0, 3.9, 0);
      frame.add(lintel);

      this.root.add(frame);
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Military Checkpoints Alpha (North) & Bravo (South)
  // ---------------------------------------------------------------------------

  private buildCheckpointsAlphaAndBravo(): void {
    const sandbagMat = this.forge.getSandbagMaterial(3, 1);
    const concreteMat = this.forge.getWeatheredConcreteMaterial(2, 1);
    const hazardMat = this.forge.getHazardStripeMaterial(3, 1);
    const crateMat = this.forge.getMilitaryCrateMaterial(1, 1);
    const metalMat = this.forge.getCorrugatedMetalMaterial(2, 2);
    const gunmetalMat = this.forge.getGunmetalMaterial();

    // Checkpoint Alpha (North Avenue at z = -19)
    this.buildSandbagBunker(-6.2, -19.0, 0.15, sandbagMat);
    this.buildSandbagBunker(6.4, -18.5, -0.18, sandbagMat);
    this.buildGuardBooth(-9.4, -22.5, 0, metalMat, gunmetalMat);
    this.buildFloodlightTower(9.6, -21.5, -0.6, gunmetalMat, true);

    // Concrete Jersey Barriers with tactical gap at center
    this.buildJerseyBarrier(-3.2, -15.5, 0.08, concreteMat, hazardMat);
    this.buildJerseyBarrier(3.6, -15.2, -0.12, concreteMat, hazardMat);

    // Checkpoint Bravo (South Avenue at z = +19)
    this.buildSandbagBunker(-6.5, 19.2, -0.14, sandbagMat);
    this.buildSandbagBunker(6.2, 18.8, 0.16, sandbagMat);
    this.buildGuardBooth(9.4, 22.5, Math.PI, metalMat, gunmetalMat);
    this.buildFloodlightTower(-9.6, 21.5, 2.4, gunmetalMat, true);

    this.buildJerseyBarrier(-3.5, 15.6, -0.1, concreteMat, hazardMat);
    this.buildJerseyBarrier(3.4, 15.4, 0.1, concreteMat, hazardMat);

    // Steel Czech Hedgehogs (anti-vehicle tank traps)
    const hedgehogPositions: [number, number][] = [
      [-5.2, -25.5],
      [5.4, -26.0],
      [-5.0, 26.0],
      [5.3, 25.5],
      [-26.5, -5.0],
      [26.5, 5.2],
    ];
    for (const [hx, hz] of hedgehogPositions) {
      this.buildSteelHedgehog(hx, hz, gunmetalMat);
    }

    // Stacked Military Olive Drab Supply Crates
    const crateClusters: [number, number, number][] = [
      [-8.5, -16.8, 0.2],
      [8.4, -17.4, -0.3],
      [-8.2, 17.2, 0.4],
      [8.6, 16.9, -0.15],
      [-14.5, -3.5, 0.1],
      [14.8, 3.8, -0.25],
    ];
    for (const [cx, cz, rot] of crateClusters) {
      this.buildMilitaryCrateStack(cx, cz, rot, crateMat);
    }
  }

  private buildSandbagBunker(
    x: number,
    z: number,
    rotY: number,
    mat: THREE.Material
  ): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const bagGeo = new THREE.BoxGeometry(0.85, 0.3, 0.46);
    for (let row = 0; row < 4; row++) {
      const stagger = (row % 2) * 0.22;
      for (let col = -2; col <= 1; col++) {
        const bag = new THREE.Mesh(bagGeo, mat);
        bag.position.set(col * 0.82 + stagger, 0.15 + row * 0.28, 0);
        bag.scale.set(0.96, 0.92, 0.96);
        bag.castShadow = true;
        bag.receiveShadow = true;
        group.add(bag);
      }
    }

    this.root.add(group);
    this.addBoxColliderOnly(x, 0.6, z, 3.6, 1.2, 0.9, true, true);
  }

  private buildJerseyBarrier(
    x: number,
    z: number,
    rotY: number,
    concreteMat: THREE.Material,
    hazardMat: THREE.Material
  ): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.45, 0.78), concreteMat);
    base.position.y = 0.225;
    base.castShadow = true;
    base.receiveShadow = true;

    const upper = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.65, 0.44), concreteMat);
    upper.position.y = 0.75;
    upper.castShadow = true;
    upper.receiveShadow = true;

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.18, 0.2, 0.48), hazardMat);
    stripe.position.y = 0.96;

    group.add(base, upper, stripe);
    this.root.add(group);
    this.addBoxColliderOnly(x, 0.55, z, 3.2, 1.1, 0.85, true, true);
  }

  private buildGuardBooth(
    x: number,
    z: number,
    rotY: number,
    wallMat: THREE.Material,
    frameMat: THREE.Material
  ): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.8, 2.4), wallMat);
    body.position.y = 1.4;
    body.castShadow = true;
    body.receiveShadow = true;

    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.24, 2.8), frameMat);
    roof.position.y = 2.92;
    roof.castShadow = true;

    const slitMat = new THREE.MeshStandardMaterial({
      color: 0x0b1520,
      roughness: 0.15,
      metalness: 0.8,
      emissive: 0x16324a,
      emissiveIntensity: 0.45,
    });
    const windowBand = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.55, 2.0), slitMat);
    windowBand.position.y = 1.95;

    group.add(body, roof, windowBand);
    this.root.add(group);
    this.addBoxColliderOnly(x, 1.5, z, 2.5, 3.0, 2.5, true, true);
  }

  private buildFloodlightTower(
    x: number,
    z: number,
    aimYaw: number,
    metalMat: THREE.Material,
    withDynamicLight: boolean
  ): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.7, 1.3),
      this.forge.getHazardStripeMaterial(2, 1)
    );
    base.position.y = 0.35;
    base.castShadow = true;

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 6.4, 8), metalMat);
    mast.position.y = 3.5;
    mast.castShadow = true;

    const headGroup = new THREE.Group();
    headGroup.position.y = 6.7;
    headGroup.rotation.y = aimYaw;

    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 0.28), metalMat);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff0cc });
    const lampL = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.2), bulbMat);
    lampL.position.set(-0.42, 0.18, 0.12);
    const lampR = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.2), bulbMat);
    lampR.position.set(0.42, 0.18, 0.12);

    headGroup.add(bar, lampL, lampR);
    group.add(base, mast, headGroup);

    if (withDynamicLight) {
      const light = new THREE.PointLight(0xffdfaa, 3.2, 26, 1.6);
      light.position.set(0, 6.5, 0);
      group.add(light);
    }

    this.root.add(group);
    this.cylinderColliders.push({
      x,
      z,
      radius: 0.78,
      minY: 0,
      maxY: 6.8,
      blocksMovement: true,
      blocksRay: true,
    });
  }

  private buildSteelHedgehog(x: number, z: number, mat: THREE.Material): void {
    const group = new THREE.Group();
    group.position.set(x, 0.58, z);

    const beamGeo = new THREE.BoxGeometry(0.16, 1.55, 0.16);
    const b1 = new THREE.Mesh(beamGeo, mat);
    b1.rotation.set(0.65, 0, 0.45);
    const b2 = new THREE.Mesh(beamGeo, mat);
    b2.rotation.set(-0.65, 0.5, -0.45);
    const b3 = new THREE.Mesh(beamGeo, mat);
    b3.rotation.set(0.3, -0.7, -0.75);

    b1.castShadow = true;
    b2.castShadow = true;
    b3.castShadow = true;
    group.add(b1, b2, b3);
    this.root.add(group);

    this.cylinderColliders.push({
      x,
      z,
      radius: 0.75,
      minY: 0,
      maxY: 1.25,
      blocksMovement: true,
      blocksRay: true,
    });
  }

  private buildMilitaryCrateStack(
    x: number,
    z: number,
    rotY: number,
    mat: THREE.Material
  ): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.1, 1.15), mat);
    c1.position.set(-0.4, 0.55, 0);
    c1.castShadow = true;
    c1.receiveShadow = true;

    const c2 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.0, 1.1), mat);
    c2.position.set(0.85, 0.5, 0.1);
    c2.rotation.y = 0.18;
    c2.castShadow = true;
    c2.receiveShadow = true;

    const c3 = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.85, 0.95), mat);
    c3.position.set(0.1, 1.52, 0.05);
    c3.rotation.y = -0.14;
    c3.castShadow = true;

    group.add(c1, c2, c3);
    this.root.add(group);
    this.addBoxColliderOnly(x, 0.95, z, 2.7, 1.9, 1.4, true, true);
  }

  // ---------------------------------------------------------------------------
  // 5. Destroyed Vehicles (Burned Sedans, Military APC/Humvee, Overturned Bus, Ambulance)
  // ---------------------------------------------------------------------------

  private buildDestroyedVehicles(): void {
    // 3 Burned Civilian Sedans
    this.buildBurnedSedan(-5.5, -33.0, 0.32, 0x2f353d);
    this.buildBurnedSedan(29.0, -4.8, -1.35, 0x3b2c2a);
    this.buildBurnedSedan(-4.2, 33.5, 2.75, 0x283238);

    // Military Armored Humvee / APC Wreck near North-East intersection
    this.buildMilitaryAPCWreck(7.8, -29.5, -0.45);

    // Overturned City Bus across West Avenue forming a signature tactical choke point
    this.buildOverturnedBus(-21.0, 1.5, 0.12);

    // Abandoned Emergency Ambulance on East Avenue with rotating/flashing Red & Blue Beacon!
    this.buildAbandonedAmbulance(19.5, -2.5, -0.28);
  }

  private buildBurnedSedan(
    x: number,
    z: number,
    rotY: number,
    tintHex: number
  ): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const bodyMat = this.forge.getBurnedVehicleMaterial(tintHex);
    const tireMat = this.forge.getTacticalPolymerMaterial();
    const darkGlass = new THREE.MeshStandardMaterial({
      color: 0x0d1014,
      roughness: 0.4,
      metalness: 0.3,
    });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.68, 4.35), bodyMat);
    chassis.position.y = 0.56;
    chassis.castShadow = true;
    chassis.receiveShadow = true;

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.62, 2.15), bodyMat);
    cabin.position.set(0, 1.18, -0.15);
    cabin.castShadow = true;

    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.46, 1.85), darkGlass);
    glass.position.set(0, 1.16, -0.15);

    group.add(chassis, cabin, glass);

    const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12);
    wheelGeo.rotateZ(Math.PI * 0.5);
    const wheelOffsets: [number, number][] = [
      [-0.96, 1.35],
      [0.96, 1.35],
      [-0.96, -1.35],
      [0.96, -1.35],
    ];
    for (const [wx, wz] of wheelOffsets) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(wx, 0.32, wz);
      w.castShadow = true;
      group.add(w);
    }

    this.root.add(group);
    // Approximate axis-aligned bounding box accounting for rotation
    const cos = Math.abs(Math.cos(rotY));
    const sin = Math.abs(Math.sin(rotY));
    const extX = 2.0 * cos + 4.4 * sin;
    const extZ = 2.0 * sin + 4.4 * cos;
    this.addBoxColliderOnly(x, 0.78, z, extX, 1.56, extZ, true, true);
  }

  private buildMilitaryAPCWreck(x: number, z: number, rotY: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const hullMat = this.forge.getBurnedVehicleMaterial(0x3a4332);
    const gunmetal = this.forge.getGunmetalMaterial();
    const tireMat = this.forge.getTacticalPolymerMaterial();

    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.05, 5.4), hullMat);
    lowerHull.position.y = 0.85;
    lowerHull.castShadow = true;
    lowerHull.receiveShadow = true;

    const upperHull = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.65, 3.8), hullMat);
    upperHull.position.set(0, 1.65, -0.2);
    upperHull.castShadow = true;

    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 0.52, 8), hullMat);
    turret.position.set(0, 2.2, -0.1);
    turret.castShadow = true;

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.3, 8), gunmetal);
    barrel.rotation.x = Math.PI * 0.46;
    barrel.position.set(0.15, 2.28, 1.3);

    group.add(lowerHull, upperHull, turret, barrel);

    const wheelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.36, 14);
    wheelGeo.rotateZ(Math.PI * 0.5);
    for (const wz of [-1.85, 0, 1.85]) {
      for (const wx of [-1.32, 1.32]) {
        const w = new THREE.Mesh(wheelGeo, tireMat);
        w.position.set(wx, 0.5, wz);
        w.castShadow = true;
        group.add(w);
      }
    }

    this.root.add(group);
    const cos = Math.abs(Math.cos(rotY));
    const sin = Math.abs(Math.sin(rotY));
    this.addBoxColliderOnly(
      x,
      1.2,
      z,
      2.7 * cos + 5.5 * sin,
      2.4,
      2.7 * sin + 5.5 * cos,
      true,
      true
    );
  }

  private buildOverturnedBus(x: number, z: number, rotY: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const busMat = this.forge.getBurnedVehicleMaterial(0x7d6228);
    const underMat = this.forge.getGunmetalMaterial();
    const tireMat = this.forge.getTacticalPolymerMaterial();

    // Bus lying on its side: width ~2.7m becomes vertical height, height ~2.95m becomes X depth, length ~10.8m along Z!
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.55, 10.6), busMat);
    body.position.y = 1.28;
    body.castShadow = true;
    body.receiveShadow = true;

    // Dark recessed passenger window strip facing East toward plaza
    const winStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 1.05, 8.8),
      new THREE.MeshStandardMaterial({ color: 0x0b0e13, roughness: 0.35 })
    );
    winStrip.position.set(1.44, 1.55, 0);

    // Undercarriage axles & sideways wheels facing West
    const axlePlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 9.6), underMat);
    axlePlate.position.set(-1.46, 1.25, 0);

    const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.34, 12);
    wheelGeo.rotateX(Math.PI * 0.5);
    for (const wz of [-3.4, 3.4]) {
      for (const wy of [0.55, 1.95]) {
        const wheel = new THREE.Mesh(wheelGeo, tireMat);
        wheel.position.set(-1.62, wy, wz);
        group.add(wheel);
      }
    }

    group.add(body, winStrip, axlePlate);
    this.root.add(group);

    const cos = Math.abs(Math.cos(rotY));
    const sin = Math.abs(Math.sin(rotY));
    this.addBoxColliderOnly(
      x,
      1.3,
      z,
      3.0 * cos + 10.7 * sin,
      2.6,
      3.0 * sin + 10.7 * cos,
      true,
      true
    );
  }

  private buildAbandonedAmbulance(x: number, z: number, rotY: number): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const whiteMat = this.forge.getBurnedVehicleMaterial(0xc8cfd8);
    const redStripeMat = new THREE.MeshStandardMaterial({
      color: 0xc92a2a,
      roughness: 0.45,
      metalness: 0.2,
    });
    const tireMat = this.forge.getTacticalPolymerMaterial();

    // Rear medical box module
    const rearBox = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.15, 3.8), whiteMat);
    rearBox.position.set(0, 1.42, -0.75);
    rearBox.castShadow = true;
    rearBox.receiveShadow = true;

    // Crimson emergency stripe & medical cross on sides
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.36, 3.82), redStripeMat);
    stripe.position.set(0, 1.28, -0.75);

    const crossV = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.78, 0.26), redStripeMat);
    crossV.position.set(0, 1.82, -0.75);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.26, 0.78), redStripeMat);
    crossH.position.set(0, 1.82, -0.75);

    // Front driver cab
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.55, 1.85), whiteMat);
    cab.position.set(0, 1.12, 1.95);
    cab.castShadow = true;

    // Roof emergency lightbar (Red + Blue strobes!)
    this.ambulanceRedBulbMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
    this.ambulanceBlueBulbMat = new THREE.MeshBasicMaterial({ color: 0x2a88ff });

    const redPod = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.22, 0.32),
      this.ambulanceRedBulbMat
    );
    redPod.position.set(-0.48, 2.6, 0.9);
    const bluePod = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.22, 0.32),
      this.ambulanceBlueBulbMat
    );
    bluePod.position.set(0.48, 2.6, 0.9);

    this.ambulanceRedLight = new THREE.PointLight(0xff2222, 3.6, 16, 1.7);
    this.ambulanceRedLight.position.set(-0.6, 2.85, 0.9);
    this.ambulanceBlueLight = new THREE.PointLight(0x2277ff, 0.2, 16, 1.7);
    this.ambulanceBlueLight.position.set(0.6, 2.85, 0.9);

    group.add(
      rearBox,
      stripe,
      crossV,
      crossH,
      cab,
      redPod,
      bluePod,
      this.ambulanceRedLight,
      this.ambulanceBlueLight
    );

    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 12);
    wheelGeo.rotateZ(Math.PI * 0.5);
    for (const [wx, wz] of [
      [-1.12, -1.7],
      [1.12, -1.7],
      [-1.08, 1.9],
      [1.08, 1.9],
    ] as [number, number][]) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.position.set(wx, 0.42, wz);
      w.castShadow = true;
      group.add(w);
    }

    this.root.add(group);
    const cos = Math.abs(Math.cos(rotY));
    const sin = Math.abs(Math.sin(rotY));
    this.addBoxColliderOnly(
      x,
      1.25,
      z,
      2.45 * cos + 5.8 * sin,
      2.5,
      2.45 * sin + 5.8 * cos,
      true,
      true
    );
  }

  // ---------------------------------------------------------------------------
  // 6. Streetlamps & Luminous Quarantine Sector 07 Signage
  // ---------------------------------------------------------------------------

  private buildStreetlampsAndSignage(): void {
    const poleMat = this.forge.getGunmetalMaterial();

    // 8 curved avenue streetlamps (2 carry real PointLights + 1 damaged flickering PointLight; all have glowing emissive heads & wet ground light halos!)
    const lamps: { x: number; z: number; rotY: number; lightMode: 'none' | 'steady' | 'flicker' }[] = [
      { x: -8.5, z: -9.5, rotY: 0.78, lightMode: 'steady' },
      { x: 8.5, z: -9.5, rotY: 2.35, lightMode: 'none' },
      { x: -8.5, z: 9.5, rotY: -0.78, lightMode: 'none' },
      { x: 8.5, z: 9.5, rotY: -2.35, lightMode: 'flicker' },
      { x: -8.5, z: -34.0, rotY: 0, lightMode: 'none' },
      { x: 8.5, z: 34.0, rotY: Math.PI, lightMode: 'none' },
      { x: -34.0, z: -8.5, rotY: Math.PI * 0.5, lightMode: 'none' },
      { x: 34.0, z: 8.5, rotY: -Math.PI * 0.5, lightMode: 'steady' },
    ];

    const poolGeo = new THREE.CircleGeometry(4.2, 20);
    poolGeo.rotateX(-Math.PI * 0.5);
    const poolMat = new THREE.MeshBasicMaterial({
      color: 0xffb968,
      transparent: true,
      opacity: 0.09,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    for (const l of lamps) {
      const group = new THREE.Group();
      group.position.set(l.x, 0, l.z);
      group.rotation.y = l.rotY;

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 6.2, 7), poleMat);
      pole.position.y = 3.1;
      pole.castShadow = true;

      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 0.12), poleMat);
      arm.position.set(0.75, 6.15, 0);

      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd79a });
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.28), bulbMat);
      head.position.set(1.45, 6.06, 0);

      const groundHalo = new THREE.Mesh(poolGeo, poolMat);
      groundHalo.position.set(1.4, 0.022, 0);

      group.add(pole, arm, head, groundHalo);

      if (l.lightMode === 'steady') {
        const pt = new THREE.PointLight(0xffcb88, 2.8, 22, 1.6);
        pt.position.set(1.45, 5.85, 0);
        group.add(pt);
      } else if (l.lightMode === 'flicker') {
        const pt = new THREE.PointLight(0xffc278, 2.6, 22, 1.6);
        pt.position.set(1.45, 5.85, 0);
        group.add(pt);
        this.flickeringStreetLight = pt;
        this.flickeringBulbMat = bulbMat;
      }

      this.root.add(group);
      this.cylinderColliders.push({
        x: l.x,
        z: l.z,
        radius: 0.28,
        minY: 0,
        maxY: 6.2,
        blocksMovement: true,
        blocksRay: false,
      });
    }

    // Overhead Quarantine Sector 07 Gantry Arch Signs at North & South Checkpoint Avenues
    this.buildOverheadSignGantry(
      0,
      -21.0,
      0,
      'QUARANTINE SECTOR 07 - DEAD ZONE',
      'CHECKPOINT ALPHA // LETHAL FORCE AUTHORIZED',
      '#e03131'
    );
    this.buildOverheadSignGantry(
      0,
      21.0,
      Math.PI,
      'QUARANTINE SECTOR 07 - DEAD ZONE',
      'CHECKPOINT BRAVO // BIOHAZARD LEVEL 4',
      '#f08c00'
    );
  }

  private buildOverheadSignGantry(
    x: number,
    z: number,
    rotY: number,
    title: string,
    subtitle: string,
    accent: string
  ): void {
    const poleMat = this.forge.getGunmetalMaterial();
    const signTex = this.forge.getQuarantineSignTexture(title, subtitle, accent);

    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = rotY;

    const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.2, 0.35), poleMat);
    leftLeg.position.set(-7.6, 3.1, 0);
    leftLeg.castShadow = true;

    const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.2, 0.35), poleMat);
    rightLeg.position.set(7.6, 3.1, 0);
    rightLeg.castShadow = true;

    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(15.8, 0.38, 0.38), poleMat);
    crossBeam.position.set(0, 6.0, 0);

    const signBoardMat = new THREE.MeshStandardMaterial({
      map: signTex ?? null,
      color: signTex ? 0xffffff : 0x1a1e24,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: signTex ?? null,
      emissiveIntensity: signTex ? 0.85 : 0,
      roughness: 0.4,
      metalness: 0.3,
    });

    const board = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.2, 0.22), signBoardMat);
    board.position.set(0, 5.65, 0);

    group.add(leftLeg, rightLeg, crossBeam, board);
    this.root.add(group);
  }

  // ---------------------------------------------------------------------------
  // 7. Burning Oil Drums (Flickering Fire PointLights Across Wet Asphalt)
  // ---------------------------------------------------------------------------

  private buildBurningOilDrums(): void {
    const drumLocations: [number, number][] = [
      [-4.6, -13.2], // Hero drum beside Checkpoint Alpha (illuminates Main Menu & plaza!)
      [4.9, 13.4],   // Checkpoint Bravo approach
      [-17.5, -3.4], // Beside Overturned City Bus choke point
      [16.4, 2.2],   // Beside Abandoned Ambulance
      [-28.0, 18.0], // SW Alley junction
      [28.5, -18.5], // NE Hospital Annex corner
    ];

    const drumMat = this.forge.getCorrugatedMetalMaterial(1, 1);
    const drumGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.96, 12);
    const coalGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.08, 10);
    const coalMat = new THREE.MeshBasicMaterial({ color: 0xff5511 });
    const outerFlameGeo = new THREE.ConeGeometry(0.34, 0.95, 7);
    const innerFlameGeo = new THREE.ConeGeometry(0.2, 0.65, 6);

    for (let i = 0; i < drumLocations.length; i++) {
      const [dx, dz] = drumLocations[i];
      const group = new THREE.Group();
      group.position.set(dx, 0, dz);

      const barrel = new THREE.Mesh(drumGeo, drumMat);
      barrel.position.y = 0.48;
      barrel.castShadow = true;
      barrel.receiveShadow = true;

      const coals = new THREE.Mesh(coalGeo, coalMat);
      coals.position.y = 0.94;

      const outerFlame = new THREE.Mesh(
        outerFlameGeo,
        new THREE.MeshBasicMaterial({
          color: 0xff6a1a,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      outerFlame.position.y = 1.32;

      const innerFlame = new THREE.Mesh(
        innerFlameGeo,
        new THREE.MeshBasicMaterial({
          color: 0xffe07a,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      innerFlame.position.y = 1.22;

      const light = new THREE.PointLight(0xff7426, 3.6, 19, 1.65);
      light.position.set(0, 1.65, 0);

      group.add(barrel, coals, outerFlame, innerFlame, light);
      this.root.add(group);

      this.burningDrums.push({
        light,
        outerFlame,
        innerFlame,
        baseIntensity: 3.6,
        phase: i * 1.73,
      });

      this.cylinderColliders.push({
        x: dx,
        z: dz,
        radius: 0.44,
        minY: 0,
        maxY: 1.05,
        blocksMovement: true,
        blocksRay: true,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 8. Interactive Campaign Mission Nodes (Generators, Supply Crates, Bio-Nest Cysts, Radio Uplinks)
  // ---------------------------------------------------------------------------

  private buildInteractiveMissionNodes(): void {
    this.objectiveLight = new THREE.PointLight(0xf08c00, 0, 14, 1.6);
    this.objectiveLight.position.set(0, 2.2, 0);
    this.root.add(this.objectiveLight);

    // 3 Power Generators
    const generatorCoords: [number, number, string][] = [
      [-13.5, -24.0, 'North Checkpoint Generator'],
      [23.5, 8.5, 'East Hospital Auxiliary Generator'],
      [-23.0, 20.5, 'Southwest Sector Generator'],
    ];
    for (let i = 0; i < generatorCoords.length; i++) {
      const [gx, gz, label] = generatorCoords[i];
      this.createGeneratorNode(`generator_${i}`, i, gx, gz, label);
    }

    // 3 Military Spec-Ops Supply Crates
    const crateCoords: [number, number, string][] = [
      [14.0, -18.5, 'Alpha Spec-Ops Supply Cache'],
      [-26.5, -9.5, 'West Convoy Supply Cache'],
      [12.5, 24.5, 'Bravo Medical & Ammo Cache'],
    ];
    for (let i = 0; i < crateCoords.length; i++) {
      const [cx, cz, label] = crateCoords[i];
      this.createSupplyCrateNode(`supply_crate_${i}`, i, cx, cz, label);
    }

    // 3 Pulsing Bio-Nest Cysts (destructible & interactable)
    const cystCoords: [number, number, string][] = [
      [-29.5, -28.0, 'Northwest Hive Bio-Cyst'],
      [29.5, -26.5, 'Hospital Quarantine Bio-Cyst'],
      [27.0, 29.0, 'Southeast Metro Bio-Cyst'],
    ];
    for (let i = 0; i < cystCoords.length; i++) {
      const [bx, bz, label] = cystCoords[i];
      this.createBioCystNode(`bio_cyst_${i}`, i, bx, bz, label);
    }

    // 2 Tactical Radio Uplink Terminals
    const uplinkCoords: [number, number, string][] = [
      [-12.5, 16.0, 'Uplink Terminal Sierra-1'],
      [15.5, -12.0, 'Uplink Terminal Sierra-2'],
    ];
    for (let i = 0; i < uplinkCoords.length; i++) {
      const [ux, uz, label] = uplinkCoords[i];
      this.createRadioUplinkNode(`radio_uplink_${i}`, i, ux, uz, label);
    }
  }

  private createObjectiveRing(radius: number, colorHex: number): {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
  } {
    const geo = new THREE.RingGeometry(radius * 0.86, radius, 32);
    geo.rotateX(-Math.PI * 0.5);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.04;
    return { mesh, mat };
  }

  private createGeneratorNode(
    id: string,
    index: number,
    x: number,
    z: number,
    label: string
  ): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.visible = false;

    const hazardMat = this.forge.getHazardStripeMaterial(2, 1);
    const gunmetal = this.forge.getGunmetalMaterial();

    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.25, 1.1), hazardMat);
    housing.position.y = 0.65;
    housing.castShadow = true;

    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.6, 8), gunmetal);
    exhaust.position.set(-0.65, 1.4, -0.35);

    const turbine = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.16, 10), gunmetal);
    turbine.rotation.z = Math.PI * 0.5;
    turbine.position.set(0.9, 0.72, 0);

    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: new THREE.Color(0xff3b30),
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), beaconMat);
    beacon.position.set(0.45, 1.38, 0);

    const { mesh: ringMesh, mat: ringMat } = this.createObjectiveRing(2.2, 0xf08c00);
    group.add(housing, exhaust, turbine, beacon, ringMesh);
    this.root.add(group);

    const state: MissionNodeState = {
      id,
      type: 'generator',
      index,
      label,
      position: new THREE.Vector3(x, 0, z),
      interactRadius: 3.2,
      hitRadius: 1.2,
      visible: false,
      highlighted: false,
      completed: false,
      progress: 0,
      health: 100,
      maxHealth: 100,
    };

    const visual: MissionNodeVisual = {
      state,
      group,
      ringMesh,
      ringMat,
      beaconMat,
      animatedPart: turbine,
    };
    this.missionNodes.set(id, visual);
    this.missionNodeList.push(visual);
  }

  private createSupplyCrateNode(
    id: string,
    index: number,
    x: number,
    z: number,
    label: string
  ): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.visible = false;

    const crateMat = this.forge.getMilitaryCrateMaterial(1, 1);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.78, 0.9), crateMat);
    body.position.y = 0.39;
    body.castShadow = true;

    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xffb020,
      emissive: new THREE.Color(0xffa000),
      emissiveIntensity: 2.4,
      roughness: 0.25,
    });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.1, 0.94), beaconMat);
    strip.position.y = 0.68;

    const { mesh: ringMesh, mat: ringMat } = this.createObjectiveRing(1.8, 0xffb020);
    group.add(body, strip, ringMesh);
    this.root.add(group);

    const state: MissionNodeState = {
      id,
      type: 'supply_crate',
      index,
      label,
      position: new THREE.Vector3(x, 0, z),
      interactRadius: 2.8,
      hitRadius: 0.9,
      visible: false,
      highlighted: false,
      completed: false,
      progress: 0,
      health: 100,
      maxHealth: 100,
    };

    const visual: MissionNodeVisual = {
      state,
      group,
      ringMesh,
      ringMat,
      beaconMat,
    };
    this.missionNodes.set(id, visual);
    this.missionNodeList.push(visual);
  }

  private createBioCystNode(
    id: string,
    index: number,
    x: number,
    z: number,
    label: string
  ): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.visible = false;

    const pustuleMat = this.forge.getBioPustuleMaterial(0xff6b1a, 2.5).clone();
    const fleshMat = this.forge.getZombieSkinMaterial('mutant');

    const baseMound = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25, 1), fleshMat);
    baseMound.position.y = 0.45;
    baseMound.scale.set(1.25, 0.65, 1.25);
    baseMound.castShadow = true;

    const coreSac = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 2), pustuleMat);
    coreSac.position.y = 1.05;
    coreSac.castShadow = true;

    // Surrounding glowing secondary blisters
    for (let b = 0; b < 5; b++) {
      const ang = (b / 5) * Math.PI * 2;
      const blister = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), pustuleMat);
      blister.position.set(Math.cos(ang) * 0.9, 0.55, Math.sin(ang) * 0.9);
      group.add(blister);
    }

    const { mesh: ringMesh, mat: ringMat } = this.createObjectiveRing(2.3, 0xff551a);
    group.add(baseMound, coreSac, ringMesh);
    this.root.add(group);

    const state: MissionNodeState = {
      id,
      type: 'bio_cyst',
      index,
      label,
      position: new THREE.Vector3(x, 0, z),
      interactRadius: 3.4,
      hitRadius: 1.35,
      visible: false,
      highlighted: false,
      completed: false,
      progress: 0,
      health: 260,
      maxHealth: 260,
    };

    const visual: MissionNodeVisual = {
      state,
      group,
      ringMesh,
      ringMat,
      beaconMat: pustuleMat,
      animatedPart: coreSac,
    };
    this.missionNodes.set(id, visual);
    this.missionNodeList.push(visual);
  }

  private createRadioUplinkNode(
    id: string,
    index: number,
    x: number,
    z: number,
    label: string
  ): void {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.visible = false;

    const gunmetal = this.forge.getGunmetalMaterial();
    const polymer = this.forge.getTacticalPolymerMaterial();

    const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 0.75), polymer);
    consoleBox.position.y = 0.52;
    consoleBox.castShadow = true;

    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: new THREE.Color(0x22d3ee),
      emissiveIntensity: 2.3,
      roughness: 0.15,
    });
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.08), beaconMat);
    screen.position.set(0, 1.16, 0.15);
    screen.rotation.x = -0.35;

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.8, 8), gunmetal);
    mast.position.set(-0.32, 1.4, -0.22);

    const dishGroup = new THREE.Group();
    dishGroup.position.set(-0.32, 2.8, -0.22);
    const dish = new THREE.Mesh(
      new THREE.ConeGeometry(0.48, 0.25, 12, 1, true),
      gunmetal
    );
    dish.rotation.x = Math.PI * 0.35;
    dishGroup.add(dish);

    const { mesh: ringMesh, mat: ringMat } = this.createObjectiveRing(3.4, 0x22d3ee);
    group.add(consoleBox, screen, mast, dishGroup, ringMesh);
    this.root.add(group);

    const state: MissionNodeState = {
      id,
      type: 'radio_uplink',
      index,
      label,
      position: new THREE.Vector3(x, 0, z),
      interactRadius: 3.6,
      hitRadius: 1.0,
      visible: false,
      highlighted: false,
      completed: false,
      progress: 0,
      health: 100,
      maxHealth: 100,
    };

    const visual: MissionNodeVisual = {
      state,
      group,
      ringMesh,
      ringMat,
      beaconMat,
      animatedPart: dishGroup,
    };
    this.missionNodes.set(id, visual);
    this.missionNodeList.push(visual);
  }

  // ---------------------------------------------------------------------------
  // 9. Destructible & Respawning Explosive Red Barrels
  // ---------------------------------------------------------------------------

  private buildExplosiveBarrels(): void {
    const barrelPositions: [number, number][] = [
      [-6.8, -9.8],
      [7.2, -11.4],
      [-15.2, 4.2],
      [15.4, -5.2],
      [-7.4, 11.2],
      [6.8, 9.8],
      [-28.5, -14.0],
      [27.5, 14.5],
    ];

    const barrelMat = this.forge.getExplosiveBarrelMaterial();
    const barrelGeo = new THREE.CylinderGeometry(0.38, 0.38, 1.02, 14);
    const capGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.05, 14);
    const capMat = this.forge.getGunmetalMaterial();

    for (let i = 0; i < barrelPositions.length; i++) {
      const [bx, bz] = barrelPositions[i];
      const group = new THREE.Group();
      group.position.set(bx, 0, bz);

      const body = new THREE.Mesh(barrelGeo, barrelMat);
      body.position.y = 0.51;
      body.castShadow = true;
      body.receiveShadow = true;

      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.y = 1.02;

      group.add(body, cap);
      this.root.add(group);

      const colliderIndex = this.cylinderColliders.length;
      this.cylinderColliders.push({
        x: bx,
        z: bz,
        radius: 0.44,
        minY: 0,
        maxY: 1.06,
        blocksMovement: true,
        blocksRay: false, // Handled separately by raycastExplosiveBarrels so bullets trigger barrel hits cleanly
      });

      const state: ExplosiveBarrelState = {
        id: `barrel_${i}`,
        index: i,
        position: new THREE.Vector3(bx, 0.52, bz),
        radius: 0.44,
        health: 60,
        maxHealth: 60,
        blastRadius: 5.8,
        active: true,
        respawnTimer: 0,
      };

      this.barrelStates.push(state);
      this.barrels.push({ state, group, colliderIndex });
    }
  }

  // ---------------------------------------------------------------------------
  // Public Mission Nodes & Explosive Barrels API
  // ---------------------------------------------------------------------------

  public setMissionNodesActive(
    type: MissionNodeType | 'all',
    visible: boolean,
    highlighted = true
  ): void {
    for (let i = 0; i < this.missionNodeList.length; i++) {
      const v = this.missionNodeList[i];
      if (type === 'all' || v.state.type === type) {
        v.state.visible = visible;
        v.state.highlighted = visible && highlighted;
        v.group.visible = visible;
        v.ringMesh.visible = v.state.highlighted && !v.state.completed;
      }
    }
    this.syncObjectiveBeaconLight();
  }

  public hideAllMissionNodes(): void {
    this.setMissionNodesActive('all', false, false);
  }

  public resetMissionNodes(): void {
    for (let i = 0; i < this.missionNodeList.length; i++) {
      const v = this.missionNodeList[i];
      v.state.completed = false;
      v.state.progress = 0;
      v.state.health = v.state.maxHealth;
      v.state.visible = false;
      v.state.highlighted = false;
      v.group.visible = false;
      v.group.scale.setScalar(1);
      v.ringMesh.visible = false;

      if (v.state.type === 'generator') {
        v.beaconMat.color.setHex(0xff3b30);
        v.beaconMat.emissive.setHex(0xff3b30);
      } else if (v.state.type === 'radio_uplink') {
        v.beaconMat.color.setHex(0x22d3ee);
        v.beaconMat.emissive.setHex(0x22d3ee);
      }
    }
    this.objectiveLight.intensity = 0;
  }

  public getMissionNodes(type?: MissionNodeType): MissionNodeState[] {
    const out: MissionNodeState[] = [];
    for (let i = 0; i < this.missionNodeList.length; i++) {
      const s = this.missionNodeList[i].state;
      if (!type || s.type === type) {
        out.push(s);
      }
    }
    return out;
  }

  public getNearestInteractableNode(
    pos: THREE.Vector3,
    maxRadius?: number,
    filterType?: MissionNodeType
  ): MissionNodeState | null {
    let best: MissionNodeState | null = null;
    let bestDistSq = Infinity;

    for (let i = 0; i < this.missionNodeList.length; i++) {
      const s = this.missionNodeList[i].state;
      if (!s.visible || s.completed) continue;
      if (filterType && s.type !== filterType) continue;

      const limit = maxRadius ?? s.interactRadius;
      const dx = pos.x - s.position.x;
      const dz = pos.z - s.position.z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= limit * limit && dSq < bestDistSq) {
        bestDistSq = dSq;
        best = s;
      }
    }
    return best;
  }

  public updateMissionNode(
    id: string,
    patch: Partial<
      Pick<
        MissionNodeState,
        'visible' | 'highlighted' | 'completed' | 'progress' | 'health'
      >
    >
  ): MissionNodeState | null {
    const v = this.missionNodes.get(id);
    if (!v) return null;

    if (patch.visible !== undefined) {
      v.state.visible = patch.visible;
      v.group.visible = patch.visible;
    }
    if (patch.highlighted !== undefined) {
      v.state.highlighted = patch.highlighted;
    }
    if (patch.progress !== undefined) {
      v.state.progress = THREE.MathUtils.clamp(patch.progress, 0, 1);
    }
    if (patch.health !== undefined) {
      v.state.health = Math.max(0, Math.min(v.state.maxHealth, patch.health));
      if (v.state.health <= 0) {
        patch.completed = true;
      }
    }
    if (patch.completed !== undefined) {
      v.state.completed = patch.completed;
      if (v.state.completed) {
        v.state.progress = 1;
        v.ringMesh.visible = false;
        if (v.state.type === 'supply_crate' || v.state.type === 'bio_cyst') {
          v.group.visible = false;
        } else {
          v.beaconMat.color.setHex(0x40c057);
          v.beaconMat.emissive.setHex(0x40c057);
        }
      }
    }

    if (!v.state.completed) {
      v.ringMesh.visible = v.state.visible && v.state.highlighted;
    }
    this.syncObjectiveBeaconLight();
    return v.state;
  }

  public completeMissionNode(id: string): boolean {
    const updated = this.updateMissionNode(id, { completed: true, progress: 1 });
    return updated !== null;
  }

  public damageMissionNode(
    id: string,
    amount: number
  ): { destroyed: boolean; node: MissionNodeState } | null {
    const v = this.missionNodes.get(id);
    if (!v || !v.state.visible || v.state.completed) return null;

    const nextHp = Math.max(0, v.state.health - amount);
    this.updateMissionNode(id, {
      health: nextHp,
      progress: 1 - nextHp / Math.max(1, v.state.maxHealth),
      completed: nextHp <= 0,
    });

    return {
      destroyed: nextHp <= 0,
      node: v.state,
    };
  }

  /**
   * Raycasts against active Bio-Nest Cysts so players can shoot & destroy them with any weapon.
   */
  public raycastBioCysts(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number
  ): { node: MissionNodeState; distance: number; point: THREE.Vector3 } | null {
    this._normDir.copy(dir);
    if (this._normDir.lengthSq() < 1e-8) return null;
    this._normDir.normalize();

    let bestNode: MissionNodeState | null = null;
    let bestT = maxDist;

    for (let i = 0; i < this.missionNodeList.length; i++) {
      const s = this.missionNodeList[i].state;
      if (s.type !== 'bio_cyst' || !s.visible || s.completed) continue;

      const t = this.intersectRayCylinder(
        origin,
        this._normDir,
        s.position.x,
        s.position.z,
        s.hitRadius,
        0,
        2.0,
        bestT
      );
      if (t !== null && t < bestT) {
        bestT = t;
        bestNode = s;
      }
    }

    if (!bestNode) return null;
    return {
      node: bestNode,
      distance: bestT,
      point: origin.clone().addScaledVector(this._normDir, bestT),
    };
  }

  public getExplosiveBarrels(): readonly ExplosiveBarrelState[] {
    return this.barrelStates;
  }

  public raycastExplosiveBarrels(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number
  ): { barrel: ExplosiveBarrelState; distance: number; point: THREE.Vector3 } | null {
    this._normDir.copy(dir);
    if (this._normDir.lengthSq() < 1e-8) return null;
    this._normDir.normalize();

    let bestBarrel: ExplosiveBarrelState | null = null;
    let bestT = maxDist;

    for (let i = 0; i < this.barrels.length; i++) {
      const b = this.barrels[i].state;
      if (!b.active) continue;

      const t = this.intersectRayCylinder(
        origin,
        this._normDir,
        b.position.x,
        b.position.z,
        b.radius,
        0,
        1.08,
        bestT
      );
      if (t !== null && t < bestT) {
        bestT = t;
        bestBarrel = b;
      }
    }

    if (!bestBarrel) return null;
    return {
      barrel: bestBarrel,
      distance: bestT,
      point: origin.clone().addScaledVector(this._normDir, bestT),
    };
  }

  public damageExplosiveBarrel(
    idOrIndex: string | number,
    damage: number
  ): { exploded: boolean; position: THREE.Vector3; blastRadius: number } | null {
    const bv =
      typeof idOrIndex === 'number'
        ? this.barrels[idOrIndex]
        : this.barrels.find((b) => b.state.id === idOrIndex);
    if (!bv || !bv.state.active) return null;

    bv.state.health = Math.max(0, bv.state.health - damage);
    if (bv.state.health <= 0) {
      bv.state.active = false;
      bv.state.respawnTimer = 25.0;
      bv.group.visible = false;
      this.cylinderColliders[bv.colliderIndex].blocksMovement = false;
      return {
        exploded: true,
        position: bv.state.position.clone(),
        blastRadius: bv.state.blastRadius,
      };
    }

    return {
      exploded: false,
      position: bv.state.position.clone(),
      blastRadius: bv.state.blastRadius,
    };
  }

  public resetExplosiveBarrels(): void {
    for (let i = 0; i < this.barrels.length; i++) {
      const bv = this.barrels[i];
      bv.state.active = true;
      bv.state.health = bv.state.maxHealth;
      bv.state.respawnTimer = 0;
      bv.group.visible = true;
      bv.group.scale.setScalar(1);
      this.cylinderColliders[bv.colliderIndex].blocksMovement = true;
    }
  }

  private syncObjectiveBeaconLight(): void {
    for (let i = 0; i < this.missionNodeList.length; i++) {
      const s = this.missionNodeList[i].state;
      if (s.visible && !s.completed) {
        this.objectiveLight.position.set(s.position.x, 2.2, s.position.z);
        this.objectiveLight.color.setHex(
          s.type === 'radio_uplink'
            ? 0x22d3ee
            : s.type === 'bio_cyst'
            ? 0xff551a
            : 0xf08c00
        );
        this.objectiveLight.intensity = 2.6;
        return;
      }
    }
    this.objectiveLight.intensity = 0;
  }

  // ---------------------------------------------------------------------------
  // 10. Fast Zero-Allocation Collision, Raycast & Fair Spawn Point APIs
  // ---------------------------------------------------------------------------

  /**
   * Resolves 2D circle collision on XZ plane against arena perimeter walls,
   * ruined buildings, checkpoints, vehicles, columns, and active barrels.
   * Mutates `pos` in place with zero heap allocations.
   */
  public resolveCircleCollision(pos: THREE.Vector3, radius: number): void {
    const r = Math.max(0.1, radius);
    const limit = this.halfExtent - r;

    // Two solver passes prevent corner wedging
    for (let pass = 0; pass < 2; pass++) {
      // 1. Arena perimeter clamp
      if (pos.x < -limit) pos.x = -limit;
      if (pos.x > limit) pos.x = limit;
      if (pos.z < -limit) pos.z = -limit;
      if (pos.z > limit) pos.z = limit;

      // 2. Box colliders (buildings, walls, vehicles, barriers)
      for (let i = 0; i < this.boxColliders.length; i++) {
        const b = this.boxColliders[i];
        if (!b.blocksMovement || pos.y >= b.maxY) continue;

        const closestX = Math.max(b.minX, Math.min(pos.x, b.maxX));
        const closestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq >= r * r) continue;

        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = r - dist;
          pos.x += (dx / dist) * overlap;
          pos.z += (dz / dist) * overlap;
        } else {
          // Circle center is inside AABB: push out along minimum penetration axis
          const penLeft = pos.x - b.minX;
          const penRight = b.maxX - pos.x;
          const penTop = pos.z - b.minZ;
          const penBottom = b.maxZ - pos.z;
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);

          if (minPen === penLeft) pos.x = b.minX - r;
          else if (minPen === penRight) pos.x = b.maxX + r;
          else if (minPen === penTop) pos.z = b.minZ - r;
          else pos.z = b.maxZ + r;
        }
      }

      // 3. Cylinder colliders (rubble, towers, drums, hedgehogs, active barrels)
      for (let i = 0; i < this.cylinderColliders.length; i++) {
        const c = this.cylinderColliders[i];
        if (!c.blocksMovement || pos.y >= c.maxY) continue;

        const minSep = r + c.radius;
        const dx = pos.x - c.x;
        const dz = pos.z - c.z;
        const distSq = dx * dx + dz * dz;

        if (distSq < minSep * minSep) {
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const push = minSep - dist;
            pos.x += (dx / dist) * push;
            pos.z += (dz / dist) * push;
          } else {
            pos.x += minSep;
          }
        }
      }
    }
  }

  /**
   * Fast zero-allocation analytical 3D raycast against all buildings, perimeter walls,
   * vehicles, barriers, columns, and ground pavement (`y = 0`).
   * Used by ThirdPersonCamera spring-arm anti-clipping and WeaponSystem bullet wall hits!
   */
  public raycastEnvironment(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number
  ): EnvironmentRaycastHit | null {
    this._normDir.copy(dir);
    const lenSq = this._normDir.lengthSq();
    if (lenSq < 1e-10 || maxDist <= 0) return null;
    this._normDir.multiplyScalar(1 / Math.sqrt(lenSq));

    let bestDist = maxDist;
    let found = false;
    let bestNx = 0;
    let bestNy = 1;
    let bestNz = 0;

    // 1. Ground plane y = 0
    if (this._normDir.y < -1e-5 && origin.y > 0) {
      const tGround = -origin.y / this._normDir.y;
      if (tGround >= 0 && tGround < bestDist) {
        bestDist = tGround;
        found = true;
        bestNx = 0;
        bestNy = 1;
        bestNz = 0;
      }
    }

    // 2. 3D Box colliders (slab intersection)
    const ox = origin.x;
    const oy = origin.y;
    const oz = origin.z;
    const dx = this._normDir.x;
    const dy = this._normDir.y;
    const dz = this._normDir.z;

    for (let i = 0; i < this.boxColliders.length; i++) {
      const b = this.boxColliders[i];
      if (!b.blocksRay) continue;

      let tMin = 0;
      let tMax = bestDist;
      let hitNx = 0;
      let hitNy = 0;
      let hitNz = 0;

      // X slab
      if (Math.abs(dx) < 1e-8) {
        if (ox < b.minX || ox > b.maxX) continue;
      } else {
        const invX = 1 / dx;
        let t1 = (b.minX - ox) * invX;
        let t2 = (b.maxX - ox) * invX;
        let nSign = -1;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
          nSign = 1;
        }
        if (t1 > tMin) {
          tMin = t1;
          hitNx = nSign;
          hitNy = 0;
          hitNz = 0;
        }
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax) continue;
      }

      // Y slab
      if (Math.abs(dy) < 1e-8) {
        if (oy < b.minY || oy > b.maxY) continue;
      } else {
        const invY = 1 / dy;
        let t1 = (b.minY - oy) * invY;
        let t2 = (b.maxY - oy) * invY;
        let nSign = -1;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
          nSign = 1;
        }
        if (t1 > tMin) {
          tMin = t1;
          hitNx = 0;
          hitNy = nSign;
          hitNz = 0;
        }
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax) continue;
      }

      // Z slab
      if (Math.abs(dz) < 1e-8) {
        if (oz < b.minZ || oz > b.maxZ) continue;
      } else {
        const invZ = 1 / dz;
        let t1 = (b.minZ - oz) * invZ;
        let t2 = (b.maxZ - oz) * invZ;
        let nSign = -1;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
          nSign = 1;
        }
        if (t1 > tMin) {
          tMin = t1;
          hitNx = 0;
          hitNy = 0;
          hitNz = nSign;
        }
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax) continue;
      }

      if (tMin >= 0 && tMin < bestDist) {
        bestDist = tMin;
        found = true;
        if (hitNx === 0 && hitNy === 0 && hitNz === 0) {
          hitNx = -dx;
          hitNy = -dy;
          hitNz = -dz;
        }
        bestNx = hitNx;
        bestNy = hitNy;
        bestNz = hitNz;
      }
    }

    // 3. Cylinder colliders
    for (let i = 0; i < this.cylinderColliders.length; i++) {
      const c = this.cylinderColliders[i];
      if (!c.blocksRay) continue;

      const t = this.intersectRayCylinder(
        origin,
        this._normDir,
        c.x,
        c.z,
        c.radius,
        c.minY,
        c.maxY,
        bestDist,
        this._tmpNormal
      );
      if (t !== null && t < bestDist) {
        bestDist = t;
        found = true;
        bestNx = this._tmpNormal.x;
        bestNy = this._tmpNormal.y;
        bestNz = this._tmpNormal.z;
      }
    }

    if (!found) return null;

    this._rayHit.distance = bestDist;
    this._rayHit.point.copy(origin).addScaledVector(this._normDir, bestDist);
    this._rayHit.normal.set(bestNx, bestNy, bestNz);
    return this._rayHit;
  }

  /**
   * Picks a spawn point from the 12 perimeter breach alleys guaranteeing >= minDistance (default 20m)
   * from `playerPos` so zombies never unfairly pop in next to the player.
   */
  public getFairSpawnPoint(
    playerPos: THREE.Vector3,
    minDistance = 20,
    out?: THREE.Vector3
  ): THREE.Vector3 {
    const minSq = minDistance * minDistance;
    this.validSpawnCandidates.length = 0;

    let farthestIdx = 0;
    let farthestDistSq = -1;

    for (let i = 0; i < this.breachSpawnPoints.length; i++) {
      const sp = this.breachSpawnPoints[i];
      const dx = sp.x - playerPos.x;
      const dz = sp.z - playerPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq >= minSq) {
        this.validSpawnCandidates.push(i);
      }
      if (dSq > farthestDistSq) {
        farthestDistSq = dSq;
        farthestIdx = i;
      }
    }

    const chosenIdx =
      this.validSpawnCandidates.length > 0
        ? this.validSpawnCandidates[
            Math.floor(Math.random() * this.validSpawnCandidates.length)
          ]
        : farthestIdx;

    const base = this.breachSpawnPoints[chosenIdx];
    const target = out ?? new THREE.Vector3();
    // Slight 1.2m lateral jitter inward toward street center so squads don't stack on 1 pixel
    const jitterX = (Math.random() - 0.5) * 1.6 - Math.sign(base.x) * 0.6;
    const jitterZ = (Math.random() - 0.5) * 1.6 - Math.sign(base.z) * 0.6;
    target.set(base.x + jitterX, 0, base.z + jitterZ);
    this.resolveCircleCollision(target, 0.55);
    return target;
  }

  public getSpawnPoints(): readonly THREE.Vector3[] {
    return this.breachSpawnPoints;
  }

  public getPlayerSpawnPoint(out?: THREE.Vector3): THREE.Vector3 {
    return (out ?? new THREE.Vector3()).set(0, 0, 3.5);
  }

  /**
   * Returns a live cinematic orbiting/breathing 3D camera pose framing Checkpoint Alpha,
   * burning oil drums, wet asphalt reflections, and the Survivor hero stand spot for the Main Menu!
   */
  public getMainMenuCameraPose(
    elapsedSec: number,
    outPosition?: THREE.Vector3,
    outLookAt?: THREE.Vector3
  ): { position: THREE.Vector3; lookAt: THREE.Vector3 } {
    const pos = outPosition ?? this._menuCamPos;
    const look = outLookAt ?? this._menuLookAt;

    const sway = Math.sin(elapsedSec * 0.28) * 3.4;
    const breathe = Math.cos(elapsedSec * 0.45) * 0.22;

    pos.set(4.8 + sway, 2.35 + breathe, 8.8 - Math.cos(elapsedSec * 0.28) * 1.4);
    look.set(-1.4, 1.45, -10.5);

    return { position: pos, lookAt: look };
  }

  // ---------------------------------------------------------------------------
  // Per-Frame Dynamic Environment Animation
  // ---------------------------------------------------------------------------

  public update(dt: number): void {
    const clampedDt = Math.min(0.1, Math.max(0, dt));
    this.elapsedTime += clampedDt;
    const t = this.elapsedTime;

    // 1. Flickering burning oil drums & animated flame cones
    for (let i = 0; i < this.burningDrums.length; i++) {
      const d = this.burningDrums[i];
      const flicker =
        Math.sin(t * 11.3 + d.phase) * 0.42 +
        Math.sin(t * 23.7 + d.phase * 1.7) * 0.24;
      d.light.intensity = Math.max(1.8, d.baseIntensity + flicker);

      const sy = 0.92 + Math.sin(t * 14.5 + d.phase) * 0.16;
      const sxz = 0.95 + Math.cos(t * 12.1 + d.phase) * 0.09;
      d.outerFlame.scale.set(sxz, sy, sxz);
      d.outerFlame.rotation.y += clampedDt * 2.5;
      d.innerFlame.scale.set(sxz * 0.9, 1.0 + Math.cos(t * 17.0 + d.phase) * 0.18, sxz * 0.9);
    }

    // 2. Abandoned Ambulance rotating/alternating Red & Blue emergency beacons
    const emergencyCycle = Math.sin(t * 7.5);
    if (emergencyCycle >= 0) {
      this.ambulanceRedLight.intensity = 4.2 * emergencyCycle;
      this.ambulanceBlueLight.intensity = 0.15;
      this.ambulanceRedBulbMat.color.setHex(0xff3333);
      this.ambulanceBlueBulbMat.color.setHex(0x132b52);
    } else {
      const bVal = -emergencyCycle;
      this.ambulanceRedLight.intensity = 0.15;
      this.ambulanceBlueLight.intensity = 4.2 * bVal;
      this.ambulanceRedBulbMat.color.setHex(0x4a1212);
      this.ambulanceBlueBulbMat.color.setHex(0x3399ff);
    }

    // 3. Damaged flickering streetlamp
    if (this.flickeringStreetLight && this.flickeringBulbMat) {
      const glitch =
        Math.sin(t * 3.1) > 0.72 && Math.sin(t * 37.0) > 0.1 ? 0.18 : 1.0;
      this.flickeringStreetLight.intensity = 2.6 * glitch;
      this.flickeringBulbMat.color.setHex(glitch < 0.5 ? 0x55442e : 0xffd79a);
    }

    // 4. Active Campaign Mission Nodes animation (pulsing rings, Bio-Cysts, rotating radar dishes)
    for (let i = 0; i < this.missionNodeList.length; i++) {
      const v = this.missionNodeList[i];
      if (!v.state.visible) continue;

      if (v.ringMesh.visible) {
        const pulse = 0.94 + Math.sin(t * 4.2 + i) * 0.08;
        v.ringMesh.scale.set(pulse, pulse, 1);
        v.ringMat.opacity = 0.55 + Math.sin(t * 4.2 + i) * 0.25;
      }

      if (v.animatedPart) {
        if (v.state.type === 'bio_cyst' && !v.state.completed) {
          const heartbeat = 1.0 + Math.sin(t * 5.2 + i) * 0.11;
          v.animatedPart.scale.set(heartbeat, heartbeat * 1.05, heartbeat);
          v.beaconMat.emissiveIntensity = 1.9 + Math.sin(t * 5.2 + i) * 0.75;
        } else if (v.state.type === 'radio_uplink') {
          v.animatedPart.rotation.y += clampedDt * (v.state.completed ? 1.8 : 0.75);
        } else if (v.state.type === 'generator' && v.state.completed) {
          v.animatedPart.rotation.x += clampedDt * 9.0;
        }
      }
    }

    // 5. Explosive Red Barrels respawn timers
    for (let i = 0; i < this.barrels.length; i++) {
      const bv = this.barrels[i];
      if (bv.state.active) {
        if (bv.group.scale.x < 1) {
          const nextS = Math.min(1, bv.group.scale.x + clampedDt * 4);
          bv.group.scale.setScalar(nextS);
        }
        continue;
      }

      bv.state.respawnTimer -= clampedDt;
      if (bv.state.respawnTimer <= 0) {
        bv.state.active = true;
        bv.state.health = bv.state.maxHealth;
        bv.group.visible = true;
        bv.group.scale.setScalar(0.15);
        this.cylinderColliders[bv.colliderIndex].blocksMovement = true;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Internal Geometry & Analytical Ray Helpers
  // ---------------------------------------------------------------------------

  private addSolidBox(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    castShadow: boolean,
    receiveShadow: boolean
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    this.root.add(mesh);

    this.addBoxColliderOnly(x, y, z, w, h, d, true, true);
    return mesh;
  }

  private addBoxColliderOnly(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    blocksMovement: boolean,
    blocksRay: boolean
  ): void {
    this.boxColliders.push({
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minY: y - h * 0.5,
      maxY: y + h * 0.5,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      blocksMovement,
      blocksRay,
    });
  }

  private intersectRayCylinder(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    cx: number,
    cz: number,
    radius: number,
    minY: number,
    maxY: number,
    maxDist: number,
    outNormal?: THREE.Vector3
  ): number | null {
    const ox = origin.x - cx;
    const oz = origin.z - cz;
    const dx = dir.x;
    const dz = dir.z;

    const a = dx * dx + dz * dz;
    if (a < 1e-8) return null;

    const b = 2 * (ox * dx + oz * dz);
    const c = ox * ox + oz * oz - radius * radius;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;

    const sqrtDisc = Math.sqrt(disc);
    const t = (-b - sqrtDisc) / (2 * a);
    if (t < 0 || t >= maxDist) return null;

    const hitY = origin.y + dir.y * t;
    if (hitY < minY || hitY > maxY) return null;

    if (outNormal) {
      const hx = ox + dx * t;
      const hz = oz + dz * t;
      const invR = 1 / Math.max(1e-5, radius);
      outNormal.set(hx * invR, 0, hz * invR);
    }
    return t;
  }

  /** Mission theme hook: add decorative object under parent with an optional blocking box collider. */
  public addDecor(
    parent: THREE.Object3D,
    obj: THREE.Object3D,
    collider?: { w: number; h: number; d: number },
  ): BoxCollider | null {
    parent.add(obj);
    if (!collider) return null;
    const c: BoxCollider = {
      minX: obj.position.x - collider.w * 0.5,
      maxX: obj.position.x + collider.w * 0.5,
      minY: 0,
      maxY: collider.h,
      minZ: obj.position.z - collider.d * 0.5,
      maxZ: obj.position.z + collider.d * 0.5,
      blocksMovement: true,
      blocksRay: true,
    };
    this.boxColliders.push(c);
    return c;
  }

  public removeDecorColliders(list: readonly BoxCollider[]): void {
    for (const c of list) {
      const i = this.boxColliders.indexOf(c);
      if (i >= 0) this.boxColliders.splice(i, 1);
    }
  }

  public dispose(): void {
    this.expansion?.dispose();
    this.scene.remove(this.root);
  }
}
