// NOT ORIGINAL - THPS4's career HUD sprite for the ported THPS4 career (round C4POLISH): THPS4's own cash_goal picture
// ("CASH" over "PRO PTS.", its panelstuff.qb sprite the cash and goal point numbers are drawn on), read from the user's
// THPS4 files and written as THUG2's picture file images\PanelSprites\thps4_cash_goal.img.xbx - a name of its own, THUG2
// has a cash_goal picture of a different look. Nothing of THPS4's is stored: the overlay holds the converted copy only.

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";
import { findArchive } from "thug2-level-converter-core/level_port/archive_files.ts";
import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import { Float } from "thug2-level-converter-core/lib/numbers.ts";
import { writeImg32 } from "../thaw_bmx/meter.ts";

export const CASH_PANEL_NAME = "thps4_cash_goal";

// THPS4's data\images\PanelSprites\cash_goalimg.dat: the 8-bit paletted picture with the sizes of its texture as powers of two
// (u32 +8 width, +12 height), the palette (256 B G R A, alpha 0 - 255) and the texels as THUG2 stores them. THUG2's
// header holds the sizes themselves. (Every THPS4 PanelSprites picture is laid out so - 8-bit with a 16 or 256 colour
// palette, or 32-bit without one: writeCareerPictures.)
export function nativeCashPanel(dat: Buffer): Buffer {
    const out = Buffer.from(dat);
    out.writeUInt32LE(8, 4);
    out.writeUInt32LE(1 << dat.readUInt32LE(8), 8);
    out.writeUInt32LE(1 << dat.readUInt32LE(12), 12);
    out.writeUInt32LE(0, 20);
    return out;
}

// Writes the picture into the overlay when THPS4 is installed; the names written.
export function writeCashPanel(overlay: string, thps4Install: string | undefined): string[] {
    if (thps4Install === undefined) return [];
    const file = findCaseless(thps4Install, "data", "images", "PanelSprites", "cash_goalimg.dat");
    if (file === null) return [];
    const folder = path.join(overlay, "images", "PanelSprites");
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, `${CASH_PANEL_NAME}.img.xbx`), nativeCashPanel(fs.readFileSync(file)));
    return [CASH_PANEL_NAME];
}

// (round GOALTRICKS 2, round CAREERSPRITES) A career's own screen pictures: the source game's picture files, by name -
// facts of each game. Its screens name their pictures (`texture=goal_right`, THPS4's pro challenge's `pro_<last name>`)
// and the game finds each by its name wherever it keeps them (THPS4 asks for them with AddTextureToVram, a stub on its
// PC: every picture under data\images, its subfolders too, is found by name). The ported career's screens
// are drawn from images\<the career's `pictures` folder> first - the source game's own picture of the name -, THUG2's
// only where the game has none (the engine's ported_career.cpp; THPS4's AddTextureToVram is the converter's thps4_pictures.ts).
// Every picture of the folder is written (whatever a script names at run time, e.g. pro_<name>, is there).
//   - THPS4: data\images\**\<name>img.dat (8-bit with a 16 / 256 colour palette, or 32-bit; the texture's
//     sizes as powers of two - nativeCashPanel);
//   - THUG1: data\images\**\<name>.img (the same layout, the sizes themselves; +4 holds something else than THUG2's 8);
//   - THPS3: data\images\**\<name>.png (its HUD's pictures, the GameSpy menu's; the career's HUD takes its own, thps3Name).
export interface PictureSource {
    parts: readonly string[]; // the folder under the install
    pattern: RegExp; // a picture file; group 1 its name
}
export const GAME_PICTURES: Readonly<Record<string, PictureSource>> = {
    THPS4: { parts: ["data", "images"], pattern: /^(.*)img\.dat$/i },
    THUG1: { parts: ["data", "images"], pattern: /^(.*)\.img$/i },
    THPS3: { parts: ["data", "images"], pattern: /^(.*)\.png$/i },
};
// The overlay's folder under images\ for a game's pictures, or undefined when the game has none.
export function picturesFolder(game: string): string | undefined {
    return GAME_PICTURES[game.toUpperCase()] === undefined ? undefined : game.toLowerCase();
}

export interface SourcePicture {
    name: string;
    file: string;
}
// A game's picture files (under a folder and its subfolders; the first of a name wins; loadscrn_* pictures, the loading
// screens, are the level select's), sorted by name.
export function sourcePictureFiles(game: string, install: string): SourcePicture[] {
    const source = GAME_PICTURES[game.toUpperCase()];
    if (source === undefined) return [];
    const root = findCaseless(install, ...source.parts);
    if (root === null) return [];
    const seen = new Set<string>();
    const out: SourcePicture[] = [];
    const walk = (folder: string): void => {
        for (const entry of fs
            .readdirSync(folder, { withFileTypes: true })
            .sort((a, b) => (a.name < b.name ? -1 : 1))) {
            const file = path.join(folder, entry.name);
            if (entry.isDirectory()) {
                walk(file);
                continue;
            }
            const name = source.pattern.exec(entry.name)?.[1];
            if (name === undefined || name === "" || /^loadscrn/i.test(name) || seen.has(name.toLowerCase())) continue;
            seen.add(name.toLowerCase());
            out.push({ name, file });
        }
    };
    walk(root);
    return out.sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1));
}

// A source picture file as THUG2's .img.xbx.
export function nativeSourcePicture(game: string, data: Buffer): Buffer {
    switch (game.toUpperCase()) {
        case "THPS4":
            return nativeCashPanel(data);
        case "THPS3":
            return writeImg32(readPngBgra(data));
        default: {
            const out = Buffer.from(data);
            out.writeUInt32LE(8, 4);
            out.writeUInt32LE(0, 20);
            return out;
        }
    }
}

// Writes a game's pictures into the overlay's images\<folder> when its install is there; the number written.
export function writeCareerPictures(overlay: string, game: string, install: string | undefined): number {
    const folder = picturesFolder(game);
    if (folder === undefined || install === undefined) return 0;
    const files = sourcePictureFiles(game, install);
    if (files.length === 0) return 0;
    const out = path.join(overlay, "images", folder);
    fs.mkdirSync(out, { recursive: true });
    for (const { name, file } of files) {
        fs.writeFileSync(path.join(out, `${name}.img.xbx`), nativeSourcePicture(game, fs.readFileSync(file)));
    }
    return files.length;
}

// --- (round T1GAP5, T1FONTS) A career's own fonts under its HUD scripts' names ----------------------------------------
//
// A career whose HUD and screens are its own game's scripts (THUG1's create_panel_stuff, goal dialogs, trick string,
// brought by its converter) draws with the font names those scripts give - the names THUG2's fonts have too. Each font
// the game loads (its scripts' LoadFont: the name, char_spacing, space_spacing, color_tab - THUG1's gamemenu.qb
// new_screen_element_test and the theme swap) whose font file it has (Data\fonts\<name>.fnt) is written into the overlay
// as fonts\<game>_<name>.fnt.xbx and named in the career's entry (`fonts`, with the game's own spacing and colour table):
// the engine loads it as the career begins and draws it for the name while the career runs
// (src/game/skate/ported_career.cpp use_career_fonts, render::set_font_alias). The list is read from the game's scripts,
// not written by hand: THUG1 loads testtitle, newtrickfont, small, newtimerfont and dialog (THUG1's own are 31 texels
// high for the timer to THUG2's 24, and spaced for its scripts' layouts). A LoadFont of buttons_font is the controller
// glyph font (the player's glyph style, the engine's): not aliased. Fonts the game's scripts only name without loading
// (THUG1's `title`, drawn by its GameCube error screens) have nothing to draw them on PC. THPS3 / THPS4 carry theirs in
// their HUD profile (hudProfile fonts, the career skin), not here.
export interface CareerFont {
    name: string; // the name its scripts draw with
    file: string; // the overlay's fonts\<file>.fnt.xbx
    source: string; // the source font file under the install
    params: string; // its LoadFont parameters: ` char_spacing=n space_spacing=n color_tab=[...]`, as its game gave them
}
// Where each game's scripts are (an archive of .qb files), for the games that load their fonts by LoadFont.
export const GAME_SCRIPT_ARCHIVES: Readonly<Record<string, readonly string[]>> = {
    THUG1: ["data", "pre", "qb.pre"],
};

const NAME_TOKEN = 0x16;
const STRING_TOKEN = 0x1b;
const EQUALS_TOKEN = 0x07;
const LOAD_FONT = qb.checksum("LoadFont");
const FORMAT_TEXT = qb.checksum("FormatText");
const CHECKSUM_NAME = qb.checksum("ChecksumName");
const COLOR_TAB = qb.checksum("color_tab");
const CHAR_SPACING = qb.checksum("char_spacing");
const SPACE_SPACING = qb.checksum("space_spacing");
const THEME_PREFIXES = qb.checksum("THEME_COLOR_PREFIXES");
const CURRENT_THEME = qb.checksum("current_theme_prefix");

const numberText = (v: qb.QbValue): string | null =>
    typeof v === "number" ? String(v) : v instanceof Float ? String(Math.round(v.value * 1e4) / 1e4) : null;

// A LoadFont's parameters from its statement: key -> value (a number, an <argument>, ...), the leading string removed.
function loadFontParams(line: qb.Statement): Map<number, qb.QbValue> {
    const out = new Map<number, qb.QbValue>();
    for (let i = 2; i < line.length; i++) {
        const [t, p] = line[i]!;
        if (t !== NAME_TOKEN || line[i + 1]?.[0] !== EQUALS_TOKEN) continue;
        const key = p.readUInt32LE(0);
        const vt = line[i + 2]?.[0];
        const vp = line[i + 2]?.[1];
        if (vt === 0x2d && line[i + 3]?.[0] === NAME_TOKEN) out.set(key, new qb.Arg(line[i + 3]![1].readUInt32LE(0)));
        else if (vt === NAME_TOKEN) out.set(key, new qb.Name(vp!.readUInt32LE(0)));
        else if (vt === 0x0a && line[i + 3] !== undefined) {
            const n = line[i + 3]!;
            out.set(key, n[0] === 0x1a ? new Float(-n[1].readFloatLE(0)) : -n[1].readInt32LE(0));
        } else if (vt === 0x1a) out.set(key, new Float(vp!.readFloatLE(0)));
        else if (vt === 0x17 || vt === 0x18) out.set(key, vp!.readInt32LE(0));
    }
    return out;
}

// The colour table a LoadFont's color_tab names: a global (newtrickfont_colors), or a local the script builds with
// FormatText ChecksumName=<local> "%i<suffix>" from the theme the game starts in (THEME_COLOR_PREFIXES[current_theme_prefix]).
function colorTable(
    argName: number,
    script: readonly qb.Statement[],
    globals: ReadonlyMap<number, qb.QbValue>,
    names: ReadonlyMap<number, string>,
): string | null {
    let table = globals.get(argName);
    if (table === undefined) {
        for (const line of script) {
            if (line[0]?.[0] !== NAME_TOKEN || line[0][1].readUInt32LE(0) !== FORMAT_TEXT) continue;
            const at = line.findIndex(
                ([t, p], k) =>
                    t === NAME_TOKEN &&
                    p.readUInt32LE(0) === CHECKSUM_NAME &&
                    line[k + 1]?.[0] === EQUALS_TOKEN &&
                    line[k + 2]?.[0] === NAME_TOKEN &&
                    line[k + 2]![1].readUInt32LE(0) === argName,
            );
            const format = line.find(([t]) => t === STRING_TOKEN);
            const prefixes = globals.get(THEME_PREFIXES);
            const theme = globals.get(CURRENT_THEME);
            if (at < 0 || format === undefined || !Array.isArray(prefixes) || typeof theme !== "number") continue;
            const prefix = prefixes[theme];
            const text =
                typeof prefix === "string" ? prefix : prefix instanceof qb.Name ? names.get(prefix.value) : undefined;
            if (text === undefined) continue;
            const built = format[1].toString("latin1").replace(/\0+$/, "").replace("%i", text);
            table = globals.get(qb.checksum(built));
            break;
        }
    }
    if (!Array.isArray(table)) return null;
    const rows = table.map((row) => (Array.isArray(row) ? `[${row.map((v) => numberText(v) ?? "0").join(" ")}]` : ""));
    return `[${rows.join(" ")}]`;
}

