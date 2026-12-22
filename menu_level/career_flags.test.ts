// NOT ORIGINAL - career_flags.ts: a ported career's global flags in a space of their own (round CAREERFLAGS).

import assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { nameTok, Source, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { FLAG_COMMANDS, ownGlobalFlags, sharedFlags } from "./career_flags.ts";

const n = (s: string, i = 0): Tok => nameTok(checksum(s), i);
const eq = new Tok(0x07, Buffer.alloc(0), 0);
const eol = new Tok(0x01, Buffer.alloc(0), 0);
const call = (command: string, flag: string): Tok[] => [n(command), n("flag"), eq, n(flag), eol];
const source = (...bodies: Tok[][]): Source => {
    const s = new Source(Buffer.from([0]), "x");
    for (const [k, b] of bodies.entries()) s.scripts.set(checksum(`s${k}`), b);
    return s;
};
const commandsOf = (s: Source, k: number): string[] =>
    s.scripts
        .get(checksum(`s${k}`))!
        .filter((t) => t.t === 0x16)
        .map((t) => [...FLAG_COMMANDS.values(), ...FLAG_COMMANDS.keys()].find((c) => checksum(c) === t.name()))
        .filter((c): c is string => c !== undefined);

test("every call of the three commands becomes the career's, in a statement and in an expression", () => {
    const s = source([
        ...call("GetGlobalFlag", "DIFFICULTY_MODE_TOO_EASY"),
        ...call("SetGlobalFlag", "GOT_ALL_GOALS"),
        ...call("UnSetGlobalFlag", "GOT_ALL_GOALS"),
        n("if"),
        n("GetGlobalFlag"),
        n("flag"),
        eq,
        n("KISS_SONGS_UNLOCKED"),
    ]);
    assert.equal(ownGlobalFlags(s, new Set(), new Map()), 4);
    assert.deepEqual(commandsOf(s, 0), [
        "PortedCareer_GetFlag",
        "PortedCareer_SetFlag",
        "PortedCareer_UnSetFlag",
        "PortedCareer_GetFlag",
    ]);
});

test("THUG2's options and cheats stay THUG2's flags", () => {
    const names = new Map([[checksum("CHEAT_HOVERBOARD"), "CHEAT_HOVERBOARD"]]);
    const s = source([
        ...call("GetGlobalFlag", "BLOOD_OFF"),
        ...call("GetGlobalFlag", "NO_DISPLAY_HUD"),
        ...call("GetGlobalFlag", "CHEAT_HOVERBOARD"),
        ...call("GetGlobalFlag", "DIFFICULTY_MODE_TOO_EASY"),
    ]);
    assert.equal(ownGlobalFlags(s, sharedFlags(), names), 1);
    assert.deepEqual(commandsOf(s, 0), ["GetGlobalFlag", "GetGlobalFlag", "GetGlobalFlag", "PortedCareer_GetFlag"]);
});

test("a structure's key named like a command is left alone; a flag held in a local is the career's", () => {
    const s = source([
        n("SetGlobalFlag"),
        eq,
        n("x"),
        eol,
        n("GetGlobalFlag"),
        n("flag"),
        eq,
        new Tok(0x17, Buffer.alloc(4), 0),
    ]);
    assert.equal(ownGlobalFlags(s, new Set(), new Map()), 1);
});

test("the shared flags are listed with their reasons", () => {
    const rows = JSON.parse(fs.readFileSync(new URL("./career_shared_flags.json", import.meta.url), "utf8")) as {
        name: string;
        reason: string;
    }[];
    assert.ok(rows.length > 0 && sharedFlags().size === rows.length);
    assert.ok(rows.every((r) => r.reason.length > 0));
});
