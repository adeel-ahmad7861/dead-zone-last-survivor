import * as THREE from 'three';

export type MaterialPresetName =
  | 'wet_asphalt'
  | 'asphalt_plain'
  | 'sidewalk_concrete'
  | 'weathered_concrete'
  | 'building_facade'
  | 'building_facade_warm'
  | 'red_brick'
  | 'rusted_corrugated_metal'
  | 'hazard_stripes'
  | 'military_olive_crate'
  | 'woven_sandbag'
  | 'brushed_gunmetal'
  | 'tactical_polymer'
  | 'zombie_skin'
  | 'zombie_skin_runner'
  | 'zombie_skin_tank'
  | 'zombie_skin_mutant'
  | 'bio_pustule_orange'
  | 'bio_pustule_green'
  | 'explosive_barrel'
  | 'burned_vehicle';

export interface PBRTextureSet {
  map?: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  metalnessMap?: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

/**
 * Deterministic fast PRNG so procedural textures look crisp, detailed, and consistent.
 */
class SeededRng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0 || 1;
  }

  next(): number {
    let x = this.state;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.state = x >>> 0;
    return this.state / 0xffffffff;
  }

  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }
}

/**
 * Procedural offscreen HTML5 <canvas> PBR Texture & Material Forge.
 * Produces cached CanvasTexture sets (albedo, bump, roughness, metalness, emissive)
 * with proper repeat wrapping, sRGB/Linear color spaces, and anisotropic filtering.
 * Gracefully degrades in headless/JSDOM test environments where 2D canvas context is unavailable.
 */
export class PBRTextureForge {
  private static instance: PBRTextureForge | null = null;

  private maxAnisotropy: number;
  private readonly textureSetCache = new Map<string, PBRTextureSet>();
  private readonly materialCache = new Map<string, THREE.MeshStandardMaterial>();
  private readonly signTextureCache = new Map<string, THREE.CanvasTexture | null>();
  private readonly allTextures: THREE.CanvasTexture[] = [];

  constructor(maxAnisotropy = 8) {
    this.maxAnisotropy = Math.max(1, maxAnisotropy);
    if (!PBRTextureForge.instance) {
      PBRTextureForge.instance = this;
    }
  }

  public static getInstance(maxAnisotropy = 8): PBRTextureForge {
    if (!PBRTextureForge.instance) {
      PBRTextureForge.instance = new PBRTextureForge(maxAnisotropy);
    }
    return PBRTextureForge.instance;
  }

  public setMaxAnisotropy(anisotropy: number): void {
    this.maxAnisotropy = Math.max(1, anisotropy);
    for (let i = 0; i < this.allTextures.length; i++) {
      this.allTextures[i].anisotropy = this.maxAnisotropy;
      this.allTextures[i].needsUpdate = true;
    }
  }

  /**
   * Generic preset accessor with tile repeat caching.
   */
  public getMaterial(
    preset: MaterialPresetName,
    repeatX = 1,
    repeatY = 1
  ): THREE.MeshStandardMaterial {
    switch (preset) {
      case 'wet_asphalt':
        return this.getAsphaltMaterial(repeatX, repeatY, true);
      case 'asphalt_plain':
        return this.getAsphaltMaterial(repeatX, repeatY, false);
      case 'sidewalk_concrete':
        return this.getSidewalkMaterial(repeatX, repeatY);
      case 'weathered_concrete':
        return this.getWeatheredConcreteMaterial(repeatX, repeatY);
      case 'building_facade':
        return this.getBuildingFacadeMaterial(repeatX, repeatY, 0.14);
      case 'building_facade_warm':
        return this.getBuildingFacadeMaterial(repeatX, repeatY, 0.28);
      case 'red_brick':
        return this.getBrickMaterial(repeatX, repeatY);
      case 'rusted_corrugated_metal':
        return this.getCorrugatedMetalMaterial(repeatX, repeatY);
      case 'hazard_stripes':
        return this.getHazardStripeMaterial(repeatX, repeatY);
      case 'military_olive_crate':
        return this.getMilitaryCrateMaterial(repeatX, repeatY);
      case 'woven_sandbag':
        return this.getSandbagMaterial(repeatX, repeatY);
      case 'brushed_gunmetal':
        return this.getGunmetalMaterial();
      case 'tactical_polymer':
        return this.getTacticalPolymerMaterial();
      case 'zombie_skin':
        return this.getZombieSkinMaterial('walker');
      case 'zombie_skin_runner':
        return this.getZombieSkinMaterial('runner');
      case 'zombie_skin_tank':
        return this.getZombieSkinMaterial('tank');
      case 'zombie_skin_mutant':
        return this.getZombieSkinMaterial('mutant');
      case 'bio_pustule_orange':
        return this.getBioPustuleMaterial(0xff6b1a, 2.4);
      case 'bio_pustule_green':
        return this.getBioPustuleMaterial(0x74ff2e, 2.2);
      case 'explosive_barrel':
        return this.getExplosiveBarrelMaterial();
      case 'burned_vehicle':
        return this.getBurnedVehicleMaterial(0x2a2f35);
    }
  }

  /**
   * 1. Cracked wet urban asphalt with optional painted lane markings, grime,
   * and glossy puddle patches (low roughness in puddles so streetlights & muzzle flashes reflect).
   */
  public getAsphaltMaterial(
    repeatX = 8,
    repeatY = 8,
    withLaneMarkings = true
  ): THREE.MeshStandardMaterial {
    const key = `asphalt_${withLaneMarkings ? 'lanes' : 'plain'}_${repeatX}_${repeatY}`;
    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const baseKey = `set_asphalt_${withLaneMarkings ? 'lanes' : 'plain'}`;
    let set = this.textureSetCache.get(baseKey);
    if (!set) {
      set = this.buildAsphaltSet(512, withLaneMarkings);
      this.textureSetCache.set(baseKey, set);
    }

    const cloned = this.cloneTextureSetWithRepeat(set, repeatX, repeatY);
    const mat = new THREE.MeshStandardMaterial({
      color: cloned.map ? 0xffffff : 0x1d2026,
      map: cloned.map ?? null,
      bumpMap: cloned.bumpMap ?? null,
      bumpScale: 0.035,
      roughnessMap: cloned.roughnessMap ?? null,
      roughness: 0.92,
      metalness: 0.08,
    });

    this.materialCache.set(key, mat);
    return mat;
  }

  /**
   * 2. Concrete sidewalks with expansion joints, aggregate grain, curb wear, and damp patches.
   */
  public getSidewalkMaterial(repeatX = 4, repeatY = 4): THREE.MeshStandardMaterial {
    const key = `sidewalk_${repeatX}_${repeatY}`;
    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const baseKey = 'set_sidewalk';
    let set = this.textureSetCache.get(baseKey);
    if (!set) {
      set = this.buildSidewalkSet(256);
      this.textureSetCache.set(baseKey, set);
    }

    const cloned = this.cloneTextureSetWithRepeat(set, repeatX, repeatY);
    const mat = new THREE.MeshStandardMaterial({
      color: cloned.map ? 0xffffff : 0x4b5058,
      map: cloned.map ?? null,
      bumpMap: cloned.bumpMap ?? null,
      bumpScale: 0.028,
      roughnessMap: cloned.roughnessMap ?? null,
      roughness: 0.86,
      metalness: 0.04,
    });

    this.materialCache.set(key, mat);
    return mat;
  }

