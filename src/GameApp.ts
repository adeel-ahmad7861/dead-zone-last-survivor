import * as THREE from 'three';
import { AudioEngine } from './audio/AudioEngine';
import { MusicManager } from './audio/MusicManager';
import { playIntroOnce } from './ui/IntroSequence';
import { MissionAtmosphere } from './world/MissionThemes';
import { EventBus } from './core/EventBus';
import { EnemyManager } from './enemies/EnemyManager';
import { RenderPipeline } from './graphics/RenderPipeline';
import { VFXManager } from './graphics/VFXManager';
import { InputManager } from './input/InputManager';
import {
  CAMPAIGN_MISSIONS,
  isCampaignMissionUnlocked,
} from './modes/CampaignMissions';
import { ModeDirector } from './modes/ModeDirector';
import { PlayerController } from './player/PlayerController';
import { ThirdPersonCamera } from './player/ThirdPersonCamera';
import {
  MAX_SUIT_UPGRADE_TIER,
  MAX_WEAPON_UPGRADE_TIER,
  ProgressionManager,
} from './progression/ProgressionManager';
import { SaveManager } from './save/SaveManager';
import { CrazyGamesManager } from './sdk/CrazyGamesManager';
import {
  ALL_SUIT_UPGRADE_STATS,
  ALL_UPGRADE_STATS,
  ALL_WEAPON_IDS,
  type EnemyType,
  type GameEventMap,
  type GameMode,
  type HUDState,
  type PickupType,
  type PlayerSettings,
  type RunSummary,
  type SkinId,
  type SuitUpgradeStat,
  type UpgradeStat,
  type WeaponId,
} from './types/contracts';
import {
  UIManager,
  type UICallbacks,
  type UICampaignMissionInfo,
  type UIDataProvider,
  type UIScreen,
  type UISuitUpgradeDisplayInfo,
  type UIWeaponDisplayInfo,
} from './ui/UIManager';
import {
  WEAPON_DEFINITIONS,
  computeUpgradedWeaponStats,
} from './weapons/WeaponConfig';
import {
  WeaponSystem,
  type WeaponBallisticsCallbacks,
} from './weapons/WeaponSystem';
import { AbandonedCityMap } from './world/AbandonedCityMap';

export interface DeadZoneTelemetrySnapshot {
  fps: number;
  frameTimeMs: number;
  screen: UIScreen;
  subPanel: string;
  mode: GameMode;
  missionId: number | null;
  wave: number;
  remainingEnemies: number;
  isPrepPhase: boolean;
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  stamina: number;
  activeWeapon: WeaponId;
  magAmmo: number;
  reserveAmmo: number;
  isReloading: boolean;
  kills: number;
  headshots: number;
  score: number;
  credits: number;
  level: number;
  pointerLocked: boolean;
}

declare global {
  interface Window {
    __DEAD_ZONE_STATE__?: DeadZoneTelemetrySnapshot;
  }
}

/**
 * Top-level Application & Frame Loop Orchestrator for Dead Zone: Last Survivor.
 * Connects WebGL2 RenderPipeline, AbandonedCityMap (Quarantine Sector 07), VFXManager,
 * PlayerController, ThirdPersonCamera, WeaponSystem, EnemyManager, ModeDirector,
 * SaveManager, ProgressionManager, AudioEngine, CrazyGamesManager, and UIManager.
 */
export class GameApp {
  public readonly eventBus: EventBus<GameEventMap>;
  public readonly crazyGames: CrazyGamesManager;
  public readonly saveManager: SaveManager;
  public readonly progression: ProgressionManager;
  public readonly audio: AudioEngine;
  private readonly music = new MusicManager();
  private atmosphere!: MissionAtmosphere;
  public readonly renderPipeline: RenderPipeline;
  public readonly vfx: VFXManager;
  public readonly cityMap: AbandonedCityMap;
  public readonly input: InputManager;
  public readonly thirdPersonCamera: ThirdPersonCamera;
  public readonly player: PlayerController;
  public readonly weaponSystem: WeaponSystem;
  public readonly enemyManager: EnemyManager;
  public readonly modeDirector: ModeDirector;
  public readonly ui: UIManager;

  private selectedMode: GameMode = 'survival';
  private selectedCampaignMission = 1;

  private rafId: number | null = null;
  private lastFrameTimeMs = 0;
  private menuElapsedSec = 0;
  private introActive = false;
  private introElapsedSec = 0;
  private disposed = false;
  private sdkPausedSimulation = false;

  // Incremental run-commit accounting so Emergency Revive never double-awards credits/XP/kills
  private runRecordCommitted = false;
  private committedKills = 0;
  private committedHeadshots = 0;
  private committedBosses = 0;
  private committedWaves = 0;
  private committedCredits = 0;
  private committedXp = 0;
  private preRunCompletedMissions: number[] = [];

  private readonly ballisticsCallbacks: WeaponBallisticsCallbacks;

  // Reusable zero-GC math scratch vectors
  private readonly _aimOrigin = new THREE.Vector3();
  private readonly _aimDir = new THREE.Vector3();
  private readonly _muzzlePos = new THREE.Vector3();
  private readonly _muzzleDir = new THREE.Vector3();
  private readonly _camFwdPlanar = new THREE.Vector3();
  private readonly _camRightPlanar = new THREE.Vector3();
  private readonly _menuHeroPos = new THREE.Vector3(-2.1, 0, -10.2);
  private readonly _menuFocusTarget = new THREE.Vector3(-3.0, 0.08, -10.6);

