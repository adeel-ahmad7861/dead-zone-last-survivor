# Credits & Asset Attributions

## Engine & Platform
- **Three.js** — MIT License (https://threejs.org/)
- **Vite** — MIT License (https://vitejs.dev/)
- **CrazyGames HTML5 SDK v3** — CrazyGames Platform SDK

## 3D Models (User-Supplied, Compressed for Runtime)
- `public/models/dragon.glb` — Optimized from `Dragon.glb` (original preserved in `assets_source/models_originals/`).
- `public/models/demon_king.glb` — Decimated & optimized from `demon_king_-_png_to_stl_-_snapshapy.glb` (original preserved in `assets_source/models_originals/`).
- `public/models/wreck_patrol.glb` — Decimated, de-badged (brand logos/plates removed), and weathered from `2013_ford_shelby_gt500_-_patrol.glb` (original preserved in `assets_source/models_originals/`).
- `public/models/wreck_fastback.glb` — Decimated, de-badged (brand logos/plates removed), and weathered from `2022_shotgun_67_mustang_fastback_weaver_customs.glb` (original preserved in `assets_source/models_originals/`).
- `public/models/mixamo/` — Rigged Mixamo `v7700` FBX character (`character.fbx`) and 5 lightweight zombie animation clips (`zombie_idle`, `zombie_walk`, `zombie_run`, `zombie_attack`, `zombie_death`); all original FBX packs preserved in `assets_source/mixamo_originals/`.

## Procedural PBR Materials, HDRI Sky & Audio
- Ground, asphalt, concrete, brick, hazard steel, and PMREM HDRI-style twilight sky environment are generated procedurally in-engine (`PBRTextureForge.ts` and `RenderPipeline.ts`, zero third-party copyright).
- Background music tracks in `public/audio/music/` and intro video `public/video/intro.mp4` are user-supplied.
