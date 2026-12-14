# Mecha War

A top-down 2D strategy game: a mercenary army of mobile suits, fought the Total War way.
Runs in a browser on PC and phone. Original names and designs.

**Play:** https://rafaelkoo.github.io/MechaWar/ (GitHub Pages, branch `main`). The page at the repo root forwards to the built game in `docs/`, so Pages works with either the root or the `/docs` folder setting.

## The loop

Mission board → pick who goes → deployment → battle → report → base (army, hangar, factory and shop, rivals) → next week.

- **Battles**: squads of five mass-produced suits, ace pilots in custom suits, a mothership per side. Stat-vs-stat hits, weak points, Focus, heat, ammo, morale, routing, flanking, terrain and line of sight. Every card is run by you or by the AI, and can be switched at any time.
- **Aces**: return to the ship to rest, emergency landings, pursuit of retreating enemy aces (you decide, or the AI does).
- **Campaign**: contracts and kill bounties pay the wages. Pilots gain XP, ranks, traits, scars and triumphs. Suits follow a lineage that matches how the pilot fights. Enemy aces that survive come back changed.

## Working on it

```
npm install
npm run dev      # local dev server
npm test         # headless: AI-vs-AI battles, auto-played campaigns, pursuit and landing checks
npm run build    # type-check, then build the site into docs/
```

- `src/core/config.ts` — **every number in the game**. Balance here, not in the logic.
- `src/sim/` — the battle simulation. No drawing, no DOM; runs headless.
- `src/campaign/` — missions, economy, pilots, rivals, saving.
- `src/ui/` — canvas battle view and the base screens. Art lives only here, so it can be replaced without touching the rules.
- `src/assets/sprites/` — **drop art here.** File names and sizes are listed in its README. Missing sprites fall back to placeholder shapes.
- `docs/` — the built site. Never edit by hand; run `npm run build`, then commit `docs/` with the change (GitHub Pages serves what is committed, there is no build on GitHub).
- `index.html` at the repo root — only a redirect to `docs/`. The real page is `src/index.html`.

Design notes and the specs behind the numbers are kept in the Claude project "Website Game" (`claude/mecha-war-*.md`).
