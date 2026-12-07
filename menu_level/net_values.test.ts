// NOT ORIGINAL - unit tests of net_values.ts (the overlay's table of the script values only it has), on .qb token
// streams made here.

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { netValuesText, oursOnly, qbValues, writeNetValues } from "./net_values.ts";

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
const ARRAY = 0x05;
const ARRAY_END = 0x06;
const SCRIPT = 0x23;
const END_SCRIPT = 0x24;

// The game's own: a special item, a script, a CAS list with one part.
const BASE = qb(
    NL,
    "spraycan_details",
    EQ,
    OPEN,
    "model",
    EQ,
    "spraycan",
    CLOSE,
    NL,
    SCRIPT,
    "skater_spray",
    NL,
    "inner",
    EQ,
    "value",
    NL,
    END_SCRIPT,
    NL,
    "skater_m_head",
    EQ,
    ARRAY,
    OPEN,
    "desc_id",
    EQ,
    "head_a",
    CLOSE,
    ARRAY_END,
);
// The overlay's copy of it with the bike added (as the overlay's specialitems.qb is THUG2's plus the bike).
const OVERLAY = qb(
    NL,
    "spraycan_details",
    EQ,
    OPEN,
    "model",
    EQ,
    "spraycan",
    CLOSE,
    NL,
    "thaw_bmx_details",
    EQ,
    OPEN,
    "model",
    EQ,
    "bmx",
    CLOSE,
    NL,
    SCRIPT,
    "skater_spray",
    NL,
    "local_only",
    EQ,
    "value",
    NL,
    END_SCRIPT,
    NL,
    SCRIPT,
    "thaw_bmx_toggle",
    NL,
    END_SCRIPT,
    NL,
    "skater_m_head",
    EQ,
    ARRAY,
    OPEN,
    "desc_id",
    EQ,
    "head_a",
    CLOSE,
    OPEN,
    "desc_id",
    EQ,
    "head_ours",
    CLOSE,
    ARRAY_END,
);

test("top-level structures, scripts and parts; nothing inside a structure or a script", () => {
    const values = qbValues(OVERLAY);
    for (const name of ["spraycan_details", "thaw_bmx_details", "skater_spray", "thaw_bmx_toggle"]) {
        assert.ok(values.names.has(checksum(name)), name);
    }
    // (an array, a value inside a structure or a script, a part's key: not what a message names)
    for (const other of ["skater_m_head", "model", "local_only", "desc_id"])
        assert.ok(!values.names.has(checksum(other)), other);
    assert.deepEqual([...values.parts].sort(), [checksum("head_a"), checksum("head_ours")].sort());
});

test("only what the game's own files don't define", () => {
    const ours = oursOnly([OVERLAY], [BASE]);
    assert.deepEqual(
        ours.names,
        [checksum("thaw_bmx_details"), checksum("thaw_bmx_toggle")].sort((a, b) => a - b),
    );
    assert.deepEqual(ours.parts, [checksum("head_ours")]);
    // (a name the game defines in another of its files is the game's)
    const elsewhere = oursOnly([OVERLAY], [BASE, qb(NL, SCRIPT, "thaw_bmx_toggle", NL, END_SCRIPT)]);
    assert.deepEqual(elsewhere.names, [checksum("thaw_bmx_details")]);
});

test("a file cut short is read as far as it goes", () => {
    const cut = OVERLAY.subarray(0, 20); // (inside thaw_bmx_details' checksum)
    assert.doesNotThrow(() => qbValues(cut));
    assert.ok(qbValues(cut).names.has(checksum("spraycan_details")));
});

test("the table's text and file", () => {
    const text = netValuesText({ names: [0x1], parts: [0xabcdef12] });
    assert.match(text, /^# /);
    assert.match(text, /\n0x00000001 name\n0xABCDEF12 part\n$/);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "net-values-"));
    try {
        const overlay = path.join(dir, "overlay");
        fs.mkdirSync(path.join(overlay, "anteara", "scripts"), { recursive: true });
        fs.writeFileSync(path.join(overlay, "anteara", "scripts", "specialitems.qb"), OVERLAY);
        const scripts = path.join(dir, "Data", "scripts");
        fs.mkdirSync(scripts, { recursive: true });
        fs.writeFileSync(path.join(scripts, "specialitems.qb"), BASE);
        writeNetValues(overlay, [], scripts);
        const written = fs.readFileSync(path.join(overlay, "net_values.txt"), "utf8");
        assert.ok(
            written.includes(`0x${checksum("thaw_bmx_details").toString(16).toUpperCase().padStart(8, "0")} name`),
        );
        assert.ok(!written.includes(`0x${checksum("spraycan_details").toString(16).toUpperCase().padStart(8, "0")}`));
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
