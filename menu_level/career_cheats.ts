// NOT ORIGINAL - (round T3CHEATS) a ported career's own cheats, as its source game had them: THPS3's code cheats and its
// pause menu's Cheats.
//
// THPS3 (its staged scripts - facts of their data; the engine's src/game/skate/career_cheats.h):
//   - the codes: Options' Cheats (optionsmenu.qb options_main_menu: the row whose link is cheat_keyboard_control) opens a
//     keyboard (create_cheat_keyboard: title_string, max_chars, hide_password) whose code end_cheat gives to
//     TryCheatString (THPS3.exe 0x004251A0): its two numbers looked up in cheats.qb's Cheat_Array {c1 c2 CheatScript};
//     each found runs cheat_playsound_good and its CheatScript, none found cheat_playsound_bad (the names are the exe's
//     strings, 0x005B738C / 0x005B7378). The port: the career's menu gets the row (career_menu.ts THPS3_OPTION_LINKS -
//     action `cheats`), its keyboard THUG2's on-screen one with THPS3's title and length, the code
//     PortedCareer_TryCheatString, the scripts translated below;
//   - the cheat scripts (every script the codes and the two sounds run, and those they call - cheats.qb), statement by
//     statement (STATEMENTS): the career's own writes - SetGlobalFlag / UnSetGlobalFlag / GetGlobalFlag the career's flag
//     (the save import's flag of the constant's bit - a level's unlock flag its open flag -, else the flag's own name:
//     thps3_career_scripts.ts FLAG_COMMANDS' rule), CareerStartLevel / SetGoal / SetFlag / GetFlag the career's level
//     bits (the engine maps them through the save import's goal_bits / level_flag_bits); AwardStatPoint, printf, change,
//     PlaySound (its sound loaded first - the source's own LoadSound path, under the converted sounds' folder) THUG2's;
//     the Doom Guy panel (do_doomguy_stuff: messages shown until the button, then the next - PANEL) as the front end's
//     dialogs, page by page, with every line of its text; a statement refreshing THPS3's movies screen (MOVIES) a
//     printf - the career's movies screen (career_movies.ts) reads the flags as it opens;
//   - the pause menu's Cheats (game.qb RefreshGameMenu / Refresh_EndofRunMenu: shown once CHEAT_UNLOCKED_1 - outside a
//     network game): cheats.qb cheat_menu_create's title, cheat_menu_refresh's rows (Cheat_menu_refresh_line's cheat,
//     unlocked flag) with Cheat_menu_maybe's texts (each cheat's On / Off text, " - Cheat Locked - "): a row toggles its
//     cheat's flag once its unlocked flag is got (ToggleCheatMenuLine);
//   - the cheats' names (cheats.qb CHEAT_SNOWBOARD = CHEAT_ON_1...): the career's flags its game's effects read
//     (THPS3.exe pushes each name's checksum and asks its flag - 0x004B5310); the engine reads the career's flag for the
//     ones whose effect is in the port (CHEAT_EFFECTS), off for the others (never THUG2's cheat of the same name).

import * as fs from "node:fs";
import * as path from "node:path";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { scopedGlobalName } from "thug2-level-converter-core/level_port/script_port.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import { FLAG_COMMANDS } from "thug2-thps3-level-converter/thps3_levels/thps3_career_scripts.ts";

// THPS3's cheats' names whose effect the port has, as THPS3.exe had it (each the effect's reads in THPS3.exe and the
// port's code that does the same). (Round T3CHEATS2: all of its pause menu's cheats.)
export const CHEAT_EFFECTS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
    THPS3: {
        CHEAT_ALWAYS_SPECIAL:
            "0x004A87DB: the special meter full each frame (the skater's always-special or the flag) - skater_score.cpp",
        CHEAT_PERFECT_RAIL:
            "0x004A4C6B / 0x004A5B82: a grind's and a lip's balance held (lean and its speed 0) - core_rail.cpp, core_states.cpp",
        CHEAT_STATS_13: "0x0049F3F2: every stat 15 (+3 with the score's bonus) - rider.cpp",
        CHEAT_PERFECT_MANUAL: "0x004A2299: a manual's balance held - core_ground.cpp perfect_cheat",
        CHEAT_MOON: "0x004A2646: gravity times Moon_gravity - core_physics_moves.cpp",
        CHEAT_MATRIX: "0x004A8A4A: the skater's air frames times Matrix_speed - career_physics.cpp cheat_frame_length",
        CHEAT_SIM: "0x004A8A80: the skater's frames times Sim_speed - career_physics.cpp cheat_frame_length",
        // (round T3CHEATS2 - career_physics.h SourceCheat)
        CHEAT_SNOWBOARD:
            "0x0049C130 / 0x0049D740 / 0x0049E5E0 / 0x004AEAE0: the turn times Snowboard_turn_multiplier, the velocity drawn to the facing by SnowBoard_Friction, turned round above 500, YawBetween false - core_physics_turning.cpp, core_physics_moves.cpp, matrix_queries.cpp",
        CHEAT_GIANT:
            "0x004A7930: the skater drawn twice its size - adjust_physics_component.cpp, model_component_init.cpp",
        CHEAT_KID:
            "0x004A7930: the skater drawn 0.3 times its size - adjust_physics_component.cpp, model_component_init.cpp",
        CHEAT_FIRST_PERSON:
            "0x004A7CF0: the camera at the skater's head (up 72, forward 24) - skater_camera_update.cpp",
    },
};