// The fonts a game's scripts load, in the order they first do: name, source file, parameters.
export function gameFonts(game: string, install: string | undefined): CareerFont[] {
    const parts = GAME_SCRIPT_ARCHIVES[game.toUpperCase()];
    if (parts === undefined || install === undefined) return [];
    const archive = findArchive(install, ...parts);
    if (archive === null) return [];
    const files: qb.QbFile[] = [];
    for (const [name, data] of prx.entries(archive, (n) => n.toLowerCase().endsWith(".qb"))) {
        try {
            files.push(new qb.QbFile(data, name, true));
        } catch (e) {
            // (THUG1's debugger scripts hold tokens the reader doesn't know: no fonts are loaded there)
            if (!(e instanceof RangeError || e instanceof FormatError)) throw e;
        }
    }
    const globals = new Map<number, qb.QbValue>();
    const names = new Map<number, string>();
    for (const f of files) {
        for (const [k, v] of f.names) if (!names.has(k)) names.set(k, v);
        for (const [key, value] of f.globals) globals.set(key.value, value);
    }
    const out: CareerFont[] = [];
    for (const f of files) {
        for (const [script, lines] of f.scripts) {
            for (const line of lines) {
                if (line[0]?.[0] !== NAME_TOKEN || line[0][1].readUInt32LE(0) !== LOAD_FONT) continue;
                if (line[1]?.[0] !== STRING_TOKEN) continue; // (LoadFont buttons_font: the glyph font)
                const name = line[1][1].toString("latin1").replace(/\0+$/, "");
                if (out.some((o) => o.name === name.toLowerCase())) continue;
                const source = findCaseless(install, "data", "fonts", `${name}.fnt`);
                if (source === null) continue;
                const params = loadFontParams(line);
                let text = "";
                for (const [label, key] of [
                    ["char_spacing", CHAR_SPACING],
                    ["space_spacing", SPACE_SPACING],
                ] as const) {
                    const n = numberText(params.get(key) ?? Number.NaN);
                    if (n !== null && n !== "NaN") text += ` ${label}=${n}`;
                }
                const tab = params.get(COLOR_TAB);
                if (tab instanceof qb.Arg || tab instanceof qb.Name) {
                    const colors = colorTable(tab.value, f.scripts.get(script) ?? [], globals, names);
                    if (colors !== null) text += ` color_tab=${colors}`;
                }
                out.push({
                    name: name.toLowerCase(),
                    file: `${game.toLowerCase()}_${name.toLowerCase()}`,
                    source: path.basename(source),
                    params: text,
                });
            }
        }
    }
    return out;
}

// Writes a game's career fonts into the overlay's fonts\ when its install is there: the entry's fonts=[...] text ("" for
// none) and the number written.
export function writeCareerFonts(
    overlay: string,
    game: string,
    install: string | undefined,
): { entry: string; written: number } {
    const fonts = gameFonts(game, install);
    if (fonts.length === 0) return { entry: "", written: 0 };
    const out = path.join(overlay, "fonts");
    const entries: string[] = [];
    for (const font of fonts) {
        const source = findCaseless(install!, "data", "fonts", font.source);
        if (source === null) continue;
        fs.mkdirSync(out, { recursive: true });
        fs.writeFileSync(path.join(out, `${font.file}.fnt.xbx`), nativeFont(fs.readFileSync(source)));
        entries.push(`{name=${font.name} font="${font.file}"${font.params}}`);
    }
    return { entry: entries.length ? ` fonts=[${entries.join(" ")}]` : "", written: entries.length };
}

// --- (round CAREERHUD) Each ported career's HUD in its source game's look ----------------------------------------------
//
// While a ported career runs, the HUD is its source game's: the score, the trick string and its points, the special
// meter, the timer, the stance icon and the balance / manual meter - their layout, pictures, fonts and colours - read from
// the user's install of that game. THUG2's HUD is made by its panelstuff.qb scripts (create_panel_stuff and the trick
// text / balance meter scripts the engine starts) as screen elements the engine then drives by id (the_score,
// the_trick_text, the_score_pot_text, the_special_bar_sprite, the_balance_meter and its arrow, the_boardstance_sprite,
// the_time...). A HUD profile keeps those ids - every script and the engine go on working - and gives them the source
// game's look:
//   - `scripts`: the profile's own versions of THUG2's HUD scripts (ported_career_hud_<game>_<script>), run in their
//     place while the career runs (addToPanelStuff: a head on each THUG2 script that hands over to the profile's);
//   - `pictures` / `fonts`: the source game's sprites and fonts as THUG2 files with the game's prefix
//     (images\PanelSprites\<game>_<name>.img.xbx, fonts\<game>_<name>.fnt.xbx) - THUG2 has its own of most names;
//   - `entry`: the career entry's `hud` structure, the engine's part (src/game/skate/career_hud.h): the balance meter's
//     positions and arrow track, the special meter's colours (THPS4) or segments (THPS3), the stance icons, THPS3's
//     end-circle meter.
// An element THUG2 has and the source game hadn't (the sponsor logo, the watch of THUG2's run timer, THPS3's goal text)
// is made under ported_career_hud_hidden - a container of alpha 0 - so the scripts that touch it still find it, and it is
// never seen.
//
// Where the facts come from: THPS4 made its HUD the same way (its panelstuff.qb create_panel_stuff - THUG2's grew from
// it), so its profile is that script's elements and its globals (balance_meter_info, special_bar_colors,
// newtrickfont_colors). THPS3 drew its HUD in its exe (the panel manager: THPS3.exe 0x00457960 makes the sprites,
// 0x00458600 draws the special meter and the parts, 0x00459CA0 places the balance meter, 0x00459FF0 places them from
// panel.qb's Panel_Positions) from its scripts' data: panel.qb (Panel_Positions, Balance_Arrow_Positions,
// Balance_Circle_Position, Trick_Text_Properties) and frontend.qb's text drawers (score, timer, trick_font,
// trick_score_font).

export interface HudProfile {
    game: string;
    pictures: Map<string, Buffer>; // images\PanelSprites\<name>.img.xbx
    fonts: Map<string, Buffer>; // fonts\<name>.fnt.xbx
    scripts: Map<string, string>; // THUG2's HUD script -> the profile's script's body (NeverScript lines)
    entry: string; // the career entry's hud={...}
}

// The overlay's script that runs in place of THUG2's `script` for a profile.
export const hudScriptName = (game: string, script: string): string =>
    `ported_career_hud_${game.toLowerCase()}_${script.toLowerCase()}`;

// A THPS3 / THPS4 font file (<name>.fnt, <name>fnt.dat) read: its header, character map, page and glyph rectangles.
// The layout: u32 the file's size, u32 the glyph count, u32 height, u32 base; each glyph's map entry (u16 baseline, i16
// character); the page section - u32 its size, u16 width, u16 height, u16 8 (bits a texel), 6 bytes unread; the texels
// (one palette index each, the count rounded up to 4); the palette (256 R G B A, PS2 alpha: 0x80 opaque); u32 the glyph
// count again; each glyph's rectangle (u16 x, y, width, height).
export interface SourceFont {
    height: number;
    base: number;
    map: Buffer; // the glyphs' map entries (4 bytes each)
    width: number; // the page's
    pageHeight: number;
    texels: Buffer; // width x pageHeight palette indexes
    palette: Buffer; // 1024 bytes
    rects: { x: number; y: number; w: number; h: number }[];
}
export function readSourceFont(data: Buffer): SourceFont {
    const bad = (): never => {
        throw new Error("not a font of THPS3 / THPS4's form");
    };
    if (data.length < 16) bad();
    const count = data.readUInt32LE(4);
    if (count > 256 || data.length < 16 + count * 4 + 16) bad();
    const page = 16 + count * 4;
    const width = data.readUInt16LE(page + 4);
    const pageHeight = data.readUInt16LE(page + 6);
    const texelBytes = (width * pageHeight + 3) & ~3;
    const rectsAt = page + 16 + texelBytes + 0x400 + 4;
    if (data.length < rectsAt + count * 8) bad();
    const rects = [];
    for (let i = 0; i < count; i++) {
        const at = rectsAt + i * 8;
        rects.push({
            x: data.readUInt16LE(at),
            y: data.readUInt16LE(at + 2),
            w: data.readUInt16LE(at + 4),
            h: data.readUInt16LE(at + 6),
        });
    }
    return {
        height: data.readUInt32LE(8),
        base: data.readUInt32LE(12),
        map: data.subarray(16, page),
        width,
        pageHeight,
        texels: data.subarray(page + 16, page + 16 + width * pageHeight),
        palette: data.subarray(page + 16 + texelBytes, page + 16 + texelBytes + 0x400),
        rects,
    };
}

// (round FONTFIX) THUG2's mark of a page whose texels are magnified as whole texels (src/formats/font_format.h
// kSharpPageMark, the page header's +0xC: "SHRP"): the engine scales it up sharply, without the bilinear smear.
export const SHARP_PAGE_MARK = 0x50524853;
// The transparent gutter kept round every glyph of a converted page, in texels.
export const GLYPH_GUTTER = 1;