  constructor(
    canvasContainer?: HTMLElement | null,
    uiRoot?: HTMLElement | null,
  ) {
    const resolvedCanvas =
      canvasContainer ??
      document.getElementById('game-canvas-container') ??
      document.body;
    const resolvedUiRoot =
      uiRoot ?? document.getElementById('ui-root') ?? document.body;

    // 1. Core EventBus, CrazyGames SDK Wrapper, Save, Progression & WebAudio
    this.eventBus = new EventBus<GameEventMap>();
    this.crazyGames = new CrazyGamesManager({ eventBus: this.eventBus });
    this.saveManager = new SaveManager({
      crazyGames: this.crazyGames,
      eventBus: this.eventBus,
    });
    this.progression = new ProgressionManager(this.saveManager, this.eventBus);

    const initialSave = this.saveManager.getData();
    this.selectedCampaignMission = this.computeNextUnlockedMission(
      initialSave.completedCampaignMissions,
    );

    this.audio = new AudioEngine(initialSave.settings);
    this.audio.bindUserGestureUnlock();

    // 2. 3D WebGL2 RenderPipeline, VFX Pool & Abandoned City Map (Quarantine Sector 07)
    this.renderPipeline = new RenderPipeline(
      resolvedCanvas,
      initialSave.settings.graphicsQuality,
    );
    this.vfx = new VFXManager(this.renderPipeline.scene);
    this.cityMap = new AbandonedCityMap(this.renderPipeline.scene);
    this.atmosphere = new MissionAtmosphere(this.cityMap, this.renderPipeline, this.audio);

    // 3. Input, Spring-Arm Anti-Clipping Camera, Articulated Player & Weapons
    this.input = new InputManager(resolvedCanvas);
    this.thirdPersonCamera = new ThirdPersonCamera(
      this.renderPipeline.camera,
      (origin, dir, maxDist) =>
        this.cityMap.raycastEnvironment(origin, dir, maxDist),
    );
    this.thirdPersonCamera.setSensitivity(initialSave.settings.mouseSensitivity);

    this.player = new PlayerController({
      spawnPosition: this.cityMap.getPlayerSpawnPoint(),
      initialSkin: initialSave.equippedSkin,
      initialWeapon: initialSave.equippedWeapon,
      suitUpgrades: initialSave.suitUpgrades,
      settings: initialSave.settings,
      eventBus: this.eventBus,
      collisionResolver: (pos, radius) =>
        this.cityMap.resolveCircleCollision(pos, radius),
      arenaHalfExtent: this.cityMap.halfExtent - 0.3,
    });
    this.renderPipeline.scene.add(this.player.rig.root);
    this.player.setOnFootstep((sprinting) => {
      if (this.ui.getScreen() === 'hud') {
        this.audio.playFootstep(sprinting);
      }
    });

    this.weaponSystem = new WeaponSystem(
      initialSave.unlockedWeapons,
      initialSave.equippedWeapon,
      initialSave.weaponUpgrades,
      this.eventBus,
    );

    // 4. Pooled Enemy Horde + Bosses & ModeDirector
    this.enemyManager = new EnemyManager({
      scene: this.renderPipeline.scene,
      eventBus: this.eventBus,
      collisionResolver: (pos, radius) =>
        this.cityMap.resolveCircleCollision(pos, radius),
      environmentRaycast: (origin, dir, maxDist) =>
        this.cityMap.raycastEnvironment(origin, dir, maxDist),
      fairSpawnFinder: (playerPos, minDist) =>
        this.cityMap.getFairSpawnPoint(playerPos, minDist),
      arenaHalfExtent: this.cityMap.halfExtent - 0.5,
    });

    this.modeDirector = new ModeDirector(
      this.enemyManager,
      this.cityMap,
      this.eventBus,
    );

    // Build combined ballistics callbacks (Environment + Explosive Barrels + Bio-Nest Cysts + Enemies)
    this.ballisticsCallbacks = this.buildBallisticsCallbacks();

    // 5. PS5 Dark-Military UI Manager
    this.ui = new UIManager(
      resolvedUiRoot,
      this.createUIDataProvider(),
      this.createUICallbacks(),
      this.input,
    );

    this.wireDomainEvents();
    this.wirePauseAndSdkHooks();
    this.stageMainMenuHeroScene();
    this.exposeReadOnlyTelemetry();
  }

