# DEAD ZONE: LAST SURVIVOR

## Professional Unity WebGL Game Development Prompt

### CrazyGames Submission-Ready 3D Zombie Survival Game

**Purpose:** Build an original, polished 3D zombie survival game for
browser play and prepare it for CrazyGames QA submission. This is a
complete development brief, not a request for a menu-only prototype.

------------------------------------------------------------------------

## 1. Game concept

The world has been devastated by a mysterious zombie outbreak. The
player is one of the last survivors trapped in an abandoned city.
Survive increasingly dangerous zombie waves, collect resources, discover
weapons, upgrade equipment, and last as long as possible.

-   **Genre:** 3D third-person action, survival, wave shooter,
    single-player.
-   Create original mechanics, characters, maps, sounds, and visual
    identity.
-   Do not copy copyrighted characters, maps, sounds, or assets.

## 2. Technology and project structure

-   Use a Unity LTS version compatible with the current CrazyGames SDK
    and WebGL requirements; verify compatibility before production.
-   Use C#, a WebGL-compatible rendering pipeline (such as URP after
    verifying the target Unity version), desktop and mobile input,
    optimized UI, object pooling, and ScriptableObjects for configurable
    data.
-   Suggested folders:
    -   `Assets/Animations`
    -   `Assets/Audio`
    -   `Assets/Materials`
    -   `Assets/Models`
    -   `Assets/Prefabs` (Player, Zombies, Weapons, Environment, UI)
    -   `Assets/Scenes`
    -   `Assets/Scripts` (Core, Player, Combat, Weapons, Enemies, AI,
        Waves, Progression, UI, Audio, SaveSystem, CrazyGames)
    -   `Assets/Settings`
    -   `Assets/Textures`
-   Keep code modular, reusable, documented, and free of unnecessary
    dependencies.
-   Do not put secrets or private API keys in client code.

## 3. Core gameplay and player

Build a third-person survival shooter with smooth movement, sprinting,
camera rotation, aiming, shooting, reloading, weapon switching, pickups,
interaction, damage, death, and restart.

-   Use responsive movement and a camera that follows the player without
    clipping through walls.
-   Provide appropriate idle, walk/run, sprint, aim, shoot, reload,
    damage, and death animations.
-   Make controls predictable and responsive.
-   Prevent input conflicts between gameplay and menus.

## 4. Zombie enemy system

Create at least five original enemy archetypes:

1.  **Walker:** slow, basic melee attack, low health.
2.  **Runner:** fast, aggressive, low-to-medium health.
3.  **Tank:** slow, high health, heavy damage.
4.  **Exploder:** approaches the player and detonates within a proximity
    radius.
5.  **Mutant:** stronger special abilities, introduced in later waves.

Each enemy needs health, damage reactions, death behavior, navigation,
obstacle avoidance, attack range checks, attack cooldowns, target
tracking, and suitable audio.

Use efficient AI update intervals and object pooling. Do not let enemy
AI cause excessive CPU usage.

## 5. Wave survival system

Implement wave announcements, enemy counters, spawn management,
wave-completion notifications, preparation periods, rewards, and
next-wave countdowns.

Suggested progression:

-   Wave 1: basic zombies.
-   Wave 2: more enemies.
-   Wave 3: introduce runners.
-   Wave 4: introduce tanks.
-   Wave 5: mini-boss.
-   Waves 6--9: mixed enemies.
-   Wave 10: boss.
-   Continue with progressively increasing difficulty.

Never spawn enemies unfairly close to the player. Difficulty must rise
progressively without becoming impossible.

## 6. Weapons and combat

Implement five weapon categories:

1.  **Pistol:** starting weapon.
2.  **Assault rifle:** automatic fire, medium damage, high fire rate.
3.  **Shotgun:** multiple projectiles, high close-range damage.
4.  **Sniper rifle:** high single-shot damage, slow fire rate.
5.  **Heavy weapon:** powerful special weapon with limited ammunition.

Every weapon needs firing, reloading, magazine and reserve ammo, fire
rate, recoil, hit detection, damage calculation, muzzle flash, impact
effects, and sound.

