// NOT ORIGINAL - a ported career's menu skin from its source game (round UISKATER): the fonts its menus were drawn in
// and the sounds its menus made, read from the user's install of that game and written into the data overlay. The
// engine's new front end (src/frontend/new_frontend_style.h) draws the career's menus with these and voices the
// game's menu cues with these while the career runs; a part the source game hasn't keeps the house's.
//
// Fonts - the source game's own menu fonts, by what its menus drew them with:
//   - THPS3: frontend.qb's text drawers (Create_Front_End_Props `setproperty {type=textdrawer name=<n> values={font=}}`):
//     `title` (every menu's title) is the display face, `main` (the menus' items) the body.
//   - THPS4: gamemenu.qb's make_new_menu draws the menu's title (`text = <menu_title>`) in a font of its own (the
//     display face); make_text_sub_menu_item, every item of a menu, takes `font_face` (default) - the body.
//   Written as fonts\<game>_font_<name>.fnt.xbx (ported_career_hud.ts nativeFont: the same bitmap font in THUG2's form).
//
// Sounds - the source game's menu sound scripts, the ones its menus call for the same moments THUG2's call theirs:
//   - THPS3 (its exe calls them by name): PlaySelectSound (the highlight moving: up and down), PlayAcceptSound (a
//     choice), PlayBackSound (Back) - menusounds.qb.
//   - THPS4: gamemenu.qb's generic_menu_up_or_down_sound (`up` / `down`), generic_menu_pad_choose_sound,
//     generic_menu_pad_back_sound, generic_menu_scroll_sideways_sound - the names THUG2's menus call too - and the
//     sound its dialog boxes come in with (dialogbox.qb animate_dialog_box_in: a screen coming up).
//   Each is the script's `PlaySound <name> vol= pitch=`; its file is the `LoadSound "<path>"` of skater_sfx.qb whose
//   last part is <name> (with that LoadSound's own vol= / pitch=). Written as sounds\<game>\menu\<game>_<name>.snd - a
//   name of its own: the game finds a sound by its file name's checksum, and THUG2 loads several of these names itself
//   (RevertWood, MenuUp...).

import * as fs from "node:fs";
import * as path from "node:path";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { readWav, writeSnd } from "thug2-level-converter-core/level_port/snd.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import { drawerFonts, nativeFont } from "./ported_career_hud.ts";

// The moments a menu makes a sound (the engine's style::Role): the highlight moving up / down, a choice, Back, a
// value changed sideways, a screen coming up.
export const ROLES = ["up", "down", "choose", "back", "sideways", "open"] as const;
export type Role = (typeof ROLES)[number];

export interface SkinSound {
    file: string; // under data\sounds, without its extension: "thps4\menu\thps4_menuselect"
    vol: number; // the play's (percent)
    pitch: number;
    load_vol: number; // the LoadSound's
    load_pitch: number;
    source: string; // the source game's file
}
export interface CareerSkin {
    game: string;
    fonts: { display?: string; body?: string }; // fonts\<name>.fnt.xbx names
    fontFiles: Map<string, Buffer>; // name -> THUG2 .fnt.xbx
    sounds: Partial<Record<Role, SkinSound>>;
    soundFiles: Map<string, Buffer>; // file (as `file`) -> .snd
    report: string[];
}

// --- reading scripts ------------------------------------------------------------------------------------------------

const T_NAME = 0x16;
const T_EQUALS = 0x07;
const T_INT = 0x17;
const T_FLOAT = 0x1a;
const T_STRING = 0x1b;
const T_ARG = 0x2d;

const nameOf = (file: qb.QbFile, value: number): string => file.names.get(value) ?? `#${value.toString(16)}`;
const u32 = (p: Buffer): number => p.readUInt32LE(0);

// The value after `key =` in a statement (a number), or undefined.
function numberAfter(line: qb.Statement, key: number): number | undefined {
    for (let i = 0; i + 2 < line.length; i++) {
        const [t, p] = line[i]!;
        if (t !== T_NAME || u32(p) !== key || line[i + 1]![0] !== T_EQUALS) continue;
        const [vt, vp] = line[i + 2]!;
        if (vt === T_INT) return vp.readInt32LE(0);
        if (vt === T_FLOAT) return vp.readFloatLE(0);
    }
    return undefined;
}

