import * as THREE from 'three';
import type { AbandonedCityMap, BoxCollider } from './AbandonedCityMap';
import type { RenderPipeline } from '../graphics/RenderPipeline';
import type { AudioEngine } from '../audio/AudioEngine';

export type WeatherKind = 'none' | 'rain' | 'storm' | 'fog' | 'dust' | 'toxic' | 'wind' | 'embers';
export type PropKind =
  | 'sandbag' | 'barrier' | 'booth' | 'car' | 'shelter' | 'kiosk' | 'luggage'
  | 'transformer' | 'fence' | 'container' | 'tower' | 'fountain' | 'statue'
  | 'dumpster' | 'escape' | 'antenna' | 'dish' | 'bus' | 'flare' | 'floodlight'
  | 'tank' | 'growth';

export interface MissionTheme {
  id: number;
  environment: {
    sky: number; fog: number; fogDensity: number;
    hemiSky: number; hemiGround: number; hemiIntensity: number;
    sunColor: number; sunIntensity: number;
    rimColor: number; rimIntensity: number; exposure: number; domeTint?: number;
  };
  groundTint: number; // multiply overlay color over the arena floor
  groundTintOpacity: number;
  weather: WeatherKind;
  lightning: boolean;
  props: { kind: PropKind; count: number }[];
  propColor: number;
  accentColor: number;
  sound: { freq: number; q: number; gain: number; lfoHz: number; droneHz?: number };
}

export const DEFAULT_ENVIRONMENT: MissionTheme['environment'] = {
  sky: 0x1c2536, fog: 0x262938, fogDensity: 0.0085, hemiSky: 0x8aaad4, hemiGround: 0x5a4232, hemiIntensity: 1.25,
  sunColor: 0xffe0b8, sunIntensity: 2.1, rimColor: 0xff7a33, rimIntensity: 0.95, exposure: 1.32, domeTint: 0xffffff,
};

const T = (t: MissionTheme): MissionTheme => t;

