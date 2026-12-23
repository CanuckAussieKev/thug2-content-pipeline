// NOT ORIGINAL - (round T3CAS4) a ported career's own menu rows: what its source game's career menu offers besides
// playing a level (THPS3's Change Appearance, Change Board, Edit Tricks, Choose Skater, Load Skater; THPS4's skate
// shop's Clothes and Gear, Edit Stats, Edit Tricks...), read from the game's own scripts, in its order. The new front
// end's career list (ported_careers.ts newfe_ported_career_menu) adds them after the levels, in the front end only - the
// source games had them in their front end, not in a level's pause menu.
//
// Where they are (facts of each game's data):
//   - THPS3: mainmenu.qb's `createmenu {id=career_menu ... children=[{text link target} ...]}` (a script's statement - the
//     file doesn't decompile, so it is read token by token). A row's `link` / `target` says what it opens (LINKS);
//     "-------" (static) is its divider; Play Level (link cassette_menu) is the career list's own levels; Done (target
//     go_back) its Back.
//   - THPS4: skateshop.qb's create_ss_menu: its main_menu_add_item {text pad_choose_params={new_menu_script=...}} calls
//     as a single-player career game runs them (not a network, split-screen or demo game: CONDITIONS), each row's
//     new_menu_script saying what it opens.
// What a row opens is an action; the actions the port runs (RUNS) open THUG2's screen of that job over the career's own
// data (its Create-a-Skater set, trick set, roster) and come back to the career's list. A row whose action the port
// doesn't run yet is shown, not focusable, and counted in the report.

import * as fs from "node:fs";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import { platformConstant } from "./career_platform.ts";

export type MenuAction =
    | "levels" // the career's levels (the list itself)
    | "back" // the menu's Back
    | "divider"
    | "appearance" // the skater's looks: Create-a-Skater's pages
    | "board"
    | "tricks"
    | "skater" // choose a skater of the roster
    | "load" // load a saved skater
    | "stats"
    | "progress"
    | "cash"
    | "practice"
    | "cheats" // (round T3CHEATS) the code cheats' keyboard (career_cheats.ts)
    | "movies"; // (round T3CHEATS3) the movies screen (career_movies.ts)
export interface MenuRow {
    text: string;
    action: MenuAction | undefined; // undefined: a row whose job isn't known (reported)
    source: string; // the link / script it named
    // (round CAREERFE) the script its game ran when it was chosen (THPS3: its `target`; THPS4: its new_menu_script) -
    // the screen script whose camera and skater place its screen has in its game's front-end level
    script?: string;
}

// The actions the port runs (ported_careers.ts ported_career_menu_row).
// (round T3CAS5: stats - the career's stats screen, the one its pause menu opens: THPS4's Edit Stats)
export const RUNS: ReadonlySet<MenuAction> = new Set<MenuAction>([
    "appearance",
    "tricks",
    "skater",
    "progress",
    "stats",
    "cash", // (round CAREERUI: THPS4's Spend Cash - its secrets shop, ported_careers.ts ported_career_shop)
    "divider",
    "practice", // (round T3CAS8) a career that has its game's practice level (careerPracticeLevel)
    "board", // (round T3CAS8) THPS3's Change Board: Create-a-Skater's Deck page on its set's boardshop rows
    "load", // (round T3LOAD) THPS3's Load Skater: a career with its game's saved skaters (its cas_files)
    "cheats", // (round T3CHEATS) THPS3's Options > Cheats: a career with its game's cheats (its cheats, career_cheats.ts)
    "movies", // (round T3CHEATS3) THPS3's Options > movies: a career with its game's movies screen (career_movies.ts)
    "levels", // (round CASSETTE) THPS3's Play Level: a career whose level select is its game's 3D models (level_models)
]);
// What keeps a row the port doesn't run from running (the report and the record): its source screen not ported yet.
export const NOT_RUN_WHY: Readonly<Partial<Record<MenuAction, string>>> = {
    practice: "its game's practice level (THPS4's front-end level, the skate shop) is not among the converted levels",
    load: "the career has no saved skaters' files (its cas_files) - its converter gave none",
    cheats: "the career has no cheats (career_cheats.ts found no Cheat_Array in its game's scripts)",
    movies: "the career has no movies screen (career_movies.ts found no movies_menu_create in its game's scripts)",
};

// THPS3's career_menu: a row's link (a menu it opens) or target (a script it runs) - mainmenu.qb's menus of those ids.
export const THPS3_LINKS: Readonly<Record<string, MenuAction>> = {
    cassette_menu: "levels", // the level select
    cas_menu_container: "appearance", // casmenu.qb's Create-a-Skater pages
    boardshop_menu: "board", // boardselect.qb's deck shop
    trick_menu_container: "tricks", // the trick bindings
    pro_menu: "skater", // the skater select
};
// (round T3CHEATS) THPS3's Options menu (optionsmenu.qb options_main_menu) rows the career's menu has too - THPS3's
// career is played from its main menu, where Options is; the port's career is its list, so the Options rows that change
// the career are its rows (after the career menu's own): Cheats (its code keyboard), movies (round T3CHEATS3: its
// movies screen - the movies the career unlocks). Options' other rows are THUG2's own options' (sound, controller,
// gamma) or not career rows (credits, records, save / load game: the career saves itself).
export const THPS3_OPTIONS_QB = "optionsmenu.qb";
export const THPS3_OPTIONS_ID = "options_main_menu";
export const THPS3_OPTION_LINKS: Readonly<Record<string, MenuAction>> = {
    cheat_keyboard_control: "cheats",
    movies_menu: "movies", // (round T3CHEATS3: its movies screen - career_movies.ts)
};
export const THPS3_TARGETS: Readonly<Record<string, MenuAction>> = {
    _careermenuloadcas: "load", // a saved custom skater loaded
    go_back: "back",
};
// THPS4's skate shop menu: a row's new_menu_script.
export const THPS4_SCRIPTS: Readonly<Record<string, MenuAction>> = {
    launch_level_select_menu: "levels",
    skateshop_create_cas_menu: "appearance", // Clothes and Gear: its Create-a-Skater
    create_edit_tricks_menu: "tricks",
    create_stats_menu: "stats",
    game_progress_menu_create: "progress",
    create_secrets_menu: "cash", // Spend Cash
    start_practice_run: "practice",
    launch_select_skater_menu: "skater",
};
// (round CAREERUI2) The careers that ask for a skater every time one is played (the career entry's choose_skater: its
// skater select first, its choice opens the career's list - ported_careers.ts newfe_ported_career_begin), and why:
export const ASKS_SKATER: Readonly<Record<string, string>> = {
    // (a fact of its scripts: skateshop.qb create_career_options_menu - Continue Career opens launch_select_skater_menu,
    // New Career new_career_launch_select_skater_menu, which opens it after GoalManager_ResetCareer)
    THPS4: "skateshop.qb create_career_options_menu: Continue Career and New Career both open its skater select",
    // (THPS3's career menu kept the skater chosen - its Choose Skater row changed it: the user's decision, 2026-12-15 -
    // docs/careers/differences.md - that THPS3's career asks every time too, as THPS4's)
    THPS3: "the user's decision (2026-12-15): asked every time, as THPS4 - THPS3 kept the skater chosen",
};
export const asksSkater = (game: string): boolean => ASKS_SKATER[game.toUpperCase()] !== undefined;