// (round T3CHEATS) The globals a game's own code read to lift its locks - the career entry's unlock_globals (the
// engine's career_cas_file.cpp all_skaters_unlocked / all_decks_unlocked). A game not listed read none: its locks are
// only its flags (THPS4's skater select and decks never read such a global).
export const UNLOCK_GLOBALS: Readonly<Record<string, Readonly<{ skaters?: string; decks?: string }>>> = {
    // THPS3.exe 0x0041FE30 (the skater select's next skater) / 0x004B6720 (a Create-a-Skater option's unlockflag):
    // AllSkatersUnlocked; 0x004474F0 (the deck menu's lock): AllDecksUnlocked
    THPS3: { skaters: "AllSkatersUnlocked", decks: "AllDecksUnlocked" },
};
export function unlockGlobalsText(game: string): string {
    const g = UNLOCK_GLOBALS[game.toUpperCase()];
    if (g === undefined) return "";
    const parts = [
        g.skaters !== undefined ? `skaters=${g.skaters}` : "",
        g.decks !== undefined ? `decks=${g.decks}` : "",
    ];
    return ` unlock_globals={${parts.filter((s) => s !== "").join(" ")}}`;
}

// THPS3.exe's names (TryCheatString's strings) and its scripts' (optionsmenu.qb, cheats.qb, game.qb).
const CHEATS_QB = "cheats.qb";
const OPTIONS_QB = "optionsmenu.qb";
const CODE_ARRAY = "Cheat_Array";
const SOUND_GOOD = "cheat_playsound_good";
const SOUND_BAD = "cheat_playsound_bad";
const KEYBOARD_SCRIPT = "create_cheat_keyboard";
const MENU_CREATE = "cheat_menu_create";
const MENU_REFRESH = "cheat_menu_refresh";
const MENU_LINE = "Cheat_menu_refresh_line";
const MENU_MAYBE = "Cheat_menu_maybe";
const MENU_SHOWN_FLAG = "CHEAT_UNLOCKED_1"; // (game.qb RefreshGameMenu: `if GetGlobalFlag flag=CHEAT_UNLOCKED_1`)
const MOVIES = new Set(["movies_menu_create", "maketextmenuelementstatic"].map((s) => s.toLowerCase()));
const PANEL_WAIT = "WaitForControllerPressedX";

export interface CheatRow {
    cheat: string; // its flag (CHEAT_ON_<n>)
    unlocked: string; // the flag that unlocks it (CHEAT_UNLOCKED_<n>)
    name: string; // its name (CHEAT_SNOWBOARD...)
    on: string;
    off: string;
}
export interface CareerCheats {
    entry: string; // the career entry's ` cheats={...}`
    ns: string; // the scripts
    report: string[];
    unported: string[]; // statements the port has no screen for (reported; the questions)
}

