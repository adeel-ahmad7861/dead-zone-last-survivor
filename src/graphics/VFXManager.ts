import * as THREE from 'three';

interface MuzzleFlashSlot {
  group: THREE.Group;
  materials: THREE.MeshBasicMaterial[];
  age: number;
  duration: number;
  active: boolean;
}

interface TransientLightSlot {
  light: THREE.PointLight;
  age: number;
  duration: number;
  peakIntensity: number;
  active: boolean;
}

interface TracerSlot {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  active: boolean;
}

interface ShellCasingSlot {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  age: number;
  duration: number;
  bounced: boolean;
  active: boolean;
}

interface PuffSlot {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  startScale: number;
  endScale: number;
  startOpacity: number;
  age: number;
  duration: number;
  active: boolean;
}

interface ShockwaveSlot {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  startRadius: number;
  endRadius: number;
  age: number;
  duration: number;
  active: boolean;
}

interface ScorchSlot {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  active: boolean;
}

/**
 * Pooled Zero-GC 3D Visual Effects Manager for Dead Zone: Last Survivor.
 * Handles muzzle flashes + transient point lights, high-speed bullet tracers,
 * spinning brass shell casings, zombie blood/ichor & headshot crimson mist bursts,
 * wall impact sparks + concrete dust puffs, multi-layered explosions with shockwave rings
 * and ground scorch decals, and ambient floating quarantine ash/embers.
 */
export class VFXManager {
  private readonly scene: THREE.Scene;
  private readonly root: THREE.Group;

  // Pools
  private readonly muzzlePool: MuzzleFlashSlot[] = [];
  private readonly lightPool: TransientLightSlot[] = [];
  private readonly tracerPool: TracerSlot[] = [];
  private readonly casingPool: ShellCasingSlot[] = [];
  private readonly puffPool: PuffSlot[] = [];
  private readonly ringPool: ShockwaveSlot[] = [];
  private readonly scorchPool: ScorchSlot[] = [];

  private nextMuzzleIdx = 0;
  private nextLightIdx = 0;
  private nextTracerIdx = 0;
  private nextCasingIdx = 0;
  private nextPuffIdx = 0;
  private nextRingIdx = 0;
  private nextScorchIdx = 0;

  // Instanced 3D micro-particle pool (blood droplets, sparks, embers, debris)
  private readonly maxParticles = 384;
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly pActive = new Uint8Array(384);
  private readonly pPos = new Float32Array(384 * 3);
  private readonly pVel = new Float32Array(384 * 3);
  private readonly pGravity = new Float32Array(384);
  private readonly pDrag = new Float32Array(384);
  private readonly pScale = new Float32Array(384);
  private readonly pBounce = new Float32Array(384);
  private readonly pAge = new Float32Array(384);
  private readonly pDuration = new Float32Array(384);
  private nextParticleIdx = 0;

  // Ambient floating ash & glowing embers across Quarantine Sector 07
  private readonly ashCount = 260;
  private readonly ashPoints: THREE.Points;
  private readonly ashPositions: Float32Array;
  private readonly ashDrift: Float32Array;
  private elapsedTime = 0;

  // Reusable zero-GC math scratch objects
  private readonly _dir = new THREE.Vector3();
  private readonly _mid = new THREE.Vector3();
  private readonly _up = new THREE.Vector3(0, 1, 0);
  private readonly _quat = new THREE.Quaternion();
  private readonly _pos = new THREE.Vector3();
  private readonly _scale = new THREE.Vector3();
  private readonly _mat4 = new THREE.Matrix4();
  private readonly _color = new THREE.Color();
  private readonly _hiddenMat4 = new THREE.Matrix4().makeScale(0, 0, 0);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'VFXRoot';
    this.scene.add(this.root);

    this.initMuzzlePool(12);
    this.initLightPool(8);
    this.initTracerPool(36);
    this.initCasingPool(40);
    this.initPuffPool(48);
    this.initRingPool(16);
    this.initScorchPool(18);

