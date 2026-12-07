// NOT ORIGINAL - unit tests of net_levels.ts (the overlay's online level table), on small NeverScript texts and a
// scratch overlay.

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import type { Section } from "./level_select.ts";
import { levelPrint, netLevels, netLevelsText } from "./net_levels.ts";

const SELECT = `
level_select_menu_level_info = [
    {text="TRAINING" level_num=LevelNum_TR num_goals=0 flag=LEVEL_UNLOCKED_TR level=load_TR sign_texture=sign_training}
]
level_select_menu_thps3_level_info = [
    {text="FOUNDRY" level_num=60 num_goals=0 flag=LEVEL_UNLOCKED_TR level=Load_foun sign_texture=sign_foun}
    {text="CANADA" level_num=61 num_goals=0 flag=LEVEL_UNLOCKED_TR level=Load_can sign_texture=sign_can}
]
`;

const LEVELS = `
Level_foun = {
    load_script=Load_foun
    level="foun"
    sky="foun_sky"
}
Level_can = {
    load_script=Load_can
    level="can"
    sky="can_sky"
}
`;

const SECTIONS: Section[] = [
    ["thug2", "THUG2", "level_select_menu_level_info", null],
    ["thps3", "THPS3", "level_select_menu_thps3_level_info", []],
];

function scratchOverlay(): string {
    const overlay = fs.mkdtempSync(path.join(os.tmpdir(), "net_levels-"));
    for (const [rel, data] of [
        ["levels/foun/foun.qb", "foundry"],
        ["levels/can/can.qb", "canada"],
        ["levels/can/can.col.xbx", "walls"],
        ["levels/can_sky/can_sky.scn.xbx", "sky"],
    ] as const) {
        fs.mkdirSync(path.dirname(path.join(overlay, rel)), { recursive: true });
        fs.writeFileSync(path.join(overlay, rel), data);
    }
    return overlay;
}

test("netLevels: THUG2's own, THUGPRO's (TP-R14's list), ours with a fingerprint", () => {
    const overlay = scratchOverlay();
    try {
        const levels = netLevels(SECTIONS, SELECT, LEVELS, overlay, new Set([checksum("Load_foun")]));
        assert.deepEqual(
            levels.map((l) => [l.load, l.kind, l.print !== 0]),
            [
                ["load_TR", "thug2", false],
                ["Load_foun", "thugpro", false],
                ["Load_can", "ours", true],
            ],
        );
        const text = netLevelsText(levels);
        assert.match(text, /^0x[0-9A-F]{8} ours 0x[0-9A-F]{8} Load_can$/m);
        assert.ok(
            text.includes(
                `0x${checksum("load_TR").toString(16).toUpperCase().padStart(8, "0")} thug2 0x00000000 load_TR`,
            ),
        );
        // without THUGPRO's list (--compat none) Foundry is ours only
        const none = netLevels(SECTIONS, SELECT, LEVELS, overlay, new Set());
        assert.equal(none[1]!.kind, "ours");
    } finally {
        fs.rmSync(overlay, { recursive: true, force: true });
    }
});

test("levelPrint: the same files the same fingerprint; any byte, name or the structure changes it", () => {
    const overlay = scratchOverlay();
    try {
        const structure = 'load_script=Load_can level="can" sky="can_sky"';
        const print = levelPrint(overlay, structure, ["can", "can_sky"]);
        assert.equal(levelPrint(overlay, structure, ["can", "can_sky"]), print);
        assert.notEqual(levelPrint(overlay, `${structure} x=1`, ["can", "can_sky"]), print);
        fs.writeFileSync(path.join(overlay, "levels/can/can.col.xbx"), "walls!");
        const changed = levelPrint(overlay, structure, ["can", "can_sky"]);
        assert.notEqual(changed, print);
        fs.renameSync(path.join(overlay, "levels/can/can.col.xbx"), path.join(overlay, "levels/can/can2.col.xbx"));
        assert.notEqual(levelPrint(overlay, structure, ["can", "can_sky"]), changed);
        assert.notEqual(levelPrint(overlay, structure, ["can"]), print);
    } finally {
        fs.rmSync(overlay, { recursive: true, force: true });
    }
});
