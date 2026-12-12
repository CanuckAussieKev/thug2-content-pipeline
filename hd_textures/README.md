# hd_textures/globe

The level select's plan drawing and the old globe's tile redraw (CPU drawing, no model, no GPU). The folder once held the
HD texture and HD menu tools too; those are gone, and with them the base game's textures and menus are only ever the
game's own.

- `plan.ts` - a level's top-down plan in the globe's own style (used by `menu_level/level_map.ts`).
- `redraw.ts`, `fit.ts`, `geo.ts`, `warp.ts`, `tiles.ts`, `raster.ts`, `fetch.ts` - the globe's land tiles redrawn from
  Natural Earth's public-domain vectors (`fetch.ts` downloads them on request into `out\natural_earth`). The install does not use
  them.
