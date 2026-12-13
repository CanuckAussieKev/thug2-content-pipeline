// NOT ORIGINAL - career_moves.ts: which of THUG2's moves a ported career's game had (round CAREERMOVES).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { careerMoves, MOVES, movesNs } from "./career_moves.ts";

const set = (...names: string[]): Set<number> => new Set(names.map(checksum));
const thug2 = new Set(MOVES.flatMap((m) => m.physics ?? []).map(checksum));
const entry = (...flags: string[]): Struct =>
    new Struct([
        [new Name(checksum("Trigger")), new Struct([])],
        ...flags.map((f): [null, QbValue] => [null, new Name(checksum(f))]),
    ]);

test("a move is the game's when its physics.qb has the move's own tuning, or its trick set the move's list", () => {
    const tricks = new Map<number, QbValue>([
        [checksum("Reverts"), [entry()]],
        [checksum("ManualTricks"), []],
        [
            checksum("GroundTricks"),
            [
                entry(),
                new Struct([
                    [new Name(checksum("Params")), new Struct([[null, new Name(checksum("PowerSlide"))]])],
                    [new Name(checksum("Trigger")), new Struct([])],
                ]),
            ],
        ],
    ]);
    const moves = careerMoves(set("Spine_Max_Width", "Skitch_Max_Distance", "Wall_Ride_Gravity"), tricks, thug2, "G");
    const had = (m: string): boolean => moves.find((r) => r.move === m)!.had;
    assert.equal(had("spine_transfer"), true);
    assert.equal(had("skitch"), true);
    assert.equal(had("acid_drop"), false);
    assert.equal(had("wallplant"), false);
    assert.equal(had("walking"), false);
    assert.equal(had("focus"), false);
    assert.equal(had("revert"), true);
    assert.equal(had("manual"), false); // (an empty list)
    assert.equal(had("lip"), false); // (no list)
    assert.equal(had("powerslide"), true);
    assert.match(moves.find((r) => r.move === "skitch")!.evidence, /G physics.qb Skitch_Max_Distance/);
    assert.match(movesNs(moves), /^moves=\{acid_drop=0 spine_transfer=1 skitch=1 wallplant=0 /);
});

test("a career without physics or tricks of its own has THUG2's moves", () => {
    for (const r of careerMoves(undefined, undefined, thug2, "G")) assert.equal(r.had, true, r.move);
});

test("every physics name the table uses is THUG2's (a typo would decide nothing)", () => {
    assert.throws(() => careerMoves(set(), undefined, set(), "G"), /isn't in THUG2's physics.qb/);
});