// The conditions create_ss_menu tests, as a single-player career game has them.
export const CONDITIONS: Readonly<Record<string, boolean>> = {
    gamemodeequals_is_net: false,
    insplitscreengame: false,
    isdemo: false,
    istrue_demo_build: false,
    // (round PLATFORMTESTS, D-157: THPS4 PC's own answer - its IsXBOX is true, thps4_platform.ts; was false)
    isxbox: platformConstant("THPS4", "IsXBOX") === true,
};

// --- tokens as values ------------------------------------------------------------------------------------------------

type Value = string | number | Name | Struct | Value[];
class Name {
    readonly value: number;
    constructor(value: number) {
        this.value = value;
    }
}
class Struct {
    readonly entries: [number | null, Value][] = [];
    get(name: string): Value | undefined {
        const k = qb.checksum(name);
        return this.entries.find(([n]) => n === k)?.[1];
    }
    has(name: string): boolean {
        const k = qb.checksum(name);
        return this.entries.some(([n, v]) => n === null && v instanceof Name && v.value === k);
    }
}

interface Tok {
    t: number;
    p: Buffer;
}
const u32 = (b: Buffer): number => b.readUInt32LE(0);

// A value from tok[i] on (a structure, an array, a name, a number or a string); returns it and the index after it.
function readValue(toks: readonly Tok[], i: number): [Value, number] {
    const { t, p } = toks[i]!;
    if (t === 0x03) {
        const s = new Struct();
        i++;
        while (i < toks.length && toks[i]!.t !== 0x04) {
            if (toks[i]!.t === 0x16 && toks[i + 1]?.t === 0x07) {
                const key = u32(toks[i]!.p);
                const [v, next] = readValue(toks, i + 2);
                s.entries.push([key, v]);
                i = next;
            } else {
                const [v, next] = readValue(toks, i);
                s.entries.push([null, v]);
                i = next;
            }
        }
        return [s, i + 1];
    }
    if (t === 0x05) {
        const a: Value[] = [];
        i++;
        while (i < toks.length && toks[i]!.t !== 0x06) {
            if (toks[i]!.t === 0x09) {
                i++;
                continue;
            }
            const [v, next] = readValue(toks, i);
            a.push(v);
            i = next;
        }
        return [a, i + 1];
    }
    if (t === 0x16) return [new Name(u32(p)), i + 1];
    if (t === 0x17) return [p.readInt32LE(0), i + 1];
    if (t === 0x1a) return [p.readFloatLE(0), i + 1];
    if (t === 0x1b || t === 0x1c) return [p.subarray(0, Math.max(0, p.length - 1)).toString("latin1"), i + 1];
    if (t === 0x1e && p.length >= 12) return [[p.readFloatLE(0), p.readFloatLE(4), p.readFloatLE(8)], i + 1]; // (a vector)
    return [new Name(0), i + 1]; // (anything else - a pair, an operator - read past)
}

function fileTokens(data: Buffer, newlines: boolean): { toks: Tok[]; names: Map<number, string> } {
    const names = new Map<number, string>();
    const toks: Tok[] = [];
    for (const [, t, p] of qb.tokens(data)) {
        if (t === 0x2b) names.set(u32(p), p.subarray(4, p.length - 1).toString("latin1"));
        else if (newlines || (t !== 0x01 && t !== 0x02)) toks.push({ t, p });
    }
    return { toks, names };
}
const nameOf = (v: Value | undefined, names: ReadonlyMap<number, string>): string | undefined =>
    v instanceof Name ? (names.get(v.value) ?? `0x${v.value.toString(16)}`) : undefined;

// --- THPS3 ---------------------------------------------------------------------------------------------------------

export const THPS3_MENU_QB = "mainmenu.qb";
export const THPS3_MENU_ID = "career_menu";

// The structure holding `key=<value>` (a name) at a token index: back to its open brace.
function structAround(toks: readonly Tok[], at: number): Struct | undefined {
    let depth = 0;
    let start = at;
    for (; start >= 0; start--) {
        const t = toks[start]!.t;
        if (t === 0x04 || t === 0x06) depth++;
        else if (t === 0x03 || t === 0x05) {
            if (depth === 0) break;
            depth--;
        }
    }
    if (start < 0) return undefined;
    const [value] = readValue(toks, start);
    return value instanceof Struct ? value : undefined;
}
// Every structure of a file's tokens with `key=<value>` (names compared by checksum).
function structsWith(toks: readonly Tok[], key: string, value: string): Struct[] {
    const k = qb.checksum(key);
    const v = qb.checksum(value);
    const out: Struct[] = [];
    toks.forEach((x, i) => {
        if (x.t !== 0x16 || u32(x.p) !== k || toks[i + 1]?.t !== 0x07) return;
        const y = toks[i + 2];
        if (y?.t !== 0x16 || u32(y.p) !== v) return;
        const s = structAround(toks, i);
        if (s !== undefined) out.push(s);
    });
    return out;
}

