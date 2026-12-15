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
//   - (round B19FIX) A choice refused - what THUG2's menus voice with generic_menu_buzzer_sound: THPS3's exe plays it
//     itself, not a script (ROLE_EXE_SOUNDS): the deck menu's locked deck chosen (THPS3.exe 0x00447970, `PlaySound
//     bodysmackA` at 100 / 100, pitch 100). THPS4 has no such sound (no buzzer in gamemenu.qb): the house's.
//   Each is the script's `PlaySound <name> vol= pitch=`; its file is the `LoadSound "<path>"` of skater_sfx.qb whose
//   last part is <name> (with that LoadSound's own vol= / pitch=). Written as sounds\<game>\menu\<game>_<name>.snd - a
//   name of its own: the game finds a sound by its file name's checksum, and THUG2 loads several of these names itself
//   (RevertWood, MenuUp...).

import * as fs from "node:fs";
import * as path from "node:path";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { readWav, writeSnd } from "thug2-level-converter-core/level_port/snd.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import { writeImg32 } from "../thaw_bmx/meter.ts";
import { levelSelectPanel } from "./career_menu.ts";
import { drawerFontScale, drawerFonts, drawersOf, nativeFont, readPngBgra } from "./ported_career_hud.ts";

// The moments a menu makes a sound (the engine's style::Role): the highlight moving up / down, a choice, Back, a
// value changed sideways, a screen coming up, a choice refused, (round T4GOALS3, port decision D-98) a level's pause
// menu coming up.
export const ROLES = ["up", "down", "choose", "back", "sideways", "open", "refuse", "pause_open"] as const;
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
    // (round FONT2) the largest scale the game's menus drew each font with, and its screen's height in the units they
    // are placed in: the engine draws a font no bigger than that (new_frontend_draw_text.cpp)
    fontScales: { display?: number; body?: number };
    screenLines?: number;
    fontFiles: Map<string, Buffer>; // name -> THUG2 .fnt.xbx
    sounds: Partial<Record<Role, SkinSound>>;
    // (round CASSETTE) the sounds its exe's level select of 3D models plays itself (LEVEL_SELECT_EXE_SOUNDS), by role
    levelSelectSounds?: Partial<Record<LevelSelectRole, SkinSound>>;
    soundFiles: Map<string, Buffer>; // file (as `file`) -> .snd
    // (round CASSETTE2, port decision D-95b) its level select of 3D models' panel in its game's look (career_menu.ts
    // levelSelectPanel): the heading's and lines' fonts (fonts\ names), scales, colours and shadows; the best medal's
    // pictures (images\ names) and colours; the stat points' pip picture and spacing - the pictures in pictureFiles
    levelSelectPanel?: {
        heading: SkinText;
        line: SkinText;
        medals: { picture: string; rgba: number[] }[];
        pip: string;
        pipSpacing: number;
        pipLit: number[]; // (round CASSETTE3) r g b a of a point got / not got (career_menu.ts pipColours)
        pipUnlit: number[];
    };
    pictureFiles: Map<string, Buffer>; // images\<name>.img.xbx
    report: string[];
}
export interface SkinText {
    font: string;
    scale: number;
    rgba: number[];
    shadow: [number, number];
}

// --- reading scripts ------------------------------------------------------------------------------------------------

