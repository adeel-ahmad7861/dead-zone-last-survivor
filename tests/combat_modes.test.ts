import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { EventBus } from '../src/core/EventBus';
import type { GameEventMap } from '../src/types/contracts';
import { ALL_SKIN_IDS, ALL_WEAPON_IDS } from '../src/types/contracts';
import { InputManager } from '../src/input/InputManager';
import { SurvivorRig } from '../src/player/SurvivorRig';
import { ThirdPersonCamera } from '../src/player/ThirdPersonCamera';
import {
  ARMOR_MITIGATION_RATIO,
  POST_HIT_INVULNERABILITY_SEC,
  PlayerController,
} from '../src/player/PlayerController';
import {
  WEAPON_DEFINITIONS,
  buildWeaponMesh,
  computeUpgradedWeaponStats,
} from '../src/weapons/WeaponConfig';
import { WeaponSystem } from '../src/weapons/WeaponSystem';
import { ENEMY_VISUAL_SPECS, ZombieRig } from '../src/enemies/ZombieRig';
import {
  ENEMY_COMBAT_CONFIGS,
  EnemyManager,
} from '../src/enemies/EnemyManager';
import {
  CAMPAIGN_MISSIONS,
  isCampaignMissionUnlocked,
} from '../src/modes/CampaignMissions';
import {
  BOSS_RUSH_GAUNTLET,
  ModeDirector,
  SURVIVAL_PREP_DURATION_SEC,
  buildSurvivalWavePlan,
} from '../src/modes/ModeDirector';

describe('InputManager — Desktop & Mobile Multi-Touch Safety', () => {
  it('blocks input leakage when gameplay is inactive (menus/paused) and tracks virtual touch inputs when active', () => {
    const input = new InputManager(null);
    expect(input.isGameplayActive()).toBe(false);

    // Virtual mobile inputs while in menu must NOT leak
    input.setVirtualMove(0.8, 0.6);
    input.setVirtualFire(true);
    input.addLookDelta(50, -25);
    expect(input.getMoveVector()).toEqual({ x: 0, y: 0 });
    expect(input.isShooting()).toBe(false);
    expect(input.consumeLookDelta()).toEqual({ dx: 0, dy: 0 });

    // Enable active combat
    input.setGameplayActive(true);
    input.setVirtualMove(0.6, 0.8);
    input.setVirtualFire(true);
    input.setVirtualAim(true);
    input.addLookDelta(32, -16);
    input.triggerVirtualReload();
    input.triggerVirtualJump();
    input.triggerVirtualInteract();
    input.triggerVirtualWeaponSlot(4);

    const mv = input.getMoveVector();
    expect(mv.x).toBeCloseTo(0.6, 3);
    expect(mv.y).toBeCloseTo(0.8, 3);
    expect(input.isShooting()).toBe(true);
    expect(input.consumeFirePressed()).toBe(true);
    expect(input.isAiming()).toBe(true);
    expect(input.consumeLookDelta()).toEqual({ dx: 32, dy: -16 });
    expect(input.consumeReload()).toBe(true);
    expect(input.consumeJump()).toBe(true);
    expect(input.consumeInteract()).toBe(true);
    expect(input.consumeWeaponSlot()).toBe(4);

    // Disabling gameplay (entering Pause / Menu) immediately clears held state
    input.setGameplayActive(false);
    expect(input.isShooting()).toBe(false);
    expect(input.isAiming()).toBe(false);
    expect(input.getMoveVector()).toEqual({ x: 0, y: 0 });
    input.dispose();
  });
});

