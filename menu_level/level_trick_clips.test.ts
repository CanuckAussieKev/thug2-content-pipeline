import assert from "node:assert/strict";
import { test } from "node:test";
import { trickClipLoad, trickClipName } from "thug2-level-converter-core/level_port/trick_clips.ts";
import { animName, loadScript } from "./career_anims.ts";
import { levelClips, withScripts } from "./level_trick_clips.ts";

// (round T3TUT3) The ported levels' tricks' clips: the converters' names are the set's (career_anims.ts buildAnims).
test("the levels' trick clips by game, under the names the converters wrote", () => {
    const clips = levelClips([
        { game: "THPS3", level: "thps3_tut", trick_clips: ["ChristAir_Init", "ChristAir_Out"] },
        { game: "THPS3", level: "thps3_foun" },
        { game: "THPS3", level: "thps3_x", trick_clips: ["ChristAir_Init"] },
    ]);
    assert.deepEqual(
        [...clips.get("THPS3")!],
        [
            ["ChristAir_Init", ["thps3_tut", "thps3_x"]],
            ["ChristAir_Out", ["thps3_tut"]],
        ],
    );
    assert.equal(trickClipName("THPS3", "ChristAir_Init"), animName("thps3_freeskate", "ChristAir_Init"));
    assert.equal(trickClipLoad("THPS3"), loadScript("thps3_freeskate"));
    assert.equal(
        withScripts("a\n__register_checksums__ x\n", "script s {\n}\n"),
        "a\nscript s {\n}\n__register_checksums__ x\n",
    );
});
