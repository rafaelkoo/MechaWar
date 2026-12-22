# Mecha War: art wanted for the new gear (16 Dec 2026, updated 17 Dec, v0.0.022)

For Gemini (or anyone making pictures). Each picture shows in the Hangar's part list, the gear strip under the suit, and the shop and store rows.

## Still wanted (17 Dec)
Done already: `w-rifle`, `w-mg`, `w-gat`, `w-bazooka`, `w-snp`, `w-art`, `w-mlr`, `w-saber`, `w-axe`, `w-claw`, `part-head`, `part-gen`, `part-legs`.
**Still missing, most wanted first:** `bp-wir`, `bp-bom`, `bp-vol`, `bp-fin`, `bp-swd`, `bp-map`, `bp-sat`, `w-lbc`. Then, if there is time: `bp-drn`, `bp-fng`, `bp-bit`, `bp-grd`, `bp-tal`.

## How to hand them in
- One square picture per item, **1:1**. **Commit them at 256 × 256 JPG, quality about 85 (10–20 KB each).** They show as 30–46 px icons, so a 1024 px picture only makes the page slow on a phone. Keep any big originals out of `src/` (put them in `Old Data/` if you want them kept).
- Put them in `src/assets/gear/` with **exactly** the file name in the table. The game finds them by name; nothing else to change.
- Backpacks are `bp-<id>.jpg`, hand weapons are `w-<id>.jpg`.
- **Original designs only.** No real logos, no lettering, no names or marks from any anime or game. The ideas below come from the logic of mecha shows (remote pods, fin barriers, satellite cannons); the look must be our own.

## Shared style (paste at the end of every prompt)
`Photorealistic 3D CG hard-surface studio render, brushed gunmetal and matte off-white anodized armour, PBR materials, machined panel seams and bolts, small #60a5fa tactical blue markings, crisp overhead studio light and soft ambient occlusion on a dark slate armory pedestal (#0b0f14), 3/4 view, centred, the whole item in frame, no text, no logos, no UI, aspect ratio 1:1.`

The glow colour in each line is the colour the item uses on the battle map, so the picture and the game match.

## Backpacks (remote pods and wide-area weapons)

| File | Item (in game) | Generation | Prompt subject |
|---|---|---|---|
| `bp-wir.jpg` | Wired claw pods | Gen 4 | A compact mecha backpack with two cable-launched grappling claws: each claw a three-fingered clamp on a thick braided steel cable reeled from an armoured drum. Amber glow `#fcd34d` at the claw joints. |
| `bp-bom.jpg` | Burst drone rack | Gen 5 | A mecha backpack rack holding six small one-use explosive drones in a row of sockets: stubby wedge-shaped drones with orange warning stripes and a glowing `#fb923c` core. |
| `bp-vol.jpg` | Volley pod rack | Gen 6 | A wide mecha backpack with eight slim gun pods docked in two fanned rows like wings, each pod a small pointed turret with a pale blue `#93c5fd` muzzle glow. |
| `bp-fin.jpg` | Fin pod rack | Gen 6 | A mecha backpack with six long fin-shaped beam pods mounted upright in a row like a dorsal crest; each fin hides a beam emitter with a magenta `#f0abfc` glow, and faint hexagonal barrier light between two of them. |
| `bp-swd.jpg` | Sword pod rack | Gen 7 | A mecha backpack carrying six blade-shaped flying pods stacked as a shield-like fan: each pod a long sharp sword blade with a small thruster at the hilt and a green `#86efac` edge glow. |
| `bp-map.jpg` | MAP launcher | Gen 8 | A large mecha backpack launcher: a single thick armoured mortar tube on a hydraulic swing arm, fed by a drum of oversized area-burst shells with yellow `#fde047` warning bands. |
| `bp-sat.jpg` | Satellite cannon | Gen 9 | A huge mecha backpack with two folding reflector wings of thin mirror panels around a long twin-rail beam cannon that swings over the shoulder; the panels glow pale white-blue `#e0f2fe`. |

## Hand weapons

| File | Item (in game) | Generation | Prompt subject |
|---|---|---|---|
| `w-lbc.jpg` | Long beam cannon | Gen 5 | A very long mecha-scale beam cannon carried two-handed: a long barrel in segmented armour sleeves, a cooling fin stack near the grip, a power cable to the back, a white-blue `#e0f2fe` glow at the muzzle. |

## Older gear that still has no picture (nice to have)

