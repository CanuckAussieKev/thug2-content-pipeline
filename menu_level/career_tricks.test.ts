// NOT ORIGINAL - career_tricks.ts: what a career's trick set takes from its game's scripts (round CAREERMOVES).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { inlineRepeatedTriggers, isTrick, isTrickList, THUG2_TRIGGERS, withKeyedRepeats } from "./career_tricks.ts";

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

test("TapOnceRelease is a trigger kind the engine knows (round CAREERANIMS: THPS3's / THPS4's No Comply)", () => {
    assert.ok(THUG2_TRIGGERS.includes("TapOnceRelease"));
});

test("a trigger written in script code with a repeated button is found (the engine would keep one)", () => {
    const u32 = (v: number): Buffer => {
        const b = Buffer.alloc(4);
        b.writeUInt32LE(v);
        return b;
    };
    const nm = (x: string): Buffer => Buffer.concat([Buffer.from([0x16]), u32(checksum(x))]);
    const kinds = new Set(THUG2_TRIGGERS.map(checksum));
    const statement = (...buttons: string[]): Buffer =>
        Buffer.concat([
            nm("DoTrick"),
            nm("Trigger"),
            Buffer.from([0x07, 0x03]),
            nm("TripleInOrder"),
            ...buttons.map(nm),
            Buffer.from([0x17]),
            u32(400),
            Buffer.from([0x04, 0x01]),
        ]);
    assert.equal(inlineRepeatedTriggers(statement("Up", "Up", "Triangle"), kinds), 1);
    assert.equal(inlineRepeatedTriggers(statement("Up", "Down", "Triangle"), kinds), 0);
    // (a structure whose first entry is a trigger kind, under no trigger key)
    const bare = Buffer.concat([
        nm("Foo"),
        Buffer.from([0x03]),
        nm("InOrder"),
        nm("X"),
        nm("X"),
        Buffer.from([0x04, 0x01]),
    ]);
    assert.equal(inlineRepeatedTriggers(bare, kinds), 1);
});
