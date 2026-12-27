# Mecha War: art list (27 Dec 2026, v0.0.068)

For Gemini (or anyone making pictures). **Wanted now: set 5, then set 6.** One pull request each.

**Done, nothing wanted:** all 18 legends, all 16 backpacks, the first 13 weapons, all parts.

## Rules for every set
- **Original designs only.** No V-shaped crest or horns on the forehead, no white face with two eyes, a chin piece and cheek vents, no logos, no lettering, nothing copied from an anime or game.
- File names exactly as in the tables. The game finds them by name: **do not change any code and do not rebuild `docs/`**. Start from the latest `main`.
- Big originals (1024 px) go in `Old Data/`, never in `src/`.

## Set 5: five new weapons (5 pictures) — goes in `src/assets/gear/`
256 × 256 JPG, the same dark display stand, camera and light as the other `w-*.jpg` there.

| File | Subject |
|---|---|
| `w-sct.jpg` | **Scatter cannon**: a short, thick mecha shotgun, four wide barrels in a square, orange `#fdba74` glow inside the muzzles. |
| `w-lnc.jpg` | **Beam lance**: a long two-handed pole weapon, dark metal shaft, long narrow glowing blade in pale cyan `#a5f3fc`. Laid across the picture corner to corner. |
| `w-whp.jpg` | **Heat whip**: a heavy grip with a segmented metal whip in a loose coil, the segments glowing orange `#fb923c` towards the tip. |
| `w-rlg.jpg` | **Rail cannon**: a very long two-handed gun, two parallel flat rails with a gap between them, big capacitor blocks at the back, white-blue arcs in the gap. |
| `w-twn.jpg` | **Twin beam rifle**: one long rifle with two barrels side by side and one large power cell, soft magenta `#f0abfc` light at both muzzles. |

## Set 6: a suit put together from layers — a trial of 7 pictures — goes in `src/assets/layers/` (new folder)
**Why:** today every Hangar suit is one finished picture, so it holds the same gun whatever the player fits. With layers the game puts the background, the backpack, the body and the weapon on top of each other, and any weapon goes with any backpack. If this trial looks right, the rest follows (5 more bodies, 15 more weapons, 14 more backpacks). **Make only these 7 first.**

Rules for this set:
- **Same camera for all of it**: straight on, at chest height, no tilt. **Same light**: soft, from above and slightly in front. Same realistic, worn, off-white metal look as the pictures in `src/assets/hangar/`.
- Everything except the background is a **WebP with a real transparent background**, 1024 px on its longest side, trimmed to its edges, no pink rim, no floor, no shadow on the ground.

| File | Subject |
|---|---|
| `bay.jpg` | 1024 × 1024. The empty hangar from the pictures in `src/assets/hangar/`: same room, same light, clear floor in the middle, **no robot**. |
| `body-general.webp` | The general frame from `general.jpg`, full body, facing the viewer, **empty hands, no gun, no shield, no backpack**. Its right arm (left side of the picture) is bent, with the fist closed in front of the hip as if round a handle, clear of the body. The left arm hangs down, fist closed, also clear of the body. |
| `w-rifle.webp` | The beam rifle from `w-rifle.jpg`, **exact side view**, muzzle to the left, level. |
| `w-saber.webp` | A lit beam saber, exact side view, handle at the right end, blade to the left, level. |
| `w-gsw.webp` | The great sword from `w-gsw.jpg`, exact side view, handle at the right end, blade to the left, level. |
| `bp-thr.webp` | The extra thrusters **as seen from the front, behind a suit that is not drawn**: a wide pair of thruster pods, so they show past the shoulders. |
| `bp-fng.webp` | The blade drone rack seen the same way: a wide rack with the blades standing up like a fan. |

## Sets 1 to 4 — all done (26 and 27 Dec 2026, PRs #106, #108, #109, #110, #112)
The battlefield, three motherships, the redone Hangar suits, `part-head`, `w-claw`, six aces and six squad suits from above, the turret and the scrap pile. Big originals are in `Old Data/sprites-originals/`.

Rules for every picture seen from above: **straight above**, no perspective; **light from directly overhead**, because the map turns; **real transparent background**, trimmed to the edges, no pink rim; save as **WebP, quality about 85**.

## Later, only if Rafael asks
- Hangar suits that change with the generation: `<frame>-g4.jpg`, `<frame>-g7.jpg`, `<frame>-g10.jpg` and so on. The game already looks for these names.
- Pilot faces: the game has no place for them yet, so the program has to change first.
