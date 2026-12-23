// NOT ORIGINAL - career_flags.ts: a ported career's global flags in a space of their own (round CAREERFLAGS).

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { nameTok, Source, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import {
    careerOwnsCheats,
    FLAG_COMMANDS,
    ownGlobalFlags,
    sharedFlags,
    startFlags,
    startFlagsText,
} from "./career_flags.ts";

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

// (round T1FLAGS2) .qb bytes: a file's statements, then its names table
const qbFile = (lines: (string | number)[][], scripts: Record<string, (string | number)[][]> = {}): Buffer => {
    const out: Buffer[] = [];
    const seen = new Set<string>();
    const name = (s: string): Buffer => {
        seen.add(s);
        return Buffer.concat([Buffer.from([0x16]), Buffer.from(Uint32Array.of(checksum(s)).buffer)]);
    };
    const tok = (t: string | number): Buffer =>
        t === "="
            ? Buffer.from([0x07])
            : t === "if"
              ? Buffer.from([0x25])
              : t === "endif"
                ? Buffer.from([0x28])
                : typeof t === "number"
                  ? Buffer.concat([Buffer.from([0x17]), Buffer.from(Int32Array.of(t).buffer)])
                  : name(t);
    const line = (l: (string | number)[]): Buffer => Buffer.concat([...l.map(tok), Buffer.from([0x01])]);
    for (const l of lines) out.push(line(l));
    for (const [s, body] of Object.entries(scripts)) {
        out.push(Buffer.concat([Buffer.from([0x23]), name(s), Buffer.from([0x01])]));
        for (const l of body) out.push(line(l));
        out.push(Buffer.from([0x24, 0x01]));
    }
    for (const s of seen)
        out.push(
            Buffer.concat([
                Buffer.from([0x2b]),
                Buffer.from(Uint32Array.of(checksum(s)).buffer),
                Buffer.from(`${s}\0`, "latin1"),
            ]),
        );
    out.push(Buffer.from([0x00]));
    return Buffer.concat(out);
};

test("startFlags: the start-up's flags outside any condition, each bit's other names with it, THUG2's options apart (T1FLAGS2)", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "startflags-"));
    try {
        fs.writeFileSync(
            path.join(dir, "global_flags.qb"),
            qbFile([
                ["LEVEL_UNLOCKED_SCH", "=", 101],
                ["LEVEL_UNLOCKED_NJ", "=", 101],
                ["LEVEL_UNLOCKED_NY", "=", 102],
                ["SOUNDS_SONGORDER_RANDOM", "=", 300],
            ]),
        );
        fs.writeFileSync(
            path.join(dir, "startup.qb"),
            qbFile([], {
                default_system_startup: [
                    ["SetGlobalFlag", "flag", "=", "LEVEL_UNLOCKED_SCH"],
                    ["if", "IsXbox"],
                    ["SetGlobalFlag", "flag", "=", "LEVEL_UNLOCKED_NY"],
                    ["endif"],
                    ["SetGlobalFlag", "flag", "=", "SOUNDS_SONGORDER_RANDOM"],
                ],
            }),
        );
        const s = startFlags(dir, false, new Set([checksum("SOUNDS_SONGORDER_RANDOM")]));
        assert.deepEqual(s.flags, ["LEVEL_UNLOCKED_SCH", "LEVEL_UNLOCKED_NJ"]);
        assert.deepEqual(s.aliases, ["LEVEL_UNLOCKED_NJ"]);
        assert.deepEqual(s.options, ["SOUNDS_SONGORDER_RANDOM"]);
        assert.deepEqual(s.sources, ["startup.qb default_system_startup"]);
        assert.equal(startFlagsText(s), " start_flags=[LEVEL_UNLOCKED_SCH LEVEL_UNLOCKED_NJ]");
        assert.equal(startFlagsText({ ...s, flags: [] }), "");
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("a career owning its cheats: CHEAT_* flags its own, a cheat's name the flag it stands for (T1FLAGS2)", () => {
    const s = source([
        ...call("GetGlobalFlag", "CHEAT_KID"),
        ...call("SetGlobalFlag", "CHEAT_UNLOCKED_3"),
        n("cheat_flag"),
        eq,
        n("CHEAT_KID"),
        eol,
    ]);
    const names = new Map<number, string>();
    const cheats = {
        aliases: new Map([[checksum("CHEAT_KID"), checksum("CHEAT_ON_8")]]),
        texts: new Map([[checksum("CHEAT_ON_8"), "CHEAT_ON_8"]]),
    };
    assert.equal(ownGlobalFlags(s, new Set(), names, cheats), 2);
    assert.deepEqual(commandsOf(s, 0), ["PortedCareer_GetFlag", "PortedCareer_SetFlag"]);
    const body = s.scripts.get(checksum("s0"))!;
    assert.ok(!body.some((t) => t.t === 0x16 && t.name() === checksum("CHEAT_KID")));
    assert.equal(body.filter((t) => t.t === 0x16 && t.name() === checksum("CHEAT_ON_8")).length, 2);
    assert.equal(names.get(checksum("CHEAT_ON_8")), "CHEAT_ON_8");
    // (without: THUG2's)
    const t = source([...call("GetGlobalFlag", "CHEAT_KID")]);
    assert.equal(ownGlobalFlags(t, new Set(), new Map([[checksum("CHEAT_KID"), "CHEAT_KID"]])), 0);
    assert.ok(careerOwnsCheats("thug1") && careerOwnsCheats("THPS3") && !careerOwnsCheats("THPS4"));
});
