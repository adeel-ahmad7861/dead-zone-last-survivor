/**
 * InputManager — Desktop (WASD + Mouse PointerLock) & Mobile Multi-Touch Input Controller
 *
 * Ensures zero input leakage between menus and active gameplay, prevents browser page
 * scroll/zoom/contextmenu interference (CrazyGames iframe QA compliant), and provides
 * both polling/consume and virtual touch hooks.
 */

export interface MoveVector {
  /** Strafe axis: -1 (left / A) to +1 (right / D) */
  x: number;
  /** Forward axis: -1 (backward / S) to +1 (forward / W) */
  y: number;
}

export interface LookDelta {
  dx: number;
  dy: number;
}

export class InputManager {
  private targetElement: HTMLElement | null = null;
  private attached = false;
  private gameplayActive = false;

  // Keyboard & mouse state
  private readonly keysDown = new Set<string>();
  private mouseFireDown = false;
  private mouseAimDown = false;
  private keyboardAimToggle = false;
  private zoomFactor = 1.0;

  // Virtual / Mobile touch state
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualFireDown = false;
  private virtualAimDown = false;
  private virtualSprintDown = false;

  // Accumulated look delta (pixels)
  private lookDeltaX = 0;
  private lookDeltaY = 0;

  // Edge-triggered one-shot latches
  private firePressedLatch = false;
  private reloadLatch = false;
  private jumpLatch = false;
  private interactLatch = false;
  private pauseLatch = false;
  private weaponSlotLatch: number | null = null; // 1..5
  private weaponCycleLatch = 0; // -1, 0, +1

  // Pointer lock tracking to catch browser ESC unlock reliably without double-firing
  private wasPointerLocked = false;
  private programmaticUnlock = false;
  private lastPauseTimestamp = 0;
  private wheelAccumulator = 0;

  private readonly pauseListeners = new Set<() => void>();

  // Bound DOM listeners for clean disposal
  private readonly onKeyDownBound = (e: KeyboardEvent) => this.handleKeyDown(e);
  private readonly onKeyUpBound = (e: KeyboardEvent) => this.handleKeyUp(e);
  private readonly onMouseDownBound = (e: MouseEvent) => this.handleMouseDown(e);
  private readonly onMouseUpBound = (e: MouseEvent) => this.handleMouseUp(e);
  private readonly onMouseMoveBound = (e: MouseEvent) => this.handleMouseMove(e);
  private readonly onWheelBound = (e: WheelEvent) => this.handleWheel(e);
  private readonly onContextMenuBound = (e: MouseEvent) => this.handleContextMenu(e);
  private readonly onPointerLockChangeBound = () => this.handlePointerLockChange();
  private readonly onWindowBlurBound = () => this.clearTransientInputs();
  private readonly onVisibilityChangeBound = () => {
    if (typeof document !== 'undefined' && document.hidden) {
      this.clearTransientInputs();
    }
  };
  private readonly onTouchMoveGuardBound = (e: TouchEvent) => this.handleTouchMoveGuard(e);
  private readonly onGestureGuardBound = (e: Event) => {
    e.preventDefault();
  };