Allow weapon switching and unlocks through progression or survival
credits. Avoid excessive projectile instantiation; use pooling where
appropriate.

## 7. Health and survival

-   Implement player health, armor, damage feedback, health pickups,
    death handling, and a clear game-over flow.
-   Health regeneration must be configurable and disabled unless
    intentionally designed.
-   Temporary post-hit invulnerability may be used where appropriate.
-   Give clear visual and audio feedback when the player takes damage.

## 8. Map and environment

Create an original abandoned-city map with damaged streets, buildings,
barricades, military checkpoints, supply crates, destroyed vehicles,
lighting, decorations, enemy spawn areas, safe zones, and combat arenas.

Keep the playable combat area readable and appropriately sized. Use
baked lighting, efficient materials, LODs, and other suitable
optimizations. Avoid unnecessarily large maps.

## 9. Game modes

Implement three genuinely playable modes:

### Survival

-   Endless waves and increasing difficulty.
-   Score and kill tracking.
-   Survival time and saved high score.

### Campaign

-   10 handcrafted missions.
-   Specific objectives and varied enemy combinations.
-   Mission completion rewards and progressive unlocks.

### Boss Rush

-   Special boss encounters with unique attack patterns.
-   Limited resources.
-   Rewards for completing bosses.

Do not show menu options for modes that are only placeholders.

## 10. Progression and rewards

Implement player experience and levels, survival credits, weapon unlocks
and upgrades, character skins, daily missions, achievements, high
scores, lifetime kills, and best survival time.

Balance rewards so progression feels meaningful. Persist progress
locally using an appropriate browser-compatible save approach.

Validate save data and recover safely from missing or corrupted data. Do
not present unverified local scores as trusted competitive leaderboard
scores.

## 11. UI and user experience

Use a premium dark military visual style: charcoal and black surfaces,
muted red accents, orange warning indicators, clear typography, subtle
animations, and consistent iconography.

### Main menu

-   Original logo and animated background.
-   Play, Game Modes, Weapons, Upgrades, Missions, Statistics, Settings,
    and Credits.

### Gameplay HUD

-   Health, armor, weapon, ammo, reload indicator.
-   Wave, remaining zombies, timer, kill counter, credits.
-   Crosshair and pause button.

### Pause menu

-   Resume, Restart, Settings, Main Menu.

### Game Over screen

-   Final score, waves survived, kills, survival time, rewards.
-   Retry and Main Menu.

### Victory screen

-   Mission completion, rewards, statistics, Continue.

Every visible button must work. Support multiple screen resolutions and
aspect ratios.

## 12. Desktop controls

-   **W/A/S/D:** Move.
-   **Mouse:** Camera.
-   **Left Mouse Button:** Shoot.
-   **Right Mouse Button:** Aim.
-   **R:** Reload.
-   **Shift:** Sprint.
-   **Space:** Jump, if enabled.
-   **1--5:** Select weapon.
-   **ESC:** Pause.
-   **E:** Interact.

Manage mouse capture and cursor visibility correctly when entering and
leaving menus.

## 13. Mobile controls

Provide a left virtual joystick for movement, right-side touch area for
camera, and dedicated buttons for shooting, aiming, reloading, weapon
switching, sprinting, and pausing.

-   Scale controls according to screen size.
-   Support multi-touch.
-   Prevent accidental browser scrolling and unwanted page zoom.
-   Ensure controls do not overlap or block one another.

## 14. Audio and visual effects

Use original or appropriately licensed audio for ambience, music,
zombies, weapons, reloads, footsteps, attacks, player damage,
explosions, wave announcements, and menu interactions.

Add muzzle flashes, bullet impacts, restrained stylized hit effects,
enemy reactions, explosions, damage indicators, particles, and
transitions.

Provide separate music and sound volume settings. Ensure audio begins
correctly after browser user interaction and respects mute state.

## 15. CrazyGames SDK integration

Integrate the official CrazyGames SDK using its supported Unity/WebGL
integration and current documentation. Do not invent SDK methods or
simulate successful calls.

