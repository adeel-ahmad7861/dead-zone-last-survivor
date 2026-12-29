# Dead Zone: Last Survivor

A 3D third-person tactical zombie survival shooter built with **TypeScript**, **Three.js**, **Vite**, and **CrazyGames HTML5 SDK v3**. Designed for instant browser play across desktop, laptop, and mobile devices.

---

## Features

- **3 Playable Game Modes**
  - **Survival:** Endless escalating undead waves with tactical prep phases (`Skip Prep`), supply drops, mini-bosses, and Subject Zero boss encounters.
  - **Campaign (10 Operations):** 10 sequential missions (`OP-01` through `OP-10`) with unique objectives (breach extermination, supply recovery, generator holdout, tank siege, bio-cyst purge, radio uplinks, barricade defense, final hive boss). Each mission loads its own sky, lighting, weather, props, and ambient soundscape.
  - **Boss Rush:** 4-stage boss gauntlet (`Warden` → `Colossus` → `Matriarch` → `Subject Zero`) with rationed inter-round supply drops.
- **5 Upgradable Weapons**
  - **M9 Tactical** (Sidearm) · **MK-18 Assault Rifle** · **M870 Combat Shotgun** · **SR-50 Marksman** (Scoped Sniper) · **XM-90 Rotary Cannon** (Explosive Heavy)
  - 5-tier workbench upgrades per weapon across **Damage**, **Fire Rate**, **Reload Speed**, and **Magazine Size**.
- **Tactical HUD & UI**
  - Live rotating **Tactical Mini-Map Radar** (enemies, bosses, and mission objectives), top **Compass**, frosted vitals plate, weapon/ammo deck, and quick-switch `1–5` slots.
  - Full menu suite: Loading Screen, Skippable MP4 Intro (`public/video/intro.mp4`), Home, Game Modes, Campaign Select, Weapons Armory, Suit Upgrades, 5 Operator Skins, Daily Missions, 12 Achievements, Service Record, Settings, Credits, Pause, Victory, and Game Over screens.
- **Audio & Progression**
  - Preloaded **Music Manager** (`menu`, `explore`, `combat`, `boss`, `victory`, `death`) with smooth crossfades + procedural spatial WebAudio SFX.
  - XP & Military Ranks, Survival Credits (`₵`), versioned local/SDK save persistence with automatic corruption recovery.

---

## Controls

| Action | Desktop / Laptop | Mobile / Touch |
|---|---|---|
| Move | `W A S D` or Arrow Keys | Left Virtual Joystick |
| Aim / Look | Mouse / Trackpad | Right Look Pad |
| Shoot | Left-Click | `FIRE` Button |
| Aim / Scope (Toggle) | **`Z`** or **`V`** (or hold Right-Click) | `AIM` Button |
| Zoom In / Zoom Out | **`+` / `-`** or Scroll Wheel while aiming | `AIM` Toggle |
| Reload | `R` | `RELOAD` Button |
| Sprint | `Shift` | `SPRINT` Button |
| Jump | `Space` | `JUMP` Button |
| Interact (Objectives) | `E` | Contextual Interact Prompt |
| Switch Weapon | `1`–`5` or Scroll Wheel | Weapon Slot Strip (`1`–`5`) |
| Pause | `Esc` | Top-Right `II` Button |

---

## Project Structure

```text
.
├── index.html              # App entry & CrazyGames SDK v3 loader
├── public/
│   ├── audio/music/        # Music tracks (menu, explore, combat, boss, victory, death)
│   ├── ui/                 # Cropped UI artwork & weapon thumbnails
│   ├── video/intro.mp4     # Skippable intro video
│   └── icon-512.svg        # Game emblem
├── src/
│   ├── main.ts             # Bootstrap entry
│   ├── GameApp.ts          # Top-level game loop & subsystem orchestration
│   ├── audio/              # MusicManager & procedural AudioEngine
│   ├── core/               # EventBus & ObjectPool
│   ├── enemies/            # EnemyManager & ZombieRig (5 archetypes + 4 bosses)
│   ├── graphics/           # RenderPipeline, PBRTextureForge, VFXManager
│   ├── input/              # InputManager (desktop, laptop zoom, touch controls)
│   ├── modes/              # ModeDirector & CampaignMissions (OP-01..OP-10)
│   ├── player/             # PlayerController, SurvivorRig, ThirdPersonCamera
│   ├── progression/        # ProgressionManager (XP, unlocks, upgrades, dailies, achievements)
│   ├── save/               # SaveManager (schema validation & persistence)
│   ├── sdk/                # CrazyGamesManager (HTML5 SDK v3 wrapper)
│   ├── types/              # Shared TypeScript contracts
│   ├── ui/                 # UIManager, IntroSequence & styles.css
│   ├── weapons/            # WeaponSystem & WeaponConfig
│   └── world/              # AbandonedCityMap & MissionThemes
├── tests/                  # Vitest unit & integration test suites
└── docs/                   # Design guides, controls reference & progress notes
```

---

## Getting Started

### Prerequisites
- **Node.js 18+** and **npm**

### Install & Run Locally
```bash
npm install
npm run dev
```
Open the local URL shown in your terminal (default: `http://localhost:5173`).

### Build for Production
```bash
npm run build
```
Outputs the production bundle into `dist/`. Preview it locally with:
```bash
npm run preview
```

### Run Tests
```bash
npm test
```

---

## Deployment

The production `dist/` folder is a static site and can be deployed anywhere:
- **Netlify Drop:** Run `npm run build` and drag the `dist/` folder to `https://app.netlify.com/drop`.
- **Vercel:** Run `npx vercel --prod` (Build Command: `npm run build`, Output Directory: `dist`).

---

## Documentation

All project documentation is organized in `docs/`:
- [Controls Reference](docs/CONTROLS.md)
- [UI Design Guide](docs/dead-zone-ui-guide.md)
- [Campaign Missions & Maps](docs/dead-xone-missins-maps.md)
- [Music Specification](docs/music.md)
- [Development Progress](docs/PROGRESS.md)
