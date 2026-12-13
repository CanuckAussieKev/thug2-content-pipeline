// NOT ORIGINAL - career_tricks.ts: what a career's trick set takes from its game's scripts (round CAREERMOVES).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import {
    directionScripts,
    isTrick,
    isTrickList,
    renameCalls,
    THUG2_TRIGGERS,
    withKeyedRepeats,
} from "./career_tricks.ts";

const n = (s: string): Name => new Name(checksum(s));
const struct = (...e: [string | null, QbValue][]): Struct =>
    new Struct(e.map(([k, v]) => [k === null ? null : n(k), v]));

test("a trick: Params with a Name and what runs (Scr, Scripts or Template)", () => {
    assert.ok(isTrick(struct(["Scr", n("FlipTrick")], ["Params", struct(["Name", "Kickflip"], ["Score", 100])])));
    assert.ok(isTrick(struct(["Params", struct(["Name", "Fandangle"])], ["Scripts", n("FandangleArray")])));
    assert.ok(!isTrick(struct(["Params", struct(["Name", "x"])]))); // (nothing runs)
    assert.ok(!isTrick(struct(["Scr", n("FlipTrick")], ["Params", struct(["Score", 100])]))); // (no name)
});

test("a trick list: an array of structures each with a Trigger", () => {
    const entry = struct(["Trigger", struct([null, n("Press")])], ["TrickSlot", n("Air_SquareU")]);
    assert.ok(isTrickList([entry, entry]));
    assert.ok(!isTrickList([])); // (an empty array: not known to be one)
    assert.ok(!isTrickList([entry, struct(["Name", "x"])]));
    assert.ok(!isTrickList([n("Trick_Kickflip")]));
});

test("THUG2's trigger kinds are names", () => {
    for (const t of THUG2_TRIGGERS) assert.match(t, /^[A-Za-z]+$/);
});

test("a trigger's repeated buttons keyed a, b, as THUG2's own triggers - the engine keeps one unnamed value of each", () => {
    const trigger = struct(
        [null, n("TripleInOrder")],
        [null, n("Up")],
        [null, n("Up")],
        [null, n("Triangle")],
        [null, 400],
    );
    const [value, changed] = withKeyedRepeats([struct(["Trigger", trigger], ["Duration", 1000])]);
    assert.equal(changed, 1);
    const out = ((value as QbValue[])[0] as Struct).get("Trigger") as Struct;
    assert.deepEqual(
        out.entries.map(([k]) => (k === null ? null : k.value)),
        [null, checksum("a"), checksum("b"), null, null],
    );
    // (a trigger without repeats, and a structure that isn't a trigger, as they are)
    const once = struct(["Trigger", struct([null, n("Press")], [null, n("Square")], [null, 300])]);
    assert.equal(withKeyedRepeats(once)[1], 0);
    assert.equal(withKeyedRepeats(struct(["Params", struct([null, n("X")], [null, n("X")])]))[1], 0);
});

test("a trick's direction scripts: Prefix + its Template's suffixes (THPS4), its Scripts list (THPS3); not Scr (round THPS4GOALS3)", () => {
    const fields = new Map<number, QbValue>([
        [
            checksum("Trick_Darkslide"),
            struct(
                ["Params", struct(["Name", "Darkslide"], [null, n("IsSpecial")])],
                ["Template", n("Template1")],
                ["Prefix", "Trick_Darkslide"],
            ),
        ],
        [checksum("Template1"), ["_BS", "_FS", "_BS_180"]],
        [
            checksum("Trick_Hurricane"),
            struct(["Params", struct(["Name", "Hurricane"])], ["Scripts", n("HurricaneArray")]),
        ],
        [checksum("Trick_Kickflip"), struct(["Scr", n("FlipTrick")], ["Params", struct(["Name", "Kickflip"])])],
    ]);
    const globals = new Map<number, QbValue>([
        [checksum("HurricaneArray"), [n("Trick_Hurricane_BS"), n("Trick_Hurricane_FS")]],
    ]);
    const d = directionScripts(fields, globals);
    assert.deepEqual(
        [...d.scripts].sort(),
        [
            "Trick_Darkslide_BS",
            "Trick_Darkslide_FS",
            "Trick_Darkslide_BS_180",
            "Trick_Hurricane_BS",
            "Trick_Hurricane_FS",
        ]
            .map(checksum)
            .sort(),
    );
    assert.ok(!d.scripts.has(checksum("FlipTrick")));
    assert.equal(d.prefixes.get(checksum("Trick_Darkslide"))?.prefix, "Trick_Darkslide");
});

test("renameCalls: a translated script's names of renamed scripts replaced (a _180 script's Goto of its base)", () => {
    // script Trick_Darkslide_BS_180 / Goto Trick_Darkslide_BS / endscript (THUG2's format: 0x23 script, 0x16 names)
    const name = (s: string): Buffer => {
        const b = Buffer.alloc(5);
        b[0] = 0x16;
        b.writeUInt32LE(checksum(s) >>> 0, 1);
        return b;
    };
    const code = Buffer.concat([
        Buffer.from([0x23]),
        name("Trick_Darkslide_BS_180"),
        Buffer.from([0x01]),
        name("Goto"),
        name("Trick_Darkslide_BS"),
        Buffer.from([0x01, 0x24]),
    ]);
    const out = renameCalls(code, new Map([[checksum("Trick_Darkslide_BS"), checksum("thps4_Trick_Darkslide_BS")]]));
    assert.equal(out.readUInt32LE(13), checksum("thps4_Trick_Darkslide_BS") >>> 0);
    assert.equal(out.readUInt32LE(8), checksum("Goto") >>> 0);
    assert.equal(code.readUInt32LE(13), checksum("Trick_Darkslide_BS") >>> 0); // (the input untouched)
});
