// NOT ORIGINAL - unit tests of overlay_names.ts (the overlay's level files' names against its start files'), on
// overlays made here: .ts / .json files, and .qb token streams.

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { checkOverlay, groupOf, qdirStems, readOverlay, readQb, readTs } from "./overlay_names.ts";

const json = (globals: Record<string, unknown>): string => JSON.stringify({ format: "qb-data 1", globals });

// Round C4PEDCRASH's case: a career script of a start profile's checksum (the case differs).
const PROFILES = readTs(
    'import { script } from "qb";\n',
    json({ THPS4_ped_ollie: { ped_body: { desc_id: "THPS4_ped_ollie" } }, a_value: 3 }),
    "scripts/profile_ped.ts",
);
const LEVEL = readTs(
    "",
    json({ sch_nodes: [{ Name: "TRG_Ped01", Class: "Pedestrian", profile: "THPS4_ped_ollie" }] }),
    "levels/sch/sch.ts",
);

test("a level file's script of a start structure's checksum is reported", () => {
    const career = readTs(
        'script("thps4_Ped_Ollie", { anim: N.Ollie }, function* (p) {\n});\n',
        null,
        "levels/alc/alc_career.ts",
    );
    const problems = checkOverlay([PROFILES, LEVEL, career]);
    assert.equal(problems.length, 1);
    assert.match(
        problems[0]!,
        /^taken: levels\/alc\/alc_career\.ts defines script thps4_Ped_Ollie, the checksum of struct THPS4_ped_ollie of scripts\/profile_ped\.ts/,
    );
});

test("the career's renamed script (thps4_Ped_Ollie_career) is clean", () => {
    const career = readTs('script("thps4_Ped_Ollie_career", function* (p) {\n});\n', null, "levels/alc/alc_career.ts");
    assert.deepEqual(checkOverlay([PROFILES, LEVEL, career]), []);
});

test("a profile with no structure, or naming a script, is reported; the level folder's own structures count", () => {
    const level = readTs(
        "",
        json({
            n: [
                { Name: "A", profile: "missing_profile" },
                { Name: "B", profile: "own_profile" },
                { Name: "C", profile: "a_value" },
            ],
        }),
        "levels/zoo/zoo.ts",
    );
    const career = readTs("", json({ own_profile: { ped_body: {} } }), "levels/zoo/zoo_career.ts");
    const problems = checkOverlay([PROFILES, level, career]);
    assert.deepEqual(problems, [
        "profile: levels/zoo/zoo.ts node A - profile=missing_profile names no structure",
        "profile: levels/zoo/zoo.ts node C - profile=a_value names value a_value of scripts/profile_ped.ts",
    ]);
});

test("Anteara Mod's files are their own start set", () => {
    assert.equal(groupOf("scripts/game/ped.ts"), "start");
    assert.equal(groupOf("anteara/scripts/profile_ped.ts"), "anteara");
    assert.equal(groupOf("anteara/levels/sch/sch.ts"), "anteara:anteara/levels/sch");
    assert.equal(groupOf("levels/sch/sch_career.ts"), "levels/sch");
    // (a level file against Anteara Mod's start files only when it is Anteara Mod's)
    const anteara = readTs("", json({ only_anteara: {} }), "anteara/scripts/x.ts");
    const level = readTs('script("only_anteara", function* () {});\n', null, "levels/sch/sch.ts");
    assert.deepEqual(checkOverlay([anteara, level]), []);
});

// A .qb token stream: numbers are token bytes, strings names (0x16 + the name's checksum).
function qb(...parts: Array<number | string>): Uint8Array {
    const bytes: number[] = [];
    for (const part of parts) {
        if (typeof part === "number") {
            bytes.push(part);
        } else {
            const value = checksum(part);
            bytes.push(0x16, value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff);
        }
    }
    bytes.push(0x00);
    return Uint8Array.from(bytes);
}
const NL = 0x01;
const EQ = 0x07;
const OPEN = 0x03;
const CLOSE = 0x04;
const SCRIPT = 0x23;
const ENDSCRIPT = 0x24;

test("the .qb form: globals, scripts and node profiles", () => {
    const start = readQb(qb(NL, "THPS4_ped_ollie", EQ, OPEN, "a", EQ, "b", CLOSE, NL), "scripts/profile_ped.qb");
    assert.deepEqual(
        start.defines.map((d) => [d.name, d.kind]),
        [[checksum("THPS4_ped_ollie"), "struct"]],
    );
    const career = readQb(qb(NL, SCRIPT, "thps4_Ped_Ollie", NL, ENDSCRIPT, NL), "levels/alc/alc_career.qb");
    assert.deepEqual(
        career.defines.map((d) => [d.name, d.kind]),
        [[checksum("thps4_Ped_Ollie"), "script"]],
    );
    const level = readQb(
        qb(NL, "nodes", EQ, OPEN, "Name", EQ, "TRG_Ped01", "profile", EQ, "THPS4_ped_ollie", CLOSE, NL),
        "levels/sch/sch.qb",
    );
    assert.deepEqual(
        level.profiles.map((p) => p.profile),
        [checksum("THPS4_ped_ollie")],
    );
    assert.equal(checkOverlay([start, career, level]).length, 1);
});

test("readOverlay reads both forms from a folder", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "overlay-names-"));
    try {
        fs.mkdirSync(path.join(root, "scripts"));
        fs.mkdirSync(path.join(root, "levels", "alc"), { recursive: true });
        fs.writeFileSync(path.join(root, "scripts", "profile_ped.ts"), "");
        fs.writeFileSync(path.join(root, "scripts", "profile_ped.json"), json({ THPS4_ped_ollie: { a: 1 } }));
        fs.writeFileSync(
            path.join(root, "levels", "alc", "alc_career.qb"),
            qb(NL, SCRIPT, "thps4_Ped_Ollie", NL, ENDSCRIPT, NL),
        );
        const files = readOverlay(root);
        assert.deepEqual(
            files.map((f) => f.rel),
            ["levels/alc/alc_career.qb", "scripts/profile_ped.ts"],
        );
        assert.equal(checkOverlay(files).length, 1);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("a file under scripts\\ that qdir.txt doesn't list is loaded with a level, not at start (round PORTGAP 3)", () => {
    const list = qdirStems("c:\\ports\\THUG2\\data\\scripts\\game\\Levels.qb\r\nc:\\x\\data\\scripts\\allanims.qb\r\n");
    assert.deepEqual([...list].sort(), ["allanims", "game/levels"]);
    const start = { game: list, anteara: null };
    assert.equal(groupOf("scripts/game/Levels.qb", start), "start");
    assert.equal(groupOf("scripts/game/Levels.ts", start), "start");
    assert.equal(groupOf("scripts/game/goals/goal_competition.qb", start), "scripts/game/goals");
    // (goal_competition.qb, loaded by a career's level load: a level's copy of its script is no start file's taken)
    const script = 'script("goal_comp_enter_area", function* () {});\n';
    const competition = readTs(script, null, "scripts/game/goals/goal_competition.ts");
    const level = readTs(script, null, "levels/alc/alc.ts");
    assert.deepEqual(checkOverlay([competition, level], start), []);
    assert.equal(checkOverlay([competition, level]).length, 1); // (no list: every file under scripts\ a start file)
});