Implement supported lifecycle features such as loading start/stop and
gameplay start/stop. Synchronize mute state. Use midroll ads only at
appropriate safe moments and rewarded ads only when the player
explicitly requests a reward.

Use authentication, cloud saves, and leaderboards only when officially
supported, configured, and genuinely integrated.

-   Never interrupt active combat with ads.
-   Pause and resume gameplay safely around ads.
-   Keep the game playable if optional SDK services fail.
-   Verify every SDK callback and behavior in the actual CrazyGames
    testing environment.

## 16. WebGL performance

Target 60 FPS where hardware allows, while prioritizing stable play on
ordinary desktop and mobile browsers and fast initial loading.

-   Use object pooling.
-   Use low-cost shaders and optimized materials and meshes.
-   Compress textures.
-   Use LODs and baked lighting.
-   Reduce real-time shadows.
-   Optimize enemy AI.
-   Control particle counts and audio sources.
-   Minimize allocations.
-   Avoid unnecessary `Update()` calls and expensive LINQ in gameplay
    loops.
-   Optimize UI Canvas rebuilds.
-   Exclude unused assets from builds.

Document practical WebGL memory, compression, and build settings. Do not
remove essential gameplay to improve performance.

## 17. Quality assurance

Test:

-   Movement, camera, shooting, reloading, weapon switching.
-   Enemy AI, spawning, attacks, damage, health, death, restart.
-   Wave progression, bosses, mission completion, rewards.
-   Every menu button, pause/resume, restart, settings, volume,
    resizing, touch controls.
-   SDK initialization, gameplay/loading lifecycle, ad requests and
    callbacks, mute synchronization, optional-service failures.
-   Supported desktop and mobile browsers/devices.
-   Multiple simultaneous zombies, long sessions, memory use, frame
    rate, loading, and browser console errors.

Do not mark a test as passed unless it was actually executed. Record
environment, steps, expected result, actual result, and status.

## 18. CrazyGames submission preparation

Prepare a valid Unity WebGL build with correct HTML5 configuration and
verified SDK integration.

Ensure:

-   Fast loading and functional gameplay.
-   No mandatory external registration.
-   No broken links or unnecessary dependencies.
-   No unauthorized ads.
-   No unlicensed copyrighted assets.
-   No misleading buttons or unfinished features.
-   No debug UI.
-   Accurate game description.
-   Original game icon and high-quality screenshots.
-   Clear gameplay instructions.
-   Suitable orientation and accurate content/age information.

Check current CrazyGames publishing requirements before submission. A
successful local build does not guarantee QA approval.

## 19. Final deliverables

Deliver:

1.  Complete Unity project source.
2.  C# scripts and organized assets.
3.  Scenes and prefabs.
4.  Configured project settings.
5.  WebGL build.
6.  CrazyGames SDK integration.
7.  README and installation instructions.
8.  Desktop and mobile controls guide.
9.  QA report.
10. Performance report.
11. Submission checklist.
12. ZIP archive of the complete source project.

Clearly identify third-party assets and their licenses. Include only
files that are actually present and tested.

## 20. Development workflow and acceptance criteria

Develop in controlled phases:

1.  Project structure, player controller, camera, playable combat arena.
2.  Weapons, shooting, damage, enemy AI.
3.  Wave management, survival progression, boss fights.
4.  Game modes, missions, upgrades, rewards.
5.  Polished UI, animations, audio, mobile controls.
6.  CrazyGames SDK and browser lifecycle integration.
7.  WebGL optimization and bug fixing.
8.  Complete QA and final submission package.

At the end of every phase, compile the project, fix errors, test actual
gameplay, report completed features and remaining issues, and do not
proceed while core systems are broken.

**Acceptance criteria:** The game must be genuinely playable, stable,
original, responsive, and tested in a real browser WebGL build. Do not
deliver a menu-only prototype, fake gameplay, incomplete systems, or
untested SDK integration.

------------------------------------------------------------------------

## Official reference documentation

-   CrazyGames Developer Documentation: https://docs.crazygames.com/
-   Unity WebGL Manual: https://docs.unity3d.com/Manual/webgl.html
