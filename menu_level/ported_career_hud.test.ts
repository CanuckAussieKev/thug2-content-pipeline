import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import * as zlib from "node:zlib";
import { findInstalls } from "./loading_art_games.ts";
import {
    fontGlyphs,
    hudProfile,
    MESSAGE_FONT_PREFIX,
    nativeCashPanel,
    nativeFont,
    picturesFolder,
    readPngBgra,
    thps3LetterFall,
    thps3TextFrames,
    writeCareerPictures,
    writeMessageFonts,
} from "./ported_career_hud.ts";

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

test("nativeFont: THUG2's format word after the first u32, each character map entry padded to 6 bytes", () => {
    const font = Buffer.alloc(16 + 2 * 4 + 5);
    font.writeUInt32LE(0x1234, 0);
    font.writeUInt32LE(2, 4); // characters
    font.writeUInt32LE(18, 8); // height
    font.writeUInt32LE(14, 12); // base
    font.writeUInt16LE(3, 16);
    font.writeInt16LE(65, 18);
    font.writeUInt16LE(4, 20);
    font.writeInt16LE(66, 22);
    font.write("PAGE!", 24, "latin1");
    const native = nativeFont(font);
    assert.equal(native.length, font.length + 4 + 2 * 2);
    assert.deepEqual(
        [0, 4, 8, 12, 16].map((at) => native.readUInt32LE(at)),
        [0x1234, 1, 2, 18, 14],
    );
    assert.deepEqual([native.readUInt16LE(20), native.readInt16LE(22), native.readUInt16LE(24)], [3, 65, 0]);
    assert.deepEqual([native.readUInt16LE(26), native.readInt16LE(28)], [4, 66]);
    assert.equal(native.toString("latin1", 32), "PAGE!");
    assert.throws(() => nativeFont(Buffer.alloc(8)));
});

// A PNG of the chunks given (CRCs left 0: the reader doesn't check them).
function png(chunks: [string, Buffer][]): Buffer {
    const parts: Buffer[] = [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])];
    for (const [type, body] of chunks) {
        const head = Buffer.alloc(8);
        head.writeUInt32BE(body.length, 0);
        head.write(type, 4, "latin1");
        parts.push(head, body, Buffer.alloc(4));
    }
    return Buffer.concat(parts);
}
function ihdr(width: number, height: number, colour: number): Buffer {
    const b = Buffer.alloc(13);
    b.writeUInt32BE(width, 0);
    b.writeUInt32BE(height, 4);
    b[8] = 8;
    b[9] = colour;
    return b;
}

test("readPngBgra: a paletted picture with its transparency, an RGBA one with a filter", () => {
    const paletted = png([
        ["IHDR", ihdr(2, 1, 3)],
        ["PLTE", Buffer.from([10, 20, 30, 40, 50, 60])],
        ["tRNS", Buffer.from([0])],
        ["IDAT", zlib.deflateSync(Buffer.from([0, 0, 1]))],
        ["IEND", Buffer.alloc(0)],
    ]);
    assert.deepEqual([...readPngBgra(paletted).bgra], [30, 20, 10, 0, 60, 50, 40, 255]);
    // (filter 1, Sub: the second pixel is the first plus its bytes)
    const rgba = png([
        ["IHDR", ihdr(2, 1, 6)],
        ["IDAT", zlib.deflateSync(Buffer.from([1, 1, 2, 3, 4, 1, 1, 1, 1]))],
        ["IEND", Buffer.alloc(0)],
    ]);
    const picture = readPngBgra(rgba);
    assert.equal(picture.width, 2);
    assert.deepEqual([...picture.bgra], [3, 2, 1, 4, 4, 3, 2, 5]);
});