  constructor(targetElement?: HTMLElement | null) {
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      const el =
        targetElement ??
        document.getElementById('game-canvas-container') ??
        document.body;
      if (el) {
        this.attach(el);
      }
    }
  }

  public attach(targetElement: HTMLElement): void {
    if (this.attached) {
      this.dispose();
    }
    this.targetElement = targetElement;
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    window.addEventListener('keydown', this.onKeyDownBound, { passive: false });
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    window.addEventListener('wheel', this.onWheelBound, { passive: false });
    window.addEventListener('contextmenu', this.onContextMenuBound);
    window.addEventListener('blur', this.onWindowBlurBound);
    document.addEventListener('visibilitychange', this.onVisibilityChangeBound);
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);

    // Mobile accidental scroll / pinch-zoom safeguards
    document.addEventListener('touchmove', this.onTouchMoveGuardBound, { passive: false });
    document.addEventListener('gesturestart', this.onGestureGuardBound, { passive: false });
    document.addEventListener('gesturechange', this.onGestureGuardBound, { passive: false });
    document.addEventListener('gestureend', this.onGestureGuardBound, { passive: false });

    this.attached = true;
  }

  public dispose(): void {
    if (!this.attached || typeof window === 'undefined' || typeof document === 'undefined') {
      this.attached = false;
      return;
    }

    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mousedown', this.onMouseDownBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    window.removeEventListener('wheel', this.onWheelBound);
    window.removeEventListener('contextmenu', this.onContextMenuBound);
    window.removeEventListener('blur', this.onWindowBlurBound);
    document.removeEventListener('visibilitychange', this.onVisibilityChangeBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);

    document.removeEventListener('touchmove', this.onTouchMoveGuardBound);
    document.removeEventListener('gesturestart', this.onGestureGuardBound);
    document.removeEventListener('gesturechange', this.onGestureGuardBound);
    document.removeEventListener('gestureend', this.onGestureGuardBound);

    this.exitPointerLock();
    this.clearTransientInputs();
    this.attached = false;
  }

  /**
   * Enables or disables active combat input.
   * Disabling immediately releases held inputs and exits Pointer Lock so menus
   * have full cursor control with zero input leakage.
   */
  public setGameplayActive(active: boolean): void {
    if (this.gameplayActive === active) {
      if (!active) {
        this.exitPointerLock();
      }
      return;
    }
    this.gameplayActive = active;
    this.clearTransientInputs();
    if (!active) {
      this.exitPointerLock();
    }
  }

  public isGameplayActive(): boolean {
    return this.gameplayActive;
  }

  public isPointerLocked(): boolean {
    if (typeof document === 'undefined') return false;
    return (
      document.pointerLockElement !== null &&
      document.pointerLockElement !== undefined
    );
  }

  public requestPointerLock(): void {
    if (!this.gameplayActive || typeof document === 'undefined') return;
    if (this.isPointerLocked()) return;
    const el =
      this.targetElement ??
      document.getElementById('game-canvas-container') ??
      document.body;
    if (!el || typeof el.requestPointerLock !== 'function') return;
    try {
      this.programmaticUnlock = false;
      const maybePromise = el.requestPointerLock() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          // Ignore browser rejection if called without user gesture or rapid ESC
        });
      }
    } catch {
      // Safe fallback in restricted sandboxes / jsdom
    }
  }

  public exitPointerLock(): void {
    if (typeof document === 'undefined') return;
    if (this.isPointerLocked() && typeof document.exitPointerLock === 'function') {
      try {
        this.programmaticUnlock = true;
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
    this.wasPointerLocked = false;
  }

  public onPause(listener: () => void): () => void {
    this.pauseListeners.add(listener);
    return () => this.pauseListeners.delete(listener);
  }

  public isTouchDevice(): boolean {
    if (typeof window === 'undefined') return false;
    return (
      'ontouchstart' in window ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)
    );
  }

  /**
   * Combined normalized movement vector:
   * x: -1 (left) .. +1 (right)
   * y: -1 (backward) .. +1 (forward)
   */
  public getMoveVector(): MoveVector {
    if (!this.gameplayActive) {
      return { x: 0, y: 0 };
    }

    let kx = 0;
    let ky = 0;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) kx -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) kx += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) ky += 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) ky -= 1;

    let x = kx + this.virtualMoveX;
    let y = ky + this.virtualMoveY;

    const lenSq = x * x + y * y;
    if (lenSq > 1) {
      const invLen = 1 / Math.sqrt(lenSq);
      x *= invLen;
      y *= invLen;
    }

    return { x, y };
  }

  /**
   * Returns accumulated mouse + touch camera look deltas (in pixels) and resets them to 0.
   */
  public consumeLookDelta(): LookDelta {
    if (!this.gameplayActive) {
      this.lookDeltaX = 0;
      this.lookDeltaY = 0;
      return { dx: 0, dy: 0 };
    }
    const dx = this.lookDeltaX;
    const dy = this.lookDeltaY;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    return { dx, dy };
  }

  public isShooting(): boolean {
    if (!this.gameplayActive) return false;
    return this.mouseFireDown || this.virtualFireDown;
  }

  /**
   * True if a fresh fire press happened since last consume (ensures snappy single taps).
   */
  public consumeFirePressed(): boolean {
    if (!this.gameplayActive) {
      this.firePressedLatch = false;
      return false;
    }
    const v = this.firePressedLatch;
    this.firePressedLatch = false;
    return v;
  }

  public isAiming(): boolean {
    if (!this.gameplayActive) return false;
    return this.mouseAimDown || this.virtualAimDown || this.keyboardAimToggle;
  }

  /** Variable zoom multiplier while aiming (1.0x .. 2.5x). */
  public getZoomFactor(): number {
    return this.isAiming() ? this.zoomFactor : 1.0;
  }

  public isSprinting(): boolean {
    if (!this.gameplayActive) return false;
    return (
      this.keysDown.has('ShiftLeft') ||
      this.keysDown.has('ShiftRight') ||
      this.virtualSprintDown
    );
  }

  public consumeReload(): boolean {
    if (!this.gameplayActive) {
      this.reloadLatch = false;
      return false;
    }
    const v = this.reloadLatch;
    this.reloadLatch = false;
    return v;
  }

  public consumeJump(): boolean {
    if (!this.gameplayActive) {
      this.jumpLatch = false;
      return false;
    }
    const v = this.jumpLatch;
    this.jumpLatch = false;
    return v;
  }

  public consumeInteract(): boolean {
    if (!this.gameplayActive) {
      this.interactLatch = false;
      return false;
    }
    const v = this.interactLatch;
    this.interactLatch = false;
    return v;
  }

  /**
   * Consumes pause toggle request (valid even if checked at top of frame).
   */
  public consumePause(): boolean {
    const v = this.pauseLatch;
    this.pauseLatch = false;
    return v;
  }

  /**
   * Returns 1..5 if user pressed a weapon slot key/button since last consume, else null.
   */
  public consumeWeaponSlot(): number | null {
    if (!this.gameplayActive) {
      this.weaponSlotLatch = null;
      return null;
    }
    const slot = this.weaponSlotLatch;
    this.weaponSlotLatch = null;
    return slot;
  }

  /**
   * Returns +1 (next weapon), -1 (previous weapon), or 0.
   */
  public consumeWeaponCycle(): number {
    if (!this.gameplayActive) {
      this.weaponCycleLatch = 0;
      return 0;
    }
    const dir = this.weaponCycleLatch;
    this.weaponCycleLatch = 0;
    return dir;
  }

  // ============================================================================
  // Mobile / Virtual Multi-Touch API
  // ============================================================================

  /**
   * Sets virtual left-joystick vector.
   * @param x Strafe axis [-1..1] (-1 = left, +1 = right)
   * @param y Forward axis [-1..1] (+1 = forward/up, -1 = backward/down)
   */
  public setVirtualMove(x: number, y: number): void {
    if (!this.gameplayActive) {
      this.virtualMoveX = 0;
      this.virtualMoveY = 0;
      return;
    }
    this.virtualMoveX = Math.max(-1, Math.min(1, Number.isFinite(x) ? x : 0));
    this.virtualMoveY = Math.max(-1, Math.min(1, Number.isFinite(y) ? y : 0));
  }

  /**
   * Adds touch-pad camera drag delta (in pixels, matching mouse movementX/movementY).
   */
  public addLookDelta(dx: number, dy: number): void {
    if (!this.gameplayActive) return;
    if (Number.isFinite(dx)) this.lookDeltaX += dx;
    if (Number.isFinite(dy)) this.lookDeltaY += dy;
  }

  public setVirtualFire(held: boolean): void {
    if (!this.gameplayActive) {
      this.virtualFireDown = false;
      return;
    }
    if (held && !this.virtualFireDown) {
      this.firePressedLatch = true;
    }
    this.virtualFireDown = held;
  }

  public setVirtualAim(held: boolean): void {
    if (!this.gameplayActive) {
      this.virtualAimDown = false;
      return;
    }
    this.virtualAimDown = held;
  }

  public toggleVirtualAim(): boolean {
    if (!this.gameplayActive) {
      this.virtualAimDown = false;
      return false;
    }
    this.virtualAimDown = !this.virtualAimDown;
    return this.virtualAimDown;
  }

  public setVirtualSprint(held: boolean): void {
    if (!this.gameplayActive) {
      this.virtualSprintDown = false;
      return;
    }
    this.virtualSprintDown = held;
  }

  public toggleVirtualSprint(): boolean {
    if (!this.gameplayActive) {
      this.virtualSprintDown = false;
      return false;
    }
    this.virtualSprintDown = !this.virtualSprintDown;
    return this.virtualSprintDown;
  }

  public triggerVirtualReload(): void {
    if (!this.gameplayActive) return;
    this.reloadLatch = true;
  }

  public triggerVirtualJump(): void {
    if (!this.gameplayActive) return;
    this.jumpLatch = true;
  }

  public triggerVirtualInteract(): void {
    if (!this.gameplayActive) return;
    this.interactLatch = true;
  }

  /**
   * Selects weapon slot 1..5.
   */
  public triggerVirtualWeaponSlot(slot: number): void {
    if (!this.gameplayActive) return;
    const clamped = Math.round(slot);
    if (clamped >= 1 && clamped <= 5) {
      this.weaponSlotLatch = clamped;
    }
  }

  public triggerVirtualWeaponCycle(direction: 1 | -1 = 1): void {
    if (!this.gameplayActive) return;
    this.weaponCycleLatch = direction >= 0 ? 1 : -1;
  }

  public triggerVirtualPause(): void {
    this.emitPauseToggle();
  }

  public clearTransientInputs(): void {
    this.keysDown.clear();
    this.mouseFireDown = false;
    this.mouseAimDown = false;
    this.keyboardAimToggle = false;
    this.zoomFactor = 1.0;
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.virtualFireDown = false;
    this.virtualAimDown = false;
    this.virtualSprintDown = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.firePressedLatch = false;
    this.reloadLatch = false;
    this.jumpLatch = false;
    this.interactLatch = false;
    this.weaponSlotLatch = null;
    this.weaponCycleLatch = 0;
    this.wheelAccumulator = 0;
  }

  // ============================================================================
  // Internal DOM Event Handlers
  // ============================================================================

  private isInteractiveUiTarget(target: EventTarget | null): boolean {
    if (!target || !(target instanceof Element)) return false;
    return Boolean(
      target.closest(
        'button, input, select, textarea, a, [data-ui-interactive], [role="button"]'
      )
    );
  }

  private emitPauseToggle(): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastPauseTimestamp < 160) {
      return;
    }
    this.lastPauseTimestamp = now;
    this.pauseLatch = true;
    for (const listener of this.pauseListeners) {
      listener();
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    // Allow ESC to toggle pause during gameplay or close pause menu
    if (e.code === 'Escape') {
      this.emitPauseToggle();
      return;
    }

    if (!this.gameplayActive) {
      return;
    }

    // Ignore keyboard shortcuts if focus is inside a form input
    const activeTag =
      typeof document !== 'undefined' ? document.activeElement?.tagName : undefined;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
      return;
    }

    // Prevent browser page scroll on Space / Arrow keys / Tab inside CrazyGames iframe
    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Tab'
    ) {
      e.preventDefault();
    }

    this.keysDown.add(e.code);

    if (!e.repeat) {
      switch (e.code) {
        case 'KeyR':
          this.reloadLatch = true;
          break;
        case 'Space':
          this.jumpLatch = true;
          break;
        case 'KeyE':
          this.interactLatch = true;
          break;
        case 'KeyZ':
        case 'KeyV':
          this.keyboardAimToggle = !this.keyboardAimToggle;
          if (!this.keyboardAimToggle) this.zoomFactor = 1.0;
          break;
        case 'Equal':
        case 'NumpadAdd':
          if (!this.isAiming()) {
            this.keyboardAimToggle = true;
            this.zoomFactor = 1.25;
          } else {
            this.zoomFactor = Math.min(2.5, +(this.zoomFactor + 0.25).toFixed(2));
          }
          break;
        case 'Minus':
        case 'NumpadSubtract':
          if (this.zoomFactor > 1.0) {
            this.zoomFactor = Math.max(1.0, +(this.zoomFactor - 0.25).toFixed(2));
          } else {
            this.keyboardAimToggle = false;
          }
          break;
        case 'Digit1':
        case 'Numpad1':
          this.weaponSlotLatch = 1;
          break;
        case 'Digit2':
        case 'Numpad2':
          this.weaponSlotLatch = 2;
          break;
        case 'Digit3':
        case 'Numpad3':
          this.weaponSlotLatch = 3;
          break;
        case 'Digit4':
        case 'Numpad4':
          this.weaponSlotLatch = 4;
          break;
        case 'Digit5':
        case 'Numpad5':
          this.weaponSlotLatch = 5;
          break;
      }
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keysDown.delete(e.code);
  }

  private handleMouseDown(e: MouseEvent): void {
    if (!this.gameplayActive) return;

    // Do not fire weapon or hijack pointer when clicking HUD buttons (Pause, Skip Prep, Mobile HUD)
    if (this.isInteractiveUiTarget(e.target)) {
      return;
    }

    // Lock pointer on active gameplay canvas click for desktop players
    if (!this.isPointerLocked() && !this.isTouchDevice()) {
      this.requestPointerLock();
    }

    if (e.button === 0) {
      this.mouseFireDown = true;
      this.firePressedLatch = true;
    } else if (e.button === 2) {
      this.mouseAimDown = true;
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (e.button === 0) {
      this.mouseFireDown = false;
    } else if (e.button === 2) {
      this.mouseAimDown = false;
    }
  }

  private handleMouseMove(e: MouseEvent): void {
    if (!this.gameplayActive) return;
    if (!this.isPointerLocked()) return;

    const dx = Number.isFinite(e.movementX) ? e.movementX : 0;
    const dy = Number.isFinite(e.movementY) ? e.movementY : 0;
    // Guard against occasional Chromium pointer-lock warp spike (> 400px single event)
    if (Math.abs(dx) < 450 && Math.abs(dy) < 450) {
      this.lookDeltaX += dx;
      this.lookDeltaY += dy;
    }
  }

  private handleWheel(e: WheelEvent): void {
    if (!this.gameplayActive) return;
    if (this.isInteractiveUiTarget(e.target)) return;

    e.preventDefault();
    if (this.isAiming()) {
      this.wheelAccumulator += e.deltaY;
      if (Math.abs(this.wheelAccumulator) >= 24) {
        if (this.wheelAccumulator < 0) {
          this.zoomFactor = Math.min(2.5, +(this.zoomFactor + 0.25).toFixed(2));
        } else {
          this.zoomFactor = Math.max(1.0, +(this.zoomFactor - 0.25).toFixed(2));
        }
        this.wheelAccumulator = 0;
      }
      return;
    }
    this.wheelAccumulator += e.deltaY;
    if (Math.abs(this.wheelAccumulator) >= 30) {
      this.weaponCycleLatch = this.wheelAccumulator > 0 ? 1 : -1;
      this.wheelAccumulator = 0;
    }
  }

  private handleContextMenu(e: MouseEvent): void {
    if (this.gameplayActive || (this.targetElement && this.targetElement.contains(e.target as Node))) {
      e.preventDefault();
    }
  }

  private handlePointerLockChange(): void {
    const lockedNow = this.isPointerLocked();
    if (this.wasPointerLocked && !lockedNow) {
      // Clear held fire/aim when pointer unlocks
      this.mouseFireDown = false;
      this.mouseAimDown = false;
      // If pointer lock exited while gameplay was active and NOT initiated by us,
      // the player pressed ESC in browser -> trigger pause!
      if (this.gameplayActive && !this.programmaticUnlock) {
        this.emitPauseToggle();
      }
    }
    this.wasPointerLocked = lockedNow;
    if (lockedNow) {
      this.programmaticUnlock = false;
    }
  }

  private handleTouchMoveGuard(e: TouchEvent): void {
    if (this.gameplayActive) {
      e.preventDefault();
      return;
    }
    // In menus, allow scrolling inside explicitly scrollable panels while blocking pinch-zoom
    if (e.touches && e.touches.length > 1) {
      e.preventDefault();
      return;
    }
    const target = e.target;
    if (target instanceof Element) {
      const scrollable = target.closest(
        '[data-scrollable], .scrollable, .menu-scroll, .modal-body, .panel-content'
      );
      if (scrollable) {
        return;
      }
    }
    // Prevent elastic rubber-band bounce on root body
    if (e.cancelable) {
      e.preventDefault();
    }
  }
}
