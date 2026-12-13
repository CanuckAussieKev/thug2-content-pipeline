// NOT ORIGINAL (round T3GLASS) - sound_audit.ts: what a converted level's LoadSound / PlaySound statements reach.

import assert from "node:assert/strict";
import { test } from "node:test";
import { audit, scan } from "./sound_audit.ts";

test("scan: LoadSound paths, PlaySound / Obj_PlaySound names, a random choice's names; not the checksum line", () => {
    const found = scan(
        [
            'LoadSound "thps3\\\\shared\\\\GlassPane2X" Vol=100 dropoff=50',
            "PlaySound GlassPane2X pitch=random { 1 { 50 } 1 { 60 } }",
            "Obj_PlaySound random { 1 { Seagull1 } 1 { Seagull7 } } Vol=70",
            "PlaySound <name>",
            "__register_checksums__ a PlaySound Hidden b",
        ].join("\n"),
    );
    assert.deepEqual(found.loads, ["thps3\\shared\\GlassPane2X"]);
    assert.deepEqual(found.plays, ["GlassPane2X", "Seagull1", "Seagull7"]);
});

test("audit: a load is unresolved without its .snd; a play is unresolved when no resolved load (or game sound) has its name", () => {
    const rows = audit(
        [
            {
                level: "x",
                loads: ["thps3\\shared\\GlassPane2X", "thps3\\shared\\Missing"],
                plays: ["glasspane2x", "Missing", "HUD_jumpgap", "Nowhere"],
            },
        ],
        new Set(["thps3\\shared\\glasspane2x"]),
        new Set(["hud_jumpgap"]),
    );
    assert.deepEqual(rows[0]!.loadsUnresolved, ["thps3\\shared\\Missing"]);
    assert.deepEqual(rows[0]!.playsUnresolved, ["Missing", "Nowhere"]);
});
