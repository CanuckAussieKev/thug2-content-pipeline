// base.ts with a stand-in for the model (a smooth x4 - bilinear over the padded image): tiling found by edge
// continuity and kept seamless, alpha kept, atlases found, the dictionaries' round trip, DXT's error bounds, and an
// install / switch / restore on a made-up game folder.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import * as dxt from "thug2-level-converter-core/level_port/dxt.ts";
import * as hd from "thug2-level-converter-core/level_port/hd_textures.ts";
import { readTex, type TexFile, type Texture, writeTex } from "thug2-level-converter-core/level_port/tex.ts";
import type { Image } from "thug2-level-converter-core/lib/frame_diff.ts";
import * as base from "./base.ts";
import * as delit from "./delight.ts";
import type { SceneGeometry } from "./delight_geometry.ts";

// ---- made-up textures ----

function texture(w: number, h: number, texel: (x: number, y: number) => [number, number, number, number]): Buffer {
    const out = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const [r, g, b, a] = texel(x, y);
            out.set(
                [b, g, r, a].map((v) => Math.max(0, Math.min(255, Math.round(v)))),
                (y * w + x) * 4,
            );
        }
    return out;
}

// periodic in both directions (tiles seamlessly)
const tiling = (w: number, h: number): Buffer =>
    texture(w, h, (x, y) => {
        const u = (2 * Math.PI * x) / w;
        const v = (2 * Math.PI * y) / h;
        return [128 + 90 * Math.sin(u), 128 + 70 * Math.cos(v), 128 + 50 * Math.sin(u + 2 * v), 255];
    });

// a ramp left to right: its last column far from its first
const ramp = (w: number, h: number): Buffer => texture(w, h, (x, y) => [(x * 255) / (w - 1), 100 + (y % 7), 60, 255]);

function asTexture(bgra: Buffer, w: number, h: number, format: number, checksum = 0x1234): Texture {
    const t: Texture = {
        checksum,
        width: w,
        height: h,
        texelDepth: 32,
        paletteDepth: 0,
        dxt: 0,
        palette: Buffer.alloc(0),
        levels: [],
    };
    t.dxt = format;
    let level = bgra;
    let lw = w;
    let lh = h;
    for (let n = 0; n < Math.log2(Math.min(w, h)) + 1; n++) {
        if (n) {
            level = hd.mipDown(level, lw, lh);
            lw >>= 1;
            lh >>= 1;
        }
        t.levels.push(format ? dxt.encode(level, lw, lh, format) : Buffer.from(level));
    }
    return t;
}

// the model's stand-in: x4, bilinear inside the (padded) image - its edges clamped, as a network sees only its input
function smooth4(images: Map<string, Image>): Map<string, Image> {
    const out = new Map<string, Image>();
    for (const [name, img] of images) {
        const w = img.width * 4;
        const h = img.height * 4;
        const rgb = new Uint8Array(w * h * 3);
        const at = (x: number, y: number, k: number): number =>
            img.rgb[
                (Math.min(img.height - 1, Math.max(0, y)) * img.width + Math.min(img.width - 1, Math.max(0, x))) * 3 + k
            ]!;
        for (let y = 0; y < h; y++) {
            const fy = (y + 0.5) / 4 - 0.5;
            const y0 = Math.floor(fy);
            const ty = fy - y0;
            for (let x = 0; x < w; x++) {
                const fx = (x + 0.5) / 4 - 0.5;
                const x0 = Math.floor(fx);
                const tx = fx - x0;
                for (let k = 0; k < 3; k++)
                    rgb[(y * w + x) * 3 + k] = Math.round(
                        (at(x0, y0, k) * (1 - tx) + at(x0 + 1, y0, k) * tx) * (1 - ty) +
                            (at(x0, y0 + 1, k) * (1 - tx) + at(x0 + 1, y0 + 1, k) * tx) * ty,
                    );
            }
        }
        out.set(name, { width: w, height: h, rgb });
    }
    return out;
}

