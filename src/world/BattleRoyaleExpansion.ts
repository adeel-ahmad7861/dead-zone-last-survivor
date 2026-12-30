import * as THREE from 'three';
import { ModelCache } from '../graphics/ModelCache';
import type { PBRTextureForge } from '../graphics/PBRTextureForge';

export interface ExpansionColliderAPI {
  addSolidBox(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    blocksMovement?: boolean,
    blocksRay?: boolean,
  ): THREE.Mesh;
  addBoxColliderOnly(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    blocksMovement: boolean,
    blocksRay: boolean,
  ): void;
  addCylinderCollider(
    x: number,
    z: number,
    radius: number,
    minY: number,
    maxY: number,
    blocksMovement?: boolean,
    blocksRay?: boolean,
  ): void;
  addSpawnPoint(x: number, z: number): void;
}

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Expands the core Quarantine Sector 07 city into a 250x250m multi-biome
 * Battle Royale arena: City (enterable buildings), Military Base (NW),
 * Pine Forest (NE), River & Steel Bridge (SE), Industrial Ruins (SW),
 * instanced grass/trees/debris, and wrecked de-badged GLB car cover.
 */
export class BattleRoyaleExpansion {
  public readonly group = new THREE.Group();
  private grassMesh: THREE.InstancedMesh | null = null;
  private debrisMesh: THREE.InstancedMesh | null = null;
  private carsLoaded = false;
  private disposed = false;
  private readonly carPlacements: {
    url: string;
    x: number;
    z: number;
    rotY: number;
    tiltZ: number;
  }[] = [
    { url: './models/wreck_patrol.glb', x: 11, z: -26, rotY: 0.42, tiltZ: 0.06 },
    { url: './models/wreck_fastback.glb', x: -12, z: -38, rotY: -0.78, tiltZ: -0.05 },
    { url: './models/wreck_patrol.glb', x: -58, z: -56, rotY: 1.15, tiltZ: 0.04 },
    { url: './models/wreck_fastback.glb', x: 86, z: 88, rotY: 1.48, tiltZ: -0.04 },
    { url: './models/wreck_patrol.glb', x: -72, z: 74, rotY: 2.3, tiltZ: 0.07 },
    { url: './models/wreck_fastback.glb', x: 56, z: -62, rotY: -1.1, tiltZ: -0.06 },
  ];

  constructor(
    private readonly forge: PBRTextureForge,
    private readonly api: ExpansionColliderAPI,
  ) {
    this.group.name = 'BattleRoyale250m';
    this.buildExtendedGroundAndRoads();
    this.buildOuterPerimeterWalls();
    this.buildEnterableBuildings();
    this.buildMilitaryBaseNW();
    this.buildForestBiomeNE();
    this.buildRiverAndBridgeSE();
    this.buildIndustrialRuinsSW();
    this.buildInstancedGrassAndDebris();
    this.placeWreckedCarCover();
  }

  public setLowQuality(isLow: boolean): void {
    if (this.grassMesh) this.grassMesh.visible = !isLow;
    if (this.debrisMesh) {
      this.debrisMesh.count = isLow ? 60 : 180;
    }
  }

  public dispose(): void {
    this.disposed = true;
  }

