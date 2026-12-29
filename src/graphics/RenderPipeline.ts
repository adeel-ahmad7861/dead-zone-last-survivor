import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { GraphicsQuality } from '../types/contracts';
import { PBRTextureForge } from './PBRTextureForge';

export interface RenderTelemetry {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  quality: GraphicsQuality;
}

/**
 * PS5-inspired WebGL2 Rendering & Post-Processing Pipeline for Dead Zone: Last Survivor.
 * Manages Scene, PerspectiveCamera, ACES Filmic WebGLRenderer, UnrealBloomPass composer,
 * atmospheric twilight sky dome with distant ruined skyline & sweeping searchlights,
 * dual-rim directional/hemisphere lighting, dynamic quality scaling, and FPS telemetry.
 */
export class RenderPipeline {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly composer: EffectComposer;
  public readonly renderPass: RenderPass;
  public readonly bloomPass: UnrealBloomPass;
  public readonly outputPass: OutputPass;

  public readonly hemiLight: THREE.HemisphereLight;
  public readonly moonLight: THREE.DirectionalLight;
  public readonly warmRimLight: THREE.DirectionalLight;
  public readonly fog: THREE.FogExp2;

  private readonly container: HTMLElement;
  private readonly skyDome: THREE.Mesh;
  private readonly searchlights: THREE.Mesh[] = [];
  private quality: GraphicsQuality = 'high';
  private useBloom = true;
  private elapsedTime = 0;

  // Rolling FPS & frame-time ring buffer (zero-GC Float32Array)
  private readonly frameSamples = new Float32Array(60);
  private sampleIndex = 0;
  private sampleCount = 0;
  private rollingFps = 60;
  private rollingFrameTimeMs = 16.67;
  private lastRenderTimestamp = 0;

  private readonly boundOnResize: () => void;