const temps: string[] = [];
function temp(prefix: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    temps.push(dir);
    return dir;
}
test.after(() => {
    for (const dir of temps) fs.rmSync(dir, { recursive: true, force: true });
});

function upscaleOne(t: Texture, addressing: hd.Addressing, compress = true): Texture {
    const tex: TexFile = { version: 1, textures: [t] };
    const options = { ...hd.defaultOptions(4), cacheDir: temp("hd-base-cache-"), minSize: base.MIN_SIZE, compress };
    hd.upscaleTexFile(tex, new Map([[t.checksum, addressing]]), options, hd.newStats(), smooth4);
    return tex.textures[0]!;
}

// how far the wrap seam stands out: the step across it over the texture's typical step
const seamRatio = (bgra: Uint8Array, w: number, h: number): number => {
    const s = base.seams(bgra, w, h);
    return Math.max(s.edgeU / Math.max(s.stepU, 0.5), s.edgeV / Math.max(s.stepV, 0.5));
};

// ---- tests ----

test("tiling found by edge continuity", () => {
    assert.deepEqual(base.detectWrap(tiling(64, 64), 64, 64), { wrapU: true, wrapV: true });
    const r = base.detectWrap(ramp(64, 64), 64, 64);
    assert.equal(r.wrapU, false, "a ramp doesn't wrap in u");
    assert.equal(r.wrapV, true, "the ramp's rows repeat every 7: v found continuous enough");
});

test("a tiling texture stays seamless through the upscale (wrap padding); clamp padding would show the seam", () => {
    const w = 64;
    const src = tiling(w, w);
    const before = seamRatio(src, w, w);
    // (32-bit out: the pass's seams, not DXT's block steps)
    const wrapped = upscaleOne(asTexture(src, w, w, 0), { wrapU: true, wrapV: true }, false);
    const clamped = upscaleOne(asTexture(src, w, w, 0), { wrapU: false, wrapV: false }, false);
    assert.equal(wrapped.width, 256);
    const after = seamRatio(wrapped.levels[0]!, 256, 256);
    const afterClamped = seamRatio(clamped.levels[0]!, 256, 256);
    assert.ok(before < 2.5, `the source tiles (${before.toFixed(2)})`);
    assert.ok(after < 2.5, `wrap padding: the seam no stronger than the texture's own steps (${after.toFixed(2)})`);
    assert.ok(afterClamped > after * 1.5, `clamp padding shows it (${afterClamped.toFixed(2)} vs ${after.toFixed(2)})`);
});

test("alpha kept: a cut-out stays 0 / 255 and in place, opaque stays opaque, soft alpha keeps its level", () => {
    const w = 32;
    // a disc cut-out
    const cut = texture(w, w, (x, y) => [200, 80, 40, (x - 15.5) ** 2 + (y - 15.5) ** 2 < 100 ? 255 : 0]);
    const up = upscaleOne(asTexture(cut, w, w, 0), { wrapU: false, wrapV: false });
    assert.equal(up.dxt, 2, "a cut-out is written as DXT1 with 1-bit alpha");
    const a = dxt.decode(up.levels[0]!, 128, 128, up.dxt);
    let mismatched = 0;
    for (let y = 0; y < 128; y++)
        for (let x = 0; x < 128; x++) {
            const alpha = a[(y * 128 + x) * 4 + 3]!;
            assert.ok(alpha === 0 || alpha === 255, "binary alpha");
            const inside = ((x + 0.5) / 4 - 16) ** 2 + ((y + 0.5) / 4 - 16) ** 2 < 100;
            if ((alpha === 255) !== inside) mismatched++;
        }
    assert.ok(mismatched < 128 * 4, `the edge within a texel (${mismatched} texels differ)`);
    const opaque = upscaleOne(asTexture(tiling(w, w), w, w, 1), { wrapU: true, wrapV: true });
    const o = dxt.decode(opaque.levels[0]!, 128, 128, opaque.dxt);
    for (let i = 3; i < o.length; i += 4) assert.equal(o[i], 255);
    const soft = texture(w, w, (x) => [90, 90, 90, 40 + x * 5]);
    const s = upscaleOne(asTexture(soft, w, w, 0), { wrapU: false, wrapV: false });
    assert.equal(s.dxt, 5);
    const sb = dxt.decode(s.levels[0]!, 128, 128, 5);
    for (let x = 0; x < w; x++) {
        // every 4 x 4 block averages to the source texel's alpha (back-projection), give or take DXT5's steps
        let sum = 0;
        for (let k = 0; k < 16; k++) sum += sb[((8 + (k >> 2)) * 128 + x * 4 + (k & 3)) * 4 + 3]!;
        assert.ok(Math.abs(sum / 16 - (40 + x * 5)) <= 6, `column ${x}: ${sum / 16}`);
    }
});