// THPS3's .fnt and THPS4's <name>fnt.dat as THUG2's .fnt.xbx (src/formats/font_format.h): the same glyphs, with THUG2's
// character map format word (1) after the first u32 and each character map entry 6 bytes (u16 baseline, i16 character,
// 2 bytes of 0) where the older games had 4. (THUG2's own newtimerfont is THPS4's newtimerfontfnt.dat laid out so.)
// (round FONTFIX) The page is packed again, each glyph's texels as they are with a transparent gutter round it, and
// marked sharp. THUG2 samples a glyph from its rectangle's edges (0x004CF0F0: u = x / width), so a filtered texel at the
// edge is half the neighbour's; THUG2's and THPS4's pages leave a transparent texel between glyphs for that. THPS3's
// pages pack them edge to edge (its own reader, THPS3.exe 0x004F5130, samples half a texel inside the rectangle:
// u = (x + 0.5) / width), so in THUG2 each glyph took a stripe of its neighbour (the mark before the I of NOSEGRIND: the
// H's last column). Every converted font goes through here, so every one gets the gutter.
export function nativeFont(data: Buffer): Buffer {
    const font = readSourceFont(data);
    const count = font.rects.length;
    const alpha = (index: number): number => font.palette[index * 4 + 3]!;
    // the gutter's index: the transparent one the glyphs use most (outside them some pages are opaque), else any
    const uses = new Map<number, number>();
    for (const r of font.rects)
        for (let y = r.y; y < r.y + r.h && y < font.pageHeight; y++)
            for (let x = r.x; x < r.x + r.w && x < font.width; x++) {
                const index = font.texels[y * font.width + x]!;
                if (alpha(index) === 0) uses.set(index, (uses.get(index) ?? 0) + 1);
            }
    let clear = [...uses].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
    if (clear === undefined) {
        clear = 0;
        for (let i = 1; i < 256; i++) if (alpha(i) < alpha(clear)) clear = i;
    }
    // rows, in the glyphs' order: each glyph at a gutter from the page's edge and from its neighbours
    const gap = GLYPH_GUTTER;
    let width = font.width;
    for (const r of font.rects) while (r.w + 2 * gap > width) width *= 2;
    const placed: { x: number; y: number }[] = [];
    let x = gap;
    let y = gap;
    let row = 0;
    for (const r of font.rects) {
        if (r.w === 0 || r.h === 0) {
            placed.push({ x: 0, y: 0 });
            continue;
        }
        if (x + r.w + gap > width) {
            x = gap;
            y += row + gap;
            row = 0;
        }
        placed.push({ x, y });
        x += r.w + gap;
        row = Math.max(row, r.h);
    }
    let pageHeight = 1;
    while (pageHeight < y + row + gap) pageHeight *= 2;
    const texelBytes = (width * pageHeight + 3) & ~3;
    const texels = Buffer.alloc(texelBytes, clear);
    font.rects.forEach((r, i) => {
        const to = placed[i]!;
        for (let yy = 0; yy < r.h; yy++)
            for (let xx = 0; xx < r.w; xx++) {
                const sx = r.x + xx;
                const sy = r.y + yy;
                if (sx < font.width && sy < font.pageHeight)
                    texels[(to.y + yy) * width + to.x + xx] = font.texels[sy * font.width + sx]!;
            }
    });
    const pageSection = 16 + texelBytes + 0x400 + 4 + count * 8;
    const page = Buffer.alloc(16);
    page.writeUInt32LE(pageSection, 0);
    page.writeUInt16LE(width, 4);
    page.writeUInt16LE(pageHeight, 6);
    page.writeUInt16LE(8, 8);
    page.writeUInt32LE(SHARP_PAGE_MARK, 12);
    const rects = Buffer.alloc(4 + count * 8);
    rects.writeUInt32LE(count, 0);
    font.rects.forEach((r, i) => {
        rects.writeUInt16LE(r.w && r.h ? placed[i]!.x : r.x, 4 + i * 8);
        rects.writeUInt16LE(r.w && r.h ? placed[i]!.y : r.y, 6 + i * 8);
        rects.writeUInt16LE(r.w, 8 + i * 8);
        rects.writeUInt16LE(r.h, 10 + i * 8);
    });
    const map = Buffer.alloc(count * 6);
    for (let i = 0; i < count; i++) font.map.copy(map, i * 6, i * 4, i * 4 + 4);
    const head = Buffer.alloc(0x14);
    head.writeUInt32LE(0x14 + map.length + pageSection, 0);
    head.writeUInt32LE(1, 4);
    head.writeUInt32LE(count, 8);
    head.writeUInt32LE(font.height, 12);
    head.writeUInt32LE(font.base, 16);
    return Buffer.concat([head, map, page, texels, font.palette, rects]);
}

// A PNG (8-bit greyscale, RGB, paletted with its tRNS, greyscale + alpha or RGBA) as BGRA rows top-down - THPS3's
// PanelSprites are paletted and RGBA ones. (round T3CAS2) Paletted and greyscale ones of 1, 2 or 4 bits a pixel and
// interlaced ones (Adam7) too - THPS3's Create-a-Skater textures (Data\Textures\skater_m, Boards, Logos: 178 of 4 bits,
// 3 of 1, 43 interlaced).
export function readPngBgra(data: Buffer): { width: number; height: number; bgra: Buffer } {
    const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (!data.subarray(0, 8).equals(SIGNATURE)) throw new Error("not a PNG");
    let at = 8;
    let width = 0;
    let height = 0;
    let colour = 0;
    let depth = 8;
    let interlaced = false;
    let palette: Buffer = Buffer.alloc(0);
    let alphas: Buffer = Buffer.alloc(0);
    const idat: Buffer[] = [];
    while (at < data.length) {
        const length = data.readUInt32BE(at);
        const type = data.toString("latin1", at + 4, at + 8);
        const body = data.subarray(at + 8, at + 8 + length);
        if (type === "IHDR") {
            width = body.readUInt32BE(0);
            height = body.readUInt32BE(4);
            depth = body[8]!;
            colour = body[9]!;
            interlaced = body[12] === 1;
            const packed = (colour === 0 || colour === 3) && [1, 2, 4].includes(depth);
            if ((depth !== 8 && !packed) || body[12]! > 1 || ![0, 2, 3, 4, 6].includes(colour))
                throw new Error("only 8-bit PNGs (1, 2 or 4 bits for paletted and greyscale ones)");
        } else if (type === "PLTE") palette = body;
        else if (type === "tRNS") alphas = body;
        else if (type === "IDAT") idat.push(body);
        else if (type === "IEND") break;
        at += 12 + length;
    }
    const channels = colour === 0 || colour === 3 ? 1 : colour === 4 ? 2 : colour === 2 ? 3 : 4;
    const raw = zlib.inflateSync(Buffer.concat(idat));
    // each pixel's samples (8 bits each: a smaller one unpacked - the first in a byte's high bits -, a greyscale one
    // scaled to 0 - 255), the whole picture or, interlaced, its seven passes' sub-pictures put in place
    const pixels = Buffer.alloc(width * height * channels);
    const passes = interlaced
        ? [
              [0, 0, 8, 8],
              [4, 0, 8, 8],
              [0, 4, 4, 8],
              [2, 0, 4, 4],
              [0, 2, 2, 4],
              [1, 0, 2, 2],
              [0, 1, 1, 2],
          ]
        : [[0, 0, 1, 1]];
    const step = Math.max(1, (channels * depth) / 8); // (the filters' bytes per pixel: at least one)
    const mask = (1 << depth) - 1;
    const scale = colour === 0 && depth < 8 ? 255 / mask : 1;
    let offset = 0;
    for (const [x0, y0, dx, dy] of passes as [number, number, number, number][]) {
        const w = Math.ceil((width - x0) / dx);
        const h = Math.ceil((height - y0) / dy);
        if (w <= 0 || h <= 0) continue;
        const stride = Math.ceil((w * channels * depth) / 8);
        const bytes = Buffer.alloc(stride * h);
        for (let y = 0; y < h; y++) {
            const filter = raw[offset + y * (stride + 1)]!;
            const line = offset + y * (stride + 1) + 1;
            const row = y * stride;
            for (let x = 0; x < stride; x++) {
                const a = x >= step ? bytes[row + x - step]! : 0;
                const b = y > 0 ? bytes[row - stride + x]! : 0;
                const c = x >= step && y > 0 ? bytes[row - stride + x - step]! : 0;
                const p = a + b - c;
                const pa = Math.abs(p - a);
                const pb = Math.abs(p - b);
                const pc = Math.abs(p - c);
                const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
                const predicted =
                    filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : paeth;
                bytes[row + x] = (raw[line + x]! + predicted) & 0xff;
            }
        }
        offset += h * (stride + 1);
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                const to = ((y0 + y * dy) * width + x0 + x * dx) * channels;
                for (let k = 0; k < channels; k++) {
                    if (depth === 8) {
                        pixels[to + k] = bytes[y * stride + x * channels + k]!;
                        continue;
                    }
                    const bit = x * depth;
                    const v = (bytes[y * stride + (bit >> 3)]! >> (8 - depth - (bit & 7))) & mask;
                    pixels[to + k] = Math.round(v * scale);
                }
            }
    }
    const bgra = Buffer.alloc(width * height * 4);
    for (let i = 0; i < width * height; i++) {
        let r: number;
        let g: number;
        let b: number;
        let alpha = 255;
        const s = i * channels;
        if (colour === 3) {
            const index = pixels[s]!;
            r = palette[index * 3] ?? 0;
            g = palette[index * 3 + 1] ?? 0;
            b = palette[index * 3 + 2] ?? 0;
            alpha = index < alphas.length ? alphas[index]! : 255;
        } else if (colour === 0 || colour === 4) {
            r = g = b = pixels[s]!;
            if (colour === 4) alpha = pixels[s + 1]!;
        } else {
            r = pixels[s]!;
            g = pixels[s + 1]!;
            b = pixels[s + 2]!;
            if (colour === 6) alpha = pixels[s + 3]!;
        }
        bgra[i * 4] = b;
        bgra[i * 4 + 1] = g;
        bgra[i * 4 + 2] = r;
        bgra[i * 4 + 3] = alpha;
    }
    return { width, height, bgra };
}

// --- reading the source game's scripts ----------------------------------------------------------------------------

const isVec = (v: qb.QbValue | undefined): v is qb.Vector => v instanceof qb.Vector;
const num = (v: qb.QbValue | undefined, what: string): number => {
    if (typeof v === "number") return v;
    if (v instanceof Float) return v.value;
    throw new Error(`${what}: not a number`);
};
// A position as panel.qb writes them: {(x, y, 0) just=(jx, jy)} or a bare pair / vector.
function positionOf(v: qb.QbValue | undefined, what: string): { x: number; y: number; just: [number, number] } {
    let vector: qb.Vector | undefined;
    let just: [number, number] = [-1, -1];
    if (isVec(v)) vector = v;
    else if (v instanceof qb.Struct) {
        vector = v.entries.find(([k, x]) => k === null && isVec(x))?.[1] as qb.Vector | undefined;
        const j = v.get("just");
        if (isVec(j)) just = [j.values[0]!, j.values[1]!];
    }
    if (vector === undefined) throw new Error(`${what}: no position`);
    return { x: vector.values[0]!, y: vector.values[1]!, just };
}
// A colour as THPS3 writes them: {(r, g, b) alpha=a} -> [r, g, b, a].
function colourOf(v: qb.QbValue | undefined, what: string): number[] {
    const p = positionOf(v, what);
    const vector = (v as qb.Struct).entries.find(([k, x]) => k === null && isVec(x))![1] as qb.Vector;
    const alpha = (v as qb.Struct).get("alpha");
    return [p.x, p.y, vector.values[2] ?? 0, alpha === undefined ? 128 : num(alpha, what)].map(Math.round);
}
// THUG2's justification words for panel.qb's (-1 left / top, 0 centre, 1 right / bottom).
function justText([x, y]: [number, number]): string {
    const h = x < 0 ? "left" : x > 0 ? "right" : "center";
    const v = y < 0 ? "top" : y > 0 ? "bottom" : "center";
    return `[${h} ${v}]`;
}
// A float as NeverScript text, to a float32's precision.
const f = (n: number): string => {
    const text = String(Number(n.toPrecision(7)));
    return text.includes(".") || text.includes("e") ? text : `${text}.0`;
};
const pairText = (x: number, y: number): string => `(${f(x)}, ${f(y)})`;
const rgbaText = (c: readonly number[]): string => `[${c.map((n) => Math.round(n)).join(" ")}]`;

// The structures a script's statements `<command> {...}` pass (THPS3's frontend.qb Create_Front_End_Props:
// `setproperty {type=textdrawer name=score values={...}}`), read with the file's own value reader: each structure's
// bytes made a global of a file of their own.
export function commandStructs(data: Buffer, script: string, command: string): qb.Struct[] {
    const want = qb.checksum(script);
    const call = qb.checksum(command);
    const toks = [...qb.tokens(data)];
    const out: qb.Struct[] = [];
    let inScript = false;
    for (let i = 0; i < toks.length; i++) {
        const [, t, payload] = toks[i]!;
        if (t === 0x23 && toks[i + 1]?.[1] === 0x16) inScript = toks[i + 1]![2].readUInt32LE(0) === want;
        else if (t === 0x24) inScript = false;
        else if (inScript && t === 0x16 && payload.readUInt32LE(0) === call && toks[i + 1]?.[1] === 0x03) {
            let depth = 0;
            let j = i + 1;
            for (; j < toks.length; j++) {
                if (toks[j]![1] === 0x03) depth++;
                else if (toks[j]![1] === 0x04 && --depth === 0) break;
            }
            const start = toks[i + 1]![0];
            const end = toks[j]![0] + 1;
            const name = Buffer.alloc(5);
            name[0] = 0x16;
            name.writeUInt32LE(qb.checksum("value"), 1);
            const file = new qb.QbFile(
                Buffer.concat([name, Buffer.from([0x07]), data.subarray(start, end), Buffer.from([0])]),
            );
            const value = file.globals[0]?.[1];
            if (value instanceof qb.Struct) out.push(value);
            i = j;
        }
    }
    return out;
}

