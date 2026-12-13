// NOT ORIGINAL - career_tricks.ts: what a career's trick set takes from its game's scripts (round CAREERMOVES).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import {
    engineEntries,
    isTrick,
    isTrickList,
    shortTriggers,
    THUG2_TRIGGERS,
    triggerGlobals,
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

test("the engine's structure: an equal unnamed name, or any unnamed value of the same kind, replaces the earlier", () => {
    const s = struct([null, n("InOrder")], [null, n("Square")], [null, n("Square")], [null, 200]);
    assert.equal(engineEntries(s).length, 3);
    assert.equal(
        engineEntries(struct([null, n("InOrder")], [null, n("Up")], [null, n("Down")], [null, 200])).length,
        4,
    );
    assert.equal(engineEntries(struct([null, 100], [null, 200])).length, 1); // (two unnamed integers: one)
    assert.equal(engineEntries(struct(["a", n("Up")], ["b", n("Up")])).length, 2);
});

test("a trigger a trick names by a global is a trigger: keyed, and a short one found (THPS4's manual branch flip)", () => {
    const flip = checksum("TRIGGER_MANUAL_BRANCHFLIP");
    const list = checksum("CasperBranches");
    const fields = new Map<number, QbValue>([
        [flip, struct([null, n("InOrder")], [null, n("Square")], [null, n("Square")], [null, 200])],
        [list, [struct(["Trigger", n("TRIGGER_MANUAL_BRANCHFLIP")], ["Scr", n("ManualLink")])]],
    ]);
    const names = new Map([[flip, "TRIGGER_MANUAL_BRANCHFLIP"]]);
    assert.deepEqual([...triggerGlobals(fields)], [flip]);
    // before: {InOrder Square 200} as the engine holds it - InOrder reads two buttons and a time
    assert.equal(shortTriggers(fields, names).length, 1);
    const keyed = new Map(
        [...fields].map(([k, v]): [number, QbValue] => [k, withKeyedRepeats(v, triggerGlobals(fields).has(k))[0]]),
    );
    assert.deepEqual(shortTriggers(keyed, names), []);
    assert.deepEqual(
        (keyed.get(flip) as Struct).entries.map(([k]) => (k === null ? null : k.value)),
        [null, checksum("a"), checksum("b"), null],
    );
});

test("a short trigger under a Trigger key is found; an unknown kind isn't measured", () => {
    const fields = new Map<number, QbValue>([
        [
            1,
            [
                struct([
                    "Trigger",
                    struct([null, n("TripleInOrder")], [null, n("Up")], [null, n("Triangle")], [null, 400]),
                ]),
            ],
        ],
        [2, [struct(["Trigger", struct([null, n("TapOnceRelease")], [null, n("Square")])])]],
        [3, [struct(["Trigger", struct([null, n("HoldThree")], [null, n("L1")], [null, n("R1")], [null, n("L2")])])]],
    ]);
    assert.equal(shortTriggers(fields, new Map()).length, 1);
});
