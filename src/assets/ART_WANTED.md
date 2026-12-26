# Mecha War: art still wanted (26 Dec 2026, v0.0.064)

For Gemini (or anyone making pictures). Work from the top: set 1 changes the most on screen. One pull request per set, please.

**Done, nothing wanted:** all 18 legends, all 16 backpacks, 12 of the 13 weapons (the claws are wrong, see set 2).

## Rules for every set
- **Original designs only.** No V-shaped crest or horns on the forehead, no white face with two eyes, a chin piece and cheek vents, no logos, no lettering, nothing copied from an anime or game.
- File names exactly as in the tables. The game finds them by name: **do not change any code and do not rebuild `docs/`**. Start from the latest `main`.
- Big originals (1024 px) go in `Old Data/`, never in `src/`.

## Set 1: the battlefield — done 26 Dec (PR #106), one picture left
The 8 pictures are in the game. The game's copies were trimmed to their edges and saved as WebP (2.6 MB down to about 0.4 MB); the originals are in `Old Data/sprites-originals/`.

| File | Size | Subject |
|---|---|---|
| `ship-arb.webp` | 1024 long, transparent, **bow pointing right**, trimmed to the edges | The Arbiters' **stealth carrier**, for the third side: a flat, angular, faceted hull like a stealth bomber, off-white and pale grey with thin green-white light lines, no open flight deck, no visible gun turrets. Straight above, light from directly overhead. Must be told apart by outline from `ship-f0` (long and narrow) and `ship-f1` (wide wedge). |

Rules for every picture seen from above (sets 1, 3 and 4): **straight above**, no perspective; **light from directly overhead**, because the map turns; **real transparent background**, trimmed to the edges, no pink rim; save as **WebP, quality about 85**.

## Set 2: three Hangar suits to redo — goes in `src/assets/hangar/`
`general.jpg`, `blade.jpg` and `raider.jpg` have the V crest and face of a famous series, and they are the player's own suits, on a public page. `marksman`, `fortress` and `multilock` are fine: match them.

- **720 × 720 JPG, quality about 85.** Same dark hangar, camera, off-white and grey armour with small blue markings as the other three. Full body, standing, facing the viewer.
- Each needs its own head: a single wide visor, a round lens, or a slotted face plate.

| File | Subject |
|---|---|
| `general.jpg` | The all-round frame: balanced boxy armour, beam rifle, tall rectangular shield, a head with one wide visor band and a short side antenna. |
| `blade.jpg` | The melee frame: slim waist, sharp layered armour, big shoulder thrusters, a glowing beam saber, small arm shield, a narrow slotted face plate like a fencing mask. |
| `raider.jpg` | The fast frame: light armour, long swept thruster binders behind the shoulders, short rifle, a low streamlined head with a single round lens. |

Also `src/assets/gear/part-head.jpg` (256 × 256): the sensor head part has the same crest. Redo it as a sensor head with one wide visor and a side antenna.

And `src/assets/gear/w-claw.jpg` (256 × 256): the picture is a combat knife, but the item is **Rending claws**. Redo it as an armoured mecha forearm and hand with three long serrated claws, red `#fca5a5` edge glow, on the same dark display stand and in the same light as the other weapons. No knife, no handle.

## Set 3: ace suits from above (6) — goes in `src/assets/sprites/`
`hero-general.webp`, `hero-blade.webp`, `hero-marksman.webp`, `hero-raider.webp`, `hero-fortress.webp`, `hero-multilock.webp`.

- 256 × 256, transparent, **straight above, facing right**: head and shoulders in the middle, weapon pointing to the right edge, backpack to the left.
- They are only about 16 px wide on screen until the player zooms in: **bold outline, light armour, few details**, and a different outline for each frame (sniper: one very long barrel; fortress: wide, two shoulder cannons; raider: swept wings; blade: sword out to the side; multilock: two square launchers).

## Set 4: ordinary suits and small things (8) — goes in `src/assets/sprites/`
Same rules as set 3, 128 × 128, even simpler: they are about 10 px on screen.
`suit-A.webp` assault (machine gun) · `suit-M.webp` melee (axe and shield) · `suit-H.webp` heavy (gatling, wide) · `suit-S.webp` sniper (long rifle) · `suit-B.webp` artillery (back cannon) · `suit-T.webp` support (repair arm) · `turret.webp` old defence turret · `pile.webp` scrap pile.

## Later, only if Rafael asks
- Hangar suits that change with the generation: `<frame>-g4.jpg`, `<frame>-g7.jpg`, `<frame>-g10.jpg` and so on. The game already looks for these names.
- Pilot faces: the game has no place for them yet, so the program has to change first.
