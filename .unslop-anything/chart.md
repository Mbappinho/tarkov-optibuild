# Chart

Stack: Next.js 16.3.0, React 19.2.8, TypeScript 5, Tailwind CSS 4
Platforms: web (desktop 1280 to 1920, tablet 768, mobile 375)
Visits: on

## Top tasks
1. Pick a weapon, set trader/Flea/budget constraints, and compute an optimal build on `/`.
2. Inspect the modding socket matrix and parts table, then copy the shopping list or share URL on `/`.

## Users and context
Escape from Tarkov players optimizing weapon loadouts at a desk between raids (often dark rooms, fast keyboard/mouse use) and checking presets on phones. High data density, 16px touch inputs, 24 to 44px targets, and explicit `vs stock` numbers matter more than decoration.

## Brand
- Color: Cartridge brass `#d49a45` accent (selected state, primary action, focus ring, links) on flat dark neutral `#0b0c0d` / `#111315`. Semantic status colors: sage `#86b36c` and rust `#e27a6b` (always paired with text labels).
- Type: Native `system-ui` sans for UI copy; `JetBrains Mono` (`tabular-nums`) for ballistic telemetry, prices, weights, and Tarkov slot IDs.
- Keep: Tactical dark palette suited to Tarkov hideout sessions; FR/EN bilingual support defaulting to English; Open Graph Discord previews; Ko-fi and GitHub issue feedback links.
- Style: none (product-specific utilitarian workbench)

## Accepted
- None yet.

## Off limits
- Optimizer algorithm and scoring (`src/lib/optimizer/*`)
- API routes and contracts (`/api/weapons`, `/api/optimize`, `/og`)
- Share URL query keys (`w`, `obj`, `sil`, `mag`, `flea`, `quest`, `loot`, `budget`, `t`, `p`, `lang`)
- `AGENTS.md`
