import { MISSION_THEMES } from '../world/MissionThemes';
import {
  ALL_SKIN_IDS,
  ALL_SUIT_UPGRADE_STATS,
  ALL_UPGRADE_STATS,
  ALL_WEAPON_IDS,
  type AchievementState,
  type DailyMissionState,
  type GameMode,
  type GraphicsQuality,
  type HUDState,
  type MobileControlsMode,
  type PlayerSettings,
  type RunSummary,
  type SaveData,
  type SkinDefinition,
  type SkinId,
  type SuitUpgradeStat,
  type UpgradeStat,
  type WeaponId,
} from '../types/contracts';

export type UIScreen = 'boot' | 'menu' | 'hud' | 'paused' | 'gameover' | 'victory';

export type MenuSubPanel =
  | 'home'
  | 'modes'
  | 'weapons'
  | 'upgrades'
  | 'missions'
  | 'stats'
  | 'settings'
  | 'credits'
  | 'campaign';

export interface UIWeaponDisplayInfo {
  id: WeaponId;
  name: string;
  category: string;
  description: string;
  unlockCost: number;
  unlocked: boolean;
  equipped: boolean;
  /** Normalized 0..100 display bars incorporating current upgrades */
  damageBar: number;
  fireRateBar: number;
  reloadBar: number;
  magBar: number;
  damageLabel: string;
  fireRateLabel: string;
  reloadLabel: string;
  magLabel: string;
  headshotLabel: string;
  upgradeLevels: Record<UpgradeStat, number>;
  maxUpgradeLevel: number;
  upgradeCosts: Record<UpgradeStat, number | null>;
}

export interface UISuitUpgradeDisplayInfo {
  stat: SuitUpgradeStat;
  name: string;
  description: string;
  level: number;
  maxLevel: number;
  currentValueLabel: string;
  cost: number | null;
}

export interface UICampaignMissionInfo {
  id: number;
  code: string;
  title: string;
  description: string;
  objectiveSummary: string;
  rewardCredits: number;
  rewardXp: number;
  unlocked: boolean;
  completed: boolean;
}

export interface UIDataProvider {
  getSaveData: () => SaveData;
  getRankTitle: () => string;
  getXpProgress: () => { currentLevelXp: number; nextLevelXp: number; ratio: number };
  getSelectedMode: () => GameMode;
  getSelectedCampaignMission: () => number;
  getWeaponsInfo: () => UIWeaponDisplayInfo[];
  getSuitUpgradesInfo: () => UISuitUpgradeDisplayInfo[];
  getSkinsInfo: () => Array<SkinDefinition & { unlocked: boolean; equipped: boolean }>;
  getCampaignMissions: () => UICampaignMissionInfo[];
  isSdkAvailable: () => boolean;
  isTouchCapable: () => boolean;
}

export interface UIMobileInputSink {
  setVirtualMove: (x: number, y: number) => void;
  addLookDelta: (dx: number, dy: number) => void;
  setVirtualFire: (held: boolean) => void;
  toggleVirtualAim: () => boolean;
  triggerVirtualReload: () => void;
  toggleVirtualSprint: () => boolean;
  triggerVirtualJump: () => void;
  triggerVirtualInteract: () => void;
  triggerVirtualWeaponSlot: (slot: number) => void;
  triggerVirtualPause: () => void;
}

export interface UICallbacks {
  onUIHover?: () => void;
  onUIClick?: () => void;
  onPlaySelected: () => void;
  onReplayIntro?: () => void;
  onStartMode: (mode: GameMode, missionId?: number) => void;
  onSelectMode: (mode: GameMode, missionId?: number) => void;
  onUnlockWeapon: (weaponId: WeaponId) => { ok: boolean; reason?: string };
  onEquipWeapon: (weaponId: WeaponId) => void;
  onUpgradeWeapon: (weaponId: WeaponId, stat: UpgradeStat) => { ok: boolean; reason?: string };
  onUpgradeSuit: (stat: SuitUpgradeStat) => { ok: boolean; reason?: string };
  onUnlockSkin: (skinId: SkinId) => { ok: boolean; reason?: string };
  onEquipSkin: (skinId: SkinId) => void;
  onClaimDailyMission: (missionId: string) => { ok: boolean; credits?: number; xp?: number };
  onUpdateSettings: (partial: Partial<PlayerSettings>) => void;
  onResetSaveData: () => void;
  onSkipPrep: () => void;
  onPauseToggle: () => void;
  onResumeGame: () => void;
  onRestartRun: () => void;
  onReturnToMainMenu: () => void;
  onContinueNextMission: () => void;
  onRequestRewardedRevive: () => Promise<boolean>;
  onRequestRewardedBonusCredits: () => Promise<boolean>;
}

const DEAD_ZONE_LOGO_SVG = `
<svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <polygon points="60,4 108,28 108,88 60,116 12,88 12,28" fill="#10141c" stroke="#e03131" stroke-width="3"/>
  <polygon points="60,13 99,33 99,83 60,106 21,83 21,33" fill="#0b0d11" stroke="rgba(255,255,255,0.18)" stroke-width="1.5"/>
  <circle cx="60" cy="59" r="27" stroke="#c92a2a" stroke-width="2.5" stroke-dasharray="10 6"/>
  <circle cx="60" cy="59" r="14" stroke="#f08c00" stroke-width="2"/>
  <circle cx="60" cy="59" r="4.5" fill="#e03131"/>
  <line x1="60" y1="22" x2="60" y2="41" stroke="#e6edf3" stroke-width="2.5"/>
  <line x1="60" y1="77" x2="60" y2="96" stroke="#e6edf3" stroke-width="2.5"/>
  <line x1="23" y1="59" x2="42" y2="59" stroke="#e6edf3" stroke-width="2.5"/>
  <line x1="78" y1="59" x2="97" y2="59" stroke="#e6edf3" stroke-width="2.5"/>
  <polygon points="60,4 66,14 54,14" fill="#f08c00"/>
</svg>`;

const WEAPON_SILHOUETTE_SVGS: Record<WeaponId, string> = {
  pistol: `<svg viewBox="0 0 120 44" width="84" height="30" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M22 12H86L90 17V22H54L46 38H31L36 22H22V12Z" fill="currentColor" opacity="0.9"/><rect x="28" y="9" width="54" height="3" fill="#f08c00"/></svg>`,
  rifle: `<svg viewBox="0 0 140 44" width="96" height="30" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M8 16H32L38 13H96V16H128V20H96L91 25H74L78 38H66L62 25H46L41 37H31L35 23H8V16Z" fill="currentColor" opacity="0.92"/><rect x="52" y="8" width="22" height="5" fill="#e03131"/></svg>`,
  shotgun: `<svg viewBox="0 0 140 44" width="96" height="30" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6 21L26 16H124V20H96V24H58V22H34L22 35H10L18 23H6V21Z" fill="currentColor" opacity="0.92"/><rect x="56" y="21" width="38" height="5" fill="#f08c00"/></svg>`,
  sniper: `<svg viewBox="0 0 150 44" width="104" height="30" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M6 18H34L40 15H98V17H144V20H98V24H68L64 36H54L57 24H36L28 33H14L20 23H6V18Z" fill="currentColor" opacity="0.92"/><rect x="48" y="8" width="36" height="5" rx="1" fill="#3bc9db"/></svg>`,
  heavy: `<svg viewBox="0 0 150 48" width="104" height="32" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M12 14H86V12H134V16H88V20H136V24H88V28H134V32H84L76 40H38L32 30H12V14Z" fill="currentColor" opacity="0.94"/><rect x="44" y="18" width="28" height="10" fill="#e03131"/></svg>`,
};

const UPGRADE_LABELS: Record<UpgradeStat, string> = {
  damage: 'Ballistic Damage',
  fireRate: 'Cyclic Fire Rate',
  reloadSpeed: 'Reload Handling',
  magSize: 'Magazine Capacity',
};