  /**
   * Initializes CrazyGames SDK v3 lifecycle, syncs cloud save if present,
   * stops loading indicator, enters the live 3D Main Menu, and starts the 60 FPS loop.
   */
  public async start(): Promise<void> {
    this.ui.setScreen('boot');
    this.ui.setBootProgress(15);

    await this.crazyGames.init();
    this.crazyGames.loadingStart();
    this.ui.setBootProgress(55);

    if (this.crazyGames.isAvailable()) {
      this.audio.setSdkMuted(this.crazyGames.isMuted());
      this.saveManager.load();
      this.progression.syncCatalogs();
      const synced = this.saveManager.getData();
      this.applySettingsToSubsystems(synced.settings);
      this.player.setSkin(synced.equippedSkin);
      this.player.setActiveWeaponVisual(synced.equippedWeapon);
      this.selectedCampaignMission = this.computeNextUnlockedMission(
        synced.completedCampaignMissions,
      );
    }

    if (this.saveManager.wasRecoveredFromCorruption()) {
      this.ui.showToast(
        'SAVE RECOVERED',
        'Corrupted local save data was safely restored to defaults.',
        'amber',
      );
    }

    this.ui.setBootProgress(78);
    await new Promise((r) => window.setTimeout(r, 450));
    this.ui.setBootProgress(100);
    await new Promise((r) => window.setTimeout(r, 350));
    this.crazyGames.loadingStop();
    this.enterMainMenu();
    this.launchIntro(false);

    this.lastFrameTimeMs = performance.now();
    const tick = (nowMs: number) => {
      if (this.disposed) return;
      const rawDt = (nowMs - this.lastFrameTimeMs) / 1000;
      this.lastFrameTimeMs = nowMs;
      const dt = Math.min(0.1, Math.max(0.0005, rawDt));
      this.updateFrame(dt);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  // ==========================================================================
  // SCREEN & RUN LIFECYCLE TRANSITIONS
  // ==========================================================================

  private launchIntro(force: boolean): void {
    if (this.introActive) return;
    this.introActive = true;
    this.introElapsedSec = 0;
    document.body.classList.add('dz-intro-playing');
    void playIntroOnce(document.body, {
      force,
      volume: this.audio.getSfxVolume(),
      muted: this.audio.isEffectivelyMuted(),
      onTick: (elapsedSec) => {
        this.introElapsedSec = elapsedSec;
      },
    }).finally(() => {
      this.introActive = false;
      document.body.classList.remove('dz-intro-playing');
      this.music.update(0, this.audio.getMusicVolume(), this.audio.isEffectivelyMuted());
      if (this.ui.getScreen() === 'menu') {
        this.music.playImmediate('menu');
      }
    });
  }

  private enterMainMenu(): void {
    this.input.setGameplayActive(false);
    this.audio.setLowHealthLoop(false);
    this.audio.setCombatIntensity(0.05);
    this.crazyGames.gameplayStop();

    this.enemyManager.clearAll();
    this.cityMap.hideAllMissionNodes();
    this.atmosphere.unload();
    this.vfx.clear();
    this.stageMainMenuHeroScene();

    this.ui.setScreen('menu');
  }

  private stageMainMenuHeroScene(): void {
    const save = this.saveManager.getData();
    this.player.resetForNewRun(
      this._menuHeroPos,
      save.suitUpgrades,
      save.settings,
    );
    this.player.setSkin(save.equippedSkin);
    this.player.setActiveWeaponVisual(save.equippedWeapon);
    // Face hero slightly toward Checkpoint Alpha floodlight & camera
    this.player.rig.root.position.copy(this._menuHeroPos);
    this.player.rig.root.rotation.set(0, 0.42, 0);
  }

  public startModeRun(mode: GameMode, campaignMissionId?: number): void {
    this.music.stop(0.2);
    void this.audio.unlock().then((ok) => {
      void ok; // file-based MusicManager replaces procedural music
    });

    const save = this.saveManager.getData();
    this.selectedMode = mode;
    if (mode === 'campaign') {
      const requested =
        campaignMissionId ??
        this.computeNextUnlockedMission(save.completedCampaignMissions);
      this.selectedCampaignMission = isCampaignMissionUnlocked(
        requested,
        save.completedCampaignMissions,
      )
        ? requested
        : this.computeNextUnlockedMission(save.completedCampaignMissions);
    }

    // Reset per-run commit trackers
    this.runRecordCommitted = false;
    this.committedKills = 0;
    this.committedHeadshots = 0;
    this.committedBosses = 0;
    this.committedWaves = 0;
    this.committedCredits = 0;
    this.committedXp = 0;
    this.preRunCompletedMissions = [...save.completedCampaignMissions];
    this.ui.resetRunAdFlags();

    // Per-mission look (campaign) or default city look (other modes)
    if (mode === 'campaign') this.atmosphere.load(this.selectedCampaignMission);
    else this.atmosphere.unload();

    // Reset world, VFX, player, camera, weapons & mode director
    this.vfx.clear();
    this.cityMap.resetMissionNodes();
    this.cityMap.resetExplosiveBarrels();

    const spawnPos = this.cityMap.getPlayerSpawnPoint();
    this.player.resetForNewRun(spawnPos, save.suitUpgrades, save.settings);
    this.player.setSkin(save.equippedSkin);
    this.player.setActiveWeaponVisual(save.equippedWeapon);

    this.weaponSystem.configureLoadout(
      save.unlockedWeapons,
      save.equippedWeapon,
      save.weaponUpgrades,
      true,
    );

    this.thirdPersonCamera.setAngles(0, -0.06);
    this.thirdPersonCamera.snapToTarget(this.player.position);

    if (mode === 'survival') {
      this.modeDirector.startSurvival();
    } else if (mode === 'campaign') {
      this.modeDirector.startCampaignMission(this.selectedCampaignMission);
    } else {
      this.modeDirector.startBossRush();
    }

    this.ui.setScreen('hud');
    this.input.setGameplayActive(true);
    if (!this.input.isTouchDevice()) {
      this.input.requestPointerLock();
    }
    this.crazyGames.gameplayStart();
    // Stream heavy 3D cover & result audio after gameplayStart() for minimal initial download size
    this.cityMap.loadGameplayModels();
    this.music.preloadResultTracks();
  }

  private pauseGameplay(): void {
    if (this.ui.getScreen() !== 'hud') return;
    this.input.setGameplayActive(false);
    this.audio.setLowHealthLoop(false);
    this.crazyGames.gameplayStop();
    this.ui.setScreen('paused');
  }

  private resumeGameplay(): void {
    if (this.ui.getScreen() !== 'paused') return;
    this.ui.setScreen('hud');
    this.input.setGameplayActive(true);
    if (!this.input.isTouchDevice()) {
      this.input.requestPointerLock();
    }
    this.crazyGames.gameplayStart();
    // Stream heavy 3D cover & result audio after gameplayStart() for minimal initial download size
    this.cityMap.loadGameplayModels();
    this.music.preloadResultTracks();
  }

  private handleRunEnded(victory: boolean): void {
    this.input.setGameplayActive(false);
    this.audio.setLowHealthLoop(false);
    this.audio.setCombatIntensity(0.1);
    this.crazyGames.gameplayStop();

    const summary = this.modeDirector.buildRunSummary(
      victory,
      this.preRunCompletedMissions,
      !victory && this.player.canEmergencyRevive(),
    );

    this.commitRunProgressIncrementally(summary);

    if (victory) {
      this.music.playImmediate('victory');
      this.crazyGames.happytime();
      this.ui.setScreen('victory', summary);
    } else {
      this.music.playImmediate('death');
      this.ui.setScreen('gameover', summary);
    }
  }

  private commitRunProgressIncrementally(summary: RunSummary): void {
    if (!this.runRecordCommitted) {
      this.progression.recordRunSummary(summary);
      this.runRecordCommitted = true;
    } else {
      // Player previously died, used 1x Emergency Revive, and now finished the extended run:
      // commit only the post-revive delta so nothing is double-awarded!
      const deltaKills = Math.max(0, summary.kills - this.committedKills);
      const deltaHs = Math.max(0, summary.headshots - this.committedHeadshots);
      const deltaBosses = Math.max(0, summary.bossesDefeated - this.committedBosses);
      const deltaWaves =
        summary.mode === 'survival'
          ? Math.max(0, summary.wavesSurvived - this.committedWaves)
          : 0;
      const deltaCredits = Math.max(0, summary.creditsEarned - this.committedCredits);
      const deltaXp = Math.max(0, summary.xpEarned - this.committedXp);

      this.saveManager.update((draft) => {
        if (summary.mode === 'survival') {
          draft.bestSurvivalWave = Math.max(draft.bestSurvivalWave, summary.wavesSurvived);
          draft.bestSurvivalScore = Math.max(draft.bestSurvivalScore, summary.score);
          draft.bestSurvivalTimeSec = Math.max(
            draft.bestSurvivalTimeSec,
            summary.survivalTimeSec,
          );
        } else if (summary.mode === 'boss_rush') {
          draft.bestBossRushCleared = Math.max(
            draft.bestBossRushCleared,
            Math.min(4, summary.bossesDefeated),
          );
        }
      });

      this.progression.recordCombatProgress({
        kills: deltaKills,
        headshots: deltaHs,
        wavesSurvived: deltaWaves,
        highestWaveReached: summary.mode === 'survival' ? summary.wavesSurvived : 0,
        bossesDefeated: deltaBosses,
        bossRushCleared: summary.mode === 'boss_rush' ? summary.bossesDefeated : 0,
        completedCampaignMissionId:
          summary.mode === 'campaign' && summary.victory
            ? summary.missionId
            : undefined,
      });

      if (deltaCredits > 0) this.progression.addCredits(deltaCredits);
      if (deltaXp > 0) this.progression.addXp(deltaXp);
    }

    this.committedKills = summary.kills;
    this.committedHeadshots = summary.headshots;
    this.committedBosses = summary.bossesDefeated;
    this.committedWaves = summary.wavesSurvived;
    this.committedCredits = summary.creditsEarned;
    this.committedXp = summary.xpEarned;
  }

  // ==========================================================================
  // 60 FPS FRAME UPDATE LOOP
  // ==========================================================================

  private updateMusic(dt: number, screen: string): void {
    if (screen === 'menu' || screen === 'boot') this.music.play('menu');
    else if (screen === 'victory') this.music.play('victory');
    else if (screen === 'gameover') this.music.play('death');
    else this.music.stop(0.25); // Arena gameplay: pure realistic SFX (footsteps, gunfire, zombies) — no background music
    this.music.update(
      dt,
      this.audio.getMusicVolume(),
      this.audio.isEffectivelyMuted() || this.introActive,
    );
  }

  private updateFrame(dt: number): void {
    const screen = this.ui.getScreen();
    this.updateMusic(dt, screen);
    if (screen !== 'menu' && screen !== 'boot' && screen !== 'paused') {
      this.atmosphere.update(dt, this.player.position);
    }

    // Always animate dynamic environment lights, flames, ambulance beacons & searchlights
    this.cityMap.update(dt);

    if (screen === 'menu' || screen === 'boot') {
      this.menuElapsedSec += dt;
      const inArmUpShot = this.introActive && this.introElapsedSec >= 8 && this.introElapsedSec < 10;
      this.player.rig.update({
        dt,
        moveSpeedNormalized: 0,
        isSprinting: false,
        isAiming: this.introActive && this.introElapsedSec >= 10,
        isReloading: inArmUpShot,
        reloadProgress: inArmUpShot ? Math.min(1, (this.introElapsedSec - 8) / 2) : 0,
        aimPitch: -0.04,
        isDead: false,
      });
      if (this.introActive) {
        this.thirdPersonCamera.updateIntroCinematic(this.introElapsedSec, this._menuHeroPos);
      } else {
        this.thirdPersonCamera.updateMenuShowcase(
          this.menuElapsedSec,
          this._menuFocusTarget,
          4.15,
          1.52,
        );
      }
      this.vfx.update(dt, this._menuHeroPos);
      this.renderPipeline.update(dt, this._menuHeroPos);
      this.renderPipeline.render(dt);
      return;
    }

    if (screen === 'paused' || this.sdkPausedSimulation) {
      // Render frozen tactical scene cleanly behind glass pause dialog
      this.renderPipeline.render(dt);
      return;
    }

    if (screen === 'gameover' || screen === 'victory') {
      // Continue gentle VFX settling & collapsed rig animation behind summary dialog
      if (this.player.isDead()) {
        this.player.update({
          dt,
          moveX: 0,
          moveY: 0,
          jumpPressed: false,
          isSprinting: false,
          isAiming: false,
          isShooting: false,
          isReloading: false,
          reloadProgress: 0,
          cameraYaw: this.thirdPersonCamera.getYaw(),
          cameraPitch: this.thirdPersonCamera.getPitch(),
          cameraForwardPlanar: this.thirdPersonCamera.getForwardPlanar(this._camFwdPlanar),
          cameraRightPlanar: this.thirdPersonCamera.getRightPlanar(this._camRightPlanar),
        });
      }
      this.vfx.update(dt, this.player.position);
      this.renderPipeline.update(dt, this.player.position);
      this.renderPipeline.render(dt);
      return;
    }

    // Active Combat (`screen === 'hud'`)
    this.updateActiveGameplay(dt);
    this.vfx.update(dt, this.player.position);
    this.renderPipeline.update(dt, this.player.position);
    this.renderPipeline.render(dt);
  }

  private updateActiveGameplay(dt: number): void {
    // 1. Weapon Switching & Reload Input
    const slotReq = this.input.consumeWeaponSlot();
    if (slotReq !== null) {
      if (this.weaponSystem.switchWeaponBySlot(slotReq)) {
        this.player.setActiveWeaponVisual(this.weaponSystem.getActiveWeaponId());
      }
    }
    const cycleReq = this.input.consumeWeaponCycle();
    if (cycleReq !== 0) {
      const nextId = this.weaponSystem.cycleWeapon(cycleReq > 0 ? 1 : -1);
      this.player.setActiveWeaponVisual(nextId);
    }
    if (this.input.consumeReload()) {
      this.weaponSystem.startReload();
    }

    // 2. Camera Look & Aim State
    const isAiming = this.input.isAiming() && !this.player.isDead();
    const look = this.input.consumeLookDelta();
    const move = this.input.getMoveVector();
    const isMoving = Math.hypot(move.x, move.y) > 0.08;

    // Sync interactive mission prompts before player update
    this.player.setInteractiveNodes(
      this.modeDirector.getInteractivePromptsForPlayer(),
    );

    // 3. Update Player Movement & Articulated Rig
    const fwdPlanar = this.thirdPersonCamera.getForwardPlanar(this._camFwdPlanar);
    const rightPlanar = this.thirdPersonCamera.getRightPlanar(this._camRightPlanar);

    this.player.update({
      dt,
      moveX: move.x,
      moveY: move.y,
      jumpPressed: this.input.consumeJump(),
      isSprinting: this.input.isSprinting(),
      isAiming,
      isShooting: this.input.isShooting(),
      isReloading: this.weaponSystem.isReloading(),
      reloadProgress: this.weaponSystem.getReloadProgress(),
      cameraYaw: this.thirdPersonCamera.getYaw(),
      cameraPitch: this.thirdPersonCamera.getPitch(),
      cameraForwardPlanar: fwdPlanar,
      cameraRightPlanar: rightPlanar,
    });

    // 4. Update Anti-Clipping Third-Person Camera
    this.thirdPersonCamera.update({
      dt,
      targetPosition: this.player.position,
      lookDeltaX: look.dx,
      lookDeltaY: look.dy,
      isAiming,
      isSprinting: this.player.isSprinting(),
      adsFov: Math.max(12, this.weaponSystem.getAdsFov() / this.input.getZoomFactor()),
    });

    // 5. Update Weapon Timers & Resolve Ballistics Firing
    this.weaponSystem.update(dt, isAiming, isMoving);

    const triggerHeld = this.input.isShooting();
    const triggerJustPressed = this.input.consumeFirePressed();
    if (!this.player.isDead() && (triggerHeld || triggerJustPressed)) {
      const def = this.weaponSystem.getActiveDefinition();
      // Semi-auto weapons fire on fresh click OR continuous hold at cyclic RPM for accessibility on mobile & desktop
      this.thirdPersonCamera.getAimRay(this._aimOrigin, this._aimDir);
      this.player.rig.getMuzzleWorldPosition(this._muzzlePos);
      this.player.rig.getMuzzleWorldDirection(this._muzzleDir);

      const fireRes = this.weaponSystem.tryFire({
        aimOrigin: this._aimOrigin,
        aimDirection: this._aimDir,
        muzzleOrigin: this._muzzlePos,
        isAiming,
        triggerHeld: def.automatic ? triggerHeld : false,
        triggerJustPressed: def.automatic ? triggerJustPressed : triggerJustPressed || triggerHeld,
        callbacks: this.ballisticsCallbacks,
      });

      if (fireRes.fired) {
        this.handleWeaponFiredEffects(fireRes);
      }
    }

    // 6. Update ModeDirector (Waves, Spawning, Campaign Objectives, [E] Interaction)
    const interactPressed = this.input.consumeInteract();
    this.modeDirector.update({
      dt,
      playerPosition: this.player.position,
      playerDead: this.player.isDead(),
      interactPressed,
    });

    const announcement = this.modeDirector.consumeAnnouncement();
    if (announcement) {
      this.ui.showWaveBanner(announcement.title, announcement.subtitle);
    }

    // 7. Update Enemy Horde, Boss Attacks, Acid Projectiles & Loot Pickups
    this.enemyManager.update({
      dt,
      playerPosition: this.player.position,
      playerGrounded: this.player.isGrounded(),
      playerDead: this.player.isDead(),
      onDamagePlayer: (damage, attackerPos, knockbackImpulse) => {
        const res = this.player.takeDamage(
          damage,
          attackerPos,
          this.thirdPersonCamera.getYaw(),
        );
        if (res.applied) {
          if (knockbackImpulse) {
            this.player.velocity.x += knockbackImpulse.x * 0.55;
            this.player.velocity.z += knockbackImpulse.z * 0.55;
          }
          this.audio.playPlayerHurt();
          this.thirdPersonCamera.addTrauma(Math.min(0.55, 0.18 + damage * 0.008));
          this.ui.triggerDamageFeedback(
            Math.min(0.88, 0.38 + damage * 0.012),
            res.angleRad,
          );
        }
      },
      onPickupCollected: (type, amount) => this.handlePickupCollected(type, amount),
      onExplosion: (center, radius) => {
        this.vfx.spawnExplosion(center, radius);
        this.audio.playExplosion(1.0, center, this.player.position, rightPlanar);
        const dist = this.player.position.distanceTo(center);
        if (dist < 22) {
          this.thirdPersonCamera.addTrauma(Math.max(0.12, (1 - dist / 22) * 0.5));
        }
      },
      onExploderBeep: (pos, urgency) => {
        this.audio.playExploderBeep(urgency, pos, this.player.position, rightPlanar);
      },
      onZombieSound: (type, pos) => {
        this.playSpatialZombieSound(type, pos, rightPlanar);
      },
    });

    // 8. Dynamic Combat Music Intensity & Low-HP Heartbeat Loop
    const aliveCount = this.enemyManager.getAliveEnemyCount();
    const bossActive = this.enemyManager.getActiveBossInfo() !== null;
    const intensity = bossActive
      ? 1.0
      : Math.min(1.0, aliveCount / 14);
    this.audio.setCombatIntensity(intensity);

    const hpRatio = this.player.getHealth() / Math.max(1, this.player.getMaxHealth());
    this.audio.setLowHealthLoop(!this.player.isDead() && hpRatio > 0 && hpRatio <= 0.28);

    // 9. Update 60 FPS Gameplay HUD
    this.ui.updateHUD(this.buildHUDState(isAiming), dt);

    // 10. Check End-of-Run Conditions (Player Death or Campaign / Boss Rush Victory)
    if (this.player.isDead()) {
      this.handleRunEnded(false);
      return;
    }
    if (this.modeDirector.isFinished() && this.modeDirector.isVictory()) {
      this.handleRunEnded(true);
    }
  }

  // ==========================================================================
  // BALLISTICS, PICKUPS & AUDIO HELPERS
  // ==========================================================================

  private buildBallisticsCallbacks(): WeaponBallisticsCallbacks {
    const baseEnemyCallbacks = this.enemyManager.createBallisticsCallbacks(
      (center, radius) => {
        this.vfx.spawnExplosion(center, radius);
        this.audio.playExplosion(
          0.95,
          center,
          this.player.position,
          this._camRightPlanar,
        );
        this.thirdPersonCamera.addTrauma(0.35);
      },
      (damage, blastOrigin) => {
        const res = this.player.takeDamage(
          damage,
          blastOrigin,
          this.thirdPersonCamera.getYaw(),
        );
        if (res.applied) {
          this.audio.playPlayerHurt();
          this.ui.triggerDamageFeedback(0.65, res.angleRad);
        }
      },
      () => this.player.position,
    );

    return {
      raycastEnvironment: (origin, direction, maxDist) => {
        const wallHit = this.cityMap.raycastEnvironment(origin, direction, maxDist);
        const wallLimit = wallHit ? wallHit.distance : maxDist;

        // Check destructible Explosive Red Barrels before wall
        const barrelHit = this.cityMap.raycastExplosiveBarrels(
          origin,
          direction,
          wallLimit,
        );
        if (barrelHit) {
          const dmg = this.weaponSystem.getActiveStats().damage;
          const res = this.cityMap.damageExplosiveBarrel(barrelHit.barrel.id, dmg);
          this.ui.triggerHitMarker(false);
          this.audio.playHitMarker();
          if (res?.exploded) {
            this.vfx.spawnExplosion(res.position, res.blastRadius);
            this.audio.playExplosion(
              1.25,
              res.position,
              this.player.position,
              this._camRightPlanar,
            );
            this.thirdPersonCamera.addTrauma(0.55);
            this.enemyManager.applyRadialDamage(
              res.position,
              res.blastRadius,
              220,
              7.5,
              (c, r) => this.vfx.spawnExplosion(c, r),
              (pDmg, blastPos) => {
                const pRes = this.player.takeDamage(
                  pDmg,
                  blastPos,
                  this.thirdPersonCamera.getYaw(),
                );
                if (pRes.applied) {
                  this.audio.playPlayerHurt();
                  this.ui.triggerDamageFeedback(0.7, pRes.angleRad);
                }
              },
              this.player.position,
              true,
              34,
            );
          }
          return {
            distance: barrelHit.distance,
            point: barrelHit.point,
            normal: direction.clone().negate(),
          };
        }

        // Check Campaign Mission 6 destructible Bio-Nest Cysts before wall
        const cystRes = this.modeDirector.tryShootMissionObjects(
          origin,
          direction,
          wallLimit,
          this.weaponSystem.getActiveStats().damage,
        );
        if (cystRes.hit && cystRes.point) {
          this.vfx.spawnBloodBurst(cystRes.point, undefined, false, true);
          this.ui.triggerHitMarker(Boolean(cystRes.destroyed));
          this.audio.playHitMarker();
          if (cystRes.destroyed) {
            this.vfx.spawnAcidImpact(cystRes.point, 2.5);
            this.audio.playExplosion(
              0.75,
              cystRes.point,
              this.player.position,
              this._camRightPlanar,
            );
            this.ui.showToast('BIO-CYST PURGED', 'Hive spore node destroyed!', 'emerald');
          }
          return {
            distance: origin.distanceTo(cystRes.point),
            point: cystRes.point,
            normal: direction.clone().negate(),
          };
        }

        return wallHit
          ? {
              distance: wallHit.distance,
              point: wallHit.point.clone(),
              normal: wallHit.normal.clone(),
            }
          : null;
      },
      raycastEnemies: baseEnemyCallbacks.raycastEnemies,
      damageEnemy: baseEnemyCallbacks.damageEnemy,
      applySplashDamage: baseEnemyCallbacks.applySplashDamage,
    };
  }

  private handleWeaponFiredEffects(
    fireRes: ReturnType<WeaponSystem['tryFire']>,
  ): void {
    this.audio.playWeaponFire(fireRes.weaponId);

    const kickScale =
      fireRes.weaponId === 'sniper' || fireRes.weaponId === 'shotgun'
        ? 1.3
        : 0.92;
    this.player.rig.triggerShootKick(kickScale);
    this.thirdPersonCamera.applyRecoil(
      fireRes.recoilPitchRad,
      fireRes.recoilYawRad,
    );
    this.thirdPersonCamera.addTrauma(fireRes.cameraTrauma);

    const muzzleScale =
      fireRes.weaponId === 'shotgun' || fireRes.weaponId === 'sniper'
        ? 1.35
        : fireRes.weaponId === 'heavy'
          ? 1.25
          : 0.95;
    this.vfx.spawnMuzzleFlash(
      this._muzzlePos,
      this._aimDir,
      muzzleScale,
      fireRes.muzzleColorHex,
    );

    if (fireRes.weaponId !== 'heavy') {
      this.vfx.spawnShellCasing(this._muzzlePos, this._camRightPlanar);
    }

    for (let i = 0; i < fireRes.tracers.length; i++) {
      const tr = fireRes.tracers[i];
      this.vfx.spawnTracer(
        tr.start,
        tr.end,
        tr.colorHex,
        fireRes.weaponId === 'sniper' ? 1.5 : 1.0,
      );
    }

    for (let i = 0; i < fireRes.environmentImpacts.length; i++) {
      const imp = fireRes.environmentImpacts[i];
      this.vfx.spawnWallImpact(imp.point, imp.normal);
    }

    for (let i = 0; i < fireRes.explosions.length; i++) {
      const exp = fireRes.explosions[i];
      this.vfx.spawnExplosion(exp.center, exp.radius, 0x3bc9db);
      this.audio.playExplosion(
        0.65,
        exp.center,
        this.player.position,
        this._camRightPlanar,
      );
    }

    for (let i = 0; i < fireRes.enemyHits.length; i++) {
      const hit = fireRes.enemyHits[i];
      const isBio =
        hit.enemyType === 'exploder' ||
        hit.enemyType === 'mutant' ||
        hit.enemyType === 'boss_matriarch';
      this.vfx.spawnBloodBurst(hit.hitPoint, hit.hitNormal, hit.headshot, isBio);
    }

    if (fireRes.enemyHits.length > 0) {
      this.ui.triggerHitMarker(fireRes.anyHeadshot);
      if (fireRes.anyHeadshot) {
        this.audio.playHeadshotPing();
      } else {
        this.audio.playHitMarker();
      }
    }
  }

  private handlePickupCollected(type: PickupType, amount: number): void {
    this.audio.playPickup(type);
    switch (type) {
      case 'health': {
        const gained = this.player.heal(amount);
        if (gained > 0) {
          this.ui.showToast('MEDKIT', `+${Math.round(gained)} Health`, 'emerald');
        }
        break;
      }
      case 'armor': {
        const gained = this.player.addArmor(amount);
        if (gained > 0) {
          this.ui.showToast('ARMOR PLATE', `+${Math.round(gained)} Armor`, 'cyan');
        }
        break;
      }
      case 'ammo': {
        const rounds = this.weaponSystem.addAmmoPickup('ammo', amount);
        if (rounds > 0) {
          this.ui.showToast('AMMO RESTOCK', `+${rounds} Reserve Rounds`, 'amber');
        }
        break;
      }
      case 'heavy_ammo': {
        const rounds = this.weaponSystem.addAmmoPickup('heavy_ammo', amount);
        if (rounds > 0) {
          this.ui.showToast('HEAVY CELLS', `+${rounds} XM-90 Rounds`, 'cyan');
        }
        break;
      }
      case 'credits': {
        this.modeDirector.addCollectedCredits(amount);
        this.ui.showToast('CREDITS CACHE', `+₵${amount} Survival Credits`, 'amber');
        break;
      }
    }
  }

  private playSpatialZombieSound(
    type: EnemyType,
    pos: THREE.Vector3,
    listenerRight: THREE.Vector3,
  ): void {
    if (type === 'runner') {
      this.audio.playRunnerScreech(pos, this.player.position, listenerRight);
    } else if (type === 'tank') {
      this.audio.playTankThud(pos, this.player.position, listenerRight);
    } else if (type.startsWith('boss_')) {
      this.audio.playBossRoar(pos, this.player.position, listenerRight);
    } else {
      this.audio.playZombieGroan(pos, this.player.position, listenerRight);
    }
  }

  private buildHUDState(isAiming: boolean): HUDState {
    const def = this.weaponSystem.getActiveDefinition();
    const saveCredits = this.saveManager.getData().credits;
    const unbankedRunCredits = Math.max(
      0,
      this.modeDirector.getRunCreditsEarned() - this.committedCredits,
    );

    return {
      mode: this.modeDirector.getMode(),
      health: this.player.getHealth(),
      maxHealth: this.player.getMaxHealth(),
      armor: this.player.getArmor(),
      maxArmor: this.player.getMaxArmor(),
      stamina: this.player.getStamina(),
      maxStamina: this.player.getMaxStamina(),
      activeWeapon: def.id,
      weaponName: def.name,
      unlockedWeapons: this.weaponSystem.getUnlockedWeapons(),
      magAmmo: this.weaponSystem.getMagAmmo(),
      magCapacity: this.weaponSystem.getMagCapacity(),
      reserveAmmo: def.infiniteReserve
        ? Number.POSITIVE_INFINITY
        : this.weaponSystem.getReserveAmmo(),
      isReloading: this.weaponSystem.isReloading(),
      reloadProgress: this.weaponSystem.getReloadProgress(),
      isAiming,
      crosshairSpread: this.weaponSystem.getCrosshairSpread(isAiming),
      wave: this.modeDirector.getWave(),
      remainingEnemies: this.modeDirector.getRemainingEnemies(),
      isPrepPhase: this.modeDirector.isPrepPhase(),
      prepCountdownSec: this.modeDirector.getPrepCountdownSec(),
      elapsedTimeSec: this.modeDirector.getElapsedTimeSec(),
      kills: this.modeDirector.getKills(),
      headshots: this.modeDirector.getHeadshots(),
      score: this.modeDirector.getScore(),
      credits: saveCredits + unbankedRunCredits,
      runCreditsEarned: this.modeDirector.getRunCreditsEarned(),
      interactPrompt: this.player.getInteractPrompt(),
      objective: this.modeDirector.getObjectiveInfo(),
      boss: this.enemyManager.getActiveBossInfo(),
      cameraYaw: this.thirdPersonCamera.getYaw(),
      zoomFactor: this.input.getZoomFactor(),
      radarBlips: this.collectRadarBlips(),
      fps: this.renderPipeline.getFps(),
    };
  }

  private collectRadarBlips(): { dx: number; dz: number; kind: 'enemy' | 'boss' | 'objective' }[] {
    const px = this.player.position.x;
    const pz = this.player.position.z;
    const yaw = this.thirdPersonCamera.getYaw();
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const blips: { dx: number; dz: number; kind: 'enemy' | 'boss' | 'objective' }[] = [];

    const enemies = this.enemyManager.getAliveEnemies();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const wx = e.position.x - px;
      const wz = e.position.z - pz;
      // Rotate world delta into camera-forward frame (forward = -Z => up on radar)
      const rx = wx * cos - wz * sin;
      const rz = wx * sin + wz * cos;
      blips.push({ dx: rx, dz: rz, kind: e.type.startsWith('boss_') ? 'boss' : 'enemy' });
    }

    const nodes = this.cityMap.getMissionNodes();
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (!n.visible || n.completed) continue;
      const wx = n.position.x - px;
      const wz = n.position.z - pz;
      const rx = wx * cos - wz * sin;
      const rz = wx * sin + wz * cos;
      blips.push({ dx: rx, dz: rz, kind: 'objective' });
    }
    return blips;
  }