type Tok = [number, Buffer];
const u32 = (p: Buffer): number => p.readUInt32LE(0);
const str = (p: Buffer): string => p.subarray(0, Math.max(0, p.length - 1)).toString("latin1");
const q = (s: string): string => `"${s.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;

// A statement's arguments: key=value pairs (the value a name, number or string) and bare values, in order.
interface Arg {
    key?: number;
    name?: number;
    int?: number;
    text?: string;
}
function argsOf(toks: readonly Tok[], from: number, lenient = false): Arg[] {
    const out: Arg[] = [];
    const value = (t: Tok): Arg =>
        t[0] === 0x16 ? { name: u32(t[1]) } : t[0] === 0x17 ? { int: t[1].readInt32LE(0) } : { text: str(t[1]) };
    for (let i = from; i < toks.length; i++) {
        const t = toks[i]!;
        if (t[0] === 0x16 && toks[i + 1]?.[0] === 0x07 && toks[i + 2] !== undefined) {
            out.push({ key: u32(t[1]), ...value(toks[i + 2]!) });
            i += 2;
        } else if (t[0] === 0x16 || t[0] === 0x17 || t[0] === 0x1b || t[0] === 0x1c) out.push(value(t));
        else if (!lenient) throw new Error(`a token 0x${t[0].toString(16)} the cheats' translation doesn't read`);
    }
    return out;
}
const argOf = (args: readonly Arg[], key: string): Arg | undefined => args.find((a) => a.key === qb.checksum(key));

export interface Sources {
    files: Map<string, qb.QbFile>; // by lower-case file name
    names: Map<number, string>;
    ints: Map<number, number>; // integer constants
    aliases: Map<number, number>; // a global whose value is another's name (CHEAT_SNOWBOARD = CHEAT_ON_1)
    globals: Map<number, qb.QbValue>;
}
export function readSources(folder: string): Sources {
    const s: Sources = { files: new Map(), names: new Map(), ints: new Map(), aliases: new Map(), globals: new Map() };
    for (const n of fs.readdirSync(folder).filter((f) => f.toLowerCase().endsWith(".qb"))) {
        let file: qb.QbFile;
        try {
            file = new qb.QbFile(fs.readFileSync(path.join(folder, n)), n);
        } catch {
            continue;
        }
        s.files.set(n.toLowerCase(), file);
        for (const [k, v] of file.names) s.names.set(k, v);
        for (const [k, v] of file.globals) {
            s.globals.set(k.value, v);
            if (typeof v === "number") s.ints.set(k.value, v);
            else if (v instanceof qb.Name) s.aliases.set(k.value, v.value);
        }
    }
    return s;
}

// (round T3CHEATS4) A source game's script state is the career's own: a global its scripts `change` (cheats.qb's
// give_neversoft_skaters, select_shift) is read and written in the career's translated scripts under the career's name
// for it, `<career>_global_<name>` - never THUG2's global of the same name (THUG2's own start-up turns its
// give_neversoft_skaters on in a debug build: the career's Neversoft names were open without the weeatdirt code). Declared
// with the source's value (careerCheats). The pipeline's translations of a career's scripts (the cheats, the Create-a-
// Skater name check - career_cas_thps3_neversoft.ts) use it.
// (round CAREERGLOBALS: core's scopedGlobalName - the translator gives the scripts' reads the same copy)
export const careerGlobal = scopedGlobalName;
// The globals the source's scripts `change` (`change <name>=...` in any script of any file), by checksum.
export function changedGlobals(src: Sources): Set<number> {
    const out = new Set<number>();
    const change = qb.checksum("change");
    for (const f of src.files.values())
        for (const statements of f.scripts.values())
            for (const line of statements)
                for (let i = 0; i + 2 < line.length; i++)
                    if (
                        line[i]![0] === 0x16 &&
                        u32(line[i]![1]) === change &&
                        line[i + 1]![0] === 0x16 &&
                        line[i + 2]![0] === 0x07
                    )
                        out.add(u32(line[i + 1]![1]));
    return out;
}

export interface Translation {
    prefix: string; // the career's scripts' prefix (thps3_cheat_)
    global: (name: number) => string; // a global's name in the career's scripts (careerGlobal for the changed ones)
    flagName: (constant: number) => string; // a global flag constant's career flag
    soundPath: (sound: number) => string | undefined; // a sound's LoadSound path in the port (none: not converted)
    // (round GLOBALSFX3) the name a sound is played by: its game's own under the name of its own where THUG2 loads a
    // sound of the name at start-up (career_sounds.ts)
    soundName: (sound: number) => string;
}

// The scripts a set of roots runs, closed over the calls of scripts the file defines.
function reach(file: qb.QbFile, roots: readonly number[]): number[] {
    const out: number[] = [];
    const todo = [...roots];
    while (todo.length) {
        const s = todo.pop()!;
        if (out.includes(s) || !file.scripts.has(s)) continue;
        out.push(s);
        for (const line of file.scripts.get(s)!) {
            // (a spawned script is the panel's - panelScript)
            if (line[0]?.[0] === 0x16 && u32(line[0][1]) === qb.checksum("spawnscript")) continue;
            for (let i = 0; i < line.length; i++)
                if (line[i]![0] === 0x16 && file.scripts.has(u32(line[i]![1]))) todo.push(u32(line[i]![1]));
        }
    }
    return out;
}

// One translated script (NeverScript lines) - or the panel's.
function translateScript(
    file: qb.QbFile,
    script: number,
    src: Sources,
    tr: Translation,
    unported: string[],
    panels: Set<number>,
): string {
    const nameOf = (v: number): string => src.names.get(v) ?? `#"${v.toString(16).padStart(8, "0")}"`;
    const constant = (a: Arg | undefined, what: string): number => {
        if (a?.int !== undefined) return a.int;
        const v = a?.name !== undefined ? src.ints.get(a.name) : undefined;
        if (v === undefined) throw new Error(`${nameOf(script)}: ${what} isn't a constant of the scripts`);
        return v;
    };
    const own = (v: number): string => (file.scripts.has(v) ? `${tr.prefix}${nameOf(v)}` : nameOf(v));
    const lines: string[] = [];
    let depth = 1;
    const pad = (): string => "    ".repeat(depth);
    const statement = (toks: readonly Tok[]): string | null => {
        const cmd = toks[0]!;
        if (cmd[0] !== 0x16) throw new Error(`${nameOf(script)}: a statement starting 0x${cmd[0].toString(16)}`);
        const c = u32(cmd[1]);
        const n = nameOf(c);
        const args = argsOf(toks, 1);
        const flagCmd =
            FLAG_COMMANDS.get(n) ?? [...FLAG_COMMANDS].find(([k]) => k.toLowerCase() === n.toLowerCase())?.[1];
        if (flagCmd !== undefined) return `${flagCmd} flag=${tr.flagName(constant(argOf(args, "flag"), "flag"))}`;
        switch (n.toLowerCase()) {
            case "careerstartlevel":
                return `PortedCareer_CareerStartLevel level=${constant(argOf(args, "level"), "level")}`;
            case "setgoal":
                return `PortedCareer_SetGoalBit goal=${constant(argOf(args, "goal"), "goal")}`;
            case "setflag":
                return `PortedCareer_SetLevelFlagBit flag=${constant(argOf(args, "flag"), "flag")}`;
            case "getflag":
                return `PortedCareer_GetLevelFlagBit flag=${constant(argOf(args, "flag"), "flag")}`;
            case "awardstatpoint":
                return "AwardStatPoint";
            case "printf":
                return `printf ${q(args[0]?.text ?? "")}`;
            case "change": {
                const a = args[0];
                if (a?.key === undefined || a.int === undefined)
                    throw new Error(`${nameOf(script)}: change of no number`);
                return `change ${tr.global(a.key)}=${a.int}`;
            }
            case "playsound": {
                const sound = args[0]?.name;
                const at = sound === undefined ? undefined : tr.soundPath(sound);
                if (sound === undefined || at === undefined) {
                    unported.push(
                        `${nameOf(script)}: PlaySound ${sound === undefined ? "?" : nameOf(sound)} - the sound isn't converted`,
                    );
                    return `printf ${q(`the cheat's sound ${sound === undefined ? "" : nameOf(sound)} isn't converted`)}`;
                }
                return `LoadSound ${q(at)}\n${pad()}PlaySound ${tr.soundName(sound)}`;
            }
            case "spawnscript": {
                const target = args[0]?.name;
                if (target === undefined || !file.scripts.has(target))
                    throw new Error(`${nameOf(script)}: spawnscript of no script`);
                panels.add(target);
                return `SpawnScript ${tr.prefix}${nameOf(target)}`;
            }
            default:
                break;
        }
        // (round T3CHEATS3: the movies screen is the career's - career_movies.ts - made from the flags each time it
        // opens: THPS3's refresh of it, open behind the cheat keyboard, has nothing to refresh here)
        if (MOVIES.has(n.toLowerCase()))
            return `printf ${q(`THPS3's ${n}: the movies screen reads its flags as it opens`)}`;
        if (file.scripts.has(c) && args.length === 0) return own(c);
        throw new Error(`${nameOf(script)}: the statement ${n} isn't one the cheats' translation knows`);
    };
    for (const line of file.scripts.get(script) ?? []) {
        const t = line[0]![0];
        if (t === 0x25) {
            let i = 1;
            let not = false;
            while (line[i]?.[0] === 0x39) {
                not = !not;
                i++;
            }
            lines.push(`${pad()}if ${not ? "! " : ""}${statement(line.slice(i))} {`);
            depth++;
        } else if (t === 0x26) {
            depth--;
            lines.push(`${pad()}} else {`);
            depth++;
        } else if (t === 0x28) {
            depth--;
            lines.push(`${pad()}}`);
        } else {
            const s = statement(line);
            if (s !== null) lines.push(`${pad()}${s}`);
        }
    }
    return `script ${tr.prefix}${nameOf(script)} {\n${lines.join("\n")}${lines.length ? "\n" : ""}}\n`;
}

