// (round T3LOAD3) negation_audit.ts: a real negation (0x39) against a call of a name NOT.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { countNegations, countTsNegations } from "./negation_audit.ts";

const name = (text: string): number[] => {
    const b = Buffer.alloc(5);
    b[0] = 0x16;
    b.writeUInt32LE(qb.checksum(text), 1);
    return [...b];
};

test("countNegations: `if ! X` is a 0x39 token, `if NOT X` a name NOT (any case)", () => {
    // if ! GotPart / if NOT GotPart / if not GotPart (0x47 if + its 2-byte offset)
    const data = Uint8Array.from([
        ...[0x47, 0, 0, 0x39, ...name("GotPart"), 0x01],
        ...[0x47, 0, 0, ...name("NOT"), ...name("GotPart"), 0x01],
        ...[0x47, 0, 0, ...name("not"), ...name("GotPart"), 0x01],
        0x00,
    ]);
    assert.deepEqual(countNegations(data), { negations: 1, notNames: 2 });
});

test("countTsNegations: the translator's !(yield* X(...)) and NOT(N.X, ...)", () => {
    const text =
        "if (!(yield* GotPart({ part: N.a }))) {}\n" +
        "if (yield* NOT(N.PartGotFlag, { part: N.a })) {}\n" +
        '"NOT CAPTURED" // NOT a call\n';
    assert.deepEqual(countTsNegations(text), { negations: 1, notNames: 1 });
});