  // ==========================================================================
  // DOMAIN EVENTS, PAUSE ESC HANDLING & CRAZYGAMES HOOKS
  // ==========================================================================

  private wireDomainEvents(): void {
    this.eventBus.on('weapon:reload_start', ({ durationSec }) => {
      this.audio.playReload('full', durationSec);
    });

    this.eventBus.on('wave:started', ({ isBossWave }) => {
      this.audio.playWaveHorn(isBossWave);
      if (isBossWave) {
        this.audio.playBossRoar();
      }
    });

    this.eventBus.on('progression:level_up', ({ newLevel, rankTitle }) => {
      this.ui.showToast(
        'RANK PROMOTION',
        `Level ${newLevel} — ${rankTitle}`,
        'emerald',
      );
    });

    this.eventBus.on('progression:achievement_unlocked', ({ achievement }) => {
      this.ui.showToast(
        'ACHIEVEMENT UNLOCKED',
        `${achievement.title} (+₵${achievement.rewardCredits})`,
        'amber',
      );
    });

    this.eventBus.on('progression:daily_completed', ({ mission }) => {
      this.ui.showToast(
        'DIRECTIVE COMPLETE',
        `${mission.title} — Claim reward in Missions!`,
        'cyan',
      );
    });
  }

  private wirePauseAndSdkHooks(): void {
    this.input.onPause(() => {
      // Allow UI modal / sub-panel drawer to close on ESC first
      if (this.ui.handleEscapeKey()) {
        this.audio.playUiClick('back');
        return;
      }
      const screen = this.ui.getScreen();
      if (screen === 'hud') {
        this.audio.playUiClick('back');
        this.pauseGameplay();
      } else if (screen === 'paused') {
        this.audio.playUiClick('confirm');
        this.resumeGameplay();
      }
    });

    this.crazyGames.setGameplayHooks({
      isCombatActive: () =>
        this.ui.getScreen() === 'hud' &&
        !this.player.isDead() &&
        !this.modeDirector.isFinished(),
      onPause: () => {
        this.sdkPausedSimulation = true;
        this.input.setGameplayActive(false);
        this.audio.setLowHealthLoop(false);
      },
      onResume: () => {
        this.sdkPausedSimulation = false;
        if (this.ui.getScreen() === 'hud') {
          this.input.setGameplayActive(true);
        }
      },
      onMuteChange: (muted) => {
        this.audio.setSdkMuted(muted);
      },
    });
  }