// A text drawer of THPS3's frontend.qb by name: its font file, scale, colour, spacing and shadow offset.
export interface Drawer {
    font: string;
    scale: number;
    rgba: number[];
    spacing: number;
    shadow: [number, number]; // shadow_off: across, down (0 0: none)
}
export function drawersOf(frontend: Buffer): Map<number, Drawer> {
    const out = new Map<number, Drawer>();
    for (const s of commandStructs(frontend, "Create_Front_End_Props", "setproperty")) {
        const name = s.get("name");
        const values = s.get("values");
        if (!(name instanceof qb.Name) || !(values instanceof qb.Struct)) continue;
        const colour = values.get("defaultColor");
        const shadow = values.get("shadow_off");
        out.set(name.value, {
            font: String(values.get("font") ?? ""),
            scale: values.get("defaultScale") === undefined ? 1 : num(values.get("defaultScale"), "defaultScale"),
            rgba: [
                ...(isVec(colour) ? colour.values.slice(0, 3) : [128, 128, 128]),
                values.get("defaultAlpha") === undefined ? 128 : num(values.get("defaultAlpha"), "defaultAlpha"),
            ].map(Math.round),
            spacing: values.get("spacing") === undefined ? 0 : num(values.get("spacing"), "spacing"),
            shadow: isVec(shadow) ? [shadow.values[0]!, shadow.values[1]!] : [0, 0],
        });
    }
    return out;
}

// (round UISKATER) THPS3's text drawers' fonts by drawer name ("title" -> "title.fnt"): the career's menu skin
// (career_skin.ts) draws its menus in the fonts its menus' drawers used.
export function drawerFonts(frontend: Buffer): Map<string, string> {
    const out = new Map<string, string>();
    for (const s of commandStructs(frontend, "Create_Front_End_Props", "setproperty")) {
        const name = s.get("name");
        const values = s.get("values");
        if (!(name instanceof qb.Name) || !(values instanceof qb.Struct)) continue;
        const font = values.get("font");
        for (const drawer of ["title", "main"])
            if (name.value === qb.checksum(drawer) && font !== undefined) out.set(drawer, String(font));
    }
    return out;
}

// (round FONT2) The largest scale THPS3's text drawers draw a font file with (their defaultScale / selectedScale, 1 when
// a drawer gives none): the biggest the game itself showed that font (undefined: no drawer uses it).
export function drawerFontScale(frontend: Buffer, font: string): number | undefined {
    let largest: number | undefined;
    for (const s of commandStructs(frontend, "Create_Front_End_Props", "setproperty")) {
        const values = s.get("values");
        if (!(values instanceof qb.Struct) || String(values.get("font") ?? "").toLowerCase() !== font.toLowerCase())
            continue;
        for (const key of ["defaultScale", "selectedScale"]) {
            const value = values.get(key);
            const scale = value === undefined ? (key === "defaultScale" ? 1 : undefined) : num(value, key);
            if (scale !== undefined) largest = Math.max(largest ?? 0, scale);
        }
    }
    return largest;
}

// --- the parts every profile makes ----------------------------------------------------------------------------------

const HIDDEN = "ported_career_hud_hidden";
const SEGMENT = "ported_career_hud_segment";
const EXTEND = "ported_career_hud_extend";

// The player's panel (as THUG2's single-player create_panel_stuff), the goal retry handler THUG2's goals use, and the
// container of THUG2's elements the source game hadn't (alpha 0, inside the panel: destroyed with it).
function panelHead(): string[] {
    return [
        "    if ScreenElementExists id=goal_retry_pad_select {",
        "        DestroyScreenElement id=goal_retry_pad_select",
        "    }",
        "    CreateScreenElement {",
        "        id=player1_panel_container",
        "        type=ContainerElement",
        "        parent=root_window",
        "        scale=1.0",
        "        dims=(640.0, 448.0)",
        "        pos=(0.0, 0.0)",
        "        just=[top left]",
        "    }",
        "    CreateScreenElement {",
        "        type=ContainerElement",
        "        parent=root_window",
        "        id=goal_retry_pad_select",
        "        pos=(0.0, 0.0)",
        "        dims=(0.0, 0.0)",
        "        event_handlers=[{pad_select goal_retry_select_handler}]",
        "    }",
        "    FireEvent type=focus target=goal_retry_pad_select",
        "    CreateScreenElement {",
        `        id=${HIDDEN}`,
        "        type=ContainerElement",
        "        parent=player1_panel_container",
        "        dims=(640.0, 448.0)",
        "        pos=(0.0, 0.0)",
        "        just=[top left]",
        "        alpha=0.0",
        "    }",
    ];
}

// A sprite / text element (THUG2's CreateScreenElement) as NeverScript lines.
function element(fields: Record<string, string | undefined>, flags: string[] = []): string[] {
    const lines = ["    CreateScreenElement {"];
    for (const [k, v] of Object.entries(fields)) if (v !== undefined) lines.push(`        ${k}=${v}`);
    for (const flag of flags) lines.push(`        ${flag}`);
    lines.push("    }");
    return lines;
}

// THUG2's elements the source game hadn't, made inside the hidden container: `which` of current_goal, goal_points_text,
// the_score_sprite (with the_special_bar_special), generic_sponsor_logo, the run timer's watch (the_run_timer, its hand
// and its eight pieces - THUG2's show_run_timer reads them by child index).
function hiddenThug2Parts(which: ReadonlySet<string>): string[] {
    const out: string[] = [];
    const hidden = (fields: Record<string, string | undefined>): void => {
        out.push(...element({ parent: HIDDEN, ...fields }));
    };
    if (which.has("current_goal"))
        hidden({ id: "current_goal", type: "TextBlockElement", font: "small", text: '" "', dims: "(250.0, 100.0)" });
    if (which.has("goal_points_text"))
        hidden({ id: "goal_points_text", type: "textelement", font: "small", text: '" "' });
    if (which.has("the_score_sprite")) {
        hidden({ id: "the_score_sprite", type: "spriteelement", texture: "score_small" });
        out.push(
            ...element({
                id: "the_special_bar_special",
                type: "spriteelement",
                parent: "the_score_sprite",
                texture: "special",
            }),
        );
    }
    if (which.has("generic_sponsor_logo"))
        hidden({ id: "generic_sponsor_logo", type: "spriteelement", texture: "special" });
    if (which.has("the_run_timer")) {
        hidden({
            id: "the_run_timer",
            type: "spriteelement",
            texture: "watch",
            alpha: "0",
            tags: "{tag_turned_on=0 tag_mode=balance}",
        });
        out.push(
            ...element({ id: "the_run_timer_hand", type: "spriteelement", parent: "the_run_timer", texture: "hand" }),
        );
        for (let i = 1; i <= 8; i++)
            out.push(...element({ type: "spriteelement", parent: "the_run_timer", texture: `time_${i}` }));
    }
    return out;
}

// LoadTexture / LoadFont lines for the profile's files (a font's LoadFont parameters - its colour table, its spacing - by
// its name).
function loads(profile: HudProfile, fontParams: ReadonlyMap<string, string> = new Map()): string[] {
    return [
        ...[...profile.pictures.keys()].map((name) => `    LoadTexture "PanelSprites/${name}"`),
        ...[...profile.fonts.keys()].map((name) => {
            const params = fontParams.get(name);
            return `    LoadFont "${name}"${params === undefined ? "" : ` ${params}`}`;
        }),
    ];
}

const IN_TEXT = "    if ! GetGlobalFlag flag=NO_DISPLAY_TRICKSTRING {";
const IN_SCORE = "    if ! GetGlobalFlag flag=NO_DISPLAY_BASESCORE {";

// --- THPS3 ------------------------------------------------------------------------------------------------------------

// Facts of THPS3.exe's panel manager (the numbers its code holds; everything else is its scripts' data).
const f32 = (bits: number): number => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(bits);
    return b.readFloatLE(0);
};
export const THPS3_PANEL = {
    // 0x00459CA0: the meter's bar (manualbar32) drawn at this scale (0x3F0E00D2, 0x3F2401A3); for a manual turned a
    // quarter (the arrow track and the end circles with it); the arrow turned 45 degrees at a full lean.
    barScale: [f32(0x3f0e00d2), f32(0x3f2401a3)],
    // 0x00457960: the arrow (arrow.png) at 0.4 (0x3ECCCCCD), its point - the middle of its bottom - on the track; the
    // circles (circle.png) on their middles; the special meter's pictures at 0.5 from their top left.
    arrowScale: f32(0x3ecccccd),
    pictureScale: 0.5,
    // 0x00459CA0: each end circle's colour and size from v - 1 on its side's full lean, 0 on the other's: colour + v *
    // ramp (r g b a: 150 - 15v, 130 - 55v, 25 - 20v, 100 + 50v), size 0.3 + 0.65v.
    circleRgba: [150, 130, 25, 100],
    circleRamp: [-15, -55, -20, 50],
    circleScale: [f32(0x3e99999a), f32(0x3f266666)],
    // 0x00458600: the special meter - specialbar_end at special_icon, 26 specialbar_extend pieces from 36 to the right of
    // it 4 apart, then floor(fullness * 17 + 0.9998) s_segment pieces 6 apart from (32, 10): green (20 120 40 150), or
    // while the special is on a wave of colour + t * ramp (85 20 0 150 + t * 65 110 25 50) - t a phase of 34 frames
    // there and back, each piece 1/17 further along.
    extendPieces: 26,
    extendX: 36,
    extendStep: 4,
    segments: 17,
    segmentFill: f32(0x3f7ff2e5),
    segmentStep: 6,
    segmentOffset: [32, 10],
    segmentRgba: [20, 120, 40, 150],
    specialRgba: [85, 20, 0, 150],
    specialRamp: [65, 110, 25, 50],
    pulseFrames: 34,
    pulseStep: f32(0x3d70f0f1),
    // 0x00459FF0: the stance's word drawn 2 below its icon.
    iconGap: 2,
    // (round CAREERHUD2) The trick string's bail (0x004568D0 states 2 and 4, the falling-letters effect vtable 0x0058F750
    // - attach 0x004F8D60, tick 0x004F8DD0, start 0x004F8E50): after text_duration in falling_color its letters fall -
    // each after a delay of 0 - 99 frames (0x0040E4C0(100)), then 0.6 (0x0058EB6C) faster each frame (a frame's move first,
    // then the speed raised) until below y 514 (the int 0x0058F774); the points' letters start falling text_duration / 2
    // later (the 64-bit shift 0x00577B50 by 1, 0x00456AD3); text_duration after the fall began the string is cleared.
    letterDelayFrames: 100,
    letterGravity: f32(0x3f19999a),
    letterFloor: 514,
};

// The frame rate THPS3's panel ran its trick string at (its state machine 0x004568D0 runs once a drawn frame; its waits
// are milliseconds of its timer 0x00449D20): THUG2's 60.
const FRAME_RATE = 60;

