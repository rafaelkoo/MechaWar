# Mecha War: art still wanted (26 Dec 2026, v0.0.063)

For Gemini (or anyone making pictures). Work from the top: set 1 changes the most on screen. One pull request per set, please.

**Done, nothing wanted:** all 18 legends, all 16 backpacks, 12 of the 13 weapons (the claws are wrong, see set 2).

## Rules for every set
- **Original designs only.** No V-shaped crest or horns on the forehead, no white face with two eyes, a chin piece and cheek vents, no logos, no lettering, nothing copied from an anime or game.
- File names exactly as in the tables. The game finds them by name: **do not change any code and do not rebuild `docs/`**. Start from the latest `main`.
- Big originals (1024 px) go in `Old Data/`, never in `src/`.

## Set 1: the battlefield (8 pictures) — goes in `src/assets/sprites/`
Today the battlefield is drawn with plain circles and boxes. These 8 pictures replace nearly all of it.

- Seen from **straight above**, like a satellite photo: no horizon, no side view, no perspective.
- **Light from directly overhead.** The map can be turned, so a shadow falling to one side looks wrong.
- **Everything except the two grounds needs a real transparent background** (PNG or WebP with alpha). If the image tool cannot make one, draw on flat pure magenta `#ff00ff` and cut it out before committing. Check that the corners are empty and there is no pink edge.
- Muted, dark, realistic colours: units, health bars and beams must stand out on top.

| File | Size | Subject |
|---|---|---|
| `ground.jpg` | 512 × 512, no transparency | Dry war-torn plain: dark olive and grey-brown earth, faint vehicle tracks, a few small craters. **Must tile seamlessly** on all four edges. Even brightness, no single feature that catches the eye when repeated. |
| `ground-junk.jpg` | 512 × 512, no transparency | Salvage yard ground: oily dark concrete, scattered bolts, plates and cable. Must tile seamlessly. |
| `hill.png` | 512 × 512 | A round rocky hill from above, filling the picture to a soft irregular edge; bare rock on top, darker slopes. |
| `forest.png` | 512 × 512 | A round patch of dense dark-green tree tops, irregular edge, gaps showing the ground. |
| `water.png` | 512 × 512 | A round pond, dark blue-green, muddy irregular bank. |
| `building.png` | 256 × 512 (tall) | Flat roof of a ruined industrial block: vents, pipes, one broken corner. Fills the whole rectangle; the game stretches it to each building. |
| `ship-f0.png` | 1024 × 512, **bow pointing right** | A long armoured land-and-air mothership in slate grey with **blue** panels: flat flight deck, bridge tower off-centre, four gun turrets, engine block at the left end. |
| `ship-f1.png` | 1024 × 512, **bow pointing right** | The enemy's: a different hull, heavier and wedge-shaped, dark grey with **deep red** panels, twin flight decks. Must be told apart from the blue one by its outline, not only its colour. |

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
`hero-general.png`, `hero-blade.png`, `hero-marksman.png`, `hero-raider.png`, `hero-fortress.png`, `hero-multilock.png`.

- 256 × 256, transparent, **straight above, facing right**: head and shoulders in the middle, weapon pointing to the right edge, backpack to the left.
- They are only about 16 px wide on screen until the player zooms in: **bold outline, light armour, few details**, and a different outline for each frame (sniper: one very long barrel; fortress: wide, two shoulder cannons; raider: swept wings; blade: sword out to the side; multilock: two square launchers).

## Set 4: ordinary suits and small things (8) — goes in `src/assets/sprites/`
Same rules as set 3, 128 × 128, even simpler: they are about 10 px on screen.
`suit-A.png` assault (machine gun) · `suit-M.png` melee (axe and shield) · `suit-H.png` heavy (gatling, wide) · `suit-S.png` sniper (long rifle) · `suit-B.png` artillery (back cannon) · `suit-T.png` support (repair arm) · `turret.png` old defence turret · `pile.png` scrap pile.

## Later, only if Rafael asks
- Hangar suits that change with the generation: `<frame>-g4.jpg`, `<frame>-g7.jpg`, `<frame>-g10.jpg` and so on. The game already looks for these names.
- Pilot faces: the game has no place for them yet, so the program has to change first.