describe('SurvivorRig & ThirdPersonCamera', () => {
  it('supports all 5 SkinId palettes, all 5 mounted 3D weapons, and procedural animation states', () => {
    const rig = new SurvivorRig('spec_ops', 'pistol');

    for (const skin of ALL_SKIN_IDS) {
      rig.setSkin(skin);
      expect(rig.getSkin()).toBe(skin);
    }

    for (const weaponId of ALL_WEAPON_IDS) {
      rig.setActiveWeapon(weaponId);
      expect(rig.getActiveWeapon()).toBe(weaponId);
      const muzzlePos = rig.getMuzzleWorldPosition();
      expect(Number.isFinite(muzzlePos.x)).toBe(true);
      expect(muzzlePos.y).toBeGreaterThan(0.5);
    }

    rig.update({
      dt: 0.016,
      moveSpeedNormalized: 0.9,
      isSprinting: true,
      isAiming: false,
      isReloading: false,
      reloadProgress: 0,
      aimPitch: 0,
      isDead: false,
    });
    expect(rig.getAnimationState()).toBe('sprint');

    rig.update({
      dt: 0.016,
      moveSpeedNormalized: 0,
      isSprinting: false,
      isAiming: false,
      isReloading: true,
      reloadProgress: 0.5,
      aimPitch: 0,
      isDead: false,
    });
    expect(rig.getAnimationState()).toBe('reload');

    rig.update({
      dt: 0.1,
      moveSpeedNormalized: 0,
      isSprinting: false,
      isAiming: false,
      isReloading: false,
      reloadProgress: 0,
      aimPitch: 0,
      isDead: true,
    });
    expect(rig.getAnimationState()).toBe('death');
  });

  it('clamps pitch [-0.85, 0.95], zooms FOV to 30° for Sniper ADS, and pulls camera forward to prevent wall clipping', () => {
    const tpsCam = new ThirdPersonCamera();
    const target = new THREE.Vector3(0, 0, 0);
    tpsCam.snapToTarget(target);

    // Extreme look delta clamps cleanly within [-0.85, 0.95]
    tpsCam.update({
      dt: 0.016,
      targetPosition: target,
      lookDeltaX: 0,
      lookDeltaY: -10000,
      isAiming: false,
      isSprinting: false,
    });
    expect(tpsCam.getPitch()).toBeLessThanOrEqual(0.95);

    tpsCam.update({
      dt: 0.016,
      targetPosition: target,
      lookDeltaX: 0,
      lookDeltaY: 20000,
      isAiming: false,
      isSprinting: false,
    });
    expect(tpsCam.getPitch()).toBeGreaterThanOrEqual(-0.85);

    // Sniper ADS FOV interpolates toward 30 degrees
    tpsCam.setAngles(0, 0);
    for (let i = 0; i < 30; i++) {
      tpsCam.update({
        dt: 0.05,
        targetPosition: target,
        lookDeltaX: 0,
        lookDeltaY: 0,
        isAiming: true,
        isSprinting: false,
        adsFov: WEAPON_DEFINITIONS.sniper.adsFov,
      });
    }
    expect(tpsCam.camera.fov).toBeCloseTo(30, 0);

    // Wall obstacle 1.2m behind player pulls camera forward inside wall!
    tpsCam.setEnvironmentRaycast(() => ({ distance: 1.2 }));
    for (let i = 0; i < 15; i++) {
      tpsCam.update({
        dt: 0.03,
        targetPosition: target,
        lookDeltaX: 0,
        lookDeltaY: 0,
        isAiming: false,
        isSprinting: false,
      });
    }
    expect(tpsCam.getCurrentDistance()).toBeLessThan(1.2);
  });
});

