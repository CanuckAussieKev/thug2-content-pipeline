import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { nativeCashPanel, picturesFolder, writeCareerPictures } from "./ported_career_hud.ts";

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

test("writeCareerPictures: every THPS4 PanelSprites picture, subfolders too, as images\\thps4\\<name>.img.xbx", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "pictures-"));
    try {
        const install = path.join(root, "THPS4");
        const sprites = path.join(install, "Data", "Images", "PanelSprites");
        fs.mkdirSync(path.join(sprites, "SkateSprites"), { recursive: true });
        const dat = Buffer.alloc(32 + 64 + 16);
        dat.writeUInt32LE(2, 8);
        dat.writeUInt32LE(2, 12);
        dat.writeUInt32LE(0x13, 16);
        dat.writeUInt32LE(64, 28);
        fs.writeFileSync(path.join(sprites, "pro_thomasimg.dat"), dat);
        fs.writeFileSync(path.join(sprites, "SkateSprites", "level_top_pieceimg.dat"), dat);
        fs.writeFileSync(path.join(sprites, "readme.txt"), "not a picture");
        const overlay = path.join(root, "overlay");
        assert.equal(writeCareerPictures(overlay, "THPS4", install), 2);
        assert.deepEqual(fs.readdirSync(path.join(overlay, "images", "thps4")).sort(), [
            "level_top_piece.img.xbx",
            "pro_thomas.img.xbx",
        ]);
        const written = fs.readFileSync(path.join(overlay, "images", "thps4", "pro_thomas.img.xbx"));
        assert.equal(written.readUInt32LE(8), 4);
        assert.equal(writeCareerPictures(overlay, "THUG1", install), 0);
        assert.equal(writeCareerPictures(overlay, "THPS4", undefined), 0);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("picturesFolder: a folder for the games whose pictures the careers bring", () => {
    assert.equal(picturesFolder("THPS4"), "thps4");
    assert.equal(picturesFolder("thps4"), "thps4");
    assert.equal(picturesFolder("THUG1"), undefined);
});