| File | Item | Prompt subject |
|---|---|---|
| `bp-drn.jpg` | Drone rack | A mecha backpack rack with four small cylindrical gun drones, cyan `#a5f3fc` lens glow. |
| `bp-fng.jpg` | Blade drone rack | A mecha backpack with six short dagger-shaped flying blades docked in a fan, red `#fca5a5` edge glow. |
| `bp-bit.jpg` | Beam drone rack | A mecha backpack with six cone-shaped beam gun drones, violet `#c4b5fd` muzzle glow. |
| `bp-grd.jpg` | Barrier drones | A mecha backpack with four flat hexagonal plates that hover apart, joined by faint blue `#7dd3fc` hexagon light. |
| `bp-tal.jpg` | Tail blade | A segmented mechanical tail with a large curved blade at the tip, amber `#fcd34d` edge glow. |
| `w-claw.jpg` | Rending claws | Mecha forearm armour with three long serrated claws, red `#fca5a5` edge glow. |
| `w-mlr.jpg` | Lock-on launcher | A boxy mecha-scale multi-tube missile launcher held like a rifle, orange `#fdba74` tube caps. |

## What each one does in the game (for the look)
- Remote pods leave the suit and fly round to the **side and back** of their targets, so the art can show them detached and pointing outward.
- Fin pods also close round the suit into a barrier when it is hit hard.
- Burst drones are used up: one drone per explosion.
- The MAP launcher fires a shell that bursts over a crowd; the satellite cannon makes the suit stand still while its wings charge, then fires one huge beam.


## Legend renders (Legends' Arena, v2 brief 17 Dec, v0.0.034)