test("atlases found; patterns, cut-out sheets and plain textures not", () => {
    const w = 64;
    // two different pictures stacked
    const stacked = texture(w, w, (x, y) => (y < 30 ? [200, 160, 40, 255] : [60, 70, 150 + (x % 5), 255]));
    assert.match(base.detectAtlas(stacked, w, w) ?? "", /seam at row 30/);
    const sideBySide = texture(w, w, (x, y) => (x < 40 ? [30 + (y % 3), 30, 30, 255] : [220, 220, 200, 255]));
    assert.match(base.detectAtlas(sideBySide, w, w) ?? "", /seam at column 40/);
    // rows of windows: strong seams, the same picture on both sides
    const windows = texture(w, w, (_x, y) => (y % 16 < 8 ? [20, 20, 30, 255] : [200, 200, 190, 255]));
    assert.equal(base.detectAtlas(windows, w, w), null);
    // a trim at the edge
    const trim = texture(w, w, (x, y) => (y < 4 ? [250, 250, 250, 255] : [90 + (x % 3), 60, 40, 255]));
    assert.equal(base.detectAtlas(trim, w, w), null);
    // sprites apart on transparent texels; hidden colour different on each side
    const sprites = texture(w, w, (x, y) =>
        x % 32 > 4 && x % 32 < 28 && y > 4 && y < 60 ? [180, 40, 40, 255] : x < 32 ? [0, 0, 0, 0] : [255, 0, 255, 0],
    );
    assert.equal(base.detectAtlas(sprites, w, w), null);
    assert.equal(base.detectAtlas(tiling(w, w), w, w), null);
});

test("texture dictionaries round-trip: read -> write -> read identical, upscaled too", () => {
    const tex: TexFile = {
        version: 1,
        textures: [
            asTexture(tiling(64, 32), 64, 32, 1, 1),
            asTexture(ramp(32, 32), 32, 32, 5, 2),
            asTexture(ramp(16, 16), 16, 16, 0, 3),
        ],
    };
    const bytes = writeTex(tex);
    const again = writeTex(readTex(bytes));
    assert.ok(again.equals(bytes));
    const read = readTex(bytes);
    hd.upscaleTexFile(
        read,
        new Map(),
        { ...hd.defaultOptions(4), cacheDir: temp("hd-base-cache-"), minSize: 32 },
        hd.newStats(),
        smooth4,
    );
    const hdBytes = writeTex(read);
    assert.ok(writeTex(readTex(hdBytes)).equals(hdBytes));
    const back = readTex(hdBytes);
    assert.deepEqual(
        back.textures.map((t) => [t.checksum, t.width, t.height, t.dxt, t.levels.length]),
        [
            [1, 256, 128, 1, 8],
            [2, 128, 128, 5, 8],
            [3, 16, 16, 0, 5], // (under 32: left as it was)
        ],
    );
    for (const t of back.textures)
        for (const [n, level] of t.levels.entries())
            assert.equal(
                level.length,
                t.dxt ? dxt.levelSize(t.width >> n, t.height >> n, t.dxt) : (t.width >> n) * (t.height >> n) * 4,
            );
});

