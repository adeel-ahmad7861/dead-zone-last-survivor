Rebuild the UI to match the Figma frames. The file names tell you which screen each image is for. Ignore every frame starting with OLD_.

FLOW
01_Loading_Screen (real progress bar) -> 02_Intro_Video_Storyboard (about 12 seconds, first visit only, Skip button from the first second) -> 03_Home_Screen.
The tabs 04-13 open from the home screen with a short slide and fade.

INTRO (build in-engine with Three.js camera moves, or play a video file if I add public/video/intro.mp4). About 2 seconds per shot:
1 Quarantine fails, sirens. 2 The outbreak, crowd and soldiers. 3 City falls, fire. 4 Survivor opens his eyes. 5 He loads a rifle. 6 DEAD ZONE title over the horde.
Start sound only after the first user click.

RULES
- Picture-first: cards, icons, medals, rings and thumbnails, with as little text as possible. Show descriptions on hover or tap.
- Images are layout and style references. Take all names, numbers, prices and progress from the game code, never from the images.
- One palette on every screen: background #05080A, text #E8ECEE, red #FF4A3D, amber #FFB23E. Replace any blue accents seen in the references.
- Weapons are exactly: M9 Tactical, MK-18 Assault Rifle, M870 Combat Shotgun, SR-50 Marksman, XM-90 Rotary Cannon.
- Card artwork must be separate image files in public/ui, not one screenshot used as a background. Text and buttons stay real HTML.
- Keep all existing features, including ones the images leave out (reset save data, touch controls).
- One screen at a time; wait for my "next". Start with 03_Home_Screen.
