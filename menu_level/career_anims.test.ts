// NOT ORIGINAL - career_anims.ts: which names of a career's trick set are its game's animations, and their renaming
// (round CAREERANIMS).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, QbFile, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import {
    animationKeys,
    animName,
    animSetRows,
    loadScript,
    renameAnims,
    renameScriptAnims,
    SKATER_RIGS,
    stateAnims,
    trickAnims,
} from "./career_anims.ts";

// QB bytes: a name, `=`, `<name>`, a string, a line end; scripts and the name table.
const u32 = (v: number): Buffer => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(v >>> 0);
    return b;
};
const nm = (s: string): Buffer => Buffer.concat([Buffer.from([0x16]), u32(checksum(s))]);
const EQ = Buffer.from([0x07]);
const LOCAL = (s: string): Buffer => Buffer.concat([Buffer.from([0x2d]), nm(s)]);
const STR = (s: string): Buffer => Buffer.concat([Buffer.from([0x1b]), u32(s.length + 1), Buffer.from(`${s}\0`)]);
const EOL = Buffer.from([0x01]);
const script = (name: string, ...lines: Buffer[][]): Buffer =>
    Buffer.concat([
        Buffer.from([0x23]),
        nm(name),
        EOL,
        ...lines.map((l) => Buffer.concat([...l, EOL])),
        Buffer.from([0x24]),
        EOL,
    ]);
const file = (names: string[], ...parts: Buffer[]): QbFile =>
    new QbFile(
        Buffer.concat([
            ...parts,
            ...names.map((n) => Buffer.concat([Buffer.from([0x2b]), u32(checksum(n)), Buffer.from(`${n}\0`)])),
            Buffer.from([0x00]),
        ]),
        "test.qb",
    );

const N = (s: string): Name => new Name(checksum(s));
const S = (...e: [string | null, QbValue][]): Struct => new Struct(e.map(([k, v]) => [k === null ? null : N(k), v]));

test("animation keys: Anim and the keys a call hands on to one, not assignments", () => {
    const f = file(
        ["PlayAnim", "Anim", "OutAnim", "Foo", "OllieOutAnim", "goal_id", "Idle"],
        script(
            "FlipTrick",
            [nm("PlayAnim"), nm("Anim"), EQ, LOCAL("OutAnim")],
            [nm("PlayAnim"), nm("Anim"), EQ, LOCAL("Idle")],
        ),
        script("Ollie", [nm("Foo"), nm("OutAnim"), EQ, LOCAL("OllieOutAnim")]),
        // (an assignment that names `anim` - no edge)
        script("Goal", [nm("Anim"), EQ, LOCAL("goal_id")]),
    );
    const keys = animationKeys([f]);
    for (const k of ["Anim", "OutAnim", "Idle", "OllieOutAnim"]) assert.ok(keys.has(checksum(k)), k);
    assert.ok(!keys.has(checksum("goal_id")));
});

test("the skater set: LoadAnim rows of the animload script and those it runs", () => {
    const load = (file: string, desc: string): Buffer[] => [
        nm("LoadAnim"),
        nm("name"),
        EQ,
        STR(file),
        nm("descChecksum"),
        EQ,
        nm(desc),
    ];
    const f = file(
        [
            "animload_skater_m",
            "animload_skater_m_tricks",
            "LoadAnim",
            "name",
            "descChecksum",
            "KickFlip",
            "Indy",
            "Walk",
        ],
        script(
            "animload_skater_m",
            [nm("animload_skater_m_tricks")],
            load("Anims\\skater_m\\skater_m_Walk.ska", "Walk"),
        ),
        script(
            "animload_skater_m_tricks",
            load("Anims\\skater_m\\skater_m_KickFlip.ska", "KickFlip"),
            load("Anims\\skater_m\\skater_m_Indy.ska", "Indy"),
        ),
        script("animload_other", load("Anims\\other\\Indy.ska", "Indy")),
    );
    assert.deepEqual(
        animSetRows([f], "animload_skater_m").map((r) => r.desc),
        ["KickFlip", "Indy", "Walk"],
    );
});