  constructor(container?: HTMLElement | null, initialQuality: GraphicsQuality = 'high') {
    this.container =
      container ??
      document.getElementById('game-canvas-container') ??
      document.body;

    // 1. Scene & Atmospheric Exponential Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1c2536);
    this.fog = new THREE.FogExp2(0x262938, 0.0085);
    this.scene.fog = this.fog;

    // 2. Tactical Perspective Camera
    const width = Math.max(1, this.container.clientWidth || window.innerWidth || 1280);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight || 720);
    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.15, 420);
    this.camera.position.set(0, 4, 10);

    // 3. High-Performance WebGL2 Renderer with ACES Filmic Tone Mapping
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.32;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(width, height);

    this.container.appendChild(this.renderer.domElement);

    // Upgrade procedural texture anisotropy to hardware capability
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    PBRTextureForge.getInstance(maxAniso).setMaxAnisotropy(maxAniso);

    // 4. Post-Processing Composer (RenderPass -> UnrealBloomPass -> OutputPass)
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.46, // strength: crisp tactical glow on fires, beacons, muzzle flashes, pustules
      0.36, // radius
      0.83  // threshold: prevents UI/midtones from washing out
    );
    this.outputPass = new OutputPass();

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);

    // 5. Twilight Hemisphere Bounce + Moon/Searchlight Shadow-Casting Key + Warm Ember Rim
    this.hemiLight = new THREE.HemisphereLight(0x8aaad4, 0x5a4232, 1.25);
    this.hemiLight.position.set(0, 50, 0);
    this.scene.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(0xffe0b8, 2.1);
    this.moonLight.position.set(-40, 64, -34);
    this.moonLight.castShadow = true;
    this.moonLight.shadow.mapSize.set(2048, 2048);
    this.moonLight.shadow.camera.near = 8;
    this.moonLight.shadow.camera.far = 175;
    const frustum = 56;
    this.moonLight.shadow.camera.left = -frustum;
    this.moonLight.shadow.camera.right = frustum;
    this.moonLight.shadow.camera.top = frustum;
    this.moonLight.shadow.camera.bottom = -frustum;
    this.moonLight.shadow.bias = -0.00045;
    this.moonLight.shadow.normalBias = 0.025;
    this.scene.add(this.moonLight);
    this.scene.add(this.moonLight.target);

    this.warmRimLight = new THREE.DirectionalLight(0xff7a33, 0.95);
    this.warmRimLight.position.set(45, 22, 38);
    this.warmRimLight.castShadow = false;
    this.scene.add(this.warmRimLight);

    // 6. Procedural Twilight Sky Dome & Distant Ruined City Skyline + Sweeping Searchlights + PMREM HDRI IBL
    this.skyDome = this.createSkyDome();
    this.scene.add(this.skyDome);
    this.createDistantSearchlights();
    this.buildProceduralHDRIEnvironment();

    // 7. Apply Initial Quality Tier & Bind Resize Listener
    this.setQuality(initialQuality);

    this.boundOnResize = () => this.resize();
    window.addEventListener('resize', this.boundOnResize);
  }

  /**
   * Adjusts pixelRatio, shadow casting, shadow map resolution (1024/2048), and bloom pass.
   */
  public setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;

    if (quality === 'high') {
      const pr = Math.min(dpr, 2);
      this.renderer.setPixelRatio(pr);
      this.composer.setPixelRatio(pr);
      this.renderer.shadowMap.enabled = true;
      this.moonLight.castShadow = true;
      this.updateShadowMapResolution(2048);
      this.useBloom = true;
      this.bloomPass.enabled = true;
      this.bloomPass.strength = 0.46;
      this.bloomPass.radius = 0.36;
      this.bloomPass.threshold = 0.83;
    } else if (quality === 'medium') {
      const pr = Math.min(dpr, 1.5);
      this.renderer.setPixelRatio(pr);
      this.composer.setPixelRatio(pr);
      this.renderer.shadowMap.enabled = true;
      this.moonLight.castShadow = true;
      this.updateShadowMapResolution(1024);
      this.useBloom = true;
      this.bloomPass.enabled = true;
      this.bloomPass.strength = 0.35;
      this.bloomPass.radius = 0.3;
      this.bloomPass.threshold = 0.86;
    } else {
      // 'low' — maximum mobile/integrated WebGL FPS
      this.renderer.setPixelRatio(1);
      this.composer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.moonLight.castShadow = false;
      this.useBloom = false;
      this.bloomPass.enabled = false;
    }

    this.renderer.shadowMap.needsUpdate = true;
    this.resize();
  }

  public getQuality(): GraphicsQuality {
    return this.quality;
  }

  private updateShadowMapResolution(size: number): void {
    if (
      this.moonLight.shadow.mapSize.width !== size ||
      this.moonLight.shadow.mapSize.height !== size
    ) {
      this.moonLight.shadow.mapSize.set(size, size);
      if (this.moonLight.shadow.map) {
        this.moonLight.shadow.map.dispose();
        this.moonLight.shadow.map = null;
      }
    }
  }

  /**
   * Updates animated sky elements (distant quarantine searchlights & sky dome centering)
   * and optionally re-centers directional shadow frustum near the player.
   */
  public applyEnvironment(env: {
    sky: number;
    fog: number;
    fogDensity: number;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    sunColor: number;
    sunIntensity: number;
    rimColor: number;
    rimIntensity: number;
    exposure: number;
    domeTint?: number;
  }): void {
    (this.scene.background as THREE.Color).setHex(env.sky);
    this.fog.color.setHex(env.fog);
    this.fog.density = env.fogDensity;
    this.hemiLight.color.setHex(env.hemiSky);
    this.hemiLight.groundColor.setHex(env.hemiGround);
    this.hemiLight.intensity = env.hemiIntensity;
    this.moonLight.color.setHex(env.sunColor);
    this.moonLight.intensity = env.sunIntensity;
    this.warmRimLight.color.setHex(env.rimColor);
    this.warmRimLight.intensity = env.rimIntensity;
    this.renderer.toneMappingExposure = env.exposure;
    (this.skyDome.material as THREE.MeshBasicMaterial).color.setHex(env.domeTint ?? this.skyTint(env.sky));
  }

  private skyTint(sky: number): number {
    // Brighten the sky color so the dome texture is tinted toward the mission mood.
    const c = new THREE.Color(sky);
    c.multiplyScalar(3.2);
    c.r = Math.min(1, c.r);
    c.g = Math.min(1, c.g);
    c.b = Math.min(1, c.b);
    return c.getHex();
  }

  public update(dt: number, focusPosition?: THREE.Vector3): void {
    this.elapsedTime += dt;

    // Keep sky dome centered around camera XZ
    this.skyDome.position.x = this.camera.position.x;
    this.skyDome.position.z = this.camera.position.z;

    // Animate distant sweeping quarantine searchlights
    for (let i = 0; i < this.searchlights.length; i++) {
      const beam = this.searchlights[i];
      const phase = this.elapsedTime * (0.28 + i * 0.11) + i * 2.1;
      beam.rotation.z = Math.sin(phase) * 0.36;
      beam.rotation.x = Math.cos(phase * 0.7) * 0.18;
    }

    // Keep directional light shadow frustum snapped near focus position (quantized to reduce shadow shimmer)
    if (focusPosition && this.moonLight.castShadow) {
      const snap = 4;
      const sx = Math.round(focusPosition.x / snap) * snap;
      const sz = Math.round(focusPosition.z / snap) * snap;
      this.moonLight.target.position.set(sx, 0, sz);
      this.moonLight.position.set(sx - 40, 64, sz - 34);
      this.moonLight.target.updateMatrixWorld();
    }
  }

  /**
   * Renders the active frame through EffectComposer (with Bloom) or direct fast-path,
   * recording zero-allocation rolling FPS and frame-time telemetry.
   */
  public render(dt?: number): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let frameMs = 16.67;

    if (this.lastRenderTimestamp > 0) {
      frameMs = Math.max(0.5, Math.min(250, now - this.lastRenderTimestamp));
    } else if (dt && dt > 0) {
      frameMs = dt * 1000;
    }
    this.lastRenderTimestamp = now;

    this.frameSamples[this.sampleIndex] = frameMs;
    this.sampleIndex = (this.sampleIndex + 1) % this.frameSamples.length;
    if (this.sampleCount < this.frameSamples.length) {
      this.sampleCount++;
    }

    let sumMs = 0;
    for (let i = 0; i < this.sampleCount; i++) {
      sumMs += this.frameSamples[i];
    }
    this.rollingFrameTimeMs = sumMs / Math.max(1, this.sampleCount);
    this.rollingFps = Math.round(1000 / Math.max(1, this.rollingFrameTimeMs));

    if (this.useBloom) {
      this.composer.render(dt);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public getFps(): number {
    return this.rollingFps;
  }

  public getFrameTimeMs(): number {
    return Number(this.rollingFrameTimeMs.toFixed(2));
  }

  public getTelemetry(): RenderTelemetry {
    return {
      fps: this.rollingFps,
      frameTimeMs: Number(this.rollingFrameTimeMs.toFixed(2)),
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      quality: this.quality,
    };
  }

  public resize(width?: number, height?: number): void {
    const w = Math.max(
      1,
      width ?? (this.container.clientWidth || window.innerWidth || 1280)
    );
    const h = Math.max(
      1,
      height ?? (this.container.clientHeight || window.innerHeight || 720)
    );

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.resolution.set(w, h);
  }

  // ---------------------------------------------------------------------------
  // Procedural Night/Dusk Twilight Sky Dome + Ruined City Skyline Silhouettes
  // ---------------------------------------------------------------------------

  /** Generates a lightweight PMREM HDRI-style twilight environment map for PBR reflections. */
  private buildProceduralHDRIEnvironment(): void {
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const skyGeo = new THREE.SphereGeometry(20, 16, 12);
      const mat = this.skyDome.material as THREE.MeshBasicMaterial;
      const envSky = new THREE.Mesh(
        skyGeo,
        new THREE.MeshBasicMaterial({
          map: mat.map ?? null,
          color: 0xd8c8b8,
          side: THREE.BackSide,
        }),
      );
      envScene.add(envSky);
      const sunDisc = new THREE.Mesh(
        new THREE.SphereGeometry(2.2, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffb86c }),
      );
      sunDisc.position.set(-10, 6, -12);
      envScene.add(sunDisc);
      const rt = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = rt.texture;
      skyGeo.dispose();
      pmrem.dispose();
    } catch {
      // Headless / WebGL-less test environment: skip PMREM safely
    }
  }

  private createSkyDome(): THREE.Mesh {
    const geo = new THREE.SphereGeometry(275, 32, 20);
    const skyTex = this.buildTwilightSkyTexture(1024, 512);

    const mat = new THREE.MeshBasicMaterial({
      map: skyTex ?? null,
      color: skyTex ? 0xffffff : 0x0d1522,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });

    const dome = new THREE.Mesh(geo, mat);
    dome.renderOrder = -10;
    return dome;
  }

  private buildTwilightSkyTexture(width: number, height: number): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return null;

    // Night/dusk twilight atmospheric gradient with smoldering horizon haze
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0.0, '#04070d');
    skyGrad.addColorStop(0.28, '#0b1322');
    skyGrad.addColorStop(0.46, '#152236');
    skyGrad.addColorStop(0.53, '#2d2226');
    skyGrad.addColorStop(0.57, '#191419');
    skyGrad.addColorStop(1.0, '#07090d');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle high-altitude stars
    let seed = 7719;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 240; i++) {
      const sx = rand() * width;
      const sy = rand() * (height * 0.42);
      const alpha = 0.18 + rand() * 0.55;
      ctx.fillStyle = `rgba(215, 228, 255, ${alpha.toFixed(2)})`;
      ctx.fillRect(sx, sy, rand() > 0.85 ? 2 : 1, rand() > 0.85 ? 2 : 1);
    }

    // Pale tactical moon & cold atmospheric halo aligned with moonLight direction
    const moonX = width * 0.22;
    const moonY = height * 0.24;
    const halo = ctx.createRadialGradient(moonX, moonY, 6, moonX, moonY, 90);
    halo.addColorStop(0, 'rgba(220, 235, 255, 0.95)');
    halo.addColorStop(0.16, 'rgba(170, 200, 245, 0.42)');
    halo.addColorStop(0.5, 'rgba(95, 130, 185, 0.12)');
    halo.addColorStop(1, 'rgba(20, 34, 54, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 90, 0, Math.PI * 2);
    ctx.fill();

    // Smoldering distant city fire glow pockets along the horizon
    for (let i = 0; i < 6; i++) {
      const fx = (i + 0.4) * (width / 6) + (rand() - 0.5) * 60;
      const fy = height * 0.53;
      const fg = ctx.createRadialGradient(fx, fy, 4, fx, fy, 85);
      fg.addColorStop(0, 'rgba(235, 96, 36, 0.26)');
      fg.addColorStop(0.6, 'rgba(150, 44, 24, 0.10)');
      fg.addColorStop(1, 'rgba(20, 18, 22, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(fx, fy, 85, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant ruined skyscraper skyline silhouettes around horizon equator (y ~ 0.55)
    const horizonY = Math.floor(height * 0.555);
    // Back layer skyline
    ctx.fillStyle = '#0d131d';
    let bx = 0;
    while (bx < width) {
      const bw = 16 + Math.floor(rand() * 32);
      const bh = 24 + Math.floor(rand() * 68);
      ctx.fillRect(bx, horizonY - bh, bw - 2, bh + 30);
      bx += bw;
    }

    // Foreground ruined skyline with jagged damaged roofs & sparse red aviation beacons
    bx = 0;
    while (bx < width) {
      const bw = 20 + Math.floor(rand() * 38);
      const bh = 18 + Math.floor(rand() * 56);
      ctx.fillStyle = '#070a10';
      ctx.beginPath();
      ctx.moveTo(bx, horizonY + 30);
      ctx.lineTo(bx, horizonY - bh);
      // Jagged collapsed roofline
      ctx.lineTo(bx + bw * 0.35, horizonY - bh + (rand() - 0.3) * 10);
      ctx.lineTo(bx + bw * 0.7, horizonY - bh + (rand() - 0.2) * 12);
      ctx.lineTo(bx + bw - 3, horizonY - bh + 4);
      ctx.lineTo(bx + bw - 3, horizonY + 30);
      ctx.closePath();
      ctx.fill();

      // Occasional red rooftop warning beacon
      if (bh > 48 && rand() > 0.55) {
        ctx.fillStyle = 'rgba(255, 64, 64, 0.75)';
        ctx.fillRect(bx + 3, horizonY - bh - 2, 2, 2);
      }
      bx += bw;
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private createDistantSearchlights(): void {
    const coneGeo = new THREE.ConeGeometry(16, 145, 16, 1, true);
    // Shift cone so pivot is at the ground projector origin pointing upward
    coneGeo.translate(0, 72.5, 0);

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x9ec5ff,
      transparent: true,
      opacity: 0.055,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });

    const origins: [number, number, number][] = [
      [-95, -2, -105],
      [105, -2, -88],
      [-85, -2, 110],
    ];

    for (const [x, y, z] of origins) {
      const mesh = new THREE.Mesh(coneGeo, beamMat);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.searchlights.push(mesh);
    }
  }

  public dispose(): void {
    window.removeEventListener('resize', this.boundOnResize);
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