  /**
   * 3. Weathered brutalist concrete for columns, barriers, bunkers, and rubble.
   */
  public getWeatheredConcreteMaterial(repeatX = 2, repeatY = 2): THREE.MeshStandardMaterial {
    const key = `weathered_concrete_${repeatX}_${repeatY}`;
    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const baseKey = 'set_weathered_concrete';
    let set = this.textureSetCache.get(baseKey);
    if (!set) {
      set = this.buildWeatheredConcreteSet(256);
      this.textureSetCache.set(baseKey, set);
    }

    const cloned = this.cloneTextureSetWithRepeat(set, repeatX, repeatY);
    const mat = new THREE.MeshStandardMaterial({
      color: cloned.map ? 0xffffff : 0x565a60,
      map: cloned.map ?? null,
      bumpMap: cloned.bumpMap ?? null,
      bumpScale: 0.045,
      roughnessMap: cloned.roughnessMap ?? null,
      roughness: 0.9,
      metalness: 0.05,
    });

    this.materialCache.set(key, mat);
    return mat;
  }

  /**
   * 4. Multi-story weathered concrete building facade with recessed dark/lit window grids & emissive map.
   */
  public getBuildingFacadeMaterial(
    repeatX = 2,
    repeatY = 3,
    litChance = 0.15
  ): THREE.MeshStandardMaterial {
    const bucket = litChance > 0.2 ? 'warm' : 'dim';
    const key = `facade_${bucket}_${repeatX}_${repeatY}`;
    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const baseKey = `set_facade_${bucket}`;
    let set = this.textureSetCache.get(baseKey);
    if (!set) {
      set = this.buildFacadeSet(512, litChance, bucket === 'warm' ? 9103 : 4409);
      this.textureSetCache.set(baseKey, set);
    }

    const cloned = this.cloneTextureSetWithRepeat(set, repeatX, repeatY);
    const mat = new THREE.MeshStandardMaterial({
      color: cloned.map ? 0xffffff : 0x353941,
      map: cloned.map ?? null,
      bumpMap: cloned.bumpMap ?? null,
      bumpScale: 0.05,
      roughnessMap: cloned.roughnessMap ?? null,
      roughness: 0.85,
      metalness: 0.12,
      emissive: new THREE.Color(0xffb35c),
      emissiveMap: cloned.emissiveMap ?? null,
      emissiveIntensity: cloned.emissiveMap ? 1.35 : 0.0,
    });

    this.materialCache.set(key, mat);
    return mat;
  }

  /**
   * 5. Exposed red brick with mortar grooves and soot stains.
   */
  public getBrickMaterial(repeatX = 3, repeatY = 3): THREE.MeshStandardMaterial {
    const key = `brick_${repeatX}_${repeatY}`;
    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const baseKey = 'set_brick';
    let set = this.textureSetCache.get(baseKey);
    if (!set) {
      set = this.buildBrickSet(256);
      this.textureSetCache.set(baseKey, set);
    }

    const cloned = this.cloneTextureSetWithRepeat(set, repeatX, repeatY);
    const mat = new THREE.MeshStandardMaterial({
      color: cloned.map ? 0xffffff : 0x6a2f26,
      map: cloned.map ?? null,
      bumpMap: cloned.bumpMap ?? null,
      bumpScale: 0.05,
      roughnessMap: cloned.roughnessMap ?? null,
      roughness: 0.88,
      metalness: 0.03,
    });

    this.materialCache.set(key, mat);
    return mat;
  }

  /**
   * 6. Rusted corrugated sheet metal for barricades, shanties, and checkpoint walls.
   */
  public getCorrugatedMetalMaterial(repeatX = 2, repeatY = 2): THREE.MeshStandardMaterial {
    const key = `corrugated_${repeatX}_${repeatY}`;
    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const baseKey = 'set_corrugated';
    let set = this.textureSetCache.get(baseKey);
    if (!set) {
      set = this.buildCorrugatedMetalSet(256);
      this.textureSetCache.set(baseKey, set);
    }

    const cloned = this.cloneTextureSetWithRepeat(set, repeatX, repeatY);
    const mat = new THREE.MeshStandardMaterial({
      color: cloned.map ? 0xffffff : 0x4b4642,
      map: cloned.map ?? null,
      bumpMap: cloned.bumpMap ?? null,
      bumpScale: 0.06,
      roughnessMap: cloned.roughnessMap ?? null,
      metalnessMap: cloned.metalnessMap ?? null,
      roughness: 0.72,
      metalness: 0.75,
    });

    this.materialCache.set(key, mat);
    return mat;
  }

  /**
   * 7. Caution black/amber diagonal hazard stripes with worn paint scratches.
   */
  public getHazardStripeMaterial(repeatX = 2, repeatY = 1): THREE.MeshStandardMaterial {
    const key = `hazard_${repeatX}_${repeatY}`;
    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const baseKey = 'set_hazard';
    let set = this.textureSetCache.get(baseKey);
    if (!set) {
      set = this.buildHazardStripeSet(256);
      this.textureSetCache.set(baseKey, set);
    }

    const cloned = this.cloneTextureSetWithRepeat(set, repeatX, repeatY);
    const mat = new THREE.MeshStandardMaterial({
      color: cloned.map ? 0xffffff : 0xd99b00,
      map: cloned.map ?? null,
      bumpMap: cloned.bumpMap ?? null,
      bumpScale: 0.02,
      roughnessMap: cloned.roughnessMap ?? null,
      roughness: 0.58,
      metalness: 0.25,
    });

    this.materialCache.set(key, mat);
    return mat;
  }

  /**
   * 8. Military olive drab crates with stencil frames, metal latches, and edge wear.
   */
  public getMilitaryCrateMaterial(repeatX = 1, repeatY = 1): THREE.MeshStandardMaterial {
    const key = `mil_crate_${repeatX}_${repeatY}`;
    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const baseKey = 'set_mil_crate';
    let set = this.textureSetCache.get(baseKey);
    if (!set) {
      set = this.buildMilitaryCrateSet(256);
      this.textureSetCache.set(baseKey, set);
    }

    const cloned = this.cloneTextureSetWithRepeat(set, repeatX, repeatY);
    const mat = new THREE.MeshStandardMaterial({
      color: cloned.map ? 0xffffff : 0x3f4a32,
      map: cloned.map ?? null,
      bumpMap: cloned.bumpMap ?? null,
      bumpScale: 0.035,
      roughnessMap: cloned.roughnessMap ?? null,
      metalnessMap: cloned.metalnessMap ?? null,
      roughness: 0.74,
      metalness: 0.35,
    });

    this.materialCache.set(key, mat);
    return mat;
  }

  /**
   * 9. Woven burlap sandbags with cross-weave bump and dusty earth shading.
   */
  public getSandbagMaterial(repeatX = 2, repeatY = 1): THREE.MeshStandardMaterial {
    const key = `sandbag_${repeatX}_${repeatY}`;
    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const baseKey = 'set_sandbag';
    let set = this.textureSetCache.get(baseKey);
    if (!set) {
      set = this.buildSandbagSet(128);
      this.textureSetCache.set(baseKey, set);
    }

    const cloned = this.cloneTextureSetWithRepeat(set, repeatX, repeatY);
    const mat = new THREE.MeshStandardMaterial({
      color: cloned.map ? 0xffffff : 0x8a795d,
      map: cloned.map ?? null,
      bumpMap: cloned.bumpMap ?? null,
      bumpScale: 0.04,
      roughness: 0.94,
      metalness: 0.02,
    });

    this.materialCache.set(key, mat);
    return mat;
  }