  private buildExtendedGroundAndRoads(): void {
    // 260x260m outer terrain floor (sits slightly below central asphalt so central city overlays cleanly)
    const dirtMat = new THREE.MeshStandardMaterial({
      color: 0x3b3830,
      roughness: 0.94,
      metalness: 0.04,
    });
    const terrainGeo = new THREE.PlaneGeometry(264, 264);
    terrainGeo.rotateX(-Math.PI * 0.5);
    const terrain = new THREE.Mesh(terrainGeo, dirtMat);
    terrain.position.y = -0.02;
    terrain.receiveShadow = true;
    this.group.add(terrain);

    // Biome ground surfaces (NW Military tarmac, NE Forest moss, SE Riverbed, SW Rubble)
    const addPatch = (x: number, z: number, w: number, d: number, color: number, roughness = 0.92) => {
      const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.06 });
      const geo = new THREE.PlaneGeometry(w, d);
      geo.rotateX(-Math.PI * 0.5);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, -0.008, z);
      mesh.receiveShadow = true;
      this.group.add(mesh);
    };
    addPatch(-88, -88, 72, 72, 0x34383d, 0.85); // NW Military base concrete pad
    addPatch(88, -88, 76, 76, 0x2b3b24, 0.96);  // NE Forest grass/earth
    addPatch(-88, 88, 74, 74, 0x3e3730, 0.94);  // SW Industrial ruins dirt
    addPatch(88, 88, 76, 76, 0x2c362e, 0.92);   // SE Riverside bank

    // Extended North-South & East-West highways ONLY outside central city (+/-52m..122m) to prevent Z-fighting
    const roadMat = this.forge.getAsphaltMaterial(1, 8, true);
    const addHighwayStub = (x: number, z: number, w: number, d: number, rotY = 0) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roadMat);
      m.rotation.x = -Math.PI * 0.5;
      m.rotation.y = rotY;
      m.position.set(x, 0.012, z);
      m.receiveShadow = true;
      this.group.add(m);
    };
    addHighwayStub(0, -87, 15.5, 70, 0);
    addHighwayStub(0, 87, 15.5, 70, 0);
    addHighwayStub(-87, 0, 15.5, 70, Math.PI * 0.5);
    addHighwayStub(87, 0, 15.5, 70, Math.PI * 0.5);
  }

  private buildOuterPerimeterWalls(): void {
    const concreteMat = this.forge.getWeatheredConcreteMaterial(8, 2);
    const wallH = 6.5;
    const wallT = 3.0;
    const span = 254;
    const d = 125.5;
    this.api.addSolidBox(0, wallH * 0.5, -d, span, wallH, wallT, concreteMat, true, true);
    this.api.addSolidBox(0, wallH * 0.5, d, span, wallH, wallT, concreteMat, true, true);
    this.api.addSolidBox(-d, wallH * 0.5, 0, wallT, wallH, span, concreteMat, true, true);
    this.api.addSolidBox(d, wallH * 0.5, 0, wallT, wallH, span, concreteMat, true, true);

    // Extra outer spawn points across the 4 biomes
    const extraSpawns: [number, number][] = [
      [-76, -68], [-92, -96], [76, -74], [96, -94],
      [-78, 74], [-98, 92], [72, 74], [96, 94],
      [0, -96], [0, 96], [-96, 0], [96, 0],
    ];
    for (const [sx, sz] of extraSpawns) {
      this.api.addSpawnPoint(sx, sz);
    }
  }

  /**
   * Builds a walk-in enterable building with real doorways, interior floor,
   * roof slab, and wall colliders so the player can enter, take cover, and shoot out.
   */
  private buildEnterableStructure(
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    wallMat: THREE.Material,
    floorMat: THREE.Material,
  ): void {
    const t = 0.55;
    const doorW = 3.2;

    // Interior floor
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), floorMat);
    floor.position.set(cx, 0.08, cz);
    floor.receiveShadow = true;
    this.group.add(floor);

    // Roof slab
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.35, d + 0.4), wallMat);
    roof.position.set(cx, h + 0.18, cz);
    roof.castShadow = true;
    roof.receiveShadow = true;
    this.group.add(roof);

    // Back wall (North, solid) & Right wall (East, solid)
    this.api.addSolidBox(cx, h * 0.5, cz - d * 0.5, w, h, t, wallMat, true, true);
    this.api.addSolidBox(cx + w * 0.5, h * 0.5, cz, t, h, d, wallMat, true, true);

    // Front wall (South, with centered open doorway)
    const segW = (w - doorW) * 0.5;
    this.api.addSolidBox(cx - (doorW + segW) * 0.5, h * 0.5, cz + d * 0.5, segW, h, t, wallMat, true, true);
    this.api.addSolidBox(cx + (doorW + segW) * 0.5, h * 0.5, cz + d * 0.5, segW, h, t, wallMat, true, true);
    // Lintel over doorway
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW, 1.1, t), wallMat);
    lintel.position.set(cx, h - 0.55, cz + d * 0.5);
    this.group.add(lintel);

    // Left wall (West, with centered open doorway)
    const segD = (d - doorW) * 0.5;
    this.api.addSolidBox(cx - w * 0.5, h * 0.5, cz - (doorW + segD) * 0.5, t, h, segD, wallMat, true, true);
    this.api.addSolidBox(cx - w * 0.5, h * 0.5, cz + (doorW + segD) * 0.5, t, h, segD, wallMat, true, true);

    // Interior warm tactical light so inside is readable
    const interiorLight = new THREE.PointLight(0xffb463, 2.2, 14, 1.8);
    interiorLight.position.set(cx, h - 0.7, cz);
    this.group.add(interiorLight);
  }

  private buildEnterableBuildings(): void {
    const concreteMat = this.forge.getWeatheredConcreteMaterial(3, 2);
    const brickMat = this.forge.getBrickMaterial(3, 2);
    const floorMat = this.forge.getSidewalkMaterial(4, 4);

    // 1. South Boulevard Tactical Safe-House (clear of central city buildings, zero overlap!)
    this.buildEnterableStructure(18, 68, 10, 10, 4.2, brickMat, floorMat);
    // 2. Military Command Bunker (NW Military Base)
    this.buildEnterableStructure(-82, -80, 14, 10, 4.4, concreteMat, floorMat);
    // 3. Industrial Warehouse (SW Ruins)
    this.buildEnterableStructure(-82, 82, 16, 12, 5.2, brickMat, floorMat);
  }

  private buildMilitaryBaseNW(): void {
    const steelMat = this.forge.getGunmetalMaterial();
    const crateMat = this.forge.getMilitaryCrateMaterial();
    const concreteMat = this.forge.getWeatheredConcreteMaterial(2, 2);
    const hazardMat = this.forge.getHazardStripeMaterial(4, 1);

    // Shipping containers arranged as tactical lanes
    const containers: [number, number, number, number, number][] = [
      [-64, -70, 6.2, 2.7, 2.5],
      [-64, -92, 6.2, 2.7, 2.5],
      [-98, -68, 2.5, 2.7, 6.2],
      [-104, -96, 6.2, 2.7, 2.5],
    ];
    for (const [x, z, w, h, d] of containers) {
      this.api.addSolidBox(x, h * 0.5, z, w, h, d, steelMat, true, true);
    }

    // Military Watchtower (NW corner)
    this.api.addSolidBox(-106, 4.5, -106, 3.2, 9.0, 3.2, concreteMat, true, true);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.4, 4.4), steelMat);
    cab.position.set(-106, 10.2, -106);
    cab.castShadow = true;
    this.group.add(cab);

    // Helipad markings (non-blocking flat pad)
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.8, 0.1, 24), concreteMat);
    pad.position.set(-66, 0.05, -106);
    pad.receiveShadow = true;
    this.group.add(pad);
    const ring = new THREE.Mesh(new THREE.RingGeometry(5.6, 6.2, 28), hazardMat);
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.set(-66, 0.12, -106);
    this.group.add(ring);

    // Supply crate clusters
    this.api.addSolidBox(-72, 0.8, -62, 2.2, 1.6, 1.8, crateMat, true, true);
    this.api.addSolidBox(-92, 0.8, -82, 2.2, 1.6, 1.8, crateMat, true, true);
  }

  private buildForestBiomeNE(): void {
    const rng = seededRng(202607);
    const treeCount = 88;
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 3.6, 7);
    const crown1Geo = new THREE.ConeGeometry(2.3, 5.2, 8);
    const crown2Geo = new THREE.ConeGeometry(1.7, 4.2, 8);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x423022, roughness: 0.95 });
    const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x254022, roughness: 0.88 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x2f502a, roughness: 0.86 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns1 = new THREE.InstancedMesh(crown1Geo, leafMat1, treeCount);
    const crowns2 = new THREE.InstancedMesh(crown2Geo, leafMat2, treeCount);
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    crowns1.castShadow = true;
    crowns2.castShadow = true;

    const dummy = new THREE.Object3D();
    let placed = 0;

    for (let i = 0; i < 240 && placed < treeCount; i++) {
      // Cluster mainly in NE forest + scattered along outer edges
      const inNE = placed < 64;
      const x = inNE ? 58 + rng() * 58 : (rng() > 0.5 ? 1 : -1) * (62 + rng() * 56);
      const z = inNE ? -(58 + rng() * 58) : (rng() > 0.5 ? 1 : -1) * (62 + rng() * 56);
      // Keep roads, military pad, river, and enterable buildings clear
      if (Math.abs(x) < 14 || Math.abs(z) < 14) continue;
      if (x < -55 && z < -55) continue; // NW Military Base
      if (x > 55 && z > 55) continue;   // SE River & Bridge
      if (x < -68 && x > -96 && z > 68 && z < 96) continue; // SW Warehouse

      const s = 0.85 + rng() * 0.55;
      dummy.position.set(x, 1.8 * s, z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(x, 4.6 * s, z);
      dummy.updateMatrix();
      crowns1.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(x, 7.1 * s, z);
      dummy.updateMatrix();
      crowns2.setMatrixAt(placed, dummy.matrix);

      this.api.addCylinderCollider(x, z, 0.45 * s, 0, 4.2 * s, true, true);
      placed++;
    }

    trunks.count = placed;
    crowns1.count = placed;
    crowns2.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    crowns1.instanceMatrix.needsUpdate = true;
    crowns2.instanceMatrix.needsUpdate = true;
    this.group.add(trunks, crowns1, crowns2);
  }

  private buildRiverAndBridgeSE(): void {
    const concreteMat = this.forge.getWeatheredConcreteMaterial(4, 2);
    const steelMat = this.forge.getGunmetalMaterial();

    // Reflective dark river canal running N-S through SE quadrant
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x162b38,
      roughness: 0.14,
      metalness: 0.65,
    });
    const river = new THREE.Mesh(new THREE.PlaneGeometry(18, 66), waterMat);
    river.rotation.x = -Math.PI * 0.5;
    river.position.set(88, 0.015, 88);
    river.receiveShadow = true;
    this.group.add(river);

    // Playable Concrete & Steel-Truss Bridge crossing the river at z = 88
    const deck = new THREE.Mesh(new THREE.BoxGeometry(28, 0.35, 11), concreteMat);
    deck.position.set(88, 0.18, 88);
    deck.receiveShadow = true;
    this.group.add(deck);

    // Bridge side guardrails (blocking cover along north/south edges of bridge)
    this.api.addSolidBox(88, 1.0, 82.6, 28, 1.2, 0.55, concreteMat, true, true);
    this.api.addSolidBox(88, 1.0, 93.4, 28, 1.2, 0.55, concreteMat, true, true);

    // Steel truss arches over bridge
    for (const bx of [76, 84, 92, 100]) {
      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 0.45), steelMat);
      postL.position.set(bx, 2.8, 82.6);
      const postR = postL.clone();
      postR.position.z = 93.4;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 11.2), steelMat);
      beam.position.set(bx, 5.3, 88);
      postL.castShadow = postR.castShadow = beam.castShadow = true;
      this.group.add(postL, postR, beam);
    }
  }

  private buildIndustrialRuinsSW(): void {
    const brickMat = this.forge.getBrickMaterial(3, 2);
    const concreteMat = this.forge.getWeatheredConcreteMaterial(2, 2);

    // Broken concrete ruin walls & pillars providing tactical cover
    const walls: [number, number, number, number, number][] = [
      [-62, 66, 7.5, 3.2, 0.8],
      [-68, 102, 0.8, 3.8, 8.5],
      [-104, 72, 0.8, 4.2, 9.0],
      [-102, 104, 8.0, 2.8, 0.8],
    ];
    for (const [x, z, w, h, d] of walls) {
      this.api.addSolidBox(x, h * 0.5, z, w, h, d, brickMat, true, true);
    }
    this.api.addSolidBox(-64, 1.2, 86, 2.6, 2.4, 2.6, concreteMat, true, true);
  }

  private buildInstancedGrassAndDebris(): void {
    const rng = seededRng(9001);

    // 1. Instanced Forest Grass Blades (strictly inside NE forest earth — never on city concrete!)
    const grassCount = 320;
    const grassGeo = new THREE.PlaneGeometry(0.55, 0.55);
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0x2d4421,
      roughness: 0.95,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const grass = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    const dummy = new THREE.Object3D();
    let gPlaced = 0;
    for (let i = 0; i < 600 && gPlaced < grassCount; i++) {
      // Only inside NE Forest biome (x: 58..118, z: -118..-58)
      const x = 58 + rng() * 60;
      const z = -(58 + rng() * 60);
      const s = 0.65 + rng() * 0.8;
      dummy.position.set(x, 0.25 * s, z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      grass.setMatrixAt(gPlaced++, dummy.matrix);
    }
    grass.count = gPlaced;
    grass.instanceMatrix.needsUpdate = true;
    this.grassMesh = grass;
    this.group.add(grass);

    // 2. Instanced Rubble & Debris Chunks (1 draw call for 180 chunks)
    const debrisCount = 180;
    const debrisGeo = new THREE.DodecahedronGeometry(0.45, 0);
    const debrisMat = new THREE.MeshStandardMaterial({
      color: 0x504c47,
      roughness: 0.92,
      metalness: 0.08,
    });
    const debris = new THREE.InstancedMesh(debrisGeo, debrisMat, debrisCount);
    debris.receiveShadow = true;
    for (let i = 0; i < debrisCount; i++) {
      const x = (rng() - 0.5) * 228;
      const z = (rng() - 0.5) * 228;
      const sx = 0.5 + rng() * 1.3;
      const sy = 0.35 + rng() * 0.7;
      const sz = 0.5 + rng() * 1.3;
      dummy.position.set(x, 0.22 * sy, z);
      dummy.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      debris.setMatrixAt(i, dummy.matrix);
    }
    debris.instanceMatrix.needsUpdate = true;
    this.debrisMesh = debris;
    this.group.add(debris);
  }

  /**
   * Reserves static cover colliders immediately; call loadWreckedCarVisuals() after gameplayStart
   * to keep initial download size under CrazyGames' 20 MB mobile threshold.
   */
  private placeWreckedCarCover(): void {
    for (const p of this.carPlacements) {
      const swapped = Math.abs(Math.sin(p.rotY)) > 0.7;
      const w = swapped ? 2.1 : 4.5;
      const d = swapped ? 4.5 : 2.1;
      this.api.addBoxColliderOnly(p.x, 0.85, p.z, w, 1.7, d, true, true);
    }
  }

  public loadWreckedCarVisuals(): void {
    if (this.carsLoaded || this.disposed) return;
    this.carsLoaded = true;
    for (const p of this.carPlacements) {
      void ModelCache.load(p.url).then((entry) => {
        if (!entry || this.disposed) return;
        const car = ModelCache.instantiate(entry, 1.55, {
          stripBrands: true,
          weatherWreck: true,
        });
        car.position.set(p.x, -0.05, p.z);
        car.rotation.set(0, p.rotY, p.tiltZ);
        this.group.add(car);
      });
    }
  }
}