// THPS3's trick string over frames, from panel.qb's Trick_Text_Properties as 0x004568D0 steps it (the scale a float,
// each step's sum compared before it is stored - x87, unrounded - then stored rounded):
//   - a new trick (0x00455E70): the scale set to min_scale, then pulse_rate_up a frame until it reaches max_scale
//     (`upFrames`, peaking at `peak`), then pulse_rate_down a frame until it is back to scale (`downFrames`);
//   - landed (0x00456300): the scale set to scale; text_duration later (the first frame past it: `holdFrames`) it
//     shrinks pulse_rate_down a frame to 0 (`shrinkFrames`) while the points are counted;
//   - bail (0x004561E0): falling_color for `holdFrames`, then the letters fall for `holdFrames` (the points'
//     `pointsDelayFrames` after the string's).
export interface Thps3TextFrames {
    upFrames: number;
    peak: number;
    downFrames: number;
    holdFrames: number;
    shrinkFrames: number;
    pointsDelayFrames: number;
}
export function thps3TextFrames(p: {
    scale: number;
    maxScale: number;
    minScale: number;
    rateUp: number;
    rateDown: number;
    durationMs: number;
}): Thps3TextFrames {
    const fr = Math.fround;
    let s = fr(p.minScale);
    let upFrames = 0;
    for (;;) {
        const sum = s + fr(p.rateUp);
        s = fr(sum);
        upFrames++;
        if (sum >= fr(p.maxScale)) break;
    }
    const peak = s;
    let downFrames = 0;
    for (;;) {
        const sum = s - fr(p.rateDown);
        s = fr(sum);
        downFrames++;
        if (sum <= fr(p.scale)) break;
    }
    let shrinkFrames = 0;
    for (s = fr(p.scale); ; ) {
        const sum = s - fr(p.rateDown);
        s = fr(sum);
        shrinkFrames++;
        if (sum <= 0) break;
    }
    // (the timer's milliseconds compared with `>`: the first frame of 60 a second past the duration)
    const framesPast = (ms: number): number => Math.floor((ms * FRAME_RATE) / 1000) + 1;
    return {
        upFrames,
        peak,
        downFrames,
        holdFrames: framesPast(p.durationMs),
        shrinkFrames,
        pointsDelayFrames: framesPast(Math.floor(p.durationMs / 2)),
    };
}

// A fall of THPS3's falling letters (0x004F8DD0): the frame moves (each frame's, the first 0) until it has fallen
// `room` - one letter's, without its delay.
export function thps3LetterFall(room: number): number[] {
    const moves: number[] = [];
    let speed = 0;
    for (let fallen = 0; fallen < room; ) {
        moves.push(speed);
        fallen += speed;
        speed = Math.fround(speed + THPS3_PANEL.letterGravity);
    }
    return moves;
}

// THPS3's pictures the HUD draws (data\images\PanelSprites\<name>.png - 0x00457960's names; its icon slots 1 - 3
// switch, nollie and fakie, picked by 0x004A8620: the entry's stance_textures).
const THPS3_PICTURES = [
    "manualbar32",
    "arrow",
    "circle",
    "specialbar_end",
    "specialbar_extend",
    "s_segment",
    "IconSwitch",
    "IconNollie",
    "IconFakie",
    "IconTextSwitch",
    "IconTextNollie",
    "IconTextFakie",
];
const thps3Name = (picture: string): string => `thps3_${picture.toLowerCase()}`;

// (round FONT2) THUG2's message for a gap got for the first time ("FOUND GAPS:" and its name, gap_menu.qb
// got_gap_for_first_time - the engine runs it from the gap checklist's pay-out, src/game/skate/gap_checklist.cpp) is
// THUG2's own: neither THPS3 nor THPS4 had one (no script of that name in their data, no caller in their exes - their
// gaps show only in the trick string and the gap list). A career on its game's HUD runs an empty one in its place.
export const FIRST_GAP_MESSAGE = "got_gap_for_first_time";
function noFirstGapMessage(profile: HudProfile): void {
    profile.scripts.set(FIRST_GAP_MESSAGE, `    printf "${profile.game}: no first-gap message (its game had none)"`);
}

export interface Thps3Files {
    panel: Buffer; // data\scripts\panel.qb
    frontend: Buffer; // data\scripts\frontend.qb
    pictures: Map<string, Buffer>; // THPS3_PICTURES name -> its .png
    fonts: Map<string, Buffer>; // small.fnt / trick.fnt
}