export function readThps3Menu(
    data: Buffer,
    menuId: string = THPS3_MENU_ID,
    links: Readonly<Record<string, MenuAction>> = THPS3_LINKS,
    file: string = THPS3_MENU_QB,
): MenuRow[] {
    const { toks, names } = fileTokens(data, false);
    const value = structsWith(toks, "id", menuId)[0];
    if (value === undefined) throw new Error(`THPS3 ${file}: the menu ${menuId} not found`);
    const children = value.get("children");
    if (!Array.isArray(children)) throw new Error(`THPS3 ${file}: ${menuId} has no children`);
    const rows: MenuRow[] = [];
    for (const c of children) {
        if (!(c instanceof Struct)) continue;
        const text = c.get("text");
        if (typeof text !== "string") continue;
        if (nameOf(c.get("drawer"), names)?.toLowerCase() === "title") continue; // (the menu's title)
        const link = nameOf(c.get("link"), names);
        const target = c.get("target");
        let action: MenuAction | undefined;
        let source: string;
        if (link !== undefined) {
            action = links[link.toLowerCase()];
            source = link;
        } else if (typeof target === "string") {
            action = THPS3_TARGETS[target.toLowerCase()];
            source = target;
        } else if (c.has("static")) {
            action = "divider";
            source = "static";
        } else source = "";
        rows.push({ text, action, source, ...(typeof target === "string" ? { script: target } : {}) });
    }
    return rows;
}

// (round CAREERFE2) A THPS3 menu's way back: the script its back event handler runs (`createmenu {id=<menu>
// eventhandlers=[{type=backeventhandler target="<script>"}]}` or `eventhandler={...}`) - in whichever of the game's
// files makes that menu (boardselect.qb's boardshop_menu: BoardshopBackOut; mainmenu.qb's cassette_menu:
// LevelSelectBackOut). Undefined: a menu with none, or no such menu.
export function thps3MenuBack(scripts: string, menuId: string): string | undefined {
    if (!fs.existsSync(scripts)) return undefined;
    const back = qb.checksum("backeventhandler");
    for (const file of fs.readdirSync(scripts).sort()) {
        if (!file.toLowerCase().endsWith(".qb")) continue;
        const { toks } = fileTokens(fs.readFileSync(`${scripts}/${file}`), false);
        for (const menu of structsWith(toks, "id", menuId)) {
            const handlers = [menu.get("eventhandlers"), menu.get("eventhandler")].flatMap((h) =>
                Array.isArray(h) ? h : h === undefined ? [] : [h],
            );
            for (const h of handlers) {
                if (!(h instanceof Struct)) continue;
                const type = h.get("type");
                const target = h.get("target");
                if (type instanceof Name && type.value === back && typeof target === "string") return target;
            }
        }
    }
    return undefined;
}

// (round CAREERFE2) THPS3's level select (mainmenu.qb BuildCassetteMenu): a cassette per level - `createmenu
// {type=cassettemenuelement ModelName=<the shop's cassette model> TVImageName=<the shop's TV picture>
// LockedTVImageName=<its locked one> ... eventhandler={... params={level=<load script>}}}`. THPS3.exe's cassette menu
// (Front::CassetteMenu, 0x00443B20) shows on the shop's TV the selected cassette's picture - its TVImageName, or its
// LockedTVImageName while the level is locked - and hides every other cassette's two pictures and the TV's idle picture
// (THPS3_TV_IDLE). A fact of its data, per level: its load script and its two pictures.
export interface LevelSelectTv {
    level: string; // its game's load script (Load_Foun)
    tv: string;
    tvLocked: string;
    // (round CASSETTE) the cassette's model - its ModelName, a clump of the shop's (SkateShop.DFF; a sector of the
    // converted shop of that name)
    model?: string;
}
// The TV's idle picture the cassette menu hides while a cassette is shown (THPS3.exe 0x00443B20: the string at
// 0x005BE77C, "ss_go_TV_THPScreen"; mainmenu.qb InitTVScreensVisibility shows it again).
export const THPS3_TV_IDLE = "ss_go_TV_THPScreen";
export const THPS3_LEVEL_ELEMENT = "cassettemenuelement";
export function levelSelectTvs(game: string, scripts: string): LevelSelectTv[] {
    if (game.toUpperCase() !== "THPS3") return levelSelectSigns(scripts).tvs;
    if (!fs.existsSync(scripts)) return [];
    const file = findCaseless(scripts, THPS3_MENU_QB);
    if (file === null) return [];
    const { toks, names } = fileTokens(fs.readFileSync(file), false);
    const out: LevelSelectTv[] = [];
    for (const s of structsWith(toks, "type", THPS3_LEVEL_ELEMENT)) {
        const tv = nameOf(s.get("TVImageName"), names);
        const tvLocked = nameOf(s.get("LockedTVImageName"), names);
        const handler = s.get("eventhandler");
        const params = handler instanceof Struct ? handler.get("params") : undefined;
        const level = params instanceof Struct ? nameOf(params.get("level"), names) : undefined;
        if (tv === undefined || tvLocked === undefined || level === undefined) continue; // (the park editor's)
        const model = nameOf(s.get("ModelName"), names);
        out.push({ level, tv, tvLocked, ...(model === undefined ? {} : { model }) });
    }
    return out;
}