/** One config per mission; all share the same map builder, collision and objective nodes. */
export const MISSION_THEMES: readonly MissionTheme[] = [
  T({ id: 1, environment: { sky: 0x6b7480, fog: 0x7b838c, fogDensity: 0.011, hemiSky: 0xb4bcc6, hemiGround: 0x4a4640, hemiIntensity: 0.95, sunColor: 0xdde3ea, sunIntensity: 1.5, rimColor: 0xffc58a, rimIntensity: 0.4, exposure: 1.15 },
    groundTint: 0x9a968c, groundTintOpacity: 0.3, weather: 'wind', lightning: false,
    props: [{ kind: 'sandbag', count: 8 }, { kind: 'barrier', count: 6 }, { kind: 'booth', count: 2 }, { kind: 'car', count: 4 }],
    propColor: 0x6e6a5c, accentColor: 0xffb23e, sound: { freq: 500, q: 0.6, gain: 0.05, lfoHz: 0.15 } }),
  T({ id: 2, environment: { sky: 0x9aa7ad, fog: 0xaeb9bd, fogDensity: 0.024, hemiSky: 0xc8d4d8, hemiGround: 0x555c58, hemiIntensity: 1.0, sunColor: 0xeef3f0, sunIntensity: 1.1, rimColor: 0xffe2b8, rimIntensity: 0.3, exposure: 1.2 },
    groundTint: 0xb8c4c0, groundTintOpacity: 0.35, weather: 'fog', lightning: false,
    props: [{ kind: 'shelter', count: 4 }, { kind: 'kiosk', count: 4 }, { kind: 'luggage', count: 10 }],
    propColor: 0x5d7480, accentColor: 0x9bd0c4, sound: { freq: 900, q: 2.5, gain: 0.03, lfoHz: 0.4 } }),
  T({ id: 3, environment: { sky: 0x03050a, fog: 0x05080f, fogDensity: 0.02, hemiSky: 0x1a2a44, hemiGround: 0x0a0c10, hemiIntensity: 0.32, sunColor: 0x5878b0, sunIntensity: 0.5, rimColor: 0x3a7cff, rimIntensity: 0.25, exposure: 0.95 },
    groundTint: 0x30384a, groundTintOpacity: 0.45, weather: 'none', lightning: false,
    props: [{ kind: 'transformer', count: 6 }, { kind: 'fence', count: 8 }],
    propColor: 0x3b4252, accentColor: 0x6fc3ff, sound: { freq: 120, q: 8, gain: 0.05, lfoHz: 0.9, droneHz: 60 } }),
  T({ id: 4, environment: { sky: 0xc4743a, fog: 0xb0743f, fogDensity: 0.016, hemiSky: 0xffb070, hemiGround: 0x5a3a22, hemiIntensity: 0.85, sunColor: 0xffa14d, sunIntensity: 1.9, rimColor: 0xff6a2a, rimIntensity: 0.5, exposure: 1.1 },
    groundTint: 0xc08a58, groundTintOpacity: 0.4, weather: 'dust', lightning: false,
    props: [{ kind: 'container', count: 8 }, { kind: 'tower', count: 2 }, { kind: 'car', count: 3 }],
    propColor: 0x6a6a46, accentColor: 0xff7a2a, sound: { freq: 700, q: 4, gain: 0.04, lfoHz: 0.6 } }),
  T({ id: 5, environment: { sky: 0x2a313a, fog: 0x3a424c, fogDensity: 0.022, hemiSky: 0x7a8ca0, hemiGround: 0x20262c, hemiIntensity: 0.6, sunColor: 0x9db0c8, sunIntensity: 0.9, rimColor: 0x8aa0ff, rimIntensity: 0.2, exposure: 1.0 },
    groundTint: 0x4a525c, groundTintOpacity: 0.4, weather: 'storm', lightning: true,
    props: [{ kind: 'fountain', count: 1 }, { kind: 'statue', count: 3 }, { kind: 'barrier', count: 8 }],
    propColor: 0x6c7078, accentColor: 0x9bb8ff, sound: { freq: 4000, q: 0.5, gain: 0.07, lfoHz: 0.3 } }),
  T({ id: 6, environment: { sky: 0x1c3a1c, fog: 0x2f5a2c, fogDensity: 0.034, hemiSky: 0x6ee06a, hemiGround: 0x1c2a14, hemiIntensity: 0.6, sunColor: 0x8cff7a, sunIntensity: 0.7, rimColor: 0xa8ff3a, rimIntensity: 0.4, exposure: 1.0 },
    groundTint: 0x4f7a44, groundTintOpacity: 0.45, weather: 'toxic', lightning: false,
    props: [{ kind: 'dumpster', count: 8 }, { kind: 'escape', count: 5 }, { kind: 'growth', count: 6 }],
    propColor: 0x3d5a36, accentColor: 0x7dff4a, sound: { freq: 300, q: 6, gain: 0.04, lfoHz: 1.4, droneHz: 48 } }),
  T({ id: 7, environment: { sky: 0x0a1230, fog: 0x101a3a, fogDensity: 0.009, hemiSky: 0x6a86d0, hemiGround: 0x141a2a, hemiIntensity: 0.55, sunColor: 0xc8d8ff, sunIntensity: 1.3, rimColor: 0x7aa0ff, rimIntensity: 0.3, exposure: 1.05 },
    groundTint: 0x3a4468, groundTintOpacity: 0.4, weather: 'wind', lightning: false,
    props: [{ kind: 'antenna', count: 8 }, { kind: 'dish', count: 4 }],
    propColor: 0x5a6078, accentColor: 0xff4a3d, sound: { freq: 1200, q: 1.2, gain: 0.06, lfoHz: 0.25 } }),
  T({ id: 8, environment: { sky: 0x3a1a2e, fog: 0x2e1a24, fogDensity: 0.018, hemiSky: 0xc0607a, hemiGround: 0x1c1018, hemiIntensity: 0.55, sunColor: 0xff8a6a, sunIntensity: 0.8, rimColor: 0xff4a2a, rimIntensity: 0.5, exposure: 1.0 },
    groundTint: 0x5a3a44, groundTintOpacity: 0.42, weather: 'embers', lightning: false,
    props: [{ kind: 'bus', count: 1 }, { kind: 'flare', count: 8 }, { kind: 'barrier', count: 8 }, { kind: 'car', count: 4 }],
    propColor: 0x5a4a44, accentColor: 0xff5a3a, sound: { freq: 1800, q: 5, gain: 0.03, lfoHz: 0.12 } }),
  T({ id: 9, environment: { sky: 0x151b24, fog: 0x1e2630, fogDensity: 0.026, hemiSky: 0x6a7c92, hemiGround: 0x12161c, hemiIntensity: 0.5, sunColor: 0x9ab0d0, sunIntensity: 0.8, rimColor: 0xffe08a, rimIntensity: 0.35, exposure: 1.0 },
    groundTint: 0x2c3844, groundTintOpacity: 0.5, weather: 'storm', lightning: true,
    props: [{ kind: 'barrier', count: 10 }, { kind: 'floodlight', count: 6 }, { kind: 'container', count: 3 }],
    propColor: 0x4c5662, accentColor: 0xffe08a, sound: { freq: 3000, q: 0.4, gain: 0.08, lfoHz: 0.35 } }),
  T({ id: 10, environment: { sky: 0x1a0406, fog: 0x2a0709, fogDensity: 0.028, hemiSky: 0xff2a2a, hemiGround: 0x2a0808, hemiIntensity: 0.6, sunColor: 0xff3a30, sunIntensity: 0.9, rimColor: 0xff1a1a, rimIntensity: 0.7, exposure: 0.95 },
    groundTint: 0x7a2a2a, groundTintOpacity: 0.5, weather: 'embers', lightning: false,
    props: [{ kind: 'tank', count: 6 }, { kind: 'growth', count: 10 }],
    propColor: 0x5a1c20, accentColor: 0xff4a3d, sound: { freq: 90, q: 3, gain: 0.07, lfoHz: 1.1, droneHz: 42 } }),
];

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PropSpec { size: [number, number, number]; shape: 'box' | 'cyl' | 'cone'; blocks: boolean; emissive?: boolean; scale?: number }
const PROP_SPECS: Record<PropKind, PropSpec> = {
  sandbag: { size: [2.2, 0.9, 0.9], shape: 'box', blocks: true },
  barrier: { size: [2.4, 1.0, 0.6], shape: 'box', blocks: true },
  booth: { size: [2.2, 2.6, 2.2], shape: 'box', blocks: true },
  car: { size: [4.2, 1.4, 1.9], shape: 'box', blocks: true },
  shelter: { size: [3.0, 2.4, 1.2], shape: 'box', blocks: true },
  kiosk: { size: [1.8, 2.2, 1.8], shape: 'box', blocks: true },
  luggage: { size: [0.8, 0.5, 0.5], shape: 'box', blocks: false },
  transformer: { size: [1.8, 2.6, 1.8], shape: 'box', blocks: true },
  fence: { size: [4.0, 2.0, 0.15], shape: 'box', blocks: false },
  container: { size: [6.0, 2.6, 2.4], shape: 'box', blocks: true },
  tower: { size: [2.5, 9.0, 2.5], shape: 'box', blocks: true },
  fountain: { size: [5.0, 1.0, 5.0], shape: 'cyl', blocks: true },
  statue: { size: [1.2, 4.0, 1.2], shape: 'box', blocks: true },
  dumpster: { size: [2.0, 1.4, 1.2], shape: 'box', blocks: true },
  escape: { size: [3.0, 6.0, 0.4], shape: 'box', blocks: false },
  antenna: { size: [0.2, 8.0, 0.2], shape: 'cyl', blocks: false },
  dish: { size: [2.2, 0.4, 2.2], shape: 'cone', blocks: false },
  bus: { size: [11.0, 3.0, 2.8], shape: 'box', blocks: true },
  flare: { size: [0.15, 0.4, 0.15], shape: 'cyl', blocks: false, emissive: true },
  floodlight: { size: [0.3, 5.5, 0.3], shape: 'cyl', blocks: false, emissive: true },
  tank: { size: [1.8, 4.0, 1.8], shape: 'cyl', blocks: true, emissive: true },
  growth: { size: [1.4, 1.6, 1.4], shape: 'cone', blocks: false, emissive: true },
};