export function thps3Profile(files: Thps3Files): HudProfile {
    const panel = new qb.QbFile(files.panel, "panel.qb");
    const positions = panel.get("Panel_Positions");
    if (!Array.isArray(positions) || !(positions[0] instanceof qb.Struct))
        throw new Error("panel.qb: no Panel_Positions");
    const at = positions[0];
    const score = positionOf(at.get("score"), "score");
    const timer = positionOf(at.get("timer"), "timer");
    const stance = positionOf(at.get("switch_icon"), "switch_icon");
    const balance = positionOf(at.get("balance_icon"), "balance_icon");
    const manual = positionOf(at.get("manual_icon"), "manual_icon");
    const special = positionOf(at.get("special_icon"), "special_icon");
    const arrows = panel.get("Balance_Arrow_Positions");
    if (!Array.isArray(arrows) || !arrows.every(isVec)) throw new Error("panel.qb: no Balance_Arrow_Positions");
    const circle = positionOf(panel.get("Balance_Circle_Position"), "Balance_Circle_Position");
    const text = panel.get("Trick_Text_Properties");
    if (!(text instanceof qb.Struct)) throw new Error("panel.qb: no Trick_Text_Properties");
    const textAt = (text.get("Positions") as qb.QbValue[])[0] as qb.Struct;
    const textPos = positionOf(textAt.get("pos"), "Trick_Text_Properties pos");
    const textDims = textAt.get("dims") as qb.Vector;
    const potPos = positionOf(text.get("score_pos"), "score_pos");
    const falling = colourOf(text.get("falling_color"), "falling_color");
    const gap = colourOf(text.get("gap_text_color"), "gap_text_color");
    const specialText = colourOf(text.get("special_text_color"), "special_text_color");
    const maxScale = num(text.get("max_scale"), "max_scale");
    const rateUp = num(text.get("pulse_rate_up"), "pulse_rate_up");
    const rateDown = num(text.get("pulse_rate_down"), "pulse_rate_down");
    const minScale = num(text.get("min_scale"), "min_scale");
    // (0x004559B0: scale 1 when missing; text_duration in tenths of a second, 20 when missing)
    const baseScale = text.get("scale") === undefined ? 1 : num(text.get("scale"), "scale");
    const durationMs =
        ((text.get("text_duration") === undefined ? 20 : num(text.get("text_duration"), "text_duration")) * 1000) / 10;
    const frames = thps3TextFrames({ scale: baseScale, maxScale, minScale, rateUp, rateDown, durationMs });

    const drawers = drawersOf(files.frontend);
    const drawer = (name: string): Drawer => {
        const d = drawers.get(qb.checksum(name));
        if (d === undefined) throw new Error(`frontend.qb: no ${name} text drawer`);
        return d;
    };
    const scoreDrawer = drawer("score");
    const timerDrawer = drawer("timer");
    const trickDrawer = drawer("trick_font");
    const potDrawer = drawer("trick_score_font");

    const profile: HudProfile = { game: "THPS3", pictures: new Map(), fonts: new Map(), scripts: new Map(), entry: "" };
    for (const name of THPS3_PICTURES) {
        const png = files.pictures.get(name);
        if (png === undefined) throw new Error(`THPS3: no PanelSprites\\${name}.png`);
        const picture = readPngBgra(png);
        profile.pictures.set(thps3Name(name), writeImg32(picture));
    }
    const fontName = (file: string): string => `thps3_${file.replace(/\.fnt$/i, "").toLowerCase()}`;
    const firstGlyph = new Map<string, { w: number; h: number }>();
    for (const d of [scoreDrawer, timerDrawer, trickDrawer, potDrawer]) {
        const file = files.fonts.get(d.font.toLowerCase());
        if (file === undefined) throw new Error(`THPS3: no fonts\\${d.font}`);
        profile.fonts.set(fontName(d.font), nativeFont(file));
        const first = readSourceFont(file).rects[0];
        firstGlyph.set(fontName(d.font), { w: first?.w ?? 0, h: first?.h ?? 0 });
    }
    // A drawer's shadow in screen units: black at the text's alpha, frontend.qb's shadow_off a fraction of the font's
    // first glyph - its width across, its height down (THPS3.exe 0x004F8390: the offset is shadow_off times glyph 0's
    // size at scale 1; 0x004F8560 draws it under the text at the text's scale). (round FONT2) Black under every colour:
    // 0x004F8560 sets the shadow pass's colour to (0, 0, 0, the text's alpha) once, for all its glyphs, so the trick
    // string's gap and special names (THUG2's \c1 / \c2 - color_tab below) keep a black shadow - `plain_shadow` (the
    // engine's text element otherwise draws its shadow in the colour codes too: a blue copy beside a blue gap name).
    const shadow = (d: Drawer): string[] => {
        if (!d.shadow[0] && !d.shadow[1]) return [];
        const first = firstGlyph.get(fontName(d.font))!;
        const offs = (fraction: number, size: number): number => fraction * size * d.scale;
        return [
            "shadow",
            "plain_shadow",
            `shadow_offs=${pairText(offs(d.shadow[0], first.w), offs(d.shadow[1], first.h))}`,
            `shadow_rgba=[0 0 0 ${d.rgba[3]}]`,
        ];
    };
    const half = (n: number): number => n / 2;
    const [bx, by] = THPS3_PANEL.barScale as [number, number];

    // The trick font's colours: THUG2's trick string marks gaps \c1, special tricks \c2 and its own third colour \c3
    // (gap_entry.cpp, score_combo.cpp) - THPS3's gap and special colours, and its plain colour for the third. A drawer's
    // spacing is the font's character spacing (the score / timer drawers have none of their own).
    const fontParams = new Map<string, string>();
    for (const d of [scoreDrawer, timerDrawer, trickDrawer, potDrawer]) {
        const params = [d.spacing ? `char_spacing=${f(d.spacing)}` : ""];
        if (d === trickDrawer)
            params.push(`color_tab=[${rgbaText(gap)} ${rgbaText(specialText)} ${rgbaText(trickDrawer.rgba)}]`);
        const text = params.filter(Boolean).join(" ");
        if (text && !fontParams.has(fontName(d.font))) fontParams.set(fontName(d.font), text);
    }
    const create: string[] = [...loads(profile, fontParams), ...panelHead()];
    create.push(
        ...element(
            {
                id: "the_time",
                type: "textelement",
                parent: "root_window",
                font: fontName(timerDrawer.font),
                text: '""',
                scale: f(timerDrawer.scale),
                pos: pairText(timer.x, timer.y),
                just: justText(timer.just),
                rgba: rgbaText(timerDrawer.rgba),
                z_priority: "-1",
            },
            shadow(timerDrawer),
        ),
        ...element(
            {
                id: "the_score",
                type: "textelement",
                parent: "player1_panel_container",
                font: fontName(scoreDrawer.font),
                text: '"0"',
                scale: f(scoreDrawer.scale),
                pos: pairText(score.x, score.y),
                just: justText(score.just),
                rgba: rgbaText(scoreDrawer.rgba),
            },
            shadow(scoreDrawer),
        ),
    );
    // the special meter: its end (the engine's the_special_bar_sprite), the pieces, the segments the engine lights
    create.push(
        ...element({
            id: "the_special_bar_sprite",
            type: "spriteelement",
            parent: "player1_panel_container",
            texture: thps3Name("specialbar_end"),
            scale: f(THPS3_PANEL.pictureScale),
            pos: pairText(special.x, special.y),
            just: "[left top]",
            rgba: "[128 128 128 128]",
            z_priority: "1",
        }),
    );
    for (let i = 0; i < THPS3_PANEL.extendPieces; i++)
        create.push(
            ...element({
                id: `(${EXTEND} + ${i})`,
                type: "spriteelement",
                parent: "player1_panel_container",
                texture: thps3Name("specialbar_extend"),
                scale: f(THPS3_PANEL.pictureScale),
                pos: pairText(special.x + THPS3_PANEL.extendX + i * THPS3_PANEL.extendStep, special.y),
                just: "[left top]",
                rgba: "[128 128 128 128]",
                z_priority: "1",
            }),
        );
    for (let i = 0; i < THPS3_PANEL.segments; i++)
        create.push(
            ...element({
                id: `(${SEGMENT} + ${i})`,
                type: "spriteelement",
                parent: "player1_panel_container",
                texture: thps3Name("s_segment"),
                scale: f(THPS3_PANEL.pictureScale),
                pos: pairText(
                    special.x + THPS3_PANEL.segmentOffset[0]! + i * THPS3_PANEL.segmentStep,
                    special.y + THPS3_PANEL.segmentOffset[1]!,
                ),
                just: "[left top]",
                rgba: "[128 128 128 0]",
                z_priority: "2",
            }),
        );
    // the stance: its icon (the engine's the_boardstance_sprite) and its word under it
    create.push(
        ...element({
            id: "the_boardstance_sprite",
            type: "spriteelement",
            parent: "player1_panel_container",
            texture: thps3Name("IconSwitch"),
            pos: pairText(stance.x, stance.y),
            just: justText(stance.just),
            alpha: "0",
            rgba: "[128 128 128 128]",
        }),
    );
    const icon = readPngBgra(files.pictures.get("IconSwitch")!);
    create.push(
        ...element({
            type: "spriteelement",
            parent: "the_boardstance_sprite",
            texture: thps3Name("IconTextSwitch"),
            pos: pairText(half(icon.width), icon.height + THPS3_PANEL.iconGap),
            just: "[center top]",
            rgba: "[128 128 128 128]",
        }),
    );
    // the trick string and its points (Trick_Text_Properties: the string's bottom at pos, the points' top at score_pos)
    create.push(
        ...element({
            id: "trick_text_container",
            type: "ContainerElement",
            parent: "player1_panel_container",
            dims: "(640.0, 448.0)",
            pos: "(0.0, 0.0)",
            just: "[left top]",
            alpha: "0.0",
        }),
        ...element(
            {
                id: "the_trick_text",
                type: "TextBlockElement",
                parent: "trick_text_container",
                scale: "1.0",
                pos: pairText(textPos.x, textPos.y),
                dims: pairText(textDims.values[0]!, textDims.values[1]!),
                just: justText(textPos.just),
                internal_just: justText(textPos.just),
                font: fontName(trickDrawer.font),
                text: '" "',
                internal_scale: f(trickDrawer.scale),
                rgba: rgbaText(trickDrawer.rgba),
                alpha: "1.0",
                tags: "{tag_state=inactive}",
                z_priority: "0",
            },
            shadow(trickDrawer),
        ),
        ...element(
            {
                id: "the_score_pot_text",
                type: "textelement",
                parent: "trick_text_container",
                scale: f(potDrawer.scale),
                pos: pairText(potPos.x, potPos.y),
                just: justText(potPos.just),
                font: fontName(potDrawer.font),
                text: '" "',
                rgba: rgbaText(potDrawer.rgba),
                alpha: "1.0",
                z_priority: "0",
            },
            shadow(potDrawer),
        ),
        "    reset_trick_text_appearance the_score_pot_text_id=the_score_pot_text the_trick_text_id=the_trick_text trick_text_container_id=trick_text_container",
    );
    // the balance meter: the bar (the engine's the_balance_meter), its arrow (child 0) and its end circles (1, 2) - each
    // child's scale divided by the bar's, so it is drawn at its own (the engine places them: career_hud.cpp)
    create.push(
        ...element({
            id: "the_balance_meter",
            type: "spriteelement",
            parent: "player1_panel_container",
            texture: thps3Name("manualbar32"),
            scale: pairText(bx, by),
            just: "[center center]",
            rgba: "[128 128 128 0]",
            tags: "{tag_turned_on=0 tag_mode=balance}",
        }),
        ...element({
            type: "spriteelement",
            parent: "the_balance_meter",
            texture: thps3Name("arrow"),
            scale: pairText(THPS3_PANEL.arrowScale / bx, THPS3_PANEL.arrowScale / by),
            just: "[center bottom]",
            rgba: "[128 128 128 0]",
            z_priority: "3",
        }),
    );
    for (let i = 0; i < 2; i++)
        create.push(
            ...element({
                type: "spriteelement",
                parent: "the_balance_meter",
                texture: thps3Name("circle"),
                just: "[center center]",
                rgba: "[128 128 128 0]",
                z_priority: "2",
            }),
        );
    create.push(
        ...hiddenThug2Parts(
            new Set(["current_goal", "goal_points_text", "the_score_sprite", "generic_sponsor_logo", "the_run_timer"]),
        ),
    );
    create.push(...panelTail());
    profile.scripts.set("create_panel_stuff", create.join("\n"));

    // The trick string's scripts, frame for frame as THPS3's (thps3TextFrames; the engine starts the countdown
    // pot_countdown_frames after the landing - the entry below - and the trick string's scripts at each trick, landing
    // and bail as THUG2's): a new trick pulses the string from min_scale up to max_scale and back to scale; a landing
    // sets it to scale; the countdown shrinks it to nothing; a bail turns it and its points falling_color, then they fall.
    const seconds = (n: number): string => f(n / FRAME_RATE);
    profile.scripts.set(
        "reset_just_trick_text_appearance",
        [
            IN_TEXT,
            "        DoScreenElementMorph id=<trick_text_container_id> alpha=1.0 pos=(0.0, 0.0) scale=1.0",
            `        DoScreenElementMorph id=<the_trick_text_id> alpha=1.0 scale=${f(baseScale)} pos=${pairText(textPos.x, textPos.y)}`,
            "    }",
        ].join("\n"),
    );
    profile.scripts.set(
        "reset_trick_text_appearance",
        [
            "    reset_just_trick_text_appearance <...>",
            IN_TEXT,
            `        SetScreenElementProps id=<the_trick_text_id> rgba=${rgbaText(trickDrawer.rgba)}`,
            "        SetScreenElementProps id=<the_trick_text_id> dont_override_encoded_rgba",
            "    }",
            IN_SCORE,
            `        SetScreenElementProps id=<the_score_pot_text_id> rgba=${rgbaText(potDrawer.rgba)}`,
            `        DoScreenElementMorph id=<the_score_pot_text_id> scale=${f(potDrawer.scale)} pos=${pairText(potPos.x, potPos.y)} alpha=1.0`,
            "    }",
        ].join("\n"),
    );
    profile.scripts.set(
        "do_trick_text_pulse",
        [
            "    reset_trick_text_appearance <...>",
            IN_TEXT,
            `        DoMorph scale=${f(minScale)} time=0`,
            `        DoMorph scale=${f(frames.peak)} time=${seconds(frames.upFrames)}`,
            `        DoMorph scale=${f(baseScale)} time=${seconds(frames.downFrames)}`,
            "    }",
        ].join("\n"),
    );
    // (landing: the string set to scale - reset_trick_text_appearance - and the points left as they are)
    profile.scripts.set("do_trick_text_landed", "    reset_trick_text_appearance <...>");
    profile.scripts.set(
        "do_score_pot_text_landed",
        [
            IN_SCORE,
            `        SetScreenElementProps id=<the_score_pot_text_id> rgba=${rgbaText(potDrawer.rgba)}`,
            "    }",
        ].join("\n"),
    );
    profile.scripts.set(
        "do_trick_text_countdown",
        [
            IN_TEXT,
            `        DoMorph scale=0.0 time=${seconds(frames.shrinkFrames)}`,
            "        DoMorph alpha=0.0",
            "    }",
        ].join("\n"),
    );
    // The bail: falling_color for holdFrames, then the fall - each element's letters as one (THUG2's text has no
    // per-letter move): after THPS3's mean letter delay, at THPS3's gravity, until past its floor; the points
    // pointsDelayFrames after the string; everything gone holdFrames after the fall began.
    const delay = Math.floor((THPS3_PANEL.letterDelayFrames - 1) / 2);
    const moves = new Map<number, string[]>();
    const fall = (id: string, from: number, room: number): void => {
        thps3LetterFall(room).forEach((move, i) => {
            if (move === 0 || from + i >= frames.holdFrames) return;
            const at = moves.get(from + i) ?? [];
            at.push(`    DoScreenElementMorph id=<${id}> pos={(0.0, ${f(move)}) relative}`);
            moves.set(from + i, at);
        });
    };
    fall("the_trick_text_id", delay, THPS3_PANEL.letterFloor - (textPos.y - textDims.values[1]!));
    fall("the_score_pot_text_id", frames.pointsDelayFrames + delay, THPS3_PANEL.letterFloor - potPos.y);
    const fallLines: string[] = [];
    let idle = 0;
    for (let frame = 0; frame < frames.holdFrames; frame++) {
        const at = moves.get(frame);
        if (at !== undefined) {
            if (idle > 0) fallLines.push(`    wait ${idle} gameframes`);
            idle = 0;
            fallLines.push(...at);
        }
        idle++;
    }
    fallLines.push(`    wait ${idle} gameframes`);
    profile.scripts.set(
        "do_trick_text_bail",
        [
            "    reset_trick_text_appearance <...>",
            IN_SCORE,
            `        SetScreenElementProps id=<the_score_pot_text_id> rgba=${rgbaText(falling)}`,
            "    }",
            IN_TEXT,
            "        GetTextElementString id=<the_trick_text_id>",
            `        SetScreenElementProps id=<the_trick_text_id> rgba=${rgbaText(falling)} text=<string>`,
            "        SetScreenElementProps id=<the_trick_text_id> override_encoded_rgba",
            "    }",
            `    wait ${frames.holdFrames} gameframes`,
            ...fallLines,
            "    DoMorph alpha=0.0",
        ].join("\n"),
    );
    // the meter's bar and arrow shown in THPS3's sprite colour; hidden with its circles
    profile.scripts.set(
        "do_show_balance_meter",
        [
            "    if ! GetGlobalFlag flag=NO_DISPLAY_BALANCE {",
            "        GetTags",
            "        if IntegerEquals a=<tag_turned_on> b=1 {",
            "            SetScreenElementProps id=<id> rgba=[128 128 128 128]",
            "            SetScreenElementProps id={<id> child=0} rgba=[128 128 128 128]",
            "        }",
            "    }",
        ].join("\n"),
    );
    profile.scripts.set(
        "do_hide_balance_meter",
        [0, 1, 2].reduce(
            (text, child) => `${text}\n    SetScreenElementProps id={<id> child=${child}} rgba=[128 128 128 0]`,
            "    SetScreenElementProps id=<id> rgba=[128 128 128 0]",
        ),
    );

    const arrowList = arrows.map((a) => pairText(a.values[0]!, a.values[1]!)).join(" ");
    profile.entry = [
        "{game=THPS3",
        ` balance_meter_info={bar_positions=[${pairText(balance.x, balance.y)} ${pairText(manual.x, manual.y)}] arrow_positions=[${arrowList}]}`,
        ` end_circles={offset=${pairText(circle.x, circle.y)} rgba=${rgbaText(THPS3_PANEL.circleRgba)} ramp=${rgbaText(THPS3_PANEL.circleRamp)}` +
            ` scale=${pairText(THPS3_PANEL.circleScale[0]!, THPS3_PANEL.circleScale[1]!)}}`,
        ` special_segments={id=${SEGMENT} segments=${THPS3_PANEL.segments} fill=${f(THPS3_PANEL.segmentFill)}` +
            ` rgba=${rgbaText(THPS3_PANEL.segmentRgba)} special_rgba=${rgbaText(THPS3_PANEL.specialRgba)}` +
            ` special_ramp=${rgbaText(THPS3_PANEL.specialRamp)} pulse_frames=${THPS3_PANEL.pulseFrames} pulse_step=${f(THPS3_PANEL.pulseStep)}}`,
        // (the icon by switch and nollie as THPS3.exe 0x004A8620 picks it - THUG2's stances nollie, fakie (switch and
        // nollie), switch; pressure (THPS3 had none) as the board's turn alone would show)
        ` stance_textures=[${["IconNollie", "IconFakie", "IconSwitch", "IconSwitch"].map(thps3Name).join(" ")} none]`,
        ` stance_words=[${["IconTextNollie", "IconTextFakie", "IconTextSwitch", "IconTextSwitch"].map(thps3Name).join(" ")} none]`,
        ` pot_countdown_frames=${frames.holdFrames}`,
        "}",
    ].join("");
    noFirstGapMessage(profile);
    return profile;
}