// (round SHOPCAM) A level select that shows the focused level's picture as an object of its front-end level, by its
// scripts: a statement removing every object of a prefix (`kill prefix="<p>"`) followed by one making the object a level's
// entry names (`create name=<key>` - <key> a parameter: the focused entry's), and, in the same script, the prefix removed
// then one object made by its name (`create name=<object>`: the locked level's). Each level's picture is the value under
// <key> of the structures naming its load script (`level=<load script>`). THPS4's gamemenu.qb level_select_menu_focus
// (`if LevelIs load_skateshop`): Cab_sign_ removed, the entry's taxi_id made - its level_select_menu_level_info rows
// `{... level=load_sch taxi_id=Cab_sign_1_College}` -, a locked level Cab_sign_11_Locked: the taxi's roof sign the
// level select's camera (SS_LevelSelect) looks at. Its own commands (Kill / Create) show and hide them; none found: [].
export interface LevelSelectSigns {
    tvs: LevelSelectTv[];
    hide: string;
    show: string;
}
export function levelSelectSigns(scripts: string): LevelSelectSigns {
    const none: LevelSelectSigns = { tvs: [], hide: "Kill", show: "Create" };
    if (!scripts || !fs.existsSync(scripts)) return none;
    const KILL = qb.checksum("kill");
    const CREATE = qb.checksum("create");
    const PREFIX = qb.checksum("prefix");
    const NAME = qb.checksum("name");
    const files = fs
        .readdirSync(scripts)
        .filter((f) => f.toLowerCase().endsWith(".qb"))
        .sort()
        .map((f) => fileTokens(fs.readFileSync(`${scripts}/${f}`), true));
    // (a statement: its tokens between line ends)
    const lines = (toks: readonly Tok[]): Tok[][] => {
        const out: Tok[][] = [[]];
        for (const x of toks) {
            if (x.t === 0x01 || x.t === 0x02) out.push([]);
            else out.at(-1)!.push(x);
        }
        return out.filter((l) => l.length);
    };
    const keyed = (l: readonly Tok[], command: number, key: number): number | undefined =>
        l[0]?.t === 0x16 && u32(l[0].p) === command && l[1]?.t === 0x16 && u32(l[1].p) === key && l[2]?.t === 0x07
            ? 3
            : undefined;
    let key: number | undefined;
    let locked: number | undefined;
    for (const { toks } of files) {
        const ls = lines(toks);
        for (let i = 0; i + 1 < ls.length; i++) {
            if (keyed(ls[i]!, KILL, PREFIX) === undefined) continue;
            const v = ls[i]![3];
            if (v?.t !== 0x1b && v?.t !== 0x1c) continue;
            const at = keyed(ls[i + 1]!, CREATE, NAME);
            if (at === undefined) continue;
            const made = ls[i + 1]!.slice(at);
            if (made[0]?.t === 0x2d && made[1]?.t === 0x16 && made.length === 2) key ??= u32(made[1].p);
            else if (made[0]?.t === 0x16 && made.length === 1 && key !== undefined) locked ??= u32(made[0].p);
        }
        if (key !== undefined && locked !== undefined) break;
    }
    if (key === undefined || locked === undefined) return none;
    const level = qb.checksum("level");
    const byLevel = new Map<string, LevelSelectTv>();
    for (const { toks, names } of files) {
        toks.forEach((x, i) => {
            if (x.t !== 0x16 || u32(x.p) !== key || toks[i + 1]?.t !== 0x07 || toks[i + 2]?.t !== 0x16) return;
            const s = structAround(toks, i);
            const load = s?.entries.find(([k]) => k === level)?.[1];
            const tv = s?.entries.find(([k]) => k === key)?.[1];
            const loadName = nameOf(load, names);
            const tvName = nameOf(tv, names);
            if (loadName === undefined || tvName === undefined || byLevel.has(loadName.toLowerCase())) return;
            byLevel.set(loadName.toLowerCase(), {
                level: loadName,
                tv: tvName,
                tvLocked: nameOf(new Name(locked), names) ?? `0x${locked.toString(16)}`,
            });
        });
    }
    return { ...none, tvs: [...byLevel.values()] };
}