// THPS3's panel (do_doomguy_stuff): its messages by id, a page shown at each wait for the button - the front end's
// dialog with the page's title (GoalText), its thing (complete) and the legal line (LegealStuff); its flags set, its
// stream played, its first wait kept (the code's keyboard closes first). The rest (the menu switched off and on, the
// panels made and killed, the events held) is the panel's own handling: the dialog's.
function panelScript(file: qb.QbFile, script: number, src: Sources, tr: Translation): string {
    const nameOf = (v: number): string => src.names.get(v) ?? `#"${v.toString(16).padStart(8, "0")}"`;
    const name = `${tr.prefix}${nameOf(script)}`;
    const shown = new Map<string, string>();
    const pages: { title: string; text: string }[] = [];
    const head: string[] = [];
    let waited = false;
    for (const line of file.scripts.get(script) ?? []) {
        if (line[0]![0] !== 0x16) continue;
        const n = nameOf(u32(line[0]![1]));
        // (the panel's positions, colours and structures are its own - read leniently: its texts, ids, flags, waits)
        const args = argsOf(line, 1, true);
        if (n.toLowerCase() === "launchlocalmessage") {
            const id = argOf(args, "Id")?.name;
            const text = args.find((a) => a.key === undefined && a.text !== undefined)?.text ?? "";
            if (id !== undefined) shown.set(nameOf(id).toLowerCase(), text);
        } else if (n.toLowerCase() === PANEL_WAIT.toLowerCase()) {
            const line2 = (id: string): string => (shown.get(id) ?? "").trim();
            const text = [line2("complete"), line2("legealstuff")].filter((s) => s !== "").join("\\n\\n");
            pages.push({ title: line2("goaltext"), text });
        } else if (FLAG_COMMANDS.has(n) || n.toLowerCase() === "setglobalflag") {
            const v = argOf(args, "flag")?.name;
            const bit = v === undefined ? undefined : src.ints.get(v);
            if (bit !== undefined) head.push(`    PortedCareer_SetFlag flag=${tr.flagName(bit)}`);
        } else if (n.toLowerCase() === "playstream" && args[0]?.name !== undefined) {
            head.push(`    PlayStream ${nameOf(args[0].name)}`);
        } else if (n.toLowerCase() === "wait" && !waited && pages.length === 0) {
            waited = true;
            const a = args[0]?.int ?? 1;
            head.push(`    wait ${a} gameframes`);
        }
    }
    const page = (i: number): string =>
        `    if (<page> = ${i}) {\n        create_snazzy_dialog_box {title=${q(pages[i]!.title)} text=${q(pages[i]!.text)} text_dims=(400.0, 0.0) no_bg ` +
        `pad_back_script=${name}_page pad_back_params={page=${i + 1}} buttons=[{font=small text="Continue" pad_choose_script=${name}_page pad_choose_params={page=${i + 1}}}]}\n    }\n`;
    return (
        `script ${name} {\n${head.join("\n")}\n    ${name}_page page=0\n}\n` +
        `script ${name}_page {\n    dialog_box_exit\n    if ObjectExists id=current_menu_anchor {\n        DestroyScreenElement id=current_menu_anchor\n    }\n` +
        pages.map((_, i) => page(i)).join("") +
        `    if (<page> = ${pages.length}) {\n        ported_career_menu_reopen\n    }\n}\n`
    );
}

