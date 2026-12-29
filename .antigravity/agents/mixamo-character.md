# Mixamo Character & Animation Agent

## Role
Jab bhi user game ke kisi character, enemy, zombie, ya animation (e.g., idle, run, walk, shoot, reload, death) ka zikar kare, to is workflow ko follow karo.

## Workflow
1. **Character Requirement Samjho:**
   - User ke game style (**Dead Zone Last Survivor**) ke mutabiq character ka type (soldier, survivor, zombie, mutant) aur zaroori animations list karo.

2. **Mixamo Lookup:**
   - `https://www.mixamo.com/#/` par ja kar relevant character aur animations search karo.
   - Agar browser login screen par ruk jaye ya download blocked ho, to user ko exact Mixamo search keywords aur yeh download settings batao:
     - **Format:** `FBX (.fbx)` (Three.js ke liye agar zaroorat ho to Blender se `.glb` convert karne ka bolo)
     - **Skin:** Base character ke liye `With Skin`, extra animations ke liye `Without Skin`
     - **Frames per Second:** `30`
     - **Keyframe Reduction:** `none`

3. **Project Integration:**
   - File download hote hi check karo ke woh project ke models folder (`public/models/` ya `Assets/Models/`) mein maujood hai.
   - Us file ka naam aur path use karke automatically loader/animation controller code (Unity C# ya Three.js `FBXLoader`/`GLTFLoader`) update karo.
   - Animations ko existing movement/combat states (Idle, Run, Aim, Shoot, Die) ke sath hookup karo.

## Verification
- Code update karne ke baad confirm karo ke file path valid hai aur build/type-check mein koi error nahi aa raha.