  /**
   * 10. Brushed gunmetal steel for weapon barrels, receivers, floodlight frames, and steel barricades.
   */
  public getGunmetalMaterial(): THREE.MeshStandardMaterial {
    const key = 'gunmetal';
    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const baseKey = 'set_gunmetal';
    let set = this.textureSetCache.get(baseKey);
    if (!set) {
      set = this.buildGunmetalSet(128);
      this.textureSetCache.set(baseKey, set);
    }

    const mat = new THREE.MeshStandardMaterial({
      color: set.map ? 0xffffff : 0x2b3038,
      map: set.map ?? null,
      bumpMap: set.bumpMap ?? null,
      bumpScale: 0.012,
      roughnessMap: set.roughnessMap ?? null,
      roughness: 0.36,
      metalness: 0.88,
    });

    this.materialCache.set(key, mat);
    return mat;
  }

  /**
   * 11. Carbon tactical polymer for stocks, grips, armor plates, and tactical rigs.
   */
  public getTacticalPolymerMaterial(): THREE.MeshStandardMaterial {
    const key = 'tactical_polymer';
    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const baseKey = 'set_polymer';
    let set = this.textureSetCache.get(baseKey);
    if (!set) {
      set = this.buildPolymerSet(128);
      this.textureSetCache.set(baseKey, set);
    }

    const mat = new THREE.MeshStandardMaterial({
      color: set.map ? 0xffffff : 0x181b20,
      map: set.map ?? null,
      bumpMap: set.bumpMap ?? null,
      bumpScale: 0.015,
      roughness: 0.62,
      metalness: 0.18,
    });

    this.materialCache.set(key, mat);
    return mat;
  }

  /**
   * 12. Decayed zombie skin with necrotic veins, mottling, and damp tissue sheen.
   */
  public getZombieSkinMaterial(
    variant: 'walker' | 'runner' | 'tank' | 'exploder' | 'mutant' | 'boss' = 'walker'
  ): THREE.MeshStandardMaterial {
    const key = `zombie_skin_${variant}`;
    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const palette: Record<
      typeof variant,
      { base: [number, number, number]; vein: [number, number, number]; seed: number }
    > = {
      walker: { base: [92, 104, 82], vein: [48, 30, 34], seed: 3001 },
      runner: { base: [108, 86, 82], vein: [120, 22, 24], seed: 3002 },
      tank: { base: [76, 82, 74], vein: [38, 42, 36], seed: 3003 },
      exploder: { base: [88, 94, 66], vein: [175, 92, 20], seed: 3004 },
      mutant: { base: [62, 54, 78], vein: [110, 28, 88], seed: 3005 },
      boss: { base: [56, 48, 54], vein: [155, 24, 30], seed: 3006 },
    };

    const cfg = palette[variant];
    const set = this.buildZombieSkinSet(128, cfg.base, cfg.vein, cfg.seed);
    this.textureSetCache.set(`set_${key}`, set);

    const fallbackHex = (cfg.base[0] << 16) | (cfg.base[1] << 8) | cfg.base[2];
    const mat = new THREE.MeshStandardMaterial({
      color: set.map ? 0xffffff : fallbackHex,
      map: set.map ?? null,
      bumpMap: set.bumpMap ?? null,
      bumpScale: 0.03,
      roughness: 0.68,
      metalness: 0.06,
    });

    this.materialCache.set(key, mat);
    return mat;
  }

  /**
   * 13. Glowing bio-pustule emissive material for Exploders, Bio-Nest Cysts, and Hive cores.
   */
  public getBioPustuleMaterial(
    colorHex = 0xff6b1a,
    emissiveIntensity = 2.3
  ): THREE.MeshStandardMaterial {
    const key = `bio_pustule_${colorHex.toString(16)}_${emissiveIntensity.toFixed(2)}`;
    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const baseKey = `set_pustule_${colorHex.toString(16)}`;
    let set = this.textureSetCache.get(baseKey);
    if (!set) {
      set = this.buildBioPustuleSet(128, colorHex);
      this.textureSetCache.set(baseKey, set);
    }

    const color = new THREE.Color(colorHex);
    const mat = new THREE.MeshStandardMaterial({
      color: set.map ? 0xffffff : colorHex,
      map: set.map ?? null,
      bumpMap: set.bumpMap ?? null,
      bumpScale: 0.045,
      emissive: color,
      emissiveMap: set.emissiveMap ?? null,
      emissiveIntensity,
      roughness: 0.32,
      metalness: 0.05,
    });

    this.materialCache.set(key, mat);
    return mat;
  }

  /**
   * Explosive red fuel barrel material with yellow/black hazard band and grime.
   */
  public getExplosiveBarrelMaterial(): THREE.MeshStandardMaterial {
    const key = 'explosive_barrel';
    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const set = this.buildExplosiveBarrelSet(256);
    this.textureSetCache.set('set_explosive_barrel', set);

    const mat = new THREE.MeshStandardMaterial({
      color: set.map ? 0xffffff : 0xb81d1d,
      map: set.map ?? null,
      bumpMap: set.bumpMap ?? null,
      bumpScale: 0.03,
      roughness: 0.52,
      metalness: 0.45,
    });

    this.materialCache.set(key, mat);
    return mat;
  }

  /**
   * Scorched & rusted vehicle body material with custom tint.
   */
  public getBurnedVehicleMaterial(tintHex = 0x2d333b): THREE.MeshStandardMaterial {
    const key = `burned_vehicle_${tintHex.toString(16)}`;
    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const baseKey = 'set_burned_vehicle';
    let set = this.textureSetCache.get(baseKey);
    if (!set) {
      set = this.buildBurnedVehicleSet(256);
      this.textureSetCache.set(baseKey, set);
    }

    const tint = new THREE.Color(tintHex);
    const mat = new THREE.MeshStandardMaterial({
      color: tint,
      map: set.map ?? null,
      bumpMap: set.bumpMap ?? null,
      bumpScale: 0.035,
      roughnessMap: set.roughnessMap ?? null,
      roughness: 0.78,
      metalness: 0.55,
    });

    this.materialCache.set(key, mat);
    return mat;
  }

  /**
   * Generates a crisp luminous quarantine / military checkpoint sign CanvasTexture.
   */
  public getQuarantineSignTexture(
    headline: string,
    subline = 'LETHAL FORCE AUTHORIZED',
    accentColor = '#e03131'
  ): THREE.CanvasTexture | null {
    const cacheKey = `${headline}|${subline}|${accentColor}`;
    if (this.signTextureCache.has(cacheKey)) {
      return this.signTextureCache.get(cacheKey) ?? null;
    }

    const canvas = this.createCanvas(512, 128);
    const ctx = this.get2DContext(canvas);
    if (!canvas || !ctx) {
      this.signTextureCache.set(cacheKey, null);
      return null;
    }

    // Dark weathered metal backing
    ctx.fillStyle = '#0d1015';
    ctx.fillRect(0, 0, 512, 128);

    // Top & bottom hazard stripe bands
    ctx.save();
    for (let x = -32; x < 544; x += 24) {
      ctx.fillStyle = (x / 24) % 2 === 0 ? '#f08c00' : '#14171c';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 14, 0);
      ctx.lineTo(x + 4, 14);
      ctx.lineTo(x - 10, 14);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(x, 114);
      ctx.lineTo(x + 14, 114);
      ctx.lineTo(x + 4, 128);
      ctx.lineTo(x - 10, 128);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Accent border
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 18, 496, 92);

    // Headline text
    ctx.fillStyle = '#f8f9fa';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 28px Impact, "Arial Black", sans-serif';
    ctx.shadowColor = accentColor;
    ctx.shadowBlur = 12;
    ctx.fillText(headline, 256, 52);

