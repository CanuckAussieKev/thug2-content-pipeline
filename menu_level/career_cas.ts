// NOT ORIGINAL - (round CAREERCAS) a ported career's own Create-a-Skater: its game's skater parts, pros and CAS options
// in THUG2's place while it runs.
//
// THPS4's Create-a-Skater is the system THUG2's grew from: the same data shapes under the same global names -
// master_editable_list (the parts a skater is built of), a part's array (skater_m_head = [{desc_id frontend_desc mesh
// replace / with ... disqualify_script}]), the pros' appearances (appearance_hawk = {skater_m_head={desc_id=Hawk} ...}),
// the body shapes (hawk_scale_info), master_skater_list (the roster: name, display name, stats, default_appearance) and
// the Edit Skater menus' option lists (edit_skater_head_options = [{text submenu is_visible_script ...}]). THUG2's engine
// builds a skater from whatever those globals hold (casutils' create_model_from_appearance runs the model commands over
// master_editable_list) and THUG2's CAS menus list whatever the option lists hold. So the career's CAS is a set of
// globals, as its tricks are (career_tricks.ts):
//   - the set: the source game's globals reached from its roots (ROOTS: the part list, the scaling list, the roster,
//     the option lists), closed over every global of its scripts a value names - part arrays, appearances, body shapes,
//     colour and option data. Left out: the ped parts (an entry with use_pedpre: THUG2's people keep THUG2's), and the
//     globals the career's trick set has (its key maps: installed by the trick set already);
//   - paths: the set's models and textures are its game's own, converted into the overlay under models\<id>_cas\ and
//     textures\<id>_cas\ (none of THUG2's names) - each mesh made THUG2's skin by the source converter
//     (thps4_peds.convertModel, on its own skeleton) and re-skinned onto THUG2's skater skeleton (retarget/rebind.ts:
//     the same bone map and corrections the career's clips are retargeted with, so a part moves with its source bone in
//     every clip), each texture THUG2's picture file;
//   - body shapes: the source game scales its skeleton's bones by name (hawk_scale_info's left_bicep); THUG2's engine
//     scales THUG2's (Bone_Bicep_L) - each key renamed by the rig's bone map, a key of a bone no THUG2 bone maps from
//     (THPS4's cloth bones) left out and counted;
//   - scripts the set names that THUG2 hasn't (THPS4's cas_temp_disq_remove_long_hair...): translated by the script
//     port, as the trick set's are. A name THUG2 has keeps THUG2's script (the menus' visibility checks, the
//     disqualify helpers of the same name) - listed in the report.
// The overlay gets the set as one global (`<id>_cas_set = {...}`) in Levels.qb; the engine installs its fields over
// THUG2's globals of the same names while the career runs and makes the career's roster from its master_skater_list
// (src/game/skate/career_moves.h, career_profile.h).

import * as fs from "node:fs";
import * as path from "node:path";
import { findArchive } from "thug2-level-converter-core/level_port/archive_files.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import * as thug2Col from "thug2-level-converter-core/level_port/thug2_col.ts";
import * as thug2Scene from "thug2-level-converter-core/level_port/thug2_scene.ts";
import type { Quat, Vec } from "thug2-level-converter-core/level_port/thug2_skeleton.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import * as thps4Peds from "thug2-thps4-level-converter/thps4_levels/thps4_peds.ts";
import * as thps4Scripts from "thug2-thps4-level-converter/thps4_levels/thps4_scripts.ts";
import { Thug1CasFiles } from "thug2-thug1-level-converter/thug1_levels/thug1_cas.ts";
import { makeRebind, type Rebind, type RebindStats, rebindScene } from "../retarget/rebind.ts";
import { checkHierarchy, Retarget, sameNameRules } from "../retarget/retarget.ts";
import type * as ska from "../thaw_bmx/ska.ts";
import * as thps4Skater from "../thps4_skater/convert.ts";
import type { OwnSkater } from "../thps4_skater/own_skeleton.ts";
import { platformOption, sourceTextOption } from "./career_platform.ts";
import { CAS_ROOTS } from "./career_resolution.ts";
import { valueNs } from "./career_tricks.ts";
import { nativeCashPanel } from "./ported_career_hud.ts";

// The roots of a career's CAS set: the source game's globals THUG2's CAS reads by these names (the Create-a-Skater
// layer's - career_resolution.ts CAS_ROOTS / casLayer).
export const ROOTS: readonly string[] = CAS_ROOTS;

// (round CAREERCAS2) Edit Skater's categories. THUG2's top level (mainmenu_cas.qb create_edit_skater_menu) adds its
// seven categories one call each; the overlay's copy (categoriesMenu below) adds them from the list
// `edit_skater_categories` instead - THUG2's own seven, made from those calls, so THUG2's menu is as it was. A career's
// set has its game's list under that name: the source game's top-level menu script's calls of its item command, each
// call's category fields (CATEGORY_KEYS) - THPS4's nine (Information, Head, Torso, Leg, Tattoo, Scale, Pad, Board,
// Secret Gear), their option lists (edit_skater_head_options... - the same shape as THUG2's: text, submenu, the
// visible / enabled scripts) and the scripts they name following through the closure as any root's names do.
export const CATEGORIES = "edit_skater_categories";
export const CATEGORY_KEYS: readonly string[] = [
    "text",
    "pad_choose_script",
    "pad_choose_params",
    "is_visible_script",
    "is_visible_params",
    "is_enabled_script",
    "is_enabled_params",
];

export const setGlobal = (id: string): string => `${id}_cas_set`;
// (round PORTGAP 3) A script of its game's that a set brings, under the set's own name - as the set's other names
// (setGlobal, casScreenNames) and THPS3's set's scripts (career_cas_thps3_neversoft.ts portScript). Under its game's
// name it was a name of a start file (Levels.qb, where the sets are) that two careers' sets both defined (THPS4's and
// THUG1's check_for_head_flags, currently_editing_custom...: the later one's ran in both) and that its game's ported
// levels define too, now that they bring from every file of their game (launch_boardshop_menu,
// remove_pause_menu_textures_from_vram): such a level replaced the set's while it was loaded and its unload took it away
// (overlay_names.ts). A level's call of the name is its own copy's, as its game's.
export const casScriptName = (id: string, name: string): string => `${id}_cas_${name}`;

// A script's code (`code`, as the translator gives it) with its names renamed (`to`, by checksum): every name but a
// key's (`name =`).
export function withNamesRenamed(code: Uint8Array, to: ReadonlyMap<number, number>): Buffer {
    const out = Buffer.from(code);
    const toks = [...qb.tokens(out)];
    toks.forEach(([at, ty, p], k) => {
        if (ty !== 0x16 || toks[k + 1]?.[1] === 0x07) return;
        const n = to.get(p.readUInt32LE(0));
        if (n !== undefined) out.writeUInt32LE(n, at + 1);
    });
    return out;
}

// NeverScript text (a global's value) with its names renamed (`to`: lower-case name -> name): a bare name, not a key
// (`name =`), not in a string.
export function withTextRenamed(text: string, to: ReadonlyMap<string, string>): string {
    if (to.size === 0) return text;
    const word = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|\b([A-Za-z_][A-Za-z0-9_]*)\b(?!\s*=)/g;
    return text.replace(word, (m, str: string | undefined, name: string) =>
        str !== undefined ? m : (to.get(name.toLowerCase()) ?? m),
    );
}
export const SKATER_ASSET_INFO = "skater_asset_info";
// (round T3LOAD2) THUG2's structure every appearance is read over (THUG2.exe 0x00488F40) - a set's own while it's in use
export const APPEARANCE_INIT = "appearance_init_structure";
// (round SKATERUI) THUG2's list of the bones a body shape scales non-locally from (scripts\game\scaling.qb
// nonlocal_bones: Bone_Collar_L / _R - src/engine/gfx/rig.cpp apply_bone_scales: every bone after the first of them, in
// the skeleton's order, scales its children too). Neither source game has one: THPS4's body shape scales every bone
// locally - about itself, its children untouched - unless the shape says scaleFromOrigin (THPS4.exe 0x004786C0, the
// 0x20000000 bit, applied after the hierarchy at 0x00479390), THPS3 scales each vertex about its bone (THPS3.exe
// 0x005027D0 - career_cas_thps3_body.ts). On the career's own skeleton (its collars named as THUG2's) THUG2's list made
// the arms, hands and legs of every shape scale through their children: the hands grew by the arm's scales, stretched
// along the bones' axes. The set's own list - the source game's, none (empty) when it has none - is in place while it runs.
export const NONLOCAL_BONES = "nonlocal_bones";
export const nonlocalBonesField = (own: string | undefined): [string, string] => [NONLOCAL_BONES, own ?? "[\n    ]"];
export const modelFolder = (id: string): string => `models/${id}_cas`;
export const textureFolder = (id: string): string => `textures/${id}_cas`;

