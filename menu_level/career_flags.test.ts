// NOT ORIGINAL - career_flags.ts: a ported career's global flags in a space of their own (round CAREERFLAGS).

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { nameTok, Source, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import {
    bitName,
    careerOwnsCheats,
    FLAG_COMMANDS,
    flagBits,
    flagNamesText,
    newCareerFlags,
    newCareerText,
    ownGlobalFlags,
    scopedFlagNames,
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
                : t === "["
                  ? Buffer.from([0x05])
                  : t === "]"
                    ? Buffer.from([0x06])
                    : t === "while"
                      ? Buffer.from([0x20])
                      : t === "repeat"
                        ? Buffer.from([0x21])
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

// (round T1FLAGS3) a staged folder of a numbered game's flags
const withFolder = (files: Record<string, Buffer>, body: (dir: string) => void): void => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "flagbits-"));
    try {
        for (const [n, data] of Object.entries(files)) fs.writeFileSync(path.join(dir, n), data);
        body(dir);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
};
const TABLE = qbFile([
    ["GOAL_LETTER_K", "=", 60],
    ["SKATESHOP_JUST_GOT_LEVEL4_GOAL", "=", 60],
    ["LEVEL_UNLOCKED_NJ", "=", 101],
    ["LEVEL_UNLOCKED_TD", "=", 101],
    ["LEVEL_UNLOCKED_SCH", "=", 101],
    ["LEVEL_UNLOCKED_AU", "=", 109],
    ["LEVEL_UNLOCKED_SE", "=", 109],
    ["CAREER_STARTED", "=", 115],
    ["SCREEN_MODE_STANDARD", "=", 406],
    ["MOVIE_UNLOCKED_KONA", "=", 406],
    ["GOT_ALL_GOALS", "=", 408],
    ["GAME_COMPLETED_SICK", "=", 237],
    ["CHEAT_UNLOCKED_1", "=", 120],
    ["CLEAR_GLOBAL_FLAGS", "=", "[", 109, 109, 408, "]"],
]);
const USES = qbFile([], {
    s1: [
        ["GetGlobalFlag", "flag", "=", "LEVEL_UNLOCKED_NJ"],
        ["SetGlobalFlag", "flag", "=", "LEVEL_UNLOCKED_SCH"],
        ["GetGlobalFlag", "flag", "=", "LEVEL_UNLOCKED_SE"],
        ["GetGlobalFlag", "flag", "=", "LEVEL_UNLOCKED_AU"],
        ["SetGlobalFlag", "flag", "=", "MOVIE_UNLOCKED_KONA"],
        ["GetGlobalFlag", "flag", "=", "SCREEN_MODE_STANDARD"],
        ["SetGlobalFlag", "flag", "=", "SKATESHOP_JUST_GOT_LEVEL4_GOAL"],
        ["SetFlag", "flag", "=", "GOAL_LETTER_K"],
    ],
});

test("flagBits: a numbered game's names of a bit are one flag - its first name used as a flag (T1FLAGS3)", () => {
    withFolder({ "global_flags.qb": TABLE, "s.qb": USES }, (dir) => {
        const shared = new Set([checksum("SCREEN_MODE_STANDARD")]);
        const bits = flagBits(dir, false, "THUG1", shared);
        assert.deepEqual(Object.fromEntries(bits.names), {
            LEVEL_UNLOCKED_TD: "LEVEL_UNLOCKED_NJ",
            LEVEL_UNLOCKED_SCH: "LEVEL_UNLOCKED_NJ",
            LEVEL_UNLOCKED_SE: "LEVEL_UNLOCKED_AU",
        });
        // (a goal's number is no flag's other name; THUG2's option is never merged with a career flag)
        assert.equal(bitName(bits, "GOAL_LETTER_K"), "GOAL_LETTER_K");
        assert.equal(bitName(bits, "MOVIE_UNLOCKED_KONA"), "MOVIE_UNLOCKED_KONA");
        assert.deepEqual(bits.apart, ["406: SCREEN_MODE_STANDARD MOVIE_UNLOCKED_KONA"]);
        assert.match(flagNamesText(bits), /^ flag_names=\{LEVEL_UNLOCKED_TD=LEVEL_UNLOCKED_NJ /);
        // (by name: THPS3's - nothing merged)
        assert.equal(flagBits(dir, false, "THPS3", shared).names.size, 0);
        assert.equal(flagNamesText(flagBits(dir, false, "THPS3", shared)), "");
    });
});

test("scopedFlagNames: the game's own copies of its flag constants are the flags, by their bits' names (PORTGAP 5)", () => {
    // (a file without a flag the scripts use: its numbers are no flags')
    const other = qbFile([["A_SPEED", "=", 12]]);
    withFolder({ "global_flags.qb": TABLE, "s.qb": USES, "other.qb": other }, (dir) => {
        const bits = flagBits(dir, false, "THUG1", new Set());
        const scoped = scopedFlagNames(dir, false, "thug1", bits);
        assert.equal(scoped.get("thug1_global_LEVEL_UNLOCKED_SE"), "LEVEL_UNLOCKED_AU");
        assert.equal(scoped.get("thug1_global_LEVEL_UNLOCKED_NJ"), "LEVEL_UNLOCKED_NJ");
        assert.ok(!scoped.has("thug1_global_A_SPEED"));
        assert.match(flagNamesText(bits, scoped), / thug1_global_LEVEL_UNLOCKED_SE=LEVEL_UNLOCKED_AU[ }]/);
        // (THPS3 keeps its flags by name: each its own)
        const named = scopedFlagNames(dir, false, "thps3");
        assert.equal(named.get("thps3_global_LEVEL_UNLOCKED_SE"), "LEVEL_UNLOCKED_SE");
    });
});