  // ==========================================================================
  // UI DATA PROVIDER & CALLBACKS WIRING (100% GENUINE HANDLERS)
  // ==========================================================================

  private createUIDataProvider(): UIDataProvider {
    return {
      getSaveData: () => this.saveManager.getData(),
      getRankTitle: () => this.progression.getRankTitle(),
      getXpProgress: () => {
        const xp = this.progression.getXpProgress();
        return {
          currentLevelXp: xp.currentLevelXp,
          nextLevelXp: xp.xpForNextLevel,
          ratio: xp.progressRatio,
        };
      },
      getSelectedMode: () => this.selectedMode,
      getSelectedCampaignMission: () => this.selectedCampaignMission,
      getWeaponsInfo: (): UIWeaponDisplayInfo[] => {
        const save = this.saveManager.getData();
        return ALL_WEAPON_IDS.map((wid) => {
          const def = WEAPON_DEFINITIONS[wid];
          const upg = save.weaponUpgrades[wid];
          const stats = computeUpgradedWeaponStats(wid, upg);
          const totalBurstDmg = stats.damage * def.pellets;

          const upgradeCosts = {} as Record<UpgradeStat, number | null>;
          for (const st of ALL_UPGRADE_STATS) {
            upgradeCosts[st] = this.progression.getWeaponUpgradeCost(wid, st);
          }

          return {
            id: wid,
            name: def.name,
            category: def.category,
            description: def.description,
            unlockCost: this.progression.getWeaponUnlockCost(wid),
            unlocked: save.unlockedWeapons.includes(wid),
            equipped: save.equippedWeapon === wid,
            damageBar: Math.min(100, Math.round((totalBurstDmg / 235) * 100)),
            fireRateBar: Math.min(100, Math.round((stats.fireRateRpm / 820) * 100)),
            reloadBar: Math.min(
              100,
              Math.round((1.15 / Math.max(0.6, stats.reloadDurationSec)) * 85),
            ),
            magBar: Math.min(100, Math.round((stats.magSize / 48) * 100)),
            damageLabel:
              def.pellets > 1
                ? `${Math.round(stats.damage)}x${def.pellets}`
                : `${Math.round(stats.damage)}`,
            fireRateLabel: `${Math.round(stats.fireRateRpm)} RPM`,
            reloadLabel: `${stats.reloadDurationSec.toFixed(2)}s`,
            magLabel: `${stats.magSize} RDS`,
            headshotLabel: `${def.headshotMultiplier.toFixed(1)}x HS`,
            upgradeLevels: { ...upg },
            maxUpgradeLevel: MAX_WEAPON_UPGRADE_TIER,
            upgradeCosts,
          };
        });
      },
      getSuitUpgradesInfo: (): UISuitUpgradeDisplayInfo[] => {
        const save = this.saveManager.getData();
        const suitStats = this.progression.getSuitStats();
        const meta: Record<
          SuitUpgradeStat,
          { name: string; desc: string; label: string }
        > = {
          maxHealth: {
            name: 'Reinforced Trauma Rig',
            desc: 'Increases maximum Operator vitality by +25 HP per tier.',
            label: `${suitStats.maxHealth} MAX HP`,
          },
          maxArmor: {
            name: 'Ballistic Ceramic Plating',
            desc: 'Increases maximum tactical armor capacity (absorbs 65% of damage) by +25 per tier.',
            label: `${suitStats.maxArmor} ARMOR`,
          },
          moveSpeed: {
            name: 'Exo-Servo Mobility Actuators',
            desc: 'Boosts walk, ADS strafe, and tactical sprint speed across Sector 07.',
            label: `${Math.round(suitStats.moveSpeedMultiplier * 100)}% SPEED`,
          },
          healthRegen: {
            name: 'Bio-Regen Nanite Module',
            desc: 'Unlocks passive out-of-combat vitality recovery (+2.0 HP/s per tier).',
            label:
              save.suitUpgrades.healthRegen > 0
                ? `+${(save.suitUpgrades.healthRegen * 2).toFixed(1)} HP/S`
                : 'OFFLINE',
          },
        };

        return ALL_SUIT_UPGRADE_STATS.map((stat) => ({
          stat,
          name: meta[stat].name,
          description: meta[stat].desc,
          level: save.suitUpgrades[stat],
          maxLevel: MAX_SUIT_UPGRADE_TIER,
          currentValueLabel: meta[stat].label,
          cost: this.progression.getSuitUpgradeCost(stat),
        }));
      },
      getSkinsInfo: () => {
        const save = this.saveManager.getData();
        return this.progression.getSkinDefinitions().map((def) => ({
          ...def,
          unlocked: save.unlockedSkins.includes(def.id),
          equipped: save.equippedSkin === def.id,
        }));
      },
      getCampaignMissions: (): UICampaignMissionInfo[] => {
        const completed = this.saveManager.getData().completedCampaignMissions;
        return CAMPAIGN_MISSIONS.map((m) => ({
          id: m.id,
          code: m.codeName,
          title: m.title,
          description: m.briefing,
          objectiveSummary: m.objectiveDescription,
          rewardCredits: m.rewardCredits,
          rewardXp: m.rewardXp,
          unlocked: isCampaignMissionUnlocked(m.id, completed),
          completed: completed.includes(m.id),
        }));
      },
      isSdkAvailable: () => this.crazyGames.isAvailable(),
      isTouchCapable: () => this.input.isTouchDevice(),
    };
  }