// (round CASSETTE) THPS3's level select flies its cassettes (each element's ModelName) out of the shop's TV and back:
// mainmenu.qb's `createmenu {type=cassettemenu id=cassette_menu ... AppearanceParams=CassetteMenuParams}`, the global
// `CassetteMenuParams = {...}` of the same file holding what THPS3.exe's cassette menu reads (Front::CassetteMenu
// 0x00444180 - the source node, the frames and pauses of the fan out / in and of a move sideways, the number shown, their
// spacing and screen row, the depths past the near plane of the others and the selected one; NumFramesToFlip and Big*
// it never reads). The depths are past the camera's near plane (THPS3.exe 0x00485910): the one the front-end level's
// load script sets (levels.qb Load_SkateShop: `SetClippingDistances near=12`) - `near`.
export interface LevelSelectModels {
    look: [string, string | number][]; // (names as their text, numbers as they are)
    near?: number;
}
export const THPS3_MODEL_MENU = "cassettemenu";
export const THPS3_MODEL_LOOK_KEYS = [
    "SourceNodeName",
    "NumFramesToFanOut",
    "FanOutPause",
    "NumFramesToFanIn",
    "FanInPause",
    "NumVisible",
    "XSeparation",
    "NumFramesToMoveSideways",
    "YCoord",
    "UnselectedZ",
    "SelectedZ",
] as const;
export const THPS3_LEVELS_QB = "levels.qb";
export function levelSelectModels(game: string, scripts: string): LevelSelectModels | undefined {
    if (game.toUpperCase() !== "THPS3" || !fs.existsSync(scripts)) return undefined;
    const file = findCaseless(scripts, THPS3_MENU_QB);
    if (file === null) return undefined;
    const { toks, names } = fileTokens(fs.readFileSync(file), false);
    const menu = structsWith(toks, "type", THPS3_MODEL_MENU)[0];
    const global = nameOf(menu?.get("AppearanceParams"), names);
    if (global === undefined) return undefined;
    const key = qb.checksum(global);
    const at = toks.findIndex(
        (x, i) => x.t === 0x16 && u32(x.p) === key && toks[i + 1]?.t === 0x07 && toks[i + 2]?.t === 0x03,
    );
    if (at < 0) return undefined;
    const [params] = readValue(toks, at + 2);
    if (!(params instanceof Struct)) return undefined;
    const look: [string, string | number][] = [];
    for (const k of THPS3_MODEL_LOOK_KEYS) {
        const v = params.get(k);
        if (typeof v === "number") look.push([k, v]);
        else if (v instanceof Name) look.push([k, nameOf(v, names)!]);
    }
    const near = frontEndNearPlane(game, scripts);
    return { look, ...(near === undefined ? {} : { near }) };
}
// (round CASSETTE2, port decision D-95b) The look of THPS3's cassette menu's panel - mainmenu.qb's BuildCassetteMenu,
// what the new front end draws over the models (level_models_screen): its heading's text drawer (its first text element's:
// title) and the one most of its lines use (goals_text) - frontend.qb gives their fonts, scales and colours -, its best-medal icons in the order it makes them (gold, silver, bronze,
// none: each iconmenuelement's PanelSprites picture and the colour struct it includes - IconColor_Gold...), and its stat
// points' statsmenuelement's pip_spacing (a global - casmenu.qb's cas_pip_spacing - or a number). The pips' picture is
// a fact of THPS3.exe (0x004D3180: a statsmenuelement draws panelsprites/pip.png).
// (round CASSETTE3) The pips' colours are the statsmenuelement's own, as THPS3.exe makes and draws one: its highlight
// struct (the element's highlight_props, else Menu_Highlight_Info - 0x004D3CF0) gives a point got its `highlight` and
// `highlight_alpha` (0x004D3180), each of which the element's own r / g / b / a replaces (0x004D3640) - drawn so while
// the element isn't the selected one, as here (0x004D38A0) -, and a point not got, only when the element is `ghosted`,
// the struct's `gray` and `gray_alpha` (75 79 95 and 35 when it has none).
export const THPS3_HIGHLIGHT_PROPS = "Menu_Highlight_Info";
export const THPS3_PIP_GRAY: readonly number[] = [75, 79, 95, 35];
export const THPS3_PANEL_SCRIPT = "BuildCassetteMenu";
export const THPS3_PIP_PICTURE = "pip";
export interface LevelSelectPanel {
    heading: string; // the heading's text drawer (frontend.qb)
    drawer: string; // the lines' text drawer
    medals: { picture: string; rgba: number[] }[]; // picture: data\images\PanelSprites\<picture>.png
    pip: string;
    pipSpacing: number;
    pipLit: number[]; // (round CASSETTE3) r g b a (128 full) of a point got
    pipUnlit: number[]; // of a point not got (alpha 0: not drawn)
}
// The pips' colours of a statsmenuelement `stats` (THPS3_HIGHLIGHT_PROPS above).
function pipColours(stats: Struct, globals: ReadonlyMap<number, Value>): { pipLit: number[]; pipUnlit: number[] } {
    const props = stats.get("highlight_props");
    const named = globals.get(props instanceof Name ? props.value : qb.checksum(THPS3_HIGHLIGHT_PROPS));
    const struct = named instanceof Struct ? named : new Struct();
    const vector = (key: string, fallback: readonly number[]): number[] => {
        const v = struct.get(key);
        return Array.isArray(v) && v.length >= 3 && v.every((x) => typeof x === "number")
            ? (v as number[]).slice(0, 3)
            : [...fallback];
    };
    const whole = (from: Struct, key: string, fallback: number): number => {
        const v = from.get(key);
        return typeof v === "number" ? v : fallback;
    };
    const highlight = [...vector("highlight", [0, 0, 0]), whole(struct, "highlight_alpha", 0)];
    const lit = ["r", "g", "b", "a"].map((key, i) => whole(stats, key, highlight[i]!));
    const pipUnlit = stats.has("ghosted")
        ? [...vector("gray", THPS3_PIP_GRAY.slice(0, 3)), whole(struct, "gray_alpha", THPS3_PIP_GRAY[3]!)]
        : [0, 0, 0, 0];
    return { pipLit: lit.map(Math.round), pipUnlit: pipUnlit.map(Math.round) };
}
export function levelSelectPanel(game: string, scripts: string): LevelSelectPanel | undefined {
    if (game.toUpperCase() !== "THPS3" || !fs.existsSync(scripts)) return undefined;
    const file = findCaseless(scripts, THPS3_MENU_QB);
    if (file === null) return undefined;
    const { toks, names } = fileTokens(fs.readFileSync(file), false);
    const script = qb.checksum(THPS3_PANEL_SCRIPT);
    const at = toks.findIndex((x, i) => x.t === 0x23 && toks[i + 1]?.t === 0x16 && u32(toks[i + 1]!.p) === script);
    if (at < 0) return undefined;
    let end = at + 2;
    while (end < toks.length && toks[end]!.t !== 0x24) end++;
    const body = toks.slice(at + 2, end);
    // the lines' drawer: the one most of its text elements name
    const counts = new Map<string, number>();
    let heading: string | undefined;
    for (const s of structsWith(body, "Type", "textmenuelement")) {
        const drawer = nameOf(s.get("drawer"), names);
        if (drawer !== undefined) counts.set(drawer, (counts.get(drawer) ?? 0) + 1);
        heading ??= drawer;
    }
    const drawer = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (drawer === undefined || heading === undefined) return undefined;
    const globals = globalValues(scripts);
    const medals: { picture: string; rgba: number[] }[] = [];
    for (const s of structsWith(body, "Type", "iconmenuelement")) {
        const image = s.get("image");
        if (typeof image !== "string") continue;
        const picture = image.replace(/^.*[\\/]/, "").replace(/\.png$/i, "");
        let rgba: number[] | undefined;
        for (const [key, v] of s.entries) {
            const colour = key === null && v instanceof Name ? globals.get(v.value) : undefined;
            if (!(colour instanceof Struct)) continue;
            const c = ["r", "g", "b", "a"].map((k) => colour.get(k));
            if (c.every((x) => typeof x === "number")) rgba = c as number[];
        }
        if (rgba !== undefined) medals.push({ picture, rgba });
    }
    const stats = structsWith(body, "Type", "statsmenuelement")[0];
    const spacing = stats?.get("pip_spacing");
    const pipSpacing = spacing instanceof Name ? globals.get(spacing.value) : spacing;
    if (typeof pipSpacing !== "number" || stats === undefined) return undefined;
    return { heading, drawer, medals, pip: THPS3_PIP_PICTURE, pipSpacing, ...pipColours(stats, globals) };
}
// Every `<name> = <value>` at the top of a scripts folder's .qb files, by name checksum (the first file's of a name).
function globalValues(scripts: string): Map<number, Value> {
    const out = new Map<number, Value>();
    for (const f of fs.readdirSync(scripts).sort()) {
        if (!f.toLowerCase().endsWith(".qb")) continue;
        let toks: Tok[];
        try {
            toks = fileTokens(fs.readFileSync(`${scripts}/${f}`), false).toks;
        } catch {
            continue; // (a file the reader can't read: its globals left out)
        }
        let depth = 0;
        for (let i = 0; i < toks.length; i++) {
            const t = toks[i]!.t;
            if (t === 0x23) depth++;
            else if (t === 0x24) depth--;
            else if (depth === 0 && t === 0x16 && toks[i + 1]?.t === 0x07 && toks[i + 2] !== undefined) {
                const key = u32(toks[i]!.p);
                const [v, next] = readValue(toks, i + 2);
                if (!out.has(key)) out.set(key, v);
                i = next - 1;
            }
        }
    }
    return out;
}