describe('WeaponSystem — 5 Weapons, Ballistics, Reload & 5-Tier Upgrades', () => {
  it('defines all 5 distinct 3D weapon meshes and scales stats strictly monotonically across tiers 0..5', () => {
    for (const id of ALL_WEAPON_IDS) {
      const meshRig = buildWeaponMesh(id);
      expect(meshRig.root.children.length).toBeGreaterThan(3);

      let prev = computeUpgradedWeaponStats(id, {
        damage: 0,
        fireRate: 0,
        reloadSpeed: 0,
        magSize: 0,
      });
      for (let tier = 1; tier <= 5; tier++) {
        const next = computeUpgradedWeaponStats(id, {
          damage: tier,
          fireRate: tier,
          reloadSpeed: tier,
          magSize: tier,
        });
        expect(next.damage).toBeGreaterThan(prev.damage);
        expect(next.fireRateRpm).toBeGreaterThan(prev.fireRateRpm);
        expect(next.reloadDurationSec).toBeLessThan(prev.reloadDurationSec);
        expect(next.magSize).toBeGreaterThan(prev.magSize);
        prev = next;
      }
    }
  });

  it('fires 8 buckshot pellets per M870 Combat Shotgun blast while consuming 1 shell', () => {
    const bus = new EventBus<GameEventMap>();
    const ws = new WeaponSystem(['pistol', 'shotgun'], 'shotgun', undefined, bus);
    const startMag = ws.getMagAmmo('shotgun');
    expect(startMag).toBe(8);

    const res = ws.tryFire({
      aimOrigin: new THREE.Vector3(0, 1.5, 0),
      aimDirection: new THREE.Vector3(0, 0, -1),
      isAiming: false,
      triggerHeld: false,
      triggerJustPressed: true,
    });

    expect(res.fired).toBe(true);
    expect(res.weaponId).toBe('shotgun');
    expect(res.pelletsFired).toBe(8);
    expect(res.rayDirections.length).toBe(8);
    expect(res.tracers.length).toBe(8);
    expect(ws.getMagAmmo('shotgun')).toBe(7);
  });

  it('pierces up to 3 lined-up zombies with SR-50 Marksman Sniper and stops before the 4th', () => {
    const bus = new EventBus<GameEventMap>();
    const enemies = new EnemyManager({ eventBus: bus });
    const ws = new WeaponSystem(['pistol', 'sniper'], 'sniper', undefined, bus);

    // Spawn 4 walkers lined up along -Z at 20m, 23m, 26m, 29m
    const z1 = enemies.spawnEnemy('walker', new THREE.Vector3(0, 0, -20));
    const z2 = enemies.spawnEnemy('walker', new THREE.Vector3(0, 0, -23));
    const z3 = enemies.spawnEnemy('walker', new THREE.Vector3(0, 0, -26));
    const z4 = enemies.spawnEnemy('walker', new THREE.Vector3(0, 0, -29));

    // Aim directly through their heads (headCenterY = 1.6) for 3.0x headshot piercing!
    const res = ws.tryFire({
      aimOrigin: new THREE.Vector3(0, 1.6, 0),
      aimDirection: new THREE.Vector3(0, 0, -1),
      isAiming: true,
      triggerHeld: false,
      triggerJustPressed: true,
      callbacks: enemies.createBallisticsCallbacks(),
    });

    expect(res.fired).toBe(true);
    expect(res.anyHeadshot).toBe(true);
    expect(res.enemyHits.length).toBe(3);
    expect(z1.alive).toBe(false);
    expect(z2.alive).toBe(false);
    expect(z3.alive).toBe(false);
    // 4th zombie is untouched because sniper max pierce is 3
    expect(z4.alive).toBe(true);
    expect(z4.health).toBe(z4.maxHealth);
  });

  it('deals explosive radial splash damage with XM-90 Heavy Cannon and handles reload state machine + empty-mag auto-reload', () => {
    const bus = new EventBus<GameEventMap>();
    const enemies = new EnemyManager({ eventBus: bus });
    const ws = new WeaponSystem(
      ['pistol', 'rifle', 'heavy'],
      'heavy',
      undefined,
      bus
    );

    // Cluster 3 walkers within 2.2m of impact point at (0, 0, -22)
    const centerEnemy = enemies.spawnEnemy('walker', new THREE.Vector3(0, 0, -22));
    const sideEnemyA = enemies.spawnEnemy('walker', new THREE.Vector3(1.8, 0, -22));
    const sideEnemyB = enemies.spawnEnemy('walker', new THREE.Vector3(-1.8, 0, -22));

    const heavyShot = ws.tryFire({
      aimOrigin: new THREE.Vector3(0, 1.2, 0),
      aimDirection: new THREE.Vector3(0, 0, -1),
      isAiming: true,
      triggerHeld: true,
      triggerJustPressed: true,
      callbacks: enemies.createBallisticsCallbacks(),
    });

    expect(heavyShot.fired).toBe(true);
    expect(heavyShot.explosions.length).toBe(1);
    expect(centerEnemy.health).toBeLessThan(centerEnemy.maxHealth);
    expect(sideEnemyA.health).toBeLessThan(sideEnemyA.maxHealth);
    expect(sideEnemyB.health).toBeLessThan(sideEnemyB.maxHealth);

    // Test reload state machine & empty-mag auto-reload on rifle
    ws.switchWeapon('rifle');
    const cap = ws.getMagCapacity('rifle');
    const initialReserve = ws.getReserveAmmo('rifle');

    // Drain entire magazine
    for (let i = 0; i < cap; i++) {
      ws.update(0.2);
      ws.tryFire({
        aimOrigin: new THREE.Vector3(0, 1.4, 0),
        aimDirection: new THREE.Vector3(0, 0, -1),
        isAiming: true,
        triggerHeld: true,
        triggerJustPressed: false,
      });
    }

    expect(ws.getMagAmmo('rifle')).toBe(0);
    // Firing the final round automatically started reload
    expect(ws.isReloading()).toBe(true);

    ws.update(0.9);
    expect(ws.getReloadProgress()).toBeGreaterThan(0.4);
    expect(ws.getReloadProgress()).toBeLessThan(1.0);

    ws.update(1.5);
    expect(ws.isReloading()).toBe(false);
    expect(ws.getMagAmmo('rifle')).toBe(cap);
    expect(ws.getReserveAmmo('rifle')).toBe(initialReserve - cap);
  });
});