// The career's cheats from its staged scripts (`folder`), undefined for a game without them (THPS3's only).
export function careerCheats(
    id: string,
    game: string,
    folder: string,
    globalFlags: readonly { bit: number; flag: string }[],
    renamed: ReadonlyMap<number, string> = new Map(), // (round GLOBALSFX3) CareerSounds.renamed
): CareerCheats | undefined {
    if (game.toUpperCase() !== "THPS3" || !fs.existsSync(folder)) return undefined;
    const cheatsFile = findCaseless(folder, CHEATS_QB);
    if (cheatsFile === null) return undefined;
    const src = readSources(folder);
    const file = src.files.get(path.basename(cheatsFile).toLowerCase());
    const codes = src.globals.get(qb.checksum(CODE_ARRAY));
    if (file === undefined || !Array.isArray(codes)) return undefined;
    const nameOf = (v: number): string => src.names.get(v) ?? `#"${v.toString(16).padStart(8, "0")}"`;
    const report: string[] = [];
    const unported: string[] = [];
    const prefix = `${id}_cheat_`;
    // (a sound's converted file: the source's own LoadSound path of it, under the converted sounds' folder - the
    // converter's thps3_sounds.ts SOUND_FOLDER)
    const soundPaths = new Map<number, string>();
    for (const f of src.files.values())
        for (const statements of f.scripts.values())
            for (const line of statements)
                for (let i = 0; i + 1 < line.length; i++)
                    if (
                        line[i]![0] === 0x16 &&
                        u32(line[i]![1]) === qb.checksum("LoadSound") &&
                        line[i + 1]![0] === 0x1b
                    ) {
                        const p = str(line[i + 1]![1]);
                        soundPaths.set(qb.checksum(p.split(/[\\/]/).pop()!), p);
                    }
    const changed = changedGlobals(src);
    const tr: Translation = {
        prefix,
        global: (name) => (changed.has(name) ? careerGlobal(id, nameOf(name)) : nameOf(name)),
        flagName: (bit) => globalFlags.find((f) => f.bit === bit)?.flag ?? nameOfConstant(src, bit),
        soundPath: (sound) => {
            const p = soundPaths.get(sound);
            if (p === undefined) return undefined;
            const to = renamed.get(sound);
            const own = to === undefined ? p : [...p.split(/[\\/]/).slice(0, -1), to].join("\\");
            return `${game.toLowerCase()}\\${own}`;
        },
        soundName: (sound) => renamed.get(sound) ?? nameOf(sound),
    };
    const rows: string[] = [];
    const roots: number[] = [qb.checksum(SOUND_GOOD), qb.checksum(SOUND_BAD)];
    for (const v of codes) {
        if (!(v instanceof qb.Struct)) continue;
        const c1 = v.get("c1");
        const c2 = v.get("c2");
        const s = v.get("CheatScript");
        if (typeof c1 !== "number" || typeof c2 !== "number" || !(s instanceof qb.Name)) continue;
        rows.push(`{c1=${c1} c2=${c2} CheatScript=${prefix}${nameOf(s.value)}}`);
        roots.push(s.value);
    }
    const panels = new Set<number>();
    let ns = "";
    for (const s of reach(file, roots)) ns += translateScript(file, s, src, tr, unported, panels);
    for (const p of panels) ns += panelScript(file, p, src, tr);
    // (every global the source's scripts change, the career's own: declared with the source's value, as its file gave
    // it - for the scripts here and the Create-a-Skater name check's reads, career_cas_thps3_neversoft.ts)
    const declared: string[] = [];
    for (const g of [...changed].sort((a, b) => a - b)) {
        const v = src.globals.get(g);
        if (typeof v === "number") declared.push(`${careerGlobal(id, nameOf(g))} = ${v}\n`);
    }
    ns = declared.join("") + ns;
    // the keyboard (optionsmenu.qb create_cheat_keyboard's keyboardcontrol)
    const keyboard = keyboardOf(src);
    // the pause menu's rows
    const menu = menuRows(src);
    const ported = CHEAT_EFFECTS[game.toUpperCase()] ?? {};
    const flags = [...src.aliases]
        .filter(([k]) => /^CHEAT_/i.test(nameOf(k)) && /^CHEAT_ON_\d+$/i.test(nameOf(src.aliases.get(k)!)))
        .map(([k, v]) => `{name=${nameOf(k)} flag=${nameOf(v)}${ported[nameOf(k)] !== undefined ? " ported" : ""}}`);
    const menuNs = menu
        .map(
            (r) =>
                `{cheat=${r.cheat} unlocked=${r.unlocked} text=${q(rowText(r))}${ported[r.name] !== undefined ? "" : " not_ported"}}`,
        )
        .join(" ");
    const entry =
        ` cheats={codes=[${rows.join(" ")}] good=${prefix}${SOUND_GOOD} bad=${prefix}${SOUND_BAD}` +
        ` keyboard={title=${q(keyboard.title)} max_length=${keyboard.max}${keyboard.password ? " password" : ""}}` +
        ` flags=[${flags.join(" ")}] menu_flag=${MENU_SHOWN_FLAG} title=${q(menuTitle(src).toUpperCase())} locked=${q(lockedText(src).trim().toUpperCase())} menu=[${menuNs}]}`;
    report.push(
        `career ${id}: its cheats - ${rows.length} codes (${CODE_ARRAY}), ${menu.length} pause-menu cheats (${menu.filter((r) => ported[r.name] !== undefined).length} with their effect ported: ${Object.keys(ported).join(", ")})` +
            (unported.length ? `; not in the port: ${unported.join("; ")}` : ""),
    );
    return { entry, ns, report, unported };
}