test("DXT encode error bounds", () => {
    const rms = (a: Uint8Array, b: Uint8Array, channels: number[]): number => {
        let sum = 0;
        let n = 0;
        for (let i = 0; i < a.length; i += 4)
            for (const k of channels) {
                sum += (a[i + k]! - b[i + k]!) ** 2;
                n++;
            }
        return Math.sqrt(sum / n);
    };
    const w = 64;
    const smooth = tiling(w, w);
    const noisy = texture(w, w, (x, y) => [(x * 37 + y * 91) % 256, (x * 13 + y * 7) % 256, (x * y) % 256, 255]);
    const alpha = texture(w, w, (x, y) => [120, 130, 140, (x * 4 + y) % 256]);
    const dxt1Smooth = rms(smooth, dxt.decode(dxt.encode(smooth, w, w, 1), w, w, 1), [0, 1, 2]);
    const dxt1Noisy = rms(noisy, dxt.decode(dxt.encode(noisy, w, w, 1), w, w, 1), [0, 1, 2]);
    const dxt5Alpha = rms(alpha, dxt.decode(dxt.encode(alpha, w, w, 5), w, w, 5), [3]);
    assert.ok(dxt1Smooth < 6, `DXT1 smooth RMS ${dxt1Smooth.toFixed(2)}`);
    assert.ok(dxt1Noisy < 60, `DXT1 noise RMS ${dxt1Noisy.toFixed(2)}`);
    assert.ok(dxt5Alpha < 3, `DXT5 alpha RMS ${dxt5Alpha.toFixed(2)}`);
});

test("two sets side by side: each in its folder under the game's names, the game's and our overlays' files untouched, restore takes both out", () => {
    const game = temp("hd-base-game-");
    const onDisk = (rel: string): string => path.join(game, ...rel.split("\\")); // (the game's names are \-separated)
    const cacheRoot = temp("hd-base-sets-");
    const shipped = "Data\\levels\\xx\\xx.tex.xbx"; // (installed with the game: never written)
    const port = "thug2-decomp-port\\levels\\zz\\zz.tex.xbx"; // (a converter's output: the game reads its copy in the data overlay)
    const own = "thug2-decomp-data\\levels\\yy\\yy.tex.xbx"; // (the data overlay's own: over Data's yy, which is skipped)
    const original = writeTex({ version: 1, textures: [asTexture(tiling(64, 64), 64, 64, 1)] });
    const files = [shipped, port, own, "Data\\levels\\yy\\yy.tex.xbx"];
    for (const rel of files) {
        fs.mkdirSync(path.dirname(onDisk(rel)), { recursive: true });
        fs.writeFileSync(onDisk(rel), original);
    }
    fs.writeFileSync(path.join(game, base.INI), "[features]\r\nmute_audio=1\r\n");
    let calls = 0;
    const counting: hd.Upscaler = (images) => {
        calls++;
        return smooth4(images);
    };
    const options = {
        scope: "levels" as const,
        levels: null,
        buildOnly: false,
        cacheRoot,
        vramGb: 1,
        upscaler: counting,
    };
    assert.deepEqual(
        base.collect(game, "levels", null).map((e) => base.gameName(e)),
        ["levels\\xx\\xx.tex.xbx", "levels\\yy\\yy.tex.xbx", null],
    );
    const first = base.install(game, "pbrify", options);
    assert.equal(first.installed, 2);
    assert.equal(calls, 1);
    for (const rel of files) assert.ok(fs.readFileSync(onDisk(rel)).equals(original), `${rel} untouched`);
    const inSet = (model: string, name: string): string => path.join(game, base.SETS_DIR, model, ...name.split("\\"));
    for (const name of ["levels\\xx\\xx.tex.xbx", "levels\\yy\\yy.tex.xbx"])
        assert.equal(readTex(fs.readFileSync(inSet("pbrify", name))).textures[0]!.width, 256);
    assert.equal(base.selectedSet(game), "pbrify");
    // the second set beside the first: neither clobbered, the ini on the last one installed
    const pbrifyBytes = fs.readFileSync(inSet("pbrify", "levels\\xx\\xx.tex.xbx"));
    base.install(game, "seedvr2", options);
    assert.equal(calls, 2);
    assert.deepEqual(base.installedSets(game), ["pbrify", "seedvr2"]);
    assert.ok(fs.readFileSync(inSet("pbrify", "levels\\xx\\xx.tex.xbx")).equals(pbrifyBytes), "pbrify's kept");
    assert.ok(fs.existsSync(inSet("seedvr2", "levels\\yy\\yy.tex.xbx")));
    assert.equal(base.selectedSet(game), "seedvr2");
    assert.equal(base.readSet(game, "seedvr2")?.files.length, 2);
    // again from the cache (no model call), not selected with select: false
    base.install(game, "pbrify", { ...options, select: false });
    assert.equal(calls, 2);
    assert.equal(base.selectedSet(game), "seedvr2");
    assert.deepEqual(base.staleFiles(game, "pbrify"), []);
    // an original changed since (a level converted again): out of date
    fs.writeFileSync(onDisk(own), writeTex({ version: 1, textures: [asTexture(ramp(32, 32), 32, 32, 1)] }));
    assert.deepEqual(base.staleFiles(game, "pbrify"), ["levels\\yy\\yy.tex.xbx"]);
    // one set taken out: the other kept
    assert.equal(base.removeSet(game, "seedvr2"), 2);
    assert.deepEqual(base.installedSets(game), ["pbrify"]);
    // restore: every set and the ini's key gone, the rest of the ini kept
    const r = base.restore(game);
    assert.deepEqual(r, { removed: 2, restored: 0, kept: 0 });
    assert.ok(!fs.existsSync(path.join(game, base.SETS_DIR)));
    assert.equal(
        fs.readFileSync(path.join(game, base.INI), "latin1"),
        "[features]\r\nmute_audio=1\r\n\r\n[Graphics]\r\n",
    );
    assert.equal(base.selectedSet(game), "original");
    for (const rel of [shipped, port]) assert.ok(fs.readFileSync(onDisk(rel)).equals(original));
    fs.rmSync(game, { recursive: true, force: true });
    fs.rmSync(cacheRoot, { recursive: true, force: true });
});