Each legend gets its own full-body render of their suit. It shows as a 48 px thumbnail in the arena list and up to 260 px when a legend is opened.
- **Commit at 512 × 512 JPG, quality about 85 (30–60 KB each)**, in `src/assets/legends/`, named **exactly** as in the table. Nothing else to change: the game picks them up by name.
- **Done 22 Dec by Gemini (PR #99): 13 of 18 at 512 px**, 1024 px originals in `Old Data/legends-1024/`. **Still wanted, to match those 13** (they are 256 px and in the older, darker neon look): `legend-psycho.jpg`, `legend-beast.jpg`, `legend-phantom.jpg`, `legend-raiser.jpg`, `legend-mirror.jpg`. Keep the same hangar, camera and lighting as the 13, but give each its own head and chest: ghost, wing, prophet, saint, moon and knight came out with nearly the same torso and vents.
- **Why v2:** the first seven (PR #72) came out as armoured people and slim androids (Long Eye, Burning Fist, Crimson Mask, Fin Witch). They must read as **giant war machines**, the real-robot mecha look. Redo all 18, including the first seven.
- **Original designs only. Tributes, not copies.** No V-shaped head crest, no unicorn horn, no copied colour scheme or silhouette of any known robot, no lettering, no logos, no numbers. If a picture could be named as a real show's robot, it is wrong.

### Mecha look (paste at the start of every prompt)
`A giant real-robot mecha, an 18-metre-tall piloted war machine in the style of Japanese real-robot anime, rendered as photorealistic 3D CG. Heavy layered hard-surface armour plates with panel lines, bolts and wear; exposed hydraulic pistons and mechanical joints at the elbows, knees, ankles and waist; oversized armoured shoulder blocks; a broad chest block with air-intake vents and a cockpit hatch; a small armoured head with a sensor visor or camera cluster; a backpack with large thruster nozzles; thick armoured legs with ankle thrusters and big flat feet. Machine proportions: a wide chest, a small head, chunky limbs; not a person in armour, not a slim android, no human body shape, no cloth.`

### Scene (paste at the end of every prompt)
`Standing in a huge mecha hangar with steel maintenance gantries and a catwalk; two tiny human technicians at its feet show the scale. Full body in frame, low three-quarter camera looking up, dramatic rim light in the suit's colour, PBR painted metal with scratches and chipped paint, dark background (#0b0f14). No text, no logos, no numbers, no UI. Aspect ratio 1:1.`

| File | Legend | Frame · Gen | Prompt subject (between the two blocks) |
|---|---|---|---|
| `legend-ghost.jpg` | Ren Asahi, the White Ghost | General · 2 | An early-model mass-production-style suit in white and slate grey, boxy armour, a round single-lens visor, a plain beam rifle and a square shield, calm upright stance. Rim light `#f8fafc`. |
| `legend-mask.jpg` | Vale Corvin, the Crimson Mask | Raider · 2 | A heavy commander-type assault suit in deep crimson with spiked shoulder armour, large backswept thruster pods and a wide horizontal sensor rail across the head, lunging forward mid-boost with a glowing heat axe. Rim light `#f87171`. |
| `legend-witch.jpg` | Sera Linde, the Fin Witch | Multi-lock · 4 | A bulky remote-weapon suit in violet and gunmetal with two large armoured pod racks on its shoulders; six fin-shaped beam pods have launched and float around it in a ring, one arm raised to direct them. Rim light `#c084fc`. |
| `legend-saint.jpg` | Ash Rayne, the Winged Saint | Multi-lock · 5 | A white and royal-blue suit hovering on thruster flame, eight slim gun pods spread from a large backpack in two fanned rows, rifle aimed. Rim light `#60a5fa`. |
| `legend-prophet.jpg` | Noa Celes, the Sword Prophet | Blade · 6 | A tall white and emerald melee suit with layered knight-like armour, six sword-shaped pods mounted on its back like a folded shield, one long beam blade drawn. Rim light `#34d399`. |
| `legend-eye.jpg` | Dex Harlan, the Long Eye | Marksman · 4 | A dark-green sniper suit kneeling on one armoured knee, a very long sniper rifle braced on its shoulder, a large flip-down targeting sensor over its head, stabiliser legs, two small sensor drones hovering nearby. Rim light `#4ade80`. |
| `legend-wolf.jpg` | Grim Okada, the Wolf King | Blade · 6 | A hunched grey and rust close-combat suit with armour plates partly torn away to show the frame, big clawed mechanical hands, a segmented tail blade on a cable curling behind it, low predatory crouch. Rim light `#fb923c`. |
| `legend-wing.jpg` | Kei Mora, the Silent Wing | Marksman · 3 | A white and teal suit with a pair of large folded armoured wing binders, holding a huge two-handed beam cannon at the hip, glowing reactor in the chest. Rim light `#fde047`. |
| `legend-moon.jpg` | Jun Arlo, the Moon Gate | General · 3 | A sturdy white and navy suit with a large mirrored reflector array opened behind its shoulders, a long beam cannon swung over one shoulder, pale light from above. Rim light `#93c5fd`. |
| `legend-fist.jpg` | Bo Ryuen, the Burning Fist | Blade · 2 | A broad, heavy close-combat suit in orange and black with huge armoured forearms and piston-driven mechanical fists, one fist glowing red-hot with heat venting from the elbow, wide fighting stance, thick armoured legs. No cloth. Rim light `#f97316`. |
| `legend-rider.jpg` | Lio Vance, the Wave Rider | Raider · 3 | A sky-blue and white transforming suit half-way into a flying form: legs folding back into thrusters, a shield becoming a nose, a long rifle under one arm. Rim light `#38bdf8`. |
| `legend-knight.jpg` | Edric Hale, the Crimson Knight | General · 4 | A red and charcoal suit with knight-style armour skirts, a large round shield on one arm and a curved beam boomerang held ready to throw. Rim light `#ef4444`. |
| `legend-psycho.jpg` | Kai Rowan, the Psycho Lord | General · 4 | A white and lime suit with faint glowing green lines showing through gaps in its armour, fin pods on its backpack, one open mechanical hand raised as a soft green wave spreads out. Rim light `#a3e635`. |
| `legend-beast.jpg` | Tor Banks, the Destroy Beast | Multi-lock · 5 | A white suit with its armour plates split open along every limb, magenta light glowing through the seams, a blade-like crest folded flat back on its head (not a horn), crouched to pounce. Rim light `#e879f9`. |
| `legend-phantom.jpg` | Dain Kuroda, the Phantom Wing | Blade · 5 | A dark-red and black suit with tall wing thrusters, three fading after-images of itself trailing to one side, one mechanical palm thrust forward glowing. Rim light `#fb7185`. |
| `legend-raiser.jpg` | Kaito Rhee, the Twin Drive | Blade · 5 | A white and steel-blue suit with a pair of spherical engine cores set side by side in its back, green light streaming from vents along its limbs, beam blade drawn, part of its body breaking into green light particles. Rim light `#4ade80`. |
| `legend-mirror.jpg` | Rook Halden, the Golden Mirror | General · 4 | A stocky suit in polished mirror-gold armour reflecting the hangar lights, plain rifle and blade, a beam bending away off its chest plate. Rim light `#fbbf24`. |
| `legend-moth.jpg` | Emil Hartwell, the Night Moth | General · 1 | An old, worn, rounded off-white suit with simple bulky armour and a smooth round face plate, huge translucent silver wings of light opening from its back like a moth. Rim light `#e2e8f0`. |

## Melee weapons added in v0.0.030 (nice to have)

| File | Item | Prompt subject |
|---|---|---|
| `w-gsw.jpg` | Great sword (Gen 4, two hands) | A huge two-handed mecha great sword: a thick heavy slab blade with a serrated spine and a long armoured hilt, no glow, worn steel. |
| `w-knife.jpg` | Combat knife | A mecha-scale combat knife: short wide blade, heat-treated edge with a faint orange `#fb923c` glow, grip with a hand guard. |