const T_NAME = 0x16;
const T_EQUALS = 0x07;
const T_INT = 0x17;
const T_FLOAT = 0x1a;
const T_STRING = 0x1b;
const T_ARG = 0x2d;
const T_STRUCT_END = 0x04;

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
// <menu_title>`) and that element's `scale = <n>` (round FONT2); make_text_sub_menu_item's `font_face = <x>` and
// `scale = <n>` (its defaults).
export interface MenuFonts {
    display?: string;
    body?: string;
    displayScale?: number;
    bodyScale?: number;
}
export function thps4MenuFonts(gamemenu: qb.QbFile): MenuFonts {
    const fontKey = qb.checksum("font");
    const textKey = qb.checksum("text");
    const title = qb.checksum("menu_title");
    const faceKey = qb.checksum("font_face");
    const scaleKey = qb.checksum("scale");
    const out: MenuFonts = {};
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
        if (!isFont || !isTitle) continue;
        out.display = nameOf(gamemenu, u32(a[2]![1]));
        // (the element's own scale: a later line of it, before its struct ends)
        for (let j = i + 2; j < lines.length && !lines[j]!.some(([t]) => t === T_STRUCT_END); j++) {
            const scale = numberAfter(lines[j]!, scaleKey);
            if (scale !== undefined) {
                out.displayScale = scale;
                break;
            }
        }
    }
    for (const line of gamemenu.scripts.get(qb.checksum("make_text_sub_menu_item")) ?? []) {
        for (let i = 0; i + 2 < line.length; i++) {
            const [t, p] = line[i]!;
            if (t === T_NAME && u32(p) === faceKey && line[i + 1]![0] === T_EQUALS && line[i + 2]![0] === T_NAME) {
                out.body = nameOf(gamemenu, u32(line[i + 2]![1]));
                break;
            }
        }
        const scale = out.bodyScale ?? numberAfter(line, scaleKey);
        if (scale !== undefined) out.bodyScale = scale;
        if (out.body !== undefined && out.bodyScale !== undefined) break;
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
        // (round T4GOALS3: its create_pause_menu's `if not GotParam no_sound` play - MenuBack, vol 50)
        pause_open: { file: "gamemenu.qb", script: "create_pause_menu", guard: "no_sound" },
    },
};
// The roles a game's exe voices itself (no script plays them): the sound's name - loaded by skater_sfx.qb as the
// scripts' are - and the play's volume and pitch, with the address that plays it.
interface RoleExeSound {
    sound: string;
    vol: number;
    pitch: number;
    at: string;
}
const ROLE_EXE_SOUNDS: Readonly<Record<string, Partial<Record<Role, RoleExeSound>>>> = {
    THPS3: { refuse: { sound: "bodysmackA", vol: 100, pitch: 100, at: "THPS3.exe 0x00447970" } },
};
// (round CASSETTE) The sounds THPS3.exe's cassette menu (Front::CassetteMenu, 0x00444180) plays itself, each at 100 / 100,
// pitch 100: a move of the selection video13 (0x989CA707, its last play stopped first), a locked level chosen GUI_buzzer01
// (0x37DCE0FE), a level chosen OllieMetalFuture (0x1424F7F7), Back RevertWood (0x1CEDD146). Their files are the
// LoadSound of any of the game's scripts whose last part is the name (skater_sfx.qb's first; the shop's own,
// jku_scripts.qb SkateShop_Startup, for video13 and GUI_buzzer01), written as the roles' sounds are.
export const LEVEL_SELECT_ROLES = ["move_sound", "refuse_sound", "choose_sound", "back_sound"] as const;
export type LevelSelectRole = (typeof LEVEL_SELECT_ROLES)[number];
const LEVEL_SELECT_EXE_SOUNDS: Readonly<Record<string, Partial<Record<LevelSelectRole, RoleExeSound>>>> = {
    THPS3: {
        move_sound: { sound: "video13", vol: 100, pitch: 100, at: "THPS3.exe 0x004446F4" },
        refuse_sound: { sound: "GUI_buzzer01", vol: 100, pitch: 100, at: "THPS3.exe 0x00444C1A" },
        choose_sound: { sound: "OllieMetalFuture", vol: 100, pitch: 100, at: "THPS3.exe 0x00444C3C" },
        back_sound: { sound: "RevertWood", vol: 100, pitch: 100, at: "THPS3.exe 0x00444D3D" },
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
        fontScales: {},
        fontFiles: new Map(),
        sounds: {},
        soundFiles: new Map(),
        pictureFiles: new Map(),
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
    // (round FONT2: the scale each was drawn at, and the screen it was placed on - THPS3's 640x480: its HUD and menus
    // are laid out in it, Panel_Positions / Trick_Text_Properties; THPS4's 640x448, the screen elements THUG2 kept)
    let fontNames: { display?: string | undefined; body?: string | undefined } = {};
    let scales: { display?: number | undefined; body?: number | undefined } = {};
    if (g === "THPS3") {
        const frontend = findCaseless(install, "data", "scripts", "frontend.qb");
        if (frontend !== null) {
            const data = fs.readFileSync(frontend);
            const drawers = drawerFonts(data);
            fontNames = { display: drawers.get("title"), body: drawers.get("main") };
            const scaleOf = (font: string | undefined) =>
                font === undefined ? undefined : drawerFontScale(data, font);
            scales = { display: scaleOf(fontNames.display), body: scaleOf(fontNames.body) };
        }
        skin.screenLines = 480;
    } else if (g === "THPS4") {
        const gamemenu = script("gamemenu.qb");
        if (gamemenu !== null) {
            const menu = thps4MenuFonts(gamemenu);
            fontNames = { display: menu.display, body: menu.body };
            scales = { display: menu.displayScale, body: menu.bodyScale };
        }
        skin.screenLines = 448;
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
        const scale = scales[face];
        if (scale !== undefined) skin.fontScales[face] = scale;
        else skin.report.push(`${g} menu skin: no scale found for its ${face} font ${font} - drawn at every size`);
    }

    // Sounds.
    const sfx = script("skater_sfx.qb");
    const loads = sfx === null ? new Map() : loadSounds(sfx);
    for (const role of ROLES) {
        const at = ROLE_SCRIPTS[g]![role];
        const exe = ROLE_EXE_SOUNDS[g]?.[role];
        let play: { sound: string; vol: number; pitch: number } | undefined;
        if (at !== undefined) {
            const file = script(at.file);
            const guard = at.guard === undefined ? 0 : qb.checksum(at.guard);
            play = file === null ? undefined : plays(file, at.script).find((p) => p.guard === guard);
            if (play === undefined) {
                skin.report.push(`${g} menu skin: ${at.script} plays nothing for ${role} - the house's`);
                continue;
            }
        } else if (exe !== undefined) {
            play = { sound: exe.sound, vol: exe.vol, pitch: exe.pitch };
        } else continue;
        const sound = skinSoundFile(skin, install, g, prefix, loads, play, role);
        if (sound !== undefined) skin.sounds[role] = sound;
    }
    // (round CASSETTE) its level select's own sounds: any script's LoadSound of the name, skater_sfx.qb's first
    const exeSounds = LEVEL_SELECT_EXE_SOUNDS[g];
    if (exeSounds !== undefined) {
        const all = new Map(loads);
        const missing = () => Object.values(exeSounds).some((e) => !all.has(e.sound.toLowerCase()));
        const folder = findCaseless(install, "data", "scripts");
        for (const f of folder === null ? [] : fs.readdirSync(folder).sort()) {
            if (!missing()) break;
            if (!f.toLowerCase().endsWith(".qb")) continue;
            let parsed: qb.QbFile;
            try {
                parsed = new qb.QbFile(fs.readFileSync(path.join(folder!, f)), f);
            } catch {
                continue; // (a file our reader can't read holds none of them: reported if one stays missing)
            }
            for (const [k, v] of loadSounds(parsed)) if (!all.has(k)) all.set(k, v);
        }
        const levelSelect: Partial<Record<LevelSelectRole, SkinSound>> = {};
        for (const role of LEVEL_SELECT_ROLES) {
            const exe = exeSounds[role];
            if (exe === undefined) continue;
            const sound = skinSoundFile(skin, install, g, prefix, all, exe, role);
            if (sound !== undefined) levelSelect[role] = sound;
        }
        skin.levelSelectSounds = levelSelect;
    }
    levelSelectPanelOf(skin, install, prefix);
    return skin;
}

// (round CASSETTE2) The skin's level select panel (CareerSkin levelSelectPanel): its drawers' fonts written as the skin's
// are (fonts\<game>_font_<name>), its pictures - data\images\PanelSprites\<name>.png - as images\PanelSprites\
// <game>_<name>. Left out (reported) when a part can't be read.
function levelSelectPanelOf(skin: CareerSkin, install: string, prefix: string): void {
    const scripts = findCaseless(install, "data", "scripts");
    const panel = scripts === null ? undefined : levelSelectPanel(skin.game, scripts);
    if (panel === undefined) return;
    const frontend = findCaseless(install, "data", "scripts", "frontend.qb");
    const drawers = frontend === null ? new Map() : drawersOf(fs.readFileSync(frontend));
    const text = (drawer: string): SkinText | undefined => {
        const d = drawers.get(qb.checksum(drawer));
        const base = d?.font.replace(/\.fnt$/i, "").toLowerCase();
        const file = base === undefined ? null : findCaseless(install, "data", "fonts", `${base}.fnt`);
        if (d === undefined || file === null) {
            skin.report.push(
                `${skin.game} level select panel: its drawer ${drawer}'s font isn't there - the skin's faces`,
            );
            return undefined;
        }
        const name = `${prefix}_font_${base}`;
        if (!skin.fontFiles.has(name)) skin.fontFiles.set(name, nativeFont(fs.readFileSync(file)));
        return { font: `fonts\\${name}.fnt.xbx`, scale: d.scale, rgba: d.rgba, shadow: d.shadow };
    };
    const picture = (name: string): string | undefined => {
        const file = findCaseless(install, "data", "images", "PanelSprites", `${name}.png`);
        if (file === null) {
            skin.report.push(`${skin.game} level select panel: no PanelSprites\\${name}.png`);
            return undefined;
        }
        const out = `PanelSprites\\${prefix}_${name.toLowerCase()}`;
        skin.pictureFiles.set(out, writeImg32(readPngBgra(fs.readFileSync(file))));
        return out;
    };
    const heading = text(panel.heading);
    const line = text(panel.drawer);
    if (heading === undefined || line === undefined) return;
    const medals = panel.medals.flatMap((m) => {
        const p = picture(m.picture);
        return p === undefined ? [] : [{ picture: p, rgba: m.rgba }];
    });
    skin.levelSelectPanel = {
        heading,
        line,
        medals,
        pip: picture(panel.pip) ?? "",
        pipSpacing: panel.pipSpacing,
        pipLit: panel.pipLit,
        pipUnlit: panel.pipUnlit,
    };
}

// A sound of the skin: its LoadSound's file (`loads`, by name) made a .snd of its own name - sounds\<game>\menu\
// <game>_<name> -, undefined (reported) when it has no file or can't be read.
function skinSoundFile(
    skin: CareerSkin,
    install: string,
    g: string,
    prefix: string,
    loads: ReadonlyMap<string, { path: string; vol: number; pitch: number }>,
    play: { sound: string; vol: number; pitch: number },
    role: string,
): SkinSound | undefined {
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
            `${g} menu skin: ${role}'s sound ${play.sound} isn't loaded by its scripts or has no file - the house's`,
        );
        return undefined;
    }
    const out = `${prefix}\\menu\\${prefix}_${play.sound.toLowerCase()}`;
    if (!skin.soundFiles.has(out)) {
        try {
            const decoded = readWav(fs.readFileSync(wav), wav);
            skin.soundFiles.set(out, writeSnd(decoded.samples, decoded.rate, decoded.looping));
        } catch (e) {
            skin.report.push(`${g} menu skin: ${wav} unreadable (${(e as Error).message}) - the house's for ${role}`);
            return undefined;
        }
    }
    return {
        file: out,
        vol: play.vol,
        pitch: play.pitch,
        load_vol: load.vol,
        load_pitch: load.pitch,
        source: path.relative(install, wav),
    };
}