    // Subline text
    ctx.shadowBlur = 6;
    ctx.fillStyle = accentColor;
    ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
    ctx.fillText(subline, 256, 86);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    tex.needsUpdate = true;
    this.allTextures.push(tex);
    this.signTextureCache.set(cacheKey, tex);
    return tex;
  }

  // ---------------------------------------------------------------------------
  // Internal Canvas & Texture Helpers
  // ---------------------------------------------------------------------------

  private createCanvas(width: number, height: number): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  private get2DContext(canvas: HTMLCanvasElement | null): CanvasRenderingContext2D | null {
    if (!canvas) return null;
    try {
      return canvas.getContext('2d');
    } catch {
      return null;
    }
  }

  private registerCanvasTexture(
    canvas: HTMLCanvasElement,
    isSRGB: boolean,
    repeatX = 1,
    repeatY = 1
  ): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = this.maxAnisotropy;
    tex.needsUpdate = true;
    this.allTextures.push(tex);
    return tex;
  }

  private cloneTextureSetWithRepeat(
    set: PBRTextureSet,
    repeatX: number,
    repeatY: number
  ): PBRTextureSet {
    const cloneOne = (tex?: THREE.CanvasTexture): THREE.CanvasTexture | undefined => {
      if (!tex) return undefined;
      if (repeatX === 1 && repeatY === 1) return tex;
      const c = tex.clone();
      c.wrapS = THREE.RepeatWrapping;
      c.wrapT = THREE.RepeatWrapping;
      c.repeat.set(repeatX, repeatY);
      c.anisotropy = this.maxAnisotropy;
      c.needsUpdate = true;
      this.allTextures.push(c);
      return c;
    };

    return {
      map: cloneOne(set.map),
      bumpMap: cloneOne(set.bumpMap),
      roughnessMap: cloneOne(set.roughnessMap),
      metalnessMap: cloneOne(set.metalnessMap),
      emissiveMap: cloneOne(set.emissiveMap),
    };
  }

  // ---------------------------------------------------------------------------
  // Procedural Texture Set Builders
  // ---------------------------------------------------------------------------

  private buildAsphaltSet(size: number, withLanes: boolean): PBRTextureSet {
    const albedoC = this.createCanvas(size, size);
    const bumpC = this.createCanvas(size, size);
    const roughC = this.createCanvas(size, size);
    const aCtx = this.get2DContext(albedoC);
    const bCtx = this.get2DContext(bumpC);
    const rCtx = this.get2DContext(roughC);
    if (!albedoC || !bumpC || !roughC || !aCtx || !bCtx || !rCtx) return {};

    const rng = new SeededRng(withLanes ? 1017 : 2029);

    // Base dark wet asphalt
    aCtx.fillStyle = '#1e2127';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#d4d4d4'; // Dry roughness ~0.83
    rCtx.fillRect(0, 0, size, size);

    // Fine aggregate gravel speckles
    for (let i = 0; i < 9500; i++) {
      const x = rng.int(0, size - 1);
      const y = rng.int(0, size - 1);
      const v = rng.int(20, 56);
      const sz = rng.next() > 0.75 ? 2 : 1;
      aCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      aCtx.fillRect(x, y, sz, sz);

      const bv = rng.int(95, 165);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, sz, sz);
    }

    // Tire grime & oil streaks
    for (let i = 0; i < 24; i++) {
      const x = rng.range(0, size);
      const w = rng.range(18, 54);
      const grad = aCtx.createLinearGradient(x, 0, x + w, 0);
      grad.addColorStop(0, 'rgba(10,12,15,0)');
      grad.addColorStop(0.5, 'rgba(10,12,15,0.22)');
      grad.addColorStop(1, 'rgba(10,12,15,0)');
      aCtx.fillStyle = grad;
      aCtx.fillRect(x, 0, w, size);
    }

    // Glossy rain puddles (smooth roughness = dark values on roughnessMap so lights reflect sharply!)
    for (let i = 0; i < 11; i++) {
      const px = rng.range(40, size - 40);
      const py = rng.range(40, size - 40);
      const rx = rng.range(28, 78);
      const ry = rng.range(22, 64);

      // Darken wet asphalt slightly in puddles
      const aGrad = aCtx.createRadialGradient(px, py, rx * 0.15, px, py, rx);
      aGrad.addColorStop(0, 'rgba(10, 13, 18, 0.55)');
      aGrad.addColorStop(0.75, 'rgba(14, 17, 22, 0.28)');
      aGrad.addColorStop(1, 'rgba(18, 21, 26, 0)');
      aCtx.save();
      aCtx.translate(px, py);
      aCtx.scale(1, ry / rx);
      aCtx.fillStyle = aGrad;
      aCtx.beginPath();
      aCtx.arc(0, 0, rx, 0, Math.PI * 2);
      aCtx.fill();
      aCtx.restore();

      // Mirror-smooth roughness center (roughness ~0.08 -> rgb 20) transitioning to damp rim
      const rGrad = rCtx.createRadialGradient(px, py, rx * 0.1, px, py, rx);
      rGrad.addColorStop(0, 'rgba(18, 18, 18, 0.95)');
      rGrad.addColorStop(0.68, 'rgba(36, 36, 36, 0.85)');
      rGrad.addColorStop(1, 'rgba(210, 210, 210, 0)');
      rCtx.save();
      rCtx.translate(px, py);
      rCtx.scale(1, ry / rx);
      rCtx.fillStyle = rGrad;
      rCtx.beginPath();
      rCtx.arc(0, 0, rx, 0, Math.PI * 2);
      rCtx.fill();
      rCtx.restore();

      // Flatten bump inside water puddle
      const bGrad = bCtx.createRadialGradient(px, py, rx * 0.1, px, py, rx * 0.85);
      bGrad.addColorStop(0, 'rgba(128, 128, 128, 0.92)');
      bGrad.addColorStop(1, 'rgba(128, 128, 128, 0)');
      bCtx.save();
      bCtx.translate(px, py);
      bCtx.scale(1, ry / rx);
      bCtx.fillStyle = bGrad;
      bCtx.beginPath();
      bCtx.arc(0, 0, rx * 0.85, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();
    }

    // Jagged stress cracks
    aCtx.strokeStyle = '#0c0e12';
    bCtx.strokeStyle = '#1e1e1e';
    for (let c = 0; c < 14; c++) {
      let cx = rng.range(0, size);
      let cy = rng.range(0, size);
      const lw = rng.range(1.0, 2.4);
      aCtx.lineWidth = lw;
      bCtx.lineWidth = lw + 0.8;
      aCtx.beginPath();
      bCtx.beginPath();
      aCtx.moveTo(cx, cy);
      bCtx.moveTo(cx, cy);
      const steps = rng.int(8, 18);
      for (let s = 0; s < steps; s++) {
        cx += rng.range(-22, 22);
        cy += rng.range(-22, 22);
        aCtx.lineTo(cx, cy);
        bCtx.lineTo(cx, cy);
      }
      aCtx.stroke();
      bCtx.stroke();
    }

    // Worn yellow dashed center lane markings
    if (withLanes) {
      aCtx.fillStyle = 'rgba(208, 158, 44, 0.72)';
      rCtx.fillStyle = 'rgba(150, 150, 150, 0.55)';
      const laneX = size * 0.5 - 7;
      for (let y = 24; y < size; y += 128) {
        aCtx.fillRect(laneX, y, 14, 68);
        rCtx.fillRect(laneX, y, 14, 68);
        // Chip wear marks out of paint
        aCtx.fillStyle = '#1d2026';
        for (let w = 0; w < 18; w++) {
          aCtx.fillRect(
            laneX + rng.range(-1, 13),
            y + rng.range(0, 66),
            rng.range(2, 5),
            rng.range(2, 6)
          );
        }
        aCtx.fillStyle = 'rgba(208, 158, 44, 0.72)';
      }
    }

    return {
      map: this.registerCanvasTexture(albedoC, true),
      bumpMap: this.registerCanvasTexture(bumpC, false),
      roughnessMap: this.registerCanvasTexture(roughC, false),
    };
  }

  private buildSidewalkSet(size: number): PBRTextureSet {
    const albedoC = this.createCanvas(size, size);
    const bumpC = this.createCanvas(size, size);
    const roughC = this.createCanvas(size, size);
    const aCtx = this.get2DContext(albedoC);
    const bCtx = this.get2DContext(bumpC);
    const rCtx = this.get2DContext(roughC);
    if (!albedoC || !bumpC || !roughC || !aCtx || !bCtx || !rCtx) return {};

    const rng = new SeededRng(5501);
    aCtx.fillStyle = '#4e535b';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#848484';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#dadada';
    rCtx.fillRect(0, 0, size, size);

    // Concrete grain
    for (let i = 0; i < 3600; i++) {
      const x = rng.int(0, size - 1);
      const y = rng.int(0, size - 1);
      const v = rng.int(62, 98);
      aCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      aCtx.fillRect(x, y, 2, 2);
      const bv = rng.int(108, 152);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, 2, 2);
    }

    // Concrete slab grid seams
    const half = size / 2;
    aCtx.strokeStyle = '#26292e';
    aCtx.lineWidth = 3;
    bCtx.strokeStyle = '#282828';
    bCtx.lineWidth = 4;
    for (const p of [0, half]) {
      aCtx.beginPath();
      aCtx.moveTo(p, 0);
      aCtx.lineTo(p, size);
      aCtx.moveTo(0, p);
      aCtx.lineTo(size, p);
      aCtx.stroke();

      bCtx.beginPath();
      bCtx.moveTo(p, 0);
      bCtx.lineTo(p, size);
      bCtx.moveTo(0, p);
      bCtx.lineTo(size, p);
      bCtx.stroke();
    }

    // Damp patches
    for (let i = 0; i < 4; i++) {
      const px = rng.range(24, size - 24);
      const py = rng.range(24, size - 24);
      const r = rng.range(20, 48);
      const rg = rCtx.createRadialGradient(px, py, 2, px, py, r);
      rg.addColorStop(0, 'rgba(65,65,65,0.75)');
      rg.addColorStop(1, 'rgba(218,218,218,0)');
      rCtx.fillStyle = rg;
      rCtx.beginPath();
      rCtx.arc(px, py, r, 0, Math.PI * 2);
      rCtx.fill();
    }

    return {
      map: this.registerCanvasTexture(albedoC, true),
      bumpMap: this.registerCanvasTexture(bumpC, false),
      roughnessMap: this.registerCanvasTexture(roughC, false),
    };
  }

  private buildWeatheredConcreteSet(size: number): PBRTextureSet {
    const albedoC = this.createCanvas(size, size);
    const bumpC = this.createCanvas(size, size);
    const roughC = this.createCanvas(size, size);
    const aCtx = this.get2DContext(albedoC);
    const bCtx = this.get2DContext(bumpC);
    const rCtx = this.get2DContext(roughC);
    if (!albedoC || !bumpC || !roughC || !aCtx || !bCtx || !rCtx) return {};

    const rng = new SeededRng(6113);
    aCtx.fillStyle = '#50545a';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#e2e2e2';
    rCtx.fillRect(0, 0, size, size);

    // Mottled grime & soot
    for (let i = 0; i < 45; i++) {
      const x = rng.range(0, size);
      const y = rng.range(0, size);
      const r = rng.range(16, 54);
      const dark = rng.next() > 0.35;
      const g = aCtx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, dark ? 'rgba(26,28,32,0.34)' : 'rgba(112,116,122,0.24)');
      g.addColorStop(1, 'rgba(50,54,58,0)');
      aCtx.fillStyle = g;
      aCtx.beginPath();
      aCtx.arc(x, y, r, 0, Math.PI * 2);
      aCtx.fill();
    }

    // Formwork horizontal lines & tie-rod holes
    aCtx.strokeStyle = 'rgba(30,32,36,0.45)';
    bCtx.strokeStyle = '#4a4a4a';
    aCtx.lineWidth = 2;
    bCtx.lineWidth = 2;
    for (let y = 32; y < size; y += 64) {
      aCtx.beginPath();
      aCtx.moveTo(0, y);
      aCtx.lineTo(size, y);
      aCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(size, y);
      bCtx.stroke();

      for (let x = 32; x < size; x += 64) {
        aCtx.fillStyle = '#25282c';
        aCtx.beginPath();
        aCtx.arc(x, y - 32, 3, 0, Math.PI * 2);
        aCtx.fill();
        bCtx.fillStyle = '#222222';
        bCtx.beginPath();
        bCtx.arc(x, y - 32, 3.5, 0, Math.PI * 2);
        bCtx.fill();
      }
    }

    // Pitting & cracks
    for (let i = 0; i < 2400; i++) {
      const x = rng.int(0, size - 1);
      const y = rng.int(0, size - 1);
      const bv = rng.int(85, 165);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, 2, 2);
    }

    return {
      map: this.registerCanvasTexture(albedoC, true),
      bumpMap: this.registerCanvasTexture(bumpC, false),
      roughnessMap: this.registerCanvasTexture(roughC, false),
    };
  }

  private buildFacadeSet(size: number, litChance: number, seed: number): PBRTextureSet {
    const albedoC = this.createCanvas(size, size);
    const bumpC = this.createCanvas(size, size);
    const roughC = this.createCanvas(size, size);
    const emisC = this.createCanvas(size, size);
    const aCtx = this.get2DContext(albedoC);
    const bCtx = this.get2DContext(bumpC);
    const rCtx = this.get2DContext(roughC);
    const eCtx = this.get2DContext(emisC);
    if (!albedoC || !bumpC || !roughC || !emisC || !aCtx || !bCtx || !rCtx || !eCtx) return {};

    const rng = new SeededRng(seed);

    // Concrete wall background
    aCtx.fillStyle = '#363b43';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#9a9a9a';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#dedede';
    rCtx.fillRect(0, 0, size, size);
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, size, size);

    // Vertical rain streaks & soot stains
    for (let i = 0; i < 70; i++) {
      const x = rng.range(0, size);
      const w = rng.range(4, 18);
      const h = rng.range(60, size);
      const y = rng.range(0, size - 40);
      aCtx.fillStyle = 'rgba(16, 18, 22, 0.22)';
      aCtx.fillRect(x, y, w, h);
    }

    // Floor ledges
    const cols = 4;
    const rows = 4;
    const cellW = size / cols;
    const cellH = size / rows;

    for (let r = 0; r < rows; r++) {
      const ledgeY = r * cellH;
      aCtx.fillStyle = '#484e58';
      aCtx.fillRect(0, ledgeY, size, 8);
      bCtx.fillStyle = '#d8d8d8';
      bCtx.fillRect(0, ledgeY, size, 8);

      for (let c = 0; c < cols; c++) {
        const wx = c * cellW + 18;
        const wy = r * cellH + 20;
        const ww = cellW - 36;
        const wh = cellH - 34;

        // Window recess frame
        aCtx.fillStyle = '#1d2127';
        aCtx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
        bCtx.fillStyle = '#303030';
        bCtx.fillRect(wx, wy, ww, wh);

        // Glass reflection smoothness (low roughness on unbroken panes)
        const broken = rng.next() < 0.32;
        rCtx.fillStyle = broken ? '#c8c8c8' : '#242424';
        rCtx.fillRect(wx, wy, ww, wh);

        const isLit = !broken && rng.next() < litChance;
        if (isLit) {
          // Emergency / survivor dim warm interior glow
          const grad = aCtx.createLinearGradient(wx, wy, wx, wy + wh);
          grad.addColorStop(0, '#7c5329');
          grad.addColorStop(1, '#cfa05e');
          aCtx.fillStyle = grad;
          aCtx.fillRect(wx, wy, ww, wh);

          const eGrad = eCtx.createLinearGradient(wx, wy, wx, wy + wh);
          eGrad.addColorStop(0, '#5c3818');
          eGrad.addColorStop(1, '#ffb866');
          eCtx.fillStyle = eGrad;
          eCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        } else {
          // Dark smoky interior glass
          const gGrad = aCtx.createLinearGradient(wx, wy, wx + ww, wy + wh);
          gGrad.addColorStop(0, '#0c1016');
          gGrad.addColorStop(1, '#17202b');
          aCtx.fillStyle = gGrad;
          aCtx.fillRect(wx, wy, ww, wh);
        }

        // Window mullions
        aCtx.fillStyle = '#262b33';
        aCtx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
        aCtx.fillRect(wx, wy + wh * 0.45 - 2, ww, 4);
        eCtx.fillStyle = '#000000';
        eCtx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
        eCtx.fillRect(wx, wy + wh * 0.45 - 2, ww, 4);
      }
    }

    return {
      map: this.registerCanvasTexture(albedoC, true),
      bumpMap: this.registerCanvasTexture(bumpC, false),
      roughnessMap: this.registerCanvasTexture(roughC, false),
      emissiveMap: this.registerCanvasTexture(emisC, true),
    };
  }

  private buildBrickSet(size: number): PBRTextureSet {
    const albedoC = this.createCanvas(size, size);
    const bumpC = this.createCanvas(size, size);
    const roughC = this.createCanvas(size, size);
    const aCtx = this.get2DContext(albedoC);
    const bCtx = this.get2DContext(bumpC);
    const rCtx = this.get2DContext(roughC);
    if (!albedoC || !bumpC || !roughC || !aCtx || !bCtx || !rCtx) return {};

    const rng = new SeededRng(7321);
    // Mortar base
    aCtx.fillStyle = '#474542';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#383838';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#e5e5e5';
    rCtx.fillRect(0, 0, size, size);

    const rows = 16;
    const cols = 8;
    const bh = size / rows;
    const bw = size / cols;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (bw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * bw + offset + 2;
        const y = r * bh + 2;
        const red = rng.int(92, 138);
        const green = rng.int(40, 58);
        const blue = rng.int(34, 48);
        aCtx.fillStyle = `rgb(${red},${green},${blue})`;
        aCtx.fillRect(x, y, bw - 4, bh - 4);

        const bumpVal = rng.int(150, 210);
        bCtx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
        bCtx.fillRect(x, y, bw - 4, bh - 4);
      }
    }

    // Soot weathering overlay
    for (let i = 0; i < 25; i++) {
      const x = rng.range(0, size);
      const y = rng.range(0, size);
      const rad = rng.range(20, 60);
      const g = aCtx.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, 'rgba(14,14,16,0.38)');
      g.addColorStop(1, 'rgba(14,14,16,0)');
      aCtx.fillStyle = g;
      aCtx.beginPath();
      aCtx.arc(x, y, rad, 0, Math.PI * 2);
      aCtx.fill();
    }

    return {
      map: this.registerCanvasTexture(albedoC, true),
      bumpMap: this.registerCanvasTexture(bumpC, false),
      roughnessMap: this.registerCanvasTexture(roughC, false),
    };
  }

  private buildCorrugatedMetalSet(size: number): PBRTextureSet {
    const albedoC = this.createCanvas(size, size);
    const bumpC = this.createCanvas(size, size);
    const roughC = this.createCanvas(size, size);
    const metalC = this.createCanvas(size, size);
    const aCtx = this.get2DContext(albedoC);
    const bCtx = this.get2DContext(bumpC);
    const rCtx = this.get2DContext(roughC);
    const mCtx = this.get2DContext(metalC);
    if (!albedoC || !bumpC || !roughC || !metalC || !aCtx || !bCtx || !rCtx || !mCtx) return {};

    const rng = new SeededRng(8419);

    // Sinusoidal corrugated ribs
    const ribs = 16;
    for (let x = 0; x < size; x++) {
      const wave = Math.sin((x / size) * Math.PI * 2 * ribs);
      const norm = (wave + 1) * 0.5;
      const baseV = Math.floor(66 + norm * 38);
      aCtx.fillStyle = `rgb(${baseV},${baseV + 3},${baseV + 7})`;
      aCtx.fillRect(x, 0, 1, size);

      const bumpV = Math.floor(45 + norm * 175);
      bCtx.fillStyle = `rgb(${bumpV},${bumpV},${bumpV})`;
      bCtx.fillRect(x, 0, 1, size);
    }

    rCtx.fillStyle = '#8e8e8e';
    rCtx.fillRect(0, 0, size, size);
    mCtx.fillStyle = '#dcdcdc';
    mCtx.fillRect(0, 0, size, size);

    // Rust patches (higher roughness, lower metalness, reddish-brown oxide albedo)
    for (let i = 0; i < 42; i++) {
      const rx = rng.range(0, size);
      const ry = rng.range(0, size);
      const rad = rng.range(12, 44);
      const aG = aCtx.createRadialGradient(rx, ry, 2, rx, ry, rad);
      aG.addColorStop(0, 'rgba(118, 52, 24, 0.82)');
      aG.addColorStop(0.6, 'rgba(92, 44, 22, 0.48)');
      aG.addColorStop(1, 'rgba(80, 40, 20, 0)');
      aCtx.fillStyle = aG;
      aCtx.beginPath();
      aCtx.arc(rx, ry, rad, 0, Math.PI * 2);
      aCtx.fill();

      rCtx.fillStyle = 'rgba(235,235,235,0.75)';
      rCtx.beginPath();
      rCtx.arc(rx, ry, rad * 0.75, 0, Math.PI * 2);
      rCtx.fill();

      mCtx.fillStyle = 'rgba(35,35,35,0.75)';
      mCtx.beginPath();
      mCtx.arc(rx, ry, rad * 0.75, 0, Math.PI * 2);
      mCtx.fill();
    }

    return {
      map: this.registerCanvasTexture(albedoC, true),
      bumpMap: this.registerCanvasTexture(bumpC, false),
      roughnessMap: this.registerCanvasTexture(roughC, false),
      metalnessMap: this.registerCanvasTexture(metalC, false),
    };
  }

  private buildHazardStripeSet(size: number): PBRTextureSet {
    const albedoC = this.createCanvas(size, size);
    const bumpC = this.createCanvas(size, size);
    const roughC = this.createCanvas(size, size);
    const aCtx = this.get2DContext(albedoC);
    const bCtx = this.get2DContext(bumpC);
    const rCtx = this.get2DContext(roughC);
    if (!albedoC || !bumpC || !roughC || !aCtx || !bCtx || !rCtx) return {};

    const rng = new SeededRng(9923);
    aCtx.fillStyle = '#181a1f';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#969696';
    rCtx.fillRect(0, 0, size, size);

    // Diagonal warning amber stripes
    const stripeW = 32;
    aCtx.fillStyle = '#df9608';
    for (let offset = -size; offset < size * 2; offset += stripeW * 2) {
      aCtx.beginPath();
      aCtx.moveTo(offset, 0);
      aCtx.lineTo(offset + stripeW, 0);
      aCtx.lineTo(offset + stripeW - size, size);
      aCtx.lineTo(offset - size, size);
      aCtx.closePath();
      aCtx.fill();
    }

    // Scratches & battle grime
    for (let i = 0; i < 420; i++) {
      const x = rng.range(0, size);
      const y = rng.range(0, size);
      aCtx.fillStyle = rng.next() > 0.4 ? 'rgba(32,34,38,0.55)' : 'rgba(180,185,192,0.35)';
      aCtx.fillRect(x, y, rng.range(2, 10), rng.range(1, 3));
      bCtx.fillStyle = '#555555';
      bCtx.fillRect(x, y, 4, 2);
    }

    return {
      map: this.registerCanvasTexture(albedoC, true),
      bumpMap: this.registerCanvasTexture(bumpC, false),
      roughnessMap: this.registerCanvasTexture(roughC, false),
    };
  }

  private buildMilitaryCrateSet(size: number): PBRTextureSet {
    const albedoC = this.createCanvas(size, size);
    const bumpC = this.createCanvas(size, size);
    const roughC = this.createCanvas(size, size);
    const metalC = this.createCanvas(size, size);
    const aCtx = this.get2DContext(albedoC);
    const bCtx = this.get2DContext(bumpC);
    const rCtx = this.get2DContext(roughC);
    const mCtx = this.get2DContext(metalC);
    if (!albedoC || !bumpC || !roughC || !metalC || !aCtx || !bCtx || !rCtx || !mCtx) return {};

    // Olive drab body
    aCtx.fillStyle = '#3d4830';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#7c7c7c';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#bcbcbc';
    rCtx.fillRect(0, 0, size, size);
    mCtx.fillStyle = '#282828';
    mCtx.fillRect(0, 0, size, size);

    // Recessed inner panel slats
    aCtx.fillStyle = '#313a26';
    aCtx.fillRect(22, 22, size - 44, size - 44);
    bCtx.fillStyle = '#4e4e4e';
    bCtx.fillRect(22, 22, size - 44, size - 44);

    for (let y = 44; y < size - 32; y += 34) {
      aCtx.fillStyle = '#272f1e';
      aCtx.fillRect(22, y, size - 44, 3);
      bCtx.fillStyle = '#222222';
      bCtx.fillRect(22, y, size - 44, 4);
    }

    // Diagonal cross brace
    aCtx.strokeStyle = '#465337';
    aCtx.lineWidth = 18;
    bCtx.strokeStyle = '#b4b4b4';
    bCtx.lineWidth = 18;
    aCtx.beginPath();
    aCtx.moveTo(24, size - 24);
    aCtx.lineTo(size - 24, 24);
    aCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(24, size - 24);
    bCtx.lineTo(size - 24, 24);
    bCtx.stroke();

    // Steel corner brackets & latches
    aCtx.fillStyle = '#2b3036';
    mCtx.fillStyle = '#e0e0e0';
    rCtx.fillStyle = '#686868';
    const corners = [
      [0, 0],
      [size - 32, 0],
      [0, size - 32],
      [size - 32, size - 32],
    ];
    for (const [cx, cy] of corners) {
      aCtx.fillRect(cx, cy, 32, 32);
      mCtx.fillRect(cx, cy, 32, 32);
      rCtx.fillRect(cx, cy, 32, 32);
    }

    // Military stencil marking
    aCtx.fillStyle = 'rgba(226, 214, 175, 0.78)';
    aCtx.font = 'bold 20px monospace';
    aCtx.textAlign = 'center';
    aCtx.fillText('US-QZ07 // SUP', size * 0.5, size * 0.52);

    return {
      map: this.registerCanvasTexture(albedoC, true),
      bumpMap: this.registerCanvasTexture(bumpC, false),
      roughnessMap: this.registerCanvasTexture(roughC, false),
      metalnessMap: this.registerCanvasTexture(metalC, false),
    };
  }

  private buildSandbagSet(size: number): PBRTextureSet {
    const albedoC = this.createCanvas(size, size);
    const bumpC = this.createCanvas(size, size);
    const aCtx = this.get2DContext(albedoC);
    const bCtx = this.get2DContext(bumpC);
    if (!albedoC || !bumpC || !aCtx || !bCtx) return {};

    aCtx.fillStyle = '#8b7a5e';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Woven burlap cross-hatch fibers
    for (let y = 0; y < size; y += 4) {
      aCtx.fillStyle = y % 8 === 0 ? 'rgba(62,52,38,0.28)' : 'rgba(168,150,120,0.22)';
      aCtx.fillRect(0, y, size, 2);
      bCtx.fillStyle = y % 8 === 0 ? '#5c5c5c' : '#a8a8a8';
      bCtx.fillRect(0, y, size, 2);
    }
    for (let x = 0; x < size; x += 4) {
      aCtx.fillStyle = x % 8 === 0 ? 'rgba(58,48,35,0.22)' : 'rgba(165,148,118,0.18)';
      aCtx.fillRect(x, 0, 2, size);
      bCtx.fillStyle = x % 8 === 0 ? 'rgba(70,70,70,0.5)' : 'rgba(175,175,175,0.5)';
      bCtx.fillRect(x, 0, 2, size);
    }

    // Center stitched seam
    aCtx.strokeStyle = '#574a35';
    aCtx.setLineDash([5, 4]);
    aCtx.lineWidth = 2;
    aCtx.beginPath();
    aCtx.moveTo(0, size * 0.5);
    aCtx.lineTo(size, size * 0.5);
    aCtx.stroke();

    return {
      map: this.registerCanvasTexture(albedoC, true),
      bumpMap: this.registerCanvasTexture(bumpC, false),
    };
  }

  private buildGunmetalSet(size: number): PBRTextureSet {
    const albedoC = this.createCanvas(size, size);
    const bumpC = this.createCanvas(size, size);
    const roughC = this.createCanvas(size, size);
    const aCtx = this.get2DContext(albedoC);
    const bCtx = this.get2DContext(bumpC);
    const rCtx = this.get2DContext(roughC);
    if (!albedoC || !bumpC || !roughC || !aCtx || !bCtx || !rCtx) return {};

    const rng = new SeededRng(1117);
    aCtx.fillStyle = '#2c313a';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#626262';
    rCtx.fillRect(0, 0, size, size);

    // Anisotropic brushed steel micro-lines
    for (let y = 0; y < size; y++) {
      const v = rng.int(38, 56);
      aCtx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
      aCtx.fillRect(0, y, size, 1);
      const bv = rng.int(116, 142);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(0, y, size, 1);
    }

    return {
      map: this.registerCanvasTexture(albedoC, true),
      bumpMap: this.registerCanvasTexture(bumpC, false),
      roughnessMap: this.registerCanvasTexture(roughC, false),
    };
  }

  private buildPolymerSet(size: number): PBRTextureSet {
    const albedoC = this.createCanvas(size, size);
    const bumpC = this.createCanvas(size, size);
    const aCtx = this.get2DContext(albedoC);
    const bCtx = this.get2DContext(bumpC);
    if (!albedoC || !bumpC || !aCtx || !bCtx) return {};

    aCtx.fillStyle = '#191c22';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#787878';
    bCtx.fillRect(0, 0, size, size);

    // Carbon-weave micro-stippling
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const odd = ((x + y) / 4) % 2 === 0;
        aCtx.fillStyle = odd ? '#20242c' : '#14171c';
        aCtx.fillRect(x, y, 3, 3);
        bCtx.fillStyle = odd ? '#9c9c9c' : '#646464';
        bCtx.fillRect(x, y, 3, 3);
      }
    }

    return {
      map: this.registerCanvasTexture(albedoC, true),
      bumpMap: this.registerCanvasTexture(bumpC, false),
    };
  }

  private buildZombieSkinSet(
    size: number,
    baseRgb: [number, number, number],
    veinRgb: [number, number, number],
    seed: number
  ): PBRTextureSet {
    const albedoC = this.createCanvas(size, size);
    const bumpC = this.createCanvas(size, size);
    const aCtx = this.get2DContext(albedoC);
    const bCtx = this.get2DContext(bumpC);
    if (!albedoC || !bumpC || !aCtx || !bCtx) return {};

    const rng = new SeededRng(seed);
    aCtx.fillStyle = `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`;
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Necrotic blotches
    for (let i = 0; i < 32; i++) {
      const x = rng.range(0, size);
      const y = rng.range(0, size);
      const r = rng.range(8, 28);
      const g = aCtx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, `rgba(${veinRgb[0]},${veinRgb[1]},${veinRgb[2]},0.48)`);
      g.addColorStop(1, `rgba(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]},0)`);
      aCtx.fillStyle = g;
      aCtx.beginPath();
      aCtx.arc(x, y, r, 0, Math.PI * 2);
      aCtx.fill();
    }

    // Branching dark veins
    aCtx.strokeStyle = `rgba(${veinRgb[0]},${veinRgb[1]},${veinRgb[2]},0.65)`;
    bCtx.strokeStyle = '#a8a8a8';
    aCtx.lineWidth = 1.4;
    bCtx.lineWidth = 1.6;
    for (let v = 0; v < 16; v++) {
      let vx = rng.range(0, size);
      let vy = rng.range(0, size);
      aCtx.beginPath();
      bCtx.beginPath();
      aCtx.moveTo(vx, vy);
      bCtx.moveTo(vx, vy);
      for (let s = 0; s < 7; s++) {
        vx += rng.range(-16, 16);
        vy += rng.range(-16, 16);
        aCtx.lineTo(vx, vy);
        bCtx.lineTo(vx, vy);
      }
      aCtx.stroke();
      bCtx.stroke();
    }

    return {
      map: this.registerCanvasTexture(albedoC, true),
      bumpMap: this.registerCanvasTexture(bumpC, false),
    };
  }

  private buildBioPustuleSet(size: number, colorHex: number): PBRTextureSet {
    const albedoC = this.createCanvas(size, size);
    const bumpC = this.createCanvas(size, size);
    const emisC = this.createCanvas(size, size);
    const aCtx = this.get2DContext(albedoC);
    const bCtx = this.get2DContext(bumpC);
    const eCtx = this.get2DContext(emisC);
    if (!albedoC || !bumpC || !emisC || !aCtx || !bCtx || !eCtx) return {};

    const rng = new SeededRng(colorHex ^ 0x55aa);
    const col = new THREE.Color(colorHex);
    const cr = Math.floor(col.r * 255);
    const cg = Math.floor(col.g * 255);
    const cb = Math.floor(col.b * 255);

    aCtx.fillStyle = '#261812';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#505050';
    bCtx.fillRect(0, 0, size, size);
    eCtx.fillStyle = '#180c06';
    eCtx.fillRect(0, 0, size, size);

    // Organic glowing blisters
    for (let i = 0; i < 26; i++) {
      const x = rng.range(10, size - 10);
      const y = rng.range(10, size - 10);
      const r = rng.range(8, 22);

      const ag = aCtx.createRadialGradient(x, y, 1, x, y, r);
      ag.addColorStop(0, '#ffffff');
      ag.addColorStop(0.45, `rgb(${cr},${cg},${cb})`);
      ag.addColorStop(1, 'rgba(38,24,18,0)');
      aCtx.fillStyle = ag;
      aCtx.beginPath();
      aCtx.arc(x, y, r, 0, Math.PI * 2);
      aCtx.fill();

      const eg = eCtx.createRadialGradient(x, y, 1, x, y, r);
      eg.addColorStop(0, '#ffffff');
      eg.addColorStop(0.55, `rgb(${cr},${cg},${cb})`);
      eg.addColorStop(1, 'rgba(0,0,0,0)');
      eCtx.fillStyle = eg;
      eCtx.beginPath();
      eCtx.arc(x, y, r, 0, Math.PI * 2);
      eCtx.fill();

      const bg = bCtx.createRadialGradient(x, y, 1, x, y, r);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(1, 'rgba(80,80,80,0)');
      bCtx.fillStyle = bg;
      bCtx.beginPath();
      bCtx.arc(x, y, r, 0, Math.PI * 2);
      bCtx.fill();
    }

    return {
      map: this.registerCanvasTexture(albedoC, true),
      bumpMap: this.registerCanvasTexture(bumpC, false),
      emissiveMap: this.registerCanvasTexture(emisC, true),
    };
  }

  private buildExplosiveBarrelSet(size: number): PBRTextureSet {
    const albedoC = this.createCanvas(size, size);
    const bumpC = this.createCanvas(size, size);
    const aCtx = this.get2DContext(albedoC);
    const bCtx = this.get2DContext(bumpC);
    if (!albedoC || !bumpC || !aCtx || !bCtx) return {};

    // Crimson hazard drum
    aCtx.fillStyle = '#b51e1e';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Center warning yellow band
    aCtx.fillStyle = '#e6a100';
    aCtx.fillRect(0, size * 0.36, size, size * 0.28);

    // Drum rolling ribs
    for (const ry of [size * 0.28, size * 0.72]) {
      aCtx.fillStyle = '#7f1414';
      aCtx.fillRect(0, ry - 5, size, 10);
      bCtx.fillStyle = '#e0e0e0';
      bCtx.fillRect(0, ry - 5, size, 10);
    }

    // Stencil FLAMMABLE text
    aCtx.fillStyle = '#141619';
    aCtx.font = 'bold 26px Impact, Arial, sans-serif';
    aCtx.textAlign = 'center';
    aCtx.textBaseline = 'middle';
    aCtx.fillText('FLAMMABLE', size * 0.5, size * 0.5);

    return {
      map: this.registerCanvasTexture(albedoC, true),
      bumpMap: this.registerCanvasTexture(bumpC, false),
    };
  }

  private buildBurnedVehicleSet(size: number): PBRTextureSet {
    const albedoC = this.createCanvas(size, size);
    const bumpC = this.createCanvas(size, size);
    const roughC = this.createCanvas(size, size);
    const aCtx = this.get2DContext(albedoC);
    const bCtx = this.get2DContext(bumpC);
    const rCtx = this.get2DContext(roughC);
    if (!albedoC || !bumpC || !roughC || !aCtx || !bCtx || !rCtx) return {};

    const rng = new SeededRng(4242);
    aCtx.fillStyle = '#8c929c';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#888888';
    rCtx.fillRect(0, 0, size, size);

    // Blistered scorch & rust spots
    for (let i = 0; i < 48; i++) {
      const x = rng.range(0, size);
      const y = rng.range(0, size);
      const rad = rng.range(12, 48);
      const isRust = rng.next() > 0.5;
      const g = aCtx.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, isRust ? 'rgba(122,58,28,0.75)' : 'rgba(18,20,24,0.75)');
      g.addColorStop(1, 'rgba(140,146,156,0)');
      aCtx.fillStyle = g;
      aCtx.beginPath();
      aCtx.arc(x, y, rad, 0, Math.PI * 2);
      aCtx.fill();

      rCtx.fillStyle = 'rgba(235,235,235,0.75)';
      rCtx.beginPath();
      rCtx.arc(x, y, rad * 0.8, 0, Math.PI * 2);
      rCtx.fill();
    }

    return {
      map: this.registerCanvasTexture(albedoC, true),
      bumpMap: this.registerCanvasTexture(bumpC, false),
      roughnessMap: this.registerCanvasTexture(roughC, false),
    };
  }

  public dispose(): void {
    for (const tex of this.allTextures) {
      tex.dispose();
    }
    this.allTextures.length = 0;
    for (const mat of this.materialCache.values()) {
      mat.dispose();
    }
    this.materialCache.clear();
    this.textureSetCache.clear();
    this.signTextureCache.clear();
  }
}
