// (round T1CUTACTORS) The animation-cache audit: its rule on made-up headers, and over a game's data (THUG2_CAREER_GAME,
// else the user's C:\Games\THUG2, read only) no clip the cache takes is past its 16-bit offsets - THUG2's own and every
// converted one.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { audit, cached, clipKeys, fitsCache } from "./anim_cache_audit.ts";

function header(flags: number, rotations: number, translations: number): Buffer {
    const b = Buffer.alloc(0x18);
    b.writeUInt32LE(1, 0);
    b.writeUInt32LE(flags, 4);
    b.writeUInt32LE(rotations, 0x10);
    b.writeUInt32LE(translations, 0x14);
    return b;
}

test("(round T1CUTACTORS) a compressed clip without the no-cache flag is cached; 20-byte keys past 64 KB don't fit", () => {
    const big = clipKeys(header(0x06800000, 6305, 828), "big", true)!;
    assert.equal(cached(big), true);
    assert.equal(fitsCache(big), false); // (6,305 x 20 bytes: THUG1's Intro_01 Eric)
    const flagged = clipKeys(header(0x06801000, 6305, 828), "flagged", true)!;
    assert.equal(cached(flagged), false);
    const small = clipKeys(header(0x06810000, 3276, 4095), "small", false)!;
    assert.equal(fitsCache(small), true);
    assert.equal(fitsCache(clipKeys(header(0x06810000, 3277, 0), "r", false)!), false);
    assert.equal(cached(clipKeys(header(0x17400000, 99999, 0), "float keys", true)!), false);
});

const GAME = process.env["THUG2_CAREER_GAME"] ?? "C:\\Games\\THUG2";
const ROOT = fs.existsSync(path.join(GAME, "Game", "Data")) ? path.join(GAME, "Game") : GAME;
const folders = fs.existsSync(ROOT)
    ? fs
          .readdirSync(ROOT)
          .filter((f) => f === "Data" || f.startsWith("thug2-decomp-"))
          .map((f) => path.join(ROOT, f))
          .filter((f) => fs.statSync(f).isDirectory())
    : [];
const skip = folders.length === 0 && `needs a game's data (${GAME} or THUG2_CAREER_GAME)`;

test("(round T1CUTACTORS) no clip the game caches is past the cache's offsets", { skip }, () => {
    for (const folder of folders) {
        const a = audit(folder);
        assert.deepEqual(
            a.garbled.map((c) => c.where),
            [],
            `${folder}: clips the cache would garble`,
        );
    }
});
