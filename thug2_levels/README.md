# THUG2's own levels as THUGPRO has them (TP-42)

THUGPRO plays THUG2's own 15 levels with changes of its own: it loads its own node arrays for TR, BO, BA, AU and LA
(and LA's level scripts), its own collision for AP, TR, DJ and SC (and TR's scene), and after loading applies
`<L>_LevelChanges` (trigger scripts replaced - BA's kill zones -, nodes killed, banners) and its host options
(`<L>_LEVEL_CHANGE_0n`). NO, SE and SE2 are THUG2's own. For online play with THUGPRO players both sides must build
the same rails, walls and kill zones; these tools compare, record and (when the user switches entries on) apply them.
Nothing of either game is in the repo: everything is read from the user's installs each time (THUGPRO's own scripts
and geometry by reference: archive entry and CRC-32).

- `node tools/pipeline/thug2_levels/thugpro_compare.ts [levels...] [--details]` - the differences, level by level, grouped into
  entries with a class: **parity** (online play: rails, collision, kill zones, spawns / crowns / CTF, graffiti
  objects), **visible** (gap triggers, vehicles, loose objects), **single_player**, **cosmetic**, **none**.
  `--extract-thugpro` writes them into `thug2-thugpro-compat/thugpro/thug2_levels.json` (every applicable entry is on
  by default since 2026-12-07 - THUGPRO compatibility wins over vanilla THUG2 -; a choice already made in the file is
  kept). Each level's host option list (`<L>_option_items`) comes in by reference like its scripts.
- `node tools/pipeline/thug2_levels/thugpro_apply.ts [--enable T2-BO-5,T2-AU-6 | parity | all] [--level BO]` - the entries
  switched on (`enabled` in the register, or `--enable`) into changed level files: `out\thug2_levels` by default, a
  workspace's data overlay with `--install --game C:\Games\THUG2-n` (never the main install without `--allow-main`,
  never the backups or THUGPRO's folders). `make_menu_level.ts` applies the register's switched-on entries to the
  overlay it makes (the applicable ones by default). They act in network games only (the user, 2026-12-31): a level's
  files with them are the network variants (`<L>_network.qb`, `<L>_scripts_network.qb`, `<L>_network.col.xbx`,
  `<L>_network.scn.xbx`), which the game reads in place of the level's own in a network game
  (`src/engine/file/data_overlay.h`). The one exception is the entries that are kill zones (`everyModeEntry`: by the
  entry's `what`): they are in the level's own files too, outside story and classic mode.

- `node tools/pipeline/thug2_levels/nohide.ts [--game <folder>] [--install] [--level BO]` - no proximity hiding in
  THUG2's own levels (round NOHIDE): the converters' rule (thug2-level-converter-core `level_port/proxim_hide.ts`) on
  the game's own level scripts - what one side of a proximity node takes away and the other side shows stays shown
  (Boston's library and subway, Australia's secret area, New Orleans' sewer), the mood they set at the door (fog, the
  level's lights) kept. Without `--install` the counts only; `make_menu_level.ts` applies it to the overlay it makes
  after the TP-42 entries (from their files when they changed the level), on both the level's own files and its network
  ones.

Files: `sources.ts` (where each side's files are), `diff.ts` (the comparison and classification), `register.ts`
(entries), `thugpro_compare.ts`, `thugpro_apply.ts`, `thug2_levels.test.ts`; `nohide.ts`, `nohide.test.ts`. The register row: `thug2-thugpro-compat/thugpro/README.md` TP-42.