/** Applies a mission theme to the shared map. Call load() on mission start, unload() when leaving. */
export class MissionAtmosphere {
  private group: THREE.Group | null = null;
  private overlay: THREE.Mesh | null = null;
  private weather: THREE.Points | null = null;
  private weatherKind: WeatherKind = 'none';
  private flash: THREE.PointLight | null = null;
  private lightningTimer = 6;
  private flashLeft = 0;
  private theme: MissionTheme | null = null;
  private colliders: BoxCollider[] = [];
  private readonly disposables: { dispose(): void }[] = [];

  constructor(
    private readonly map: AbandonedCityMap,
    private readonly pipeline: RenderPipeline,
    private readonly audio: AudioEngine,
  ) {}

  public getThemeId(): number | null {
    return this.theme?.id ?? null;
  }

  public load(missionId: number): void {
    const theme = MISSION_THEMES.find((t) => t.id === missionId) ?? MISSION_THEMES[0];
    if (this.theme?.id === theme.id) return;
    this.unload();
    this.theme = theme;
    this.pipeline.applyEnvironment(theme.environment);

    // Ground tint overlay
    const om = new THREE.MeshBasicMaterial({ color: theme.groundTint, transparent: true, opacity: theme.groundTintOpacity, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true });
    const og = new THREE.PlaneGeometry(264, 264);
    og.rotateX(-Math.PI * 0.5);
    this.overlay = new THREE.Mesh(og, om);
    this.overlay.position.y = 0.025;
    this.overlay.renderOrder = 1;
    this.disposables.push(om, og);

    this.group = new THREE.Group();
    this.group.name = `MissionTheme${theme.id}`;
    this.group.add(this.overlay);
    this.map.root.add(this.group);
    this.buildProps(theme);
    this.buildWeather(theme);
    this.audio.setAmbientBed(theme.sound);
  }