// The games with a CAS rig: the install the parts and textures are read from, and (round CAREERCAS2) its Edit Skater
// top level - the script that makes it and the command it adds a category with (THPS4's skateshop.qb).
// (round T3CAS2) `translate`: the game's CAS isn't THUG2-shaped - its set is made by career_cas_thps3.ts, not copied.
export interface CasRig {
    install: "thps3" | "thps4" | "thug1";
    menu: { script: string; item: string };
    // (round T1CAS) the level whose own script file holds its game's Create-a-Skater screens (THUG1's ran in its
    // Create-a-Skater level, load_CAS: CAS_BEDROOM_scripts.qb has create_pre_cas_menu, create_edit_skater_menu and the
    // main page edit_skater_create_main_menu) - read from the install beside the career's staged scripts
    levelScripts?: string;
    // (round T1CAS) the rig its parts are re-skinned by when the career's clips bring none (a career without its game's
    // trick set - THUG1's, whose skater plays THUG2's clips until round T1SKATER): its skeleton onto THUG2's skater's
    retarget?: (install: string, game: string) => Retarget;
    translate?: true;
    // (round CAREERSHOP) the commands THUG2 has that its game's converter keeps in the career's scripts although the core's
    // script port leaves them out of level scripts (thug2-thps4-level-converter thps4_scripts.ts KEPT_IN) - the screens
    // brought here keep them too: THPS4's launch_boardshop_menu turns the skate shop's camera to the deck wall
    // (`PlaySkaterCamAnim name=SS_BoardSelect play_hold`); left out, the deck page's boards stayed off screen
    keptIn?: readonly string[];
}
export const CAS_RIGS: Readonly<Record<string, CasRig>> = {
    THPS3: {
        install: "thps3",
        // (THPS3's pages: casmenu.qb's cas_<page>_children - career_cas_thps3.ts; no top-level script of calls)
        menu: { script: "attach_new_cas_multi_menu", item: "attach_new_cas_page_menu" },
        translate: true,
    },
    THPS4: {
        install: "thps4",
        menu: { script: "edit_skater_create_main_menu", item: "edit_skater_menu_add_item" },
        keptIn: thps4Scripts.KEPT_IN,
    },
    // (round T1CAS) THUG1's main page adds its categories with edit_skater_icon_menu_add_item (Pre-made Skaters,
    // Information, Head, Torso, Leg, Tattoo, Scale and Pad Options; its Done row alone with edit_skater_menu_add_item)
    THUG1: {
        install: "thug1",
        menu: { script: "edit_skater_create_main_menu", item: "edit_skater_icon_menu_add_item" },
        levelScripts: "CAS_BEDROOM",
        retarget: (install, game) => thug1Retarget(install, game),
    },
};

export type Decompile = (data: Buffer, name: string) => string;

// (round T4CAS3) How the set's parts are skinned: re-skinned onto THUG2's skater by the clips' rig (`retarget`), or as
// they are, on the skater's own skeleton (`own`: thps4_skater/own_skeleton.ts - its bones named as the skeleton names
// them, its skeleton and load script named in the set's skater_asset_info).
export type CasSkin = { retarget: Retarget } | { own: OwnSkater };

export interface CasSet {
    global: string;
    ns: string; // `<global> = {...}` and the scripts it needs, NeverScript
    names: string[]; // the set's fields
    files: Map<string, Buffer>; // overlay path (with /) -> bytes
    report: string[];
    owned?: string[]; // (round SHOPCAM3) buildCasSet's `owned` texts, their texture strings the set's files
    // (round PORTGAP 3) the name a script of its game's the set brought goes by (casScriptName); any other as it is - what
    // the career's other screens open it by (a shop row's `opens`)
    scriptName?: (name: string) => string;
    counts: {
        globals: number;
        parts: number; // part arrays
        categories: number; // (round CAREERCAS2) Edit Skater's categories (0: the game has no menu script - THUG2's)
        pros: number; // the roster's entries
        meshes: number;
        meshesMissing: string[];
        meshesUnread: string[]; // a model the converter can't read: why
        textures: number;
        texturesMissing: string[];
        shapeKeysDropped: string[];
        scriptsBrought: string[];
        scriptsThug2: string[];
        // (round CAREERPLAY) of the brought, those only a brought script names (a menu row's value - followed)
        scriptsFollowed?: string[];
        rebind: RebindStats;
    };
}

// --- the source game's globals as NeverScript text --------------------------------------------------------------------

interface Source {
    text: Map<number, { name: string; value: string; file: string }>; // global -> its value's text
    scripts: Set<number>;
    names: Map<number, string>;
}

// A NeverScript file's top-level globals: `name = value` blocks (a line at column 0 starts one; scripts and the
// checksum list end one).
export function splitGlobals(text: string): { name: string; value: string }[] {
    const out: { name: string; value: string }[] = [];
    let current: { name: string; lines: string[] } | null = null;
    const end = (): void => {
        if (current) out.push({ name: current.name, value: current.lines.join("\n").trim() });
        current = null;
    };
    for (const line of text.split("\n")) {
        const head = /^([A-Za-z_][A-Za-z0-9_]*|`[^`]+`|#[0-9A-Fa-f]{8}) = ?(.*)$/.exec(line);
        if (head) {
            end();
            current = { name: head[1]!, lines: [head[2]!] };
        } else if (/^(script |__register_checksums__)/.test(line) || /^[A-Za-z_]/.test(line)) {
            end();
        } else if (current) {
            current.lines.push(line);
        }
    }
    end();
    return out;
}

const nameKey = (name: string): number => {
    if (name.startsWith("`")) return qb.checksum(name.slice(1, -1));
    if (name.startsWith("#")) return Buffer.from(name.slice(1), "hex").readUInt32LE(0);
    return qb.checksum(name);
};

// (round T1CAS) The source's script files: the career's staged .qb (in name order), then `extra` - its game's level script
// files the set reads too (CasRig.levelScripts), in name order.
export type ExtraScripts = ReadonlyMap<string, Buffer>;
export function qbFiles(folder: string, extra: ExtraScripts = new Map()): [string, Buffer][] {
    const staged = fs
        .readdirSync(folder)
        .filter((n) => n.toLowerCase().endsWith(".qb"))
        .sort()
        .map((n): [string, Buffer] => [n, fs.readFileSync(path.join(folder, n))]);
    return [...staged, ...[...extra].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))];
}

// (its game's .qb read as that game writes them - core's scriptsDefinedIn, round RNDTOK: THPS4's random tokens carry
// no weights)
function readSource(folder: string, decompile: Decompile, game: qb.QbGame, extra: ExtraScripts): Source {
    const text = new Map<number, { name: string; value: string; file: string }>();
    const scripts = new Set<number>();
    const names = new Map<number, string>();
    for (const [file, data] of qbFiles(folder, extra)) {
        for (const s of scriptPort.scriptsDefinedIn(data, game)) scripts.add(s);
        let parsed: qb.QbFile | undefined;
        try {
            parsed = new qb.QbFile(data, file);
        } catch {
            parsed = undefined;
        }
        // (a script held in a structure - THPS4's part lists' disqualify_script - has no value text of the core's:
        // such a file's globals are NeverScript's)
        if (parsed !== undefined && !parsed.globals.some(([, v]) => qb.holdsScript(v))) {
            for (const [k, v] of parsed.names) names.set(k, v);
            for (const [k, v] of parsed.globals)
                text.set(k.value, {
                    name: qb.nameText(k.value, parsed.names),
                    value: valueNs(v, parsed.names, 0),
                    file,
                });
        } else {
            // (a file the core's reader can't parse or write as text: NeverScript's)
            for (const g of splitGlobals(decompile(data, file))) {
                const k = nameKey(g.name);
                if (!g.name.startsWith("#") && !g.name.startsWith("`")) names.set(k, g.name);
                text.set(k, { name: g.name, value: g.value, file });
            }
        }
    }
    return { text, scripts, names };
}

// (round T1CAS) The roster's fields that bind its skaters' tricks (the profile's trick_mapping, its default and the special
// slots - src/game/skate/career_profile.h): the trick set's, not the Create-a-Skater's.
export const ROSTER_BINDINGS: readonly string[] = ["trick_mapping", "default_trick_mapping", "specials"];

