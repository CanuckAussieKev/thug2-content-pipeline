// NOT ORIGINAL - stale_levels.ts: a failed make_menu_level check names the converted level and the game to reconvert.

import * as assert from "node:assert/strict";
import { test } from "node:test";
import { STAGINGS } from "thug2-level-converter-core/level_port/ported_levels.ts";
import { COMMANDS } from "../run.ts";
import { levelOfPath, portedLevelGames, reconvertLines } from "./stale_levels.ts";

const entries = [
    { level: "jnk", sky: "jnk_sky", staging: "thug2-decomp-thps4" },
    { level: "lon", sky: "lon_sky", staging: "thug2-decomp-thps4" },
    { level: "thpg_net_wholeworld", sky: null, staging: "thug2-decomp-thpg" },
    { level: "ed_a", sky: null, staging: "thug2-decomp-new" },
];

test("a converted level and its sky are known by their staging folder's game", () => {
    const gameOf = portedLevelGames(entries);
    assert.equal(gameOf.get("jnk"), "thps4");
    assert.equal(gameOf.get("jnk_sky"), "thps4");
    assert.equal(gameOf.get("thpg_net_wholeworld"), "thpg");
    assert.equal(gameOf.get("ap"), undefined);
    assert.equal(gameOf.get("ed_a"), undefined); // (the level editor's: no converter makes it)
    assert.equal(portedLevelGames(null).size, 0);
});

test("a problem's level is the folder after its levels/ - in the overlay or a staging folder", () => {
    assert.equal(levelOfPath("levels/jnk/jnk_scripts.qb: Foo - loop 0"), "jnk");
    assert.equal(levelOfPath("thug2-decomp-thps4/levels/lon_sky: a -> b -> a"), "lon_sky");
    assert.equal(levelOfPath("front_end\\menus.qb"), undefined);
});

test("one line per game, naming its levels and the command that reconverts it; THUG2's own levels name none", () => {
    const gameOf = portedLevelGames(entries);
    const lines = reconvertLines(["jnk", "thpg_net_wholeworld", "JNK_sky", "jnk", "AP"], gameOf, "C:/Games/THUG2");
    assert.deepEqual(lines, [
        'stale convert: jnk, JNK_sky - reconvert thps4 (node tools/pipeline/run.ts thps4_levels/thps4_levels.ts convert --thug2 "C:/Games/THUG2"), then run make_menu_level again',
        'stale convert: thpg_net_wholeworld - reconvert thpg (node tools/pipeline/run.ts thpg_levels/thpg_levels.ts convert --thug2 "C:/Games/THUG2"), then run make_menu_level again',
    ]);
    assert.deepEqual(reconvertLines(["AP"], gameOf, "C:/Games/THUG2"), []);
});

test("every converter's staging folder has the command the line names (run.ts: <id>_levels/<id>_levels.ts)", () => {
    for (const staging of STAGINGS) {
        const game = staging.replace(/^thug2-decomp-/, "");
        assert.ok(COMMANDS.has(`${game}_levels/${game}_levels.ts`), staging);
    }
});