  public unload(): void {
    if (this.group) this.map.root.remove(this.group);
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
    this.group = null;
    this.overlay = null;
    this.weather = null;
    this.flash = null;
    this.map.removeDecorColliders(this.colliders);
    this.colliders = [];
    this.theme = null;
    this.audio.stopAmbientBed();
    this.pipeline.applyEnvironment(DEFAULT_ENVIRONMENT);
  }

  private buildProps(theme: MissionTheme): void {
    if (!this.group) return;
    const rng = mulberry(theme.id * 7919);
    const keepClear: THREE.Vector3[] = [new THREE.Vector3(0, 0, 3.5)];
    for (const n of this.map.getMissionNodes()) keepClear.push(n.position);
    for (const s of this.map.getSpawnPoints()) keepClear.push(s);
    const placed: { x: number; z: number }[] = [];
    const body = new THREE.MeshStandardMaterial({ color: theme.propColor, roughness: 0.85, metalness: 0.25 });
    const glow = new THREE.MeshStandardMaterial({ color: theme.accentColor, emissive: theme.accentColor, emissiveIntensity: 1.6 });
    this.disposables.push(body, glow);

    for (const entry of theme.props) {
      const spec = PROP_SPECS[entry.kind];
      const [w, h, d] = spec.size;
      for (let i = 0; i < entry.count; i++) {
        let x = 0, z = 0, ok = false;
        const clearR = spec.blocks ? Math.max(w, d) * 0.5 + 6 : 3;
        for (let tries = 0; tries < 30 && !ok; tries++) {
          const ang = rng() * Math.PI * 2;
          const rad = entry.kind === 'fountain' ? 0 : 12 + rng() * 34;
          x = Math.cos(ang) * rad;
          z = Math.sin(ang) * rad;
          if (Math.abs(x) > 47 || Math.abs(z) > 47) continue;
          ok = keepClear.every((p) => Math.hypot(p.x - x, p.z - z) > clearR) &&
            placed.every((p) => Math.hypot(p.x - x, p.z - z) > Math.max(w, d) * 0.5 + 3);
        }
        if (!ok) continue;
        placed.push({ x, z });
        let geo: THREE.BufferGeometry;
        if (spec.shape === 'cyl') geo = new THREE.CylinderGeometry(w * 0.5, w * 0.5, h, 12);
        else if (spec.shape === 'cone') geo = new THREE.ConeGeometry(w * 0.5, h, 10);
        else geo = new THREE.BoxGeometry(w, h, d);
        this.disposables.push(geo);
        const mesh = new THREE.Mesh(geo, spec.emissive ? glow : body);
        mesh.position.set(x, h * 0.5, z);
        mesh.rotation.y = spec.shape === 'box' ? Math.round(rng() * 3) * (Math.PI / 2) : rng() * 6;
        mesh.castShadow = spec.blocks;
        mesh.receiveShadow = true;
        if (spec.blocks) {
          const quarter = Math.abs(Math.sin(mesh.rotation.y)) > 0.7;
          const c = this.map.addDecor(this.group, mesh, { w: quarter ? d : w, h, d: quarter ? w : d });
          if (c) this.colliders.push(c);
        } else {
          this.group.add(mesh);
        }
      }
    }
  }