test("an earlier version's install (the HD files in the data overlay) put back before a set is installed", () => {
    const game = temp("hd-base-legacy-");
    const cacheRoot = temp("hd-base-legacy-sets-");
    const original = writeTex({ version: 1, textures: [asTexture(tiling(64, 64), 64, 64, 1)] });
    const hdFile = Buffer.from("an HD file");
    const put = (rel: string, data: Buffer): void => {
        const file = path.join(game, ...rel.split("\\"));
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, data);
    };
    const sha = (b: Buffer): string => createHash("sha256").update(b).digest("hex");
    put("Data\\levels\\xx\\xx.tex.xbx", original);
    put("thug2-decomp-data\\levels\\xx\\xx.tex.xbx", hdFile); // (added)
    put("thug2-decomp-data\\levels\\yy\\yy.tex.xbx", hdFile); // (replaced: the original in the backup)
    put(`${base.HD_BACKUP}\\originals\\thug2-decomp-data\\levels\\yy\\yy.tex.xbx`, original);
    const target = (name: string): string => path.join("thug2-decomp-data", "levels", name, `${name}.tex.xbx`);
    put(
        `${base.HD_BACKUP}\\record.json`,
        Buffer.from(
            JSON.stringify({
                model: "pbrify",
                files: [
                    { target: target("xx"), original: null, installed: sha(hdFile) },
                    { target: target("yy"), original: sha(original), installed: sha(hdFile) },
                ],
            }),
        ),
    );
    base.install(game, "pbrify", {
        scope: "levels",
        levels: null,
        buildOnly: false,
        cacheRoot,
        vramGb: 1,
        upscaler: smooth4,
    });
    assert.ok(!fs.existsSync(path.join(game, target("xx"))), "the added file removed");
    assert.ok(fs.readFileSync(path.join(game, target("yy"))).equals(original), "the replaced one put back");
    assert.equal(base.readRecord(game), null);
    assert.ok(!fs.existsSync(path.join(game, base.BACKUP)));
    assert.equal(base.readSet(game, "pbrify")?.files.length, 2);
    fs.rmSync(game, { recursive: true, force: true });
    fs.rmSync(cacheRoot, { recursive: true, force: true });
});

