# Mecha War — Playable Third Side Spec (for Claude)

> **Baseline:** `origin/main` at `aedb3e1` (`v0.0.044`, includes `part-damage` PR #83) + `STORY_SCRIPT.md` (PR #84, 528 bilingual entries).
> **Rule:** Zero copyrighted mecha terms (`Gundam`, `Celestial Being`, `GN`, `Trans-Am`, `Veda`, etc.). Use original terminology (`Arbiters`, `Intervention`, `Drive Core`, `Phase Burst`).

---

## 1. Faction Concept & New Campaign Setup

- **Third Playable Faction (`faction = 2`)**: Default name `Arbiters / 天秤仲裁者` (player can rename in New Campaign setup, same as `ours`/`foe`).
- **Starting Force (Quality over Quantity)**:
  - **1 Stealth Mothership** (higher speed & hangar slots, lower hull than fortress carriers; relies on hit-and-run).
  - **2–3 Starting Ace Pilots** in **Gen +1 / +2 ahead** custom frames (e.g., Gen 2–3 when regular armies field Gen 1) with high base stats.
  - **No starting mass-produced squads** (squad cap `0` or `2` max). Cannot rely on cheap cannon fodder.
- **Economy**:
  - Receives no standard faction `war budget`. Instead funded by **anonymous backing stipends + high salvage/bounty payouts + captured suit sales** (making `part-damage` disabling & captures economically vital).

---

## 2. Three-Way Battle Logic (`src/sim/battle.ts`)

Currently `battle.ts` treats `side 0` (player) vs `side 1` (enemy), with `side 2` as AI third-force.
For a **Playable Third Side**:
- `side 0`: Player (`Arbiters`)
- `side 1`: `Northern Accord` (or Faction A)
- `side 2`: `Crimson League` (or Faction B)
- **Hostility Rules**:
  - `side 1` and `side 2` fight **each other** when both are present (`targetable` / `visEnemies` checks `u.side !== e.side`).
  - **Escalation**: On early/mid missions, `side 1` and `side 2` prioritize whichever enemy is closest—so the player can flank, ambush, or snipe while they bleed each other. If the player sinks a mothership or hits high `Blood` / `Aggression`, later missions trigger a **Coalition Truce** (`coalition: true`), where `side 1` and `side 2` temporarily ally against `side 0`!

---

## 3. Mission Board: Suggested Storyline + Side Choices (`src/campaign/missions.ts`)

Each week offers:
1. **1 Suggested Main-Story Mission** (`suggested: true`, highlighted): Advances the Arbiters' intervention arc toward forcing a ceasefire.
2. **2–3 Side Missions**: Player chooses *which* faction to hit (e.g., `Strike Accord Convoy`, `Raid League Foundry`, `Sabotage Both Sides' Relays`).

### World Balance Tracker (`c.balance`, `-100` to `+100`)
- Hitting Faction A pushes `balance` toward Faction B (and vice versa); hitting both keeps `balance` near `0`; high `Blood` raises `hostility` (leading to a Joint Coalition Hunt).
- **Ending Branches**:
  1. **Forced Ceasefire (`|balance| <= 25` & `Mercy` or `Disarm`)**: Both exhausted blocs sign a permanent armistice.
  2. **Unipolar Hegemony (`|balance| > 25`)**: One side grew too strong because you crippled its rival; the surviving superpower turns its full army on you in the Final Battle.
  3. **Joint Coalition Hunt (`hostility` high / `Blood` path)**: Both blocs unite against the Arbiters; Final Battle is a desperate 2-army siege against your 3–4 elite Aces.

---

## 4. Non-Annihilation Victory Objectives (`m.obj`)

Third-side missions do **not** always require wiping the entire map:
1. **`quota` (Precision Strike)**: Destroy or disable `N` enemy suits (e.g. `10–14` suits from either/both sides) and extract/withdraw without losing your Aces.
2. **`flagship` (Mothership Decapitation)**: Sink *one* target mothership (`side 1` or `side 2`) while the two armies clash; battle ends in victory immediately once the target flagship sinks.
3. **`pacify` (Disarm Sweep)**: Disable weapons/legs (using `part-damage`) on `N` enemy squads or all enemy Aces to force a local stand-down.
4. **`clear` (Total Intervention)**: Clear all hostile units (used in Finale / Coalition Hunt).

---

## 5. Recommended Implementation Order for Claude

1. **Wire `STORY_SCRIPT.md` (PR #84)** first (B1–B9 + `why.*` + `debrief.*` + `villain.*`).
2. **Enable 3-way hostility in `sim/battle.ts`** (`side 1` vs `side 2` when `threeWay: true`, plus `coalition` flag).
3. **Add `quota`, `flagship`, and `pacify` win conditions** in `sim/battle.ts` + HUD objective tracker in `ui/battle.ts`.
4. **Add Playable Third Side (`faction: 2`)** in `campaign/state.ts`, `campaign/missions.ts` (Suggested Mission + `balance` tracker), and `main.ts` (New Campaign + 3 ending branches).

---

## 6. Combat Storytelling, Fight Review Timeline & Next-Gen Legacy (for Claude)

Stories should never read as pure emotion without action. Every battle should generate **both** tactical fight scenes and emotional beats, and let the player **review the fight** afterward:

1. **In-Battle Highlight Recorder (`Battle.highlights` in `src/sim/battle.ts`)**:
   - Record up to **6–8 timestamped combat events** during a fight (`{ t, kind, actor, target, weapon, detail }`):
     - `dash_pass`: Melee/Blade pass through enemy line (`t`, `actor`, `target`, `weapon`, hits landed)
     - `snipe_hit`: Long-range precision shot > 220 m
     - `disarm_cut`: Weak-point limb/weapon break (`part-damage`)
     - `cockpit_kill`: Lethal kill / Ace shot down
     - `brink_clutch`: Ace survived `< 20%` HP or activated Limit Break / Overdrive / Full Burst
     - `ship_cannon`: Mothership main cannon fire + allies clearing the line
     - `ally_save`: Guard / rescue / emergency landing under fire
   - Store a compact `highlights` summary on the Campaign Log / Hero Story so the player can open **"Review the Fight / 戰況回顧"** in the Post-Battle Debrief and in the Log tab!
2. **Style-Aware Story Beats**:
   - Inject `{weapon}` and `{method}` (melee rush, long-range sniping, multi-lock salvo, shield guard, disarming cuts) from the battle stats into `fight.style` and `life.*` lines so the diary describes *how* the pilot actually fought.
3. **Next-Gen Protagonist / Successor Transition**:
   - When the main character dies in-game (`succeed()`), the next-gen successor inherits not only talents/frame lineage, but a **combat-memory line (`life.nextgenfight`)** describing them stepping into battle using the fallen pilot's fighting style (or swearing to surpass the gap that killed their predecessor).
