# Art guide

Drop image files in this folder, named as below, then run `npm run build` (or just keep `npm run dev` open: it reloads).
Nothing here is required. Any sprite that is missing keeps its placeholder shape, so art can be added one piece at a time.

**Rules for every sprite**
- View from **straight above** (top-down). The game rotates the sprite to face its target.
- Draw it **facing right** (nose/front pointing to the right edge of the image).
- **Transparent background** (PNG or WebP). SVG also works.
- File names are not case-sensitive. Use the exact names below.
- Size in the game is fixed by length (front to back); the height follows your image's proportions.

## Units

| File name | What it is | Length in game | Suggested image size |
|---|---|---|---|
| `suit-A` | Assault suit (machine gun + knife) | 9 m | 128 × 128 |
| `suit-M` | Melee suit (heat axe + shield) | 9 m | 128 × 128 |
| `suit-H` | Heavy suit (gatling, thick armour) | 9 m | 128 × 128 |
| `suit-S` | Sniper suit | 9 m | 128 × 128 |
| `suit-B` | Artillery suit | 9 m | 128 × 128 |
| `suit-T` | Support suit (repair) | 9 m | 128 × 128 |
| `hero-general` | Ace suit, General frame | 14 m | 192 × 192 |
| `hero-blade` | Ace suit, Blade frame (melee) | 14 m | 192 × 192 |
| `hero-marksman` | Ace suit, Marksman frame (sniper) | 14 m | 192 × 192 |
| `hero-raider` | Ace suit, Raider frame (fast) | 14 m | 192 × 192 |
| `hero-fortress` | Ace suit, Fortress frame (heavy guns) | 14 m | 192 × 192 |
| `hero-multilock` | Ace suit, Multi-lock frame | 14 m | 192 × 192 |
| `ship` | Mothership (`ship-f0`, `ship-f1`; `ship-arb` for the Arbiters' stealth carrier) | 84 m | 768 long, WebP |
| `turret` | Old defence turret (scrap missions) | 10 m | 96 × 96 |
| `pile` | Scrap pile | 12 m | 96 × 96 |

### Optional, more specific versions
The game looks for the most specific name first and falls back step by step.

- **Per army**: add `-f0` (Northern Accord) or `-f1` (Crimson League): `suit-A-f1.png`, `ship-f0.png`, `hero-blade-f1.png`.
- **Per generation**: add `-g2` or `-g3`. For an ace frame: `hero-blade-g3.png` (the flagship). For researched mass-produced suits: `suit-A-g2.png`. Can be combined with the army: `hero-blade-g3-f0.png`, `suit-A-g2-f1.png`.
- **Per pilot**: `ace-` plus the pilot's first name gives that character their own suit, whatever the frame: `ace-kai.png`, `ace-vex.png`.

Lookup order for an ace: `ace-<first name>` → `hero-<frame>-g<gen>-f<army>` → `hero-<frame>-g<gen>` → `hero-<frame>-f<army>` → `hero-<frame>` → `hero` → placeholder shape.
Lookup order for a squad suit: `suit-<type>-g<gen>-f<army>` → `suit-<type>-f<army>` → `suit-<type>-g<gen>` → `suit-<type>` → `suit` → placeholder shape.

When a suit sprite has no `-f` version, a small ring in the army's colour is drawn under it so the two sides can still be told apart.

## Ground and scenery

| File name | What it is | How it is drawn | Suggested image size |
|---|---|---|---|
| `ground` | Battlefield ground | Repeated as a tile, 120 m per tile. Must tile seamlessly | 512 × 512 |
| `ground-junk` | Ground for scrap missions | Same | 512 × 512 |
| `forest` | A patch of woods | Stretched over the round forest area | 256 × 256 |
| `tree` | One tree | Drawn many times inside forests (used when there is no `forest`) | 48 × 48 |
| `hill` | A hill | Stretched over the round hill area | 256 × 256 |
| `water` | A pond | Stretched over the round water area | 256 × 256 |
| `building` | A building or wreck | Stretched to the building's rectangle (they vary in size) | 128 × 256 |

## Not replaceable yet
Shots, explosions, health bars, selection rings, capture points and all the menu / base screens are still drawn by code (`src/ui/battle.ts`, `src/ui/style.css`).


## Hangar portrait (optional)

The Hangar shows the suit from the **front**, standing. Until art exists it draws a block figure.

- `portrait-<frame>-g<gen>.png` (e.g. `portrait-blade-g2.png`), or `portrait-<frame>.png`, or one `portrait.png` for every suit.
- Front view, transparent background, about 400 × 500 px, feet near the bottom edge.