// The near plane the front-end level's load script sets: its first `SetClippingDistances near=<n>` (either branch of
// THPS3's `if ClipPlaneEnabled`: both 12).
function frontEndNearPlane(game: string, scripts: string): number | undefined {
    const level = careerFrontEndLevel(game, scripts);
    const file = level === undefined ? null : findCaseless(scripts, THPS3_LEVELS_QB);
    if (level === undefined || file === null) return undefined;
    const { toks } = fileTokens(fs.readFileSync(file), false);
    const script = qb.checksum(level);
    const at = toks.findIndex((x, i) => x.t === 0x23 && toks[i + 1]?.t === 0x16 && u32(toks[i + 1]!.p) === script);
    if (at < 0) return undefined;
    const command = qb.checksum("SetClippingDistances");
    const near = qb.checksum("near");
    for (let i = at + 2; i + 3 < toks.length && toks[i]!.t !== 0x24; i++) {
        if (toks[i]!.t !== 0x16 || u32(toks[i]!.p) !== command) continue;
        for (let j = i + 1; j + 2 < toks.length && j < i + 12; j++) {
            if (toks[j]!.t !== 0x16 || u32(toks[j]!.p) !== near || toks[j + 1]!.t !== 0x07) continue;
            const v = toks[j + 2]!;
            if (v.t === 0x17) return v.p.readInt32LE(0);
            if (v.t === 0x1a) return v.p.readFloatLE(0);
        }
    }
    return undefined;
}

// --- THPS4 ---------------------------------------------------------------------------------------------------------

export const THPS4_MENU_QB = "skateshop.qb";
export const THPS4_MENU_SCRIPT = "create_ss_menu";

export function readThps4Menu(data: Buffer): MenuRow[] {
    const { toks, names } = fileTokens(data, true);
    const script = qb.checksum(THPS4_MENU_SCRIPT);
    const at = toks.findIndex((x, i) => x.t === 0x23 && toks[i + 1]?.t === 0x16 && u32(toks[i + 1]!.p) === script);
    if (at < 0) throw new Error(`THPS4 ${THPS4_MENU_QB}: ${THPS4_MENU_SCRIPT} not found`);
    const item = qb.checksum("main_menu_add_item");
    const rows: MenuRow[] = [];
    const live: boolean[] = [];
    const running = (): boolean => live.every((x) => x);
    let i = at + 2;
    let lineStart = true;
    while (i < toks.length && toks[i]!.t !== 0x24) {
        const { t, p } = toks[i]!;
        if (t === 0x01 || t === 0x02) {
            lineStart = true;
            i++;
            continue;
        }
        if (lineStart && t === 0x25) {
            // if <condition>: its words up to the line's end, looked up in CONDITIONS (one it hasn't: true)
            const words: string[] = [];
            let not = false;
            i++;
            while (i < toks.length && toks[i]!.t !== 0x01 && toks[i]!.t !== 0x02) {
                if (toks[i]!.t === 0x39) not = !not;
                else if (toks[i]!.t === 0x16) words.push((names.get(u32(toks[i]!.p)) ?? "").toLowerCase());
                i++;
            }
            const known = CONDITIONS[words.join("_")];
            live.push(known === undefined ? true : known !== not);
            continue;
        }
        if (lineStart && t === 0x26) {
            live.push(!live.pop()!);
            i++;
            continue;
        }
        if (lineStart && t === 0x28) {
            live.pop();
            i++;
            continue;
        }
        lineStart = false;
        if (t === 0x16 && u32(p) === item && toks[i + 1]?.t === 0x03) {
            const [value, next] = readValue(toks, i + 1);
            i = next;
            if (!running() || !(value instanceof Struct)) continue;
            const text = value.get("text");
            const params = value.get("pad_choose_params");
            const target = params instanceof Struct ? nameOf(params.get("new_menu_script"), names) : undefined;
            if (typeof text !== "string" || target === undefined) continue;
            rows.push({ text, action: THPS4_SCRIPTS[target.toLowerCase()], source: target, script: target });
            continue;
        }
        i++;
    }
    return rows;
}

// --- a career's rows -------------------------------------------------------------------------------------------------