// A value's text without its `<key>=<value>` fields of `keys` (at any depth; a value a name, number or a bracketed
// structure / array).
export function withoutFields(value: string, keys: readonly string[]): string {
    const want = new Set(keys.map((k) => k.toLowerCase()));
    let out = "";
    let i = 0;
    const key = /\b([A-Za-z_][A-Za-z0-9_]*)=/y;
    while (i < value.length) {
        key.lastIndex = i;
        const m = (i === 0 || /[\s{[(]/.test(value[i - 1]!)) && key.exec(value);
        if (!m || !want.has(m[1]!.toLowerCase())) {
            out += value[i];
            i++;
            continue;
        }
        let j = i + m[0].length;
        if (value[j] === "{" || value[j] === "[") {
            let depth = 0;
            for (; j < value.length; j++) {
                if (value[j] === "{" || value[j] === "[") depth++;
                if ((value[j] === "}" || value[j] === "]") && --depth === 0) {
                    j++;
                    break;
                }
            }
        } else {
            while (j < value.length && !/\s/.test(value[j]!)) j++;
        }
        i = j;
    }
    return out;
}

// The names a value's text uses (its strings left out).
export function namesInText(value: string): Set<number> {
    const bare = value.replace(/%?"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, " ");
    const out = new Set<number>();
    for (const m of bare.matchAll(/`([^`]+)`|#([0-9A-Fa-f]{8})\b|\b([A-Za-z_][A-Za-z0-9_]*)\b/g)) {
        if (m[1] !== undefined) out.add(qb.checksum(m[1]));
        else if (m[2] !== undefined) out.add(Buffer.from(m[2], "hex").readUInt32LE(0));
        else out.add(qb.checksum(m[3]!));
    }
    return out;
}

// The structure each call of `command` in `script` is given (`command {...}`), in order - from the file's own bytes, a
// call's structure spanning lines as it is written.
export function callStructs(data: Buffer, script: number, command: number, weights: boolean, name = "qb"): qb.Struct[] {
    const toks = [...qb.tokens(data, weights)];
    const out: qb.Struct[] = [];
    let inScript = false;
    for (let i = 0; i < toks.length; i++) {
        const [, t, p] = toks[i]!;
        if (t === 0x23 && toks[i + 1]?.[1] === 0x16) {
            inScript = toks[i + 1]![2].readUInt32LE(0) === script;
            i++;
            continue;
        }
        if (t === 0x24) inScript = false;
        if (!inScript || t !== 0x16 || p.readUInt32LE(0) !== command || toks[i + 1]?.[1] !== 0x03) continue;
        let depth = 0;
        let j = i + 1;
        for (; j < toks.length; j++) {
            if (toks[j]![1] === 0x03) depth++;
            if (toks[j]![1] === 0x04 && --depth === 0) break;
        }
        const end = toks[j + 1]?.[0] ?? data.length;
        // (the structure as a one-global file: `x = {...}`)
        const head = Buffer.from([0x16, 0, 0, 0, 0, 0x07]);
        const parsed = new qb.QbFile(
            Buffer.concat([head, data.subarray(toks[i + 1]![0], end), Buffer.from([0])]),
            name,
            weights,
        );
        const value = parsed.globals[0]?.[1];
        if (value instanceof qb.Struct) out.push(value);
        i = j;
    }
    return out;
}

// The game's Edit Skater categories as `edit_skater_categories`' value (NeverScript), or undefined when the game has
// no such menu script.
// (round CAREERPLAY2) `inScreen`: a category whose page is its game's own (`isPage` of its pad_choose_script) opens it in
// its game's Create-a-Skater screen (casScreen): pad_choose_script the screen, pad_choose_params {page=<its script>
// page_params=<its params>}.
export function categoriesValue(
    folder: string,
    rig: CasRig,
    names: ReadonlyMap<number, string>,
    inScreen?: { screen: string; isPage: (script: number) => boolean },
    extra: ExtraScripts = new Map(),
): { value: string; count: number } | undefined {
    const keys = new Set(CATEGORY_KEYS.map(qb.checksum));
    for (const [file, data] of qbFiles(folder, extra)) {
        const calls = callStructs(
            data,
            qb.checksum(rig.menu.script),
            qb.checksum(rig.menu.item),
            qb.RANDOM_WEIGHTS[rig.install],
            file,
        );
        if (!calls.length) continue;
        // (a value naming the menu script's own parameters - `edit_skater_menu_params=<...>`, its caller's - has no
        // value in a list: left out, as the call passes nothing when the script got nothing)
        const own = (v: qb.QbValue): boolean => v instanceof qb.AllArgs || v instanceof qb.Arg;
        const strip = (v: qb.QbValue): qb.QbValue =>
            v instanceof qb.Struct
                ? new qb.Struct(v.entries.filter(([, x]) => !own(x)).map(([k, x]) => [k, strip(x)]))
                : v;
        const entries = calls.map(
            (c) => new qb.Struct(c.entries.filter(([k, v]) => k !== null && keys.has(k.value) && !own(v))),
        );
        const [chooseKey, paramsKey] = [qb.checksum("pad_choose_script"), qb.checksum("pad_choose_params")];
        const inItsScreen = (entry: qb.Struct): qb.Struct => {
            const script = entry.entries.find(([k]) => k?.value === chooseKey)?.[1];
            if (inScreen === undefined || !(script instanceof qb.Name) || !inScreen.isPage(script.value)) return entry;
            const params = entry.entries.find(([k]) => k?.value === paramsKey)?.[1];
            const page = new qb.Struct([
                [new qb.Name(qb.checksum("page")), script],
                ...(params === undefined ? [] : ([[new qb.Name(qb.checksum("page_params")), params]] as qb.Entry[])),
            ]);
            return new qb.Struct([
                ...entry.entries.filter(([k]) => k?.value !== chooseKey && k?.value !== paramsKey),
                [new qb.Name(chooseKey), new qb.Name(qb.checksum(inScreen.screen))],
                [new qb.Name(paramsKey), page],
            ]);
        };
        return {
            value: valueNs(
                entries.map((e) => inItsScreen(strip(e) as qb.Struct)),
                names,
                1,
            ),
            count: entries.length,
        };
    }
    return undefined;
}

// The part arrays a part list's entries flagged use_pedpre name (THUG2's people keep THUG2's).
function pedParts(listText: string): Set<number> {
    const out = new Set<number>();
    for (const m of listText.matchAll(/\{[^{}]*\}/g)) {
        if (!/\buse_pedpre\b/.test(m[0])) continue;
        const part = /\bpart=([A-Za-z_][A-Za-z0-9_]*)/.exec(m[0]);
        if (part) out.add(qb.checksum(part[1]!));
    }
    return out;
}

// --- the rig: the source game's files, its bind pose and its rebind onto THUG2's skater ----------------------------------

// (round T1CAS) A part's model in THUG2's form, on its game's skeleton.
export interface CasModel {
    skin: Buffer;
    tex: Buffer;
    cas: Buffer | null;
}
// (round T1CAS) The source game's Create-a-Skater files, by the paths its part lists name: a part's model (`rel` under
// models\ - "skater_m/head_hawk.skin"; null: its game hasn't it; throws an error named FormatError on one it can't read),
// a texture (`rel` under textures\ without its extension; null: none), its skater skeleton's bind pose (local, Hamilton -
// the pose its models are modelled in) and its game's level script files the set reads (CasRig.levelScripts).
export interface CasFiles {
    model(rel: string, mesh: string): CasModel | null;
    texture(rel: string): Buffer | null;
    bind(): { q: Quat; t: Vec }[];
    extraScripts: ExtraScripts;
}

// THPS4's: <stem>skin.dat / tex.dat (thps4_peds), <name>img.dat pictures (nativeCashPanel), anims\Ped_F\default.ska.
function thps4Files(install: string): CasFiles {
    const data = findCaseless(install, "data");
    if (data === null) throw new Error(`${install}: no data folder`);
    return {
        model: (rel, mesh) => {
            const found = thps4Peds.modelFilesIn(data, rel);
            return found === null ? null : thps4Peds.convertModel(found, mesh);
        },
        texture: (rel) => {
            const parts = rel.split("/");
            const dir = findCaseless(data, "textures", ...parts.slice(0, -1));
            const file = dir === null ? undefined : textureFile(fs.readdirSync(dir), parts.at(-1)!);
            return dir === null || file === undefined ? null : nativeCashPanel(fs.readFileSync(path.join(dir, file)));
        },
        bind: () => {
            const tables: ska.KeyTables = {
                q: fs.readFileSync(findCaseless(data, "anims", "standardkeyQ.bin")!),
                t: fs.readFileSync(findCaseless(data, "anims", "standardkeyT.bin")!),
            };
            const bindFile = thps4Skater.thps4File(data, "anims\\Ped_F\\default.ska");
            if (bindFile === null)
                throw new Error("THPS4: no anims\\Ped_F\\default.ska (the bind pose its models are in)");
            const bind = thps4Skater.readClip(fs.readFileSync(bindFile), tables, "default.ska");
            return bind.rotations.map((r, b) => ({
                q: [...(r[0]?.q ?? ([0, 0, 0, 1] as const))] as Quat,
                t: [...(bind.translations[b]![0]?.t ?? ([0, 0, 0] as const))] as Vec,
            }));
        },
        extraScripts: new Map(),
    };
}

// (round T1CAS) THUG1's: its archives' skater parts and pictures (thug2-thug1-level-converter thug1_cas.ts - skins on
// THPS5_human, whose rest pose they are modelled in) and the Create-a-Skater level's script file.
function thug1Files(install: string, rig: CasRig): CasFiles {
    const files = new Thug1CasFiles(install);
    const extra = new Map<string, Buffer>();
    if (rig.levelScripts !== undefined) {
        const data = files.levelScripts(rig.levelScripts);
        if (data === null) throw new Error(`THUG1: no Levels\\${rig.levelScripts}\\${rig.levelScripts}_scripts.qb`);
        extra.set(`${rig.levelScripts.toLowerCase()}_scripts.qb`, data);
    }
    return {
        model: (rel) => files.model(rel),
        texture: (rel) => files.texture(rel),
        bind: () => files.skeleton().rest.map((r) => ({ q: [...r.q] as Quat, t: [...r.t] as Vec })),
        extraScripts: extra,
    };
}

export function casFiles(rig: CasRig, install: string): CasFiles {
    return rig.install === "thug1" ? thug1Files(install, rig) : thps4Files(install);
}

// (round T1ANIMS: used only without THUG1's skater rig - career_anims.ts SKATER_RIGS.THUG1 puts the career's skater on
// THPS5_human itself, its parts as they are)
// (round T1CAS) THUG1's skater on THUG2's: THPS5_human onto THPS6_Human - each THUG2 bone from THUG1's bone of the same
// name (the two skeletons share 47 of their bones' names: THUG2's dropped THUG1's jaw, brow, second ponytail bone and
// four others, and added three), the others at rest; the parts are re-skinned by it (rebind.ts: a THUG1-only bone's
// vertices move with its nearest mapped ancestor - the jaw's with the head). The skater still plays THUG2's clips (its
// own are round T1SKATER's).
// (round T1CUTACTORS) The bones hung straight from the root (the hips and the board: what THUG1's clips move - a
// cutscene's stand-in walks, sits, and has its board taken from it) carry their clip's positions, by the THPS4 rig's
// hips rule (Retarget "scale": the source's position times the two rest heights' ratio - 1 here, both skeletons' hips
// rest at the same height); every other bone keeps its rest offset from its parent. In the rest pose (the parts'
// rebind) a carried bone is where it rests, so the rebind is unchanged.
export function thug1Retarget(install: string, game: string): Retarget {
    const source = new Thug1CasFiles(install).skeleton();
    const target = thps4Skater.thug2Skeleton(thps4Skater.readThug2Skeleton(game));
    const rules = sameNameRules(source, target);
    checkHierarchy(source, target, rules);
    return new Retarget(source, target, { rules });
}

// (round T1ANIMS: sameNameRules moved to retarget.ts - THUG1's skater rig uses it too)
export { sameNameRules };

function rebindOf(files: CasFiles, retarget: Retarget): Rebind {
    return makeRebind(retarget, files.bind());
}

// The source bone name -> THUG2 bone name of the rig's map (thps4_skater BONES, the plain entries).
function boneNames(): Map<string, string> {
    const out = new Map<string, string>();
    for (const [to, from] of Object.entries(thps4Skater.BONES))
        if (typeof from === "string") out.set(from.toLowerCase(), to);
    return out;
}

// A source bone's name (lower case) -> its name on the skater's skeleton (undefined: the skeleton hasn't it).
export interface BoneNames {
    get(name: string): string | undefined;
}

// A body shape's text with its bone keys renamed to THUG2's (keys that aren't bones - scale - kept); `dropped` gets the
// source bones without a THUG2 bone.
export function renameShape(value: string, bones: BoneNames, dropped: Set<string>): string {
    return value
        .split("\n")
        .map((line) => {
            const m = /^(\s*)([A-Za-z_][A-Za-z0-9_]*)=(\(.*\))\s*$/.exec(line);
            if (!m) return line;
            const to = bones.get(m[2]!.toLowerCase());
            if (to === undefined) {
                dropped.add(m[2]!);
                return null;
            }
            return `${m[1]}${to}=${m[3]}`;
        })
        .filter((l): l is string => l !== null)
        .join("\n");
}

// A bone group (`[head, jaw, neck]`: the bones a scaling slider scales together - a list of names at least half of
// them the source skeleton's bones, `isBone`: the rest are bones its skeleton files haven't, brain_zz) with its bones renamed to THUG2's -
// each once; a source bone without a THUG2 bone left out and added to `dropped`. Null when `value` isn't such a list.
export function renameBoneList(
    value: string,
    bones: BoneNames,
    isBone: (name: string) => boolean,
    dropped: Set<string>,
): string | null {
    const m = /^\[([A-Za-z0-9_,\s]*)\]$/.exec(value.trim());
    if (!m) return null;
    const names = m[1]!.split(/[\s,]+/).filter((n) => n.length);
    if (!names.length || names.filter(isBone).length * 2 < names.length) return null;
    const out: string[] = [];
    for (const n of names) {
        const to = bones.get(n.toLowerCase());
        if (to === undefined) dropped.add(n);
        else if (!out.includes(to)) out.push(to);
    }
    return `[${out.join(", ")}]`;
}

// A structure global whose entries are vectors keyed by the source skeleton's bones (a body shape; `scale` its size).
const isBodyShape = (value: string, isBone: (name: string) => boolean): boolean => {
    const keys = [...value.matchAll(/^\s*([A-Za-z_][A-Za-z0-9_]*)=\(/gm)].map((m) => m[1]!);
    return keys.length > 0 && keys.every(isBone);
};

// The file of a texture `name` (`<name>img.dat`) among `entries`. The source game's disc cut long file names to 30
// characters (CS_DM_Tat_Head_Chest_06img.da, CS_JB_F_shirt_buttondwn_camo.i): a cut name is its file when it is the
// only one that starts the full name (dots aside).
export function textureFile(entries: readonly string[], name: string): string | undefined {
    const want = `${name}img.dat`.toLowerCase();
    const exact = entries.find((e) => e.toLowerCase() === want);
    if (exact !== undefined) return exact;
    const plain = (s: string): string => s.toLowerCase().replaceAll(".", "");
    const cut = entries.filter((e) => e.length >= 29 && e.length < want.length && plain(want).startsWith(plain(e)));
    return cut.length === 1 ? cut[0] : undefined;
}

// The roster with each skater's skater_family, THUG2's name for what its is_pro says (THUG2's menus and goal scripts
// tell pros from custom skaters by it - family_pro / family_custom; the source game's roster has is_pro only). A skater
// whose roster has them keeps its own.
export function withFamilies(roster: string): string {
    if (/\bskater_family=/.test(roster)) return roster;
    return roster.replace(
        /^(\s*)is_pro=([01])[ \t]*$/gm,
        (_, pad: string, pro: string) =>
            `${pad}is_pro=${pro}\n${pad}skater_family=${pro === "1" ? "family_pro" : "family_custom"}`,
    );
}

// (round T3CAS7) The roster with each skater's last_name, which THUG2 reads as required of a pro - its voice
// (PlaySkaterStream, 0x005B4AF0: without one a null text was copied - the crash on choosing a pro in a ported career)
// and GetSkaterLastName: the last word of its display_name (THPS3's roster has display_name only, THPS4's first_name
// too). A roster that has them keeps its own.
export function withLastNames(roster: string): string {
    if (/\blast_name=/.test(roster)) return roster;
    return roster.replace(
        /^(\s*)display_name="([^"\n]*)"[ \t]*$/gm,
        (line: string, pad: string, display: string) =>
            `${line}\n${pad}last_name="${display.trim().split(/\s+/).at(-1) ?? ""}"`,
    );
}

// The source game's roster in THUG2's form (withFamilies, withLastNames).
export function thug2Roster(roster: string): string {
    return withLastNames(withFamilies(roster));
}

// --- (round CAREERPLAY2) its game's Create-a-Skater screen ----------------------------------------------------------
//
// A page of its game's Create-a-Skater runs in the screen its game built it in: THPS4's pages (Secret Gear's
// edit_skater_create_secret_gear_menu, the info page...) put their block in edit_skater_anchor_middle on edit_skater_anchor
// under select_skater_mainbar - the frame skateshop.qb create_edit_skater_menu builds before it calls its main page
// (edit_skater_create_main_menu), and a page then replaces the main page's block (THPS4's own pattern:
// exit_onscreen_keyboard_from_edit_skater's `create_edit_skater_menu` then `edit_skater_info_menu`). The career's CAS is
// THUG2's screen with its game's categories (categoriesValue), which has none of that frame - a page of its game's built
// there had no parent (the Secret Gear crash, a sprite with no window). So a category whose page is its game's opens
// the game's screen first, as its game had it open when the row was chosen: the screen - the script that calls the rig's
// main page, found in the source (casScreen) - brought under the set's name (casScreenNames' screen), its main page
// call the page asked for (framePage: `page` / `page_params`); the page's way back to the main page (its pad_back_script
// edit_skater_create_main_menu) is the port's main page (career_menu.ts THPS4_PAGES). A brought script's call of the
// game's Create-a-Skater screen (THPS4's launch_secret_gear: skateshop_create_cas_menu, then the Secret Gear page) is the
// career's CAS made ready (ported_careers.ts ported_career_cas_prepare) and the screen (enter).

// The script of the source that calls the rig's main page as a statement (THPS4's create_edit_skater_menu): undefined
// when no script or more than one does.
export function casScreen(
    folder: string,
    rig: CasRig,
    names: ReadonlyMap<number, string> = new Map(),
    extra: ExtraScripts = new Map(),
): { script: string; main: string } | undefined {
    const main = qb.checksum(rig.menu.script);
    const callers = new Map<number, string>();
    for (const [, data] of qbFiles(folder, extra)) {
        const toks = [...qb.tokens(data, qb.RANDOM_WEIGHTS[rig.install])];
        const nameOf = new Map<number, string>();
        for (const [, ty, p] of toks)
            if (ty === 0x2b) nameOf.set(p.readUInt32LE(0), p.subarray(4, p.length - 1).toString("latin1"));
        let script: number | null = null;
        let lineStart = false;
        for (let i = 0; i < toks.length; i++) {
            const [, ty, p] = toks[i]!;
            if (ty === 0x23 && toks[i + 1]?.[1] === 0x16) {
                script = toks[i + 1]![2].readUInt32LE(0);
                i++;
                lineStart = false;
                continue;
            }
            if (ty === 0x24) script = null;
            if (ty === 0x01 || ty === 0x02) {
                lineStart = true;
                continue;
            }
            if (ty === 0x2b) continue;
            if (lineStart && script !== null && ty === 0x16 && p.readUInt32LE(0) === main)
                callers.set(script, nameOf.get(script) ?? qb.nameText(script, names));
            lineStart = false;
        }
    }
    if (callers.size !== 1) return undefined;
    return { script: [...callers.values()][0]!, main: rig.menu.script };
}

// The port's names for a set's screen: the game's screen (`<id>_cas_screen`), its main page call (`<id>_cas_frame_page`:
// the page asked for, or nothing - a page called next builds it), the screen opened from THUG2's (`<id>_cas_open`: THUG2's
// category bar unfocused first - ported_careers.ts ported_career_cas_bar_unfocus) and a brought call of its game's CAS screen
// (`<id>_cas_enter`).
export function casScreenNames(id: string): { screen: string; framePage: string; open: string; enter: string } {
    return {
        screen: `${id}_cas_screen`,
        framePage: `${id}_cas_frame_page`,
        open: `${id}_cas_open`,
        enter: `${id}_cas_enter`,
    };
}

// The screen's translated code as the set's: its own name the set's screen, its main page call (the rig's main page -
// renamed by the set's renames) the frame page.
export function screenAsTheSets(
    code: Uint8Array,
    screen: { script: string; main: string },
    names: { screen: string; framePage: string },
    renames: Readonly<Record<string, string>>,
): Buffer {
    const out = Buffer.from(code);
    const self = qb.checksum(screen.script);
    const main = qb.checksum(renames[screen.main] ?? screen.main);
    let first = true;
    for (const [at, ty, p] of qb.tokens(out)) {
        if (ty !== 0x16) continue;
        const k = p.readUInt32LE(0);
        if (first && k === self) out.writeUInt32LE(qb.checksum(names.screen), at + 1);
        else if (k === main) out.writeUInt32LE(qb.checksum(names.framePage), at + 1);
        first = false;
    }
    return out;
}

// The set's frame page, its opening from THUG2's screen and its entry (NeverScript). The entry makes the career's CAS
// ready only when it isn't up (THUG2's category bar is its mark - the new front end reads it so): its game's screen script
// (THPS4's skateshop_create_cas_menu) loads no skater but from the main menu - its shop and its CAS ran in the skate shop
// with the skater there - and Secret Gear's buy calls it again from inside the CAS (secret_bought, launch_secret_gear).
export function screenScripts(names: { screen: string; framePage: string; open: string; enter: string }): string {
    return (
        `script ${names.framePage} {\n    if GotParam page {\n        <page> <page_params>\n    }\n}\n` +
        `script ${names.open} {\n    ported_career_cas_bar_unfocus\n    ${names.screen} <...>\n}\n` +
        `script ${names.enter} {\n    if ! ScreenElementExists id=cas_category_anchor {\n        ported_career_cas_prepare\n    }\n    ${names.open} <...>\n}\n`
    );
}

// (round CAREERPLAY2) Its game's career commands as the career's, in the scripts its Create-a-Skater brings: THPS4's cash
// (GoalManager_GetCash / SpendCash: the engine's career cash, src/game/skate/ported_career.cpp) and its global flags
// (GetGlobalFlag / SetGlobalFlag / UnSetGlobalFlag: the career's flags, named and saved with it) - as the converter makes
// them in the career's other scripts (thug2-thps4-level-converter thps4_cash.ts COMMAND_EDITS, thps4_points.ts
// NAME_EDITS). Secret Gear and the deck page buy with them: a flag and the cash, as THPS4's secret_bought /
// boardshop_buy_deck_accept.
export const CAREER_COMMANDS: Readonly<Record<string, string>> = {
    GoalManager_GetCash: "PortedCareer_GetCash",
    GoalManager_SpendCash: "PortedCareer_SpendCash",
    GetGlobalFlag: "PortedCareer_GetFlag",
    SetGlobalFlag: "PortedCareer_SetFlag",
    UnSetGlobalFlag: "PortedCareer_UnSetFlag",
};

// A source file's data with its game's career commands named as the career's (CAREER_COMMANDS): every name token of one.
// (and the set's renames: its game's screens the port has screens of - a page's way back is a value, `pad_back_script =
// edit_skater_create_main_menu`, which the translator's renames don't reach) - a script's own name kept.
export function withCareerCommands(
    data: Uint8Array,
    weights: boolean,
    renames: Readonly<Record<string, string>> = {},
): Buffer {
    const out = Buffer.from(data);
    const to = new Map(
        Object.entries({ ...CAREER_COMMANDS, ...renames }).map(([a, b]) => [qb.checksum(a), qb.checksum(b)] as const),
    );
    let defining = false;
    for (const [at, ty, p] of qb.tokens(out, weights)) {
        const k = ty === 0x16 && !defining ? to.get(p.readUInt32LE(0)) : undefined;
        if (k !== undefined) out.writeUInt32LE(k, at + 1);
        defining = ty === 0x23;
    }
    return out;
}

// --- the set ------------------------------------------------------------------------------------------------------------

export function buildCasSet(
    id: string,
    folder: string,
    game: string,
    install: string,
    skin: CasSkin,
    decompile: Decompile,
    compileScripts: (scripts: ReadonlyMap<number, Uint8Array>, names: ReadonlyMap<number, string>) => string,
    trickFields: ReadonlySet<number>,
    rig: CasRig,
    thug2Menus: ReadonlySet<number>, // (round CAREERCAS2) the scripts of THUG2's front-end level (thug2MenuScripts)
    // (round CAREERPLAY) the scripts the career's other screens open in its Create-a-Skater (its shop's rows: THPS4's
    // launch_secret_gear / launch_secret_decks), and its game's menu screens the port has screens of (career_menu.ts
    // menuScreenScripts: a call of one runs the port's)
    opens: readonly string[] = [],
    screens: ReadonlyMap<string, string> = new Map(),
    // (round CAREERPLAY2) its game's script for its menu's Create-a-Skater row (career_menu.ts appearanceScript: THPS4's
    // skateshop_create_cas_menu) - a brought script's call of it enters the career's Create-a-Skater in its game's screen
    appearance?: string,
    // (round SHOPCAM3) the career's other NeverScript (its trick set's - the skater and shop scripts brought with it):
    // the texture files they name are the set's own too, as the set's scripts' (CasSet.owned: the texts rewritten)
    owned: readonly string[] = [],
): CasSet {
    // (round T1CAS) its game's files - the parts, pictures, bind pose and the level script files the set reads too
    const casFilesOf = casFiles(rig, install);
    const extra = casFilesOf.extraScripts;
    const source = readSource(folder, decompile, rig.install, extra);
    // the scripts the set names: THUG2's where it has one, else the source game's translated
    const t2 = new scriptPort.Thug2(game);
    // (round CAREERCAS2: THUG2's front-end menu scripts - the CAS screens' own, mainmenu_cas.qb's - are THUG2's too)
    const thug2Has = (k: number): boolean => t2.scripts.has(k) || thug2Menus.has(k);
    // (round CAREERPLAY2) its game's Create-a-Skater screen - the frame its pages are built in (casScreen) - and the
    // port's names for it
    const screen = casScreen(folder, rig, source.names, extra);
    const portNames = casScreenNames(id);
    const names = new Map(source.names);
    for (const n of [...Object.values(portNames), "page", "page_params"]) names.set(qb.checksum(n), n);
    // (round CAREERCAS2) its Edit Skater categories, a root of its own; (round CAREERPLAY2) a category whose page is its
    // game's (THUG2 has no script of the name: Secret Gear's edit_skater_create_secret_gear_menu, Board Options'
    // launch_boardshop_menu) opens it in its game's screen, as its game did - the page is built in the screen's frame
    const isPage = (k: number): boolean => source.scripts.has(k) && !thug2Has(k);
    const categories = categoriesValue(
        folder,
        rig,
        names,
        screen === undefined ? undefined : { screen: portNames.open, isPage },
        extra,
    );
    if (categories !== undefined)
        source.text.set(qb.checksum(CATEGORIES), { name: CATEGORIES, value: categories.value, file: "(its menu)" });
    const roots = [...ROOTS, CATEGORIES].map(qb.checksum).filter((k) => source.text.has(k));
    const peds = pedParts(source.text.get(qb.checksum("master_editable_list"))?.value ?? "");
    const chosen = new Set<number>();
    const scriptsNamed = new Set<number>();
    const todo = [...roots];
    for (const k of roots) chosen.add(k);
    // (round T1CAS) a career without its game's trick set skates with THUG2's tricks (THUG1's until round T1SKATER): its
    // roster's key bindings - the tricks its skaters are given - aren't followed into its game's trick globals
    const rosterKey = qb.checksum("master_skater_list");
    const closureText = (k: number): string => {
        const value = source.text.get(k)!.value;
        return k === rosterKey && trickFields.size === 0 ? withoutFields(value, ROSTER_BINDINGS) : value;
    };
    const close = (): void => {
        while (todo.length) {
            for (const n of namesInText(closureText(todo.pop()!))) {
                if (chosen.has(n) || peds.has(n) || trickFields.has(n)) continue;
                if (source.text.has(n)) {
                    chosen.add(n);
                    todo.push(n);
                } else if (source.scripts.has(n)) scriptsNamed.add(n);
            }
        }
    };
    close();
    // (round T1CAS) a THUG2 Create-a-Skater screen the set names (kept THUG2's: a screen of the same name - THUG1's
    // Pre-made Skaters row opens THUG2's edit_skater_premade_skater_menu) reads the set's data by name: a global it reads
    // that its game defines and whose value is made of the set (names one of the set's globals) is
    // the set's too - custom_male_appearances, THUG1's premade skaters' looks. Other globals such a screen reads (its
    // helper texts, its variables) stay THUG2's.
    const menuBodies = thug2MenuBodies(game);
    for (let more = true; more; ) {
        more = false;
        for (const screenName of [...scriptsNamed].filter((n) => thug2Menus.has(n))) {
            for (const n of menuBodies.get(screenName) ?? []) {
                const g = source.text.get(n);
                if (g === undefined || chosen.has(n) || peds.has(n) || trickFields.has(n)) continue;
                if (![...namesInText(g.value)].some((m) => chosen.has(m))) continue;
                chosen.add(n);
                todo.push(n);
                more = true;
            }
        }
        close();
    }

    // models and textures: the strings the set names, made the overlay's
    const files = new Map<string, Buffer>();
    const own = "own" in skin ? skin.own : undefined;
    const rebind = "retarget" in skin ? rebindOf(casFilesOf, skin.retarget) : undefined;
    const rebindStats: RebindStats = { vertices: 0, worst: 0, mean: 0 };
    const meshes = new Set<string>();
    const textures = new Set<string>();
    const meshesMissing: string[] = [];
    const meshesUnread: string[] = [];
    const texturesMissing: string[] = [];
    // (round T4CAS3: on its game's own skeleton every source bone is there - named as the skeleton names it)
    const sourceBones = new Set("own" in skin ? skin.own.sourceIds : skin.retarget.source.ids);
    // (round T1CAS: THUG1's bones are THUG2's of the same names - thug1Retarget)
    const targetBones = new Set("retarget" in skin ? skin.retarget.target.ids : []);
    const bones: BoneNames =
        own !== undefined
            ? { get: (name) => (sourceBones.has(qb.checksum(name)) ? own.boneName(name) : undefined) }
            : rig.install === "thug1"
              ? { get: (name) => (targetBones.has(qb.checksum(name)) ? name : undefined) }
              : boneNames();
    const isBone = (name: string): boolean => sourceBones.has(qb.checksum(name));
    // (round CAREERSHOP) a texture its game's data names - a string "textures\..." in the set's globals and in the
    // scripts brought with it (THPS4's boardshop_create_deck_menu: a locked deck's "textures\boards\LockedB01", which
    // Obj_ReplaceTexture loads: a file the overlay didn't have, read through null) - the set's own, converted below
    const ownTextures = (text: string): string =>
        text.replace(/"(textures[\\/][^"]+)"/gi, (_, p: string) => {
            const rel = p
                .replace(/[\\/]+/g, "/")
                .replace(/^textures\//i, "")
                .replace(/\.png$/i, "");
            textures.add(rel);
            return `"${textureFolder(id)}/${rel.toLowerCase()}"`;
        });
    const dropped = new Set<string>();
    const fields: [string, string][] = [];
    let parts = 0;
    for (const k of [...chosen].sort((a, b) => a - b)) {
        const g = source.text.get(k)!;
        let value = g.value;
        if (isBodyShape(value, isBone)) value = renameShape(value, bones, dropped);
        else value = renameBoneList(value, bones, isBone, dropped) ?? value;
        if (k === qb.checksum("master_skater_list")) value = thug2Roster(value);
        if (/^\[\s*\{[\s\S]*\bdesc_id=/.test(value)) parts++;
        value = value.replace(/"(models[\\/][^"]+\.skin)"/gi, (_, p: string) => {
            const rel = p.replaceAll("\\", "/").replace(/^models\//i, "");
            meshes.add(rel);
            return `"${modelFolder(id)}/${rel.toLowerCase()}"`;
        });
        value = ownTextures(value);
        fields.push([g.name, value]);
    }
    // (round T3LOAD2) the structure every appearance is read over (THUG2.exe 0x00488F40 appearance_init_structure - THUG2's
    // own adds its sleeves, shoe_laces, lower legs and bare_torso parts): the game's own, none - empty - when it has none
    // (round BATCH20, D-94) its game's own categories have its game's icons on the category bar - THPS4's skateshop.qb
    // Edit Skater list had no bar: none (categoryBar)
    if (categories !== undefined) fields.push([CATEGORY_ICONS, "[\n    ]"]);
    if (!fields.some(([n]) => n.toLowerCase() === APPEARANCE_INIT)) {
        const init = source.text.get(qb.checksum(APPEARANCE_INIT));
        fields.push([APPEARANCE_INIT, init?.value ?? "{\n    }"]);
    }
    if (!fields.some(([n]) => n.toLowerCase() === NONLOCAL_BONES))
        fields.push(nonlocalBonesField(source.text.get(qb.checksum(NONLOCAL_BONES))?.value));
    // (round T4CAS3) the skater's own skeleton and what loads it: THUG2's skater_asset_info (scripts\game\skeleton.qb -
    // the skeleton the skater is built on) installed with the set; its load script (the skeleton and the clips) is run by
    // the engine before the skater takes the skeleton (src/game/rider/skater_rig.h)
    if (own !== undefined)
        fields.push([
            SKATER_ASSET_INFO,
            `{\n        skater_skeleton=${own.skeleton}\n        skater_assets=${own.script}\n    }`,
        ]);
    // (each model's files as the converter's writeModel makes them: an empty collision beside it)
    const emptyCol = thug2Col.writeCol({ objects: [], pad: 0 });
    for (const rel of [...meshes].sort()) {
        const mesh = `${modelFolder(id)}/${rel.toLowerCase()}`;
        let converted: CasModel | null;
        try {
            converted = casFilesOf.model(rel, mesh);
        } catch (e) {
            // (by name: a linked converter may bring its own copy of the core's class)
            if (!(e instanceof Error && e.name === "FormatError")) throw e;
            meshesUnread.push(`${rel}: ${e.message}`);
            continue;
        }
        if (converted === null) {
            meshesMissing.push(rel);
            continue;
        }
        // (round T4CAS3: on the game's own skeleton the part is the converter's skin as it is)
        const skinned =
            rebind === undefined
                ? converted.skin
                : thug2Scene.writeScene(rebindScene(thug2Scene.readScene(converted.skin, mesh), rebind, rebindStats));
        thug2Scene.readScene(skinned, mesh);
        const base = mesh.replace(/\.skin$/i, "");
        files.set(`${base}.skin.xbx`, skinned);
        files.set(`${base}.tex.xbx`, converted.tex);
        files.set(`${base}.col.xbx`, emptyCol);
        files.set(`${base}.cas.xbx`, converted.cas ?? Buffer.from([2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
    }
    // (round CAREERPLAY: and the scripts the career's other screens open here - opens)
    for (const n of opens) if (source.scripts.has(qb.checksum(n))) scriptsNamed.add(qb.checksum(n));
    // (round CAREERPLAY: its game's menu screens the port has screens of - a call of one is the port's: create_secrets_menu
    // its shop, edit_skater_create_main_menu its Create-a-Skater's main page; round CAREERPLAY2: its game's Create-a-Skater
    // screen - THPS4's skateshop_create_cas_menu - the set's entry, casScreenNames' enter)
    // (called or named as a menu row's script: the translator's renames)
    const screenNames = new Map(screens);
    if (screen !== undefined && appearance !== undefined) screenNames.set(appearance, portNames.enter);
    const screenOf = new Map([...screenNames].map(([from, to]) => [qb.checksum(from), qb.checksum(to)] as const));
    for (const to of [...screenNames.values(), ...Object.values(CAREER_COMMANDS)]) names.set(qb.checksum(to), to);
    const renames = Object.fromEntries(screenNames);
    for (const s of screenOf.keys()) scriptsNamed.delete(s);
    // (round CAREERPLAY2: the screen brought when a page opens in it - under the set's name, casScreenNames' screen)
    const pagesInScreen = [...scriptsNamed].filter(isPage);
    if (screen !== undefined && pagesInScreen.length) scriptsNamed.add(qb.checksum(screen.script));
    const brought = [...scriptsNamed].filter((s) => !thug2Has(s) || s === qb.checksum(screen?.script ?? ""));
    const kept = [...scriptsNamed].filter((s) => !brought.includes(s));
    let scriptsNs = "";
    // (round PORTGAP 3) its game's name of each script brought -> the set's (casScriptName)
    const setNames = new Map<string, string>();
    // (round CAREERPLAY) the scripts a brought script's menu rows run are brought too, to the end - a menu row names
    // the script it runs as a value (menuRowScripts) (THPS4's boardshop_create_main_menu: `pad_choose_script=boardshop_create_deck_menu`,
    // the deck page's `pad_back boardshop_menu_exit`), which the translator doesn't follow: the row did nothing
    const followed: number[] = [];
    if (brought.length) {
        const sources = qbFiles(folder, extra)
            // (round CAREERPLAY2: its game's career commands the career's wherever they're named - statements, conditions,
            // values - before the translator reads them: SetGlobalFlag is one THUG2 leaves out of a level's scripts,
            // and a condition in brackets, `if NOT ( GetGlobalFlag ... )`, wasn't renamed)
            .map(
                ([n, data]) =>
                    new scriptPort.Source(
                        withCareerCommands(data, qb.RANDOM_WEIGHTS[rig.install], renames),
                        n,
                        qb.RANDOM_WEIGHTS[rig.install],
                    ),
            );
        let out = new Map<number, Buffer>();
        for (;;) {
            const tr = new scriptPort.Translator(sources, t2, () => true, [], [], names, {
                ...platformOption(game), // (round PLATFORMTESTS, D-157: the source game's PC platform answers)
                ...sourceTextOption(game), // (round T3TUT3: its game's button glyphs as THUG2's tags)
                keptIn: [...(rig.keptIn ?? [])],
                // (the screen's own name THUG2 has too - create_edit_skater_menu: its game's brought, renamed after)
                provided: new Set(
                    [
                        ...t2.scripts,
                        ...thug2Menus,
                        ...screenOf.keys(),
                        ...screenOf.values(),
                        ...Object.values(CAREER_COMMANDS).map((n) => qb.checksum(n)),
                    ].filter((k) => k !== qb.checksum(screen?.script ?? "")),
                ),
                auditPart: "career cas",
                renames,
                // (round T4GOALS5: its game's exception commands on the object when its engine had them so)
                objectExceptions: scriptPort.OBJECT_EXCEPTION_GAMES.has(rig.install),
            });
            out = tr.run(brought.filter((s) => tr.canBring(s)).map((s) => [s, scriptPort.SKATER]));
            const more = new Set<number>();
            for (const code of out.values())
                for (const n of menuRowScripts(code, names)) {
                    if (
                        source.scripts.has(n) &&
                        !out.has(n) &&
                        !brought.includes(n) &&
                        !thug2Has(n) &&
                        !screenOf.has(n) &&
                        tr.canBring(n)
                    )
                        more.add(n);
                }
            if (!more.size) break;
            for (const n of [...more].sort((a, b) => a - b)) {
                brought.push(n);
                followed.push(n);
            }
        }
        // (round CAREERPLAY2) its game's screen under the set's name, its call of its main page the page it was opened
        // for (casScreenNames' framePage)
        if (screen !== undefined && out.has(qb.checksum(screen.script))) {
            const code = out.get(qb.checksum(screen.script))!;
            out.delete(qb.checksum(screen.script));
            out.set(qb.checksum(portNames.screen), screenAsTheSets(code, screen, portNames, renames));
        }
        // (round PORTGAP 3) its game's scripts under the set's own names (casScriptName)
        const own = new Map<number, number>();
        for (const k of out.keys()) {
            const was = names.get(k);
            // (a name its files don't spell stays as it is: no text to name it by)
            if (k === qb.checksum(portNames.screen) || was === undefined || qb.nameText(k, names) !== was) continue;
            const text = casScriptName(id, was);
            own.set(k, qb.checksum(text));
            names.set(qb.checksum(text), text);
            setNames.set(was.toLowerCase(), text);
        }
        out = new Map([...out].map(([k, code]) => [own.get(k) ?? k, withNamesRenamed(code, own)] as const));
        scriptsNs =
            ownTextures(compileScripts(out, names)) +
            (screen !== undefined && out.has(qb.checksum(portNames.screen)) ? screenScripts(portNames) : "");
    }
    // (round SHOPCAM3: THPS4's SkateshopAI's blink - Obj_ReplaceTexture dest="textures/scuffs/cs_nh_eyelid_wht", a file
    // THUG2's data hasn't: loaded as nothing and copied from, the game crashed on the skater select)
    const ownedNs = owned.map(ownTextures);
    for (const rel of [...textures].sort()) {
        const picture = casFilesOf.texture(rel);
        if (picture === null) {
            texturesMissing.push(rel);
            continue;
        }
        files.set(`${textureFolder(id)}/${rel.toLowerCase()}.img.xbx`, picture);
    }
    const nameText = (k: number): string => qb.nameText(k, names);
    const global = setGlobal(id);
    // (round PORTGAP 3: the set's globals name its scripts by the set's names too - a category's page, a row's script)
    const fieldsNs = fields.map(([n, v]) => `    ${n}=${withTextRenamed(v, setNames)}`).join("\n");
    const ns = `${global} = {\n${fieldsNs}\n}\n${scriptsNs}`;
    const roster = source.text.get(qb.checksum("master_skater_list"))?.value ?? "";
    const pros = [...roster.matchAll(/^\s+name=/gm)].length;
    const stats: CasSet["counts"] = {
        globals: fields.length,
        parts,
        categories: categories?.count ?? 0,
        pros,
        meshes: meshes.size - meshesMissing.length - meshesUnread.length,
        meshesMissing,
        meshesUnread,
        textures: textures.size - texturesMissing.length,
        texturesMissing,
        shapeKeysDropped: [...dropped].sort(),
        scriptsBrought: brought.map(nameText).sort(),
        scriptsThug2: kept.map(nameText).sort(),
        scriptsFollowed: followed.map(nameText).sort(),
        rebind: { ...rebindStats, mean: rebindStats.vertices ? rebindStats.mean / rebindStats.vertices : 0 },
    };
    const report = [
        `${stats.globals} globals (${stats.parts} part lists, ${stats.categories} Edit Skater categories, a roster of ` +
            `${stats.pros}), ${stats.meshes} models ` +
            (own !== undefined
                ? `on its game's own skeleton ${own.skeleton}`
                : `re-skinned onto THUG2's skater (${stats.rebind.vertices} vertices moved mean ${stats.rebind.mean.toFixed(2)}, ` +
                  `worst ${stats.rebind.worst.toFixed(2)} units)`) +
            (meshesMissing.length ? `, models not found: ${meshesMissing.join(" ")}` : "") +
            (meshesUnread.length ? `, models not readable: ${meshesUnread.join("; ")}` : "") +
            `, ${stats.textures} textures` +
            (texturesMissing.length ? `, textures not found: ${texturesMissing.join(" ")}` : ""),
        `body shapes' and bone groups' bones the skater's skeleton hasn't (left out): ${stats.shapeKeysDropped.join(" ") || "none"}`,
        `scripts its data names: ${stats.scriptsBrought.length} its game's (THUG2 has none of the name)` +
            (stats.scriptsBrought.length ? ` ${stats.scriptsBrought.join(" ")}` : "") +
            `; ${stats.scriptsThug2.length} THUG2's of the name ${stats.scriptsThug2.join(" ")}` +
            (followed.length
                ? `; of the brought, only named by its scripts (round CAREERPLAY - menu rows' scripts): ${followed.map(nameText).sort().join(" ")}`
                : ""),
    ];
    return {
        global,
        ns,
        names: fields.map(([n]) => n),
        files,
        report,
        counts: stats,
        owned: ownedNs,
        scriptName: (name) => setNames.get(name.toLowerCase()) ?? name,
    };
}

// (round CAREERPLAY) The scripts a compiled script names as values: an event handler's `{pad_<event> <name>}` and every
// `<key>=<name>` - a menu row's pad_choose_script / pad_back_script, and (round CAREERPLAY2) a parameter a row is given
// later (THPS4's boardshop_create_deck_menu: `buy_deck_script=boardshop_buy_deck`, then `{pad_choose <buy_deck_script>}` -
// the deck page's buy, left out when only pad_ keys were read). The caller keeps the names that are its game's scripts.
export function menuRowScripts(code: Uint8Array, names: ReadonlyMap<number, string>): number[] {
    const toks = [...qb.tokens(code)].filter(([, t]) => t !== 0x2b);
    const nameAt = (k: number): number | null => {
        const tok = toks[k];
        return tok !== undefined && tok[1] === 0x16 ? tok[2].readUInt32LE(0) : null;
    };
    const out: number[] = [];
    for (let k = 0; k < toks.length; k++) {
        const key = nameAt(k);
        if (key === null) continue;
        // (`<key> = <name>`)
        if (toks[k + 1]?.[1] === 0x07) {
            const v = nameAt(k + 2);
            if (v !== null) out.push(v);
            continue;
        }
        // (`{pad_choose <name>}` - an event handler)
        if (toks[k - 1]?.[1] === 0x03 && (names.get(key) ?? "").toLowerCase().startsWith("pad_")) {
            const v = nameAt(k + 1);
            if (v !== null) out.push(v);
        }
    }
    return out;
}

// (round CAREERCAS2) The scripts THUG2's front-end level defines (Data\pre\mainmenu_scripts.prx: the main menu's and the
// Create-a-Skater screens' - mainmenu_cas.qb's edit_skater_create_options_menu...): a set's name among them is THUG2's
// (the menus run THUG2's), not its game's brought in. Empty when the game has no such archive (unpacked: restore it).
export const MENU_SCRIPTS_PRX = ["Data", "pre", "mainmenu_scripts.prx"] as const;
export function thug2MenuScripts(game: string): Set<number> {
    const file = findArchive(game, ...MENU_SCRIPTS_PRX);
    const out = new Set<number>();
    if (file === null) return out;
    for (const [, data] of prx.entries(file, (n) => n.toLowerCase().endsWith(".qb")))
        for (const s of scriptPort.scriptsDefinedIn(data, "thug2")) out.add(s);
    return out;
}

// (round T1CAS) The names each script of THUG2's front-end level uses (its body's name tokens) - what its Create-a-Skater
// screens read.
export function thug2MenuBodies(game: string): Map<number, Set<number>> {
    const file = findArchive(game, ...MENU_SCRIPTS_PRX);
    const out = new Map<number, Set<number>>();
    if (file === null) return out;
    for (const [, data] of prx.entries(file, (n) => n.toLowerCase().endsWith(".qb"))) {
        const toks = [...qb.tokens(data, true)];
        let body: Set<number> | null = null;
        for (let i = 0; i < toks.length; i++) {
            const [, ty, p] = toks[i]!;
            if (ty === 0x23 && toks[i + 1]?.[1] === 0x16) {
                body = new Set();
                out.set(toks[i + 1]![2].readUInt32LE(0), body);
                i++;
            } else if (ty === 0x24) body = null;
            else if (ty === 0x16 && body !== null) body.add(p.readUInt32LE(0));
        }
    }
    return out;
}

// The set's files into the overlay. Returns the count.
export function writeCasFiles(set: CasSet, overlay: string): number {
    for (const [rel, data] of set.files) {
        const file = path.join(overlay, ...rel.split("/"));
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, data);
    }
    return set.files.size;
}

// --- (round CAREERCAS2) THUG2's Edit Skater top level read from its list -------------------------------------------------

export const CAS_MENU_QB = "levels\\mainmenu\\mainmenu_cas.qb";
const MENU_SCRIPT = "script create_edit_skater_menu {\n";
const ITEM_RE = /^ {4}add_roundbar_menu_item \{ *\n((?: {8}[^\n]*\n)*?) {4}\} *\n/;
const CHECK_RE =
    /^ {4}RemoveParameter not_focusable *\n {4}([A-Za-z_][A-Za-z0-9_]*) ([^\n]*?) *\n {4}if \(<is_enabled> = 0\) \{ *\n {8}<not_focusable> = not_focusable *\n {4}\} *\n/;
const ITEM_KEYS = new Set(["text", "id", "pad_choose_script", "pad_choose_params"]);
const LOOP = `    GetArraySize ${CATEGORIES} 
    <category_index> = 0 
    while {
        RemoveParameter not_focusable 
        RemoveParameter is_enabled 
        RemoveParameter item_id 
        RemoveParameter item_params 
        RemoveParameter enabled_params 
        <category> = (${CATEGORIES} [<category_index>]) 
        check_option_is_visible (${CATEGORIES} [<category_index>]) 
        if ! (<is_visible> = 0) {
            if StructureContains structure=<category> is_enabled_script {
                <enabled_script> = (<category>.is_enabled_script) 
                if StructureContains structure=<category> is_enabled_params {
                    <enabled_params> = (<category>.is_enabled_params) 
                } 
                <enabled_script> <enabled_params> 
                if (<is_enabled> = 0) {
                    <not_focusable> = not_focusable 
                } 
            } 
            if StructureContains structure=<category> id {
                <item_id> = (<category>.id) 
            } 
            if StructureContains structure=<category> pad_choose_params {
                <item_params> = (<category>.pad_choose_params) 
            } 
            GetUpperCaseString (<category>.text) 
            add_roundbar_menu_item {
                text=<UpperCaseString> 
                id=<item_id> 
                pad_choose_script=(<category>.pad_choose_script) 
                pad_choose_params=<item_params> 
                <not_focusable> 
                index=<category_index> 
                scale_highlight_text=0 
                scale=0.85 
            } 
        } 
        <category_index> = (<category_index> + 1) 
    } <array_size> 
`;

// mainmenu_cas.qb (NeverScript) with create_edit_skater_menu's categories - its add_roundbar_menu_item calls up to DONE,
// each with the check that makes it unfocusable (SCALE OPTIONS: check_if_group_editable) - made the list
// edit_skater_categories (its text, id, pad_choose_script, pad_choose_params, and is_enabled_script / _params from the
// check) and a loop adding the list's entries the same way: THUG2's menu as it was, and a career's set's list in its
// place while the career runs. Returns the text and how many categories THUG2's has.
export function categoriesMenu(text: string): { text: string; categories: number } {
    const start = text.indexOf(MENU_SCRIPT);
    const end = text.indexOf("\nscript ", start + 1);
    if (start < 0 || end < 0 || text.indexOf(MENU_SCRIPT, start + 1) >= 0)
        throw new Error("mainmenu_cas.qb: create_edit_skater_menu not found once");
    const body = text.slice(start, end);
    const first = body.indexOf("    add_roundbar_menu_item {\n");
    const done = body.search(/ {4}add_roundbar_menu_item \{ *\n {8}text="DONE"/);
    if (first < 0 || done < first) throw new Error("mainmenu_cas.qb: create_edit_skater_menu's categories not found");
    let rest = body.slice(first, done);
    const entries: string[] = [];
    let check: string | null = null;
    while (rest.length) {
        const c = CHECK_RE.exec(rest);
        if (c) {
            check = `            is_enabled_script=${c[1]}\n            is_enabled_params={${c[2]}}\n`;
            rest = rest.slice(c[0].length);
            continue;
        }
        const m = ITEM_RE.exec(rest);
        if (!m) throw new Error(`mainmenu_cas.qb: create_edit_skater_menu: a statement not read: ${rest.slice(0, 80)}`);
        const fields = m[1]!
            .split("\n")
            .map((l) => l.trim())
            .filter((l) => ITEM_KEYS.has(l.split("=")[0]!))
            .map((l) => `            ${l}\n`)
            .join("");
        entries.push(`        {\n${fields}${check ?? ""}        }\n`);
        check = null;
        rest = rest.slice(m[0].length);
    }
    const list = `${CATEGORIES} = [\n${entries.join("")}]\n`;
    const out = text.slice(0, start) + body.slice(0, first) + LOOP + body.slice(done) + text.slice(end);
    const register = out.indexOf("\n__register_checksums__");
    const at = register >= 0 ? register + 1 : out.length;
    return { text: out.slice(0, at) + list + out.slice(at), categories: entries.length };
}

// (round BATCH20, D-94) The category bar over Edit Skater (mainmenu_cas.qb build_cas_category_menu: an icon per THUG2
// category - ED_info ... ED_sticker - and square / circle stepping through THUG2's seven pages, toggle_cas_category_menu)
// is THUG2's picture of THUG2's own categories. Its icons become the list `cas_category_icons` (THUG2's seven, read from
// the script's sprites), the bar adds one sprite per entry, and the step keys are given only when the list has entries;
// update_cas_category_menu dims as many children as the list has. A career's set has its game's categories
// (edit_skater_categories) and its game's icons for them - none: THPS3's pages and THPS4's list had no category bar
// (casmenu.qb / skateshop.qb) - so a career's Create-a-Skater shows only its game's categories.
export const CATEGORY_ICONS = "cas_category_icons";
const BAR_SCRIPT = "script build_cas_category_menu ";
const BAR_UPDATE = "script update_cas_category_menu {\n";
const ICON_RE =
    /^ {4}CreateScreenElement \{ *\n {8}type=SpriteElement *\n {8}parent=cas_category_hmenu *\n {8}texture=([A-Za-z_][A-Za-z0-9_]*) *\n((?: {8}[^\n]*\n)*?) {4}\} *\n/gm;
const HANDLERS_RE = / {8}event_handlers=\[ *\n((?: {12}[^\n]*\n)+) {8}\] *\n/;
const HINT_RE =
    /^ {4}CreateScreenElement \{ *\n {8}type=TextElement *\n {8}parent=cas_category_menu *\n {8}text="\\\\b[op]" *\n(?: {8}[^\n]*\n)*? {4}\} *\n/gm;

export function categoryBar(text: string): { text: string; icons: number } {
    const scriptAt = (head: string): [number, number] => {
        const start = text.indexOf(head);
        const end = text.indexOf("\nscript ", start + 1);
        if (start < 0 || end < 0 || text.indexOf(head, start + 1) >= 0)
            throw new Error(`mainmenu_cas.qb: ${head.trim()} not found once`);
        return [start, end];
    };
    const [start, end] = scriptAt(BAR_SCRIPT);
    let body = text.slice(start, end);
    const icons: string[] = [];
    const found: { fields?: string; first: number } = { first: -1 };
    body = body.replace(ICON_RE, (_all, texture: string, rest: string, offset: number) => {
        if (found.fields !== undefined && found.fields !== rest)
            throw new Error("mainmenu_cas.qb: the category bar's icons differ");
        found.fields = rest;
        icons.push(texture);
        if (found.first < 0) found.first = offset;
        return "";
    });
    const fields = found.fields;
    if (!icons.length || fields === undefined) throw new Error("mainmenu_cas.qb: the category bar's icons not found");
    const loop =
        `    GetArraySize ${CATEGORY_ICONS} \n    if (<array_size> > 0) {\n        <icon_index> = 0 \n        while {\n` +
        `            CreateScreenElement {\n                type=SpriteElement \n                parent=cas_category_hmenu \n` +
        `                texture=(${CATEGORY_ICONS} [<icon_index>]) \n` +
        fields.replace(/^ {8}/gm, "                ") +
        `            } \n            <icon_index> = (<icon_index> + 1) \n        } <array_size> \n    } \n`;
    body = body.slice(0, found.first) + loop + body.slice(found.first);
    // (the step keys: on the container once it is made, only with icons to step through)
    const handlers = HANDLERS_RE.exec(body);
    if (handlers === null) throw new Error("mainmenu_cas.qb: the category bar's event_handlers not found");
    body = body.replace(handlers[0], "");
    const made = body.indexOf("    } \n", body.indexOf("        id=cas_category_menu"));
    if (made < 0) throw new Error("mainmenu_cas.qb: the category bar's container not found");
    const keys =
        `    GetArraySize ${CATEGORY_ICONS} \n    if (<array_size> > 0) {\n        SetScreenElementProps {\n` +
        `            id=cas_category_menu \n            event_handlers=[\n${handlers[1]!.replace(/^ {12}/gm, "                ")}` +
        `            ] \n        } \n    } \n`;
    body = body.slice(0, made + "    } \n".length) + keys + body.slice(made + "    } \n".length);
    // (the step keys' button pictures beside the bar: only with the keys)
    let hints = 0;
    body = body.replace(HINT_RE, (all: string) => {
        hints++;
        return `    GetArraySize ${CATEGORY_ICONS} \n    if (<array_size> > 0) {\n${all.replace(/^/gm, "    ").replace(/ +$/, "")}    } \n`;
    });
    if (hints !== 2) throw new Error(`mainmenu_cas.qb: the category bar's 2 key pictures not found (${hints})`);
    let out = text.slice(0, start) + body + text.slice(end);
    // update_cas_category_menu: as many children as the bar has
    const u = out.indexOf(BAR_UPDATE);
    const uEnd = out.indexOf("\n} \n", u);
    if (u < 0 || uEnd < 0) throw new Error("mainmenu_cas.qb: update_cas_category_menu not found");
    const update = out.slice(u, uEnd);
    const dims =
        /( {4}<index> = 0 *\n {4}while \{\n(?: {8}[^\n]*\n)+ {4}\} )7 *\n( {4}if ! GotParam no_highlight \{\n(?: {8}[^\n]*\n)+ {4}\} *\n)/;
    const d = dims.exec(update + "\n");
    if (d === null) throw new Error("mainmenu_cas.qb: update_cas_category_menu's loop not read");
    const indent = (s: string): string => s.replace(/^/gm, "    ").replace(/ +$/, "");
    const guarded =
        `    GetArraySize ${CATEGORY_ICONS} \n    if (<array_size> > 0) {\n` +
        indent(`${d[1]}<array_size> \n${d[2]}`) +
        `    } \n`;
    out = out.slice(0, u) + (update + "\n").replace(d[0], guarded).slice(0, -1) + out.slice(uEnd);
    const list = `${CATEGORY_ICONS} = [\n${icons.map((t) => `    ${t}\n`).join("")}]\n`;
    const register = out.indexOf("\n__register_checksums__");
    const at = register >= 0 ? register + 1 : out.length;
    return { text: out.slice(0, at) + list + out.slice(at), icons: icons.length };
}
