// NOT ORIGINAL - (round FONTFIX) the converted careers' bitmap fonts: an audit and pictures, without the game.
//
//   node tools/pipeline/run.ts menu_level/font_preview.ts audit
//       every font of the THPS3 / THPS4 installs found: its glyphs, the texels a filtered glyph takes from outside its
//       rectangle in the source's page as the game got it before (openRing), and in nativeFont's page (0: none).
//   node tools/pipeline/run.ts menu_level/font_preview.ts preview <out folder>
//       THPS3's trick string and its points as the HUD draws them (the ported career's create_panel_stuff: font, scale,
//       colour, character spacing, shadow) at 2560x1440 and 1280x720 - before (the source's page, filtered, the old
//       shadow: shadow_off x the font's height on both axes) and after (nativeFont's page, magnified sharply, the
//       shadow from glyph 0 as THPS3 drew it) - as PNGs. (round FONT2) And a trick string with a gap's name in the gap
//       colour ("\c1": the font's colour table, color_tab) - before (the shadow drawn in the colour codes too, as THUG2's
//       text element does) and after (plain_shadow: black under every colour, as THPS3.exe 0x004F8560).
//
// The pictures follow the game's text drawer (src/render_pc/text.cpp GlyphRun::draw): each glyph a quad of whole pixels
// from the pen (the glyph's size x the scale x the display factor, truncated), the pen moved by the glyph and the
// character spacing; its texture coordinates the rectangle's edges, filtered bilinear (Direct3D 9's pixel centres: a
// quad's first pixel samples its left edge); colour and alpha the texel's x the element's, doubled; the shadow drawn
// first at its offset. A sharp page (SHARP_PAGE_MARK) is made floor(display factor) times larger first, as read_in does.

import * as fs from "node:fs";
import * as path from "node:path";
import { isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import { writePng } from "./level_select_icons.ts";
import { findInstalls } from "./loading_art_games.ts";
import {
    fontAudit,
    hudProfile,
    nativeFont,
    openRing,
    readNativeFont,
    readSourceFont,
    type SourceFont,
} from "./ported_career_hud.ts";

// A page as RGBA (the palette's PS2 alpha doubled), magnified `magnify` times as blocks.
interface Page {
    width: number;
    height: number;
    rgba: Float32Array; // 0 - 1
    magnify: number;
}
function pageOf(font: Omit<SourceFont, "map">, magnify: number): Page {
    const width = font.width * magnify;
    const height = font.pageHeight * magnify;
    const rgba = new Float32Array(width * height * 4);
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const index = font.texels[Math.floor(y / magnify) * font.width + Math.floor(x / magnify)]!;
            const at = (y * width + x) * 4;
            for (let c = 0; c < 3; c++) rgba[at + c] = font.palette[index * 4 + c]! / 255;
            const a = font.palette[index * 4 + 3]!;
            rgba[at + 3] = (a >= 0x80 ? 255 : a * 2) / 255;
        }
    return { width, height, rgba, magnify };
}
function bilinear(page: Page, u: number, v: number): number[] {
    const tx = u * page.width - 0.5;
    const ty = v * page.height - 0.5;
    const x0 = Math.floor(tx);
    const y0 = Math.floor(ty);
    const fx = tx - x0;
    const fy = ty - y0;
    const out = [0, 0, 0, 0];
    for (const [dx, dy, w] of [
        [0, 0, (1 - fx) * (1 - fy)],
        [1, 0, fx * (1 - fy)],
        [0, 1, (1 - fx) * fy],
        [1, 1, fx * fy],
    ] as const) {
        const x = Math.min(Math.max(x0 + dx, 0), page.width - 1);
        const y = Math.min(Math.max(y0 + dy, 0), page.height - 1);
        for (let c = 0; c < 4; c++) out[c]! += page.rgba[(y * page.width + x) * 4 + c]! * w;
    }
    return out;
}

// A text element of the HUD script: what the drawer needs.
interface Text {
    text: string;
    scale: number;
    rgba: number[]; // 0 - 255, 128 = 1 (doubled)
    spacing: number;
    shadow: [number, number] | null;
    table?: number[][]; // (round FONT2) the font's colour table: "\c<n>" draws in table[n - 1], \c0 the text's own
}
interface Canvas {
    width: number;
    height: number;
    rgba: Float32Array;
}

// The font's glyph for each character, its baseline, its rectangle; the font's height, base and space ('I''s width).
function glyphsOf(data: Buffer): { map: Map<number, number>; baselines: number[] } {
    const count = data.readUInt32LE(8);
    const map = new Map<number, number>();
    const baselines: number[] = [];
    for (let i = 0; i < count; i++) {
        baselines.push(data.readUInt16LE(0x14 + i * 6));
        const code = data.readInt16LE(0x14 + i * 6 + 2);
        if (code >= 0) map.set(code & 0xff, i);
    }
    return { map, baselines };
}