  private createUICallbacks(): UICallbacks {
    return {
      onUIHover: () => this.audio.playUiHover(),
      onUIClick: () => {
        void this.audio.unlock().then((ok) => {
          void ok; // file-based MusicManager replaces procedural music
        });
        this.audio.playUiClick('confirm');
      },
      onPlaySelected: () => {
        this.startModeRun(this.selectedMode, this.selectedCampaignMission);
      },
      onReplayIntro: () => {
        this.launchIntro(true);
      },
      onSelectMode: (mode, missionId) => {
        this.selectedMode = mode;
        if (typeof missionId === 'number') {
          this.selectedCampaignMission = missionId;
        }
      },
      onStartMode: (mode, missionId) => {
        this.startModeRun(mode, missionId);
      },
      onUnlockWeapon: (weaponId: WeaponId) => {
        const ok = this.progression.unlockWeapon(weaponId);
        if (ok) {
          this.audio.playUiClick('upgrade');
          this.progression.equipWeapon(weaponId);
          this.player.setActiveWeaponVisual(weaponId);
          return { ok: true };
        }
        this.audio.playUiClick('error');
        return { ok: false, reason: 'Insufficient Survival Credits' };
      },
      onEquipWeapon: (weaponId: WeaponId) => {
        if (this.progression.equipWeapon(weaponId)) {
          this.player.setActiveWeaponVisual(weaponId);
        }
      },
      onUpgradeWeapon: (weaponId: WeaponId, stat: UpgradeStat) => {
        const ok = this.progression.upgradeWeapon(weaponId, stat);
        if (ok) {
          this.audio.playUiClick('upgrade');
          return { ok: true };
        }
        this.audio.playUiClick('error');
        return { ok: false, reason: 'Insufficient Credits or Max Tier' };
      },
      onUpgradeSuit: (stat: SuitUpgradeStat) => {
        const ok = this.progression.upgradeSuit(stat);
        if (ok) {
          this.audio.playUiClick('upgrade');
          const save = this.saveManager.getData();
          this.player.applySuitUpgrades(save.suitUpgrades, save.settings, true);
          return { ok: true };
        }
        this.audio.playUiClick('error');
        return { ok: false, reason: 'Insufficient Credits or Max Tier' };
      },
      onUnlockSkin: (skinId: SkinId) => {
        const ok = this.progression.unlockSkin(skinId);
        if (ok) {
          this.audio.playUiClick('upgrade');
          return { ok: true };
        }
        this.audio.playUiClick('error');
        return { ok: false, reason: 'Level or Credit requirement not met' };
      },
      onEquipSkin: (skinId: SkinId) => {
        if (this.progression.equipSkin(skinId)) {
          this.player.setSkin(skinId);
        }
      },
      onClaimDailyMission: (missionId: string) => {
        const res = this.progression.claimDailyMissionReward(missionId);
        if (res.claimed) {
          this.audio.playUiClick('upgrade');
        }
        return { ok: res.claimed, credits: res.credits, xp: res.xp };
      },
      onUpdateSettings: (partial: Partial<PlayerSettings>) => {
        const updated = this.saveManager.updateSettings(partial);
        this.applySettingsToSubsystems(updated);
      },
      onResetSaveData: () => {
        const fresh = this.saveManager.reset();
        this.progression.syncCatalogs();
        this.applySettingsToSubsystems(fresh.settings);
        this.selectedMode = 'survival';
        this.selectedCampaignMission = 1;
        this.stageMainMenuHeroScene();
      },
      onSkipPrep: () => {
        this.modeDirector.skipPrepPhase();
      },
      onPauseToggle: () => {
        if (this.ui.getScreen() === 'hud') {
          this.pauseGameplay();
        } else if (this.ui.getScreen() === 'paused') {
          this.resumeGameplay();
        }
      },
      onResumeGame: () => {
        this.resumeGameplay();
      },
      onRestartRun: () => {
        void this.maybePlaySafeMidrollThen(() => {
          this.startModeRun(this.selectedMode, this.selectedCampaignMission);
        });
      },
      onReturnToMainMenu: () => {
        this.enterMainMenu();
      },
      onContinueNextMission: () => {
        void this.maybePlaySafeMidrollThen(() => {
          if (
            this.selectedMode === 'campaign' &&
            this.selectedCampaignMission < CAMPAIGN_MISSIONS.length
          ) {
            const nextId = this.selectedCampaignMission + 1;
            const completed = this.saveManager.getData().completedCampaignMissions;
            if (isCampaignMissionUnlocked(nextId, completed)) {
              this.selectedCampaignMission = nextId;
              this.startModeRun('campaign', nextId);
              return;
            }
          }
          this.enterMainMenu();
        });
      },
      onRequestRewardedRevive: async () => {
        if (!this.player.canEmergencyRevive()) return false;
        const rewarded = await this.crazyGames.requestRewardedAd();
        if (!rewarded) return false;

        // Revive operator, clear immediate melee encirclement with shockwave, and resume HUD!
        this.player.emergencyRevive();
        this.vfx.spawnShockwaveRing(this.player.position, 5.2, 0x3bc9db, 0.45);
        this.enemyManager.applyRadialDamage(
          this.player.position,
          4.8,
          65,
          9.0,
        );
        this.ui.setScreen('hud');
        this.input.setGameplayActive(true);
        if (!this.input.isTouchDevice()) {
          this.input.requestPointerLock();
        }
        this.crazyGames.gameplayStart();
        return true;
      },
      onRequestRewardedBonusCredits: async () => {
        const baseCredits = this.modeDirector.getRunCreditsEarned();
        if (baseCredits <= 0) return false;
        const rewarded = await this.crazyGames.requestRewardedAd();
        if (!rewarded) return false;

        const bonus = Math.max(10, Math.round(baseCredits * 0.5));
        this.progression.addCredits(bonus);
        return true;
      },
    };
  }

