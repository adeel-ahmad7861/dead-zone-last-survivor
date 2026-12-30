import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export type MixamoClipKey = 'shoot' | 'idle' | 'walk' | 'run' | 'attack' | 'death';

export interface MixamoBundle {
  character: THREE.Group;
  bounds: THREE.Box3;
  clips: Partial<Record<MixamoClipKey, THREE.AnimationClip>>;
}

export interface MixamoInstance {
  group: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Partial<Record<MixamoClipKey, THREE.AnimationAction>>;
  rightHandBone: THREE.Object3D | null;
  materials: THREE.MeshStandardMaterial[];
}

export interface LoadedModelEntry {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
  bounds: THREE.Box3;
}

const BRAND_NAME_RE =
  /(badge|logo|emblem|plate|ford|shelby|mustang|gt500|cobra|weaver|manufacturer|brand|decal|text)/i;

/**
 * Shared async GLTF/GLB cache with automatic normalization, shadow setup,
 * SkeletonUtils cloning for rigged models, and brand-logo stripping for wrecked cars.
 */
class ModelCacheImpl {
  private readonly loader = new GLTFLoader();
  private readonly fbxLoader = new FBXLoader();
  private readonly pending = new Map<string, Promise<LoadedModelEntry | null>>();
  private readonly ready = new Map<string, LoadedModelEntry>();
  private mixamoPromise: Promise<MixamoBundle | null> | null = null;
  private mixamoReady: MixamoBundle | null = null;

