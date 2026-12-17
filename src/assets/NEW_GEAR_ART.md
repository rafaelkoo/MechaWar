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