test("startFlags with a game's bits: one flag per bit, its name (T1FLAGS3)", () => {
    const startup = qbFile([], { default_system_startup: [["SetGlobalFlag", "flag", "=", "LEVEL_UNLOCKED_SCH"]] });
    withFolder({ "global_flags.qb": TABLE, "s.qb": USES, "startup.qb": startup }, (dir) => {
        const bits = flagBits(dir, false, "THUG1", new Set());
        assert.deepEqual(startFlags(dir, false, new Set(), bits).flags, ["LEVEL_UNLOCKED_NJ"]);
    });
});

test("newCareerFlags: THUG1's reset_career - its list cleared unless the game was completed, the rest kept (T1FLAGS3)", () => {
    const skateshop = qbFile([], {
        reset_career: [
            ["CareerReset"],
            ["UnSetGlobalFlag", "flag", "=", "GOT_ALL_GOALS"],
            ["Index", "=", 0],
            ["while"],
            ["if", "ArrayContains", "array", "=", "CLEAR_GLOBAL_FLAGS", "contains", "=", "Index"],
            ["if", "GetGlobalFlag", "flag", "=", "GAME_COMPLETED_SICK"],
            ["UnSetGlobalFlag", "flag", "=", "Index"],
            ["endif"],
            ["endif"],
            ["repeat", 512],
            ["SetGlobalFlag", "flag", "=", "LEVEL_UNLOCKED_SCH"],
            ["UnSetGlobalFlag", "flag", "=", "CAREER_STARTED"],
        ],
    });
    withFolder({ "global_flags.qb": TABLE, "s.qb": USES, "skateshop.qb": skateshop }, (dir) => {
        const shared = new Set([checksum("SCREEN_MODE_STANDARD")]);
        const bits = flagBits(dir, false, "THUG1", shared);
        const n = newCareerFlags(dir, false, bits, shared);
        assert.equal(n.source, "skateshop.qb reset_career");
        assert.deepEqual(n.listed, ["LEVEL_UNLOCKED_AU", "GOT_ALL_GOALS"]);
        assert.deepEqual(n.unless, ["GAME_COMPLETED_SICK"]);
        assert.deepEqual(n.always, ["GOT_ALL_GOALS", "CAREER_STARTED"]);
        assert.ok(n.keep.includes("CHEAT_UNLOCKED_1") && n.keep.includes("LEVEL_UNLOCKED_AU"));
        assert.ok(!n.keep.includes("CAREER_STARTED") && !n.keep.includes("LEVEL_UNLOCKED_SE"));
        assert.ok(!n.keep.includes("SCREEN_MODE_STANDARD"));
        assert.match(newCareerText(n), / listed=\[LEVEL_UNLOCKED_AU GOT_ALL_GOALS\] unless=\[GAME_COMPLETED_SICK\]\}$/);
        // (no reset_career: nothing kept)
        assert.equal(newCareerText(newCareerFlags(path.join(dir, "none"), false, bits, shared)), "");
    });
});

test("newCareerFlags: a reset_career that unsets every flag by a counter (THPS4's) keeps none (T1FLAGS3)", () => {
    // (<index>: a parameter token)
    const param = (n: string): Buffer =>
        Buffer.concat([Buffer.from([0x2d, 0x16]), Buffer.from(Uint32Array.of(checksum(n)).buffer)]);
    const body = Buffer.concat([
        Buffer.from([0x23, 0x16]),
        Buffer.from(Uint32Array.of(checksum("reset_career")).buffer),
        Buffer.from([0x01, 0x20, 0x01, 0x16]),
        Buffer.from(Uint32Array.of(checksum("UnSetGlobalFlag")).buffer),
        Buffer.from([0x16]),
        Buffer.from(Uint32Array.of(checksum("flag")).buffer),
        Buffer.from([0x07]),
        param("index"),
        Buffer.from([0x01, 0x21, 0x17, 0, 2, 0, 0, 0x01, 0x24, 0x01, 0x00]),
    ]);
    withFolder({ "global_flags.qb": TABLE, "s.qb": USES, "skateshop.qb": body }, (dir) => {
        const bits = flagBits(dir, false, "THPS4", new Set());
        const n = newCareerFlags(dir, false, bits, new Set());
        assert.ok(n.all && n.keep.length === 0);
        assert.equal(newCareerText(n), "");
    });
});