  /**
   * Requests a CrazyGames midroll ad ONLY at safe between-run transitions
   * (gameover / victory -> Retry / Continue), never mid-combat.
   */
  private async maybePlaySafeMidrollThen(nextAction: () => void): Promise<void> {
    const screen = this.ui.getScreen();
    if (
      (screen === 'gameover' || screen === 'victory') &&
      this.crazyGames.isAvailable()
    ) {
      await this.crazyGames.requestMidrollAd();
    }
    nextAction();
  }

  private applySettingsToSubsystems(settings: PlayerSettings): void {
    this.audio.applySettings(settings);
    this.thirdPersonCamera.setSensitivity(settings.mouseSensitivity);
    this.renderPipeline.setQuality(settings.graphicsQuality);
    this.cityMap.setLowQualityMode(settings.graphicsQuality === 'low');
    this.player.setHealthRegenEnabled(settings.healthRegenEnabled);
  }

  private computeNextUnlockedMission(completedIds: readonly number[]): number {
    for (const m of CAMPAIGN_MISSIONS) {
      if (!completedIds.includes(m.id) && isCampaignMissionUnlocked(m.id, completedIds)) {
        return m.id;
      }
    }
    return CAMPAIGN_MISSIONS[CAMPAIGN_MISSIONS.length - 1].id;
  }