test("the set's animations: names under animation keys, the source's own renamed <id>_<name>, a script's name kept", () => {
    const keys = new Set(["Anim", "Idle", "OutAnim"].map(checksum));
    const trick = S(
        ["Scr", N("NoComply")], // (a script of the same name as a clip: not an animation)
        ["Params", S(["Name", "No Comply"], ["Anim", N("NoComply")], [null, N("Idle")], ["Idle", N("Gone")])],
    );
    const fields = new Map<number, QbValue>([[checksum("Trick_NoComply"), trick]]);
    const code = Buffer.concat([
        Buffer.from([0x23]),
        nm("X"),
        EOL,
        nm("PlayAnim"),
        nm("Anim"),
        EQ,
        nm("Indy"),
        EOL,
        nm("NoComply"),
        EOL,
        Buffer.from([0x24]),
    ]);
    const scripts = new Map([[checksum("X"), code]]);
    const rows = [
        { desc: "NoComply", file: "a" },
        { desc: "Indy", file: "b" },
    ];
    const found = trickAnims("thps3", fields, scripts, keys, rows, new Set([checksum("Indy")]), new Map());
    assert.deepEqual(found.rows.map((r) => r.desc).sort(), ["Indy", "NoComply"]);
    assert.equal(found.thug2Had, 1);
    assert.deepEqual(found.missing, ['#"' + checksum("Gone").toString(16).padStart(8, "0") + '"']);
    const renamed = found.renamed;
    const out = renameAnims(trick, keys, renamed) as Struct;
    assert.equal((out.get("Scr") as Name).value, checksum("NoComply"));
    const params = out.get("Params") as Struct;
    assert.equal((params.get("Anim") as Name).value, checksum(animName("thps3", "NoComply")));
    assert.equal((params.entries.find(([k]) => k === null)![1] as Name).value, checksum("Idle")); // (a flag)
    const back = renameScriptAnims(code, keys, renamed);
    assert.equal(back.length, code.length);
    assert.equal(back.readUInt32LE(1 + 5 + 1 + 5 + 5 + 1 + 1), checksum(animName("thps3", "Indy")));
    assert.ok(back.includes(nm("NoComply"))); // (the statement NoComply: a script, kept)
});

test("the names: the career's load script and clips", () => {
    assert.equal(loadScript("thps3"), "animload_thps3_tricks");
    assert.equal(animName("thps4", "KickFlip"), "thps4_KickFlip");
});

test("stateAnims: the clips of THUG2's skater states a career's scripts send the skater into that THUG2 hasn't (round BATCH9, WATERKILL's rule)", () => {
    // (alc_LongFall: `MakeSkaterGoto FlailingFall`; THUG2's FlailingFall plays StretchtoFlailingFall / FlailingFall and
    // calls SwitchOffBoard; a Goto to a script THUG2 hasn't is the career's own state)
    const career = file(
        ["alc_LongFall", "MakeSkaterGoto", "FlailingFall", "Goto", "thps4_State"],
        script("alc_LongFall", [nm("MakeSkaterGoto"), nm("FlailingFall")], [nm("Goto"), nm("thps4_State")]),
    );
    const thug2 = {
        scripts: new Set([checksum("FlailingFall"), checksum("SwitchOffBoard"), checksum("GetUp")]),
        anims: new Set([checksum("Ollie")]),
        bodies: new Map([
            [
                checksum("FlailingFall"),
                new Set(["StretchtoFlailingFall", "FlailingFall", "SwitchOffBoard", "Ollie", "GetUp"].map(checksum)),
            ],
        ]),
    };
    // (GetUp: a goto in THUG2's script, a clip in the source game's set - taken too: an animation namespace of its own;
    // Ollie: THUG2's skater has it)
    const set = ["StretchtoFlailingFall", "FlailingFall", "Ollie", "GetUp", "Other"].map((d) => ({
        desc: d,
        file: `x\\${d}`,
    }));
    const found = stateAnims([career], thug2, set);
    assert.deepEqual(
        found.rows.map((r) => [r.desc, r.as]),
        [
            ["FlailingFall", "FlailingFall"],
            ["GetUp", "GetUp"],
            ["StretchtoFlailingFall", "StretchtoFlailingFall"],
        ],
    );
    assert.deepEqual([...found.states], [checksum("FlailingFall")]);
});

// (round T1BAIL) THUG1's and THPS4's engines ran their own scripts for the skater's SparksOn / SparksOff members
test("SKATER_RIGS: the scripts THUG1's and THPS4's sparks members ran", () => {
    for (const game of ["THUG1", "THPS4"])
        assert.deepEqual(SKATER_RIGS[game]?.memberScripts, { SparksOn: "sparks_on", SparksOff: "sparks_off" });
    assert.equal(SKATER_RIGS.THPS3?.memberScripts, undefined);
});