// A row's text: its name as the source's texts gave it - the On text up to its colon ("Snowboard: On" - "Snowboard"),
// in the front end's capitals; the state is the row's value (ON / OFF).
export function rowText(r: Pick<CheatRow, "on" | "off">): string {
    const name = r.on.replace(/\s*:\s*on\s*$/i, "").trim();
    return (name || r.off.replace(/\s*:\s*off\s*$/i, "").trim()).toUpperCase();
}

function nameOfConstant(src: Sources, bit: number): string {
    // (a flag constant the save import doesn't keep - a notice, a cheat switched on: its own name)
    for (const [k, v] of src.ints)
        if (v === bit && /flag|cheat|unlocked|secret|movie|skater|level/i.test(src.names.get(k) ?? ""))
            return src.names.get(k)!;
    return String(bit);
}

// create_cheat_keyboard's keyboardcontrol: its title, its length, whether it hides what is typed.
function keyboardOf(src: Sources): { title: string; max: number; password: boolean } {
    const file = src.files.get(OPTIONS_QB);
    const line = file?.scripts
        .get(qb.checksum(KEYBOARD_SCRIPT))
        ?.find((l) => l.some((t) => t[0] === 0x16 && u32(t[1]) === qb.checksum("title_string")));
    if (line === undefined) throw new Error(`${OPTIONS_QB}: ${KEYBOARD_SCRIPT}'s keyboard not found`);
    const after = (key: string): Tok | undefined => {
        const i = line.findIndex(
            (t) => t[0] === 0x16 && u32(t[1]) === qb.checksum(key) && line[line.indexOf(t) + 1]?.[0] === 0x07,
        );
        return i < 0 ? undefined : line[i + 2];
    };
    const title = after("title_string");
    const max = after("max_chars");
    return {
        title: title === undefined ? "" : str(title[1]),
        max: max === undefined ? 0 : max[1].readInt32LE(0),
        password: line.some((t) => t[0] === 0x16 && u32(t[1]) === qb.checksum("hide_password")),
    };
}