// The rows of a game's career menu from its staged scripts folder (none for a game without a reader). The level list
// and Back are the career list's own: left out here.
export function careerMenuRows(game: string, scripts: string): MenuRow[] | undefined {
    const reader =
        game.toUpperCase() === "THPS3"
            ? { file: THPS3_MENU_QB, read: readThps3Menu }
            : game.toUpperCase() === "THPS4"
              ? { file: THPS4_MENU_QB, read: readThps4Menu }
              : undefined;
    if (reader === undefined || !fs.existsSync(scripts)) return undefined;
    const file = findCaseless(scripts, reader.file);
    if (file === null) return undefined;
    // (round CASSETTE: but a career whose level select is its game's 3D models keeps its Play Level row - the models'
    // screen, levelSelectModels)
    const models = levelSelectModels(game, scripts) !== undefined;
    const rows = reader
        .read(fs.readFileSync(file))
        .filter((r) => (models || r.action !== "levels") && r.action !== "back");
    // (round T3CHEATS) THPS3's Options rows that are the career's (THPS3_OPTION_LINKS)
    const options = game.toUpperCase() === "THPS3" ? findCaseless(scripts, THPS3_OPTIONS_QB) : null;
    if (options !== null)
        rows.push(
            ...readThps3Menu(fs.readFileSync(options), THPS3_OPTIONS_ID, THPS3_OPTION_LINKS, THPS3_OPTIONS_QB).filter(
                (r) => r.action !== undefined && r.action !== "back",
            ),
        );
    return rows;
}

// (round T3CAS8) The level a game's career Practice row skates: THPS4's Practice (skateshop.qb create_ss_menu's
// start_practice_run: SetPractice, the skater dropped in at TRG_SS_SkaterDropIn) runs in the level the front end is in -
// the level THPS4's start-up takes the game to (startup.qb startup_main_menu: `level_select_change_level level=<it>`).
// Its load script's name as the game names it (Load_SkateShop); undefined for a game without one.
export const THPS4_FRONT_END = {
    file: "startup.qb",
    script: "startup_main_menu",
    command: "level_select_change_level",
};
// (round CAREERFE) Each game's start of its front end - the statement taking the game to the level its front end runs
// in (a fact of its scripts): THPS4's above; THPS3's mainmenu.qb start_main_menu `Request_Level level=Load_SkateShop`
// (its main menu, career menu, level select, skater select and board shop all in its skate shop).
export const FRONT_END_STARTS: Readonly<Record<string, { file: string; script: string; command: string }>> = {
    THPS3: { file: THPS3_MENU_QB, script: "start_main_menu", command: "Request_Level" },
    THPS4: THPS4_FRONT_END,
};
// The level a game's front end ran in (its load script's name as the game names it - Load_SkateShop), undefined for a
// game without one (FRONT_END_STARTS).
export function careerFrontEndLevel(game: string, scripts: string): string | undefined {
    const start = FRONT_END_STARTS[game.toUpperCase()];
    if (start === undefined || !fs.existsSync(scripts)) return undefined;
    const file = findCaseless(scripts, start.file);
    if (file === null) return undefined;
    const { toks, names } = fileTokens(fs.readFileSync(file), true);
    const script = qb.checksum(start.script);
    const at = toks.findIndex((x, i) => x.t === 0x23 && toks[i + 1]?.t === 0x16 && u32(toks[i + 1]!.p) === script);
    if (at < 0) return undefined;
    const command = qb.checksum(start.command);
    const level = qb.checksum("level");
    for (let i = at + 2; i + 3 < toks.length && toks[i]!.t !== 0x24; i++) {
        if (toks[i]!.t !== 0x16 || u32(toks[i]!.p) !== command) continue;
        for (let j = i + 1; j + 2 < toks.length && toks[j]!.t !== 0x01 && toks[j]!.t !== 0x02; j++)
            if (toks[j]!.t === 0x16 && u32(toks[j]!.p) === level && toks[j + 1]!.t === 0x07 && toks[j + 2]!.t === 0x16)
                return nameOf(new Name(u32(toks[j + 2]!.p)), names);
    }
    return undefined;
}
// A career menu's Practice row skates its game's front-end level (THPS4's start_practice_run - above).
export const careerPracticeLevel = careerFrontEndLevel;

// (round CAREERPLAY) The actions that start a mode of their game in a level (Practice: THPS4's skater skating its skate
// shop): the row's script (`source`) is the game's own start of that mode - in THPS4 it ran in the level already loaded
// (start_practice_run: the skater camera back from the menu's camera anim, the skater dropped in, Start its pause). The
// port loads the level, then runs the game's script (career_tricks.ts brings it; ported_careers.ts
// ported_career_mode_start) - a mode started by loading its level alone keeps whatever the level sets up for its game's
// front end (the skate shop's restart plays its menu camera, held, and a held camera refuses the pause).
export const MODE_ACTIONS: ReadonlySet<MenuAction> = new Set<MenuAction>(["practice"]);
export function modeStarts(rows: readonly MenuRow[]): string[] {
    return [...new Set(rows.filter((r) => r.action !== undefined && MODE_ACTIONS.has(r.action)).map((r) => r.source))];
}