    // Instanced particle mesh (octahedron shards/droplets)
    const partGeo = new THREE.OctahedronGeometry(0.055, 0);
    const partMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
    });
    this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, this.maxParticles);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < this.maxParticles; i++) {
      this.particleMesh.setMatrixAt(i, this._hiddenMat4);
      this.particleMesh.setColorAt(i, this._color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
    this.root.add(this.particleMesh);

    // Ambient floating ash & ember field
    this.ashPositions = new Float32Array(this.ashCount * 3);
    this.ashDrift = new Float32Array(this.ashCount * 3);
    this.ashPoints = this.createAmbientAshField();
    this.root.add(this.ashPoints);
  }

  // ---------------------------------------------------------------------------
  // Pool Initializers
  // ---------------------------------------------------------------------------

  private initMuzzlePool(count: number): void {
    const starTex = this.buildRadialFlashTexture(64, '#ffffff', '#ffaa33');
    const axialGeo = new THREE.PlaneGeometry(0.52, 0.22);
    axialGeo.translate(0.22, 0, 0);
    const frontGeo = new THREE.PlaneGeometry(0.32, 0.32);

    for (let i = 0; i < count; i++) {
      const group = new THREE.Group();
      group.visible = false;

      const mats: THREE.MeshBasicMaterial[] = [];
      const makeMat = () => {
        const m = new THREE.MeshBasicMaterial({
          map: starTex ?? null,
          color: 0xffc46b,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        mats.push(m);
        return m;
      };

      const p1 = new THREE.Mesh(axialGeo, makeMat());
      p1.rotation.y = -Math.PI * 0.5;
      const p2 = new THREE.Mesh(axialGeo, makeMat());
      p2.rotation.y = -Math.PI * 0.5;
      p2.rotation.z = Math.PI * 0.5;
      const p3 = new THREE.Mesh(frontGeo, makeMat());
      p3.position.z = 0.06;

      group.add(p1, p2, p3);
      this.root.add(group);

      this.muzzlePool.push({
        group,
        materials: mats,
        age: 0,
        duration: 0.06,
        active: false,
      });
    }
  }

  private initLightPool(count: number): void {
    for (let i = 0; i < count; i++) {
      const light = new THREE.PointLight(0xffa94d, 0, 14, 1.8);
      light.castShadow = false;
      light.visible = false;
      this.root.add(light);
      this.lightPool.push({
        light,
        age: 0,
        duration: 0.08,
        peakIntensity: 0,
        active: false,
      });
    }
  }

  private initTracerPool(count: number): void {
    // Unit-length cylinder along Y axis so scaling Y = tracer length
    const geo = new THREE.CylinderGeometry(0.014, 0.008, 1, 5, 1, true);
    for (let i = 0; i < count; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: 0xffe08a,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, material);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      this.tracerPool.push({
        mesh,
        material,
        age: 0,
        duration: 0.075,
        active: false,
      });
    }
  }

  private initCasingPool(count: number): void {
    const geo = new THREE.CylinderGeometry(0.012, 0.012, 0.048, 6);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xd9a84e,
      roughness: 0.28,
      metalness: 0.88,
    });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.casingPool.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        age: 0,
        duration: 1.4,
        bounced: false,
        active: false,
      });
    }
  }

  private initPuffPool(count: number): void {
    const geo = new THREE.IcosahedronGeometry(0.35, 1);
    for (let i = 0; i < count; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: 0x888888,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, material);
      mesh.visible = false;
      this.root.add(mesh);
      this.puffPool.push({
        mesh,
        material,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 0.3,
        endScale: 1.2,
        startOpacity: 0.5,
        age: 0,
        duration: 0.4,
        active: false,
      });
    }
  }

  private initRingPool(count: number): void {
    const geo = new THREE.RingGeometry(0.72, 1.0, 28);
    geo.rotateX(-Math.PI * 0.5);
    for (let i = 0; i < count; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: 0xff7b29,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, material);
      mesh.visible = false;
      this.root.add(mesh);
      this.ringPool.push({
        mesh,
        material,
        startRadius: 0.3,
        endRadius: 4.0,
        age: 0,
        duration: 0.38,
        active: false,
      });
    }
  }

  private initScorchPool(count: number): void {
    const scorchTex = this.buildScorchTexture(128);
    const geo = new THREE.CircleGeometry(1, 18);
    geo.rotateX(-Math.PI * 0.5);
    for (let i = 0; i < count; i++) {
      const material = new THREE.MeshBasicMaterial({
        map: scorchTex ?? null,
        color: 0x0a0a0c,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, material);
      mesh.visible = false;
      mesh.renderOrder = 1;
      this.root.add(mesh);
      this.scorchPool.push({
        mesh,
        material,
        age: 0,
        duration: 14,
        active: false,
      });
    }
  }

  private createAmbientAshField(): THREE.Points {
    const geo = new THREE.BufferGeometry();
    const colors = new Float32Array(this.ashCount * 3);

    for (let i = 0; i < this.ashCount; i++) {
      const i3 = i * 3;
      this.ashPositions[i3] = (Math.random() - 0.5) * 96;
      this.ashPositions[i3 + 1] = Math.random() * 14 + 0.3;
      this.ashPositions[i3 + 2] = (Math.random() - 0.5) * 96;

      const isEmber = Math.random() < 0.28;
      if (isEmber) {
        // Rising glowing orange ember
        this.ashDrift[i3] = (Math.random() - 0.35) * 1.2;
        this.ashDrift[i3 + 1] = 0.55 + Math.random() * 1.1;
        this.ashDrift[i3 + 2] = (Math.random() - 0.5) * 1.0;
        colors[i3] = 1.0;
        colors[i3 + 1] = 0.44 + Math.random() * 0.26;
        colors[i3 + 2] = 0.12;
      } else {
        // Floating pale ash flake
        this.ashDrift[i3] = (Math.random() - 0.3) * 0.85;
        this.ashDrift[i3 + 1] = -0.22 - Math.random() * 0.35;
        this.ashDrift[i3 + 2] = (Math.random() - 0.5) * 0.85;
        const g = 0.52 + Math.random() * 0.24;
        colors[i3] = g;
        colors[i3 + 1] = g * 0.98;
        colors[i3 + 2] = g * 1.04;
      }
    }

    geo.setAttribute('position', new THREE.BufferAttribute(this.ashPositions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const spriteTex = this.buildRadialFlashTexture(32, '#ffffff', '#ffffff');
    const mat = new THREE.PointsMaterial({
      size: 0.16,
      map: spriteTex ?? null,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return pts;
  }

  // ---------------------------------------------------------------------------
  // Public Zero-GC Spawn API
  // ---------------------------------------------------------------------------

  /**
   * 1. Muzzle flash: 3D cross-plane additive star + transient warm PointLight pulse.
   */
  public spawnMuzzleFlash(
    position: THREE.Vector3,
    direction: THREE.Vector3,
    scale = 1.0,
    colorHex = 0xffc062
  ): void {
    const slot = this.muzzlePool[this.nextMuzzleIdx];
    this.nextMuzzleIdx = (this.nextMuzzleIdx + 1) % this.muzzlePool.length;

    slot.active = true;
    slot.age = 0;
    slot.duration = 0.055;
    slot.group.visible = true;
    slot.group.position.copy(position);

    this._dir.copy(direction);
    if (this._dir.lengthSq() < 0.0001) {
      this._dir.set(0, 0, 1);
    } else {
      this._dir.normalize();
    }

    this._mid.copy(position).add(this._dir);
    slot.group.lookAt(this._mid);
    slot.group.rotateZ(Math.random() * Math.PI * 2);
    const s = scale * (0.85 + Math.random() * 0.35);
    slot.group.scale.set(s, s, s);

    for (let i = 0; i < slot.materials.length; i++) {
      slot.materials[i].color.setHex(colorHex);
      slot.materials[i].opacity = 0.96;
    }

    // Transient warm point light reflecting off wet asphalt puddles
    this.spawnTransientLight(position, colorHex, 4.2 * scale, 11, 0.065);
  }

  /**
   * 2. High-speed bullet tracer streak between muzzle and hit point.
   */
  public spawnTracer(
    start: THREE.Vector3,
    end: THREE.Vector3,
    colorHex = 0xffe294,
    thickness = 1.0,
    duration = 0.07
  ): void {
    this._dir.subVectors(end, start);
    const dist = this._dir.length();
    if (dist < 0.25) return;

    this._dir.multiplyScalar(1 / dist);

    // Cap visual tracer streak length for crisp high-velocity feel while covering the trajectory
    const streakLen = Math.min(dist, 26);
    this._mid.copy(start).addScaledVector(this._dir, Math.min(dist * 0.5, streakLen * 0.5 + 0.6));

    const slot = this.tracerPool[this.nextTracerIdx];
    this.nextTracerIdx = (this.nextTracerIdx + 1) % this.tracerPool.length;

    slot.active = true;
    slot.age = 0;
    slot.duration = duration;
    slot.material.color.setHex(colorHex);
    slot.material.opacity = 0.92;

    slot.mesh.position.copy(this._mid);
    this._quat.setFromUnitVectors(this._up, this._dir);
    slot.mesh.quaternion.copy(this._quat);
    slot.mesh.scale.set(thickness, streakLen, thickness);
    slot.mesh.visible = true;
  }

  /**
   * 3. Spinning brass shell casing ejecting with gravity & street bounce.
   */
  public spawnShellCasing(
    position: THREE.Vector3,
    ejectDirection?: THREE.Vector3
  ): void {
    const slot = this.casingPool[this.nextCasingIdx];
    this.nextCasingIdx = (this.nextCasingIdx + 1) % this.casingPool.length;

    slot.active = true;
    slot.age = 0;
    slot.duration = 1.35;
    slot.bounced = false;
    slot.mesh.visible = true;
    slot.mesh.position.copy(position);
    slot.mesh.rotation.set(
      Math.random() * Math.PI,
      Math.random() * Math.PI,
      Math.random() * Math.PI
    );

    if (ejectDirection && ejectDirection.lengthSq() > 0.001) {
      this._dir.copy(ejectDirection).normalize();
      slot.vx = this._dir.x * (2.2 + Math.random() * 1.1);
      slot.vy = 2.4 + Math.random() * 1.1;
      slot.vz = this._dir.z * (2.2 + Math.random() * 1.1);
    } else {
      slot.vx = (Math.random() - 0.5) * 2.5;
      slot.vy = 2.5 + Math.random() * 1.0;
      slot.vz = (Math.random() - 0.5) * 2.5;
    }

    slot.rx = (Math.random() - 0.5) * 26;
    slot.ry = (Math.random() - 0.5) * 26;
    slot.rz = (Math.random() - 0.5) * 26;
  }

  /**
   * 4. Zombie hit blood/ichor burst + optional headshot crimson mist burst.
   */
  public spawnBloodBurst(
    position: THREE.Vector3,
    normal?: THREE.Vector3,
    isHeadshot = false,
    isBioluminescent = false
  ): void {
    const nx = normal ? normal.x : 0;
    const ny = normal ? normal.y : 0.4;
    const nz = normal ? normal.z : 0;

    const count = isHeadshot ? 18 : 10;
    for (let i = 0; i < count; i++) {
      const speed = (isHeadshot ? 3.4 : 2.2) + Math.random() * 3.0;
      const vx = (nx * 0.7 + (Math.random() - 0.5) * 1.4) * speed;
      const vy = (Math.max(0.2, ny) + Math.random() * 0.9) * speed * 0.75;
      const vz = (nz * 0.7 + (Math.random() - 0.5) * 1.4) * speed;

      let colorHex = Math.random() > 0.35 ? 0x9e1118 : 0x56090d;
      if (isBioluminescent) {
        colorHex = Math.random() > 0.4 ? 0xff7a1a : 0x84ff2e;
      } else if (isHeadshot && Math.random() > 0.45) {
        colorHex = 0xd91e2a;
      }

      this.emitParticle(
        position.x,
        position.y,
        position.z,
        vx,
        vy,
        vz,
        colorHex,
        isHeadshot ? 1.15 : 0.85,
        13.5,
        0.96,
        0.1,
        0.34 + Math.random() * 0.24
      );
    }

    if (isHeadshot) {
      this.spawnHeadshotMist(position, normal);
    } else {
      this.spawnPuff(
        position.x,
        position.y,
        position.z,
        nx * 0.5,
        0.4,
        nz * 0.5,
        isBioluminescent ? 0xc86419 : 0x6b0d12,
        0.22,
        0.72,
        0.38,
        0.24
      );
    }
  }

  /**
   * Dedicated headshot crimson mist cloud + bright lethal burst.
   */
  public spawnHeadshotMist(position: THREE.Vector3, normal?: THREE.Vector3): void {
    const nx = normal ? normal.x : 0;
    const nz = normal ? normal.z : 0;
    this.spawnPuff(
      position.x,
      position.y,
      position.z,
      nx * 0.7,
      0.65,
      nz * 0.7,
      0xb5141e,
      0.32,
      1.35,
      0.52,
      0.36
    );
    this.spawnPuff(
      position.x + (Math.random() - 0.5) * 0.2,
      position.y + 0.1,
      position.z + (Math.random() - 0.5) * 0.2,
      0,
      0.9,
      0,
      0x7a0b12,
      0.25,
      1.05,
      0.42,
      0.44
    );
  }

  /**
   * 5. Environment bullet impact sparks + concrete dust puffs.
   */
  public spawnWallImpact(position: THREE.Vector3, normal?: THREE.Vector3): void {
    const nx = normal ? normal.x : 0;
    const ny = normal ? normal.y : 1;
    const nz = normal ? normal.z : 0;

    // Ricochet metal/stone sparks
    for (let i = 0; i < 8; i++) {
      const speed = 3.2 + Math.random() * 4.5;
      const vx = (nx + (Math.random() - 0.5) * 1.1) * speed;
      const vy = (ny + Math.random() * 0.85) * speed * 0.75;
      const vz = (nz + (Math.random() - 0.5) * 1.1) * speed;
      const sparkHex = i % 2 === 0 ? 0xffcc66 : 0xff8833;
      this.emitParticle(
        position.x,
        position.y,
        position.z,
        vx,
        vy,
        vz,
        sparkHex,
        0.72,
        14.0,
        0.95,
        0.45,
        0.22 + Math.random() * 0.18
      );
    }

    // Concrete dust puff
    this.spawnPuff(
      position.x + nx * 0.06,
      position.y + ny * 0.06,
      position.z + nz * 0.06,
      nx * 0.85,
      0.55 + Math.max(0, ny) * 0.4,
      nz * 0.85,
      0x7a808a,
      0.2,
      0.95,
      0.42,
      0.38
    );
  }

  /**
   * Alias for spawnWallImpact so callers using spawnBulletImpact work seamlessly.
   */
  public spawnBulletImpact(position: THREE.Vector3, normal?: THREE.Vector3): void {
    this.spawnWallImpact(position, normal);
  }

  /**
   * Mutant / Boss bioluminescent acid impact splash.
   */
  public spawnAcidImpact(position: THREE.Vector3, radius = 1.6): void {
    this.spawnShockwaveRing(position, radius, 0x74ff2e, 0.34);
    this.spawnPuff(
      position.x,
      position.y + 0.2,
      position.z,
      0,
      1.1,
      0,
      0x65e629,
      0.35,
      radius * 0.9,
      0.52,
      0.42
    );
    for (let i = 0; i < 12; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.8 + Math.random() * 3.2;
      this.emitParticle(
        position.x,
        position.y + 0.15,
        position.z,
        Math.cos(ang) * spd,
        2.0 + Math.random() * 2.5,
        Math.sin(ang) * spd,
        0x8aff3b,
        0.95,
        12.0,
        0.95,
        0.2,
        0.38
      );
    }
  }

  /**
   * 6. Multi-layered explosion: core fireball + dark smoke cloud + expanding shockwave ring +
   * ground scorch mark + flying ember/debris particles + transient blast PointLight!
   */
  public spawnExplosion(
    position: THREE.Vector3,
    radius = 4.5,
    colorHex = 0xff6b1a
  ): void {
    const scaleFactor = Math.max(0.5, radius / 4.0);

    // Bright hot fireball core
    this.spawnPuff(
      position.x,
      position.y + 0.35,
      position.z,
      0,
      1.2,
      0,
      0xffb84d,
      0.55 * scaleFactor,
      2.6 * scaleFactor,
      0.92,
      0.28
    );

    // Secondary orange flame envelope
    this.spawnPuff(
      position.x,
      position.y + 0.5,
      position.z,
      0,
      1.8,
      0,
      colorHex,
      0.75 * scaleFactor,
      3.5 * scaleFactor,
      0.78,
      0.44
    );

    // Billowing dark tactical smoke puffs
    for (let s = 0; s < 3; s++) {
      this.spawnPuff(
        position.x + (Math.random() - 0.5) * 0.8,
        position.y + 0.6 + s * 0.3,
        position.z + (Math.random() - 0.5) * 0.8,
        (Math.random() - 0.5) * 1.4,
        2.1 + Math.random() * 1.2,
        (Math.random() - 0.5) * 1.4,
        0x1d2026,
        0.7 * scaleFactor,
        3.8 * scaleFactor,
        0.55,
        0.85
      );
    }

    // Expanding ground shockwave ring
    this.spawnShockwaveRing(position, radius * 1.1, colorHex, 0.42);

    // Persistent asphalt scorch mark
    this.spawnScorchMark(position.x, position.z, Math.min(4.2, radius * 0.72));

    // Flying glowing embers & charred debris
    const emberCount = Math.min(34, Math.round(22 * scaleFactor));
    for (let i = 0; i < emberCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const spd = (3.5 + Math.random() * 7.5) * Math.sqrt(scaleFactor);
      const vx = Math.cos(theta) * spd;
      const vy = (3.2 + Math.random() * 6.5) * Math.sqrt(scaleFactor);
      const vz = Math.sin(theta) * spd;
      const pColor = i % 3 === 0 ? 0x2b2d33 : i % 2 === 0 ? 0xffae42 : colorHex;
      this.emitParticle(
        position.x,
        position.y + 0.35,
        position.z,
        vx,
        vy,
        vz,
        pColor,
        1.25,
        14.5,
        0.96,
        0.42,
        0.55 + Math.random() * 0.45
      );
    }

    // High-intensity blast PointLight illuminating nearby buildings & wet pavement
    this.spawnTransientLight(
      this._pos.set(position.x, position.y + 1.1, position.z),
      colorHex,
      11.5 * scaleFactor,
      24 * scaleFactor,
      0.38
    );
  }

  /**
   * Spawns a ground-aligned expanding shockwave ring (for Explosions, Boss Ground Slams, etc.).
   */
  public spawnShockwaveRing(
    position: THREE.Vector3,
    maxRadius = 5.0,
    colorHex = 0xff7b29,
    duration = 0.4
  ): void {
    const slot = this.ringPool[this.nextRingIdx];
    this.nextRingIdx = (this.nextRingIdx + 1) % this.ringPool.length;

    slot.active = true;
    slot.age = 0;
    slot.duration = duration;
    slot.startRadius = 0.35;
    slot.endRadius = Math.max(0.8, maxRadius);
    slot.material.color.setHex(colorHex);
    slot.material.opacity = 0.9;
    slot.mesh.position.set(position.x, Math.max(0.06, position.y * 0.2 + 0.06), position.z);
    slot.mesh.scale.set(slot.startRadius, 1, slot.startRadius);
    slot.mesh.visible = true;
  }

  // ---------------------------------------------------------------------------
  // Internal Emitters
  // ---------------------------------------------------------------------------

  private spawnTransientLight(
    position: THREE.Vector3,
    colorHex: number,
    intensity: number,
    distance: number,
    duration: number
  ): void {
    const slot = this.lightPool[this.nextLightIdx];
    this.nextLightIdx = (this.nextLightIdx + 1) % this.lightPool.length;

    slot.active = true;
    slot.age = 0;
    slot.duration = duration;
    slot.peakIntensity = intensity;
    slot.light.color.setHex(colorHex);
    slot.light.intensity = intensity;
    slot.light.distance = distance;
    slot.light.position.copy(position);
    slot.light.visible = true;
  }

  private spawnPuff(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    startScale: number,
    endScale: number,
    startOpacity: number,
    duration: number
  ): void {
    const slot = this.puffPool[this.nextPuffIdx];
    this.nextPuffIdx = (this.nextPuffIdx + 1) % this.puffPool.length;

    slot.active = true;
    slot.age = 0;
    slot.duration = duration;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.startOpacity = startOpacity;
    slot.material.color.setHex(colorHex);
    slot.material.opacity = startOpacity;
    slot.mesh.position.set(x, y, z);
    slot.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    slot.mesh.scale.setScalar(startScale);
    slot.mesh.visible = true;
  }

  private spawnScorchMark(x: number, z: number, radius: number): void {
    const slot = this.scorchPool[this.nextScorchIdx];
    this.nextScorchIdx = (this.nextScorchIdx + 1) % this.scorchPool.length;

    slot.active = true;
    slot.age = 0;
    slot.duration = 16;
    slot.material.opacity = 0.76;
    slot.mesh.position.set(x, 0.025, z);
    slot.mesh.scale.set(radius, 1, radius);
    slot.mesh.visible = true;
  }

  private emitParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    scale: number,
    gravity: number,
    drag: number,
    bounce: number,
    duration: number
  ): void {
    const idx = this.nextParticleIdx;
    this.nextParticleIdx = (this.nextParticleIdx + 1) % this.maxParticles;
    const i3 = idx * 3;

    this.pActive[idx] = 1;
    this.pPos[i3] = x;
    this.pPos[i3 + 1] = y;
    this.pPos[i3 + 2] = z;
    this.pVel[i3] = vx;
    this.pVel[i3 + 1] = vy;
    this.pVel[i3 + 2] = vz;
    this.pGravity[idx] = gravity;
    this.pDrag[idx] = drag;
    this.pScale[idx] = scale;
    this.pBounce[idx] = bounce;
    this.pAge[idx] = 0;
    this.pDuration[idx] = duration;

    this.particleMesh.setColorAt(idx, this._color.setHex(colorHex));
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  // ---------------------------------------------------------------------------
  // Per-Frame Zero-GC Update Loop
  // ---------------------------------------------------------------------------

  public update(dt: number, anchorPos?: THREE.Vector3): void {
    const clampedDt = Math.min(0.1, Math.max(0, dt));
    this.elapsedTime += clampedDt;

    // 1. Muzzle flashes
    for (let i = 0; i < this.muzzlePool.length; i++) {
      const s = this.muzzlePool[i];
      if (!s.active) continue;
      s.age += clampedDt;
      if (s.age >= s.duration) {
        s.active = false;
        s.group.visible = false;
      } else {
        const t = 1 - s.age / s.duration;
        for (let m = 0; m < s.materials.length; m++) {
          s.materials[m].opacity = t;
        }
      }
    }

    // 2. Transient PointLights
    for (let i = 0; i < this.lightPool.length; i++) {
      const s = this.lightPool[i];
      if (!s.active) continue;
      s.age += clampedDt;
      if (s.age >= s.duration) {
        s.active = false;
        s.light.intensity = 0;
        s.light.visible = false;
      } else {
        const t = 1 - s.age / s.duration;
        s.light.intensity = s.peakIntensity * (t * t);
      }
    }

    // 3. Bullet tracers
    for (let i = 0; i < this.tracerPool.length; i++) {
      const s = this.tracerPool[i];
      if (!s.active) continue;
      s.age += clampedDt;
      if (s.age >= s.duration) {
        s.active = false;
        s.mesh.visible = false;
      } else {
        s.material.opacity = 1 - s.age / s.duration;
      }
    }

    // 4. Spinning brass shell casings with street bounce
    for (let i = 0; i < this.casingPool.length; i++) {
      const s = this.casingPool[i];
      if (!s.active) continue;
      s.age += clampedDt;
      if (s.age >= s.duration) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }

      s.vy -= 14.5 * clampedDt;
      s.mesh.position.x += s.vx * clampedDt;
      s.mesh.position.y += s.vy * clampedDt;
      s.mesh.position.z += s.vz * clampedDt;

      if (s.mesh.position.y <= 0.025) {
        s.mesh.position.y = 0.025;
        s.vy = Math.abs(s.vy) * 0.42;
        s.vx *= 0.65;
        s.vz *= 0.65;
        s.rx *= 0.5;
        s.ry *= 0.5;
        s.rz *= 0.5;
        s.bounced = true;
      }

      if (!s.bounced || Math.abs(s.vy) > 0.15) {
        s.mesh.rotation.x += s.rx * clampedDt;
        s.mesh.rotation.y += s.ry * clampedDt;
        s.mesh.rotation.z += s.rz * clampedDt;
      }
    }

    // 5. Mist / smoke / fireball puffs
    for (let i = 0; i < this.puffPool.length; i++) {
      const s = this.puffPool[i];
      if (!s.active) continue;
      s.age += clampedDt;
      if (s.age >= s.duration) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const p = s.age / s.duration;
      const ease = 1 - (1 - p) * (1 - p);
      s.mesh.position.x += s.vx * clampedDt;
      s.mesh.position.y += s.vy * clampedDt;
      s.mesh.position.z += s.vz * clampedDt;
      s.mesh.scale.setScalar(s.startScale + (s.endScale - s.startScale) * ease);
      s.material.opacity = s.startOpacity * (1 - p);
    }

    // 6. Shockwave rings
    for (let i = 0; i < this.ringPool.length; i++) {
      const s = this.ringPool[i];
      if (!s.active) continue;
      s.age += clampedDt;
      if (s.age >= s.duration) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const p = s.age / s.duration;
      const rad = s.startRadius + (s.endRadius - s.startRadius) * (1 - (1 - p) * (1 - p));
      s.mesh.scale.set(rad, 1, rad);
      s.material.opacity = 0.9 * (1 - p);
    }

    // 7. Ground scorch decals
    for (let i = 0; i < this.scorchPool.length; i++) {
      const s = this.scorchPool[i];
      if (!s.active) continue;
      s.age += clampedDt;
      if (s.age >= s.duration) {
        s.active = false;
        s.mesh.visible = false;
      } else if (s.age > s.duration - 3) {
        s.material.opacity = 0.76 * ((s.duration - s.age) / 3);
      }
    }

    // 8. Instanced 3D micro-particles
    let dirtyParticles = false;
    for (let i = 0; i < this.maxParticles; i++) {
      if (this.pActive[i] === 0) continue;
      dirtyParticles = true;
      this.pAge[i] += clampedDt;
      if (this.pAge[i] >= this.pDuration[i]) {
        this.pActive[i] = 0;
        this.particleMesh.setMatrixAt(i, this._hiddenMat4);
        continue;
      }

      const i3 = i * 3;
      this.pVel[i3 + 1] -= this.pGravity[i] * clampedDt;
      this.pVel[i3] *= this.pDrag[i];
      this.pVel[i3 + 2] *= this.pDrag[i];

      this.pPos[i3] += this.pVel[i3] * clampedDt;
      this.pPos[i3 + 1] += this.pVel[i3 + 1] * clampedDt;
      this.pPos[i3 + 2] += this.pVel[i3 + 2] * clampedDt;

      if (this.pPos[i3 + 1] <= 0.03) {
        this.pPos[i3 + 1] = 0.03;
        this.pVel[i3 + 1] = Math.abs(this.pVel[i3 + 1]) * this.pBounce[i];
        this.pVel[i3] *= 0.7;
        this.pVel[i3 + 2] *= 0.7;
      }

      const lifeLeft = 1 - this.pAge[i] / this.pDuration[i];
      const sc = this.pScale[i] * (0.35 + 0.65 * lifeLeft);
      this._pos.set(this.pPos[i3], this.pPos[i3 + 1], this.pPos[i3 + 2]);
      this._quat.identity();
      this._scale.set(sc, sc, sc);
      this._mat4.compose(this._pos, this._quat, this._scale);
      this.particleMesh.setMatrixAt(i, this._mat4);
    }

    if (dirtyParticles) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }

    // 9. Ambient floating quarantine ash & ember particles
    const cx = anchorPos ? anchorPos.x : 0;
    const cz = anchorPos ? anchorPos.z : 0;
    const halfSpan = 48;

    for (let i = 0; i < this.ashCount; i++) {
      const i3 = i * 3;
      const sway = Math.sin(this.elapsedTime * 1.3 + i * 0.7) * 0.35;
      this.ashPositions[i3] += (this.ashDrift[i3] + sway) * clampedDt;
      this.ashPositions[i3 + 1] += this.ashDrift[i3 + 1] * clampedDt;
      this.ashPositions[i3 + 2] += (this.ashDrift[i3 + 2] + sway * 0.5) * clampedDt;

      // Wrap around anchor volume seamlessly
      if (this.ashPositions[i3] - cx > halfSpan) this.ashPositions[i3] -= halfSpan * 2;
      if (this.ashPositions[i3] - cx < -halfSpan) this.ashPositions[i3] += halfSpan * 2;
      if (this.ashPositions[i3 + 2] - cz > halfSpan) this.ashPositions[i3 + 2] -= halfSpan * 2;
      if (this.ashPositions[i3 + 2] - cz < -halfSpan) this.ashPositions[i3 + 2] += halfSpan * 2;

      if (this.ashPositions[i3 + 1] > 14.5) {
        this.ashPositions[i3 + 1] = 0.25;
      } else if (this.ashPositions[i3 + 1] < 0.15) {
        this.ashPositions[i3 + 1] = 13.8;
      }
    }
    const posAttr = this.ashPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
  }

  /**
   * Resets all transient combat effects (called on Restart / Mode change).
   */
  public clear(): void {
    for (const s of this.muzzlePool) {
      s.active = false;
      s.group.visible = false;
    }
    for (const s of this.lightPool) {
      s.active = false;
      s.light.intensity = 0;
      s.light.visible = false;
    }
    for (const s of this.tracerPool) {
      s.active = false;
      s.mesh.visible = false;
    }
    for (const s of this.casingPool) {
      s.active = false;
      s.mesh.visible = false;
    }
    for (const s of this.puffPool) {
      s.active = false;
      s.mesh.visible = false;
    }
    for (const s of this.ringPool) {
      s.active = false;
      s.mesh.visible = false;
    }
    for (const s of this.scorchPool) {
      s.active = false;
      s.mesh.visible = false;
    }
    for (let i = 0; i < this.maxParticles; i++) {
      this.pActive[i] = 0;
      this.particleMesh.setMatrixAt(i, this._hiddenMat4);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------------------
  // Procedural Effect Textures
  // ---------------------------------------------------------------------------

  private buildRadialFlashTexture(
    size: number,
    coreColor: string,
    outerColor: string
  ): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return null;

    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 1, half, half, half);
    grad.addColorStop(0.0, coreColor);
    grad.addColorStop(0.35, outerColor);
    grad.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private buildScorchTexture(size: number): THREE.CanvasTexture | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return null;

    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
    grad.addColorStop(0.0, 'rgba(6, 6, 8, 0.95)');
    grad.addColorStop(0.55, 'rgba(14, 12, 12, 0.65)');
    grad.addColorStop(1.0, 'rgba(14, 12, 12, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  public dispose(): void {
    this.clear();
    this.scene.remove(this.root);
  }
}
