# Mecha War: art list (27 Dec 2026, v0.0.069)

For Gemini (or anyone making pictures). **Wanted now: sets 7, 8 and 9, in that order.** One pull request each.

**Done, nothing wanted:** all 18 legends, all 16 backpacks, all 18 weapons, all parts (small display pictures).

## Rules for every set
- **Original designs only.** No V-shaped crest or horns on the forehead, no white face with two eyes, a chin piece and cheek vents, no logos, no lettering, nothing copied from an anime or game.
- File names exactly as in the tables. The game finds them by name: **do not change any code and do not rebuild `docs/`**. Start from the latest `main`.
- Big originals (1024 px) go in `Old Data/`, never in `src/`.

## The layered suit: the trial worked, so make the rest — goes in `src/assets/layers/`
The Hangar now puts the hangar, the backpack, the body and the weapon on top of each other, so the picture shows what the player really fitted. Delivered and in the game: `bay.jpg`, `body-general.webp`, `w-rifle.webp`, `w-saber.webp`, `bp-thr.webp` (PR #117). **They are the reference: match their camera, light and finish exactly.**

Rules for sets 7 to 9:
- **Same camera**: straight on, no tilt. **Same light**: soft, from above and slightly in front. The same realistic, worn, off-white and dark metal.
- **WebP, quality about 85, real transparent background**, 1024 px on the longest side, trimmed to the edges, no pink rim, no floor, no shadow, no stand, no hands.
- The small display picture in `src/assets/gear/` (`w-<name>.jpg`, `bp-<name>.jpg`) shows what each thing looks like: draw the **same object** from the new angle.
- If the picture limit runs out, send what is finished: a missing file breaks nothing.

## Set 7: weapons (15 pictures) — make these first
**Exact side view, level, muzzle or blade to the LEFT, grip or handle at the RIGHT.** A gun's pistol grip must be clear and easy to see, because the fist is put on it.

| File | Subject |
|---|---|
| `w-gsw.webp` | Great sword (left over from the trial) |
| `w-mg.webp` | Machine gun |
| `w-gat.webp` | Gatling |
| `w-sct.webp` | Scatter cannon |
| `w-bazooka.webp` | Bazooka |
| `w-snp.webp` | Sniper rifle |
| `w-art.webp` | Artillery cannon |
| `w-mlr.webp` | Lock-on launcher |
| `w-lbc.webp` | Long beam cannon |
| `w-rlg.webp` | Rail cannon |
| `w-twn.webp` | Twin beam rifle |
| `w-axe.webp` | Heat axe: axe head at the left end, handle running right |
| `w-claw.webp` | Rending claws: the claw glove from the side, claws to the left, open cuff at the right |
| `w-lnc.webp` | Beam lance: blade at the left end, the whole shaft in the picture |
| `w-whp.webp` | Heat whip: handle at the right, the whip running left in one loose wave, not coiled |

## Set 8: backpacks (15 pictures)
**Seen from the front, behind a suit that is not drawn**, like `bp-thr.webp`: left and right halves alike, a plain dark joint in the middle (the body covers it), and **wide**, so the interesting parts stand out past the shoulders and above them.

| File | Subject |
|---|---|
| `bp-fng.webp` | Blade drone rack: blades standing up like a fan (left over from the trial) |
| `bp-mis.webp` | Missile pod: a box launcher over each shoulder, tubes facing the viewer |
| `bp-drn.webp` | Drone rack: small drones docked on two arms |
| `bp-rep.webp` | Repair module: folded repair arms and tanks |
| `bp-grd.webp` | Barrier drones: flat shield plates docked on both sides |
| `bp-bit.webp` | Beam drone rack: small gun pods docked in a row on each side |
| `bp-tal.webp` | Tail blade: a segmented cable that curves up over one shoulder, blade at its tip |
| `bp-wir.webp` | Wired claw pods: one claw on each side, cable coiled behind it |
| `bp-bom.webp` | Burst drone rack: three round drones on each side |
| `bp-vol.webp` | Volley pod rack: four small gun pods on each side |
| `bp-fin.webp` | Fin pod rack: three long fins on each side, spread out |
| `bp-swd.webp` | Sword pod rack: three sword-shaped pods on each side, points down and outwards |
| `bp-map.webp` | MAP launcher: one very big launch tube standing up behind one shoulder |
| `bp-sat.webp` | Satellite cannon: one very long barrel up over one shoulder, folded panels on both sides |
| `bp-shd.webp` | Heavy shield. **Different from the rest:** only the shield, seen from its front, standing upright. The game puts it on the left arm, in front of the suit. |

## Set 9: bodies (5 pictures)
Each one is the frame from `src/assets/hangar/<frame>.jpg` in **exactly the pose of `body-general.webp`**: full body, facing the viewer, legs apart, right arm (left side of the picture) bent with the fist closed in front of the hip, left arm hanging with the fist closed, both fists clear of the body. **Empty hands, no weapon, no shield, no backpack.**

`body-blade.webp`, `body-marksman.webp`, `body-raider.webp`, `body-fortress.webp`, `body-multilock.webp`

## Sets 1 to 6 — done (26 and 27 Dec 2026, PRs #106, #108, #109, #110, #112, #116, #117)
The battlefield, three motherships, the redone Hangar suits, `part-head`, `w-claw`, six aces and six squad suits from above, the turret and the scrap pile, five new weapon icons, the layer trial. Big originals are in `Old Data/sprites-originals/`.

Rules for every picture seen from above: **straight above**, no perspective; **light from directly overhead**, because the map turns; **real transparent background**, trimmed to the edges, no pink rim; save as **WebP, quality about 85**.

## Later, only if Rafael asks
- Hangar suits that change with the generation: `<frame>-g4.jpg`, `<frame>-g7.jpg`, `<frame>-g10.jpg` and so on. The game already looks for these names.
- Pilot faces: the game has no place for them yet, so the program has to change first.