function drawText(
    canvas: Canvas,
    native: Buffer,
    font: Omit<SourceFont, "map">,
    page: Page,
    t: Text,
    x: number,
    y: number,
    factor: number,
    colour: number[],
    codes = true, // (round FONT2: false - the colour codes ignored, the plain shadow)
): void {
    const { map, baselines } = glyphsOf(native);
    const space = font.rects[map.get(73) ?? 0]?.w ?? 0;
    let pen = x * factor;
    const base = colour;
    for (let i = 0; i < t.text.length; i++) {
        const ch = t.text[i]!;
        if (ch === "\\" && t.text[i + 1]?.toLowerCase() === "c") {
            const n = Number.parseInt(t.text[i + 2] ?? "0", 16);
            if (codes) colour = n === 0 ? base : (t.table?.[n - 1] ?? [0, 0, 0, 0]);
            i += 2;
            continue;
        }
        if (ch === " ") {
            pen += (space * t.scale + t.spacing * t.scale) * factor;
            continue;
        }
        const index = map.get(ch.charCodeAt(0)) ?? 0;
        const r = font.rects[index]!;
        const top = (font.base - baselines[index]!) * t.scale * factor + y * factor;
        const w = Math.trunc(r.w * t.scale * factor);
        const h = Math.trunc(r.h * t.scale * factor);
        const x0 = Math.trunc(pen);
        const y0 = Math.trunc(top);
        const u0 = r.x / font.width;
        const v0 = r.y / font.pageHeight;
        const u1 = (r.x + r.w) / font.width;
        const v1 = (r.y + r.h) / font.pageHeight;
        for (let py = y0; py < y0 + h; py++)
            for (let px = x0; px < x0 + w; px++) {
                if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) continue;
                const s = bilinear(page, u0 + ((px - x0) / w) * (u1 - u0), v0 + ((py - y0) / h) * (v1 - v0));
                const a = Math.min(1, s[3]! * (colour[3]! / 255) * 2);
                const at = (py * canvas.width + px) * 4;
                for (let c = 0; c < 3; c++) {
                    const src = Math.min(1, s[c]! * (colour[c]! / 255) * 2);
                    canvas.rgba[at + c] = src * a + canvas.rgba[at + c]! * (1 - a);
                }
            }
        pen = x0 + w + t.spacing * t.scale * factor;
    }
}

function render(
    native: Buffer,
    sharp: boolean,
    texts: { t: Text; x: number; y: number }[],
    factor: number,
    plainShadow = true,
): Canvas {
    const font = readNativeFont(native);
    const page = pageOf(font, sharp ? Math.max(1, Math.floor(factor)) : 1);
    const width = Math.round(480 * factor);
    const height = Math.round(70 * factor);
    const canvas: Canvas = { width, height, rgba: new Float32Array(width * height * 4) };
    for (let i = 0; i < width * height; i++) canvas.rgba.set([0.42, 0.42, 0.46, 1], i * 4);
    for (const { t, x, y } of texts) {
        if (t.shadow)
            drawText(
                canvas,
                native,
                font,
                page,
                t,
                x + t.shadow[0],
                y + t.shadow[1],
                factor,
                [0, 0, 0, t.rgba[3]!],
                !plainShadow,
            );
        drawText(canvas, native, font, page, t, x, y, factor, t.rgba);
    }
    return canvas;
}

function savePng(file: string, canvas: Canvas): void {
    const out = new Uint8Array(canvas.width * canvas.height * 4);
    for (let i = 0; i < out.length; i++) out[i] = Math.round(Math.min(1, Math.max(0, canvas.rgba[i]!)) * 255);
    writePng(file, canvas.width, canvas.height, out);
}

// The HUD script's text element `id`: its font, scale, colour and shadow (create_panel_stuff's lines).
function element(
    script: string,
    id: string,
): { font: string; scale: number; rgba: number[]; shadow: [number, number] | null } {
    const at = script.indexOf(`id=${id}\n`);
    const block = script.slice(at, script.indexOf("\n    }", at)); // (the element's closing brace: a tags={...} is inside)
    const value = (key: string): string | undefined => new RegExp(`\\b${key}=([^\\n]+)`).exec(block)?.[1]?.trim();
    const pair = (text: string | undefined): [number, number] | null => {
        const m = text === undefined ? null : /\(([-\d.]+), ([-\d.]+)\)/.exec(text);
        return m ? [Number(m[1]), Number(m[2])] : null;
    };
    const scale = value("internal_scale") ?? value("scale") ?? "1";
    return {
        font: value("font")!,
        scale: Number(scale),
        rgba: value("rgba")!.replace(/[[\]]/g, "").split(/\s+/).map(Number),
        shadow: /\n\s*shadow\n/.test(`${block}\n`) ? pair(value("shadow_offs")) : null,
    };
}

