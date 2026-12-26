# Mecha War: art still wanted (26 Dec 2026, v0.0.065)

For Gemini (or anyone making pictures). Only set 4 is left.

**Done, nothing wanted:** all 18 legends, all 16 backpacks, all 13 weapons, all parts.

## Rules for every set
- **Original designs only.** No V-shaped crest or horns on the forehead, no white face with two eyes, a chin piece and cheek vents, no logos, no lettering, nothing copied from an anime or game.
- File names exactly as in the tables. The game finds them by name: **do not change any code and do not rebuild `docs/`**. Start from the latest `main`.
- Big originals (1024 px) go in `Old Data/`, never in `src/`.

## Sets 1, 2 and 3 — done 26 Dec (PRs #106, #108, #109, #110)
All are in the game: the battlefield, both faction ships and `ship-arb`, the redone Hangar suits, `part-head`, `w-claw` and the six aces from above. The game's copies were trimmed to their edges and saved as WebP (2.6 MB down to about 0.4 MB); the originals are in `Old Data/sprites-originals/`.

Rules for every picture seen from above: **straight above**, no perspective; **light from directly overhead**, because the map turns; **real transparent background**, trimmed to the edges, no pink rim; save as **WebP, quality about 85**.

## Set 4: ordinary suits and small things (8) — goes in `src/assets/sprites/`
128 px long, WebP with a transparent background, **straight above, facing right**, in the same drawn style as the six `hero-*.webp` (pale armour, dark bold outline) but plainer: mass-produced suits with fewer parts. The game colours pale armour in the side's colour by itself, so **no blue or red paint**. They are about 10 px on screen: big simple shapes, one clear weapon each.
`suit-A.webp` assault (machine gun) · `suit-M.webp` melee (axe and shield) · `suit-H.webp` heavy (gatling, wide) · `suit-S.webp` sniper (long rifle) · `suit-B.webp` artillery (back cannon) · `suit-T.webp` support (repair arm) · `turret.webp` old defence turret · `pile.webp` scrap pile.

## Later, only if Rafael asks
- Hangar suits that change with the generation: `<frame>-g4.jpg`, `<frame>-g7.jpg`, `<frame>-g10.jpg` and so on. The game already looks for these names.
- Pilot faces: the game has no place for them yet, so the program has to change first.