  private buildWeather(theme: MissionTheme): void {
    if (!this.group || theme.weather === 'none') return;
    this.weatherKind = theme.weather;
    const counts: Record<WeatherKind, number> = { none: 0, rain: 900, storm: 1400, fog: 260, dust: 500, toxic: 420, wind: 300, embers: 380 };
    const n = counts[theme.weather];
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 70;
      pos[i * 3 + 1] = Math.random() * 18;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const colors: Record<WeatherKind, number> = { none: 0, rain: 0xaac4e0, storm: 0xaac4e0, fog: 0xe0ecef, dust: 0xe0b078, toxic: 0x8cff5a, wind: 0xcfd6dc, embers: 0xff7a3a };
    const sizes: Record<WeatherKind, number> = { none: 0, rain: 0.09, storm: 0.1, fog: 1.6, dust: 0.16, toxic: 0.9, wind: 0.08, embers: 0.14 };
    const mat = new THREE.PointsMaterial({ color: colors[theme.weather], size: sizes[theme.weather], transparent: true, opacity: theme.weather === 'fog' || theme.weather === 'toxic' ? 0.18 : 0.6, depthWrite: false });
    this.weather = new THREE.Points(geo, mat);
    this.weather.frustumCulled = false;
    this.disposables.push(geo, mat);
    this.group.add(this.weather);
    if (theme.lightning) {
      this.flash = new THREE.PointLight(0xbcd0ff, 0, 160);
      this.flash.position.set(0, 40, 0);
      this.group.add(this.flash);
    }
  }

  public update(dt: number, focus: THREE.Vector3): void {
    if (!this.theme) return;
    if (this.weather) {
      this.weather.position.set(focus.x, 0, focus.z);
      const a = this.weather.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = a.array as Float32Array;
      const k = this.weatherKind;
      const fall = k === 'storm' ? 34 : k === 'rain' ? 26 : k === 'embers' ? -1.6 : k === 'dust' ? 0.2 : 0.1;
      const driftX = k === 'wind' || k === 'dust' ? 7 : k === 'storm' ? 6 : 0.6;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += driftX * dt;
        arr[i + 1] -= fall * dt;
        if (arr[i + 1] < 0) arr[i + 1] += 18;
        else if (arr[i + 1] > 18) arr[i + 1] -= 18;
        if (arr[i] > 35) arr[i] -= 70;
      }
      a.needsUpdate = true;
    }
    if (this.flash && this.theme.lightning) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 5 + Math.random() * 9;
        this.flashLeft = 0.35;
        this.audio.playThunder();
      }
      if (this.flashLeft > 0) {
        this.flashLeft -= dt;
        this.flash.intensity = Math.random() > 0.4 ? 9 : 2;
      } else {
        this.flash.intensity = 0;
      }
    }
  }
}
