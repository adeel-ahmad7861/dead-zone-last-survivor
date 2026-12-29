# DEAD ZONE: LAST SURVIVOR — Controls Guide

**Dead Zone: Last Survivor** supports both **Desktop (Keyboard + Mouse)** and **Mobile / Tablet Multi-Touch** controls with automatic input mode detection and conflict-free menu/pointer-lock handling.

---

## 1. Desktop Controls (Keyboard & Mouse)

| Input | Action | Notes |
| :--- | :--- | :--- |
| **W / A / S / D** (or Arrow Keys) | **Move Operator** | Omnidirectional movement relative to camera heading |
| **Mouse Movement** | **Rotate Camera / Aim** | Over-the-shoulder anti-clipping spring-arm camera (Pointer Lock active during combat) |
| **Left Mouse Button (LMB)** | **Fire Active Weapon** | Hold for automatic weapons (Assault Rifle, Heavy Cannon); click/hold for Pistol, Shotgun, Sniper |
| **Right Mouse Button (RMB)** | **Aim Down Sights (ADS)** | Tightens crosshair spread & zooms camera (activates mil-dot scope when wielding the SR-50 Sniper Rifle) |
| **R** | **Reload Weapon** | Replenishes magazine from reserve ammo (also triggers automatically on empty fire attempt) |
| **Left Shift** | **Tactical Sprint** | Increases movement speed while consuming Stamina (regenerates automatically when not sprinting) |
| **Spacebar** | **Jump / Vault** | Clears low debris and evades ground shockwaves |
| **1 – 5** (or Mouse Wheel) | **Switch Weapon** | `1` Pistol • `2` Assault Rifle • `3` Combat Shotgun • `4` Sniper Rifle • `5` Heavy Cannon (among unlocked weapons) |
| **E** | **Interact** | Collect Campaign Supply Crates, repair Power Generators, purge Bio-Nest Cysts, or activate Radio Uplinks when prompted |
| **ESC** | **Pause / Resume** | Immediately pauses simulation, releases mouse cursor, and opens the Tactical Pause Menu |

### Mouse Capture & Cursor Rules
- Entering active combat requests browser **Pointer Lock** on canvas click so 360° camera rotation never hits screen edges.
- Pressing **ESC**, opening **Pause**, **Settings**, **Game Over**, **Victory**, or triggering any **CrazyGames Ad** immediately releases Pointer Lock and restores the visible cursor with zero input leakage into gameplay.

---

## 2. Mobile & Tablet Multi-Touch Controls

Mobile controls activate automatically on touch-capable viewports (and can also be forced **On** or **Off** anytime in **Settings → Mobile Touch Controls**).

| Touch Control | Location | Behavior |
| :--- | :--- | :--- |
| **Virtual Movement Joystick** | Bottom-Left | Drag thumb from center to walk or push to outer ring to run in 360° |
| **Camera Look Touch Area** | Right Half of Screen | Swipe/drag anywhere on the right viewport area to rotate camera pitch & yaw smoothly |
| **FIRE Button** | Bottom-Right (Large Crimson Circle) | Hold to fire continuously; multi-touch safe while moving and aiming |
| **ADS (AIM) Button** | Bottom-Right Arc (Left of Fire) | Tap to toggle Aim Down Sights / Sniper Scope zoom |
| **RELOAD Button** | Right Arc (Above ADS) | Tap to reload current magazine |
| **JUMP Button** | Right Arc (Above Fire) | Tap to jump |
| **SPRINT Button** | Right Arc (Inner Left) | Tap to toggle Tactical Sprint |
| **INTERACT Button** | Contextual Amber Button | Appears/highlights when within range of Campaign objectives (`[E]` equivalent) |
| **Weapon Strip (`1`–`5`)** | Bottom-Right HUD Strip | Tap any unlocked weapon slot directly to switch weapons |
| **PAUSE (`II`) Button** | Top-Right HUD Corner | Tap to pause gameplay and access Settings or Main Menu |

### Browser Safeguards on Mobile
- `touch-action: none`, `overscroll-behavior: none`, and `user-scalable=no` prevent accidental pull-to-refresh, pinch-zoom, or page scrolling during intense multi-touch combat.
- Controls dynamically scale via responsive `clamp()` sizing and respect `env(safe-area-inset-*)` notches in both landscape and portrait orientations.
