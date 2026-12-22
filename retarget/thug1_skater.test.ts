// NOT ORIGINAL - thug1_skater.ts: THUG1's skater set read from its start-up and animload scripts, and its career skater
// on THUG1's own skeleton (round T1ANIMS). The install test runs when THUG1 (C:\Games\THUG1, or THUG1_GAME) and a
// THUG2 game with loose scripts (THUG2_SKELETON_GAME) are there.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";
import { checksum, QbFile } from "thug2-level-converter-core/level_port/qb.ts";
import { ownAnimsMissing } from "../menu_level/career_anims.ts";
import { calledScript, REFERENCE, rig, scriptsRun, skaterRows, Thug1Skater } from "./thug1_skater.ts";

const u32 = (v: number): Buffer => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(v >>> 0);
    return b;
};
const nm = (s: string): Buffer => Buffer.concat([Buffer.from([0x16]), u32(checksum(s))]);
const EQ = Buffer.from([0x07]);
const ALL = Buffer.from([0x2c]);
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
const load = (f: string, d: string): Buffer[] => [
    nm("LoadAnim"),
    nm("name"),
    EQ,
    STR(f),
    nm("descChecksum"),
    EQ,
    nm(d),
];

test("calledScript: `<name>` and `<name> <...>` run a script; a command with parameters doesn't", () => {
    const f = file(
        ["a", "set_0", "PlayAnim", "Anim"],
        script("a", [nm("set_0"), ALL], [nm("set_0")], [nm("PlayAnim"), nm("Anim"), EQ, nm("set_0")]),
    );
    const lines = f.scripts.get(checksum("a"))!;
    assert.equal(calledScript(lines[0]!), checksum("set_0"));
    assert.equal(calledScript(lines[1]!), checksum("set_0"));
    assert.equal(calledScript(lines[2]!), undefined);
});

test("skaterRows: the sets THUG1's start-up loads for its skater, under its skater's reference only", () => {
    const startup = file(
        ["load_permanent_anims", "load_unloadable_anims", "load_net_anims", "animload_THPS5_human", "animload_SI_flag"],
        script("load_permanent_anims", [nm("animload_THPS5_human"), ALL], [nm("animload_SI_flag"), ALL]),
        script("load_unloadable_anims", [nm("animload_THPS5_human_unloadable"), ALL]),
        script("load_net_anims", [nm("animload_THPS5_human_net"), ALL]),
    );
    const allanims = file(
        [
            "animload_THPS5_human",
            "animload_THPS5_human_0",
            "animload_THPS5_human_unloadable",
            "animload_THPS5_human_net",
            "animload_SI_flag",
            "SetReferenceChecksum",
            "Ollie",
            "Kickflip",
            "NetOnly",
            "Flag",
        ],
        script("animload_THPS5_human", [nm("animload_THPS5_human_0"), ALL]),
        script(
            "animload_THPS5_human_0",
            [nm("SetReferenceChecksum"), nm(REFERENCE)],
            load("anims\\skater\\Ollie.ska", "Ollie"),
        ),
        script(
            "animload_THPS5_human_unloadable",
            [nm("SetReferenceChecksum"), nm(REFERENCE)],
            load("anims\\skater\\Kickflip.ska", "Kickflip"),
        ),
        script(
            "animload_THPS5_human_net",
            [nm("SetReferenceChecksum"), nm(REFERENCE)],
            load("anims\\skater\\NetOnly.ska", "NetOnly"),
        ),
        script(
            "animload_SI_flag",
            [nm("SetReferenceChecksum"), nm("animload_SI_flag")],
            load("anims\\si\\Flag.ska", "Flag"),
        ),
    );
    assert.deepEqual(scriptsRun(startup, [checksum("load_unloadable_anims")]), [
        checksum("load_unloadable_anims"),
        checksum("animload_THPS5_human_unloadable"),
    ]);
    assert.deepEqual(
        skaterRows(startup, allanims).map((r) => r.desc),
        ["Ollie", "Kickflip"],
    );
});

const THUG1 = process.env.THUG1_GAME ?? "C:/Games/THUG1";
const THUG2 = process.env.THUG2_SKELETON_GAME ?? "C:/Games/THUG2_PM_BAK";
const installed = fs.existsSync(THUG1) && fs.existsSync(`${THUG2}/Data/scripts/allanims.qb`);

test("THUG1's career skater on THPS5_human: THUG1's clips as they are, THUG2's others retargeted, none past the cache", {
    skip: !installed && "no THUG1 / THUG2 install",
}, () => {
    const thug1 = new Thug1Skater(THUG1);
    const rows = thug1.rows();
    assert.ok(rows.length > 1000, `${rows.length} rows`);
    const own = rig(THUG1, THUG2).own("thug1", []);
    assert.equal(own.skeleton, "thug1_skater");
    assert.deepEqual(own.files.get("skeletons/thug1_skater.ske.xbx"), thug1.skeletonFile);
    // (THUG1's skater clips all read; the few that don't are its people's on another rig)
    for (const u of own.counts.thps4Unread) assert.match(u, /^Ped_/);
    // every clip it writes fits the animation cache or isn't cached (round T1CUTACTORS)
    for (const [rel, bytes] of own.files) {
        if (!rel.endsWith(".ska.xbx")) continue;
        const flags = bytes.readUInt32LE(4);
        const fits = 20 * bytes.readUInt32LE(0x10) < 0x10000 && 16 * bytes.readUInt32LE(0x14) < 0x10000;
        assert.ok(fits || flags & 0x1000, `${rel} past the cache`);
    }
    // the poses the main install held (round T1ANIMS's report: THUG1's skater scripts' landing / walking clips)
    const named = ["Idle2InAir", "WStand", "Wallplant_Ollie3", "CrouchedLand2", "CrouchedLandTurn", "IdleBump"].map(
        (n) => [checksum(n), n] as const,
    );
    assert.deepEqual(ownAnimsMissing(named, own), []);
});