describe('PlayerController — Armor Mitigation, Post-Hit Invulnerability & Health Regen', () => {
  it('absorbs 65% of damage with active armor, enforces 0.35s post-hit invulnerability, and keeps health regen OFF by default', () => {
    const bus = new EventBus<GameEventMap>();
    const player = new PlayerController({ eventBus: bus });

    expect(player.getHealth()).toBe(100);
    expect(player.getArmor()).toBe(50);
    expect(player.isHealthRegenActive()).toBe(false);

    // Take 20 damage -> Armor absorbs 65% (13), Health takes 35% (7)
    const hit1 = player.takeDamage(20, new THREE.Vector3(10, 0, 0), 0);
    expect(hit1.applied).toBe(true);
    expect(hit1.armorDamage).toBeCloseTo(20 * ARMOR_MITIGATION_RATIO, 2);
    expect(hit1.healthDamage).toBeCloseTo(20 * (1 - ARMOR_MITIGATION_RATIO), 2);
    expect(player.getArmor()).toBeCloseTo(37, 2);
    expect(player.getHealth()).toBeCloseTo(93, 2);
    // Attacker at +X relative to forward -Z (cameraYaw=0) is to the right (+PI/2)
    expect(hit1.angleRad).toBeCloseTo(Math.PI / 2, 2);

    // Immediate follow-up hit within 0.35s invulnerability window is blocked
    const blockedHit = player.takeDamage(30, new THREE.Vector3(0, 0, -5), 0);
    expect(blockedHit.applied).toBe(false);
    expect(player.getHealth()).toBeCloseTo(93, 2);

    // Simulate 10 seconds out-of-combat -> Health MUST NOT regenerate by default!
    const idleInput = {
      dt: 0.1,
      moveX: 0,
      moveY: 0,
      jumpPressed: false,
      isSprinting: false,
      isAiming: false,
      isShooting: false,
      isReloading: false,
      reloadProgress: 0,
      cameraYaw: 0,
      cameraPitch: 0,
      cameraForwardPlanar: new THREE.Vector3(0, 0, -1),
      cameraRightPlanar: new THREE.Vector3(1, 0, 0),
    };
    for (let i = 0; i < 100; i++) {
      player.update(idleInput);
    }
    expect(player.isInvulnerable()).toBe(false);
    expect(player.getHealth()).toBeCloseTo(93, 2);

    // Enabling health regen in Settings allows out-of-combat recovery
    player.setHealthRegenEnabled(true);
    expect(player.isHealthRegenActive()).toBe(true);
    for (let i = 0; i < 20; i++) {
      player.update(idleInput);
    }
    expect(player.getHealth()).toBeGreaterThan(93);

    // Fatal hit & Emergency Revive verification
    player.takeDamage(500, null, 0, true);
    expect(player.isDead()).toBe(true);
    expect(player.canEmergencyRevive()).toBe(true);
    expect(player.emergencyRevive()).toBe(true);
    expect(player.isDead()).toBe(false);
    expect(player.getHealth()).toBe(player.getMaxHealth());
    expect(player.getInvulnerabilityRemaining()).toBeGreaterThan(
      POST_HIT_INVULNERABILITY_SEC
    );
  });
});