// (round CAREERPLAY) The port's screen of each action the career's menu opens (ported_careers.ts ported_career_menu_row)
// where it is a script of its own; a brought script's call of its game's screen for the action (the deck page's way back
// calls create_secrets_menu - THPS4's shop) runs the port's (career_cas.ts `screens`). (round CAREERPLAY2) The
// appearance action - THPS4's skateshop_create_cas_menu, its Create-a-Skater screen - is the career's own entry to its
// Create-a-Skater with its game's screen built (career_cas.ts casEnter), named by the set: not listed here.
export const ACTION_SCREENS: Readonly<Partial<Record<MenuAction, string>>> = {
    cash: "ported_career_shop",
    progress: "ported_career_progress_menu_create",
};
// And the pages inside those screens the port has pages of: THPS4's Create-a-Skater main page (skateshop.qb
// edit_skater_create_main_menu - its pages' way back) is the port's CAS main page, THUG2's create_edit_skater_menu with the
// career's categories (it focuses THUG2's category bar again, which a page of its game's run in its game's screen
// unfocused - career_cas.ts casScreen); THPS4's shop list (secrets_menu.qb create_secrets_sub_menu index=<n>, the
// secret_types list n - its buy dialogs' way back) the port's list (ported_career_shop_list, the shop's list n: the
// converter reads the lists in secret_types' order).
export const THPS4_PAGES: Readonly<Record<string, string>> = {
    edit_skater_create_main_menu: "create_edit_skater_menu",
    create_secrets_sub_menu: "ported_career_shop_list",
};
export function menuScreenScripts(game: string): Map<string, string> {
    const thps4 = game.toUpperCase() === "THPS4";
    const scripts = thps4 ? THPS4_SCRIPTS : {};
    const out = new Map<string, string>();
    for (const [script, action] of Object.entries(scripts)) {
        const to = ACTION_SCREENS[action];
        if (to !== undefined) out.set(script, to);
    }
    for (const [script, to] of Object.entries(thps4 ? THPS4_PAGES : {})) out.set(script, to);
    return out;
}
// (round CAREERSHOP2) Its game's screen scripts (career_front_end.ts): its career menu's (`menu`), each action's
// (THPS4_SCRIPTS) and its Create-a-Skater main page's (THPS4_PAGES' page for create_edit_skater_menu); undefined for a
// game without a menu reader.
// (round CAREERFE) THPS3's: its career menu's - the script its main menu's row opening it ran (mainmenu.qb frontend_menu's
// `link=career_menu target="SetCareerMode"`, whose MainMenuToPlayer1CamAnim plays Cam_MainMenu01_Anim) -, each row's
// action its `target` (Play Level's Player1ToLevelSelectCamAnim, Change Board's Player1ToBoardshop...; a row without one
// - Choose Skater, Edit Tricks - keeps the menu's place, as THPS3's did), Create-a-Skater's main page its Change
// Appearance row's.
export const THPS3_FRONT_MENU = { id: "frontend_menu", link: THPS3_MENU_ID };
// (round T4SEL, port decision D-126 - the user's design change) Screens of a career's front end standing where another
// of its game's screens stood: THPS4's skater select (launch_select_skater_menu: SS_SkaterChoosing at
// TRG_SS_SkaterChoosing, by the half-pipe) stands at its Edit Skater - the skater where its Clothes and Gear put him
// (skateshop_create_cas_menu: TRG_SS_Appearance), its camera its Create-a-Skater main page's (edit_skater_create_main_menu:
// SS_Appearance). Screen -> the screens whose place (node and camera) it takes, in order.
export const PLACED_AS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
    THPS4: { skater: ["appearance", "casMain"] },
};

export function frontEndScreens(
    game: string,
    rows: readonly MenuRow[] = [],
    scripts = "",
): { screens: Map<string, string>; casMain: string; backs: Map<string, string> } | undefined {
    if (game.toUpperCase() === "THPS3") {
        const file = scripts ? findCaseless(scripts, THPS3_MENU_QB) : null;
        if (file === null) return undefined;
        const data = fs.readFileSync(file);
        const opener = readThps3Menu(data, THPS3_FRONT_MENU.id, {}).find(
            (r) => r.source.toLowerCase() === THPS3_FRONT_MENU.link,
        )?.script;
        const casMain = rows.find((r) => r.action === "appearance")?.script;
        if (opener === undefined || casMain === undefined) return undefined;
        const screens = new Map<string, string>([["menu", opener]]);
        // (round CAREERFE2) and its level select's (the career's list's level lane - the rows leave it out), each screen's
        // way back (its menu's back event handler: BoardshopBackOut, LevelSelectBackOut)
        const all = [...rows, ...readThps3Menu(data).filter((r) => r.action === "levels")];
        const backs = new Map<string, string>();
        for (const r of all) {
            if (r.action === undefined || r.script === undefined || screens.has(r.action)) continue;
            screens.set(r.action, r.script);
            const back = thps3MenuBack(scripts, r.source);
            if (back !== undefined) backs.set(r.action, back);
        }
        return { screens, casMain, backs };
    }
    if (game.toUpperCase() !== "THPS4") return undefined;
    const screens = new Map<string, string>([["menu", THPS4_MENU_SCRIPT]]);
    for (const [script, action] of Object.entries(THPS4_SCRIPTS)) if (!screens.has(action)) screens.set(action, script);
    const casMain = Object.entries(THPS4_PAGES).find(([, to]) => to === "create_edit_skater_menu")?.[0];
    if (casMain === undefined) return undefined;
    return { screens, casMain, backs: new Map() };
}
// (round CAREERPLAY2) Its game's script for the appearance action (THPS4's skateshop_create_cas_menu), undefined none.
export function appearanceScript(game: string): string | undefined {
    const scripts = game.toUpperCase() === "THPS4" ? THPS4_SCRIPTS : {};
    return Object.entries(scripts).find(([, action]) => action === "appearance")?.[0];
}

// The rows as the careers entry's `menu=[...]` (NeverScript): text and action (none: `action=unknown`).
export function menuRowsNs(rows: readonly MenuRow[]): string {
    const q = (s: string): string => `"${s.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
    return `menu=[${rows.map((r) => `{text=${q(r.text)} action=${r.action ?? "unknown"}}`).join(" ")}]`;
}

// A report line: the rows and which the port runs.
export function menuReport(rows: readonly MenuRow[]): string {
    return rows
        .map(
            (r) =>
                `${r.text} (${r.action ?? `? ${r.source}`}${
                    r.action !== undefined && !RUNS.has(r.action)
                        ? `, not run yet: ${NOT_RUN_WHY[r.action] ?? "no port of its screen"}`
                        : ""
                })`,
        )
        .join(", ");
}