  // ==========================================================================
  // READ-ONLY QA TELEMETRY SNAPSHOT (Zero Visible Debug UI)
  // ==========================================================================

  public getTelemetrySnapshot(): DeadZoneTelemetrySnapshot {
    const save = this.saveManager.getData();
    const def = this.weaponSystem.getActiveDefinition();
    return {
      fps: this.renderPipeline.getFps(),
      frameTimeMs: this.renderPipeline.getFrameTimeMs(),
      screen: this.ui.getScreen(),
      subPanel: this.ui.getActiveSubPanel(),
      mode: this.selectedMode,
      missionId:
        this.selectedMode === 'campaign' ? this.selectedCampaignMission : null,
      wave: this.modeDirector.getWave(),
      remainingEnemies: this.modeDirector.getRemainingEnemies(),
      isPrepPhase: this.modeDirector.isPrepPhase(),
      health: this.player.getHealth(),
      maxHealth: this.player.getMaxHealth(),
      armor: this.player.getArmor(),
      maxArmor: this.player.getMaxArmor(),
      stamina: this.player.getStamina(),
      activeWeapon: def.id,
      magAmmo: this.weaponSystem.getMagAmmo(),
      reserveAmmo: def.infiniteReserve
        ? 9999
        : this.weaponSystem.getReserveAmmo(),
      isReloading: this.weaponSystem.isReloading(),
      kills: this.modeDirector.getKills(),
      headshots: this.modeDirector.getHeadshots(),
      score: this.modeDirector.getScore(),
      credits: save.credits,
      level: save.level,
      pointerLocked: this.input.isPointerLocked(),
    };
  }

  private exposeReadOnlyTelemetry(): void {
    if (typeof window === 'undefined') return;
    Object.defineProperty(window, '__DEAD_ZONE_STATE__', {
      get: () => this.getTelemetrySnapshot(),
      configurable: true,
      enumerable: false,
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.crazyGames.gameplayStop();
    this.modeDirector.dispose();
    this.input.dispose();
    this.audio.dispose();
    this.vfx.dispose();
    this.cityMap.dispose();
    this.renderPipeline.dispose();
  }
}