function preview(out: string): string[] {
    const install = findInstalls().thps3;
    if (install === undefined) throw new Error("no THPS3 install found");
    const profile = hudProfile("THPS3", install)!;
    const script = profile.scripts.get("create_panel_stuff")!;
    const trick = element(script, "the_trick_text");
    const pot = element(script, "the_score_pot_text");
    const spacing = Number(/LoadFont "thps3_trick"[^\n]*char_spacing=([\d.]+)/.exec(script)?.[1] ?? 0);
    const source = fs.readFileSync(findCaseless(install, "data", "fonts", "trick.fnt")!);
    const height = readSourceFont(source).height;
    // (the old shadow: shadow_off 0.15 x the font's height on both axes, to a half - frontend.qb's trick_font /
    // trick_score_font)
    const oldShadow = (scale: number): [number, number] => {
        const offs = Math.round(0.15 * height * scale * 2) / 2;
        return [offs, offs];
    };
    // the source's page as the game had it: nativeFont's old layout (the page as it is, not marked)
    const old = Buffer.from(nativeFont(source));
    const before = rebuildUnpacked(source, old);
    const written: string[] = [];
    fs.mkdirSync(out, { recursive: true });
    for (const [label, factor] of [
        ["2560x1440", 3],
        ["1280x720", 1.5],
    ] as const) {
        for (const [when, native, sharp, shadows] of [
            ["before", before, false, [oldShadow(trick.scale), oldShadow(pot.scale)]],
            ["after", nativeFont(source), true, [trick.shadow, pot.shadow]],
        ] as const) {
            const canvas = render(
                native,
                sharp,
                [
                    {
                        t: {
                            text: "FS NOSEGRIND + BS 180 HARDFLIP",
                            scale: trick.scale,
                            rgba: trick.rgba,
                            spacing,
                            shadow: shadows[0],
                        },
                        x: 20,
                        y: 10,
                    },
                    {
                        t: { text: "1,384", scale: pot.scale, rgba: pot.rgba, spacing, shadow: shadows[1] },
                        x: 190,
                        y: 32,
                    },
                ],
                factor,
            );
            const file = path.join(out, `thps3_trick_${label}_${when}.png`);
            savePng(file, canvas);
            written.push(file);
        }
    }
    // (round FONT2) a gap's name in the trick string: the gap colour (\c1) - its shadow in the colour codes (before)
    // and plain black (after); the page and shadow offset this round's
    const table = /LoadFont "thps3_trick"[^\n]*color_tab=\[((?:\[[\d ]+\] ?)+)\]/
        .exec(script)?.[1]
        ?.match(/\[[\d ]+\]/g)
        ?.map((c) => c.replace(/[[\]]/g, "").trim().split(/\s+/).map(Number));
    if (table === undefined) throw new Error("create_panel_stuff: thps3_trick's color_tab not found");
    for (const [label, factor] of [
        ["2560x1440", 3],
        ["1280x720", 1.5],
    ] as const)
        for (const [when, plain] of [
            ["before", false],
            ["after", true],
        ] as const) {
            const text = "FS 50-50 + \\c1WESTERNTREMOR!\\c0";
            const t: Text = { text, scale: trick.scale, rgba: trick.rgba, spacing, shadow: trick.shadow, table };
            const canvas = render(nativeFont(source), true, [{ t, x: 20, y: 10 }], factor, plain);
            const file = path.join(out, `thps3_gap_${label}_${when}.png`);
            savePng(file, canvas);
            written.push(file);
        }
    return written;
}

// The font as the game got it before round FONTFIX: the source's page and rectangles unchanged under THUG2's header
// (nativeFont's new header and map kept, the page section the source's).
function rebuildUnpacked(source: Buffer, native: Buffer): Buffer {
    const count = native.readUInt32LE(8);
    return Buffer.concat([native.subarray(0, 0x14 + count * 6), source.subarray(16 + count * 4)]);
}

function audit(): string[] {
    const lines: string[] = [];
    const installs = findInstalls();
    let before = 0;
    let after = 0;
    for (const [game, pattern] of [
        ["thps3", /\.fnt$/i],
        ["thps4", /fnt\.dat$/i],
    ] as const) {
        const install = installs[game];
        if (install === undefined) continue;
        const folder = findCaseless(install, "data", "fonts");
        if (folder === null) continue;
        for (const file of fs
            .readdirSync(folder)
            .filter((f) => pattern.test(f))
            .sort()) {
            const source = fs.readFileSync(path.join(folder, file));
            const was = openRing(readSourceFont(source));
            const now = fontAudit(source, nativeFont(source));
            before += was;
            after += now.openRing;
            lines.push(
                `${game} ${file}: ${now.glyphs} glyphs, open ring ${was} -> ${now.openRing}, texels changed ${now.wrongTexels}`,
            );
        }
    }
    lines.push(`total open ring ${before} -> ${after}`);
    return lines;
}

const USAGE = "usage: font_preview.ts audit | preview <out folder>";

function main(): number {
    const { positionals } = parseCli(USAGE, { options: {}, allowPositionals: true });
    if (positionals[0] === "audit") {
        for (const line of audit()) print(line);
        return 0;
    }
    if (positionals[0] === "preview" && positionals[1]) {
        for (const file of preview(positionals[1])) print(file);
        return 0;
    }
    print(USAGE);
    return 2;
}

if (isMain(import.meta.url)) await runMain(() => main());
