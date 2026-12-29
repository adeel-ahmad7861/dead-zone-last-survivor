import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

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
  private readonly pending = new Map<string, Promise<LoadedModelEntry | null>>();
  private readonly ready = new Map<string, LoadedModelEntry>();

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