test("hudProfile: none for a game without a known HUD or without its install", () => {
    assert.equal(hudProfile("THUG1", "C:/nowhere"), undefined);
    assert.equal(hudProfile("THPS3", undefined), undefined);
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "hud-"));
    try {
        assert.equal(hudProfile("THPS4", root), undefined); // (no panelstuff.qb)
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("thps3TextFrames: THPS3's trick string frames from panel.qb's Trick_Text_Properties (float steps)", () => {
    // THPS3's own values: scale 1.0, max_scale 1.2, min_scale 0.7, pulse_rate_up 0.05, pulse_rate_down 0.02,
    // text_duration 20 (tenths of a second)
    const frames = thps3TextFrames({
        scale: 1,
        maxScale: 1.2,
        minScale: 0.7,
        rateUp: 0.05,
        rateDown: 0.02,
        durationMs: 2000,
    });
    // ten steps of 0.05 leave a float just under 1.2: the eleventh peaks at 1.25
    assert.equal(frames.upFrames, 11);
    assert.equal(Math.fround(frames.peak), Math.fround(1.25 - 2.384185791015625e-7));
    assert.equal(frames.downFrames, 13);
    // the first 60 Hz frame past 2000 ms, and past 1000 ms (the points' letters)
    assert.equal(frames.holdFrames, 121);
    assert.equal(frames.pointsDelayFrames, 61);
    // fifty steps of 0.02 leave a float above 0
    assert.equal(frames.shrinkFrames, 51);
});

test("thps3LetterFall: a frame's move first, then 0.6 faster, until the room is fallen", () => {
    const moves = thps3LetterFall(3);
    assert.deepEqual(
        moves.map((m) => Math.round(m * 10) / 10),
        [0, 0.6, 1.2, 1.8],
    );
    assert.equal(thps3LetterFall(0).length, 0);
});

// (round T3COMP) The font audit: every font of THPS3's and THPS4's installs (when this machine has them) converted as
// the overlay gets it - each character keeps its glyph (index and baseline) and the page / rectangles after the map are
// the source's bytes. (The "GOZD" of THPS3's messages was no conversion error: they were drawn in THUG2's testtitle,
// whose own L is a slanted script L.)
test("font audit: every converted THPS3 / THPS4 font maps each character to its own glyph", () => {
    const installs = findInstalls();
    let fonts = 0;
    const wrong: string[] = [];
    for (const [game, parts, pattern] of [
        ["thps3", ["data", "fonts"], /\.fnt$/i],
        ["thps4", ["data", "fonts"], /fnt\.dat$/i],
    ] as const) {
        const install = installs[game];
        if (install === undefined) continue;
        const folder = path.join(install, ...parts);
        if (!fs.existsSync(folder)) continue;
        for (const file of fs.readdirSync(folder).filter((f) => pattern.test(f))) {
            const source = fs.readFileSync(path.join(folder, file));
            const from = fontGlyphs(source, false);
            const to = fontGlyphs(nativeFont(source), true);
            fonts += 1;
            for (const [ch, glyph] of from.glyphs)
                if (to.glyphs.get(ch) !== glyph) wrong.push(`${game} ${file} ${String.fromCharCode(ch)}`);
            if (to.glyphs.size !== from.glyphs.size || !to.rest.equals(from.rest)) wrong.push(`${game} ${file}`);
        }
    }
    assert.deepEqual(wrong, [], `${fonts} fonts`);
});

test("THPS3's message fonts: every font of its Data\\Fonts into the overlay under the messages' names (T3COMP)", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "t3fonts-"));
    try {
        const install = path.join(dir, "THPS3");
        fs.mkdirSync(path.join(install, "Data", "Fonts"), { recursive: true });
        const font = Buffer.alloc(16 + 4 + 3);
        font.writeUInt32LE(1, 4);
        font.writeInt16LE(76, 18);
        fs.writeFileSync(path.join(install, "Data", "Fonts", "Title.fnt"), font);
        fs.writeFileSync(path.join(install, "Data", "Fonts", "readme.txt"), "x");
        const overlay = path.join(dir, "overlay");
        assert.equal(writeMessageFonts(overlay, install), 1);
        const out = fs.readFileSync(path.join(overlay, "fonts", `${MESSAGE_FONT_PREFIX}title.fnt.xbx`));
        assert.deepEqual(out, nativeFont(font));
        assert.equal(MESSAGE_FONT_PREFIX, "thps3_font_");
        assert.equal(writeMessageFonts(overlay, undefined), 0);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
