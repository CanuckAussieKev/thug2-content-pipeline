// NOT ORIGINAL - (round T3CAS2) THPS3's own Create-a-Skater in a ported THPS3 career: its skater bodies, parts, pros and
// Edit Skater pages as a career CAS set (career_cas.ts' CasSet - the same `<id>_cas_set` global the engine installs over
// THUG2's while the career runs).
//
// THPS3's CAS data isn't THUG2-shaped (THPS4's is, career_cas.ts copies it), so this translates it - each rule from what
// THPS3 does with the data (THPS3.exe's InitSkaterModel 0x004B6FC0, the round T3CAS survey, out\t3cas.md):
//   - bodies: full_optionset_list's body types (male, female and the secret ones), each its basicmesh and its optionset
//     (the part arrays: cas_male_options = {head=[...] torso=[...] shoes=shared_shoes ...}). The basicmesh is the part
//     `<id>_body` (an option per body type, desc_id = the body type) and its board atomic the part `board` (THUG2 hides the
//     geom of that name off the board - thps3_peds.boardAtomics);
//   - parts: per optionset and category (editable_cas_options' array_name) a part array `<id>_<set>_<category>` (set: m,
//     f, or the optionset's own name), listed in master_editable_list in editable_cas_options' order after the body and
//     the board - THPS3's order of adding parts, which its removal follows (the converter's .cas version 3);
//   - an option: desc -> desc_id (and frontend_desc), mesh (a string or a list: mesh, mesh1...) -> the converted model,
//     flags={...} and bare flags -> bare flags (PartGotFlag), hidden kept, onlywith=X -> only_with=[X], notwith=X ->
//     only_with = every other skater of the roster (THUG2's menus test only_with against the skater's name), UnlockFlag
//     -> unlock_flag;
//   - textures: `texture` (a structure {image_dir replace with}, or a string the option's `target` script is given),
//     `textures` [...], and the target script (AddMaleHead1, set_male_skintone_2, replace_boardsdown...) run here on
//     the option's parameters (evalTarget): each ReplaceSkinTexture a THUG2 replace / with / in=earlier slot (THPS3
//     replaces in the model as built so far - the parts before it and its own, the engine's in=earlier), its picture (Data\<image_dir>\<with>) converted; SetSkaterHSV the option's default_h / s / v
//     (the part's colour while the skater keeps the default) and the body's (its disqualify_script sets the body's
//     colour to it - SetSkaterHSV colours the skin);
//   - exceptions (the body type's exception_table: cas_general_exceptions / cas_skaterx_exceptions): one script on the
//     body's option, run before any part is added (THUG2's ModelRunScript pass), every condition tested against the
//     appearance as chosen first, then the parts disqualified (THPS3 doesn't cascade them);
//   - by the head (round T3CAS3): THPS3 gives an option's target and meshscript the HEAD option's flags (THPS3.exe
//     0x004B6F70), so a jaw's apply_beard (ApplyMesh of the light / tan / dark mesh by the head's face flag) and a hair's
//     replace_male_skullcap (ForEachIn male_skullcap_list: the face texture replaced by the skullcap of the head's skin
//     flag) come out by the head chosen: each option made once per head option of its set; where the heads' results
//     differ, a hidden variant per result (`<desc> (n)`), the body's script choosing the one for the head chosen;
//   - the roster: master_skater_list as THUG2 reads it - profile=<appearance> -> default_appearance, is_male from the
//     body type's frontenddesc, skater_family (career_cas.withFamilies), first_name from display_name;
//     the appearances (body_type={value=male} head={desc=...} ...) with THUG2's part names;
//   - Edit Skater: THPS3's pages (casmenu.qb cas_heads_children...: a row per part's options menu - `link` =
//     editable_cas_options' options_menu_name - or colour menu) as edit_skater_categories and their option lists.
// What it can't do yet is listed in the report (counts) and the round's record.

import * as fs from "node:fs";
import * as path from "node:path";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import * as thug2Col from "thug2-level-converter-core/level_port/thug2_col.ts";
import * as thug2Scene from "thug2-level-converter-core/level_port/thug2_scene.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import * as thps3Peds from "thug2-thps3-level-converter/thps3_levels/thps3_peds.ts";
import * as thps3Skin from "thug2-thps3-level-converter/thps3_levels/thps3_skin.ts";
import type { RebindStats } from "../retarget/rebind.ts";
import * as thps3Skater from "../retarget/thps3_skater.ts";
import type { OwnSkater } from "../thps4_skater/own_skeleton.ts";
import {
    APPEARANCE_INIT,
    CATEGORIES,
    CATEGORY_ICONS,
    type CasSet,
    type Decompile,
    modelFolder,
    nonlocalBonesField,
    SKATER_ASSET_INFO,
    setGlobal,
    textureFolder,
    thug2Roster,
} from "./career_cas.ts";
import {
    BODY_SHAPE,
    bodyShape,
    bodyShapeNs,
    bodyShapeScript,
    bodyShapeScriptNs,
    DEFAULT_MODE,
    evalScalingMode,
    numberOf,
    readWeightTable,
    type ScalingMode,
    WEIGHT_TABLE,
} from "./career_cas_thps3_body.ts";
import { DONE_ROWS, doneNs, doneRows, doneScript, ICON_KB } from "./career_cas_thps3_done.ts";
import {
    GENERAL_ROWS,
    type GeneralBody,
    generalNs,
    generalRows,
    generalScript,
    KEYBOARDS_SCRIPT,
    MENUS_SCRIPT,
    PER_INCH,
    PER_POUND,
    readGeneralMenus,
} from "./career_cas_thps3_general.ts";
import { NEVERSOFT_LIST, neversoftListText, neversoftScripts, portScript } from "./career_cas_thps3_neversoft.ts";
import { careerGlobal, changedGlobals, readSources } from "./career_cheats.ts";
import { nativeImg } from "./loading_art.ts";
import { readPngBgra } from "./ported_career_hud.ts";

// --- THPS3's globals ------------------------------------------------------------------------------------------------

export interface Source {
    globals: Map<number, qb.QbValue>;
    names: Map<number, string>;
    scripts: Scripts; // a script's body's lines (NeverScript), by name (any case)
}
// (a script's lines, its file decompiled when first asked for)
export type Scripts = (name: string) => readonly string[] | undefined;

export function readSource(folder: string, decompile: Decompile): Source {
    const globals = new Map<number, qb.QbValue>();
    const names = new Map<number, string>();
    const where = new Map<number, string>(); // script -> its file
    const decompiled = new Map<string, Map<string, string[]>>();
    for (const file of fs
        .readdirSync(folder)
        .filter((n) => n.toLowerCase().endsWith(".qb"))
        .sort()) {
        const data = fs.readFileSync(path.join(folder, file));
        try {
            const parsed = new qb.QbFile(data, file, qb.RANDOM_WEIGHTS.thps3);
            for (const [k, v] of parsed.names) names.set(k, v);
            for (const [k, v] of parsed.globals) globals.set(k.value, v);
        } catch {
            // (a file the core's reader can't read: its scripts still are, below)
        }
        for (const k of scriptPort.scriptsDefinedIn(data, "thps3")) where.set(k, file);
    }
    // (round T3CHEATS3) a structure's includes as THPS3 reads them: an unnamed name of a global structure in a structure
    // (an option list's `{JA_head_structure}`, a hair's `{JA_hair_exception}` - iniskater_team.qb's Neversoft heads)
    // is that structure's fields
    for (const [k, v] of globals) globals.set(k, withIncludes(v, globals));
    const scripts: Scripts = (name) => {
        const file = where.get(qb.checksum(name));
        if (file === undefined) return undefined;
        let bodies = decompiled.get(file);
        if (bodies === undefined) {
            bodies = scriptBodies(decompile(fs.readFileSync(path.join(folder, file)), file));
            decompiled.set(file, bodies);
        }
        return bodies.get(name.toLowerCase());
    };
    return { globals, names, scripts };
}

// (round T3CHEATS3) `value` with its structures' includes in place, all the way down: an entry without a key whose value
// names a global structure is that structure's entries (its own includes too); a key given twice, the later's value in
// the later's place (THPS3's structure adds a component over one of the same name). Other unnamed names (bare flags,
// `hidden`) stay.
export function withIncludes(
    value: qb.QbValue,
    globals: ReadonlyMap<number, qb.QbValue>,
    seen: ReadonlySet<number> = new Set(),
): qb.QbValue {
    if (Array.isArray(value)) return value.map((v) => withIncludes(v, globals, seen));
    if (!(value instanceof qb.Struct)) return value;
    const out: qb.Entry[] = [];
    for (const [k, v] of value.entries) {
        const included = k === null && v instanceof qb.Name && !seen.has(v.value) ? globals.get(v.value) : undefined;
        if (included instanceof qb.Struct && v instanceof qb.Name) {
            const inner = withIncludes(included, globals, new Set([...seen, v.value])) as qb.Struct;
            out.push(...inner.entries);
        } else out.push([k, withIncludes(v, globals, seen)]);
    }
    const last = new Map<number, number>();
    out.forEach(([k], i) => {
        if (k !== null) last.set(k.value, i);
    });
    return new qb.Struct(out.filter(([k], i) => k === null || last.get(k.value) === i));
}

// A NeverScript file's scripts: `script <name> {` up to the `}` at column 0.
export function scriptBodies(text: string): Map<string, string[]> {
    const out = new Map<string, string[]>();
    let name: string | null = null;
    let body: string[] = [];
    for (const line of text.split("\n")) {
        const head = /^script ([A-Za-z0-9_]+) \{/.exec(line);
        if (head) {
            name = head[1]!.toLowerCase();
            body = [];
            continue;
        }
        if (name === null) continue;
        if (/^\}/.test(line)) {
            out.set(name, body);
            name = null;
            continue;
        }
        body.push(line.trim());
    }
    return out;
}

const key = (k: qb.Name | null): number => k?.value ?? 0;
function fieldOf(s: qb.Struct, name: string): qb.QbValue | undefined {
    return s.get(name);
}
function textOf(v: qb.QbValue | undefined): string | undefined {
    return typeof v === "string" ? v : undefined;
}
// A structure's bare flags (`hidden`) and the flags of its flags={...}.
export function flagsOf(s: qb.Struct): number[] {
    const out: number[] = [];
    for (const [k, v] of s.entries) if (k === null && v instanceof qb.Name) out.push(v.value);
    const f = s.get("flags");
    if (f instanceof qb.Struct)
        for (const [k, v] of f.entries) if (k === null && v instanceof qb.Name) out.push(v.value);
    return out;
}

// --- the target scripts, run on an option's parameters --------------------------------------------------------------

export interface Swap {
    replace: string; // the texture's name in the model (with .png)
    with: string; // the picture: <image_dir>/<name>, as THPS3 names it
}
export interface TargetResult {
    swaps: Swap[];
    hsv?: { h: number; s: number; v: number };
    dynamic: string[]; // statements it couldn't run here (a script that depends on more than the option: skullcaps...)
}
type Params = Map<string, string | number | boolean>;
// (round T3CAS3) what an option makes for a head (buildThps3CasSet's made): swaps, colour, THPS3 mesh paths
interface Made {
    swaps: Swap[];
    hsv: TargetResult["hsv"];
    meshes: string[];
    dynamic: string[];
}
// a global list's entries as parameters (ForEachIn's)
export type Lists = (name: string) => Params[] | undefined;

// A statement's parameters: name=value pairs ("text", numbers, <param>, names) and bare names; `{...}` taken apart.
export function statementParams(text: string, params: Params): Params {
    const out: Params = new Map();
    const bare = text.replace(/[{}]/g, " ");
    for (const m of bare.matchAll(
        /([A-Za-z_][A-Za-z0-9_]*)=("(?:[^"\\]|\\.)*"|<[A-Za-z0-9_]+>|[-0-9.]+|[A-Za-z_][A-Za-z0-9_]*)/g,
    )) {
        const raw = m[2]!;
        let value: string | number | boolean | undefined;
        if (raw.startsWith('"')) value = raw.slice(1, -1).replaceAll("\\\\", "\\");
        else if (raw.startsWith("<")) value = params.get(raw.slice(1, -1).toLowerCase());
        else if (/^[-0-9.]+$/.test(raw)) value = Number(raw);
        else value = raw;
        if (value !== undefined) out.set(m[1]!.toLowerCase(), value);
    }
    if (/<\.\.\.>/.test(text)) for (const [k, v] of params) if (!out.has(k)) out.set(k, v);
    return out;
}