function formatTimeMMSS(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class UIManager {
  private readonly root: HTMLElement;
  private readonly provider: UIDataProvider;
  private readonly callbacks: UICallbacks;
  private readonly mobileInput: UIMobileInputSink;

  private wrapperEl!: HTMLDivElement;
  private bootScreenEl!: HTMLDivElement;
  private menuShellEl!: HTMLDivElement;
  private hudEl!: HTMLDivElement;
  private overlayEl!: HTMLDivElement;
  private modalEl!: HTMLDivElement;
  private mobileControlsEl!: HTMLDivElement;
  private toastStackEl!: HTMLDivElement;

  private currentScreen: UIScreen = 'boot';
  private activeSubPanel: MenuSubPanel = 'home';
  private inspectedWeapon: WeaponId = 'pistol';
  private upgradesTab: 'suit' | 'skins' = 'suit';
  private missionsTab: 'campaign' | 'daily' | 'achievements' = 'daily';
  private pauseSettingsOpen = false;
  private lastRunSummary: RunSummary | null = null;
  private bonusRewardClaimedThisRun = false;
  private reviveUsedThisRun = false;
  private adRequestBusy = false;

  // Cached HUD DOM references for zero-GC 60 FPS updates
  private hudRefs!: {
    damageVignette: HTMLDivElement;
    hitArcWrap: HTMLDivElement;
    sniperScope: HTMLDivElement;
    crosshair: HTMLDivElement;
    hitmarker: HTMLDivElement;
    waveNum: HTMLSpanElement;
    enemiesLeft: HTMLSpanElement;
    skipPrepBtn: HTMLButtonElement;
    objectiveBox: HTMLDivElement;
    objectiveTitle: HTMLDivElement;
    objectiveText: HTMLDivElement;
    bossBar: HTMLDivElement;
    bossName: HTMLSpanElement;
    bossHpText: HTMLSpanElement;
    bossFill: HTMLDivElement;
    waveBanner: HTMLDivElement;
    waveBannerTitle: HTMLDivElement;
    waveBannerSub: HTMLDivElement;
    timerVal: HTMLSpanElement;
    scoreVal: HTMLSpanElement;
    killsVal: HTMLSpanElement;
    creditsVal: HTMLSpanElement;
    pauseBtn: HTMLButtonElement;
    interactPrompt: HTMLDivElement;
    interactText: HTMLSpanElement;
    vitalsBox: HTMLDivElement;
    armorVal: HTMLSpanElement;
    armorFill: HTMLDivElement;
    compassStrip: HTMLDivElement;
    radarCanvas: HTMLCanvasElement;
    zoomBadge: HTMLDivElement;
    hpVal: HTMLSpanElement;
    hpFill: HTMLDivElement;
    staminaFill: HTMLDivElement;
    weaponIcon: HTMLSpanElement;
    weaponName: HTMLSpanElement;
    ammoMag: HTMLSpanElement;
    ammoReserve: HTMLSpanElement;
    reloadWrap: HTMLDivElement;
    reloadFill: HTMLDivElement;
    weaponStrip: HTMLDivElement;
    weaponSlotBtns: Map<WeaponId, HTMLButtonElement>;
  };

  // Cached mobile touch DOM references & active touch identifiers
  private mobileRefs!: {
    joystickZone: HTMLDivElement;
    joystickKnob: HTMLDivElement;
    lookPad: HTMLDivElement;
    fireBtn: HTMLButtonElement;
    aimBtn: HTMLButtonElement;
    reloadBtn: HTMLButtonElement;
    sprintBtn: HTMLButtonElement;
    jumpBtn: HTMLButtonElement;
    interactBtn: HTMLButtonElement;
  };

  private joystickTouchId: number | null = null;
  private joystickCenterX = 0;
  private joystickCenterY = 0;
  private lookTouchId: number | null = null;
  private lastLookX = 0;
  private lastLookY = 0;
  private fireTouchId: number | null = null;

  private hitmarkerTimer: number | null = null;
  private damageFlashAlpha = 0;
  private hitArcAlpha = 0;
  private bannerTimer: number | null = null;

  constructor(
    root: HTMLElement,
    provider: UIDataProvider,
    callbacks: UICallbacks,
    mobileInput: UIMobileInputSink,
  ) {
    this.root = root;
    this.provider = provider;
    this.callbacks = callbacks;
    this.mobileInput = mobileInput;

    this.inspectedWeapon = this.provider.getSaveData().equippedWeapon ?? 'pistol';
    this.mountStaticDOM();
  }

  public getScreen(): UIScreen {
    return this.currentScreen;
  }

  public getActiveSubPanel(): MenuSubPanel {
    return this.activeSubPanel;
  }

  public setBootProgress(percent: number): void {
    const pct = Math.max(0, Math.min(100, Math.round(percent)));
    const fill = this.bootScreenEl?.querySelector<HTMLElement>('[data-boot-fill]');
    const label = this.bootScreenEl?.querySelector<HTMLElement>('[data-boot-pct]');
    if (fill) fill.style.width = `${pct}%`;
    if (label) label.textContent = `${pct}%`;
  }

  public setScreen(screen: UIScreen, summary?: RunSummary): void {
    this.currentScreen = screen;
    if (summary) {
      this.lastRunSummary = summary;
    }

    this.bootScreenEl.classList.toggle('dz-hidden', screen !== 'boot');
    this.menuShellEl.classList.toggle('dz-hidden', screen !== 'menu');
    this.hudEl.classList.toggle(
      'dz-hidden',
      screen !== 'hud' && screen !== 'paused',
    );
    this.overlayEl.classList.toggle(
      'dz-hidden',
      screen !== 'paused' && screen !== 'gameover' && screen !== 'victory',
    );

    if (screen === 'menu') {
      this.pauseSettingsOpen = false;
      this.renderMenuShell();
    } else if (screen === 'paused') {
      this.renderPauseOverlay();
    } else if (screen === 'gameover') {
      this.renderEndRunOverlay(false);
    } else if (screen === 'victory') {
      this.renderEndRunOverlay(true);
    }

    this.syncMobileControlsVisibility();
  }

  public resetRunAdFlags(): void {
    this.bonusRewardClaimedThisRun = false;
    this.reviveUsedThisRun = false;
    this.adRequestBusy = false;
  }

  public refreshCurrentView(): void {
    if (this.currentScreen === 'menu') {
      this.renderMenuShell();
    } else if (this.currentScreen === 'paused') {
      this.renderPauseOverlay();
    } else if (this.currentScreen === 'gameover') {
      this.renderEndRunOverlay(false);
    } else if (this.currentScreen === 'victory') {
      this.renderEndRunOverlay(true);
    }
    this.syncMobileControlsVisibility();
  }

  // ==========================================================================
  // 60 FPS GAMEPLAY HUD UPDATES (Zero DOM Rebuilds)
  // ==========================================================================

  private drawRadar(
    canvas: HTMLCanvasElement,
    blips: readonly { dx: number; dz: number; kind: 'enemy' | 'boss' | 'objective' }[],
    cameraYaw: number,
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rad = cx - 4;
    const rangeM = 38;

    ctx.clearRect(0, 0, w, h);

    // Dark tactical radar disc
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(5, 10, 14, 0.78)';
    ctx.fill();
    ctx.clip();

    // Subtle field-of-view cone pointing up (player forward)
    const fovGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
    fovGrad.addColorStop(0, 'rgba(255, 178, 62, 0.22)');
    fovGrad.addColorStop(1, 'rgba(255, 178, 62, 0.0)');
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, rad, -Math.PI * 0.72, -Math.PI * 0.28);
    ctx.closePath();
    ctx.fillStyle = fovGrad;
    ctx.fill();

    // Concentric range rings & crosshair
    ctx.strokeStyle = 'rgba(232, 236, 238, 0.14)';
    ctx.lineWidth = 1;
    for (const rMul of [0.35, 0.7]) {
      ctx.beginPath();
      ctx.arc(cx, cy, rad * rMul, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - rad, cy);
    ctx.lineTo(cx + rad, cy);
    ctx.moveTo(cx, cy - rad);
    ctx.lineTo(cx, cy + rad);
    ctx.stroke();

    // Blips (enemies = red, bosses = large pulsing crimson ring, objectives = amber diamond)
    for (let i = 0; i < blips.length; i++) {
      const b = blips[i];
      let nx = b.dx / rangeM;
      let ny = b.dz / rangeM;
      const dist = Math.hypot(nx, ny);
      if (dist > 0.92) {
        nx = (nx / dist) * 0.92;
        ny = (ny / dist) * 0.92;
      }
      const bx = cx + nx * rad;
      const by = cy + ny * rad;
      if (b.kind === 'objective') {
        ctx.fillStyle = '#FFB23E';
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(Math.PI * 0.25);
        ctx.fillRect(-4, -4, 8, 8);
        ctx.restore();
      } else if (b.kind === 'boss') {
        ctx.beginPath();
        ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = '#FF4A3D';
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(bx, by, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#FF4A3D';
        ctx.fill();
      }
    }

    // Player chevron in center
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx + 5, cy + 5);
    ctx.lineTo(cx, cy + 2);
    ctx.lineTo(cx - 5, cy + 5);
    ctx.closePath();
    ctx.fillStyle = '#E8ECEE';
    ctx.fill();
    ctx.restore();

    // Outer tactical ring + rotating North marker
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 178, 62, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const northAng = -Math.PI * 0.5 - cameraYaw;
    const nx = cx + Math.cos(northAng) * (rad - 8);
    const ny = cy + Math.sin(northAng) * (rad - 8);
    ctx.fillStyle = '#FFB23E';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny);
  }

  private lastObjectiveText = '';

  public updateHUD(state: HUDState, dt = 0.016): void {
    this.lastObjectiveText = state.objective ? `${state.objective.title}: ${state.objective.description}` : '';
    if (this.currentScreen !== 'hud' && this.currentScreen !== 'paused') {
      return;
    }

    const r = this.hudRefs;

    // 1. Vitals: Health, Armor, Stamina
    const hpRatio = state.maxHealth > 0 ? Math.max(0, Math.min(1, state.health / state.maxHealth)) : 0;
    const armorRatio = state.maxArmor > 0 ? Math.max(0, Math.min(1, state.armor / state.maxArmor)) : 0;
    const stamRatio = state.maxStamina > 0 ? Math.max(0, Math.min(1, state.stamina / state.maxStamina)) : 1;

    r.hpVal.textContent = `${Math.ceil(state.health)} / ${Math.round(state.maxHealth)}`;
    r.hpFill.style.width = `${(hpRatio * 100).toFixed(1)}%`;
    r.hpFill.classList.toggle('is-warn', hpRatio <= 0.55 && hpRatio > 0.28);
    r.hpFill.classList.toggle('is-crit', hpRatio <= 0.28);
    r.vitalsBox.classList.toggle('is-danger', hpRatio <= 0.28);

    r.armorVal.textContent = `${Math.ceil(state.armor)}`;
    r.armorFill.style.width = `${(armorRatio * 100).toFixed(1)}%`;
    if (typeof state.cameraYaw === 'number') {
      const heading = (((-state.cameraYaw * 180) / Math.PI) % 360 + 360) % 360;
      // 15deg per 40px tick; middle copy starts at 360deg offset
      r.compassStrip.style.transform = `translateX(${(-(360 + heading) * (40 / 15)).toFixed(1)}px)`;
    }
    this.drawRadar(r.radarCanvas, state.radarBlips ?? [], state.cameraYaw ?? 0);
    if (state.isAiming) {
      const z = state.zoomFactor ?? 1;
      r.zoomBadge.classList.remove('dz-hidden');
      r.zoomBadge.textContent = `AIM ${z.toFixed(2).replace(/\.00$/, '.0')}x  •  +/- ZOOM  •  Z EXIT`;
    } else {
      r.zoomBadge.classList.add('dz-hidden');
    }
    r.staminaFill.style.width = `${(stamRatio * 100).toFixed(1)}%`;

    // Low-HP vignette & decaying hit flash
    if (this.damageFlashAlpha > 0) {
      this.damageFlashAlpha = Math.max(0, this.damageFlashAlpha - dt * 2.1);
    }
    if (this.hitArcAlpha > 0) {
      this.hitArcAlpha = Math.max(0, this.hitArcAlpha - dt * 1.9);
      r.hitArcWrap.style.opacity = this.hitArcAlpha.toFixed(2);
    } else {
      r.hitArcWrap.style.opacity = '0';
    }

    const isLowHp = hpRatio > 0 && hpRatio <= 0.28;
    r.damageVignette.classList.toggle('is-low-hp', isLowHp && this.damageFlashAlpha <= 0.05);
    if (!isLowHp || this.damageFlashAlpha > 0.05) {
      r.damageVignette.style.opacity = Math.min(0.92, this.damageFlashAlpha).toFixed(2);
    } else {
      r.damageVignette.style.opacity = '';
    }

    // 2. Active Weapon, Ammo, Reload & 1-5 Strip
    r.weaponName.textContent = state.weaponName;
    if (r.weaponIcon.dataset.weapon !== state.activeWeapon) {
      r.weaponIcon.dataset.weapon = state.activeWeapon;
      r.weaponIcon.innerHTML = `<img class="dz-hud-gun-img" src="./ui/gun_${state.activeWeapon}.png" alt="" />`;
    }

    r.ammoMag.textContent = String(state.magAmmo);
    r.ammoMag.classList.toggle(
      'is-low',
      state.magCapacity > 0 && state.magAmmo <= Math.max(2, Math.floor(state.magCapacity * 0.25)),
    );
    r.ammoReserve.textContent =
      !Number.isFinite(state.reserveAmmo) || state.reserveAmmo >= 9999
        ? '/ ∞'
        : `/ ${Math.max(0, Math.floor(state.reserveAmmo))}`;

    r.reloadWrap.classList.toggle('dz-hidden', !state.isReloading);
    if (state.isReloading) {
      const pct = Math.max(0, Math.min(100, state.reloadProgress * 100));
      r.reloadFill.style.width = `${pct.toFixed(1)}%`;
    }

    for (const wid of ALL_WEAPON_IDS) {
      const slotBtn = r.weaponSlotBtns.get(wid);
      if (!slotBtn) continue;
      const unlocked = state.unlockedWeapons.includes(wid);
      slotBtn.classList.toggle('is-active', wid === state.activeWeapon);
      slotBtn.classList.toggle('is-locked', !unlocked);
    }

    // 3. Wave, Prep Countdown, Skip Prep & Objective Tracker
    const modeLabel =
      state.mode === 'boss_rush'
        ? `STAGE ${String(Math.max(1, state.wave)).padStart(2, '0')}`
        : `WAVE ${String(Math.max(1, state.wave)).padStart(2, '0')}`;
    r.waveNum.textContent = modeLabel;

    if (state.isPrepPhase) {
      r.enemiesLeft.textContent = `PREP ${Math.ceil(state.prepCountdownSec)}s`;
      r.skipPrepBtn.classList.remove('dz-hidden');
    } else {
      r.enemiesLeft.textContent = `HOSTILES: ${Math.max(0, state.remainingEnemies)}`;
      r.skipPrepBtn.classList.add('dz-hidden');
    }

    if (state.objective) {
      r.objectiveBox.classList.remove('dz-hidden');
      r.objectiveTitle.textContent = state.objective.title;
      const progressSuffix =
        state.objective.target > 1
          ? ` (${Math.min(state.objective.current, state.objective.target)}/${state.objective.target})`
          : '';
      r.objectiveText.textContent = `${state.objective.description}${progressSuffix}`;
    } else {
      r.objectiveBox.classList.add('dz-hidden');
    }

    // 4. Boss Health Bar
    if (state.boss && state.boss.health > 0) {
      r.bossBar.classList.remove('dz-hidden');
      r.bossName.textContent = state.boss.name;
      r.bossHpText.textContent = `${Math.ceil(state.boss.health)} / ${Math.round(state.boss.maxHealth)}`;
      const bossPct =
        state.boss.maxHealth > 0
          ? Math.max(0, Math.min(100, (state.boss.health / state.boss.maxHealth) * 100))
          : 0;
      r.bossFill.style.width = `${bossPct.toFixed(1)}%`;
    } else {
      r.bossBar.classList.add('dz-hidden');
    }

    // 5. Top-Right Telemetry
    r.timerVal.textContent = formatTimeMMSS(state.elapsedTimeSec);
    r.scoreVal.textContent = state.score.toLocaleString();
    r.killsVal.textContent = String(state.kills);
    r.creditsVal.textContent = `₵${state.credits.toLocaleString()}`;

    // 6. Crosshair Spread & Sniper Scope
    const sniperScoped = state.isAiming && state.activeWeapon === 'sniper';
    r.sniperScope.classList.toggle('dz-hidden', !sniperScoped);
    r.crosshair.classList.toggle('dz-hidden', sniperScoped || this.currentScreen !== 'hud');

    const spreadPx = Math.max(4, Math.min(34, 6 + state.crosshairSpread * 260));
    r.crosshair.style.setProperty('--spread-px', `${spreadPx.toFixed(1)}px`);

    // 7. Contextual [E] Interact Prompt & Mobile Interact Button
    if (state.interactPrompt) {
      r.interactPrompt.classList.remove('dz-hidden');
      r.interactText.textContent = state.interactPrompt;
      this.mobileRefs.interactBtn.classList.remove('dz-hidden');
    } else {
      r.interactPrompt.classList.add('dz-hidden');
      this.mobileRefs.interactBtn.classList.add('dz-hidden');
    }
  }

  public triggerHitMarker(headshot: boolean): void {
    const hm = this.hudRefs.hitmarker;
    hm.classList.toggle('is-headshot', headshot);
    hm.classList.add('is-active');
    if (this.hitmarkerTimer !== null) {
      window.clearTimeout(this.hitmarkerTimer);
    }
    this.hitmarkerTimer = window.setTimeout(() => {
      hm.classList.remove('is-active');
      this.hitmarkerTimer = null;
    }, headshot ? 160 : 105);
  }

  public triggerDamageFeedback(intensity = 0.65, relativeAngleRad?: number): void {
    this.damageFlashAlpha = Math.max(this.damageFlashAlpha, Math.min(0.92, intensity));
    if (typeof relativeAngleRad === 'number' && Number.isFinite(relativeAngleRad)) {
      const deg = (relativeAngleRad * 180) / Math.PI;
      this.hudRefs.hitArcWrap.style.setProperty('--hit-angle', `${deg.toFixed(1)}deg`);
      this.hitArcAlpha = 0.95;
    }
  }

  public showWaveBanner(title: string, subtitle = '', durationMs = 2800): void {
    const r = this.hudRefs;
    r.waveBannerTitle.textContent = title;
    r.waveBannerSub.textContent = subtitle;
    r.waveBanner.classList.remove('dz-hidden');
    if (this.bannerTimer !== null) {
      window.clearTimeout(this.bannerTimer);
    }
    this.bannerTimer = window.setTimeout(() => {
      r.waveBanner.classList.add('dz-hidden');
      this.bannerTimer = null;
    }, durationMs);
  }

  public showToast(
    title: string,
    message: string,
    tone: 'amber' | 'crimson' | 'emerald' | 'cyan' = 'amber',
  ): void {
    const el = document.createElement('div');
    el.className = 'dz-toast';
    const borderColors: Record<typeof tone, string> = {
      amber: '#f08c00',
      crimson: '#e03131',
      emerald: '#37b24d',
      cyan: '#22b8cf',
    };
    el.style.borderLeftColor = borderColors[tone];
    el.innerHTML = `
      <div class="dz-toast-title" style="color:${borderColors[tone]}">${escapeHtml(title)}</div>
      <div class="dz-toast-msg">${escapeHtml(message)}</div>
    `;
    this.toastStackEl.appendChild(el);
    while (this.toastStackEl.children.length > 4) {
      this.toastStackEl.firstElementChild?.remove();
    }
    window.setTimeout(() => {
      el.remove();
    }, 3400);
  }

  // ==========================================================================
  // STATIC DOM MOUNTING
  // ==========================================================================

  private mountStaticDOM(): void {
    this.root.innerHTML = '';

    this.wrapperEl = document.createElement('div');
    this.wrapperEl.className = 'dz-ui-wrapper';

    // 1. Boot / Loading Screen (01_Loading_Screen)
    const loadingTips = [
      'Aim for the head to earn more points.',
      'Right-click or tap AIM to use the SR-50 sniper scope.',
      'Upgrade weapons and suit modules between deployments.',
      'Red barrels detonate on impact — clear crowds fast.',
    ];
    const tip = loadingTips[Math.floor(Math.random() * loadingTips.length)];
    this.bootScreenEl = document.createElement('div');
    this.bootScreenEl.className = 'dz-boot-screen';
    this.bootScreenEl.innerHTML = `
      <div class="dz-boot-bottom">
        <div class="dz-boot-progress-row">
          <div class="dz-boot-bar-track"><div class="dz-boot-bar-fill" data-boot-fill style="width:12%"></div></div>
          <span class="dz-boot-pct dz-mono" data-boot-pct>12%</span>
        </div>
        <div class="dz-boot-tip">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>
          <span>${escapeHtml(tip)}</span>
        </div>
      </div>
    `;

    // 2. Main Menu Shell
    this.menuShellEl = document.createElement('div');
    this.menuShellEl.className = 'dz-menu-shell dz-hidden';

    // 3. Gameplay HUD
    this.hudEl = this.buildStaticHUD();

    // 4. Pause / Game Over / Victory Overlay
    this.overlayEl = document.createElement('div');
    this.overlayEl.className = 'dz-overlay-screen dz-hidden';

    // 5. Confirmation Modal
    this.modalEl = document.createElement('div');
    this.modalEl.className = 'dz-modal-backdrop dz-hidden';

    // 6. Mobile Multi-Touch Controls
    this.mobileControlsEl = this.buildMobileControls();

    // 7. Toast Stack
    this.toastStackEl = document.createElement('div');
    this.toastStackEl.className = 'dz-toast-stack';

    this.wrapperEl.append(
      this.bootScreenEl,
      this.menuShellEl,
      this.hudEl,
      this.mobileControlsEl,
      this.overlayEl,
      this.modalEl,
      this.toastStackEl,
    );
    this.root.appendChild(this.wrapperEl);
  }

  private buildStaticHUD(): HTMLDivElement {
    const hud = document.createElement('div');
    hud.className = 'dz-hud dz-hidden';
    hud.innerHTML = `
      <div class="dz-damage-vignette" data-ref="damageVignette"></div>
      <div class="dz-hit-arc-wrap" data-ref="hitArcWrap"><div class="dz-hit-arc"></div></div>
      <div class="dz-sniper-scope dz-hidden" data-ref="sniperScope"><div class="dz-sniper-lines"></div></div>

      <div class="dz-compass" aria-hidden="true"><div class="dz-compass-strip" data-ref="compassStrip">${(() => {
        const labels: Record<number, string> = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
        let out = '';
        for (let rep = 0; rep < 3; rep++) {
          for (let d = 0; d < 360; d += 15) {
            out += `<i class="${labels[d] ? 'is-card' : ''}">${labels[d] ?? ''}</i>`;
          }
        }
        return out;
      })()}</div><div class="dz-compass-needle"></div></div>

      <div class="dz-hud-top">
        <div class="dz-hud-topleft">
          <div class="dz-radar-wrap" aria-hidden="true">
            <canvas class="dz-radar" width="144" height="144" data-ref="radarCanvas"></canvas>
          </div>
          <div class="dz-hud-panel dz-wave-strip">
            <span class="dz-wave-num" data-ref="waveNum">WAVE 01</span>
            <span class="dz-wave-sep">|</span>
            <span class="dz-enemies-left dz-mono" data-ref="enemiesLeft">HOSTILES: 0</span>
            <button type="button" class="dz-btn dz-btn--amber dz-btn--sm dz-hidden" data-ui-interactive="true" data-ref="skipPrepBtn">SKIP PREP</button>
          </div>
          <div class="dz-hud-panel dz-objective-box dz-hidden" data-ref="objectiveBox">
            <div class="dz-objective-diamond"></div>
            <div class="dz-objective-label" data-ref="objectiveTitle">MISSION OBJECTIVE</div>
            <div class="dz-objective-text" data-ref="objectiveText"></div>
          </div>
        </div>

        <div class="dz-hud-topcenter">
          <div class="dz-boss-bar dz-hidden" data-ref="bossBar">
            <div class="dz-boss-header">
              <span data-ref="bossName">APEX THREAT</span>
              <span class="dz-mono" data-ref="bossHpText">1000 / 1000</span>
            </div>
            <div class="dz-boss-track"><div class="dz-boss-fill" data-ref="bossFill" style="width:100%"></div></div>
          </div>
          <div class="dz-wave-banner dz-hidden" data-ref="waveBanner">
            <div class="dz-wave-banner-title" data-ref="waveBannerTitle">WAVE 01</div>
            <div class="dz-wave-banner-sub" data-ref="waveBannerSub">HOSTILES INBOUND</div>
          </div>
        </div>

        <div class="dz-hud-topright">
          <div class="dz-telemetry-cluster">
            <div class="dz-stat-pill">
              <span class="dz-stat-pill-label">TIME</span>
              <span class="dz-stat-pill-val" data-ref="timerVal">00:00</span>
            </div>
            <div class="dz-stat-pill">
              <span class="dz-stat-pill-label">SCORE</span>
              <span class="dz-stat-pill-val" data-ref="scoreVal">0</span>
            </div>
            <div class="dz-stat-pill">
              <span class="dz-stat-pill-label">KILLS</span>
              <span class="dz-stat-pill-val" data-ref="killsVal">0</span>
            </div>
            <div class="dz-stat-pill">
              <span class="dz-stat-pill-label">CREDITS</span>
              <span class="dz-stat-pill-val" style="color:var(--dz-amber-bright)" data-ref="creditsVal">₵0</span>
            </div>
          </div>
          <button type="button" class="dz-hud-btn" data-ui-interactive="true" data-ref="pauseBtn" aria-label="Pause Game">II</button>
        </div>
      </div>

      <div class="dz-crosshair" data-ref="crosshair">
        <div class="dz-ch-dot"></div>
        <div class="dz-ch-tick dz-ch-tick--top"></div>
        <div class="dz-ch-tick dz-ch-tick--bottom"></div>
        <div class="dz-ch-tick dz-ch-tick--left"></div>
        <div class="dz-ch-tick dz-ch-tick--right"></div>
      </div>
      <div class="dz-hitmarker" data-ref="hitmarker"></div>

      <div class="dz-center-prompts">
        <div class="dz-interact-prompt dz-hidden" data-ref="interactPrompt">
          <span class="dz-keycap">E</span>
          <span data-ref="interactText">INTERACT</span>
        </div>
      </div>

      <div class="dz-hud-bottomleft" data-ref="vitalsBox">
        <div class="dz-zoom-badge dz-hidden" data-ref="zoomBadge">AIM 1.0x</div>
        <div class="dz-vital-row">
          <div class="dz-vital-meta">
            <span style="color:var(--dz-amber)">&#9962; ARMOR</span>
            <span class="dz-mono" data-ref="armorVal">50</span>
          </div>
          <div class="dz-bar-track dz-bar-track--thin">
            <div class="dz-bar-fill dz-bar-fill--armor" data-ref="armorFill" style="width:50%"></div>
          </div>
        </div>
        <div class="dz-vital-row">
          <div class="dz-vital-meta">
            <span style="color:var(--dz-crimson-bright)">&#10010; VITALS</span>
            <span class="dz-mono" data-ref="hpVal">100 / 100</span>
          </div>
          <div class="dz-bar-track">
            <div class="dz-bar-fill dz-bar-fill--hp" data-ref="hpFill" style="width:100%"></div>
          </div>
        </div>
        <div class="dz-bar-track dz-bar-track--thin" style="height:4px">
          <div class="dz-bar-fill dz-bar-fill--stamina" data-ref="staminaFill" style="width:100%"></div>
        </div>
      </div>

      <div class="dz-hud-bottomright">
        <div class="dz-ammo-panel">
          <div class="dz-weapon-header">
            <span class="dz-weapon-name" data-ref="weaponName">M9 TACTICAL</span>
            <span style="color:var(--dz-text);display:inline-flex" data-ref="weaponIcon"></span>
          </div>
          <div class="dz-ammo-readout">
            <span class="dz-ammo-mag" data-ref="ammoMag">15</span>
            <span class="dz-ammo-reserve" data-ref="ammoReserve">/ ∞</span>
          </div>
          <div class="dz-reload-track dz-hidden" data-ref="reloadWrap">
            <div class="dz-reload-fill" data-ref="reloadFill" style="width:0%"></div>
          </div>
        </div>
        <div class="dz-weapon-strip" data-ref="weaponStrip"></div>
      </div>
    `;

    const q = <T extends HTMLElement>(ref: string): T =>
      hud.querySelector(`[data-ref="${ref}"]`) as T;

    const weaponStrip = q<HTMLDivElement>('weaponStrip');
    const weaponSlotBtns = new Map<WeaponId, HTMLButtonElement>();
    const shortLabels: Record<WeaponId, string> = {
      pistol: 'PSTL',
      rifle: 'RIFL',
      shotgun: 'SHGN',
      sniper: 'SNPR',
      heavy: 'HVY',
    };

    ALL_WEAPON_IDS.forEach((wid, idx) => {
      const slot = idx + 1;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dz-weapon-slot';
      btn.dataset.uiInteractive = 'true';
      btn.innerHTML = `<span style="color:var(--dz-amber-bright)">${slot}</span><span>${shortLabels[wid]}</span>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onUIClick?.();
        this.mobileInput.triggerVirtualWeaponSlot(slot);
      });
      weaponStrip.appendChild(btn);
      weaponSlotBtns.set(wid, btn);
    });

    const skipPrepBtn = q<HTMLButtonElement>('skipPrepBtn');
    skipPrepBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUIClick?.();
      this.callbacks.onSkipPrep();
    });

    const pauseBtn = q<HTMLButtonElement>('pauseBtn');
    pauseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUIClick?.();
      this.callbacks.onPauseToggle();
    });

    this.hudRefs = {
      damageVignette: q('damageVignette'),
      hitArcWrap: q('hitArcWrap'),
      sniperScope: q('sniperScope'),
      crosshair: q('crosshair'),
      hitmarker: q('hitmarker'),
      waveNum: q('waveNum'),
      enemiesLeft: q('enemiesLeft'),
      skipPrepBtn,
      objectiveBox: q('objectiveBox'),
      objectiveTitle: q('objectiveTitle'),
      objectiveText: q('objectiveText'),
      bossBar: q('bossBar'),
      bossName: q('bossName'),
      bossHpText: q('bossHpText'),
      bossFill: q('bossFill'),
      waveBanner: q('waveBanner'),
      waveBannerTitle: q('waveBannerTitle'),
      waveBannerSub: q('waveBannerSub'),
      timerVal: q('timerVal'),
      scoreVal: q('scoreVal'),
      killsVal: q('killsVal'),
      creditsVal: q('creditsVal'),
      pauseBtn,
      interactPrompt: q('interactPrompt'),
      interactText: q('interactText'),
      vitalsBox: q('vitalsBox'),
      armorVal: q('armorVal'),
      armorFill: q('armorFill'),
      compassStrip: q('compassStrip'),
      radarCanvas: q('radarCanvas'),
      zoomBadge: q('zoomBadge'),
      hpVal: q('hpVal'),
      hpFill: q('hpFill'),
      staminaFill: q('staminaFill'),
      weaponIcon: q('weaponIcon'),
      weaponName: q('weaponName'),
      ammoMag: q('ammoMag'),
      ammoReserve: q('ammoReserve'),
      reloadWrap: q('reloadWrap'),
      reloadFill: q('reloadFill'),
      weaponStrip,
      weaponSlotBtns,
    };

    return hud;
  }

  // ==========================================================================
  // MOBILE MULTI-TOUCH CONTROLS
  // ==========================================================================

  private buildMobileControls(): HTMLDivElement {
    const container = document.createElement('div');
    container.className = 'dz-mobile-controls dz-hidden';
    container.innerHTML = `
      <div class="dz-touch-look-pad dz-touch-zone" data-ui-interactive="true" data-ref="lookPad"></div>
      <div class="dz-joystick-zone dz-touch-zone" data-ui-interactive="true" data-ref="joystickZone">
        <div class="dz-joystick-base">
          <div class="dz-joystick-knob" data-ref="joystickKnob"></div>
        </div>
      </div>
      <div class="dz-touch-cluster">
        <button type="button" class="dz-touch-btn dz-touch-btn--fire" data-ui-interactive="true" data-ref="fireBtn">FIRE</button>
        <button type="button" class="dz-touch-btn dz-touch-btn--aim" data-ui-interactive="true" data-ref="aimBtn">AIM</button>
        <button type="button" class="dz-touch-btn dz-touch-btn--reload" data-ui-interactive="true" data-ref="reloadBtn">RLD</button>
        <button type="button" class="dz-touch-btn dz-touch-btn--sprint" data-ui-interactive="true" data-ref="sprintBtn">RUN</button>
        <button type="button" class="dz-touch-btn dz-touch-btn--jump" data-ui-interactive="true" data-ref="jumpBtn">JMP</button>
        <button type="button" class="dz-touch-btn dz-touch-btn--interact dz-hidden" data-ui-interactive="true" data-ref="interactBtn">USE</button>
      </div>
    `;

    const q = <T extends HTMLElement>(ref: string): T =>
      container.querySelector(`[data-ref="${ref}"]`) as T;

    this.mobileRefs = {
      joystickZone: q('joystickZone'),
      joystickKnob: q('joystickKnob'),
      lookPad: q('lookPad'),
      fireBtn: q('fireBtn'),
      aimBtn: q('aimBtn'),
      reloadBtn: q('reloadBtn'),
      sprintBtn: q('sprintBtn'),
      jumpBtn: q('jumpBtn'),
      interactBtn: q('interactBtn'),
    };

    this.wireMobileTouchEvents();
    return container;
  }

  private wireMobileTouchEvents(): void {
    const {
      joystickZone,
      joystickKnob,
      lookPad,
      fireBtn,
      aimBtn,
      reloadBtn,
      sprintBtn,
      jumpBtn,
      interactBtn,
    } = this.mobileRefs;

    // 1. Left Virtual Movement Joystick (multi-touch identifier safe)
    const maxRadius = 42;
    const updateJoystick = (clientX: number, clientY: number) => {
      const dx = clientX - this.joystickCenterX;
      const dy = clientY - this.joystickCenterY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(maxRadius, dist);
      const angle = Math.atan2(dy, dx);
      const kx = Math.cos(angle) * clamped;
      const ky = Math.sin(angle) * clamped;
      joystickKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
      // Forward axis: pushing thumb UP (-dy) = +1 forward
      this.mobileInput.setVirtualMove(kx / maxRadius, -ky / maxRadius);
    };

    const resetJoystick = () => {
      this.joystickTouchId = null;
      joystickKnob.style.transform = 'translate(0px, 0px)';
      this.mobileInput.setVirtualMove(0, 0);
    };

    joystickZone.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        if (this.joystickTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        this.joystickTouchId = t.identifier;
        const rect = joystickZone.getBoundingClientRect();
        this.joystickCenterX = rect.left + rect.width * 0.5;
        this.joystickCenterY = rect.top + rect.height * 0.5;
        updateJoystick(t.clientX, t.clientY);
      },
      { passive: false },
    );

    joystickZone.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t && t.identifier === this.joystickTouchId) {
            updateJoystick(t.clientX, t.clientY);
            break;
          }
        }
      },
      { passive: false },
    );

    const onJoyEnd = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i]?.identifier === this.joystickTouchId) {
          resetJoystick();
          break;
        }
      }
    };
    joystickZone.addEventListener('touchend', onJoyEnd);
    joystickZone.addEventListener('touchcancel', onJoyEnd);

    // 2. Right-Half Camera Touch Look Pad
    lookPad.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        if (this.lookTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        this.lookTouchId = t.identifier;
        this.lastLookX = t.clientX;
        this.lastLookY = t.clientY;
      },
      { passive: false },
    );

    lookPad.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t && t.identifier === this.lookTouchId) {
            const dx = (t.clientX - this.lastLookX) * 1.65;
            const dy = (t.clientY - this.lastLookY) * 1.65;
            this.lastLookX = t.clientX;
            this.lastLookY = t.clientY;
            this.mobileInput.addLookDelta(dx, dy);
            break;
          }
        }
      },
      { passive: false },
    );

    const onLookEnd = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i]?.identifier === this.lookTouchId) {
          this.lookTouchId = null;
          break;
        }
      }
    };
    lookPad.addEventListener('touchend', onLookEnd);
    lookPad.addEventListener('touchcancel', onLookEnd);

    // 3. Dedicated Fire Button (supports simultaneous touch drag aim while holding fire!)
    let lastFireX = 0;
    let lastFireY = 0;
    fireBtn.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        const t = e.changedTouches[0];
        if (!t) return;
        this.fireTouchId = t.identifier;
        lastFireX = t.clientX;
        lastFireY = t.clientY;
        fireBtn.classList.add('is-pressed');
        this.mobileInput.setVirtualFire(true);
      },
      { passive: false },
    );
    fireBtn.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t && t.identifier === this.fireTouchId) {
            const dx = (t.clientX - lastFireX) * 1.35;
            const dy = (t.clientY - lastFireY) * 1.35;
            lastFireX = t.clientX;
            lastFireY = t.clientY;
            this.mobileInput.addLookDelta(dx, dy);
          }
        }
      },
      { passive: false },
    );
    const releaseFire = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i]?.identifier === this.fireTouchId) {
          this.fireTouchId = null;
          fireBtn.classList.remove('is-pressed');
          this.mobileInput.setVirtualFire(false);
        }
      }
    };
    fireBtn.addEventListener('touchend', releaseFire);
    fireBtn.addEventListener('touchcancel', releaseFire);

    // Also allow mouse testing when Mobile Controls = ON on desktop
    fireBtn.addEventListener('mousedown', (e) => {
      e.stopPropagation();
      fireBtn.classList.add('is-pressed');
      this.mobileInput.setVirtualFire(true);
    });
    window.addEventListener('mouseup', () => {
      if (fireBtn.classList.contains('is-pressed') && this.fireTouchId === null) {
        fireBtn.classList.remove('is-pressed');
        this.mobileInput.setVirtualFire(false);
      }
    });

    // 4. Tactical Action Buttons (ADS, Reload, Sprint, Jump, Interact)
    const bindTap = (btn: HTMLButtonElement, fn: () => void) => {
      const handler = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
      };
      btn.addEventListener('touchstart', handler, { passive: false });
      btn.addEventListener('click', handler);
    };

    bindTap(aimBtn, () => {
      const active = this.mobileInput.toggleVirtualAim();
      aimBtn.classList.toggle('is-toggled', active);
    });
    bindTap(reloadBtn, () => this.mobileInput.triggerVirtualReload());
    bindTap(sprintBtn, () => {
      const active = this.mobileInput.toggleVirtualSprint();
      sprintBtn.classList.toggle('is-toggled', active);
    });
    bindTap(jumpBtn, () => this.mobileInput.triggerVirtualJump());
    bindTap(interactBtn, () => this.mobileInput.triggerVirtualInteract());
  }

  private syncMobileControlsVisibility(): void {
    const mode = this.provider.getSaveData().settings.mobileControls;
    const shouldShow =
      this.currentScreen === 'hud' &&
      (mode === 'on' || (mode === 'auto' && this.provider.isTouchCapable()));
    this.mobileControlsEl.classList.toggle('dz-hidden', !shouldShow);
    if (!shouldShow) {
      this.joystickTouchId = null;
      this.lookTouchId = null;
      this.fireTouchId = null;
      this.mobileRefs.aimBtn.classList.remove('is-toggled');
      this.mobileRefs.sprintBtn.classList.remove('is-toggled');
      this.mobileRefs.fireBtn.classList.remove('is-pressed');
    }
  }

  // ==========================================================================
  // MAIN MENU & ALL 8 WORKING NAVIGATION VIEWS
  // ==========================================================================

  private renderMenuShell(): void {
    const save = this.provider.getSaveData();
    const xp = this.provider.getXpProgress();
    const rankTitle = this.provider.getRankTitle();
    const selectedMode = this.provider.getSelectedMode();
    const selectedMission = this.provider.getSelectedCampaignMission();

    const modeBadge =
      selectedMode === 'survival'
        ? 'SURVIVAL // ENDLESS'
        : selectedMode === 'campaign'
          ? `CAMPAIGN // M-${String(selectedMission).padStart(2, '0')}`
          : 'BOSS RUSH // GAUNTLET';

    const isMuted = Boolean(save.settings.muted);

    const ICON: Record<string, string> = {
      home: '<path d="M7 4l13 8-13 8z" fill="currentColor"/>',
      modes: '<path d="M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5" fill="none" stroke="currentColor" stroke-width="2"/>',
      weapons: '<path d="M2 11h14l2-3h4v4h-4l-1 2h-3l-1 5h-3l1-5H2z" fill="currentColor"/>',
      upgrades: '<path d="M12 3l8 8h-5v6H9v-6H4zM6 20h12" fill="none" stroke="currentColor" stroke-width="2"/>',
      missions: '<path d="M12 21s-6-6-6-11a6 6 0 0112 0c0 5-6 11-6 11z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="10" r="2" fill="currentColor"/>',
      stats: '<path d="M4 20V10h4v10zM10 20V4h4v16zM16 20v-8h4v8z" fill="currentColor"/>',
      settings: '<circle cx="12" cy="12" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3" stroke="currentColor" stroke-width="2"/>',
    };
    const tab = (id: MenuSubPanel, label: string): string =>
      `<button type="button" class="dz-tabbar-item ${this.activeSubPanel === id || (id === 'modes' && this.activeSubPanel === 'campaign') ? 'is-active' : ''}" data-panel="${id}">
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">${ICON[id]}</svg><span>${label}</span></button>`;
    const nextMission = this.provider.getCampaignMissions().find((m) => m.id === selectedMission);
    const equipped = this.provider.getWeaponsInfo().find((w) => w.equipped);
    const unclaimed = save.dailyMissions.filter((m) => m.completed && !m.claimed).length;

    this.menuShellEl.classList.toggle('is-home', this.activeSubPanel === 'home');
    this.menuShellEl.innerHTML = `
      <div class="dz-menu-topbar">
        <div class="dz-profile-strip">
          <svg class="dz-rank-shield" viewBox="0 0 48 52" width="44" height="48" aria-hidden="true"><path d="M24 2l20 8v18c0 11-9 19-20 22C13 47 4 39 4 28V10z" fill="none" stroke="#E8ECEE" stroke-width="3"/><path d="M14 20l10-6 10 6M14 28l10-6 10 6" fill="none" stroke="#E8ECEE" stroke-width="3"/></svg>
          <div class="dz-rank-badge">
            <span class="dz-rank-lvl">LVL ${save.level}</span>
            <span class="dz-rank-title">${escapeHtml(rankTitle)}</span>
            <div class="dz-xp-mini-track"><div class="dz-xp-mini-fill" style="width:${(Math.max(0, Math.min(1, xp.ratio)) * 100).toFixed(1)}%"></div></div>
            <span class="dz-mono dz-xp-text">${xp.currentLevelXp.toLocaleString()} / ${xp.nextLevelXp.toLocaleString()} XP</span>
          </div>
        </div>
        <nav class="dz-tabbar" aria-label="Main Menu">
          <button type="button" class="dz-tabbar-item ${this.activeSubPanel === 'home' ? 'is-active' : ''}" data-action="close-subpanel">
            <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">${ICON.home}</svg><span>PLAY</span></button>
          ${tab('modes', 'MODES')}${tab('weapons', 'WEAPONS')}${tab('upgrades', 'UPGRADES')}${tab('missions', 'MISSIONS')}${tab('stats', 'STATS')}${tab('settings', 'SETTINGS')}
        </nav>
        <div class="dz-topbar-right">
          <div class="dz-currency-pill dz-mono" title="Survival Credits"><span class="dz-coin">₵</span><span>${save.credits.toLocaleString()}</span></div>
          <button type="button" class="dz-btn dz-btn--sm ${isMuted ? '' : 'dz-btn--amber'}" data-action="toggle-mute">${isMuted ? 'MUTED' : 'SOUND: ON'}</button>
        </div>
      </div>

      <div class="dz-menu-main" data-scrollable="true">
        ${this.renderMenuRightColumn(nextMission?.title ?? '', equipped?.name ?? '', unclaimed, modeBadge)}
      </div>

      <div class="dz-menu-footer">
        <span>${escapeHtml(modeBadge)}</span>
        <div style="display:flex;gap:16px">
          <button type="button" class="dz-link-btn" data-action="replay-intro">REPLAY INTRO</button>
          <button type="button" class="dz-link-btn" data-panel="credits">CREDITS</button>
        </div>
      </div>
    `;

    this.bindMenuShellEvents();
  }

  private renderMenuRightColumn(
    nextMissionTitle = '',
    weaponName = '',
    unclaimedDaily = 0,
    modeBadge = '',
  ): string {
    if (this.activeSubPanel === 'home') {
      return `
        <div class="dz-home-stage">
          <button type="button" class="dz-play-btn" data-action="play-now">
            <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true"><path d="M6 3l15 9-15 9z" fill="currentColor"/></svg>
            <span>PLAY</span>
            <small>${escapeHtml(modeBadge)}</small>
          </button>
          <div class="dz-home-cards">
            <button type="button" class="dz-home-card" data-panel="missions">
              ${unclaimedDaily > 0 ? '<i class="dz-card-dot"></i>' : ''}
              <div class="dz-home-card-art" style="background-image:url(./ui/home_daily.png)"></div>
              <div class="dz-home-card-label">DAILY REWARD</div>
            </button>
            <button type="button" class="dz-home-card" data-panel="modes">
              <div class="dz-home-card-art" style="background-image:url(./ui/home_mission.png)"></div>
              <div class="dz-home-card-label"><small>NEXT MISSION</small>${escapeHtml(nextMissionTitle.toUpperCase())}</div>
            </button>
            <button type="button" class="dz-home-card" data-panel="weapons">
              <div class="dz-home-card-art" style="background-image:url(./ui/home_armory.png)"></div>
              <div class="dz-home-card-label">ARMORY<small>${escapeHtml(weaponName.toUpperCase())}</small></div>
            </button>
          </div>
        </div>
      `;
    }

    if (this.activeSubPanel === 'modes') return this.renderModesScreen();
    if (this.activeSubPanel === 'campaign') return this.renderCampaignScreen();
    if (this.activeSubPanel === 'weapons') return this.renderWeaponsSubPanel();
    if (this.activeSubPanel === 'upgrades') return this.renderUpgradesSubPanel();
    if (this.activeSubPanel === 'missions') return this.renderMissionsSubPanel();
    if (this.activeSubPanel === 'stats') return this.renderStatsSubPanel();
    if (this.activeSubPanel === 'credits') return this.renderCreditsSubPanel();
    if (this.activeSubPanel === 'settings') {
      return `${this.screenHeader('SETTINGS')}${this.renderSettingsControls()}${this.backButton('home')}`;
    }

    const titles: Record<Exclude<MenuSubPanel, 'home' | 'modes' | 'campaign'>, string> = {
      weapons: 'ARMORY // WEAPON UNLOCKS & UPGRADES',
      upgrades: 'OPERATOR // SUIT MODULES & SKINS',
      missions: 'DIRECTIVES // CAMPAIGN, DAILY & ACHIEVEMENTS',
      stats: 'SERVICE RECORD // PERSONAL TELEMETRY',
      settings: 'SYSTEM SETTINGS // AUDIO, GRAPHICS & CONTROLS',
      credits: 'CREDITS & OPEN-SOURCE LICENSES',
    };

    let bodyHtml = '';
    switch (this.activeSubPanel) {
      case 'weapons':
        bodyHtml = this.renderWeaponsSubPanel();
        break;
      case 'upgrades':
        bodyHtml = this.renderUpgradesSubPanel();
        break;
      case 'missions':
        bodyHtml = this.renderMissionsSubPanel();
        break;
      case 'stats':
        bodyHtml = this.renderStatsSubPanel();
        break;
      case 'settings':
        bodyHtml = this.renderSettingsControls();
        break;
      case 'credits':
        bodyHtml = this.renderCreditsSubPanel();
        break;
    }

    return `
      <section class="dz-subpanel" aria-label="${titles[this.activeSubPanel as keyof typeof titles]}">
        <header class="dz-subpanel-header">
          <h2 class="dz-subpanel-title">${titles[this.activeSubPanel as keyof typeof titles]}</h2>
          <button type="button" class="dz-btn dz-btn--sm" data-action="close-subpanel">CLOSE [ESC]</button>
        </header>
        <div class="dz-subpanel-body" data-scrollable="true">
          ${bodyHtml}
        </div>
      </section>
    `;
  }

  private screenHeader(title: string, right = ''): string {
    return `<div class="dz-screen-head"><span class="dz-screen-line"></span><h2>${escapeHtml(title)}</h2><span class="dz-screen-line"></span><em>${right}</em></div>`;
  }

  private backButton(target: MenuSubPanel): string {
    return `<button type="button" class="dz-back-btn" data-goto="${target}">&#9664; BACK</button>`;
  }

  private renderModesScreen(): string {
    const save = this.provider.getSaveData();
    const selectedMode = this.provider.getSelectedMode();
    const card = (
      mode: 'survival' | 'campaign' | 'boss_rush',
      cls: string,
      title: string,
      line1: string,
      line2: string,
      icon: string,
      action: string,
    ): string => `
      <button type="button" class="dz-mode-card dz-mode-card--${cls} ${selectedMode === mode ? 'is-selected' : ''}" ${action}>
        <div class="dz-mode-art" style="background-image:url(./ui/mode_${cls}.png)"></div>
        <div class="dz-mode-emblem">${icon}</div>
        <h3>${title}</h3><i class="dz-mode-rule"></i>
        <p>${line1}<br>${line2}</p>
      </button>`;
    const inf = '<svg viewBox="0 0 24 24" width="38" height="38"><path d="M7 8c-3 0-4 2-4 4s1 4 4 4c4 0 6-8 10-8 3 0 4 2 4 4s-1 4-4 4c-4 0-6-8-10-8" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>';
    const compass = '<svg viewBox="0 0 24 24" width="38" height="38"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 8l-2 6-6 2 2-6z" fill="currentColor"/></svg>';
    const skull = '<svg viewBox="0 0 24 24" width="38" height="38"><path d="M12 3a8 8 0 00-5 14v3h3v-2h4v2h3v-3a8 8 0 00-5-14zM9 11a1.6 1.6 0 110 3.2A1.6 1.6 0 019 11zm6 0a1.6 1.6 0 110 3.2A1.6 1.6 0 0115 11z" fill="currentColor"/></svg>';
    return `
      ${this.screenHeader('GAME MODES')}
      <div class="dz-mode-grid">
        ${card('survival', 'survival', 'SURVIVAL', 'ENDLESS WAVES.', `BEST: WAVE ${save.bestSurvivalWave}`, inf, 'data-launch-mode="survival"')}
        ${card('campaign', 'campaign', 'CAMPAIGN', '10 MISSIONS.', `${save.completedCampaignMissions.length} / 10 COMPLETED`, compass, 'data-goto="campaign"')}
        ${card('boss_rush', 'boss', 'BOSS RUSH', '4 BOSSES.', `BEST: ${save.bestBossRushCleared} / 4`, skull, 'data-launch-mode="boss_rush"')}
      </div>
      ${this.backButton('home')}
    `;
  }

  private renderCampaignScreen(): string {
    const missions = this.provider.getCampaignMissions();
    const cards = missions
      .map((m) => {
        const num = String(m.id).padStart(2, '0');
        const lock = m.unlocked
          ? ''
          : '<svg class="dz-lock" viewBox="0 0 24 24" width="48" height="48"><rect x="5" y="11" width="14" height="10" rx="1.5" fill="#cfd6da"/><path d="M8 11V8a4 4 0 018 0v3" fill="none" stroke="#cfd6da" stroke-width="2.5"/></svg>';
        const done = m.completed ? '<span class="dz-camp-done">&#10003;</span>' : '';
        return `
          <button type="button" class="dz-camp-card ${m.unlocked ? 'is-open' : 'is-locked'} ${m.completed ? 'is-done' : ''}" ${m.unlocked ? `data-launch-campaign="${m.id}"` : 'disabled'} title="${escapeHtml(m.objectiveSummary)}">
            <div class="dz-camp-art" style="background-image:url(./ui/camp_${num}.png)"></div>
            <div class="dz-camp-head"><b>${num}</b><span>${escapeHtml(m.title.toUpperCase())}</span></div>
            <div class="dz-camp-foot">
              <span class="dz-camp-obj">${escapeHtml(m.objectiveSummary)}</span>
              <span class="dz-camp-rew dz-mono">+₵${m.rewardCredits} • +${m.rewardXp} XP</span>
            </div>
            ${lock}${done}
          </button>`;
      })
      .join('');
    return `
      ${this.screenHeader('CAMPAIGN', `${missions.length} MISSIONS`)}
      <div class="dz-camp-grid">${cards}</div>
      ${this.backButton('modes')}
    `;
  }

  private renderModesSubPanel(): string {
    const save = this.provider.getSaveData();
    const selectedMode = this.provider.getSelectedMode();
    const missions = this.provider.getCampaignMissions();

    const missionCards = missions
      .map((m) => {
        const statusBadge = m.completed
          ? `<span class="dz-tag dz-tag--emerald">CLEARED</span>`
          : m.unlocked
            ? `<span class="dz-tag dz-tag--amber">UNLOCKED</span>`
            : `<span class="dz-tag">LOCKED</span>`;
        return `
          <div class="dz-mission-card ${m.unlocked ? '' : 'is-locked'} ${m.completed ? 'is-completed' : ''}">
            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                <span class="dz-mono" style="font-size:0.72rem;color:var(--dz-crimson-bright);font-weight:800">${escapeHtml(m.code)}</span>
                ${statusBadge}
              </div>
              <div class="dz-card-title" style="margin-top:6px;font-size:0.84rem">${escapeHtml(m.title)}</div>
              <div class="dz-card-desc" style="margin-top:4px;font-size:0.75rem">${escapeHtml(m.objectiveSummary)}</div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px">
              <span class="dz-mono" style="font-size:0.73rem;color:var(--dz-amber-bright)">+₵${m.rewardCredits} • +${m.rewardXp} XP</span>
              <button type="button" class="dz-btn dz-btn--primary dz-btn--sm" data-launch-campaign="${m.id}" ${m.unlocked ? '' : 'disabled'}>
                DEPLOY
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="dz-grid-3">
        <div class="dz-card ${selectedMode === 'survival' ? 'is-selected' : ''}">
          <div>
            <span class="dz-tag dz-tag--crimson">ENDLESS WAVES</span>
            <h3 class="dz-card-title" style="margin-top:8px">SURVIVAL</h3>
            <p class="dz-card-desc" style="margin-top:6px">
              Hold Quarantine Sector 07 against endless escalating undead waves, mini-bosses on Wave 5, and Subject Zero on Wave 10+.
            </p>
          </div>
          <div>
            <div class="dz-mono" style="font-size:0.74rem;color:var(--dz-text-muted);margin-bottom:10px">
              RECORD: WAVE ${save.bestSurvivalWave} • ${save.bestSurvivalScore.toLocaleString()} PTS
            </div>
            <button type="button" class="dz-btn dz-btn--primary" style="width:100%" data-launch-mode="survival">
              LAUNCH SURVIVAL
            </button>
          </div>
        </div>

        <div class="dz-card ${selectedMode === 'campaign' ? 'is-selected' : ''}">
          <div>
            <span class="dz-tag dz-tag--amber">10 OPERATIONS</span>
            <h3 class="dz-card-title" style="margin-top:8px">CAMPAIGN</h3>
            <p class="dz-card-desc" style="margin-top:6px">
              10 handcrafted tactical missions featuring supply recovery, generator defense, bio-nest purges, radio uplinks, and boss finales.
            </p>
          </div>
          <div>
            <div class="dz-mono" style="font-size:0.74rem;color:var(--dz-text-muted);margin-bottom:10px">
              PROGRESS: ${save.completedCampaignMissions.length} / 10 COMPLETED
            </div>
            <button type="button" class="dz-btn dz-btn--amber" style="width:100%" data-launch-mode="campaign">
              DEPLOY NEXT MISSION
            </button>
          </div>
        </div>

        <div class="dz-card ${selectedMode === 'boss_rush' ? 'is-selected' : ''}">
          <div>
            <span class="dz-tag dz-tag--cyan">APEX GAUNTLET</span>
            <h3 class="dz-card-title" style="margin-top:8px">BOSS RUSH</h3>
            <p class="dz-card-desc" style="margin-top:6px">
              Confront Warden, Colossus, Matriarch, and Subject Zero back-to-back with rationed supply drops between encounters.
            </p>
          </div>
          <div>
            <div class="dz-mono" style="font-size:0.74rem;color:var(--dz-text-muted);margin-bottom:10px">
              BEST CLEARED: ${save.bestBossRushCleared} / 4 BOSSES
            </div>
            <button type="button" class="dz-btn dz-btn--primary" style="width:100%" data-launch-mode="boss_rush">
              LAUNCH BOSS RUSH
            </button>
          </div>
        </div>
      </div>

      <div style="margin-top:6px">
        <div style="font-size:0.8rem;font-weight:800;letter-spacing:0.14em;color:var(--dz-text-muted);margin-bottom:10px">
          CAMPAIGN OPERATIONS (SELECT ANY UNLOCKED MISSION)
        </div>
        <div class="dz-mission-list">${missionCards}</div>
      </div>
    `;
  }

  private renderWeaponsSubPanel(): string {
    const save = this.provider.getSaveData();
    const weapons = this.provider.getWeaponsInfo();
    const active = weapons.find((w) => w.id === this.inspectedWeapon) ?? weapons[0];
    if (!active) return '';

    const tabsHtml = weapons
      .map((w) => {
        const badge = w.equipped
          ? `<span class="dz-tag dz-tag--emerald">EQUIPPED</span>`
          : w.unlocked
            ? `<span class="dz-tag">OWNED</span>`
            : `<span class="dz-tag dz-tag--amber">₵${w.unlockCost}</span>`;
        return `
          <button type="button" class="dz-weapon-tab ${w.id === active.id ? 'is-active' : ''}" data-inspect-weapon="${w.id}">
            <div>
              <div style="font-size:0.8rem;font-weight:800;letter-spacing:0.08em">${escapeHtml(w.name)}</div>
              <div style="font-size:0.68rem;color:var(--dz-text-muted)">${escapeHtml(w.category)}</div>
            </div>
            ${badge}
          </button>
        `;
      })
      .join('');

    const primaryActionBtn = !active.unlocked
      ? `<button type="button" class="dz-btn dz-btn--amber" data-unlock-weapon="${active.id}" ${save.credits < active.unlockCost ? 'disabled' : ''}>
          UNLOCK WEAPON (₵${active.unlockCost.toLocaleString()})
         </button>`
      : active.equipped
        ? `<button type="button" class="dz-btn dz-btn--emerald" disabled>PRIMARY LOADOUT EQUIPPED</button>`
        : `<button type="button" class="dz-btn dz-btn--primary" data-equip-weapon="${active.id}">EQUIP STARTING LOADOUT</button>`;

    const upgradesHtml = ALL_UPGRADE_STATS.map((stat) => {
      const lvl = active.upgradeLevels[stat] ?? 0;
      const maxLvl = active.maxUpgradeLevel;
      const cost = active.upgradeCosts[stat];
      const pips = Array.from({ length: maxLvl }, (_, i) =>
        `<span class="dz-pip ${i < lvl ? 'is-filled' : ''}"></span>`,
      ).join('');
      const canBuy = active.unlocked && cost !== null && save.credits >= cost && lvl < maxLvl;

      return `
        <div class="dz-setting-row" style="padding:10px 13px">
          <div>
            <div style="font-size:0.78rem;font-weight:800;letter-spacing:0.08em">${UPGRADE_LABELS[stat]}</div>
            <div class="dz-pip-row" style="margin-top:5px">${pips}</div>
          </div>
          ${
            lvl >= maxLvl || cost === null
              ? `<span class="dz-tag dz-tag--emerald">MAX TIER</span>`
              : `<button type="button" class="dz-btn dz-btn--sm ${canBuy ? 'dz-btn--amber' : ''}" data-upgrade-weapon="${active.id}" data-upgrade-stat="${stat}" ${canBuy ? '' : 'disabled'}>
                  UPGRADE (₵${cost})
                 </button>`
          }
        </div>
      `;
    }).join('');

    const ring = (label: string, val: string, bar: number, icon: string): string => `
      <div class="dz-wp-stat">
        <div class="dz-ring" style="--p:${Math.max(0, Math.min(100, bar))}"><svg viewBox="0 0 24 24" width="30" height="30">${icon}</svg></div>
        <div><span>${label}</span><b class="dz-mono">${escapeHtml(val)}</b></div>
      </div>`;
    const cardsHtml = weapons
      .map(
        (w) => `
        <button type="button" class="dz-wp-card ${w.id === active.id ? 'is-active' : ''}" data-inspect-weapon="${w.id}">
          ${w.equipped ? '<i class="dz-wp-check">&#10003;</i>' : ''}
          <div class="dz-wp-card-art"><img class="dz-wp-thumb" src="./ui/gun_${w.id}.png" alt="${escapeHtml(w.name)}" /></div>
          <span class="dz-wp-card-name">${escapeHtml(w.name)}</span>
          <span class="dz-wp-card-price">${w.unlocked ? (w.equipped ? 'EQUIPPED' : 'OWNED') : `<span class="dz-coin">₵</span> ${w.unlockCost.toLocaleString()}`}</span>
        </button>`,
      )
      .join('');
    return `
      ${this.screenHeader('WEAPONS', `<span class="dz-coin">₵</span> ${save.credits.toLocaleString()}`)}
      <div class="dz-wp-stage">
        <div class="dz-wp-show">
          <div class="dz-wp-hero-wrap">
            <img class="dz-wp-hero-img" src="./ui/gun_${active.id}.png" alt="${escapeHtml(active.name)}" />
          </div>
          <h3>${escapeHtml(active.name.toUpperCase())}</h3>
          <small>${escapeHtml(active.category)} • ${escapeHtml(active.description)}</small>
          <div class="dz-wp-action">${active.equipped ? '<span class="dz-equipped-tag">&#10003; EQUIPPED</span>' : primaryActionBtn}</div>
        </div>
        <div class="dz-wp-stats">
          ${ring('DAMAGE', active.damageLabel, active.damageBar, '<path d="M12 2l2.5 6 6.5.5-5 4.3 1.6 6.4L12 15.6 6.4 19.2 8 12.8 3 8.5 9.5 8z" fill="currentColor"/>')}
          ${ring('FIRE RATE', active.fireRateLabel, active.fireRateBar, '<path d="M7 20V8l2-3 2 3v12zM13 20V8l2-3 2 3v12z" fill="currentColor"/>')}
          ${ring('RELOAD', active.reloadLabel, active.reloadBar, '<path d="M20 12a8 8 0 11-3-6.2M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2.2"/>')}
          ${ring('MAGAZINE', `${active.magLabel} • ${active.headshotLabel}`, active.magBar, '<rect x="8" y="3" width="8" height="18" rx="1.5" fill="currentColor"/>')}
        </div>
      </div>
      <div class="dz-wp-row">${cardsHtml}</div>
      <details class="dz-wp-mods" open>
        <summary>WORKBENCH MODIFICATIONS (5 TIERS)</summary>
        <div class="dz-wp-mods-body">${upgradesHtml}</div>
      </details>
      ${this.backButton('home')}
    `;
  }

  private renderUpgradesSubPanel(): string {
    const save = this.provider.getSaveData();
    const suitItems = this.provider.getSuitUpgradesInfo();
    const skins = this.provider.getSkinsInfo();

    const SUIT_ART: Record<string, { img: string; cls: string; pos: string }> = {
      maxHealth: { img: 'suit_vest', cls: 'amber', pos: 'tl' },
      maxArmor: { img: 'suit_plate', cls: 'steel', pos: 'tr' },
      moveSpeed: { img: 'suit_legs', cls: 'amber', pos: 'bl' },
      healthRegen: { img: 'suit_regen', cls: 'red', pos: 'br' },
    };
    const suitCards = suitItems
      .map((u) => {
        const art = SUIT_ART[u.stat] ?? SUIT_ART.maxHealth;
        const pips = Array.from({ length: u.maxLevel }, (_, i) =>
          `<span class="dz-pip ${i < u.level ? 'is-filled' : ''}"></span>`,
        ).join('');
        const canBuy = u.cost !== null && save.credits >= u.cost && u.level < u.maxLevel;
        const action =
          u.level >= u.maxLevel || u.cost === null
            ? '<span class="dz-equipped-tag">MAXED</span>'
            : `<button type="button" class="dz-suit-buy" data-upgrade-suit="${u.stat}" ${canBuy ? '' : 'disabled'}><span class="dz-coin">₵</span> ${u.cost.toLocaleString()}</button>`;
        return `
          <div class="dz-suit-card dz-suit-card--${art.cls} dz-suit-${art.pos}">
            <div class="dz-suit-icon" style="background-image:url(./ui/${art.img}.png)"></div>
            <div class="dz-suit-info">
              <h4>${escapeHtml(u.name.toUpperCase())} <em>${escapeHtml(u.currentValueLabel)}</em></h4>
              <p>${escapeHtml(u.description)}</p>
              <div class="dz-pip-row">${pips}</div>
              ${action}
            </div>
          </div>`;
      })
      .join('');

    const skinCards = skins
      .map((skin) => {
        const levelMet = save.level >= skin.requiredLevel;
        const canUnlock = !skin.unlocked && levelMet && save.credits >= skin.cost;
        let foot = '';
        let attr = '';
        if (skin.equipped) {
          foot = '<span class="dz-skin-equipped">EQUIPPED</span>';
        } else if (skin.unlocked) {
          foot = '<span class="dz-skin-own">TAP TO EQUIP</span>';
          attr = `data-equip-skin="${skin.id}"`;
        } else {
          foot = `<span class="dz-skin-price">&#128274; <span class="dz-coin">₵</span> ${skin.cost.toLocaleString()}${levelMet ? '' : ` • LVL ${skin.requiredLevel}`}</span>`;
          attr = canUnlock ? `data-unlock-skin="${skin.id}"` : 'disabled';
        }
        return `
          <button type="button" class="dz-skin-card ${skin.equipped ? 'is-equipped' : ''} ${skin.unlocked ? '' : 'is-locked'}" ${attr} title="${escapeHtml(skin.description)}">
            ${skin.equipped ? '<i class="dz-wp-check">&#10003;</i>' : ''}
            <div class="dz-skin-art" style="background-image:url(./ui/skin_${skin.id}.png), linear-gradient(135deg, ${skin.primaryColor} 0%, ${skin.armorColor} 60%, ${skin.accentColor} 100%)"></div>
            <div class="dz-skin-name">${escapeHtml(skin.name.toUpperCase())}</div>
            ${foot}
          </button>`;
      })
      .join('');

    return `
      ${this.screenHeader(this.upgradesTab === 'suit' ? 'SUIT UPGRADES' : 'SKINS', `<span class="dz-coin">₵</span> ${save.credits.toLocaleString()}`)}
      <div class="dz-tabs" style="justify-content:center;margin-bottom:12px">
        <button type="button" class="dz-tab-btn ${this.upgradesTab === 'suit' ? 'is-active' : ''}" data-upgrades-tab="suit">SUIT</button>
        <button type="button" class="dz-tab-btn ${this.upgradesTab === 'skins' ? 'is-active' : ''}" data-upgrades-tab="skins">SKINS</button>
      </div>
      ${
        this.upgradesTab === 'suit'
          ? `<div class="dz-suit-stage"><div class="dz-suit-hero" style="background-image:url(./ui/suit_hero.png)"></div>${suitCards}</div>`
          : `<div class="dz-skin-grid">${skinCards}</div>`
      }
      ${this.backButton('home')}
    `;
  }

  private renderMissionsSubPanel(): string {
    const save = this.provider.getSaveData();
    const campaign = this.provider.getCampaignMissions();

    const unclaimedCount = save.dailyMissions.filter((d) => d.completed && !d.claimed).length;
    const unlockedAch = save.achievements.filter((a) => a.unlocked).length;
    const dailyArt = ['daily_a', 'daily_b', 'daily_c'];
    const coins = '<svg viewBox="0 0 32 24" width="40" height="30"><ellipse cx="11" cy="17" rx="9" ry="4.5" fill="#FFB23E"/><ellipse cx="11" cy="13" rx="9" ry="4.5" fill="#ffd27a"/><ellipse cx="21" cy="12" rx="8" ry="4" fill="#FFB23E"/><ellipse cx="21" cy="8" rx="8" ry="4" fill="#ffd27a"/></svg>';

    let contentHtml = '';
    if (this.missionsTab === 'daily') {
      contentHtml = `<div class="dz-daily-grid">${save.dailyMissions
        .map((d: DailyMissionState, i: number) => {
          const pct = d.target > 0 ? Math.min(100, (d.progress / d.target) * 100) : 0;
          const ready = d.completed && !d.claimed;
          const action = d.claimed
            ? '<div class="dz-daily-claimed">&#10003; REWARD CLAIMED</div>'
            : ready
              ? `<button type="button" class="dz-claim-btn" data-claim-daily="${escapeHtml(d.id)}">CLAIM REWARD (+₵${d.rewardCredits})</button>`
              : `<button type="button" class="dz-daily-play-btn" data-action="play-now">PLAY TO COMPLETE (${Math.min(d.progress, d.target)}/${d.target})</button>`;
          return `
            <div class="dz-daily-card ${ready ? 'is-ready' : ''} ${d.claimed ? 'is-claimed' : ''}">
              <h3>${escapeHtml(d.title.toUpperCase())}</h3>
              <div class="dz-daily-art" style="background-image:url(./ui/${dailyArt[i % 3]}.png)"></div>
              <p class="dz-daily-desc">${escapeHtml(d.description)}</p>
              <div class="dz-daily-prog"><span>PROGRESS</span><span class="dz-mono">${Math.min(d.progress, d.target)} / ${d.target}</span></div>
              <div class="dz-daily-bar"><i style="width:${pct.toFixed(1)}%"></i></div>
              <div class="dz-daily-reward"><span class="dz-daily-rew-tag">REWARD</span>${coins}<b class="dz-mono">+₵${d.rewardCredits.toLocaleString()}</b><small>+${d.rewardXp} XP</small></div>
              ${action}
            </div>`;
        })
        .join('')}</div>`;
    } else {
      contentHtml = `<div class="dz-ach-grid">${save.achievements
        .map((a: AchievementState) => {
          const pct = a.target > 0 ? Math.min(100, (a.progress / a.target) * 100) : 0;
          return `
            <div class="dz-ach ${a.unlocked ? 'is-unlocked' : ''}" title="${escapeHtml(a.description)} (+₵${a.rewardCredits}, +${a.rewardXp} XP)">
              <div class="dz-ach-medal" style="--p:${a.unlocked ? 100 : pct.toFixed(0)}">
                <svg viewBox="0 0 24 24" width="46" height="46"><path d="M12 3l2.4 5.6 6 .5-4.6 4 1.4 5.9L12 15.8 6.8 19l1.4-5.9-4.6-4 6-.5z" fill="currentColor"/></svg>
                ${a.unlocked ? '' : '<i class="dz-ach-lock">&#128274;</i>'}
              </div>
              <span>${escapeHtml(a.title)}</span>
              ${a.unlocked ? '' : `<small class="dz-mono">${Math.min(a.progress, a.target)}/${a.target}</small>`}
            </div>`;
        })
        .join('')}</div>`;
    }

    const heading =
      this.missionsTab === 'daily'
        ? this.screenHeader('DAILY MISSIONS', unclaimedCount > 0 ? `${unclaimedCount} READY` : '')
        : this.screenHeader('ACHIEVEMENTS', `${unlockedAch}/${save.achievements.length}`);
    return `
      ${heading}
      <div class="dz-tabs" style="justify-content:center;margin-bottom:12px">
        <button type="button" class="dz-tab-btn" data-goto="campaign">CAMPAIGN (${save.completedCampaignMissions.length}/10)</button>
        <button type="button" class="dz-tab-btn ${this.missionsTab === 'daily' ? 'is-active' : ''}" data-missions-tab="daily">DAILY</button>
        <button type="button" class="dz-tab-btn ${this.missionsTab === 'achievements' ? 'is-active' : ''}" data-missions-tab="achievements">ACHIEVEMENTS</button>
      </div>
      ${contentHtml}
      ${this.backButton('home')}
    `;
  }

  private renderStatsSubPanel(): string {
    const save = this.provider.getSaveData();
    const rank = this.provider.getRankTitle();
    const xp = this.provider.getXpProgress();
    const hsPct =
      save.lifetimeKills > 0 ? (save.lifetimeHeadshots / save.lifetimeKills) * 100 : 0;
    const syncSource = this.provider.isSdkAvailable()
      ? 'LOCAL + CRAZYGAMES PERSONAL RECORDS'
      : 'LOCAL PERSONAL RECORDS (NOT A GLOBAL LEADERBOARD)';
    const tile = (cls: string, icon: string, value: string, label: string): string =>
      `<div class="dz-stat-tile dz-stat-tile--${cls}">${icon}<b>${value}</b><span>${label}</span></div>`;
    const sk = '<svg viewBox="0 0 24 24" width="64" height="64"><path d="M12 3a8 8 0 00-5 14v3h3v-2h4v2h3v-3a8 8 0 00-5-14zM9 11a1.6 1.6 0 110 3.2A1.6 1.6 0 019 11zm6 0a1.6 1.6 0 110 3.2A1.6 1.6 0 0115 11z" fill="currentColor"/></svg>';
    const wave = '<svg viewBox="0 0 24 24" width="64" height="64"><path d="M2 17c3-9 7-9 9-3 1-6 6-9 11-2v7H2z" fill="currentColor"/></svg>';
    const boss = '<svg viewBox="0 0 24 24" width="64" height="64"><path d="M3 3c2 3 3 4 5 4h8c2 0 3-1 5-4-1 5-2 8-4 9v5l-3 3h-4l-3-3v-5C5 11 4 8 3 3zM9 12l2 1-2 1zm6 0l-2 1 2 1z" fill="currentColor"/></svg>';
    const map = '<svg viewBox="0 0 24 24" width="64" height="64"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" fill="currentColor"/></svg>';
    const chute = '<svg viewBox="0 0 24 24" width="64" height="64"><path d="M2 10a10 8 0 0120 0l-10 9zM11 19h2v3h-2z" fill="currentColor"/></svg>';
    const coin = '<svg viewBox="0 0 24 24" width="64" height="64"><circle cx="12" cy="12" r="9" fill="currentColor"/><text x="12" y="16.5" text-anchor="middle" font-size="12" font-weight="900" fill="#05080A">₵</text></svg>';
    return `
      ${this.screenHeader('SERVICE RECORD', escapeHtml(syncSource))}
      <div class="dz-stats-layout">
        <div class="dz-stats-profile">
          <svg viewBox="0 0 48 52" width="96" height="104" aria-hidden="true"><path d="M24 2l20 8v18c0 11-9 19-20 22C13 47 4 39 4 28V10z" fill="none" stroke="#E8ECEE" stroke-width="2.5"/><path d="M14 20l10-6 10 6M14 28l10-6 10 6" fill="none" stroke="#FFB23E" stroke-width="3"/></svg>
          <h3>${escapeHtml(rank.toUpperCase())}</h3><small>LVL ${save.level}</small>
          <div class="dz-ring dz-ring--xl" style="--p:${Math.round(Math.max(0, Math.min(1, xp.ratio)) * 100)}"><div class="dz-ring-text"><b class="dz-mono">${xp.currentLevelXp.toLocaleString()} / ${xp.nextLevelXp.toLocaleString()}</b><span>XP</span></div></div>
        </div>
        <div class="dz-stats-grid">
          ${tile('red dz-span2', sk, save.lifetimeKills.toLocaleString(), 'KILLS')}
          <div class="dz-stat-tile dz-stat-tile--amber dz-span2"><div class="dz-ring dz-ring--lg" style="--p:${hsPct.toFixed(0)}"><div class="dz-ring-text"><b class="dz-mono">${hsPct.toFixed(1)}%</b></div></div><span>HEADSHOTS</span></div>
          ${tile('steel dz-span2', wave, String(save.bestSurvivalWave), 'BEST WAVE')}
          ${tile('red', boss, `${save.bestBossRushCleared} / 4`, 'BOSSES')}
          ${tile('steel', map, `${save.completedCampaignMissions.length} / 10`, 'CAMPAIGN')}
          ${tile('amber', chute, String(save.totalRuns), 'DEPLOYMENTS')}
          ${tile('amber', coin, save.credits.toLocaleString(), 'CREDITS')}
        </div>
      </div>
      <div class="dz-stats-extra dz-mono">
        <span>BEST SCORE ${save.bestSurvivalScore.toLocaleString()}</span>
        <span>LONGEST RUN ${formatTimeMMSS(save.bestSurvivalTimeSec)}</span>
        <span>TOTAL XP ${save.xp.toLocaleString()}</span>
      </div>
      ${this.backButton('home')}
    `;
  }

  private renderSettingsControls(hideResetButton = false): string {
    const s = this.provider.getSaveData().settings;
    const musicPct = Math.round(s.musicVolume * 100);
    const sfxPct = Math.round(s.sfxVolume * 100);
    const sensPct = Math.round(s.mouseSensitivity * 100);
    const ic = (svg: string, color = '#FFB23E'): string => `<div class="dz-set-ico" style="color:${color}">${svg}</div>`;
    const I = {
      spk: '<svg viewBox="0 0 24 24" width="40" height="40"><path d="M3 9h4l5-4v14l-5-4H3zM16 9l5 6M21 9l-5 6" fill="currentColor" stroke="currentColor" stroke-width="2"/></svg>',
      music: '<svg viewBox="0 0 24 24" width="40" height="40"><path d="M9 18V5l11-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zm11-2a3 3 0 11-6 0 3 3 0 016 0z" fill="currentColor" stroke="currentColor" stroke-width="1.5"/></svg>',
      sfx: '<svg viewBox="0 0 24 24" width="40" height="40"><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="M15 8a5 5 0 010 8M18 5a9 9 0 010 14" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
      mouse: '<svg viewBox="0 0 24 24" width="40" height="40"><rect x="6" y="2" width="12" height="20" rx="6" fill="currentColor"/><path d="M12 6v4" stroke="#05080A" stroke-width="2"/></svg>',
      touch: '<svg viewBox="0 0 24 24" width="40" height="40"><rect x="5" y="2" width="12" height="20" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="11" cy="17" r="1.4" fill="currentColor"/></svg>',
      heart: '<svg viewBox="0 0 24 24" width="40" height="40"><path d="M12 21s-8-5.5-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 10c0 5.5-8 11-8 11z" fill="currentColor"/></svg>',
      screen: '<svg viewBox="0 0 24 24" width="40" height="40"><rect x="2" y="4" width="20" height="13" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 21h8M12 17v4" stroke="currentColor" stroke-width="2"/></svg>',
      trash: '<svg viewBox="0 0 24 24" width="40" height="40"><path d="M5 7h14l-1 14H6zM9 3h6l1 2H8z" fill="currentColor"/></svg>',
    };
    const row = (icon: string, title: string, sub: string, control: string): string => `
      <div class="dz-set-row">${icon}<div class="dz-set-text"><b>${title}</b><span>${sub}</span></div>${control}</div>`;
    const slider = (key: string, pct: number, min: number, max: number, label: string, cls: string): string => `
      <div class="dz-slider-wrap">
        <input type="range" class="dz-slider ${cls}" min="${min}" max="${max}" value="${pct}" data-slider="${key}" aria-label="${label}" />
        <span class="dz-mono dz-slider-num" data-slider-val="${key}">${pct}%</span>
      </div>`;
    const seg = (attr: string, val: string, cur: string, label: string): string =>
      `<button type="button" class="dz-seg ${val === cur ? 'is-on' : ''}" data-${attr}="${val}">${label}</button>`;
    const tile = (q: 'low' | 'medium' | 'high', stops: string): string => `
      <button type="button" class="dz-q-tile ${s.graphicsQuality === q ? 'is-on' : ''}" data-set-quality="${q}">
        <div class="dz-q-art" style="background:${stops}"></div><span>${q.toUpperCase()}</span>
      </button>`;
    const scene = (blur: number): string =>
      `linear-gradient(180deg, #2a2f36 0%, #6b3a2a 45%, transparent 46%), radial-gradient(circle at 70% 40%, rgba(255,178,62,${0.25 + blur * 0.15}), transparent 40%), linear-gradient(180deg, #0f1418, #1a2026)`;

    return `
      <div class="dz-settings-grid">
        <div class="dz-settings-col">
          ${row(ic(s.muted ? I.spk : I.sfx, s.muted ? '#FF4A3D' : '#FFB23E'), 'SPEAKER', s.muted ? 'All audio muted' : 'Game audio enabled', `<button type="button" class="dz-switch ${s.muted ? '' : 'is-on'}" data-action="toggle-mute" aria-label="Toggle game audio"><i></i></button>`)}
          ${row(ic(I.music), 'MUSIC', 'Background music volume', slider('musicVolume', musicPct, 0, 100, 'Music Volume', 'dz-slider--amber'))}
          ${row(ic(I.sfx, '#E8ECEE'), 'SOUND EFFECTS', 'Effects volume', slider('sfxVolume', sfxPct, 0, 100, 'SFX Volume', 'dz-slider--amber'))}
          ${row(ic(I.mouse, '#FF4A3D'), 'MOUSE CAMERA SENSITIVITY', 'How fast the camera moves', slider('mouseSensitivity', sensPct, 20, 250, 'Camera Sensitivity', 'dz-slider--red'))}
          ${row(ic(I.touch), 'TOUCH CONTROLS', 'Control scheme', `<div class="dz-seg-group">${seg('set-mobile', 'auto', s.mobileControls, 'AUTO')}${seg('set-mobile', 'on', s.mobileControls, 'ON')}${seg('set-mobile', 'off', s.mobileControls, 'OFF')}</div>`)}
          ${row(ic(I.heart, '#FF4A3D'), 'HEALTH REGEN', 'Regenerate health over time', `<button type="button" class="dz-switch ${s.healthRegenEnabled ? 'is-on' : ''}" data-set-regen="${s.healthRegenEnabled ? 'off' : 'on'}" aria-label="Health regeneration"><i></i></button>`)}
        </div>
        <div class="dz-settings-col">
          <div class="dz-set-card">
            <div class="dz-set-row dz-set-row--bare">${ic(I.screen)}<div class="dz-set-text"><b>GRAPHICS QUALITY</b><span>Adjust visual quality and performance</span></div></div>
            <div class="dz-q-grid">${tile('low', scene(0))}${tile('medium', scene(1))}${tile('high', scene(2))}</div>
          </div>
          ${
            hideResetButton
              ? ''
              : `<div class="dz-set-row dz-set-row--danger">${ic(I.trash, '#FF4A3D')}<div class="dz-set-text"><b>RESET TO DEFAULTS</b><span>Erase all save data and restore defaults</span></div><button type="button" class="dz-reset-btn" data-action="prompt-reset-save">RESET</button></div>`
          }
        </div>
      </div>
    `;
  }

  private renderCreditsSubPanel(): string {
    const card = (art: string, l1: string, l2: string): string => `
      <div class="dz-credit"><div class="dz-credit-art">${art}</div><b>${l1}</b><span>${l2}</span></div>`;
    const logo = `<div class="dz-credit-logo"><div class="dz-credit-emblem">${DEAD_ZONE_LOGO_SVG}</div><h4>DEAD ZONE</h4><em>LAST SURVIVOR</em></div>`;
    const three = '<svg viewBox="0 0 48 48" width="110" height="110"><path d="M24 4l17 10v20L24 44 7 34V14zM24 4v40M7 14l17 10 17-10M7 34l17-10 17 10" fill="none" stroke="#FFB23E" stroke-width="2"/></svg>';
    const cg = '<svg viewBox="0 0 48 48" width="110" height="110"><path d="M12 36a9 9 0 010-18 12 12 0 0123-2 8 8 0 011 20z" fill="#E8ECEE"/><path d="M17 24h8M21 20v8M30 24h.1M33 26h.1" stroke="#05080A" stroke-width="3" stroke-linecap="round"/></svg>';
    return `
      ${this.screenHeader('CREDITS')}
      <div class="dz-credits-row">
        ${card(logo, 'DEAD ZONE', 'LAST SURVIVOR')}
        ${card(three, 'THREE.JS', 'MIT LICENSE')}
        ${card(cg, 'CRAZYGAMES', 'SDK')}
      </div>
      ${this.backButton('home')}
    `;
  }

  private bindMenuShellEvents(): void {
    this.attachCommonInteractiveSounds(this.menuShellEl);

    this.menuShellEl
      .querySelectorAll('[data-action="play-now"]')
      .forEach((btn) =>
        btn.addEventListener('click', () => {
          this.callbacks.onPlaySelected();
        }),
      );

    this.menuShellEl
      .querySelector('[data-action="replay-intro"]')
      ?.addEventListener('click', () => {
        this.callbacks.onReplayIntro?.();
      });

    this.menuShellEl.querySelectorAll('[data-action="close-subpanel"]').forEach((el) =>
      el.addEventListener('click', () => {
        this.activeSubPanel = 'home';
        this.renderMenuShell();
      }),
    );

    this.menuShellEl.querySelectorAll<HTMLButtonElement>('[data-panel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const panel = btn.dataset.panel as MenuSubPanel;
        this.activeSubPanel = this.activeSubPanel === panel ? 'home' : panel;
        this.renderMenuShell();
      });
    });

    this.menuShellEl.querySelectorAll<HTMLElement>('[data-goto]').forEach((el) =>
      el.addEventListener('click', () => {
        this.activeSubPanel = el.dataset.goto as MenuSubPanel;
        this.renderMenuShell();
      }),
    );

    // Mode launches
    this.menuShellEl
      .querySelectorAll<HTMLButtonElement>('[data-launch-mode]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const mode = btn.dataset.launchMode as GameMode;
          this.callbacks.onSelectMode(mode);
          this.callbacks.onStartMode(mode);
        });
      });

    this.menuShellEl
      .querySelectorAll<HTMLButtonElement>('[data-launch-campaign]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const missionId = Number(btn.dataset.launchCampaign);
          if (Number.isFinite(missionId)) {
            this.callbacks.onSelectMode('campaign', missionId);
            this.callbacks.onStartMode('campaign', missionId);
          }
        });
      });

    // Armory actions
    this.menuShellEl
      .querySelectorAll<HTMLButtonElement>('[data-inspect-weapon]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          this.inspectedWeapon = btn.dataset.inspectWeapon as WeaponId;
          this.renderMenuShell();
        });
      });

    this.menuShellEl
      .querySelectorAll<HTMLButtonElement>('[data-unlock-weapon]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const wid = btn.dataset.unlockWeapon as WeaponId;
          const res = this.callbacks.onUnlockWeapon(wid);
          if (res.ok) {
            this.showToast('WEAPON UNLOCKED', `${wid.toUpperCase()} added to Armory`, 'emerald');
          } else if (res.reason) {
            this.showToast('UNLOCK BLOCKED', res.reason, 'crimson');
          }
          this.renderMenuShell();
        });
      });

    this.menuShellEl
      .querySelectorAll<HTMLButtonElement>('[data-equip-weapon]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const wid = btn.dataset.equipWeapon as WeaponId;
          this.callbacks.onEquipWeapon(wid);
          this.showToast('LOADOUT UPDATED', `${wid.toUpperCase()} equipped`, 'cyan');
          this.renderMenuShell();
        });
      });

    this.menuShellEl
      .querySelectorAll<HTMLButtonElement>('[data-upgrade-weapon]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const wid = btn.dataset.upgradeWeapon as WeaponId;
          const stat = btn.dataset.upgradeStat as UpgradeStat;
          const res = this.callbacks.onUpgradeWeapon(wid, stat);
          if (res.ok) {
            this.showToast('WEAPON UPGRADED', `${UPGRADE_LABELS[stat]} enhanced`, 'amber');
          }
          this.renderMenuShell();
        });
      });

    // Upgrades & Skins
    this.menuShellEl
      .querySelectorAll<HTMLButtonElement>('[data-upgrades-tab]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          this.upgradesTab = btn.dataset.upgradesTab as 'suit' | 'skins';
          this.renderMenuShell();
        });
      });

    this.menuShellEl
      .querySelectorAll<HTMLButtonElement>('[data-upgrade-suit]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const stat = btn.dataset.upgradeSuit as SuitUpgradeStat;
          const res = this.callbacks.onUpgradeSuit(stat);
          if (res.ok) {
            this.showToast('SUIT UPGRADED', 'Operator module upgraded', 'emerald');
          }
          this.renderMenuShell();
        });
      });

    this.menuShellEl
      .querySelectorAll<HTMLButtonElement>('[data-unlock-skin]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const skinId = btn.dataset.unlockSkin as SkinId;
          const res = this.callbacks.onUnlockSkin(skinId);
          if (res.ok) {
            this.callbacks.onEquipSkin(skinId);
            this.showToast('SKIN UNLOCKED', `${skinId.replace(/_/g, ' ').toUpperCase()} equipped`, 'emerald');
          }
          this.renderMenuShell();
        });
      });

    this.menuShellEl
      .querySelectorAll<HTMLButtonElement>('[data-equip-skin]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const skinId = btn.dataset.equipSkin as SkinId;
          this.callbacks.onEquipSkin(skinId);
          this.renderMenuShell();
        });
      });

    // Missions & Daily Claims
    this.menuShellEl
      .querySelectorAll<HTMLButtonElement>('[data-missions-tab]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          this.missionsTab = btn.dataset.missionsTab as 'campaign' | 'daily' | 'achievements';
          this.renderMenuShell();
        });
      });

    this.menuShellEl
      .querySelectorAll<HTMLButtonElement>('[data-claim-daily]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.claimDaily!;
          const res = this.callbacks.onClaimDailyMission(id);
          if (res.ok) {
            this.showToast(
              'DIRECTIVE REWARD CLAIMED',
              `+₵${res.credits ?? 0} Credits • +${res.xp ?? 0} XP`,
              'emerald',
            );
          }
          this.renderMenuShell();
        });
      });

    this.bindSettingsControls(this.menuShellEl, () => this.renderMenuShell());
  }

  private bindSettingsControls(scope: HTMLElement, rerender: () => void): void {
    scope.querySelectorAll<HTMLButtonElement>('[data-action="toggle-mute"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cur = Boolean(this.provider.getSaveData().settings.muted);
        this.callbacks.onUpdateSettings({ muted: !cur });
        rerender();
      });
    });

    scope.querySelectorAll<HTMLInputElement>('[data-slider]').forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.dataset.slider as 'musicVolume' | 'sfxVolume' | 'mouseSensitivity';
        const raw = Number(input.value);
        const valSpan = scope.querySelector(`[data-slider-val="${key}"]`);
        if (valSpan) valSpan.textContent = `${Math.round(raw)}%`;
        this.callbacks.onUpdateSettings({ [key]: raw / 100 });
      });
    });

    scope.querySelectorAll<HTMLButtonElement>('[data-set-quality]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const graphicsQuality = btn.dataset.setQuality as GraphicsQuality;
        this.callbacks.onUpdateSettings({ graphicsQuality });
        rerender();
      });
    });

    scope.querySelectorAll<HTMLButtonElement>('[data-set-mobile]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mobileControls = btn.dataset.setMobile as MobileControlsMode;
        this.callbacks.onUpdateSettings({ mobileControls });
        this.syncMobileControlsVisibility();
        rerender();
      });
    });

    scope.querySelectorAll<HTMLButtonElement>('[data-set-regen]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const healthRegenEnabled = btn.dataset.setRegen === 'on';
        this.callbacks.onUpdateSettings({ healthRegenEnabled });
        rerender();
      });
    });

    scope
      .querySelector('[data-action="prompt-reset-save"]')
      ?.addEventListener('click', () => {
        this.openResetConfirmationModal();
      });
  }

  // ==========================================================================
  // PAUSE, GAME OVER, VICTORY & RESET MODAL OVERLAYS
  // ==========================================================================

  private renderPauseOverlay(): void {
    if (this.pauseSettingsOpen) {
      this.overlayEl.innerHTML = `
        <div class="dz-dialog dz-dialog--settings" data-scrollable="true">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px">
            <h2 class="dz-dialog-title">TACTICAL SETTINGS</h2>
            <button type="button" class="dz-btn dz-btn--sm" data-pause-action="close-settings">BACK TO PAUSE</button>
          </div>
          ${this.renderSettingsControls(true)}
        </div>
      `;
      this.attachCommonInteractiveSounds(this.overlayEl);
      this.overlayEl
        .querySelector('[data-pause-action="close-settings"]')
        ?.addEventListener('click', () => {
          this.pauseSettingsOpen = false;
          this.renderPauseOverlay();
        });
      this.bindSettingsControls(this.overlayEl, () => this.renderPauseOverlay());
      return;
    }

    const pIcon = {
      resume: '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M6 3l15 9-15 9z" fill="currentColor"/></svg>',
      restart: '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M20 12a8 8 0 11-3-6.2M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>',
      settings: '<svg viewBox="0 0 24 24" width="28" height="28"><circle cx="12" cy="12" r="3.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3" stroke="currentColor" stroke-width="2.4"/></svg>',
      menu: '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M10 4H4v16h6M9 12h12M17 8l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>',
    };
    this.overlayEl.innerHTML = `
      <div class="dz-pause-screen">
        ${this.lastObjectiveText ? `<div class="dz-pause-objective"><small>CURRENT OBJECTIVE</small><div><i></i>${escapeHtml(this.lastObjectiveText)}</div></div>` : ''}
        <div class="dz-pause-title"><span class="dz-screen-line"></span><h2>PAUSED</h2><span class="dz-screen-line"></span></div>
        <div class="dz-pause-menu">
          <button type="button" class="dz-pause-btn dz-pause-btn--primary" data-pause-action="resume">${pIcon.resume}<span>RESUME</span></button>
          <button type="button" class="dz-pause-btn" data-pause-action="restart">${pIcon.restart}<span>RESTART</span></button>
          <button type="button" class="dz-pause-btn" data-pause-action="settings">${pIcon.settings}<span>SETTINGS</span></button>
          <button type="button" class="dz-pause-btn" data-pause-action="menu">${pIcon.menu}<span>MAIN MENU</span></button>
        </div>
        <div class="dz-pause-hint dz-pause-hint--l"><kbd>ESC</kbd> BACK</div>
        <div class="dz-pause-hint dz-pause-hint--r"><kbd>ENTER</kbd> SELECT</div>
      </div>
    `;

    this.attachCommonInteractiveSounds(this.overlayEl);
    this.overlayEl
      .querySelector('[data-pause-action="resume"]')
      ?.addEventListener('click', () => this.callbacks.onResumeGame());
    this.overlayEl
      .querySelector('[data-pause-action="restart"]')
      ?.addEventListener('click', () => this.callbacks.onRestartRun());
    this.overlayEl
      .querySelector('[data-pause-action="settings"]')
      ?.addEventListener('click', () => {
        this.pauseSettingsOpen = true;
        this.renderPauseOverlay();
      });
    this.overlayEl
      .querySelector('[data-pause-action="menu"]')
      ?.addEventListener('click', () => this.callbacks.onReturnToMainMenu());
  }

  private renderEndRunOverlay(victory: boolean): void {
    const s: RunSummary = this.lastRunSummary ?? {
      mode: this.provider.getSelectedMode(),
      victory,
      score: 0,
      wavesSurvived: 0,
      bossesDefeated: 0,
      kills: 0,
      headshots: 0,
      survivalTimeSec: 0,
      creditsEarned: 0,
      xpEarned: 0,
    };

    const canRevive = !victory && Boolean(s.canRevive) && !this.reviveUsedThisRun;
    const canBonus = s.creditsEarned > 0 && !this.bonusRewardClaimedThisRun;
    const bonusAmount = Math.max(10, Math.round(s.creditsEarned * 0.5));

    const headerTag = victory
      ? `<span class="dz-tag dz-tag--emerald">${s.mode === 'boss_rush' ? 'GAUNTLET CONQUERED' : 'OBJECTIVE COMPLETE'}</span>`
      : `<span class="dz-tag dz-tag--crimson">OPERATOR KIA // SECTOR OVERRUN</span>`;

    const titleText = victory
      ? s.missionTitle
        ? `VICTORY — ${s.missionTitle}`
        : 'SECTOR SECURED'
      : 'GAME OVER';

    const nextUnlockBanner =
      victory && s.unlockedNextMission
        ? `<div class="dz-tag dz-tag--amber">UNLOCKED CAMPAIGN MISSION ${String(s.unlockedNextMission).padStart(2, '0')}</div>`
        : '';

    const rowIcon = {
      kills: '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M12 3a8 8 0 00-5 14v3h3v-2h4v2h3v-3a8 8 0 00-5-14zM9 11a1.6 1.6 0 110 3.2A1.6 1.6 0 019 11zm6 0a1.6 1.6 0 110 3.2A1.6 1.6 0 0115 11z" fill="currentColor"/></svg>',
      aim: '<svg viewBox="0 0 24 24" width="30" height="30"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6" stroke="currentColor" stroke-width="2"/></svg>',
      star: '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M12 3l2.4 5.6 6 .5-4.6 4 1.4 5.9L12 15.8 6.8 19l1.4-5.9-4.6-4 6-.5z" fill="currentColor"/></svg>',
      wave: '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M3 12c3-6 6 6 9 0s6 6 9 0" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>',
      clock: '<svg viewBox="0 0 24 24" width="30" height="30"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
      coin: '<svg viewBox="0 0 24 24" width="30" height="30"><circle cx="12" cy="12" r="9" fill="currentColor"/><text x="12" y="16.5" text-anchor="middle" font-size="12" font-weight="900" fill="#05080A">₵</text></svg>',
    };
    const row = (icon: string, label: string, value: string): string =>
      `<div class="dz-end-row">${icon}<span>${label}</span><b class="dz-mono">${value}</b></div>`;
    const rows = victory
      ? [
          row(rowIcon.kills, 'KILLS', String(s.kills)),
          row(rowIcon.aim, 'HEADSHOTS', String(s.headshots)),
          row(rowIcon.star, 'POINTS', s.score.toLocaleString()),
          row(rowIcon.clock, 'TIME', formatTimeMMSS(s.survivalTimeSec)),
          row(rowIcon.coin, 'CREDITS', `+₵${s.creditsEarned.toLocaleString()}`),
          row(rowIcon.star, 'XP', `+${s.xpEarned.toLocaleString()}`),
        ]
      : [
          row(rowIcon.wave, s.mode === 'boss_rush' ? 'BOSSES' : 'WAVE', String(s.mode === 'boss_rush' ? s.bossesDefeated : s.wavesSurvived)),
          row(rowIcon.kills, 'KILLS', String(s.kills)),
          row(rowIcon.star, 'POINTS', s.score.toLocaleString()),
          row(rowIcon.clock, 'TIME', formatTimeMMSS(s.survivalTimeSec)),
          row(rowIcon.coin, 'CREDITS', `+₵${s.creditsEarned.toLocaleString()}`),
        ];
    const heart = '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M12 21s-8-5.5-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 10c0 5.5-8 11-8 11z" fill="currentColor"/></svg>';
    const retryIco = '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M20 12a8 8 0 11-3-6.2M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
    const homeIco = '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M3 11l9-8 9 8v9h-6v-6H9v6H3z" fill="currentColor"/></svg>';
    const nextLabel = victory && s.mode === 'campaign' ? 'NEXT MISSION' : 'CONTINUE';
    this.overlayEl.innerHTML = victory
      ? `
      <div class="dz-end dz-end--victory">
        <div class="dz-end-card">
          <svg class="dz-end-wings" viewBox="0 0 80 40" width="90" height="46"><path d="M40 4l4 9 10 1-8 6 3 10-9-6-9 6 3-10-8-6 10-1z M2 20l24 4-4 4zM78 20l-24 4 4 4z" fill="#FFB23E"/></svg>
          <h2><span>MISSION</span> COMPLETE</h2>
          ${s.missionTitle ? `<div class="dz-end-sub">${escapeHtml(s.missionTitle.toUpperCase())}</div>` : ''}
          ${nextUnlockBanner}
          <div class="dz-end-rows">${rows.join('')}</div>
          ${canBonus ? `<button type="button" class="dz-end-small" data-end-action="ad-bonus" ${this.adRequestBusy ? 'disabled' : ''}>WATCH AD: +50% BONUS (+₵${bonusAmount})</button>` : ''}
          <button type="button" class="dz-end-btn dz-end-btn--amber" data-end-action="continue"><span>${nextLabel}</span><b>&#10095;</b></button>
          <button type="button" class="dz-end-btn" data-end-action="menu"><span>MAIN MENU</span></button>
        </div>
      </div>`
      : `
      <div class="dz-end dz-end--death">
        <h2 class="dz-died">YOU DIED</h2>
        <div class="dz-end-rows dz-end-rows--death">${rows.join('')}</div>
        <div class="dz-end-actions">
          ${canRevive ? `<button type="button" class="dz-end-btn dz-end-btn--red" data-end-action="ad-revive" ${this.adRequestBusy ? 'disabled' : ''}>${heart}<span>REVIVE</span></button>` : ''}
          <button type="button" class="dz-end-btn" data-end-action="retry">${retryIco}<span>RETRY</span></button>
          <button type="button" class="dz-end-btn" data-end-action="menu">${homeIco}<span>MAIN MENU</span></button>
          ${canBonus ? `<button type="button" class="dz-end-small" data-end-action="ad-bonus" ${this.adRequestBusy ? 'disabled' : ''}>WATCH AD: +50% BONUS (+₵${bonusAmount})</button>` : ''}
        </div>
      </div>`;

    this.attachCommonInteractiveSounds(this.overlayEl);

    this.overlayEl
      .querySelector('[data-end-action="menu"]')
      ?.addEventListener('click', () => this.callbacks.onReturnToMainMenu());
    this.overlayEl
      .querySelector('[data-end-action="retry"]')
      ?.addEventListener('click', () => this.callbacks.onRestartRun());
    this.overlayEl
      .querySelector('[data-end-action="continue"]')
      ?.addEventListener('click', () => this.callbacks.onContinueNextMission());

    this.overlayEl
      .querySelector('[data-end-action="ad-revive"]')
      ?.addEventListener('click', async () => {
        if (this.adRequestBusy) return;
        this.adRequestBusy = true;
        this.renderEndRunOverlay(victory);
        const rewarded = await this.callbacks.onRequestRewardedRevive();
        this.adRequestBusy = false;
        if (rewarded) {
          this.reviveUsedThisRun = true;
          this.showToast('EMERGENCY REVIVE', 'Vitals restored — clear the perimeter!', 'emerald');
        } else {
          this.showToast('AD UNAVAILABLE', 'Rewarded video unavailable right now.', 'crimson');
          this.renderEndRunOverlay(victory);
        }
      });

    this.overlayEl
      .querySelector('[data-end-action="ad-bonus"]')
      ?.addEventListener('click', async () => {
        if (this.adRequestBusy) return;
        this.adRequestBusy = true;
        this.renderEndRunOverlay(victory);
        const rewarded = await this.callbacks.onRequestRewardedBonusCredits();
        this.adRequestBusy = false;
        if (rewarded) {
          this.bonusRewardClaimedThisRun = true;
          if (this.lastRunSummary) {
            this.lastRunSummary.creditsEarned += bonusAmount;
          }
          this.showToast('BONUS CREDITS AWARDED', `+₵${bonusAmount} added to account`, 'amber');
        } else {
          this.showToast('AD UNAVAILABLE', 'Rewarded video unavailable right now.', 'crimson');
        }
        this.renderEndRunOverlay(victory);
      });
  }

  private openResetConfirmationModal(): void {
    this.modalEl.classList.remove('dz-hidden');
    this.modalEl.innerHTML = `
      <div class="dz-dialog" style="max-width:440px">
        <div>
          <span class="dz-tag dz-tag--crimson">CONFIRM DATA PURGE</span>
          <h3 class="dz-dialog-title" style="font-size:1.25rem;margin-top:8px">RESET ALL SAVE DATA?</h3>
          <p class="dz-card-desc" style="margin-top:8px">
            This will permanently reset your operator level, survival credits, unlocked weapons, upgrades, skins, and campaign progress back to default.
          </p>
        </div>
        <div class="dz-action-row">
          <button type="button" class="dz-btn" data-modal-action="cancel">CANCEL</button>
          <button type="button" class="dz-btn dz-btn--primary" data-modal-action="confirm">CONFIRM RESET</button>
        </div>
      </div>
    `;
    this.attachCommonInteractiveSounds(this.modalEl);
    this.modalEl
      .querySelector('[data-modal-action="cancel"]')
      ?.addEventListener('click', () => {
        this.modalEl.classList.add('dz-hidden');
      });
    this.modalEl
      .querySelector('[data-modal-action="confirm"]')
      ?.addEventListener('click', () => {
        this.modalEl.classList.add('dz-hidden');
        this.callbacks.onResetSaveData();
        this.inspectedWeapon = 'pistol';
        this.showToast('SAVE DATA RESET', 'Operator profile restored to factory defaults', 'amber');
        this.refreshCurrentView();
      });
  }

  public handleEscapeKey(): boolean {
    if (!this.modalEl.classList.contains('dz-hidden')) {
      this.modalEl.classList.add('dz-hidden');
      return true;
    }
    if (this.currentScreen === 'menu' && this.activeSubPanel !== 'home') {
      this.activeSubPanel = 'home';
      this.renderMenuShell();
      return true;
    }
    if (this.currentScreen === 'paused' && this.pauseSettingsOpen) {
      this.pauseSettingsOpen = false;
      this.renderPauseOverlay();
      return true;
    }
    return false;
  }

  private attachCommonInteractiveSounds(container: HTMLElement): void {
    container.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('mouseenter', () => {
        if (!btn.disabled) this.callbacks.onUIHover?.();
      });
      btn.addEventListener('click', () => {
        if (!btn.disabled) this.callbacks.onUIClick?.();
      });
    });
  }
}