  private loadFbx(url: string): Promise<THREE.Group | null> {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') {
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      this.fbxLoader.load(
        url,
        (grp) => resolve(grp),
        undefined,
        () => resolve(null),
      );
    });
  }

  /** Strips X/Z root motion from Hips.position so characters stay locked to physics colliders. */
  private stripRootMotionXZ(clip: THREE.AnimationClip): THREE.AnimationClip {
    const cloned = clip.clone();
    for (const track of cloned.tracks) {
      if (track.name.toLowerCase().includes('hips.position')) {
        const v = track.values;
        const x0 = v[0] ?? 0;
        const z0 = v[2] ?? 0;
        for (let i = 0; i < v.length; i += 3) {
          v[i] = x0;
          v[i + 2] = z0;
        }
      }
    }
    return cloned;
  }

  public loadMixamoBundle(): Promise<MixamoBundle | null> {
    if (this.mixamoReady) return Promise.resolve(this.mixamoReady);
    if (!this.mixamoPromise) {
      this.mixamoPromise = (async () => {
        const [charGrp, idleGrp, walkGrp, runGrp, atkGrp, deathGrp] = await Promise.all([
          this.loadFbx('./models/mixamo/character.fbx'),
          this.loadFbx('./models/mixamo/zombie_idle.fbx'),
          this.loadFbx('./models/mixamo/zombie_walk.fbx'),
          this.loadFbx('./models/mixamo/zombie_run.fbx'),
          this.loadFbx('./models/mixamo/zombie_attack.fbx'),
          this.loadFbx('./models/mixamo/zombie_death.fbx'),
        ]);
        if (!charGrp) return null;
        charGrp.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(charGrp);
        const pickClip = (grp: THREE.Group | null, stripXZ = true): THREE.AnimationClip | undefined => {
          const c = grp?.animations?.find((a) => a.tracks.length > 0);
          return c ? (stripXZ ? this.stripRootMotionXZ(c) : c.clone()) : undefined;
        };
        const bundle: MixamoBundle = {
          character: charGrp,
          bounds,
          clips: {
            shoot: pickClip(charGrp, true),
            idle: pickClip(idleGrp, true),
            walk: pickClip(walkGrp, true),
            run: pickClip(runGrp, true),
            attack: pickClip(atkGrp, true),
            death: pickClip(deathGrp, false),
          },
        };
        this.mixamoReady = bundle;
        return bundle;
      })();
    }
    return this.mixamoPromise;
  }

  public instantiateMixamo(
    bundle: MixamoBundle,
    targetHeight: number,
    tintHex?: number,
    emissiveHex?: number,
    overrideMap?: THREE.Texture | null,
  ): MixamoInstance {
    const cloned = cloneSkinned(bundle.character);
    const holder = new THREE.Group();
    const size = new THREE.Vector3();
    bundle.bounds.getSize(size);
    const h = Math.max(0.001, size.y);
    const scale = targetHeight / h;
    cloned.scale.setScalar(scale);

    const center = new THREE.Vector3();
    bundle.bounds.getCenter(center);
    cloned.position.set(
      -center.x * scale,
      -bundle.bounds.min.y * scale,
      -center.z * scale,
    );

    let rightHandBone: THREE.Object3D | null = null;
    const materials: THREE.MeshStandardMaterial[] = [];

    cloned.traverse((obj) => {
      if (obj.name.toLowerCase().includes('righthand') && !rightHandBone) {
        rightHandBone = obj;
      }
      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.material) {
        const srcList = Array.isArray(obj.material) ? obj.material : [obj.material];
        const nextList = srcList.map((m) => {
          const cm = m.clone();
          if (cm instanceof THREE.MeshStandardMaterial || cm instanceof THREE.MeshPhongMaterial) {
            if (overrideMap && 'map' in cm) {
              cm.map = overrideMap;
              cm.color.setHex(0xffffff);
              if ('roughness' in cm) cm.roughness = 0.88;
              if ('metalness' in cm) cm.metalness = 0.05;
              cm.needsUpdate = true;
            } else if (tintHex !== undefined) {
              cm.color.setHex(tintHex);
              if ('map' in cm) cm.map = null;
              if ('roughness' in cm) cm.roughness = 0.85;
              if ('metalness' in cm) cm.metalness = 0.08;
              cm.needsUpdate = true;
            }
            if (emissiveHex !== undefined && 'emissive' in cm) {
              cm.emissive.setHex(emissiveHex);
              cm.emissiveIntensity = 0.32;
            }
            if (cm instanceof THREE.MeshStandardMaterial) {
              materials.push(cm);
            }
          }
          return cm;
        });
        obj.material = Array.isArray(obj.material) ? nextList : nextList[0];
      }
    });

    holder.add(cloned);
    const mixer = new THREE.AnimationMixer(cloned);
    const actions: Partial<Record<MixamoClipKey, THREE.AnimationAction>> = {};
    (Object.keys(bundle.clips) as MixamoClipKey[]).forEach((k) => {
      const clip = bundle.clips[k];
      if (clip) {
        const act = mixer.clipAction(clip);
        if (k === 'death') {
          act.setLoop(THREE.LoopOnce, 1);
          act.clampWhenFinished = true;
        }
        actions[k] = act;
      }
    });

    return { group: holder, mixer, actions, rightHandBone, materials };
  }

  public load(url: string): Promise<LoadedModelEntry | null> {
    const cached = this.ready.get(url);
    if (cached) return Promise.resolve(cached);
    let p = this.pending.get(url);
    if (!p) {
      p = new Promise<LoadedModelEntry | null>((resolve) => {
        this.loader.load(
          url,
          (gltf: GLTF) => {
            const root = gltf.scene;
            root.updateMatrixWorld(true);
            const bounds = new THREE.Box3().setFromObject(root);
            const entry: LoadedModelEntry = {
              scene: root,
              animations: gltf.animations ?? [],
              bounds,
            };
            this.ready.set(url, entry);
            resolve(entry);
          },
          undefined,
          () => resolve(null),
        );
      });
      this.pending.set(url, p);
    }
    return p;
  }

  /**
   * Clones a loaded model (preserving skeletal skins if rigged), scales it to targetHeight,
   * and grounds its bottom at y = 0.
   */
  public instantiate(
    entry: LoadedModelEntry,
    targetHeight: number,
    options: { stripBrands?: boolean; weatherWreck?: boolean } = {},
  ): THREE.Group {
    const cloned = cloneSkinned(entry.scene);
    const holder = new THREE.Group();

    const size = new THREE.Vector3();
    entry.bounds.getSize(size);
    const h = Math.max(0.001, size.y);
    const scale = targetHeight / h;
    cloned.scale.setScalar(scale);

    // Center X/Z and place bottom at y = 0
    const center = new THREE.Vector3();
    entry.bounds.getCenter(center);
    cloned.position.set(
      -center.x * scale,
      -entry.bounds.min.y * scale,
      -center.z * scale,
    );

    cloned.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const matName = Array.isArray(obj.material)
        ? obj.material.map((m) => m.name).join(' ')
        : obj.material?.name ?? '';
      if (options.stripBrands && (BRAND_NAME_RE.test(obj.name) || BRAND_NAME_RE.test(matName))) {
        obj.visible = false;
        return;
      }
      obj.castShadow = true;
      obj.receiveShadow = true;

      if (options.weatherWreck && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const clonedMats = mats.map((m) => {
          const cm = m.clone();
          if (cm instanceof THREE.MeshStandardMaterial) {
            // Weathered scorched/dusty apocalyptic wreck finish
            cm.color.multiplyScalar(0.48);
            cm.color.lerp(new THREE.Color(0x4a3b2c), 0.35);
            cm.roughness = Math.min(1, Math.max(0.75, cm.roughness + 0.35));
            cm.metalness = Math.min(0.45, cm.metalness * 0.55);
            if ('clearcoat' in cm) {
              (cm as THREE.MeshPhysicalMaterial).clearcoat = 0;
            }
          }
          return cm;
        });
        obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];
      }
    });

    holder.add(cloned);
    return holder;
  }
}

export const ModelCache = new ModelCacheImpl();