// A script's `PlaySound <name> [vol=] [pitch=]` statements, each with the GotParam name of the `if` it is under (0:
// none): [the guard, the sound's name, vol, pitch].
interface Play {
    guard: number;
    sound: string;
    vol: number;
    pitch: number;
}
export function plays(file: qb.QbFile, script: string): Play[] {
    const out: Play[] = [];
    const playSound = qb.checksum("PlaySound");
    const gotParam = qb.checksum("GotParam");
    const vol = qb.checksum("vol");
    const pitch = qb.checksum("pitch");
    let guard = 0;
    for (const line of file.scripts.get(qb.checksum(script)) ?? []) {
        // (an if: <if> GotParam <name>; its end: <endif>)
        const at = line.findIndex(([t, p]) => t === T_NAME && u32(p) === gotParam);
        if (line[0]?.[0] === 0x25 && at >= 0 && line[at + 1]?.[0] === T_NAME) guard = u32(line[at + 1]![1]);
        if (line.some(([t]) => t === 0x28)) guard = 0;
        const play = line.findIndex(([t, p]) => t === T_NAME && u32(p) === playSound);
        if (play < 0 || line[play + 1]?.[0] !== T_NAME) continue;
        out.push({
            guard,
            sound: nameOf(file, u32(line[play + 1]![1])),
            vol: numberAfter(line, vol) ?? 100,
            pitch: numberAfter(line, pitch) ?? 100,
        });
    }
    return out;
}

// skater_sfx.qb's LoadSound statements (anywhere in the file's scripts): the sound's name (lower case) -> its path and
// the load's vol / pitch.
export function loadSounds(file: qb.QbFile): Map<string, { path: string; vol: number; pitch: number }> {
    const out = new Map<string, { path: string; vol: number; pitch: number }>();
    const loadSound = qb.checksum("LoadSound");
    const vol = qb.checksum("vol");
    const pitch = qb.checksum("pitch");
    for (const statements of file.scripts.values()) {
        for (const line of statements) {
            const at = line.findIndex(([t, p]) => t === T_NAME && u32(p) === loadSound);
            if (at < 0 || line[at + 1]?.[0] !== T_STRING) continue;
            const where = line[at + 1]![1].toString("latin1").replace(/\0+$/, "");
            const name = where.split(/[\\/]/).pop()!.toLowerCase();
            if (!out.has(name))
                out.set(name, {
                    path: where,
                    vol: numberAfter(line, vol) ?? 100,
                    pitch: numberAfter(line, pitch) ?? 100,
                });
        }
    }
    return out;
}

// THPS4's make_new_menu: the font of the element whose text is the menu's title (`font = <x>` then `text =
// <menu_title>`); make_text_sub_menu_item's `font_face = <x>` (its default).
export function thps4MenuFonts(gamemenu: qb.QbFile): { display?: string; body?: string } {
    const fontKey = qb.checksum("font");
    const textKey = qb.checksum("text");
    const title = qb.checksum("menu_title");
    const faceKey = qb.checksum("font_face");
    const out: { display?: string; body?: string } = {};
    const lines = gamemenu.scripts.get(qb.checksum("make_new_menu")) ?? [];
    for (let i = 0; i + 1 < lines.length && out.display === undefined; i++) {
        const [a, b] = [lines[i]!, lines[i + 1]!];
        const isFont = a.length === 3 && a[0]![0] === T_NAME && u32(a[0]![1]) === fontKey && a[2]![0] === T_NAME;
        const isTitle =
            b.length >= 4 &&
            b[0]![0] === T_NAME &&
            u32(b[0]![1]) === textKey &&
            b[2]![0] === T_ARG &&
            b[3]![0] === T_NAME &&
            u32(b[3]![1]) === title;
        if (isFont && isTitle) out.display = nameOf(gamemenu, u32(a[2]![1]));
    }
    for (const line of gamemenu.scripts.get(qb.checksum("make_text_sub_menu_item")) ?? []) {
        for (let i = 0; i + 2 < line.length; i++) {
            const [t, p] = line[i]!;
            if (t === T_NAME && u32(p) === faceKey && line[i + 1]![0] === T_EQUALS && line[i + 2]![0] === T_NAME) {
                out.body = nameOf(gamemenu, u32(line[i + 2]![1]));
                break;
            }
        }
        if (out.body !== undefined) break;
    }
    return out;
}