// The script `name` run on `params` (lower-case keys; a flag is true): the texture swaps and colour it makes. Commands
// it knows: ReplaceSkinTexture, SetSkaterHSV, VerifyParam / script_assert (nothing here), `if GotParam x` / else, and
// calls of the source's scripts; anything else is `dynamic`.
export function evalTarget(scripts: Scripts, name: string, params: Params, lists?: Lists): TargetResult {
    const out: TargetResult = { swaps: [], dynamic: [] };
    const run = (script: string, p: Params, depth: number): void => {
        const body = scripts(script);
        if (body === undefined || depth > 8) {
            out.dynamic.push(script);
            return;
        }
        // (if / else blocks: a stack of whether the lines run)
        const live: boolean[] = [];
        const running = (): boolean => live.every((x) => x);
        for (const line of body) {
            if (line === "" || line === "}") {
                if (line === "}") live.pop();
                continue;
            }
            const cond = /^if (NOT )?GotParam (<?)([A-Za-z0-9_]+)>? \{$/.exec(line);
            if (cond) {
                const named = cond[2] ? String(p.get(cond[3]!.toLowerCase()) ?? "") : cond[3]!;
                const has = p.has(named.toLowerCase());
                live.push(cond[1] ? !has : has);
                continue;
            }
            if (/^\} else \{$/.test(line)) {
                live.push(!live.pop()!);
                continue;
            }
            if (/^if /.test(line)) {
                // (a condition it can't test: the block doesn't run, and that is noted)
                if (running()) out.dynamic.push(`${script}: ${line}`);
                live.push(false);
                continue;
            }
            if (!running()) continue;
            const word = /^([A-Za-z0-9_]+)\b(.*)$/.exec(line);
            if (!word) continue;
            const command = word[1]!;
            const args = statementParams(word[2]!, p);
            const lower = command.toLowerCase();
            if (lower === "verifyparam" || lower === "script_assert") continue;
            // (round T3CAS6) a target's scaling (the female skin tones' apply_normal_mode: ResetScale, SetObjectScale)
            // is undone: InitSkaterModel scales the model by its scaling_mode after every part's target has run
            // (THPS3.exe 0x004B6FC0 -> 0x004B7B10 last) - the body's scaling is career_cas_thps3_body.ts'
            if (lower === "resetscale" || lower === "setobjectscale" || lower === "applyscale") continue;
            if (lower === "foreachin") {
                // ForEachIn <list> do=<script> params=<...>: the script run on each entry with the parameters given
                const listName = /^\s*([A-Za-z0-9_]+)/.exec(word[2]!)?.[1];
                const entries = listName === undefined ? undefined : lists?.(listName);
                const target = args.get("do");
                if (entries === undefined || typeof target !== "string") {
                    out.dynamic.push(`${script}: ${line}`);
                    continue;
                }
                for (const e of entries) run(target, new Map([...p, ...e]), depth + 1);
                continue;
            }
            if (lower === "replaceskintexture") {
                const replace = args.get("replace");
                const w = args.get("with");
                const dir = args.get("image_dir");
                if (typeof replace === "string" && typeof w === "string")
                    out.swaps.push({ replace, with: typeof dir === "string" ? `${dir}/${w}` : w });
                else out.dynamic.push(`${script}: ${line}`);
                continue;
            }
            if (lower === "setskaterhsv") {
                out.hsv = {
                    h: Number(args.get("h") ?? 0),
                    s: Number(args.get("s") ?? 0),
                    v: Number(args.get("v") ?? 0),
                };
                continue;
            }
            run(command, args, depth + 1);
        }
    };
    run(name, params, 0);
    return out;
}

// --- the set --------------------------------------------------------------------------------------------------------

// (round T3CAS3) THUG2's colour menu's range globals and THPS3's (casmenu.qb) of the same meaning
export const HSV_RANGES: readonly (readonly [string, string])[] = [
    ["colormenu_min_saturation", "cas_min_saturation"],
    ["colormenu_max_saturation", "cas_max_saturation"],
    ["colormenu_min_value", "cas_min_value"],
    ["colormenu_max_value", "cas_max_value"],
];
// the colour byte that leaves a texture as it is (src/engine/gfx/model_geoms.cpp v_in_thug2_scale): RenderWare's 255
export const COLOUR_UNCHANGED = "cas_colour_unchanged";
export const THPS3_COLOUR_UNCHANGED = 255;
export const OPTIONSET_LIST = "full_optionset_list";
export const EDITABLE = "editable_cas_options";
// (round T3LOAD2) THPS3's Reset Appearance (ResetDefaultAppearance 0x0041B3C0 -> 0x004BDA50 -> 0x004BBED0 / 0x004B58E0):
// the appearance cleared to appearance_reset_structure, appearance_default_male put on, then the skater's own (a pro's
// profile, another skater its body's defaultprofile) - the names THPS3.exe reads
export const RESET = { structure: "appearance_reset_structure", base: "appearance_default_male" } as const;
// (round T3LOAD2) THPS3's Randomize appearance (RandomizeAppearance 0x0041B510 -> 0x004BDBC0 / 0x004B59A0 / 0x004B5B80):
// boardup and boarddown never changed, head kept on a pro or a head-locked skater, then (neither) a weight and a height
// drawn between these globals - the names THPS3.exe reads
export const RANDOM = {
    fixed: ["boardup", "boarddown"],
    locked: "head",
    weight: ["cas_min_weight", "cas_max_weight"],
    height: ["cas_min_height", "cas_max_height"],
} as const;

interface Body {
    type: string; // bodytype (male, female, demoness...)
    basicmesh: string; // models/skater_m/skater_m.skn
    optionset: string; // cas_male_options
    set: string; // the parts' name in the set: m, f or the optionset's own (demoness...)
    male: boolean; // frontenddesc "Male"
    exceptions: string | undefined; // exception_table
    desc: string; // (round T3CAS6) frontenddesc
    defaultProfile: string | undefined; // (round T3CAS6) defaultprofile: the appearance a Sex change gives
}
interface Category {
    name: string; // array_name
    hsv: boolean; // allow_edit_hsv
    menu: string | undefined; // options_menu_name
    colorMenu: string | undefined; // color_menu_name
    colorAs?: string; // (round T3CAS8) its colour menu under THUG2's own name for it (the Deck page's wheel_color_menu)
    probability?: number; // (round T3LOAD2) random_probability: how often Randomize appearance gives it an option
    menuAs?: string; // (round T3CAS8) its options menu under THUG2's own name for it (deck_graphic_menu, grip_tape_style_menu)
    // (round CAREERFE2) its camera's show script: the entry's flag names a global of show_anim / back_anim / reload_anim
    // (casmenu.qb cas_heads_anims = {show_anim="CASHeadCamAnim" ...}), included in it - its part's row's cam_anim_sub
    camera?: string;
}

// (round T3CAS8) THPS3's Change Board (boardselect.qb CreateBoardShopMenu: Change Deck, Griptape, Wheel Color) as THUG2's
// Create-a-Skater Deck page (mainmenu_cas.qb: edit_skater_create_options_menu options_array=edit_skater_deck_options -
// its rows' parts' option lists, and the row whose submenu is wheel_color_menu a colour menu): the set's own
// edit_skater_deck_options, a row per THPS3 boardshop row:
//   - Change Deck (ChangeToDeckMenu: THPS3's deck menu, the decks - shared_boardsdown's deck pictures, put on by
//     replace_boardsdown): the part boarddown; Griptape (ChangeToGripTapeMenu: the deck menu's grip tapes -
//     GripTapeMenuInfo's, shared_boardsup's): the part boardup (BOARDSHOP_PARTS) - their menus under THUG2's names for
//     the deck's and the grip tape's menus, which turn the skater's board to show its bottom / top (CasAI deck_bottom,
//     deck_top);
//   - Wheel Color (link wheel_color_menu): the colour of the part its sliders change (CreateWheelColorMenu:
//     change_color_property field_id=boarddown);
//   - a deck set is used by the skaters DeckMenuInfo names for it (CanBeUsedBy - "Unlock using Tony Hawk": Hawk's decks
//     are Hawk's, a created skater's are Custom's); a deck option names its set by a flag (shared_boardsdown's
//     {Hawk desc=...}): the set is the entry of that name's deck pictures (PreName - Junnosuke, Shin, Hiroki and
//     Sukehachi use Hawk's), so the option is only_with every skater an entry of those pictures names.
export const BOARDSHOP = {
    menu: "CreateBoardShopMenu",
    wheelMenu: "wheel_color_menu",
    wheelScript: "CreateWheelColorMenu",
    decks: "DeckMenuInfo",
    deckOptions: "edit_skater_deck_options",
};
export const BOARDSHOP_PARTS: Readonly<Record<string, { part: string; menu: string }>> = {
    changetodeckmenu: { part: "boarddown", menu: "deck_graphic_menu" },
    changetogriptapemenu: { part: "boardup", menu: "grip_tape_style_menu" },
};
export interface BoardshopRow {
    text: string;
    category: string;
    colour: boolean;
    menu: string; // THUG2's name for its menu
}
// The boardshop's rows (THPS3's order) from its menu script's text.
export function boardshopRows(menu: readonly string[], wheel: readonly string[]): BoardshopRow[] {
    const text = menu.join("\n");
    const field = /\bfield_id=([A-Za-z0-9_]+)/.exec(wheel.join("\n"))?.[1];
    const rows: BoardshopRow[] = [];
    for (const m of text.matchAll(/\{[^{}]*\btext="([^"]*)"[^{}]*\}/g)) {
        const row = m[0];
        const target = /\btarget="([A-Za-z0-9_]+)"/.exec(row)?.[1]?.toLowerCase();
        const part = target === undefined ? undefined : BOARDSHOP_PARTS[target];
        if (part !== undefined) rows.push({ text: m[1]!, category: part.part, colour: false, menu: part.menu });
        else if (new RegExp(`\\blink=${BOARDSHOP.wheelMenu}\\b`, "i").test(row) && field !== undefined)
            rows.push({ text: m[1]!, category: field, colour: true, menu: BOARDSHOP.wheelMenu });
    }
    return rows;
}
// Deck option flag (lower case) -> the skaters that may use it (DeckMenuInfo: CanBeUsedBy of every entry of the flag's
// entry's deck pictures).
export function deckUsers(info: qb.QbValue | undefined, names: ReadonlyMap<number, string>): Map<string, string[]> {
    const entries: { users: string[]; pre: string }[] = [];
    if (Array.isArray(info))
        for (const e of info) {
            if (!(e instanceof qb.Struct)) continue;
            const users = e.get("CanBeUsedBy");
            const pre = e.get("PreName");
            if (!Array.isArray(users) || typeof pre !== "string") continue;
            entries.push({
                users: users.filter((u): u is qb.Name => u instanceof qb.Name).map((u) => qb.nameText(u.value, names)),
                pre: pre.toLowerCase(),
            });
        }
    const out = new Map<string, string[]>();
    for (const e of entries)
        for (const u of e.users)
            out.set(
                u.toLowerCase(),
                entries.filter((x) => x.pre === e.pre).flatMap((x) => x.users),
            );
    return out;
}

// (round T3LOAD3) Each deck option's bit in its skater's DeckFlags: its place among the options with the same deck flag
// (a skater's name - DeckMenuInfo's CanBeUsedBy), counted over every entry as THPS3.exe 0x00446C40 counts them.
export function deckBitsOf(
    arr: readonly qb.QbValue[],
    decks: ReadonlyMap<string, string[]>,
    names: ReadonlyMap<number, string>,
): Map<qb.QbValue, number> {
    const seen = new Map<string, number>();
    const out = new Map<qb.QbValue, number>();
    for (const o of arr) {
        if (!(o instanceof qb.Struct)) continue;
        const flag = flagsOf(o)
            .map((f) => qb.nameText(f, names).toLowerCase())
            .find((f) => decks.has(f));
        if (flag === undefined) continue;
        const n = seen.get(flag) ?? 0;
        seen.set(flag, n + 1);
        out.set(o, n);
    }
    return out;
}

const nsString = (s: string): string => `"${s.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
const nsLocal = (s: string): string => `%${nsString(s)}`;
const nsName = (s: string): string => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(s) ? s : `\`${s.replaceAll("`", "")}\``);

// A model path of THPS3's (models/skater_m/Head_M_W_Bald.skn) as the overlay's mesh (models/<id>_cas/skater_m/
// head_m_w_bald.skin), and the part of it after models/.
const modelRel = (p: string): string =>
    p
        .replaceAll("\\", "/")
        .replace(/^models\//i, "")
        .replace(/\.skn$/i, "")
        .toLowerCase();
// A picture of THPS3's (textures/skater_m/CS_NH_M_bwn_hand.png) as the overlay's texture path without .png.
const textureRel = (p: string): string =>
    p
        .replaceAll("\\", "/")
        .replace(/^textures\//i, "")
        .replace(/\.png$/i, "")
        .toLowerCase();

export interface Thps3Counts {
    bodies: number;
    parts: number;
    options: number;
    variants: number; // meshscript variants made
    swaps: number;
    swapsOverSeven: string[]; // options with more texture swaps than THUG2's seven slots (the rest left out)
    swapsReachingLater: number; // swaps whose texture is also on a part added after the option's (THPS3: not replaced)
    dynamic: string[]; // target statements not run (by what they are)
    exceptions: number; // conditions made
    appearances: number;
    pros: number;
    categories: number;
    meshes: number;
    meshesMissing: string[];
    meshesUnread: string[];
    texturesMissing: string[]; // pictures not found
    materialTexturesMissing: string[]; // a model's material texture in neither its dictionary nor the skater's
    duplicates: number;
    unplaced: number;
    rebind: RebindStats;
    leftOut: string[]; // what THPS3's CAS has that the set doesn't carry yet
}

export function buildThps3CasSet(
    id: string,
    folder: string,
    install: string,
    own: OwnSkater,
    decompile: Decompile,
): CasSet {
    const src = readSource(folder, decompile);
    const g = (name: string): qb.QbValue | undefined => src.globals.get(qb.checksum(name));
    const report: string[] = [];
    const leftOut: string[] = [];
    const dynamicSeen = new Map<string, number>();
    const listOf: Lists = (name) => {
        const v = g(name);
        if (!Array.isArray(v)) return undefined;
        return v
            .filter((e): e is qb.Struct => e instanceof qb.Struct)
            .map((e) => {
                const p: Params = new Map();
                for (const [k, x] of e.entries) {
                    if (k === null) {
                        if (x instanceof qb.Name) p.set(qb.nameText(x.value, src.names).toLowerCase(), true);
                        continue;
                    }
                    const n = qb.nameText(k.value, src.names).toLowerCase();
                    if (typeof x === "string" || typeof x === "number") p.set(n, x);
                    else if (x instanceof qb.Name) p.set(n, qb.nameText(x.value, src.names));
                }
                return p;
            });
    };

    // bodies
    const list = g(OPTIONSET_LIST);
    if (!Array.isArray(list)) throw new Error(`THPS3: no ${OPTIONSET_LIST}`);
    const bodies: Body[] = [];
    for (const e of list) {
        if (!(e instanceof qb.Struct)) continue;
        const type = e.get("bodytype");
        const meshName = e.get("basicmesh");
        const mesh = meshName instanceof qb.Name ? textOf(src.globals.get(meshName.value)) : textOf(meshName);
        const optionset = textOf(e.get("optionset"));
        if (!(type instanceof qb.Name) || mesh === undefined || optionset === undefined) continue;
        const typeName = qb.nameText(type.value, src.names);
        const table = e.get("exception_table");
        bodies.push({
            type: typeName,
            basicmesh: mesh,
            optionset,
            set:
                optionset.toLowerCase() === "cas_male_options"
                    ? "m"
                    : optionset.toLowerCase() === "cas_female_options"
                      ? "f"
                      : optionset
                            .toLowerCase()
                            .replace(/^cas_/, "")
                            .replace(/_options$/, ""),
            male: textOf(e.get("frontenddesc"))?.toLowerCase() !== "female",
            exceptions: table instanceof qb.Name ? qb.nameText(table.value, src.names) : undefined,
            desc: textOf(e.get("frontenddesc")) ?? typeName,
            defaultProfile: (() => {
                const d = e.get("defaultprofile");
                return d instanceof qb.Name ? qb.nameText(d.value, src.names) : undefined;
            })(),
        });
    }
    // categories, in THPS3's order of adding
    const editable = g(EDITABLE);
    if (!Array.isArray(editable)) throw new Error(`THPS3: no ${EDITABLE}`);
    const categories: Category[] = [];
    for (const e of editable) {
        if (!(e instanceof qb.Struct)) continue;
        const name = e.get("array_name");
        if (!(name instanceof qb.Name)) continue;
        const nameText = (v: qb.QbValue | undefined): string | undefined =>
            v instanceof qb.Name ? qb.nameText(v.value, src.names) : undefined;
        // (round CAREERFE2) its camera's show script - the global its flag names, included (readSource withIncludes)
        const show = e.get("show_anim");
        const camera = typeof show === "string" ? show : undefined;
        categories.push({
            name: qb.nameText(name.value, src.names),
            hsv: e.hasFlag("allow_edit_hsv"),
            ...(camera === undefined ? {} : { camera }),
            menu: nameText(e.get("options_menu_name")),
            colorMenu: nameText(e.get("color_menu_name")),
            ...(typeof e.get("random_probability") === "number"
                ? { probability: e.get("random_probability") as number }
                : {}),
        });
    }
    const partName = (set: string, category: string): string => `${id}_${set}_${category}`.toLowerCase();
    const bodyPart = `${id}_body`;
    const submenu = (menu: string): string => `${id}_${menu}`;
    // (round T3CAS8) Change Board: its rows' parts get option menus of their own, the wheel's part THUG2's wheel colour
    const boardshop = boardshopRows(src.scripts(BOARDSHOP.menu) ?? [], src.scripts(BOARDSHOP.wheelScript) ?? []);
    for (const row of boardshop) {
        const c = categories.find((x) => x.name.toLowerCase() === row.category.toLowerCase());
        if (c === undefined) continue;
        if (row.colour && c.hsv) {
            c.colorMenu = row.menu;
            c.colorAs = row.menu;
        } else if (!row.colour && c.menu === undefined) {
            c.menu = row.menu;
            c.menuAs = row.menu;
        }
    }
    const decks = deckUsers(g(BOARDSHOP.decks), src.names);
    const deckPart = boardshop.find(
        (r) => !r.colour && BOARDSHOP_PARTS.changetodeckmenu?.part === r.category,
    )?.category;

    // the roster's names (notwith: every other skater)
    const roster = g("master_skater_list");
    const skaterNames: string[] = [];
    if (Array.isArray(roster))
        for (const e of roster)
            if (e instanceof qb.Struct) {
                const n = e.get("name");
                if (n instanceof qb.Name) skaterNames.push(qb.nameText(n.value, src.names));
            }

    // --- models (converted once each) ---
    const data = findCaseless(install, "Data");
    if (data === null) throw new Error(`${install}: no Data folder`);
    const baseModel = thps3Skater.readModel(data);
    const { height } = thps3Skater.thps3Skeleton(baseModel);
    // (round T3CAS8: no rebind - the parts are on THPS3's own skeleton)
    const rebindStats: RebindStats = { vertices: 0, worst: 0, mean: 0 };
    const files = new Map<string, Buffer>();
    const meshesMissing: string[] = [];
    const meshesUnread: string[] = [];
    const materialMissing = new Set<string>();
    const modelTextures = new Map<string, Set<string>>(); // overlay mesh -> its textures' names (lower case)
    // (round T3CAS4) overlay mesh (.skin) -> its materials by whether THPS3 colours them (convertCasPart tinted / untinted)
    const modelTints = new Map<string, { tinted: string[]; untinted: string[] }>();
    let duplicates = 0;
    let unplaced = 0;
    const emptyCol = thug2Col.writeCol({ objects: [], pad: 0 });
    const sharedTdx = (() => {
        const file = findCaseless(data, ...thps3Skater.MODEL);
        return file === null ? [] : thps3Peds.readTdxBeside(file);
    })();
    // a model: its overlay mesh path, or undefined when it can't be had
    const converted = new Map<string, string | undefined>();
    const model = (thps3Path: string, atomics?: "board" | "body"): string | undefined => {
        const rel = modelRel(thps3Path) + (atomics === "board" ? "_board" : "");
        if (converted.has(rel)) return converted.get(rel);
        const parts = modelRel(thps3Path).split("/");
        const dir = findCaseless(data, "Models", ...parts.slice(0, -1));
        const want = `${parts.at(-1)!}.skn`;
        const file = dir === null ? undefined : fs.readdirSync(dir).find((f) => f.toLowerCase() === want);
        if (dir === null || file === undefined) {
            meshesMissing.push(thps3Path);
            converted.set(rel, undefined);
            return undefined;
        }
        const mesh = `${modelFolder(id)}/${rel}`;
        try {
            const skn = thps3Skin.readSkn(fs.readFileSync(path.join(dir, file)), file);
            let take: number[] | undefined;
            if (atomics !== undefined) {
                const board = thps3Peds.boardAtomics(skn, thps3Skater.BONES.bone_board_root as number);
                take = atomics === "board" ? board : skn.parts.map((_, k) => k).filter((k) => !board.includes(k));
            }
            const part = thps3Peds.convertCasPart(path.join(dir, file), baseModel, sharedTdx, height, mesh, take);
            duplicates += part.duplicates;
            unplaced += part.unplaced;
            for (const m of part.missing) materialMissing.add(`${rel}: ${m}`);
            const skin = thug2Scene.writeScene(onOwnSkeleton(part.scene));
            thug2Scene.readScene(skin, mesh);
            files.set(`${mesh}.skin.xbx`, skin);
            files.set(`${mesh}.tex.xbx`, part.tex);
            files.set(`${mesh}.col.xbx`, emptyCol);
            files.set(`${mesh}.cas.xbx`, part.cas);
            const names = new Set<string>();
            for (const k of skn.parts.keys()) {
                if (take !== undefined && !take.includes(k)) continue;
                for (const m of skn.parts[k]!.geometry.materials) {
                    const t = (m.ns?.texture ?? m.texture)?.name;
                    if (t) names.add(t.toLowerCase());
                }
            }
            modelTextures.set(mesh, names);
            modelTints.set(`${mesh}.skin`, { tinted: part.tinted, untinted: part.untinted });
        } catch (e) {
            if (!(e instanceof Error && e.name === "FormatError")) throw e;
            meshesUnread.push(`${thps3Path}: ${e.message}`);
            converted.set(rel, undefined);
            return undefined;
        }
        converted.set(rel, `${mesh}.skin`);
        return `${mesh}.skin`;
    };

    // --- pictures (the swaps' textures) ---
    const pictures = new Map<string, string | undefined>(); // THPS3 path -> overlay path
    const texturesMissing: string[] = [];
    const picture = (thps3Path: string): string | undefined => {
        const rel = textureRel(thps3Path);
        if (pictures.has(rel)) return pictures.get(rel);
        const parts = thps3Path.replaceAll("\\", "/").split("/");
        const name = parts.at(-1)!;
        const dir = findCaseless(data, ...parts.slice(0, -1));
        const want = (/\.png$/i.test(name) ? name : `${name}.png`).toLowerCase();
        const file = dir === null ? undefined : fs.readdirSync(dir).find((f) => f.toLowerCase() === want);
        if (dir === null || file === undefined) {
            texturesMissing.push(thps3Path);
            pictures.set(rel, undefined);
            return undefined;
        }
        const out = `${textureFolder(id)}/${rel}`;
        files.set(`${out}.img.xbx`, nativeImg(readPngBgra(fs.readFileSync(path.join(dir, file))), true, true));
        pictures.set(rel, out);
        return out;
    };

    // --- parts ---
    const fields: [string, string][] = [];
    const master: string[] = [];
    let optionCount = 0;
    let variants = 0;
    let swapCount = 0;
    let multicolourOptions = 0; // (round T3CAS4)
    const swapsOverSeven: string[] = [];
    // per set: the parts in order with their options' meshes (for the later-parts audit)
    const placed = new Map<string, { category: number; meshes: Set<string> }[]>();
    const pendingSwaps: { set: string; category: number; replace: string }[] = [];
    // the body's per-type scripts' pieces
    const bodyColour = new Map<string, string[]>(); // set -> head options' colour lines
    const meshscriptLines = new Map<string, string[]>(); // set -> jaw variant choices
    const sets = [...new Map(bodies.map((b) => [b.set, b])).values()];

    // the body and the board: an option per body type
    const bodyOptions: string[] = [];
    const boardOptions: string[] = [];
    for (const b of bodies) {
        const body = model(b.basicmesh, "body");
        const board = model(b.basicmesh, "board");
        bodyOptions.push(
            `{\n            desc_id=${nsName(b.type)}\n            frontend_desc=${nsLocal(b.type)}\n` +
                (body ? `            mesh=${nsString(body)}\n` : "") +
                `            BODY_SCRIPT_${b.type}\n        }`,
        );
        boardOptions.push(
            `{\n            desc_id=${nsName(b.type)}\n            frontend_desc=${nsLocal(b.type)}\n` +
                (board ? `            mesh=${nsString(board)}\n` : "") +
                "        }",
        );
    }
    fields.push([bodyPart, `[\n        ${bodyOptions.join("\n        ")}\n    ]`]);
    fields.push(["board", `[\n        ${boardOptions.join("\n        ")}\n    ]`]);
    master.push(`{part=${bodyPart} male=0 female=0}`, "{part=board male=0 female=0}");

    for (const b of sets) {
        const os = g(b.optionset);
        if (!(os instanceof qb.Struct)) {
            leftOut.push(`${b.optionset}: not found`);
            continue;
        }
        const partsOfSet: { category: number; meshes: Set<string> }[] = [];
        placed.set(b.set, partsOfSet);
        // the set's head options: each one's desc and flags (what a target / meshscript is given - made() below)
        const headValue = os.get("head");
        const headArr = headValue instanceof qb.Name ? src.globals.get(headValue.value) : headValue;
        const heads: { desc: string; flags: string[] }[] = [];
        if (Array.isArray(headArr))
            for (const h of headArr) {
                if (!(h instanceof qb.Struct)) continue;
                const d = textOf(h.get("desc"));
                if (d !== undefined) heads.push({ desc: d, flags: flagsOf(h).map((f) => qb.nameText(f, src.names)) });
            }
        categories.forEach((c, ci) => {
            const value = os.get(c.name);
            const arr = value instanceof qb.Name ? src.globals.get(value.value) : value;
            if (!Array.isArray(arr)) return;
            const part = partName(b.set, c.name);
            const options: string[] = [];
            const meshes = new Set<string>();
            // (round T3CAS4) the materials the part's colour reaches in its multicolour options (madeLines)
            const partTinted = new Set<string>();
            // (round T3LOAD3) a deck's bit in its skater's DeckFlags: THPS3's deck menu shows a set's decks as the
            // entries of shared_boardsdown with the skater's flag, in order (THPS3.exe 0x00446C40), the n-th locked
            // unless DeckFlags has bit n or AllDecksUnlocked is set (0x004469B0 / 0x004474F0)
            const deckBits =
                deckPart !== undefined && c.name.toLowerCase() === deckPart
                    ? deckBitsOf(arr, decks, src.names)
                    : undefined;
            for (const o of arr) {
                if (!(o instanceof qb.Struct)) continue;
                const desc = textOf(o.get("desc"));
                if (desc === undefined) continue;
                optionCount++;
                const flags = flagsOf(o).map((f) => qb.nameText(f, src.names));
                // (round T3CAS3) what the option makes, as THPS3 makes it for a head: its own textures (texture /
                // textures), its target script's swaps and colour and its meshes (mesh..., or its meshscript's) - the
                // target and the meshscript given the option's texture= and params={...} and the HEAD option's flags
                // (THPS3.exe 0x004B78B0 / 0x004B76C0, the head's flags={...} added by 0x004B6F70), so a hair's
                // replace_male_skullcap or a jaw's apply_beard comes out by the head chosen.
                const made = (headFlags: readonly string[]): Made => {
                    const swaps: Swap[] = [];
                    const ownTexture = o.get("texture");
                    const textureList = o.get("textures");
                    const direct = [
                        ...(ownTexture instanceof qb.Struct ? [ownTexture] : []),
                        ...(Array.isArray(textureList) ? textureList.filter((t) => t instanceof qb.Struct) : []),
                    ] as qb.Struct[];
                    for (const t of direct) {
                        const replace = textOf(t.get("replace"));
                        const w = textOf(t.get("with"));
                        const dir = textOf(t.get("image_dir"));
                        if (replace !== undefined && w !== undefined)
                            swaps.push({ replace, with: dir === undefined ? w : `${dir}/${w}` });
                    }
                    const params: Params = new Map();
                    if (typeof ownTexture === "string") params.set("texture", ownTexture);
                    const extra = o.get("params");
                    if (extra instanceof qb.Struct)
                        for (const [k, v] of extra.entries) {
                            if (k === null) {
                                if (v instanceof qb.Name)
                                    params.set(qb.nameText(v.value, src.names).toLowerCase(), true);
                                continue;
                            }
                            const n = qb.nameText(k.value, src.names).toLowerCase();
                            if (typeof v === "string" || typeof v === "number") params.set(n, v);
                            else if (v instanceof qb.Name) params.set(n, qb.nameText(v.value, src.names));
                        }
                    for (const f of headFlags) params.set(f.toLowerCase(), true);
                    let hsv: TargetResult["hsv"];
                    const dynamic: string[] = [];
                    const target = textOf(o.get("target"));
                    if (target !== undefined) {
                        const r = evalTarget(src.scripts, target, params, listOf);
                        swaps.push(...r.swaps);
                        hsv = r.hsv;
                        dynamic.push(...r.dynamic);
                    }
                    const meshValue = o.get("mesh");
                    const meshscript = textOf(o.get("meshscript"));
                    const meshList =
                        meshscript !== undefined
                            ? evalMeshes(src.scripts, meshscript, params)
                            : (Array.isArray(meshValue)
                                  ? meshValue
                                  : meshValue === undefined
                                    ? []
                                    : [meshValue]
                              ).filter((m): m is string => typeof m === "string");
                    return { swaps, hsv, meshes: meshList, dynamic };
                };
                // by head: the head category's options make theirs with their own flags; any other option once per head
                // option of its set (all the same: one option, as before; else a hidden variant per different result,
                // the body's script choosing the head's)
                const isHead = c.name.toLowerCase() === "head";
                const byHead =
                    isHead || heads.length === 0 ? [] : heads.map((h) => ({ head: h.desc, made: made(h.flags) }));
                const groups = new Map<string, { made: Made; heads: string[] }>();
                for (const h of byHead) {
                    const key = JSON.stringify([h.made.swaps, h.made.hsv, h.made.meshes]);
                    const group = groups.get(key) ?? { made: h.made, heads: [] };
                    group.heads.push(h.head);
                    groups.set(key, group);
                }
                const ranked = [...groups.values()].sort((a, b) => b.heads.length - a.heads.length);
                const base = isHead ? made(flags) : (ranked[0]?.made ?? made([]));
                for (const d of base.dynamic) dynamicSeen.set(d, (dynamicSeen.get(d) ?? 0) + 1);
                // an option's lines (its meshes, swaps and colour): the base option's, and each variant's
                const madeLines = (m: Made): string[] => {
                    const out: string[] = [];
                    let mi = 0;
                    const taken: string[] = [];
                    for (const mesh0 of m.meshes) {
                        const mesh = model(mesh0);
                        if (mesh === undefined) continue;
                        if (mi < 5) {
                            out.push(`${mi === 0 ? "mesh" : `mesh${mi}`}=${nsString(mesh)}`);
                            taken.push(mesh);
                        }
                        meshes.add(mesh.replace(/\.skin$/, ""));
                        mi++;
                    }
                    // (round T3CAS4) THPS3 colours only the materials whose terrain byte is 0: an option with any
                    // other is multicolour - THUG2 colours such a geom's materials the part's master_editable_list
                    // entry lists (RenderModel::set_color_from_script's materials=[{material pass}]), the rest as
                    // they are; an option whose materials all take the colour is tinted whole, as THUG2's own
                    const tints = taken.map((t) => modelTints.get(t));
                    if (tints.some((t) => t !== undefined && t.untinted.length > 0)) {
                        out.push("multicolor=1");
                        for (const t of tints) for (const n of t?.tinted ?? []) partTinted.add(n);
                        multicolourOptions++;
                    }
                    // swaps (THUG2's seven slots)
                    let n = 0;
                    for (const sw of m.swaps) {
                        const pic = picture(sw.with);
                        if (pic === undefined) continue;
                        if (n >= 7) continue;
                        const suffix = n === 0 ? "" : String(n);
                        out.push(
                            `replace${suffix}=${nsString(sw.replace)}`,
                            `with${suffix}=${nsString(pic)}`,
                            `in${suffix}=earlier`,
                        );
                        pendingSwaps.push({ set: b.set, category: ci, replace: sw.replace.toLowerCase() });
                        swapCount++;
                        n++;
                    }
                    if (m.swaps.length > 7) swapsOverSeven.push(`${part} ${desc} (${m.swaps.length})`);
                    if (m.hsv !== undefined)
                        out.push(`default_h=${m.hsv.h}`, `default_s=${m.hsv.s}`, `default_v=${m.hsv.v}`);
                    return out;
                };
                const lines: string[] = [
                    `desc_id=${nsName(desc)}`,
                    `frontend_desc=${nsLocal(desc)}`,
                    // (round T3LOAD) its desc in THPS3, for a saved skater file (career_cas_file.h source_desc)
                    `source_desc=${nsString(desc)}`,
                    ...madeLines(base),
                ];
                if (base.hsv !== undefined) {
                    // (SetSkaterHSV colours the skin: the body's colour when this option is chosen)
                    const colour = bodyColour.get(b.set) ?? [];
                    colour.push(
                        `if GotPart part=${part} {\n        GetPart part=${part}\n        if ChecksumEquals a=<desc_id> b=${nsName(desc)} {\n            <skin_h> = ${base.hsv.h}\n            <skin_s> = ${base.hsv.s}\n            <skin_v> = ${base.hsv.v}\n        }\n    }`,
                    );
                    bodyColour.set(b.set, colour);
                }
                const tail: string[] = [];
                for (const f of flags) tail.push(nsName(f));
                const only = o.get("onlywith") ?? o.get("OnlyWith");
                const not = o.get("notwith");
                if (only instanceof qb.Name) tail.push(`only_with=[${nsName(qb.nameText(only.value, src.names))}]`);
                else if (not instanceof qb.Name) {
                    const nm = qb.nameText(not.value, src.names).toLowerCase();
                    tail.push(
                        `only_with=[${skaterNames
                            .filter((s) => s.toLowerCase() !== nm)
                            .map(nsName)
                            .join(", ")}]`,
                    );
                }
                // (round T3CAS8: a deck - only the skaters its set is for, BOARDSHOP)
                if (deckPart !== undefined && c.name.toLowerCase() === deckPart) {
                    const users = flags.map((f) => decks.get(f.toLowerCase())).find((u) => u !== undefined);
                    if (users !== undefined) tail.push(`only_with=[${users.map(nsName).join(", ")}]`);
                    const bit = deckBits?.get(o);
                    if (bit !== undefined) tail.push(`deck_bit=${bit}`);
                }
                const unlock = o.get("UnlockFlag");
                if (unlock instanceof qb.Name) tail.push(`unlock_flag=${nsName(qb.nameText(unlock.value, src.names))}`);
                // (round T3LOAD2) the sponsor whose skaters alone may be given it (THPS3.exe 0x004B6390 - Randomize
                // appearance's pick tests it against the skater's sponsors)
                const sponsor = o.get("sponsor");
                if (sponsor instanceof qb.Name) tail.push(`sponsor=${nsName(qb.nameText(sponsor.value, src.names))}`);
                lines.push(...tail);
                // the variants: one per other result, hidden, the body's script choosing by the head's desc_id
                const variantOptions: string[] = [];
                if (ranked.length > 1) {
                    const names = [desc, ...ranked.slice(1).map((_, k) => `${desc} (${k + 1})`)];
                    const choose: string[] = [];
                    ranked.forEach((g2, k) => {
                        const vdesc = names[k]!;
                        if (k > 0) {
                            const vlines = [
                                `desc_id=${nsName(vdesc)}`,
                                `frontend_desc=${nsLocal(desc)}`,
                                `source_desc=${nsString(desc)}`,
                                "hidden",
                                // (round T3LOAD2) not one of THPS3's options: Randomize appearance picks among THPS3's
                                "variant",
                                ...madeLines(g2.made),
                                ...tail.filter((t) => !t.startsWith("unlock_flag=")),
                            ];
                            variantOptions.push(`{\n            ${vlines.join("\n            ")}\n        }`);
                            variants++;
                        }
                        const test = g2.heads.map((h) => `(ChecksumEquals a=<head_desc> b=${nsName(h)})`).join(" or ");
                        choose.push(
                            `if (${test}) {\n            SetPart part=${part} desc_id=${nsName(vdesc)} use_default_hsv=<use_default_hsv> h=<h> s=<s> v=<v>\n        }`,
                        );
                    });
                    const mine = names.map((nm) => `(ChecksumEquals a=<desc_id> b=${nsName(nm)})`).join(" or ");
                    const lines2 = meshscriptLines.get(b.set) ?? [];
                    lines2.push(
                        `if GotPart part=${part} {\n        GetPart part=${part}\n        if (${mine}) {\n        ${choose.join("\n        ")}\n        }\n    }`,
                    );
                    meshscriptLines.set(b.set, lines2);
                }
                options.push(`{\n            ${lines.join("\n            ")}\n        }`, ...variantOptions);
            }
            fields.push([part, `[\n        ${options.join("\n        ")}\n    ]`]);
            partsOfSet.push({ category: ci, meshes });
            const entry = [`part=${part}`, `male=${b.set === "m" ? 1 : 0}`, `female=${b.set === "f" ? 1 : 0}`];
            if (partTinted.size)
                entry.push(
                    `materials=[${[...partTinted]
                        .sort()
                        .map((n) => `{${nsName(n)} 0}`)
                        .join(" ")}]`,
                );
            if (c.menu !== undefined) entry.push(`submenu=${c.menuAs ?? submenu(c.menu)}`);
            if (c.hsv && c.colorMenu !== undefined) entry.push(`colormenu=${c.colorAs ?? submenu(c.colorMenu)}`);
            master.push(`{${entry.join(" ")}}`);
        });
    }
    // (master_editable_list: the categories in THPS3's order, each set's part of it together)
    const ordered = [
        ...master.slice(0, 2),
        ...categories.flatMap((c) =>
            master.slice(2).filter((e) => sets.some((b) => e.startsWith(`{part=${partName(b.set, c.name)} `))),
        ),
    ];
    fields.push(["master_editable_list", `[\n        ${ordered.join("\n        ")}\n    ]`]);
    // (round T3CAS3) THPS3's colours: its colour menus' ranges (casmenu.qb cas_min / max_saturation, cas_min / max_value)
    // under the names THUG2's colour menu reads (colormenu.qb colormenu_min / max_saturation, _value), and the colour
    // that leaves a texture as it is - RenderWare's material colour 255 (THPS3.exe 0x004FAF80: HSV x 255 into the
    // material colour; the engine's rgba_from_hsv scales it to THUG2's 0x80)
    const casRange = (name: string): number | undefined => {
        const v = g(name);
        return typeof v === "number" ? v : undefined;
    };
    for (const [thug2, thps3] of HSV_RANGES) {
        const v = casRange(thps3);
        if (v === undefined) leftOut.push(`${thps3}: not found`);
        else fields.push([thug2, String(v)]);
    }
    fields.push([COLOUR_UNCHANGED, String(THPS3_COLOUR_UNCHANGED)]);

    // the swaps' audit: a texture a part added later has too (THPS3 replaced it only on the parts before)
    let reachingLater = 0;
    for (const sw of pendingSwaps) {
        const later = placed.get(sw.set)?.filter((p) => p.category > sw.category) ?? [];
        if (later.some((p) => [...p.meshes].some((m) => modelTextures.get(m)?.has(sw.replace)))) reachingLater++;
    }

    // the body's scripts: the exceptions, the meshscript variants and the skin colour
    let exceptionCount = 0;
    const bodyScripts = new Map<string, string>();
    for (const b of bodies) {
        const table = b.exceptions === undefined ? undefined : g(b.exceptions);
        const parts = categories.map((c) => [c.name, partName(b.set, c.name)] as const);
        const lines: string[] = [];
        if (Array.isArray(table)) {
            const made = exceptionsScript(table, parts, src.names, bodyPart, partName(b.set, "head"));
            lines.push(made.text);
            exceptionCount += made.conditions;
        }
        const chosen = meshscriptLines.get(b.set) ?? [];
        if (chosen.length) {
            // (the head's desc_id, which each variant is chosen by)
            const head = partName(b.set, "head");
            lines.push(
                `<head_desc> = None\n    if GotPart part=${head} {\n        GetPart part=${head}\n        <head_desc> = <desc_id>\n    }`,
                ...chosen,
            );
        }
        const colour = bodyColour.get(b.set);
        if (colour?.length) {
            lines.push(
                ...colour,
                `if GotParam skin_h {\n        SetPart part=${bodyPart} desc_id=${nsName(b.type)} use_default_hsv=0 h=<skin_h> s=<skin_s> v=<skin_v>\n    }`,
            );
        }
        bodyScripts.set(
            b.type,
            lines.length ? `script disqualify_script {\n    ${lines.join("\n    ")}\n            }` : "",
        );
    }
    const bodyField = fields.find(([n]) => n === bodyPart)!;
    bodyField[1] = bodyField[1].replace(/BODY_SCRIPT_([A-Za-z0-9_]+)/g, (_, t: string) => bodyScripts.get(t) ?? "");

    // appearances and the roster
    const appearanceNames = new Set<number>();
    if (Array.isArray(roster))
        for (const e of roster)
            if (e instanceof qb.Struct) {
                const p = e.get("profile");
                if (p instanceof qb.Name) appearanceNames.add(p.value);
            }
    for (const e of list)
        if (e instanceof qb.Struct) {
            const p = e.get("defaultprofile");
            if (p instanceof qb.Name) appearanceNames.add(p.value);
        }
    let appearances = 0;
    const bodyOf = new Map(bodies.map((b) => [b.type.toLowerCase(), b]));
    const appearanceBody = new Map<number, Body>();
    // (round T3CAS6) body scaling: each scaling mode an appearance names (and the default) run as THPS3 runs it, and
    // weight_table - an appearance's body_shape made from them (career_cas_thps3_body.ts)
    const weights = readWeightTable(g(WEIGHT_TABLE));
    if (!weights.size) leftOut.push(`${WEIGHT_TABLE}: not found (weights scale nothing)`);
    const modes = new Map<string, ScalingMode>();
    const modeOf = (name: string): ScalingMode => {
        const key = name.toLowerCase();
        let m = modes.get(key);
        if (m === undefined) {
            m = evalScalingMode(src.scripts, name);
            for (const u of m.unknown) leftOut.push(`scaling mode ${name}: ${u} not run`);
            modes.set(key, m);
        }
        return m;
    };
    modeOf(DEFAULT_MODE);
    const shapeOf = (a: qb.Struct): string => {
        const scaleIn = (field: string): number => {
            const v = a.get(field);
            return (v instanceof qb.Struct ? numberOf(v.get("scale")) : undefined) ?? 1;
        };
        const m = a.get("scaling_mode");
        const mv = m instanceof qb.Struct ? m.get("value") : undefined;
        const mode = mv instanceof qb.Name ? qb.nameText(mv.value, src.names) : DEFAULT_MODE;
        return bodyShapeNs(bodyShape(scaleIn("height_scale"), scaleIn("weight_scale"), modeOf(mode), weights));
    };
    for (const k of [...appearanceNames].sort((a, b) => a - b)) {
        let value = src.globals.get(k);
        let name = k;
        // (appearance_default_male = appearance_custom_skater_male: the global it names)
        while (value instanceof qb.Name) {
            name = value.value;
            value = src.globals.get(value.value);
        }
        if (!(value instanceof qb.Struct)) continue;
        const made = appearanceText(value, bodyOf, src.names, partName, bodyPart, shapeOf(value));
        if (made === undefined) continue;
        appearanceBody.set(k, made.body);
        fields.push([qb.nameText(k, src.names), made.text]);
        appearances++;
        // (the global it names too, under its own name - THUG2's scripts name appearance_custom_skater_female)
        if (name !== k && !appearanceNames.has(name) && !appearanceBody.has(name)) {
            appearanceBody.set(name, made.body);
            fields.push([qb.nameText(name, src.names), made.text]);
            appearances++;
        }
    }
    let pros = 0;
    if (Array.isArray(roster)) {
        const named = new Map(src.names);
        for (const n of ["default_appearance", "is_male", "first_name"]) named.set(qb.checksum(n), n);
        fields.push(["master_skater_list", rosterText(roster, appearanceBody, named)]);
        pros = roster.length;
    }
    // (round T3CHEATS3, D-92) THPS3's Neversoft names: teamcheat.qb's list, its appearances as the set's, and the name
    // keyboard's check (career_cas_thps3_neversoft.ts)
    const neversoft = neversoftListText(
        g(NEVERSOFT_LIST),
        src.names,
        (a) => appearanceText(a, bodyOf, src.names, partName, bodyPart, shapeOf(a))?.text,
        leftOut,
    );
    if (neversoft !== undefined) fields.push([NEVERSOFT_LIST, neversoft.text]);
    else leftOut.push(`${NEVERSOFT_LIST}: not found`);
    // (round T3LOAD2) what Reset Appearance / Randomize appearance read (THPS3.exe 0x004BDA50 / 0x004BDBC0): each body's
    // defaultprofile and exception table (its parts as the set's), the categories in editable_cas_options' order with
    // their random_probability, the reset structure's kept fields and the appearance put on first, the weight and height
    // ranges a random skater is drawn from
    const sourceLooksMore = (): SourceLooksMore => {
        const exceptionsOf = new Map<string, string>();
        for (const b of bodies) {
            const table = b.exceptions === undefined ? undefined : g(b.exceptions);
            if (!Array.isArray(table)) continue;
            const parts = categories.map((c) => [c.name, partName(b.set, c.name)] as const);
            exceptionsOf.set(b.type, exceptionsData(table, parts, src.names));
        }
        // (the reset structure: its scaling fields as they are, each category's fields but its desc - the colour a part
        // keeps when it's given its first option; a field of no category of the set - THPS3's skin - has no part)
        const reset = g(RESET.structure);
        const resetFields: string[] = [];
        const resetParts: string[] = [];
        const categoryNames = new Map(categories.map((c) => [c.name.toLowerCase(), c.name]));
        if (reset instanceof qb.Struct)
            for (const [k, v] of reset.entries) {
                if (k === null) continue;
                const n = qb.nameText(k.value, src.names);
                if (SCALING_FIELDS.includes(n.toLowerCase())) resetFields.push(`${n}=${qb.toNs(v, src.names).trim()}`);
                const c = categoryNames.get(n.toLowerCase());
                if (c === undefined || !(v instanceof qb.Struct)) continue;
                const kept = new qb.Struct(v.entries.filter(([f]) => f === null || f.value !== qb.checksum("desc")));
                if (kept.entries.length) resetParts.push(`${nsName(c)}=${qb.toNs(kept, src.names).trim()}`);
            }
        else leftOut.push(`${RESET.structure}: not found (Reset Appearance starts empty)`);
        if (!appearanceNames.has(qb.checksum(RESET.base)) && !src.globals.has(qb.checksum(RESET.base)))
            leftOut.push(`${RESET.base}: not found (Reset Appearance puts no base on)`);
        const range = (lo: string, hi: string, per: string): string | undefined => {
            const a = g(lo);
            const b = g(hi);
            if (typeof a !== "number" || typeof b !== "number") {
                leftOut.push(`Randomize appearance: ${lo} / ${hi} not found`);
                return undefined;
            }
            return `{min=${a} max=${b} per=${per}}`;
        };
        return {
            bodies: new Map(
                bodies.map((b) => [
                    b.type,
                    [
                        ...(b.defaultProfile !== undefined ? [`default_profile=${nsName(b.defaultProfile)}`] : []),
                        ...(exceptionsOf.has(b.type) ? [`exceptions=${exceptionsOf.get(b.type)!}`] : []),
                    ],
                ]),
            ),
            categories: categories.map((c) => ({
                name: c.name,
                ...(c.probability !== undefined ? { probability: c.probability } : {}),
            })),
            reset: `{fields={${resetFields.join(" ")}} parts={${resetParts.join(" ")}} base=${nsName(RESET.base)}}`,
            randomize:
                `{fixed=[${RANDOM.fixed.join(" ")}] locked=${RANDOM.locked}` +
                [
                    ["weight", range(RANDOM.weight[0], RANDOM.weight[1], PER_POUND)],
                    ["height", range(RANDOM.height[0], RANDOM.height[1], PER_INCH)],
                ]
                    .filter(([, v]) => v !== undefined)
                    .map(([k, v]) => ` ${k}=${v}`)
                    .join("") +
                "}",
        };
    };
    // (round T3LOAD) how THPS3's looks map onto the set's parts - a saved skater file (Data\Settings\Cas\*.cas) read
    // or written by the engine (src/game/skate/career_cas_file.h): as appearanceText maps the roster's
    fields.push([
        "source_looks",
        sourceLooksText(
            bodies,
            categories.map((c) => c.name),
            partName,
            bodyPart,
            Array.isArray(roster) ? roster : [],
            src.names,
            bodyShapeScript(id),
            sourceLooksMore(),
        ),
    ]);
    // (round T3LOAD2) THPS3 adds nothing to an appearance as it's read (it has no appearance_init_structure - THUG2.exe's
    // 0x00488F40 adds THUG2's sleeves, shoe_laces, lower legs and bare_torso parts to every appearance): the set's own,
    // empty, while the career runs
    fields.push([APPEARANCE_INIT, "{\n    }"]);
    // (round SKATERUI) THPS3 scales each vertex about its bone (career_cas_thps3_body.ts): no bone scales its children -
    // THUG2's nonlocal_bones (the collars) made none of THPS3's (career_cas.ts NONLOCAL_BONES)
    fields.push(nonlocalBonesField(undefined));
    // (round T3CAS8) the skater's own skeleton and what loads it - THUG2's skater_asset_info, as career_cas.ts writes it
    // for THPS4's (src/game/rider/skater_rig.h)
    fields.push([
        SKATER_ASSET_INFO,
        `{\n        skater_skeleton=${own.skeleton}\n        skater_assets=${own.script}\n    }`,
    ]);

    // (round T3CAS6) the General page: THPS3's rows on a screen of the set's own (career_cas_thps3_general.ts)
    const generalMenus = readGeneralMenus([
        ...(src.scripts(KEYBOARDS_SCRIPT) ?? []),
        ...(src.scripts(MENUS_SCRIPT) ?? []),
    ]);
    for (const m of generalMenus.values())
        if (m.kind === "slider")
            for (const k of ["lower", "upper"] as const) {
                const b = m[k];
                if (typeof b === "string") {
                    const v = g(b);
                    if (typeof v === "number") m[k] = v;
                    else leftOut.push(`General page: ${b} not found`);
                }
            }
    const generalMissing: string[] = [];
    const general = generalRows(g(GENERAL_ROWS), src.names, generalMenus, generalMissing);
    if (generalMissing.length) leftOut.push(`Edit Skater page general: ${generalMissing.join(", ")}`);
    // (round T3CHEATS3) the scripts the name keyboard's other handlers run, made the set's; (round T3CHEATS4) THPS3's
    // globals its scripts change read as the career's own (career_cheats.ts careerGlobal)
    const careerState = changedGlobals(readSources(folder));
    const changed = new Map<string, string>();
    const changedNs: string[] = [];
    for (const m of generalMenus.values())
        if (m.kind === "keyboard")
            for (const t of m.changed) {
                if (changed.has(t.toLowerCase())) continue;
                const made = neversoftScripts(id, t, src.scripts, (word) =>
                    careerState.has(qb.checksum(word)) ? careerGlobal(id, word) : undefined,
                );
                if (made.missing.length) {
                    leftOut.push(`General page: ${t} not run - no command for ${made.missing.join(", ")}`);
                    continue;
                }
                changed.set(t.toLowerCase(), portScript(id, t));
                changedNs.push(made.ns);
            }
    const generalBodies: GeneralBody[] = bodies
        .filter((b) => b.defaultProfile !== undefined)
        .map((b) => ({ type: b.type, desc: b.desc, appearance: b.defaultProfile! }));

    // (round T3LOAD) the Done page: THPS3's rows, Save changes writing its saved skater file (career_cas_thps3_done.ts)
    // (round T3LOAD2) Save changes' files menu's Space needed: THPS3's icon's KB (memcard.qb)
    const icon = g(ICON_KB);
    const iconKb = typeof icon === "number" ? icon : 0;
    if (typeof icon !== "number") leftOut.push(`Done page: ${ICON_KB} not found (Space needed without the icon's KB)`);
    // (round T3LOAD2: a row whose target's statements all have a port runs them - Reset Appearance, Randomize appearance)
    const done = doneRows(g(DONE_ROWS), src.names, src.scripts);
    for (const r of done)
        if (r.runs === undefined)
            leftOut.push(
                `Done page: ${r.text} (${r.target}) - no command for ${(r.missing ?? []).join(", ")}, shown not focusable`,
            );
    const doneCategory = done.length
        ? [`{\n            text=${nsLocal("Done")}\n            pad_choose_script=${doneScript(id)}\n        }`]
        : [];
    // Edit Skater: THPS3's pages
    const pages = editPages(
        id,
        src,
        general.length > 0,
        (menu) => {
            // (a row's link: a part's options menu or its colour menu)
            const camera = (c: Category): { camera?: string } => (c.camera === undefined ? {} : { camera: c.camera });
            for (const c of categories) {
                if (c.menu === menu) return { submenu: submenu(menu), colour: false, category: c.name, ...camera(c) };
                if (c.colorMenu === menu && c.hsv)
                    return { submenu: submenu(menu), colour: true, category: c.name, ...camera(c) };
            }
            return undefined;
        },
        doneCategory,
    );
    for (const [name, value] of pages.lists) fields.push([name, value]);
    fields.push([CATEGORIES, pages.categories]);
    // (round BATCH20, D-94) THPS3's pages had no category bar: no icons on THUG2's (career_cas.ts categoryBar)
    fields.push([CATEGORY_ICONS, "[\n    ]"]);
    // (round T3CAS8) Change Board: THUG2's Deck page's rows, THPS3's boardshop's
    const boardRows = boardshop.flatMap((row) => {
        const c = categories.find((x) => x.name.toLowerCase() === row.category.toLowerCase());
        if (c === undefined) return [];
        if (row.colour) return c.colorAs === undefined ? [] : [pageRow(id, row.text, c.colorAs, false, undefined)];
        return c.menu === undefined ? [] : [pageRow(id, row.text, c.menuAs ?? submenu(c.menu), false, undefined)];
    });
    if (boardRows.length) fields.push([BOARDSHOP.deckOptions, `[\n        ${boardRows.join("\n        ")}\n    ]`]);
    else leftOut.push("Change Board: boardselect.qb's boardshop menu not read");
    leftOut.push(...pages.leftOut);
    leftOut.push("onlywith / notwith while the model is built (only the menus' only_with)");

    const global = setGlobal(id);
    // (round T3CAS5: and the pages' scripts - a pro's locked rows, THPS3's page title: editScriptsNs)
    // (round T3CAS6: and the body's scaling made again on a height / weight change, the General page)
    const ns =
        `${global} = {\n${fields.map(([n, v]) => `    ${nsName(n)}=${v}`).join("\n")}\n}\n${editScriptsNs(id)}` +
        bodyShapeScriptNs(id, modes, weights) +
        (done.length ? doneNs(id, done, "Done", iconKb) : "") +
        (general.length
            ? generalNs(
                  id,
                  general,
                  bodyPart,
                  generalBodies,
                  LOCKED_ROWS,
                  rowEnabledScript(id),
                  {
                      locked: TITLE_LOCKED,
                      open: TITLE_OPEN,
                  },
                  changed,
              ) + changedNs.join("")
            : "");
    const meshes = [...converted.values()].filter((v) => v !== undefined).length;
    const counts: Thps3Counts = {
        bodies: bodies.length,
        parts: master.length,
        options: optionCount,
        variants,
        swaps: swapCount,
        swapsOverSeven,
        swapsReachingLater: reachingLater,
        dynamic: [...dynamicSeen].map(([d, n]) => `${d} x${n}`),
        exceptions: exceptionCount,
        appearances,
        pros,
        categories: pages.count,
        meshes,
        meshesMissing,
        meshesUnread,
        texturesMissing,
        materialTexturesMissing: [...materialMissing],
        duplicates,
        unplaced,
        rebind: { ...rebindStats, mean: rebindStats.vertices ? rebindStats.mean / rebindStats.vertices : 0 },
        leftOut,
    };
    report.push(
        `THPS3's Create-a-Skater: ${counts.bodies} bodies, ${counts.parts} parts, ${counts.options} options ` +
            `(${counts.variants} face variants), ${counts.swaps} texture swaps` +
            (swapsOverSeven.length ? ` (over THUG2's seven: ${swapsOverSeven.join("; ")})` : "") +
            `, ${reachingLater} swaps whose texture a later part has too (kept off it: in=earlier), ${counts.exceptions} exception conditions, ` +
            `${counts.appearances} appearances, a roster of ${pros}, ${counts.categories} Edit Skater pages ` +
            `(${pages.locked} rows a pro can't change - THPS3.exe 0x00441CC0); ` +
            `${multicolourOptions} options multicolour (materials THPS3 doesn't colour - terrain byte not 0 - kept as they are)`,
        `${meshes} models on THPS3's own skeleton ${own.skeleton} (${duplicates} duplicate ` +
            `triangles left out, ${unplaced} masked triangles unplaced)` +
            (meshesMissing.length ? `; models not found: ${meshesMissing.join(" ")}` : "") +
            (meshesUnread.length ? `; models not readable: ${meshesUnread.join("; ")}` : "") +
            (materialMissing.size ? `; material textures in no dictionary: ${[...materialMissing].join(" ")}` : "") +
            (texturesMissing.length ? `; pictures not found: ${texturesMissing.join(" ")}` : ""),
        `target statements not run here: ${counts.dynamic.join(", ") || "none"}`,
        `not carried yet: ${leftOut.join("; ")}`,
    );
    return {
        global,
        ns,
        names: fields.map(([n]) => n),
        files,
        report,
        counts: {
            globals: fields.length,
            parts: master.length,
            categories: pages.count,
            pros,
            meshes,
            meshesMissing,
            meshesUnread,
            textures: [...pictures.values()].filter((p) => p !== undefined).length,
            texturesMissing,
            shapeKeysDropped: [],
            scriptsBrought: [],
            scriptsThug2: [],
            rebind: counts.rebind,
        },
        thps3: counts,
    } as CasSet & { thps3: Thps3Counts };
}

// (round T3CAS8) A part as the converter skins it (THPS3's bone numbers - thps3_peds.convertCasPart, the model turned and
// raised as bone 0) on THPS3's own skeleton (retarget/thps3_skater.ts buildOwnSkater): the skeleton has its made root
// first, THPS3's bone b at b + 1 - each vertex's bones one on, nothing else changed (the skeleton's bind pose is the
// converter's, its root's turn the one the converter gave the model).
const SKIN_BONES_AT = 16; // a skinned vertex: position 3f, packed weights u32, then its 4 bones u16 (number x 3)
export function onOwnSkeleton(scene: thug2Scene.Scene): thug2Scene.Scene {
    return {
        ...scene,
        sectors: scene.sectors.map((sector) => ({
            ...sector,
            meshes: sector.meshes.map((mesh) => {
                thug2Scene.readSkinVertices(mesh); // (a skinned mesh, its bones whole numbers)
                const data = Buffer.from(mesh.buffers[0]![1]);
                for (let k = 0; k < mesh.vertexCount; k++)
                    for (let j = 0; j < 4; j++) {
                        const at = k * mesh.stride + SKIN_BONES_AT + 2 * j;
                        data.writeUInt16LE(data.readUInt16LE(at) + 3, at);
                    }
                return { ...mesh, buffers: [[mesh.buffers[0]![0], data]] };
            }),
        })),
    };
}

// A meshscript (apply_beard: apply_mesh_with_skintone {light_mesh tan_mesh dark_mesh}, by the face flag) run on a face:
// the meshes its ApplyMesh calls add.
export function evalMeshes(scripts: Scripts, name: string, params: Params): string[] {
    const out: string[] = [];
    const run = (script: string, p: Params, depth: number): void => {
        const body = scripts(script);
        if (body === undefined || depth > 8) return;
        const live: boolean[] = [];
        const running = (): boolean => live.every((x) => x);
        for (const line of body) {
            if (line === "}") {
                live.pop();
                continue;
            }
            const cond = /^if (NOT )?GotParam (<?)([A-Za-z0-9_]+)>? \{$/.exec(line);
            if (cond) {
                const has = p.has(cond[3]!.toLowerCase());
                live.push(cond[1] ? !has : has);
                continue;
            }
            if (/^\} else \{$/.test(line)) {
                live.push(!live.pop()!);
                continue;
            }
            if (!running()) continue;
            const word = /^([A-Za-z0-9_]+)\b(.*)$/.exec(line);
            if (!word) continue;
            const args = statementParams(word[2]!, p);
            const lower = word[1]!.toLowerCase();
            if (lower === "applymesh") {
                const m = args.get("mesh");
                if (typeof m === "string") out.push(m);
                continue;
            }
            if (lower === "verifyparam" || lower === "script_assert") continue;
            run(word[1]!, args, depth + 1);
        }
    };
    run(name, params, 0);
    return out;
}

// THPS3's exception table (cas_general_exceptions: [{condition={...} disqualify={...} or [{...}...]}]) as script lines
// for the body's disqualify_script: every condition tested on the appearance first (locals <x_n>), then the parts
// disqualified. A condition: {flag=F} (a part of the skater has F), {part flag_is_not=F} (the part is there without F),
// {part "desc"} (the part is that option); a disqualified thing: {part} (the part), {part "desc"} (the part if it is
// that option), {flag=F} (every part with F).
export function exceptionsScript(
    table: readonly qb.QbValue[],
    parts: readonly (readonly [string, string])[],
    names: ReadonlyMap<number, string>,
    _body: string,
    _head: string,
): { text: string; conditions: number } {
    const partOf = new Map(parts.map(([c, p]) => [c.toLowerCase(), p]));
    const nameOf = (v: qb.QbValue): string | undefined =>
        v instanceof qb.Name ? qb.nameText(v.value, names) : undefined;
    const tests: string[] = [];
    const clears: string[] = [];
    let n = 0;
    for (const e of table) {
        if (!(e instanceof qb.Struct)) continue;
        const condition = e.get("condition");
        const dq = e.get("disqualify");
        if (!(condition instanceof qb.Struct) || dq === undefined) continue;
        const local = `exception_${n}`;
        const test = conditionTest(condition, partOf, names);
        if (test === undefined) continue;
        n++;
        tests.push(`<${local}> = 0\n    ${test.replaceAll("SET", `<${local}> = 1`)}`);
        const list = Array.isArray(dq) ? dq : [dq];
        for (const d of list) {
            if (!(d instanceof qb.Struct)) continue;
            const flag = d.get("flag");
            const bare = d.entries.filter(([k]) => k === null).map(([, v]) => v);
            const part = bare.map(nameOf).find((x) => x !== undefined);
            const desc = bare.find((v) => typeof v === "string") as string | undefined;
            if (flag instanceof qb.Name) {
                const f = qb.nameText(flag.value, names);
                for (const [, p] of parts)
                    clears.push(
                        `if (<${local}> = 1) {\n        if PartGotFlag part=${p} flag=${f} {\n            ClearPart part=${p}\n        }\n    }`,
                    );
            } else if (part !== undefined && partOf.has(part.toLowerCase())) {
                const p = partOf.get(part.toLowerCase())!;
                if (desc !== undefined)
                    clears.push(
                        `if (<${local}> = 1) {\n        if GotPart part=${p} {\n            GetPart part=${p}\n            if ChecksumEquals a=<desc_id> b=${nsName(desc)} {\n                ClearPart part=${p}\n            }\n        }\n    }`,
                    );
                else clears.push(`if (<${local}> = 1) {\n        ClearPart part=${p}\n    }`);
            }
        }
    }
    return { text: [...tests, ...clears].join("\n    "), conditions: n };
}

// (round T3LOAD2) The same table as data for the engine's Randomize appearance (THPS3.exe 0x004B6720: an option is
// refused when a disqualify of an exception names it and the exception's condition holds on the skater as it is): each
// exception {condition={flag=F} | {part=P flag_is_not=F} | {part=P desc="d"} | {part=P}, disqualify=[{flag=F} |
// {part=P} | {part=P desc="d"} ...]}, the parts the set's (an exception naming a part the set hasn't left out).
export function exceptionsData(
    table: readonly qb.QbValue[],
    parts: readonly (readonly [string, string])[],
    names: ReadonlyMap<number, string>,
): string {
    const partOf = new Map(parts.map(([c, p]) => [c.toLowerCase(), p]));
    const named = (s: qb.Struct): { part?: string; desc?: string } => {
        const bare = s.entries.filter(([k]) => k === null).map(([, v]) => v);
        const name = bare
            .map((v) => (v instanceof qb.Name ? qb.nameText(v.value, names) : undefined))
            .find((x) => x !== undefined && partOf.has(x.toLowerCase()));
        const desc = bare.find((v) => typeof v === "string") as string | undefined;
        return {
            ...(name !== undefined ? { part: partOf.get(name.toLowerCase())! } : {}),
            ...(desc !== undefined ? { desc } : {}),
        };
    };
    const flagName = (v: qb.QbValue | undefined): string | undefined =>
        v instanceof qb.Name ? qb.nameText(v.value, names) : undefined;
    const rows: string[] = [];
    for (const e of table) {
        if (!(e instanceof qb.Struct)) continue;
        const condition = e.get("condition");
        const dq = e.get("disqualify");
        if (!(condition instanceof qb.Struct) || dq === undefined) continue;
        const flag = flagName(condition.get("flag"));
        const not = flagName(condition.get("flag_is_not"));
        const c = named(condition);
        let test: string;
        // (0x004B6630: a flag= condition is any part's, whatever else it names)
        if (flag !== undefined) test = `{flag=${nsName(flag)}}`;
        else if (c.part === undefined) continue;
        else if (not !== undefined) test = `{part=${c.part} flag_is_not=${nsName(not)}}`;
        else test = `{part=${c.part}${c.desc !== undefined ? ` desc=${nsString(c.desc)}` : ""}}`;
        const out: string[] = [];
        for (const d of Array.isArray(dq) ? dq : [dq]) {
            if (!(d instanceof qb.Struct)) continue;
            const f = flagName(d.get("flag"));
            const n = named(d);
            if (f !== undefined) out.push(`{flag=${nsName(f)}}`);
            else if (n.part !== undefined)
                out.push(`{part=${n.part}${n.desc !== undefined ? ` desc=${nsString(n.desc)}` : ""}}`);
        }
        if (out.length) rows.push(`{condition=${test} disqualify=[${out.join(" ")}]}`);
    }
    return `[${rows.join(" ")}]`;
}

function conditionTest(
    c: qb.Struct,
    partOf: ReadonlyMap<string, string>,
    names: ReadonlyMap<number, string>,
): string | undefined {
    const flag = c.get("flag");
    const not = c.get("flag_is_not");
    const bare = c.entries.filter(([k]) => k === null).map(([, v]) => v);
    const part = bare.map((v) => (v instanceof qb.Name ? qb.nameText(v.value, names) : undefined)).find((x) => x);
    const desc = bare.find((v) => typeof v === "string") as string | undefined;
    if (flag instanceof qb.Name && part === undefined) {
        const f = qb.nameText(flag.value, names);
        return [...partOf.values()]
            .map((p) => `if PartGotFlag part=${p} flag=${f} {\n        SET\n    }`)
            .join("\n    ");
    }
    if (part === undefined || !partOf.has(part.toLowerCase())) return undefined;
    const p = partOf.get(part.toLowerCase())!;
    if (not instanceof qb.Name)
        return `if GotPart part=${p} {\n        if ! PartGotFlag part=${p} flag=${qb.nameText(not.value, names)} {\n            SET\n        }\n    }`;
    if (desc !== undefined)
        return `if GotPart part=${p} {\n        GetPart part=${p}\n        if ChecksumEquals a=<desc_id> b=${nsName(desc)} {\n            SET\n        }\n    }`;
    return `if GotPart part=${p} {\n        SET\n    }`;
}

// An appearance (body_type={value=male} head={desc="Tony Hawk" h s v use_default_hsv} ...) with THUG2's part names:
// the body and board parts of its body type, each category under its set's part, desc -> desc_id.
// (round T3CAS6) THPS3's own height_scale / weight_scale / scaling_mode kept as they are (the General page reads and sets
// them) and `shape`, the body_shape THUG2's model build reads, made from them.
function appearanceText(
    a: qb.Struct,
    bodies: ReadonlyMap<string, Body>,
    names: ReadonlyMap<number, string>,
    partName: (set: string, category: string) => string,
    bodyPart: string,
    shape: string,
): { text: string; body: Body } | undefined {
    const bt = a.get("body_type");
    const v = bt instanceof qb.Struct ? bt.get("value") : undefined;
    const body = v instanceof qb.Name ? bodies.get(qb.nameText(v.value, names).toLowerCase()) : undefined;
    if (body === undefined) return undefined;
    const lines = [`${bodyPart}={desc_id=${nsName(body.type)}}`, `board={desc_id=${nsName(body.type)}}`];
    for (const [k, value] of a.entries) {
        if (k === null) continue;
        const cat = qb.nameText(k.value, names);
        // (round T3CAS6: body_type={value=<type>} kept too - ProfileEquals body_type=<type>, career_moves.h)
        if (cat === "body_type" && value instanceof qb.Struct) lines.push(`${cat}=${qb.toNs(value, names).trim()}`);
        if (cat === "body_type" || !(value instanceof qb.Struct)) continue;
        const desc = textOf(value.get("desc"));
        if (SCALING_FIELDS.includes(cat.toLowerCase())) {
            lines.push(`${cat}=${qb.toNs(value, names).trim()}`);
            continue;
        }
        if (desc === undefined) continue;
        const rest = value.entries
            .filter(([n]) => n !== null && qb.nameText(n.value, names) !== "desc")
            .map(([n, x]) => `${qb.nameText(n!.value, names)}=${qb.toNs(x, names).trim()}`);
        lines.push(`${partName(body.set, cat)}={desc_id=${nsName(desc)}${rest.length ? ` ${rest.join(" ")}` : ""}}`);
    }
    lines.push(`${BODY_SHAPE}=${shape}`);
    return { text: `{\n        ${lines.join("\n        ")}\n    }`, body };
}
// (round T3LOAD) The set's source_looks: each body type's parts by THPS3's category (appearanceText's mapping), the
// fields kept as they are, THPS3's info fields (every key its roster's entries have - a saved skater's info holds the
// same, THPS3.exe 0x004BC950) and its special slots (the most its roster's skaters have).
// (round T3LOAD2) what Reset Appearance and Randomize appearance read besides (the engine's career_cas_file.h): a body's
// own fields (default_profile, exceptions), the categories in THPS3's order with their random_probability, the reset's
// and the randomizing's facts
export interface SourceLooksMore {
    bodies: ReadonlyMap<string, readonly string[]>;
    categories: readonly { name: string; probability?: number }[];
    reset: string;
    randomize: string;
}
export function sourceLooksText(
    bodies: readonly Pick<Body, "type" | "set">[],
    categories: readonly string[],
    partName: (set: string, category: string) => string,
    bodyPart: string,
    roster: readonly qb.QbValue[],
    names: ReadonlyMap<number, string>,
    shapeScript: string,
    more?: SourceLooksMore,
): string {
    const info = new Set<string>();
    let slots = 0;
    for (const e of roster) {
        if (!(e instanceof qb.Struct)) continue;
        for (const [k] of e.entries) if (k !== null) info.add(qb.nameText(k.value, names));
        const specials = e.get("specials");
        const list = specials instanceof qb.Struct ? specials.entries.find(([k]) => k === null)?.[1] : undefined;
        if (Array.isArray(list)) slots = Math.max(slots, list.length);
    }
    const bodyRows = bodies.map(
        (b) =>
            `{type=${nsName(b.type)} parts={${categories.map((c) => `${nsName(c)}=${partName(b.set, c)}`).join(" ")}}` +
            (more?.bodies.get(b.type) ?? []).map((f) => ` ${f}`).join("") +
            "}",
    );
    const extra =
        more === undefined
            ? ""
            : `\n        categories=[${more.categories
                  .map(
                      (c) =>
                          `{name=${nsName(c.name)}${c.probability !== undefined ? ` random_probability=${c.probability}` : ""}}`,
                  )
                  .join(" ")}]` + `\n        reset=${more.reset}\n        randomize=${more.randomize}`;
    return (
        `{\n        body_part=${bodyPart} board_part=board shape_part=${BODY_SHAPE} shape_script=${shapeScript}` +
        `\n        kept=[${["body_type", ...SCALING_FIELDS].join(" ")}]` +
        `\n        bodies=[\n            ${bodyRows.join("\n            ")}\n        ]` +
        `\n        info_fields=[${[...info].map(nsName).join(" ")}]` +
        `\n        special_slots=${slots}${extra}\n    }`
    );
}
// THPS3's appearance fields of the body's size (kept as they are)
const SCALING_FIELDS: readonly string[] = ["height_scale", "weight_scale", "scaling_mode"];

// master_skater_list as THUG2 reads it: profile -> default_appearance, is_male (the body type's), first_name (the display
// name's first word), skater_family and last_name (thug2Roster).
// THUG2's special slots a skater has (src/game/rider/trick_queue.cpp kSpecialTrickSlots).
export const SPECIAL_SLOTS = 12;

function rosterText(
    roster: readonly qb.QbValue[],
    bodyOf: ReadonlyMap<number, Body>,
    names: ReadonlyMap<number, string>,
): string {
    const entries: string[] = [];
    for (const e of roster) {
        if (!(e instanceof qb.Struct)) continue;
        const profile = e.get("profile");
        const body = profile instanceof qb.Name ? bodyOf.get(profile.value) : undefined;
        const s = new qb.Struct(
            e.entries.map(([k, v]) => [
                k !== null && k.value === qb.checksum("profile") ? new qb.Name(qb.checksum("default_appearance")) : k,
                v,
            ]),
        );
        if (s.get("is_male") === undefined) s.set("is_male", body?.male === false ? 0 : 1);
        const display = textOf(s.get("display_name"));
        if (s.get("first_name") === undefined && display !== undefined) s.set("first_name", display.split(" ")[0]!);
        // (THUG2's skater has SPECIAL_SLOTS special slots - the engine reads every one: THPS3's 10 and the rest vacant)
        const specials = s.get("specials");
        const slots = specials instanceof qb.Struct ? specials.entries.find(([k]) => k === null)?.[1] : undefined;
        if (Array.isArray(slots))
            while (slots.length < SPECIAL_SLOTS) {
                const unassigned = new qb.Name(qb.checksum("Unassigned"));
                slots.push(
                    new qb.Struct([
                        [new qb.Name(qb.checksum("trickslot")), unassigned],
                        [new qb.Name(qb.checksum("trickname")), unassigned],
                    ]),
                );
            }
        entries.push(qb.toNs(s, names, 1).trim());
    }
    return thug2Roster(`[\n    ${entries.join("\n    ")}\n]`);
}

// THPS3's Edit Skater pages (casmenu.qb's cas_<page>_children: rows of text and link) as edit_skater_categories and an
// option list per page (THUG2's shape: {text submenu} - a part's options; {text submenu modifier} a colour). A page with
// no row THUG2's menus can show (General: name, age, sex, height...; Stats) is left out and listed.
export const PAGES = ["general", "heads", "torsos", "legs", "pads", "stats"] as const;

// (round T3CAS5) What THPS3 lets a pro change in Create-a-Skater - THPS3.exe 0x00441CC0, which enables a page's rows as
// the page is shown (casmenu.qb's row ids): the General page's Name unless the skater is a pro (is_pro, 0x004BD920);
// its other rows and the Heads page's Face unless the skater is a pro or its head is locked (is_head_locked, 0x004BD950 -
// THPS3's roster sets it on every pro, SetNeversoftSkater 0x0041B5F0 on a loaded Neversoft skater). Every other row is
// open to a pro: Hair, Shirt, Pants, Helmet... (a part's row is disabled only when it has fewer than two options to
// show, 0x00441B60 / 0x004419E0, and a colour row when its part can't be coloured, 0x00441BF0 - for any skater).
// is_locked (0x004BD980) picks only the pages' title: "Edit Skater" when set, else "Create Skater" (0x00442D40).
export type ProLock = "is_pro" | "is_head_locked";
// THPS3's stats display (casmenu.qb: every row of its Stats page links it) and the career's stats screen opened for it
export const STATS_MENU = "cas_stats_display_menu";
export const STATS_SCRIPT = "ported_career_cas_stats";
const PRO_OR_HEAD: readonly ProLock[] = ["is_pro", "is_head_locked"];
export const LOCKED_ROWS: Readonly<Record<string, readonly ProLock[]>> = {
    cas_name: ["is_pro"],
    cas_hometown: PRO_OR_HEAD,
    cas_age: PRO_OR_HEAD,
    cas_sex: PRO_OR_HEAD,
    cas_height: PRO_OR_HEAD,
    cas_weight: PRO_OR_HEAD,
    cas_stance: PRO_OR_HEAD,
    cas_pushstyle: PRO_OR_HEAD,
    cas_trickstyle: PRO_OR_HEAD,
    cas_face: PRO_OR_HEAD,
};
export const TITLE_LOCKED = "Edit Skater";
export const TITLE_OPEN = "Create Skater";
// the set's scripts (in its NeverScript after the global): a row's enabled test (THUG2's options menu runs a row's
// is_enabled_script - mainmenu_cas.qb update_options_menu) and a page's opening with THPS3's title
export const rowEnabledScript = (id: string): string => `${id}_cas_row_enabled`;
export const pageScript = (id: string): string => `${id}_cas_page`;
export const pageLocksScript = (id: string): string => `${id}_cas_page_locks`;
export function editScriptsNs(id: string): string {
    const lock = (flag: ProLock): string =>
        `    if GotParam locked_if_${flag} {\n        if GotParam ${flag} {\n            if (<${flag}> = 1) {\n` +
        "                return is_enabled=0\n            }\n        }\n    }\n";
    return (
        `script ${rowEnabledScript(id)} {\n    GetCurrentSkaterProfileIndex\n` +
        "    GetSkaterProfileInfo player=<CurrentSkaterProfileIndex>\n" +
        lock("is_pro") +
        lock("is_head_locked") +
        "    return is_enabled=1\n}\n" +
        `script ${pageScript(id)} {\n    GetCurrentSkaterProfileIndex\n` +
        "    GetSkaterProfileInfo player=<CurrentSkaterProfileIndex>\n" +
        `    page_title = ${nsString(TITLE_OPEN)}\n` +
        `    if GotParam is_locked {\n        if (<is_locked> = 1) {\n            page_title = ${nsString(TITLE_LOCKED)}\n        }\n    }\n` +
        "    edit_skater_create_options_menu category=<category> options_array=<options_array> title=<page_title>\n" +
        `    ${pageLocksScript(id)}\n}\n` +
        // (THUG2's options menu tests its rows' is_enabled_script as the selection moves - mainmenu_cas.qb
        // update_options_menu - but never the selected one, the first when the page opens: THPS3's page opens with its
        // locked rows locked (0x00441CC0 as the page is shown), the first open one selected)
        `script ${pageLocksScript(id)} {\n` +
        "    if ! ScreenElementExists id=options_vmenu {\n        return\n    }\n" +
        "    GetScreenElementChildren id=options_vmenu\n    GetArraySize <children>\n" +
        "    first = -1\n    index = 0\n    while {\n" +
        "        RemoveParameter is_enabled_script\n        (<children> [<index>]):GetTags\n        enabled = 1\n" +
        "        if GotParam is_enabled_script {\n            <is_enabled_script> <is_enabled_params>\n" +
        "            enabled = <is_enabled>\n        }\n" +
        "        if (<enabled> = 0) {\n" +
        "            SetScreenElementProps {\n                id=(<children> [<index>])\n                not_focusable\n            }\n" +
        "            SetScreenElementProps {\n                id={(<children> [<index>]) child=text}\n                rgba=[70 70 70 120]\n            }\n" +
        "        } else {\n            if (<first> = -1) {\n                first = <index>\n            }\n        }\n" +
        "        index = (<index> + 1)\n    } repeat <array_size>\n" +
        "    if (<first> > 0) {\n        FireEvent type=unfocus target=options_vmenu\n" +
        "        FireEvent type=focus target=options_vmenu data={grid_index=<first>}\n    }\n}\n"
    );
}

// A page's row (THUG2's shape) with its pro lock (LOCKED_ROWS by the row's id).
export function pageRow(
    id: string,
    text: string,
    submenu: string,
    colour: boolean,
    rowId: string | undefined,
    camera?: string,
): string {
    const locks = rowId === undefined ? undefined : LOCKED_ROWS[rowId.toLowerCase()];
    return (
        `{\n            text=${nsLocal(text)}\n            submenu=${submenu}` +
        (colour ? "\n            modifier" : "") +
        // (round CAREERFE2) its part's camera (its game's show script: career_front_end.ts plays its clip)
        (camera === undefined ? "" : `\n            cam_anim_sub=${camera}`) +
        (locks?.length
            ? `\n            is_enabled_script=${rowEnabledScript(id)}\n            is_enabled_params={${locks
                  .map((l) => `locked_if_${l}`)
                  .join(" ")}}`
            : "") +
        "\n        }"
    );
}

function editPages(
    id: string,
    src: Source,
    general: boolean,
    linkOf: (menu: string) => { submenu: string; colour: boolean; category: string; camera?: string } | undefined,
    last: readonly string[] = [],
): { lists: [string, string][]; categories: string; count: number; leftOut: string[]; locked: number } {
    const lists: [string, string][] = [];
    const cats: string[] = [];
    const leftOut: string[] = [];
    let locked = 0;
    for (const page of PAGES) {
        const children = src.globals.get(qb.checksum(`cas_${page}_children`));
        if (!Array.isArray(children)) continue;
        // (round T3CAS6) the General page: its own screen (generalNs)
        if (page === "general" && general) {
            const locks = children.filter((c) => {
                const rowId = c instanceof qb.Struct ? c.get("id") : undefined;
                return rowId instanceof qb.Name && LOCKED_ROWS[qb.nameText(rowId.value, src.names).toLowerCase()];
            }).length;
            locked += locks;
            cats.push(
                `{\n            text=${nsLocal("General")}\n            pad_choose_script=${generalScript(id)}\n        }`,
            );
            continue;
        }
        const rows: string[] = [];
        const dropped: string[] = [];
        for (const c of children) {
            if (!(c instanceof qb.Struct)) continue;
            const text = textOf(c.get("text"));
            const link = c.get("link");
            const linked = link instanceof qb.Name ? linkOf(qb.nameText(link.value, src.names)) : undefined;
            if (text === undefined) continue;
            if (linked === undefined) {
                dropped.push(text);
                continue;
            }
            const rowId = c.get("id");
            const rowName = rowId instanceof qb.Name ? qb.nameText(rowId.value, src.names) : undefined;
            if (rowName !== undefined && LOCKED_ROWS[rowName.toLowerCase()] !== undefined) locked++;
            rows.push(pageRow(id, text, linked.submenu, linked.colour, rowName, linked.camera));
        }
        // (round T3CAS5) THPS3's Stats page: its rows show the skater's stats (each links casmenu.qb's
        // cas_stats_display_menu, STATS_MENU) - the career's stats screen, the one its pause menu opens
        // (ported_careers.ts ported_career_cas_stats: Create-a-Skater's pages again after it)
        const stats = children.filter(
            (c) =>
                c instanceof qb.Struct &&
                c.get("link") instanceof qb.Name &&
                qb.nameText((c.get("link") as qb.Name).value, src.names).toLowerCase() === STATS_MENU,
        ).length;
        if (!rows.length && stats > 0 && stats === dropped.length) {
            cats.push(
                `{\n            text=${nsLocal(page[0]!.toUpperCase() + page.slice(1))}\n` +
                    `            pad_choose_script=${STATS_SCRIPT}\n        }`,
            );
            continue;
        }
        if (dropped.length) leftOut.push(`Edit Skater page ${page}: ${dropped.join(", ")}`);
        if (!rows.length) continue;
        const list = `edit_skater_thps3_${page}_options`;
        lists.push([list, `[\n        ${rows.join("\n        ")}\n    ]`]);
        const title = page[0]!.toUpperCase() + page.slice(1);
        cats.push(
            `{\n            text=${nsLocal(title)}\n            pad_choose_script=${pageScript(id)}\n` +
                `            pad_choose_params={category=${cats.length + 1} options_array=${list}}\n        }`,
        );
    }
    cats.push(...last);
    return { lists, categories: `[\n        ${cats.join("\n        ")}\n    ]`, count: cats.length, leftOut, locked };
}

void key;
void fieldOf;