// cheat_menu_refresh's rows (Cheat_menu_refresh_line cheat= unlocked=) with Cheat_menu_refresh_line's texts
// (Cheat_menu_maybe maybe=<name> on= off=: the name's flag is the row's cheat).
function menuRows(src: Sources): CheatRow[] {
    const file = src.files.get(CHEATS_QB)!;
    const nameOf = (v: number): string => src.names.get(v) ?? String(v);
    const texts = new Map<number, { name: string; on: string; off: string }>();
    for (const line of file.scripts.get(qb.checksum(MENU_LINE)) ?? []) {
        if (line[0]![0] !== 0x16 || u32(line[0]![1]) !== qb.checksum(MENU_MAYBE)) continue;
        const toks = line.filter((t) => t[0] !== 0x2c); // (<...>)
        const args = argsOf(toks.slice(1), 0);
        const maybe = argOf(args, "maybe")?.name;
        const flag = maybe === undefined ? undefined : src.aliases.get(maybe);
        if (maybe === undefined || flag === undefined) continue;
        texts.set(flag, {
            name: nameOf(maybe),
            on: argOf(args, "on")?.text ?? "",
            off: argOf(args, "off")?.text ?? "",
        });
    }
    const rows: CheatRow[] = [];
    for (const line of file.scripts.get(qb.checksum(MENU_REFRESH)) ?? []) {
        if (line[0]![0] !== 0x16 || u32(line[0]![1]) !== qb.checksum(MENU_LINE)) continue;
        const args = argsOf(line, 1);
        const cheat = argOf(args, "cheat")?.name;
        const unlocked = argOf(args, "unlocked")?.name;
        const t = cheat === undefined ? undefined : texts.get(cheat);
        if (cheat === undefined || unlocked === undefined || t === undefined) continue;
        rows.push({ cheat: nameOf(cheat), unlocked: nameOf(unlocked), ...t });
    }
    return rows;
}
// cheat_menu_create's title row (drawer=title) and Cheat_menu_maybe's locked text.
function menuTitle(src: Sources): string {
    const file = src.files.get(CHEATS_QB)!;
    for (const line of file.scripts.get(qb.checksum(MENU_CREATE)) ?? [])
        for (let i = 0; i + 2 < line.length; i++)
            if (line[i]![0] === 0x16 && u32(line[i]![1]) === qb.checksum("text") && line[i + 2]![0] === 0x1b) {
                const text = str(line[i + 2]![1]);
                // (the first text of the menu is its title, drawer=title)
                return text;
            }
    return "";
}
function lockedText(src: Sources): string {
    const file = src.files.get(CHEATS_QB)!;
    for (const line of file.scripts.get(qb.checksum(MENU_MAYBE)) ?? [])
        if (line[0]![0] === 0x16 && u32(line[0]![1]) === qb.checksum("SetMenuElementText"))
            for (const t of line) if (t[0] === 0x1b) return str(t[1]);
    return "";
}