// --- a game's skin --------------------------------------------------------------------------------------------------

// The roles' sound scripts of a game (a fact of each game, above): the script and, for up / down, the GotParam guard.
interface RoleScript {
    file: string;
    script: string;
    guard?: string;
}
const ROLE_SCRIPTS: Readonly<Record<string, Partial<Record<Role, RoleScript>>>> = {
    THPS3: {
        up: { file: "menusounds.qb", script: "PlaySelectSound" },
        down: { file: "menusounds.qb", script: "PlaySelectSound" },
        choose: { file: "menusounds.qb", script: "PlayAcceptSound" },
        back: { file: "menusounds.qb", script: "PlayBackSound" },
    },
    THPS4: {
        up: { file: "gamemenu.qb", script: "generic_menu_up_or_down_sound", guard: "up" },
        down: { file: "gamemenu.qb", script: "generic_menu_up_or_down_sound", guard: "down" },
        choose: { file: "gamemenu.qb", script: "generic_menu_pad_choose_sound" },
        back: { file: "gamemenu.qb", script: "generic_menu_pad_back_sound" },
        sideways: { file: "gamemenu.qb", script: "generic_menu_scroll_sideways_sound" },
        open: { file: "dialogbox.qb", script: "animate_dialog_box_in" },
    },
};
// Where a game's sound files are under its data folder.
const SOUND_ROOT: Readonly<Record<string, readonly string[]>> = {
    THPS3: ["data", "sounds"],
    THPS4: ["data", "sounds", "Wav"],
};

// The skin of `game` from its install (the folder holding its data folder); undefined for a game without a known menu
// skin or no install. What can't be read is left out (the house's kept) and reported.
export function careerSkin(game: string, install: string | undefined): CareerSkin | undefined {
    const g = game.toUpperCase();
    if (install === undefined || ROLE_SCRIPTS[g] === undefined) return undefined;
    const prefix = g.toLowerCase();
    const skin: CareerSkin = {
        game: g,
        fonts: {},
        fontFiles: new Map(),
        sounds: {},
        soundFiles: new Map(),
        report: [],
    };
    const scripts = new Map<string, qb.QbFile | null>();
    const script = (name: string): qb.QbFile | null => {
        if (!scripts.has(name)) {
            const file = findCaseless(install, "data", "scripts", name);
            let parsed: qb.QbFile | null = null;
            if (file !== null) {
                try {
                    parsed = new qb.QbFile(fs.readFileSync(file), name);
                } catch (e) {
                    skin.report.push(`${g} menu skin: ${name} unreadable (${(e as Error).message})`);
                }
            }
            scripts.set(name, parsed);
        }
        return scripts.get(name)!;
    };

    // Fonts.
    let fontNames: { display?: string | undefined; body?: string | undefined } = {};
    if (g === "THPS3") {
        const frontend = findCaseless(install, "data", "scripts", "frontend.qb");
        if (frontend !== null) {
            const drawers = drawerFonts(fs.readFileSync(frontend));
            fontNames = { display: drawers.get("title"), body: drawers.get("main") };
        }
    } else if (g === "THPS4") {
        const gamemenu = script("gamemenu.qb");
        if (gamemenu !== null) fontNames = thps4MenuFonts(gamemenu);
    }
    for (const face of ["display", "body"] as const) {
        const font = fontNames[face];
        if (font === undefined) {
            skin.report.push(`${g} menu skin: no ${face} font found - the house's`);
            continue;
        }
        const base = font.replace(/\.fnt$/i, "").toLowerCase();
        const file =
            g === "THPS3"
                ? findCaseless(install, "data", "fonts", `${base}.fnt`)
                : findCaseless(install, "data", "fonts", `${base}fnt.dat`);
        if (file === null) {
            skin.report.push(`${g} menu skin: its ${face} font ${font} isn't in data\\fonts - the house's`);
            continue;
        }
        const name = `${prefix}_font_${base}`;
        skin.fontFiles.set(name, nativeFont(fs.readFileSync(file)));
        skin.fonts[face] = name;
    }

    // Sounds.
    const sfx = script("skater_sfx.qb");
    const loads = sfx === null ? new Map() : loadSounds(sfx);
    for (const role of ROLES) {
        const at = ROLE_SCRIPTS[g]![role];
        if (at === undefined) continue;
        const file = script(at.file);
        const guard = at.guard === undefined ? 0 : qb.checksum(at.guard);
        const play = file === null ? undefined : plays(file, at.script).find((p) => p.guard === guard);
        if (play === undefined) {
            skin.report.push(`${g} menu skin: ${at.script} plays nothing for ${role} - the house's`);
            continue;
        }
        const load = loads.get(play.sound.toLowerCase());
        const wav =
            load === undefined
                ? null
                : findCaseless(
                      install,
                      ...SOUND_ROOT[g]!,
                      ...load.path
                          .split(/[\\/]/)
                          .filter(Boolean)
                          .map((p: string, i: number, all: string[]) => (i === all.length - 1 ? `${p}.wav` : p)),
                  );
        if (load === undefined || wav === null) {
            skin.report.push(
                `${g} menu skin: ${role}'s sound ${play.sound} isn't loaded by skater_sfx.qb or has no file - the house's`,
            );
            continue;
        }
        const out = `${prefix}\\menu\\${prefix}_${play.sound.toLowerCase()}`;
        if (!skin.soundFiles.has(out)) {
            try {
                const decoded = readWav(fs.readFileSync(wav), wav);
                skin.soundFiles.set(out, writeSnd(decoded.samples, decoded.rate, decoded.looping));
            } catch (e) {
                skin.report.push(
                    `${g} menu skin: ${wav} unreadable (${(e as Error).message}) - the house's for ${role}`,
                );
                continue;
            }
        }
        skin.sounds[role] = {
            file: out,
            vol: play.vol,
            pitch: play.pitch,
            load_vol: load.vol,
            load_pitch: load.pitch,
            source: path.relative(install, wav),
        };
    }
    return skin;
}