test("iniWith: a key set, replaced and taken out as the game's Options screen writes it", () => {
    assert.equal(base.iniWith("", "Graphics", "texture_set", "pbrify"), "[Graphics]\r\ntexture_set=pbrify\r\n");
    assert.equal(
        base.iniWith("[Graphics]\r\nmsaa=4\r\n\r\n[features]\r\nx=1\r\n", "Graphics", "texture_set", "seedvr2"),
        "[Graphics]\r\nmsaa=4\r\ntexture_set=seedvr2\r\n\r\n[features]\r\nx=1\r\n",
    );
    assert.equal(
        base.iniWith("[graphics]\nTexture_Set = pbrify\n", "Graphics", "texture_set", "seedvr2"),
        "[graphics]\nTexture_Set =seedvr2\n",
    );
    assert.equal(
        base.iniWith("[Graphics]\r\ntexture_set=pbrify\r\nmsaa=2", "Graphics", "texture_set", null),
        "[Graphics]\r\nmsaa=2",
    );
    assert.equal(
        base.iniWith("[a]\r\nb=1", "Graphics", "texture_set", "pbrify"),
        "[a]\r\nb=1\r\n\r\n[Graphics]\r\ntexture_set=pbrify\r\n",
    );
    assert.equal(base.iniWith("[a]\r\nb=1\r\n", "Graphics", "texture_set", null), "[a]\r\nb=1\r\n");
});

test("buildSet with the meshes' uv rectangles: an atlas upscaled region by region, the others as before, the scenes in the file key", () => {
    const cacheRoot = temp("hd-base-atlas-");
    const w = 64;
    const sheet = texture(w, w, (x) => (x < 32 ? [220, 30, 30, 255] : [30, 30, 220, 255]));
    const tex = writeTex({
        version: 1,
        textures: [
            asTexture(sheet, w, w, 1, 0xa),
            asTexture(tiling(w, w), w, w, 1, 0xb),
            asTexture(ramp(w, w), w, w, 1, 0xc),
        ],
    });
    const cell = (u0: number, u1: number) => ({ u0, u1, v0: 0, v1: 1, clampU: true, clampV: true });
    const index = new Map([
        [0xa, [cell(0, 0.5), cell(0.5, 1)]],
        [0xb, [{ ...cell(0, 3), clampU: false, clampV: false }]],
    ]);
    const scenes: base.SceneSource = () => ({ index, signature: "s1", errors: [] });
    const { report } = base.buildSet([{ name: "x.tex.xbx", bytes: tex }], "pbrify", {
        cacheRoot,
        vramGb: 1,
        upscaler: smooth4,
        scenes,
    });
    assert.deepEqual(report.atlases, ["x.tex.xbx 0000000a: 2 regions"]);
    assert.equal(report.regions, 2);
    assert.deepEqual(report.unreferenced, ["x.tex.xbx 0000000c"]);
    assert.equal(report.upscaled, 3);
    assert.notEqual(base.fileKey(tex, "pbrify", true, "s1"), base.fileKey(tex, "pbrify", true, "s2"));
    fs.rmSync(cacheRoot, { recursive: true, force: true });
});

