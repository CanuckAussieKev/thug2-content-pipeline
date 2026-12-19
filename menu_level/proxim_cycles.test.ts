// NOT ORIGINAL - (round SCHCRASH) proxim_cycles.ts: the cycles of ProximNodes that Kill each other from their scripts.

import assert from "node:assert/strict";
import { test } from "node:test";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { findCycles, kills } from "./proxim_cycles.ts";

const name = (text: string): Tok => {
    const p = Buffer.alloc(4);
    p.writeUInt32LE(qb.checksum(text));
    return new Tok(0x16, p, 0);
};
const eq = new Tok(0x07, Buffer.alloc(0), 0);
const str = (text: string): Tok => new Tok(0x1b, Buffer.from(`${text}\0`, "latin1"), 0);
const line = new Tok(0x01, Buffer.alloc(0), 0);

test("a Kill's name= and prefix= are read, a line's end ends it", () => {
    // College's TRG_Clock_SoundsKillerScript: Kill prefix="TRG_Clock_Sounds"; then Kill name=TRG_Other; Create name=X
    const body = [
        name("Kill"),
        name("prefix"),
        eq,
        str("TRG_Clock_Sounds"),
        line,
        name("Kill"),
        name("name"),
        eq,
        name("TRG_Other"),
        line,
        name("Create"),
        name("name"),
        eq,
        name("TRG_NotKilled"),
        line,
    ];
    const k = kills(body, new Map());
    assert.deepEqual(k.prefixes, ["trg_clock_sounds"]);
    assert.deepEqual(k.names, [qb.checksum("TRG_Other")]);
});

test("a self-kill and a two-node loop are cycles; a chain isn't", () => {
    const edges = new Map<number, number[]>([
        [1, [1]], // (the clock's sound killer, killing itself by its prefix)
        [2, [3]],
        [3, [2]],
        [4, [5]],
        [5, []],
    ]);
    assert.deepEqual(findCycles(edges), [
        [1, 1],
        [2, 3, 2],
    ]);
});
