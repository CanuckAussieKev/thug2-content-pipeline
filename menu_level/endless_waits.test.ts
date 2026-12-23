// NOT ORIGINAL - (round T3TUT4) endless_waits.ts: the overlay's waits the port made endless, found in a compiled file.
import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, nameText } from "thug2-level-converter-core/level_port/qb.ts";
import { NEVER } from "thug2-level-converter-core/level_port/script_port.ts";
import { fileWaits } from "./endless_waits.ts";

const name = (n: string): number[] => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(checksum(n));
    return [0x16, ...b];
};
const script = (n: string, body: number[]): number[] => [0x23, ...name(n), ...body, 0x24, 0x01];
const IF = [0x47, 0, 0];
const wait = [...name("Wait"), 0x17, 1, 0, 0, 0, ...name("gameframe"), 0x01];

test("fileWaits: THPS3's GameFlow_Startup waiting on a left-out IntroScriptFinished - and nothing else", () => {
    const stuck = script("GameFlow_Startup", [
        0x01,
        0x20,
        0x01,
        ...IF,
        ...name("GotParam"),
        ...name(NEVER),
        0x01,
        0x22,
        0x01,
        0x28,
        0x01,
        ...wait,
        0x21,
        0x01,
    ]);
    const fine = script("WaitFrameLoop", [0x01, 0x20, 0x01, ...wait, 0x21, 0x01]);
    const ready = script("Ready", [
        0x01,
        0x20,
        0x01,
        ...IF,
        ...name("SkatersAreReady"),
        0x01,
        0x22,
        0x01,
        0x28,
        0x01,
        ...wait,
        0x21,
        0x01,
    ]);
    const file = Buffer.from([0x01, ...stuck, ...fine, ...ready, 0x00]);
    const waits = fileWaits(file, "scripts/game/levels.qb");
    assert.deepEqual(waits, [
        { file: "scripts/game/levels.qb", script: nameText(checksum("GameFlow_Startup"), new Map()), loops: [0] },
    ]);
});