test("buildSet --delight: the texture de-lit before the model, the result pulled back to the de-lit texels, recorded", () => {
    const cacheRoot = temp("hd-base-delight-");
    const w = 64;
    // grain on a paint, lit brighter toward the top (bytes x 1.16 - x 0.86: in linear light x 1.4 - x 0.72): a wall's
    // painted fall-off toward its foot
    const lit = texture(w, w, (x, y) => {
        const light = Math.exp(-0.3 * ((y + 0.5) / w - 0.5));
        const grain = 1 + 0.1 * Math.sin(x * 2.1 + y * 1.3);
        return [110 * light * grain, 100 * light * grain, 90 * light * grain, 255];
    });
    const flat = texture(w, w, () => [90, 90, 90, 255]);
    // (0xf: the same picture, but only drawn as added light - a glow: left as it is; 0x10: the same picture where the
    // level says nothing of which way is up - left as it is)
    const tex = writeTex({
        version: 1,
        textures: [
            asTexture(lit, w, w, 0, 0xd),
            asTexture(flat, w, w, 0, 0xe),
            asTexture(lit, w, w, 0, 0xf),
            asTexture(lit, w, w, 0, 0x10),
        ],
    });
    const wall = { area: 10, coherence: 1, surface: true };
    const orientations = new Map([
        [0xd, wall],
        [0xe, wall],
        [0xf, { ...wall, surface: false }],
        [0x10, wall],
    ]);
    const up: delit.Evidence = { light: [0, -1], lines: [], faces: 2 };
    // (the level's geometry as delight_geometry.ts gives it: up is the top of every picture but 0x10's)
    const geometry = {
        facts: () => ({ area: 10, moving: false, backdrop: 0 }),
        evidence: (t: number) => (t === 0x10 ? { light: [0, 0], lines: [], faces: 2 } : up),
    } as unknown as SceneGeometry;
    const scenes: base.SceneSource = () => ({ index: new Map(), signature: "", errors: [], orientations, geometry });
    const name = "Data/levels/xx/xx.tex.xbx";
    const { files, report } = base.buildSet([{ name, bytes: tex }], "pbrify", {
        cacheRoot,
        vramGb: 1,
        upscaler: smooth4,
        scenes,
        delight: true,
    });
    assert.equal(report.delit, 1);
    assert.deepEqual([...report.delitLeft], [["only drawn as light (added, modulated) or on billboards", 1]]);
    // (a sky's or a model's dictionary, soft alpha, a cut-out: nothing de-lit)
    assert.equal(delit.leftAsItIs("Data/levels/xx_sky/xx_sky.tex.xbx", "opaque", wall), "a sky's");
    assert.match(delit.leftAsItIs("Data/models/skater/a.tex.xbx", "opaque", wall) ?? "", /not a level/);
    assert.match(delit.leftAsItIs(name, "smooth", wall) ?? "", /soft alpha/);
    assert.match(delit.skipReason(name, lit, "binary", wall, undefined) ?? "", /cut-out/);
    const file = [...files.values()][0]!;
    assert.deepEqual(base.readDelitRecord(file), { delight: delit.DELIGHT_VERSION, textures: ["0000000d"] });
    const out = readTex(fs.readFileSync(file)).textures.find((t) => t.checksum === 0xd)!;
    assert.equal(out.width, w * 4);
    const top = hd.topLevel(out);
    const wrap = base.detectWrap(lit, w, w);
    const expected = delit.delight(lit, w, w, { ...wrap, evidence: up }).bgra;
    assert.ok(!expected.equals(lit));
    // every 4 x 4 block averages to the de-lit texel (DXT's error aside), far from the lit original
    let toDelit = 0;
    let toLit = 0;
    for (let y = 0; y < w; y++)
        for (let x = 0; x < w; x++)
            for (let c = 0; c < 3; c++) {
                let sum = 0;
                for (let by = 0; by < 4; by++)
                    for (let bx = 0; bx < 4; bx++) sum += top[((y * 4 + by) * w * 4 + x * 4 + bx) * 4 + c]!;
                toDelit += Math.abs(sum / 16 - expected[(y * w + x) * 4 + c]!);
                toLit += Math.abs(sum / 16 - lit[(y * w + x) * 4 + c]!);
            }
    const n = w * w * 3;
    assert.ok(toDelit / n < 4 && toLit / n > 2 * (toDelit / n), `to de-lit ${toDelit / n}, to lit ${toLit / n}`);
    assert.notEqual(base.fileKey(tex, "pbrify", true, ""), base.fileKey(tex, "pbrify", true, "", true));
    fs.rmSync(cacheRoot, { recursive: true, force: true });
});