// (round CASSETTE2) The level select's panel as the career entry's level_models takes it: ` panel={heading={font= scale=
// rgba=[] shadow=[]} line={...} medals=[{picture= rgba=[]}...] pip= pip_spacing= pip_lit=[] pip_unlit=[]}` ("" without
// one).
export function levelSelectPanelEntry(skin: CareerSkin | undefined): string {
    const panel = skin?.levelSelectPanel;
    if (panel === undefined) return "";
    const list = (ns: readonly number[]): string => `[${ns.map(num).join(" ")}]`;
    const text = (t: SkinText): string =>
        `{font=${quoted(t.font)} scale=${num(t.scale)} rgba=${list(t.rgba)} shadow=${list(t.shadow)}}`;
    const medals = panel.medals.map((m) => `{picture=${quoted(m.picture)} rgba=${list(m.rgba)}}`).join(" ");
    return (
        ` panel={heading=${text(panel.heading)} line=${text(panel.line)} medals=[${medals}]` +
        ` pip=${quoted(panel.pip)} pip_spacing=${num(panel.pipSpacing)}` +
        ` pip_lit=${list(panel.pipLit)} pip_unlit=${list(panel.pipUnlit)}}`
    );
}

// (round CASSETTE) The level select's sounds as the career entry's level_models takes them: ` <role>={file=... load_vol=
// load_pitch=}` each.
export function levelSelectSoundsEntry(skin: CareerSkin | undefined): string {
    const sounds = skin?.levelSelectSounds ?? {};
    return LEVEL_SELECT_ROLES.filter((r) => sounds[r] !== undefined)
        .map((r) => {
            const s = sounds[r]!;
            return ` ${r}={file=${quoted(s.file)} load_vol=${num(s.load_vol)} load_pitch=${num(s.load_pitch)}}`;
        })
        .join("");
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
    for (const [name, data] of skin.pictureFiles) {
        const out = path.join(overlay, "images", ...name.split("\\")) + ".img.xbx";
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, data);
    }
    return skin.fontFiles.size + skin.soundFiles.size + skin.pictureFiles.size;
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
    // (round FONT2) the largest scale its game drew each with, and the height of the screen it was placed on
    for (const f of ["display", "body"] as const)
        if (skin.fonts[f] !== undefined && skin.fontScales[f] !== undefined)
            fonts.push(`${f}_scale=${num(skin.fontScales[f]!)}`);
    if (fonts.length && skin.screenLines !== undefined) fonts.push(`screen_lines=${skin.screenLines}`);
    if (fonts.length) parts.push(` skin_fonts={${fonts.join(" ")}}`);
    const sounds = ROLES.filter((r) => skin.sounds[r] !== undefined).map((r) => {
        const s = skin.sounds[r]!;
        return `${r}={file=${quoted(s.file)} vol=${num(s.vol)} pitch=${num(s.pitch)} load_vol=${num(s.load_vol)} load_pitch=${num(s.load_pitch)}}`;
    });
    if (sounds.length) parts.push(` menu_sounds={${sounds.join(" ")}}`);
    return parts.join("");
}
