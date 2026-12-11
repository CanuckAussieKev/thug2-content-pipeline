import assert from "node:assert/strict";
import { test } from "node:test";
import { nativeCashPanel } from "./ported_career_hud.ts";

test("nativeCashPanel: the sizes of the texture written out, the palette and texels as they are", () => {
    const dat = Buffer.alloc(32 + 1024 + 8);
    dat.writeUInt32LE(2, 0);
    dat.writeUInt32LE(0x410230, 4);
    dat.writeUInt32LE(7, 8);
    dat.writeUInt32LE(5, 12);
    dat.writeUInt32LE(0x13, 16);
    dat.writeUInt32LE(0x1e0080, 24);
    dat.writeUInt32LE(0x400, 28);
    dat[40] = 0x7f;
    const native = nativeCashPanel(dat);
    assert.equal(native.readUInt32LE(4), 8);
    assert.equal(native.readUInt32LE(8), 128);
    assert.equal(native.readUInt32LE(12), 32);
    assert.equal(native.readUInt32LE(16), 0x13);
    assert.equal(native.readUInt16LE(24), 128);
    assert.equal(native.readUInt16LE(26), 30);
    assert.equal(native.readUInt32LE(28), 0x400);
    assert.equal(native[40], 0x7f);
    assert.equal(native.length, dat.length);
});