describe('EnemyManager & ModeDirector — 5 Archetypes + 4 Bosses, Survival, 10 Campaign Missions & Boss Rush', () => {
  it('constructs all 5 zombie archetypes + 4 bosses, enforces fair spawn distance >= 18m, and triggers Exploder proximity detonation', () => {
    const bus = new EventBus<GameEventMap>();
    const manager = new EnemyManager({ eventBus: bus });

    // Verify all 9 visual & combat archetype configs build cleanly
    for (const type of Object.keys(ENEMY_COMBAT_CONFIGS) as Array<
      keyof typeof ENEMY_COMBAT_CONFIGS
    >) {
      const rig = new ZombieRig(type);
      expect(rig.root.children.length).toBeGreaterThan(0);
      expect(ENEMY_VISUAL_SPECS[type].bodyHeight).toBeGreaterThan(1.4);
    }

    // Verify fair spawn distance >= 18m across multiple player locations
    const testPlayerPositions = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(35, 0, 35),
      new THREE.Vector3(-40, 0, 22),
      new THREE.Vector3(15, 0, -38),
    ];
    for (const pPos of testPlayerPositions) {
      for (let k = 0; k < 8; k++) {
        const enemy = manager.spawnEnemy('runner', null, {}, pPos);
        const dist = Math.hypot(
          enemy.position.x - pPos.x,
          enemy.position.z - pPos.z
        );
        expect(dist).toBeGreaterThanOrEqual(18.0);
      }
    }
    manager.clearAll();

    // Verify Exploder proximity detonation inside 2.4m damages both player and nearby zombie
    const playerPos = new THREE.Vector3(0, 0, 0);
    const exploder = manager.spawnEnemy(
      'exploder',
      new THREE.Vector3(0, 0, 2.1) // inside 2.4m detonation threshold
    );
    const nearbyWalker = manager.spawnEnemy(
      'walker',
      new THREE.Vector3(1.5, 0, 2.1)
    );

    let playerExplosionDmg = 0;
    let explosionTriggered = false;
    manager.update({
      dt: 0.05,
      playerPosition: playerPos,
      playerGrounded: true,
      playerDead: false,
      onDamagePlayer: (dmg) => {
        playerExplosionDmg += dmg;
      },
      onExplosion: () => {
        explosionTriggered = true;
      },
    });

    expect(explosionTriggered).toBe(true);
    expect(exploder.alive).toBe(false);
    expect(playerExplosionDmg).toBeGreaterThan(0);
    expect(nearbyWalker.alive).toBe(false);
  });

  it('enforces Survival Waves 1..11+ progression rules, wave clear rewards, 8s prep phase, and Skip Prep', () => {
    const w1 = buildSurvivalWavePlan(1);
    const w2 = buildSurvivalWavePlan(2);
    const w3 = buildSurvivalWavePlan(3);
    const w4 = buildSurvivalWavePlan(4);
    const w5 = buildSurvivalWavePlan(5);
    const w6 = buildSurvivalWavePlan(6);
    const w7 = buildSurvivalWavePlan(7);
    const w10 = buildSurvivalWavePlan(10);
    const w12 = buildSurvivalWavePlan(12);

    // Wave 1: basic walkers only
    expect(new Set(w1.spawnQueue)).toEqual(new Set(['walker']));
    // Wave 2: more walkers than wave 1
    expect(new Set(w2.spawnQueue)).toEqual(new Set(['walker']));
    expect(w2.spawnQueue.length).toBeGreaterThan(w1.spawnQueue.length);
    // Wave 3: introduces runners
    expect(w3.spawnQueue).toContain('runner');
    // Wave 4: introduces tanks
    expect(w4.spawnQueue).toContain('tank');
    // Wave 5: Warden mini-boss
    expect(w5.isBossWave).toBe(true);
    expect(w5.spawnQueue).toContain('boss_warden');
    // Waves 6-7: introduces exploders & mutants
    expect(w6.spawnQueue).toContain('exploder');
    expect(w7.spawnQueue).toContain('mutant');
    // Wave 10: Subject Zero boss
    expect(w10.isBossWave).toBe(true);
    expect(w10.spawnQueue).toContain('boss_zero');
    // Wave 12: progressive scaling
    expect(w12.healthMultiplier).toBeGreaterThan(w10.healthMultiplier);

    // Simulate clearing Wave 1 -> 8s Prep Phase -> Skip Prep -> Wave 2
    const bus = new EventBus<GameEventMap>();
    const enemies = new EnemyManager({ eventBus: bus });
    const director = new ModeDirector(enemies, null, bus);
    const playerPos = new THREE.Vector3(0, 0, 0);

    director.startSurvival();
    expect(director.getWave()).toBe(1);

    // Drain spawn queue and kill every spawned walker until Wave 1 enters Prep Phase
    for (let step = 0; step < 40 && !director.isPrepPhase(); step++) {
      director.update({
        dt: 0.5,
        playerPosition: playerPos,
        playerDead: false,
        interactPressed: false,
      });
      for (const e of enemies.getAliveEnemies()) {
        enemies.damageEnemy(
          e.id,
          9999,
          true,
          e.position,
          new THREE.Vector3(0, 0, 1),
          1
        );
      }
      director.update({
        dt: 0.05,
        playerPosition: playerPos,
        playerDead: false,
        interactPressed: false,
      });
    }

    expect(director.isPrepPhase()).toBe(true);
    expect(director.getPrepCountdownSec()).toBeGreaterThan(0);
    expect(director.getPrepCountdownSec()).toBeLessThanOrEqual(
      SURVIVAL_PREP_DURATION_SEC
    );
    expect(director.getRunCreditsEarned()).toBeGreaterThan(100);
    // Supply drop spawned pickups
    expect(enemies.getActivePickups().length).toBeGreaterThanOrEqual(4);

    // Skip Prep advances immediately to Wave 2
    expect(director.skipPrepPhase()).toBe(true);
    expect(director.isPrepPhase()).toBe(false);
    expect(director.getWave()).toBe(2);
    director.dispose();
  });

  it('defines all 10 handcrafted Campaign missions with progressive unlocking and real objective completion', () => {
    expect(CAMPAIGN_MISSIONS.length).toBe(10);
    const ids = CAMPAIGN_MISSIONS.map((m) => m.id);
    expect(ids).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    // Progressive unlock checks
    expect(isCampaignMissionUnlocked(1, [])).toBe(true);
    expect(isCampaignMissionUnlocked(2, [])).toBe(false);
    expect(isCampaignMissionUnlocked(2, [1])).toBe(true);
    expect(isCampaignMissionUnlocked(10, [1, 2, 3, 4, 5, 6, 7, 8, 9])).toBe(true);

    // Simulate Mission 2 (Collect 3 Supply Crates with [E])
    const bus = new EventBus<GameEventMap>();
    const enemies = new EnemyManager({ eventBus: bus });
    const director = new ModeDirector(enemies, null, bus);

    director.startCampaignMission(2);
    const prompts = director.getInteractivePromptsForPlayer();
    expect(prompts.length).toBe(3);

    for (const node of prompts) {
      director.update({
        dt: 0.1,
        playerPosition: node.position.clone(),
        playerDead: false,
        interactPressed: true,
      });
    }

    expect(director.isFinished()).toBe(true);
    expect(director.isVictory()).toBe(true);
    const summary2 = director.buildRunSummary(true, [1]);
    expect(summary2.victory).toBe(true);
    expect(summary2.unlockedNextMission).toBe(3);

    // Simulate Mission 6 (Destroy 3 Bio-Nest Cysts by shooting them)
    director.startCampaignMission(6);
    const cystPrompts = director.getInteractivePromptsForPlayer();
    expect(cystPrompts.length).toBe(3);

    for (const cyst of cystPrompts) {
      const origin = cyst.position.clone().add(new THREE.Vector3(0, 1.0, 5));
      const dir = new THREE.Vector3(0, 0, -1);
      const shot = director.tryShootMissionObjects(origin, dir, 20, 500);
      expect(shot.hit).toBe(true);
      expect(shot.destroyed).toBe(true);
    }
    director.update({
      dt: 0.1,
      playerPosition: new THREE.Vector3(),
      playerDead: false,
      interactPressed: false,
    });
    expect(director.isVictory()).toBe(true);
    director.dispose();
  });

  it('runs the 4-round Boss Rush Gauntlet (warden -> colossus -> matriarch -> zero) to victory', () => {
    expect(BOSS_RUSH_GAUNTLET).toEqual([
      'boss_warden',
      'boss_colossus',
      'boss_matriarch',
      'boss_zero',
    ]);

    const bus = new EventBus<GameEventMap>();
    const enemies = new EnemyManager({ eventBus: bus });
    const director = new ModeDirector(enemies, null, bus);
    const playerPos = new THREE.Vector3(0, 0, 0);

    director.startBossRush();

    for (let round = 1; round <= 4; round++) {
      expect(director.getWave()).toBe(round);

      // Spawn all enemies for this Boss Rush round & defeat them until prep phase or victory
      for (
        let tick = 0;
        tick < 20 && !director.isPrepPhase() && !director.isFinished();
        tick++
      ) {
        director.update({
          dt: 0.5,
          playerPosition: playerPos,
          playerDead: false,
          interactPressed: false,
        });
        const bossHud = enemies.getActiveBossInfo();
        if (bossHud) {
          expect(bossHud.type).toBe(BOSS_RUSH_GAUNTLET[round - 1]);
        }
        for (const e of enemies.getAliveEnemies()) {
          enemies.damageEnemy(
            e.id,
            99999,
            true,
            e.position,
            new THREE.Vector3(0, 0, 1),
            1
          );
        }
        director.update({
          dt: 0.05,
          playerPosition: playerPos,
          playerDead: false,
          interactPressed: false,
        });
      }

      if (round < 4) {
        expect(director.isPrepPhase()).toBe(true);
        director.skipPrepPhase();
      }
    }

    expect(director.isFinished()).toBe(true);
    expect(director.isVictory()).toBe(true);
    expect(director.getBossesDefeated()).toBe(4);
    director.dispose();
  });
});