// The end of every profile's create_panel_stuff, as THUG2's: the goal points panel (made or hidden by the HUD flag) and
// the pager.
function panelTail(): string[] {
    return [
        "    if GetGlobalFlag flag=NO_DISPLAY_HUD {",
        "        GoalManager_HidePoints",
        "        GoalManager_HideGoalPoints",
        "    } else {",
        "        update_goal_points_display create",
        "        update_pager_icon create",
        "    }",
    ];
}

// --- THPS4 ------------------------------------------------------------------------------------------------------------

// THPS4's HUD pictures (data\images\PanelSprites\<name>img.dat, its create_panel_stuff's textures) and fonts
// (data\fonts\<name>fnt.dat).
const THPS4_PICTURES = [
    "cash_goal",
    "balancemeter",
    "balancearrow_glow",
    "score_small",
    "specialbar",
    "special",
    "nollie_icon",
    "fakie_icon",
    "switch_icon",
];
const THPS4_FONTS = ["small", "newtrickfont", "newtimerfont"];

// (round PHYS24) A profile's script with no THUG2 script of that name: what the career's game's pause leaves of the HUD
// after THUG2's create_pause_menu has hidden it (career_pause.ts runs it; no hand-over head is written for it).
export const PAUSE_HUD = "ported_career_pause_hud";

// THPS4's goal_utilities.qb GoalManager_ShowGoalPoints / GoalManager_HideGoalPoints, as they are (the cash the career's).
const THPS4_SHOW_GOAL_POINTS = `    if CustomParkMode editing {
        return
    }
    if InMultiplayerGame {
        return
    }
    if GameModeEquals is_singlesession {
        return
    }
    if GameModeEquals is_freeskate {
        return
    }
    DoScreenElementMorph id=cash_goal_sprite alpha=1
    PortedCareer_GetCash
    FormatText TextName=cash "%i" i=<cash>
    SetScreenElementProps id=cash_text text=<cash>
    DoScreenElementMorph id=cash_text alpha=1
    GoalManager_GetNumberOfGoalPoints total
    FormatText TextName=goal_points "%i" i=<goal_points>
    SetScreenElementProps id=goal_points_text text=<goal_points>
    DoScreenElementMorph id=goal_points_text alpha=1`;
const THPS4_HIDE_GOAL_POINTS = `    DoScreenElementMorph id=cash_goal_sprite alpha=0
    DoScreenElementMorph id=cash_text alpha=0
    DoScreenElementMorph id=goal_points_text alpha=0`;
const thps4Name = (name: string): string => `thps4_${name}`;

export interface Thps4Files {
    panelstuff: Buffer; // data\scripts\panelstuff.qb
    pictures: Map<string, Buffer>; // THPS4_PICTURES name -> its img.dat
    fonts: Map<string, Buffer>; // THPS4_FONTS name -> its fnt.dat
}

// A global array of colours ([[r g b a] ...]) as NeverScript.
function colourList(v: qb.QbValue | undefined, what: string): string {
    if (!Array.isArray(v) || !v.every(Array.isArray)) throw new Error(`panelstuff.qb: no ${what}`);
    return `[${v.map((c) => rgbaText((c as qb.QbValue[]).map((n) => num(n, what)))).join(" ")}]`;
}

// THPS4's HUD: its create_panel_stuff's single-player elements (panelstuff.qb - the values below are that script's), its
// textures and fonts, its globals for the engine. THPS4 drew it the way THUG2 does: its trick string scripts
// (reset_trick_text_appearance, do_trick_text_landed / pulse / bail, do_score_pot_text_landed) are THUG2's single-player
// ones, so they stay; its balance meter's colours are its own.
export function thps4Profile(files: Thps4Files): HudProfile {
    const stuff = new qb.QbFile(files.panelstuff, "panelstuff.qb");
    const info = stuff.get("balance_meter_info");
    if (!(info instanceof qb.Struct)) throw new Error("panelstuff.qb: no balance_meter_info");
    const rate = num(stuff.get("special_bar_iterpolator_rate"), "special_bar_iterpolator_rate");
    const profile: HudProfile = { game: "THPS4", pictures: new Map(), fonts: new Map(), scripts: new Map(), entry: "" };
    for (const name of THPS4_PICTURES) {
        const dat = files.pictures.get(name);
        if (dat === undefined) throw new Error(`THPS4: no PanelSprites\\${name}img.dat`);
        profile.pictures.set(thps4Name(name), nativeCashPanel(dat));
    }
    for (const name of THPS4_FONTS) {
        const dat = files.fonts.get(name);
        if (dat === undefined) throw new Error(`THPS4: no fonts\\${name}fnt.dat`);
        profile.fonts.set(thps4Name(name), nativeFont(dat));
    }
    const trickColours = colourList(stuff.get("newtrickfont_colors"), "newtrickfont_colors");
    // (THPS4's fonts with the spacings THPS4 loads them with: gamemenu.qb new_screen_element_test)
    const create = [
        ...loads(
            profile,
            new Map([
                [thps4Name("newtrickfont"), `char_spacing=-1 space_spacing=14 color_tab=${trickColours}`],
                [thps4Name("small"), "char_spacing=1.5 space_spacing=9"],
                [thps4Name("newtimerfont"), "char_spacing=-1"],
            ]),
        ),
        ...panelHead(),
    ];
    create.push(
        ...element({
            id: "the_time",
            type: "textelement",
            parent: "root_window",
            font: thps4Name("newtimerfont"),
            text: '""',
            scale: "1.3",
            pos: "(300.0, 37.0)",
            just: "[center top]",
            rgba: "[26 51 83 100]",
            z_priority: "-1",
        }),
        ...element(
            {
                id: "current_goal",
                type: "TextBlockElement",
                parent: "root_window",
                font: thps4Name("small"),
                internal_scale: "0.8",
                text: '" "',
                pos: "(620.0, 10.0)",
                just: "[right top]",
                internal_just: "[center top]",
                dims: "(250.0, 100.0)",
                rgba: "[128 128 128 110]",
            },
            ["shadow", "shadow_offs=(0.5, 0.5)", "shadow_rgba=[30 30 30 100]"],
        ),
        // (THPS4's minigame clock: in the player's panel, so THUG2's destroy_panel_stuff takes it with the panel)
        ...element({
            id: "minigame_timer",
            type: "textelement",
            parent: "player1_panel_container",
            font: thps4Name("small"),
            pos: "(19.0, 180.0)",
            just: "[left top]",
            scale: "0.8",
            rgba: "[26 51 83 128]",
        }),
        ...element({
            id: "the_score",
            type: "textelement",
            parent: "player1_panel_container",
            font: thps4Name("small"),
            text: '"0"',
            scale: "1.0",
            pos: "(126.0, 27.0)",
            just: "[left top]",
            rgba: "[120 100 19 128]",
        }),
        ...element({
            id: "the_score_sprite",
            type: "spriteelement",
            parent: "the_score",
            texture: thps4Name("score_small"),
            scale: "1.0",
            pos: "(-30.0, 16.0)",
            rgba: "[128 128 128 128]",
        }),
        ...element({
            id: "the_special_bar_special",
            type: "spriteelement",
            parent: "the_score_sprite",
            texture: thps4Name("special"),
            scale: "(1.73, 0.87)",
            pos: "(5.0, 20.0)",
            just: "[left top]",
            rgba: "[128 128 128 60]",
            z_priority: "5000",
        }),
        ...element({
            id: "the_special_bar_sprite",
            type: "spriteelement",
            parent: "the_score_sprite",
            texture: thps4Name("specialbar"),
            scale: "(1.0, 1.1)",
            pos: "(4.0, 21.0)",
            just: "[left top]",
            rgba: "[128 128 128 80]",
        }),
        ...element({
            id: "the_boardstance_sprite",
            type: "spriteelement",
            parent: "the_score_sprite",
            texture: thps4Name("nollie_icon"),
            scale: "(1.1, 1.0)",
            just: "[left top]",
            pos: "(-14.0, 2.0)",
            rgba: "[128 128 128 128]",
        }),
        ...element({
            id: "trick_text_container",
            type: "ContainerElement",
            parent: "player1_panel_container",
            scale: "1.0",
            dims: "(575.0, 70.0)",
            just: "[center center]",
            alpha: "0.0",
        }),
        ...element(
            {
                id: "the_trick_text",
                type: "TextBlockElement",
                parent: "trick_text_container",
                scale: "1.0",
                pos: "{(0.5, 0.0) proportional}",
                dims: "(575.0, 70.0)",
                just: "[center top]",
                internal_just: "[center top]",
                font: thps4Name("newtrickfont"),
                text: '" "',
                internal_scale: "0.7",
                alpha: "1.0",
                tags: "{tag_state=inactive}",
            },
            ["shadow", "shadow_offs=(1.0, 1.0)", "shadow_rgba=[30 30 30 75]", "z_priority=0"],
        ),
        ...element({
            id: "the_score_pot_text",
            type: "textelement",
            parent: "trick_text_container",
            scale: "1.0",
            pos: "{(0.5, 0.0) proportional}",
            just: "[center bottom]",
            font: thps4Name("small"),
            text: '" "',
            alpha: "1.0",
            z_priority: "0",
        }),
        "    reset_trick_text_appearance the_score_pot_text_id=the_score_pot_text the_trick_text_id=the_trick_text trick_text_container_id=trick_text_container",
        ...element({
            id: "the_balance_meter",
            type: "spriteelement",
            parent: "player1_panel_container",
            texture: thps4Name("balancemeter"),
            scale: "1.0",
            just: "[center center]",
            rgba: "[128 128 128 0]",
            tags: "{tag_turned_on=0 tag_mode=balance}",
        }),
        ...element({
            type: "spriteelement",
            parent: "the_balance_meter",
            texture: thps4Name("balancearrow_glow"),
            scale: "1.0",
            pos: "(0.0, 0.0)",
            just: "[center center]",
            rgba: "[128 128 128 0]",
        }),
        // (round PHYS24, port decision D-113) THPS4's goal-points panel: the cash_goal picture with the cash and the
        // goal points on it - THPS4's own ids, which its GoalManager_ShowGoalPoints / HideGoalPoints (below, and the
        // career's translated goal scripts) show and hide. In the player's panel (THPS4: root_window, at the same
        // place - the panel is the screen's size at 0, 0), so THUG2's destroy_panel_stuff takes them with it.
        // THUG2's own goal_points_text (its create_panel_stuff's, scale 0) is THPS4's element: not made beside it.
        ...element({
            type: "spriteelement",
            parent: "player1_panel_container",
            id: "cash_goal_sprite",
            texture: thps4Name("cash_goal"),
            scale: "1",
            just: "[left top]",
            pos: "(464.0, 28.0)",
            alpha: "0",
            rgba: "[128 128 128 128]",
            z_priority: "-10",
        }),
        ...element({
            type: "textelement",
            parent: "player1_panel_container",
            id: "cash_text",
            font: thps4Name("small"),
            text: '" "',
            scale: "0.75",
            pos: "(546.0, 28.0)",
            just: "[left top]",
            rgba: "[51 72 105 128]",
        }),
        ...element({
            type: "textelement",
            parent: "player1_panel_container",
            id: "goal_points_text",
            font: thps4Name("small"),
            pos: "(562.0, 43.0)",
            just: "[left top]",
            scale: "0.75",
            rgba: "[127 102 0 128]",
            text: '" "',
        }),
        ...hiddenThug2Parts(new Set(["generic_sponsor_logo", "the_run_timer"])),
        ...panelTail(),
    );
    profile.scripts.set("create_panel_stuff", create.join("\n"));
    // (D-113) THPS4's GoalManager_ShowGoalPoints / HideGoalPoints (goal_utilities.qb) in place of THUG2's (which grew
    // from them but lost the cash): every caller of THUG2's - its menus, its pause's show_all_hud_items (whose last
    // step is THPS4's exit_pause_menu rule: shown with no goal active, else hidden), the engine's goal points - shows and
    // hides THPS4's panel. Its cash is the career's (GoalManager_GetCash -> PortedCareer_GetCash, as the converter's).
    profile.scripts.set("GoalManager_ShowGoalPoints", THPS4_SHOW_GOAL_POINTS);
    profile.scripts.set("GoalManager_HideGoalPoints", THPS4_HIDE_GOAL_POINTS);
    // (D-113b) THPS4's pause (gamemenu.qb handle_start_pressed, create_pause_menu) never touched the panel - only its
    // exit_pause_menu did (above); THUG2's create_pause_menu hides the whole HUD (hide_all_hud_items). The career's
    // pause list (career_pause.ts) runs this after that: the panel as THPS4 left it - shown with no goal active
    // (goal_start hid it, goal_deactivate showed it again).
    profile.scripts.set(PAUSE_HUD, "    if ! GoalManager_HasActiveGoals {\n        GoalManager_ShowGoalPoints\n    }");
    // THPS4's balance meter colours (its do_show_balance_meter), not THUG2's theme's
    profile.scripts.set(
        "do_show_balance_meter",
        [
            "    if ! GetGlobalFlag flag=NO_DISPLAY_BALANCE {",
            "        GetTags",
            "        if IntegerEquals a=<tag_turned_on> b=1 {",
            "            SetScreenElementProps id=<id> rgba=[95 95 95 106]",
            "            SetScreenElementProps id={<id> child=0} rgba=[128 128 128 100]",
            "        }",
            "    }",
        ].join("\n"),
    );
    const infoText = `{${info.entries
        .map(([key, list]) => {
            if (key === null || !Array.isArray(list) || !list.every(isVec))
                throw new Error("balance_meter_info: not lists of positions");
            return `${qb.nameText(key.value, stuff.names)}=[${list.map((v) => pairText(v.values[0]!, v.values[1]!)).join(" ")}]`;
        })
        .join(" ")}}`;
    profile.entry = [
        "{game=THPS4",
        ` balance_meter_info=${infoText}`,
        ` special_bar_colors=${colourList(stuff.get("special_bar_colors"), "special_bar_colors")}`,
        ` special_bar_interpolator_rate=${f(rate)}`,
        // (THPS4.exe 0x004C8ED0 picks the icon as THPS3: switch alone switch_icon, nollie alone nollie_icon, both
        // fakie_icon, neither hidden; its countdown is THUG2's 150 frames - 0x004F5CD0 - so the entry has none)
        ` stance_textures=[${["nollie_icon", "fakie_icon", "switch_icon", "switch_icon"].map(thps4Name).join(" ")} none]`,
        "}",
    ].join("");
    noFirstGapMessage(profile);
    return profile;
}