// The skin's files into the overlay; the number written.
export function writeSkin(overlay: string, skin: CareerSkin): number {
    const fonts = path.join(overlay, "fonts");
    fs.mkdirSync(fonts, { recursive: true });
    for (const [name, data] of skin.fontFiles) fs.writeFileSync(path.join(fonts, `${name}.fnt.xbx`), data);
    for (const [file, data] of skin.soundFiles) {
        const out = path.join(overlay, "sounds", ...file.split("\\")) + ".snd";
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, data);
    }
    return skin.fontFiles.size + skin.soundFiles.size;
}

const quoted = (s: string): string => `"${s.replace(/\\/g, "\\\\")}"`;
const num = (n: number): string => (Number.isInteger(n) ? String(n) : String(Number(n.toPrecision(7))));

// The career entry's parts (Levels.qb's ported_careers): skin_fonts={display="fonts\..." body=...} and
// menu_sounds={<role>={file=... vol= pitch= load_vol= load_pitch=} ...} - the engine's style reads them.
export function skinEntry(skin: CareerSkin): string {
    const parts: string[] = [];
    const fonts = (["display", "body"] as const)
        .filter((f) => skin.fonts[f] !== undefined)
        .map((f) => `${f}=${quoted(`fonts\\${skin.fonts[f]!}.fnt.xbx`)}`);
    if (fonts.length) parts.push(` skin_fonts={${fonts.join(" ")}}`);
    const sounds = ROLES.filter((r) => skin.sounds[r] !== undefined).map((r) => {
        const s = skin.sounds[r]!;
        return `${r}={file=${quoted(s.file)} vol=${num(s.vol)} pitch=${num(s.pitch)} load_vol=${num(s.load_vol)} load_pitch=${num(s.load_pitch)}}`;
    });
    if (sounds.length) parts.push(` menu_sounds={${sounds.join(" ")}}`);
    return parts.join("");
}
