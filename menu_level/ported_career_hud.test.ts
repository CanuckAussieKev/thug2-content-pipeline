import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import * as zlib from "node:zlib";
import { findInstalls } from "./loading_art_games.ts";
import {
    fontAudit,
    fontGlyphs,
    hudProfile,
    MESSAGE_FONT_PREFIX,
    nativeCashPanel,
    nativeFont,
    nativeSourcePicture,
    picturesFolder,
    readPngBgra,
    SHARP_PAGE_MARK,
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

test("writeCareerPictures: every THPS4 picture of its images folder, subfolders too, as images\\thps4\\<name>.img.xbx", () => {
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
        assert.equal(writeCareerPictures(overlay, "THUG1", install), 0); // (no THUG1 pictures in this install)
        assert.equal(writeCareerPictures(overlay, "THAW", install), 0);
        assert.equal(writeCareerPictures(overlay, "THPS4", undefined), 0);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("picturesFolder: a folder for the games whose pictures the careers bring", () => {
    assert.equal(picturesFolder("THPS4"), "thps4");
    assert.equal(picturesFolder("thps4"), "thps4");
    assert.equal(picturesFolder("THUG1"), "thug1");
    assert.equal(picturesFolder("THPS3"), "thps3");
    assert.equal(picturesFolder("THAW"), undefined);
});

// A font of THPS3 / THPS4's form (readSourceFont): glyphs packed edge to edge in one row of a 16-wide page, each glyph
// filled with its own palette index (1, 2...); index 0 transparent, every other one opaque (PS2 alpha 0x80) - and the
// page outside the glyphs opaque index 9, as some of THPS3's pages are.
function sourceFont(glyphs: { ch: number; baseline: number; w: number; h: number }[]): Buffer {
    const width = 16;
    const height = 8;
    const head = Buffer.alloc(16);
    head.writeUInt32LE(3, 8);
    head.writeUInt32LE(2, 12);
    head.writeUInt32LE(glyphs.length, 4);
    const map = Buffer.alloc(glyphs.length * 4);
    glyphs.forEach((g, i) => {
        map.writeUInt16LE(g.baseline, i * 4);
        map.writeInt16LE(g.ch, i * 4 + 2);
    });
    const page = Buffer.alloc(16);
    page.writeUInt16LE(width, 4);
    page.writeUInt16LE(height, 6);
    page.writeUInt16LE(8, 8);
    page.writeUInt32LE(0xcccccccc, 12);
    const texels = Buffer.alloc(width * height, 9);
    const rects = Buffer.alloc(4 + glyphs.length * 8);
    rects.writeUInt32LE(glyphs.length, 0);
    let x = 0;
    glyphs.forEach((g, i) => {
        for (let yy = 0; yy < g.h; yy++)
            for (let xx = 0; xx < g.w; xx++) texels[yy * width + x + xx] = xx === 0 && yy === 0 ? 0 : i + 1;
        rects.writeUInt16LE(x, 4 + i * 8);
        rects.writeUInt16LE(0, 6 + i * 8);
        rects.writeUInt16LE(g.w, 8 + i * 8);
        rects.writeUInt16LE(g.h, 10 + i * 8);
        x += g.w;
    });
    const palette = Buffer.alloc(0x400);
    for (let i = 1; i < 256; i++) palette.writeUInt32LE(0x80ffffff, i * 4);
    const out = Buffer.concat([head, map, page, texels, palette, rects]);
    out.writeUInt32LE(out.length, 0);
    out.writeUInt32LE(out.length - 16 - map.length, 16 + map.length);
    return out;
}

test("nativeFont: THUG2's header and 6-byte map entries; the glyphs packed again with a transparent gutter, marked sharp", () => {
    const source = sourceFont([
        { ch: 65, baseline: 3, w: 5, h: 3 },
        { ch: 66, baseline: 4, w: 6, h: 2 },
        { ch: 67, baseline: 2, w: 7, h: 3 },
    ]);
    const native = nativeFont(source);
    assert.deepEqual(
        [4, 8, 12, 16].map((at) => native.readUInt32LE(at)),
        [1, 3, 3, 2],
    );
    assert.equal(native.readUInt32LE(0), native.length);
    assert.deepEqual([native.readUInt16LE(20), native.readInt16LE(22), native.readUInt16LE(24)], [3, 65, 0]);
    assert.deepEqual([native.readUInt16LE(26), native.readInt16LE(28)], [4, 66]);
    const page = 0x14 + 3 * 6;
    assert.equal(native.readUInt32LE(page + 12), SHARP_PAGE_MARK);
    assert.equal(native.readUInt32LE(page), native.length - page);
    // (5 + 6 glyphs fit a 16-wide row with gutters - 1 + 5 + 1 + 6 + 1 - the third goes to the next row, the page 16 high)
    const { glyphs } = fontGlyphs(native, true);
    assert.equal(glyphs.size, 3);
    const audit = fontAudit(source, native);
    assert.deepEqual(audit, { glyphs: 3, wrongTexels: 0, openRing: 0 });
    const width = native.readUInt16LE(page + 4);
    const rects = page + 16 + width * native.readUInt16LE(page + 6) + 0x400 + 4;
    assert.deepEqual(
        [0, 1, 2].map((i) => [native.readUInt16LE(rects + i * 8), native.readUInt16LE(rects + i * 8 + 2)]),
        [
            [1, 1],
            [7, 1],
            [1, 5],
        ],
    );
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
// the overlay gets it - each character keeps its glyph (index and baseline), each glyph its texels, and (round FONTFIX)
// every glyph has a transparent texel all round it. (The "GOZD" of THPS3's messages was no conversion error: they were drawn in THUG2's testtitle,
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
            if (to.glyphs.size !== from.glyphs.size) wrong.push(`${game} ${file}`);
            // (round FONTFIX) each glyph's texels the source's, and a transparent texel all round it
            const audit = fontAudit(source, nativeFont(source));
            if (audit.wrongTexels || audit.openRing) wrong.push(`${game} ${file} ${JSON.stringify(audit)}`);
        }
    }
    assert.deepEqual(wrong, [], `${fonts} fonts`);
});

test("THPS3's message fonts: every font of its Data\\Fonts into the overlay under the messages' names (T3COMP)", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "t3fonts-"));
    try {
        const install = path.join(dir, "THPS3");
        fs.mkdirSync(path.join(install, "Data", "Fonts"), { recursive: true });
        const font = sourceFont([{ ch: 76, baseline: 2, w: 3, h: 3 }]);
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

test("nativeSourcePicture: THUG1's picture keeps its sizes and takes THUG2's +4; THPS4's sizes are powers of two", () => {
    const img = Buffer.alloc(32 + 64 + 16);
    img.writeUInt32LE(2, 0);
    img.writeUInt32LE(0xbd0000, 4);
    img.writeUInt32LE(16, 8);
    img.writeUInt32LE(1, 12);
    img.writeUInt32LE(0x13, 16);
    img.writeUInt32LE(64, 28);
    const t1 = nativeSourcePicture("THUG1", img);
    assert.equal(t1.readUInt32LE(4), 8);
    assert.equal(t1.readUInt32LE(8), 16);
    assert.equal(t1.readUInt32LE(12), 1);
    assert.equal(t1.subarray(32).equals(img.subarray(32)), true);
    const t4 = nativeSourcePicture("THPS4", Buffer.from(img));
    assert.equal(t4.readUInt32LE(8), 1 << 16);
});