// --- reading an install --------------------------------------------------------------------------------------------

// The profile of a game's HUD from its install (the folder holding its data folder), undefined for a game without a
// known HUD or a file missing (the career then keeps THUG2's HUD - logged by the caller).
export function hudProfile(game: string, install: string | undefined): HudProfile | undefined {
    if (install === undefined) return undefined;
    const read = (...parts: string[]): Buffer | undefined => {
        const file = findCaseless(install, ...parts);
        return file === null ? undefined : fs.readFileSync(file);
    };
    switch (game.toUpperCase()) {
        case "THPS3": {
            const panel = read("data", "scripts", "panel.qb");
            const frontend = read("data", "scripts", "frontend.qb");
            if (panel === undefined || frontend === undefined) return undefined;
            const pictures = new Map<string, Buffer>();
            for (const name of THPS3_PICTURES) {
                const png = read("data", "images", "PanelSprites", `${name}.png`);
                if (png !== undefined) pictures.set(name, png);
            }
            const fonts = new Map<string, Buffer>();
            for (const name of ["small.fnt", "trick.fnt"]) {
                const file = read("data", "fonts", name);
                if (file !== undefined) fonts.set(name, file);
            }
            return thps3Profile({ panel, frontend, pictures, fonts });
        }
        case "THPS4": {
            const panelstuff = read("data", "scripts", "panelstuff.qb");
            if (panelstuff === undefined) return undefined;
            const pictures = new Map<string, Buffer>();
            for (const name of THPS4_PICTURES) {
                const dat = read("data", "images", "PanelSprites", `${name}img.dat`);
                if (dat !== undefined) pictures.set(name, dat);
            }
            const fonts = new Map<string, Buffer>();
            for (const name of THPS4_FONTS) {
                const dat = read("data", "fonts", `${name}fnt.dat`);
                if (dat !== undefined) fonts.set(name, dat);
            }
            return thps4Profile({ panelstuff, pictures, fonts });
        }
        default:
            return undefined;
    }
}

// Writes a profile's pictures and fonts into the overlay; the number of files.
export function writeHud(overlay: string, profile: HudProfile): number {
    const pictures = path.join(overlay, "images", "PanelSprites");
    const fonts = path.join(overlay, "fonts");
    fs.mkdirSync(pictures, { recursive: true });
    fs.mkdirSync(fonts, { recursive: true });
    for (const [name, data] of profile.pictures) fs.writeFileSync(path.join(pictures, `${name}.img.xbx`), data);
    for (const [name, data] of profile.fonts) fs.writeFileSync(path.join(fonts, `${name}.fnt.xbx`), data);
    return profile.pictures.size + profile.fonts.size;
}

// (round T3COMP) THPS3's fonts for its messages: every font of its Data\Fonts (title, large, small, trick, font2,
// score) into the overlay as fonts\thps3_font_<name>.fnt.xbx - the names the THPS3 converter's messages load and draw
// with (thps3_career_scripts.ts fontName: its PANEL_MESSAGE script loads the font before the message), in career and
// free skate alike. Before, its messages were drawn in THUG2's fonts (title / large -> testtitle, whose L reads as a
// Z: "GOZD"). The count written (0: no install, or no fonts in it).
export const MESSAGE_FONT_PREFIX = "thps3_font_";
export function writeMessageFonts(overlay: string, thps3Install: string | undefined): number {
    if (thps3Install === undefined) return 0;
    const folder = findCaseless(thps3Install, "data", "fonts");
    if (folder === null) return 0;
    const files = fs
        .readdirSync(folder)
        .filter((f) => /\.fnt$/i.test(f))
        .sort();
    if (!files.length) return 0;
    const out = path.join(overlay, "fonts");
    fs.mkdirSync(out, { recursive: true });
    for (const file of files) {
        const name = `${MESSAGE_FONT_PREFIX}${file.replace(/\.fnt$/i, "").toLowerCase()}`;
        fs.writeFileSync(path.join(out, `${name}.fnt.xbx`), nativeFont(fs.readFileSync(path.join(folder, file))));
    }
    return files.length;
}

// (round T3COMP) A font's glyphs: character -> its glyph (its index in the font's rectangles, times 65536, plus its
// baseline), as THPS3 / THPS4's .fnt has them (`native` false) or THUG2's .fnt.xbx (true: nativeFont's output) - with
// the bytes after the map (page, texels, palette, rectangles): the font audit compares a converted font with its source.
export function fontGlyphs(data: Buffer, native: boolean): { glyphs: Map<number, number>; rest: Buffer } {
    const glyphs = new Map<number, number>();
    const count = data.readUInt32LE(native ? 8 : 4);
    const at = native ? 0x14 : 16;
    const size = native ? 6 : 4;
    for (let i = 0; i < count; i++)
        glyphs.set(data.readInt16LE(at + i * size + 2), i * 65536 + data.readUInt16LE(at + i * size));
    return { glyphs, rest: data.subarray(at + count * size) };
}

// (round FONTFIX) A THUG2 .fnt.xbx read back (nativeFont's output, or any of the game's): its page and rectangles.
export function readNativeFont(data: Buffer): Omit<SourceFont, "map"> & { sharp: boolean } {
    const count = data.readUInt32LE(8);
    const page = 0x14 + count * 6;
    const width = data.readUInt16LE(page + 4);
    const pageHeight = data.readUInt16LE(page + 6);
    const texelBytes = (width * pageHeight + 3) & ~3;
    const rectsAt = page + 16 + texelBytes + 0x400 + 4;
    const rects = [];
    for (let i = 0; i < count; i++) {
        const at = rectsAt + i * 8;
        rects.push({
            x: data.readUInt16LE(at),
            y: data.readUInt16LE(at + 2),
            w: data.readUInt16LE(at + 4),
            h: data.readUInt16LE(at + 6),
        });
    }
    return {
        height: data.readUInt32LE(12),
        base: data.readUInt32LE(16),
        width,
        pageHeight,
        texels: data.subarray(page + 16, page + 16 + width * pageHeight),
        palette: data.subarray(page + 16 + texelBytes, page + 16 + texelBytes + 0x400),
        rects,
        sharp: data.readUInt32LE(page + 12) === SHARP_PAGE_MARK,
    };
}

// (round FONTFIX) The texels a filtered glyph can take from outside its rectangle: those of the 1-texel ring round it
// that aren't transparent (0: nothing of a neighbour bleeds in at the glyph's edges).
export function openRing(font: Omit<SourceFont, "map">): number {
    let open = 0;
    const seen = (x: number, y: number): boolean =>
        x >= 0 &&
        y >= 0 &&
        x < font.width &&
        y < font.pageHeight &&
        font.palette[font.texels[y * font.width + x]! * 4 + 3]! > 0;
    for (const r of font.rects) {
        if (!r.w || !r.h) continue;
        for (let y = r.y - 1; y <= r.y + r.h; y++) for (const x of [r.x - 1, r.x + r.w]) if (seen(x, y)) open++;
        for (let x = r.x; x < r.x + r.w; x++) for (const y of [r.y - 1, r.y + r.h]) if (seen(x, y)) open++;
    }
    return open;
}

// (round FONTFIX) A converted font against its source: the glyphs, the texels that differ from the source's in any
// glyph's rectangle (as colours: the palette is the same), and the converted page's openRing.
export function fontAudit(source: Buffer, native: Buffer): { glyphs: number; wrongTexels: number; openRing: number } {
    const from = readSourceFont(source);
    const to = readNativeFont(native);
    let wrong = 0;
    from.rects.forEach((r, i) => {
        const t = to.rects[i]!;
        if (t.w !== r.w || t.h !== r.h) {
            wrong += r.w * r.h;
            return;
        }
        for (let y = 0; y < r.h; y++)
            for (let x = 0; x < r.w; x++) {
                if (r.x + x >= from.width || r.y + y >= from.pageHeight) continue;
                const a = from.texels[(r.y + y) * from.width + r.x + x]!;
                const b = to.texels[(t.y + y) * to.width + t.x + x]!;
                if (from.palette.readUInt32LE(a * 4) !== to.palette.readUInt32LE(b * 4)) wrong++;
            }
    });
    return { glyphs: from.rects.length, wrongTexels: wrong, openRing: openRing(to) };
}

// The profile's scripts as NeverScript: ported_career_hud_<game>_<THUG2 script> for each.
export function hudScripts(profile: HudProfile): string {
    return [...profile.scripts]
        .map(([script, body]) => `script ${hudScriptName(profile.game, script)} {\n${body}\n}\n`)
        .join("");
}

// The career entry's hud={...}: the profile's engine data and the scripts that run in place of THUG2's
// (PortedCareer_HudScript, src/game/skate/career_hud.h).
export function hudEntry(profile: HudProfile): string {
    const scripts = [...profile.scripts.keys()].map((s) => `${s}=${hudScriptName(profile.game, s)}`).join(" ");
    return `${profile.entry.slice(0, -1)} scripts={${scripts}}}`;
}