// The screens (one set for every career with cheats; each reads the active career's entry): the code's keyboard (the
// career menu's `cheats` row: THUG2's on-screen keyboard with the source's title, length and hidden text), the code
// tried (PortedCareer_TryCheatString), back to the career's list; the pause menu's Cheats (career_pause.ts `cheats`):
// the source's title, a row per cheat - its name and ON / OFF once its unlocked flag is got (ToggleCheatMenuLine: chosen,
// its flag switched), the source's locked text before -, a cheat whose effect isn't ported shown, not chosen; Back: the
// pause menu.
export const CHEAT_SCRIPTS = `script ported_career_cheat_code_entry {
    ported_career_active_index
    if ! GotParam index {
        ported_career_menu_reopen
        return
    }
    keyboard = ((ported_careers [<index>]).cheats.keyboard)
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    wait 1 frame
    if StructureContains structure=<keyboard> password {
        create_onscreen_keyboard {text="" keyboard_title=(<keyboard>.title) min_length=0 max_length=(<keyboard>.max_length) password keyboard_done_script=ported_career_cheat_code_done keyboard_cancel_script=ported_career_cheat_code_back allow_cancel}
    } else {
        create_onscreen_keyboard {text="" keyboard_title=(<keyboard>.title) min_length=0 max_length=(<keyboard>.max_length) keyboard_done_script=ported_career_cheat_code_done keyboard_cancel_script=ported_career_cheat_code_back allow_cancel}
    }
}
script ported_career_cheat_code_back {
    destroy_onscreen_keyboard
    ported_career_menu_reopen
}
script ported_career_cheat_code_done {
    GetTextElementString id=keyboard_current_string
    destroy_onscreen_keyboard
    PortedCareer_TryCheatString string=<string>
    ported_career_menu_reopen
}
script ported_career_cheat_menu {
    ported_career_active_index
    if ! GotParam index {
        create_pause_menu
        return
    }
    cheats = ((ported_careers [<index>]).cheats)
    hide_current_goal
    make_new_themed_sub_menu title=(<cheats>.title)
    SetScreenElementProps id=sub_menu event_handlers=[{pad_back generic_menu_pad_back params={callback=create_pause_menu}}]
    Theme_GetUnhighlightedTextColor return_value=text_color
    rows = (<cheats>.menu)
    GetArraySize <rows>
    i = 0
    while {
        row = (<rows> [<i>])
        FormatText ChecksumName=item_id "ported_career_cheat_%i" i=<i>
        FormatText ChecksumName=value_id "ported_career_cheat_%i_value" i=<i>
        if PortedCareer_GetFlag flag=(<row>.unlocked) {
            if PortedCareer_GetFlag flag=(<row>.cheat) {
                value_text = "ON"
            } else {
                value_text = "OFF"
            }
            if StructureContains structure=<row> not_ported {
                theme_menu_add_item text=(<row>.text) id=<item_id> not_focusable
            } else {
                theme_menu_add_item text=(<row>.text) id=<item_id> pad_choose_script=ported_career_cheat_toggle pad_choose_params={cheat=(<row>.cheat) item_id=<item_id>}
            }
            CreateScreenElement {
                type=TextElement
                parent=<item_id>
                id=<value_id>
                font=small
                just=[center top]
                pos=(142.0, -17.0)
                text=<value_text>
                rgba=<text_color>
            }
        } else {
            theme_menu_add_item text=(<cheats>.locked) id=<item_id> not_focusable
        }
        i = (<i> + 1)
    } repeat <array_size>
    finish_themed_sub_menu
    if GotParam focus_id {
        FireEvent type=focus target=sub_vmenu data={child_id=<focus_id>}
    }
}
script ported_career_cheat_toggle {
    if PortedCareer_GetFlag flag=<cheat> {
        PortedCareer_UnSetFlag flag=<cheat>
    } else {
        PortedCareer_SetFlag flag=<cheat>
    }
    ported_career_cheat_menu focus_id=<item_id>
}
`;
