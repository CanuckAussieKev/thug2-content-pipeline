// NOT ORIGINAL - the data overlay's global names checked: the names its level files define against the ones the
// game loads at start, and every ped node's profile against the structures it can reach.
//
// The game keeps one table of global names (scripts and values) by checksum - a name's checksum ignores case. The
// files the game's scripts\qdir.txt lists are loaded at start and stay (the engine's load_startup_qb_files 0x005A59D0:
// qb_scripts.prx's qdir.txt, each file the overlay's copy where it has one); a level's files (levels\<level>\, a ported
// career's <level>_career, the vehicles' models\...\<x>.qb) are loaded with their level and unloaded with it - and so
// is a file under scripts\ that the list doesn't name, loaded by a level's load (round PORTGAP 3: goal_competition.qb,
// which THUG2's qdir.txt doesn't list - ported_careers.ts ported_career_level_qb's `LoadQB ... LevelSpecific`). A level file
// defining a name the start files define replaces that global while the level is loaded and takes it away when it is
// unloaded: every later level finds nothing there. Round C4PEDCRASH: Alcatraz's career script thps4_Ped_Ollie is the
// checksum of THPS4_ped_ollie, the profile structure of College's ollie peds in profile_ped - College loaded after
// Alcatraz crashed creating them (Obj_InitModelFromProfile with no structure).
//
// Problems reported:
//   taken    a name a level file defines that a start file defines too
//   profile  a node's profile= that names no structure of the start files or its own level's folder (its files as its
//            mode reads them: a network variant's nodes against the network game's - core mode_layers.ts filesOfView)
//
// Reads the overlay as make_menu_level.ts writes it (.qb) or as tools/qbjs/unpack_game.ts leaves it (.ts with its
// globals in the .json beside it). anteara\ (Anteara Mod's start files, in place of scripts\ when it is on) is
// checked the same way as a second set of start files.
//
//   node tools/pipeline/menu_level/overlay_names.ts <overlay folder> [--game <folder>]   (exit 1 when there are problems)
// (--game: the THUG2 folder whose qdir.txt is read - by default the overlay's own folder's parent)

import * as fs from "node:fs";
import * as path from "node:path";
import { filesOfView, isNetworkName } from "thug2-level-converter-core/level_port/mode_layers.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import { checksum, tokens } from "thug2-level-converter-core/level_port/qb.ts";
import { isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { installPath } from "../install_path.ts";

export type DefinedKind = "script" | "struct" | "value";

export interface Defined {
    name: number;
    text: string; // its text when the file has it, else 0x<checksum>
    kind: DefinedKind;
}

export interface ProfileUse {
    node: string; // the node's Name (text or 0x<checksum>)
    profile: number;
    text: string;
}

export interface OverlayScriptFile {
    rel: string; // relative to the overlay, with '/'
    defines: Defined[];
    profiles: ProfileUse[];
}

const hex = (value: number): string => `0x${(value >>> 0).toString(16).toUpperCase().padStart(8, "0")}`;
const PROFILE = checksum("profile");
const NAME = checksum("Name");

// A name in the .json form: its text, or 0x<checksum> for a name without one.
function jsonName(text: string): number {
    return /^0x[0-9a-f]{8}$/i.test(text) ? Number.parseInt(text.slice(2), 16) >>> 0 : checksum(text);
}

// --- the .qb form ---------------------------------------------------------------------------------------------------

const T_END = 0x00;
const T_OPEN_STRUCT = 0x03;
const T_CLOSE_STRUCT = 0x04;
const T_OPEN_ARRAY = 0x05;
const T_CLOSE_ARRAY = 0x06;
const T_EQUALS = 0x07;
const T_NAME = 0x16;
const T_SCRIPT = 0x23;
const T_END_SCRIPT = 0x24;
const T_NAME_TEXT = 0x2b;

// A .qb read by its tokens (not parsed into values: what matters is its top level - `name = value` and `script name` -
// and its structures' Name= / profile= pairs; any statement the parser wouldn't take is passed over).
export function readQb(data: Uint8Array, rel: string): OverlayScriptFile {
    const list: Array<[number, number]> = [];
    const names = new Map<number, string>();
    for (const [, token, payload] of tokens(data, true)) {
        if (token === T_NAME_TEXT && payload.length > 4) {
            names.set(payload.readUInt32LE(0) >>> 0, payload.subarray(4, payload.length - 1).toString("latin1"));
        }
        list.push([token, token === T_NAME && payload.length === 4 ? payload.readUInt32LE(0) >>> 0 : 0]);
        if (token === T_END) break;
    }
    const textOf = (n: number): string => names.get(n) ?? hex(n);
    const defines: Defined[] = [];
    const profiles: ProfileUse[] = [];
    // (the structures open around the token: each one's Name= and profile=)
    const structs: Array<{ node: number | null; profile: number | null }> = [];
    let depth = 0; // (structures and arrays)
    let inScript = false;
    for (let i = 0; i < list.length; i++) {
        const [token, value] = list[i]!;
        if (token === T_SCRIPT && !inScript) {
            const next = list[i + 1];
            if (next !== undefined && next[0] === T_NAME) defines.push({ name: next[1], text: "", kind: "script" });
            inScript = true;
            continue;
        }
        if (token === T_END_SCRIPT) {
            inScript = false;
            continue;
        }
        if (inScript) continue;
        if (token === T_OPEN_STRUCT) {
            structs.push({ node: null, profile: null });
            depth += 1;
        } else if (token === T_CLOSE_STRUCT) {
            const done = structs.pop();
            if (done?.profile != null) {
                profiles.push({
                    node: done.node === null ? "?" : textOf(done.node),
                    profile: done.profile,
                    text: textOf(done.profile),
                });
            }
            depth = Math.max(0, depth - 1);
        } else if (token === T_OPEN_ARRAY) depth += 1;
        else if (token === T_CLOSE_ARRAY) depth = Math.max(0, depth - 1);
        else if (token === T_NAME && list[i + 1]?.[0] === T_EQUALS) {
            const after = list[i + 2];
            if (depth === 0) {
                defines.push({ name: value, text: "", kind: after?.[0] === T_OPEN_STRUCT ? "struct" : "value" });
            } else if (structs.length > 0 && after?.[0] === T_NAME) {
                const open = structs[structs.length - 1]!;
                if (value === NAME) open.node = after[1];
                else if (value === PROFILE) open.profile = after[1];
            }
        }
    }
    for (const d of defines) d.text = textOf(d.name);
    return { rel, defines, profiles };
}

// --- the .ts / .json form -------------------------------------------------------------------------------------------

function jsonProfiles(value: unknown, out: ProfileUse[]): void {
    if (Array.isArray(value)) {
        for (const v of value) jsonProfiles(v, out);
        return;
    }
    if (value === null || typeof value !== "object") return;
    const record = value as Record<string, unknown>;
    for (const [key, v] of Object.entries(record)) {
        if (key.toLowerCase() === "profile" && typeof v === "string") {
            const node = Object.entries(record).find(([k]) => k.toLowerCase() === "name")?.[1];
            out.push({ node: typeof node === "string" ? node : "?", profile: jsonName(v), text: v });
        }
        jsonProfiles(v, out);
    }
}

// `ts`: the module's text (its scripts: script("<name>", ...)); `json`: its data file's text, if it has one.
export function readTs(ts: string, json: string | null, rel: string): OverlayScriptFile {
    const defines: Defined[] = [];
    const profiles: ProfileUse[] = [];
    for (const m of ts.matchAll(/^script\(\s*"([^"]+)"/gm)) {
        defines.push({ name: jsonName(m[1]!), text: m[1]!, kind: "script" });
    }
    if (json !== null) {
        const data = JSON.parse(json) as { globals?: Record<string, unknown> };
        for (const [key, value] of Object.entries(data.globals ?? {})) {
            const kind: DefinedKind =
                value !== null && typeof value === "object" && !Array.isArray(value) && !("$string" in value)
                    ? "struct"
                    : "value";
            defines.push({ name: jsonName(key), text: key, kind });
            jsonProfiles(value, profiles);
        }
    }
    return { rel, defines, profiles };
}

// --- the overlay ----------------------------------------------------------------------------------------------------

// A file's reading, kept: (its path, its relative name, the reading) -> the reading (round OVERLAYADD: make_menu_level's
// memo, by the file's stamp - the reading is the one `read` makes).
export type FileReading<T> = (full: string, rel: string, read: () => T) => T;

// Every script file of the overlay (.qb, or .ts with its .json), in name order.
export function readOverlay(
    root: string,
    kept: FileReading<OverlayScriptFile> = (_full, _rel, read) => read(),
): OverlayScriptFile[] {
    const out: OverlayScriptFile[] = [];
    const walk = (dir: string, prefix: string): void => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
            const full = path.join(dir, entry.name);
            const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
            if (entry.isDirectory()) walk(full, rel);
            else if (/\.qb$/i.test(entry.name)) out.push(kept(full, rel, () => readQb(fs.readFileSync(full), rel)));
            else if (/\.ts$/i.test(entry.name)) {
                const jsonPath = full.replace(/\.ts$/i, ".json");
                out.push(
                    kept(full, rel, () => {
                        const json = fs.existsSync(jsonPath) ? fs.readFileSync(jsonPath, "utf8") : null;
                        return readTs(fs.readFileSync(full, "utf8"), json, rel);
                    }),
                );
            }
        }
    };
    walk(root, "");
    return out;
}

// (round PORTGAP 3) The script files the game loads at start, as a qdir.txt lists them: each one's path under scripts\
// (lower case, with '/', without its extension - its .ts twin goes with it). null: no list - every file under scripts\.
export interface StartFiles {
    game: ReadonlySet<string> | null; // (the game's qdir.txt: the overlay's scripts\ files it names)
    anteara: ReadonlySet<string> | null; // (Anteara Mod's own qdir.txt - anteara\scripts\qdir.txt)
}
export const EVERY_SCRIPT_FILE: StartFiles = { game: null, anteara: null };

// A qdir.txt's files: each line's path after its "\scripts\" (`c:\...\data\scripts\game\Levels.qb` ->
// game/levels).
export function qdirStems(text: string): Set<string> {
    const out = new Set<string>();
    for (const line of text.split(/\r?\n/)) {
        const m = /\\scripts\\(.+)\.qb\s*$/i.exec(line.trim());
        if (m) out.add(m[1]!.toLowerCase().replaceAll("\\", "/"));
    }
    return out;
}

// The start files of an overlay (`root`) made for the THUG2 folder `game`: the game's qdir.txt (its Data\scripts copy on
// an unpacked game, else qb_scripts.prx's), Anteara Mod's own beside its scripts. A list not found: null.
export function startFiles(root: string, game: string): StartFiles {
    const read = (file: string): string | null => (fs.existsSync(file) ? fs.readFileSync(file, "latin1") : null);
    const packed = (): string | null => {
        try {
            return (
                prx.find(installPath(game, "Data", "pre", "qb_scripts.prx"), "scripts\\qdir.txt")?.toString("latin1") ??
                null
            );
        } catch {
            return null; // (no archive: not a game folder)
        }
    };
    const gameList = read(installPath(game, "Data", "scripts", "qdir.txt")) ?? packed();
    const anteara = read(installPath(root, "anteara", "scripts", "qdir.txt"));
    return {
        game: gameList === null ? null : qdirStems(gameList),
        anteara: anteara === null ? null : qdirStems(anteara),
    };
}

// The set a file belongs to: "start" (scripts\ - a file the game's qdir.txt lists, when `start` has the list),
// "anteara" (anteara\scripts\ - Anteara Mod's start files, by its list) or its folder (loaded with a level:
// levels\<level>, models\..., front_end\levels\..., a file under scripts\ that no list names).
export function groupOf(rel: string, start: StartFiles = EVERY_SCRIPT_FILE): string {
    const lower = rel.toLowerCase();
    const listed = (list: ReadonlySet<string> | null, under: string): boolean =>
        list === null || list.has(lower.slice(under.length).replace(/\.(qb|ts)$/, ""));
    if (lower.startsWith("scripts/") && listed(start.game, "scripts/")) return "start";
    if (lower.startsWith("anteara/scripts/") && listed(start.anteara, "anteara/scripts/")) return "anteara";
    if (lower.startsWith("anteara/")) return `anteara:${path.posix.dirname(lower)}`;
    return path.posix.dirname(lower);
}

export function checkOverlay(files: readonly OverlayScriptFile[], startList: StartFiles = EVERY_SCRIPT_FILE): string[] {
    const problems: string[] = [];
    // (per start set: name -> where and what)
    const starts = new Map<string, Map<number, { rel: string; d: Defined }>>([
        ["start", new Map()],
        ["anteara", new Map()],
    ]);
    for (const f of files) {
        const set = starts.get(groupOf(f.rel, startList));
        if (set === undefined) continue;
        for (const d of f.defines) if (!set.has(d.name)) set.set(d.name, { rel: f.rel, d });
    }
    // (per level folder: its structures, as a network game reads its files and as every other mode does)
    const structsOf = (network: boolean): Map<string, Set<number>> => {
        const structs = new Map<string, Set<number>>();
        for (const f of filesOfView(files, (x) => x.rel, network)) {
            const group = groupOf(f.rel, startList);
            if (starts.has(group)) continue;
            const set = structs.get(group) ?? new Set<number>();
            for (const d of f.defines) if (d.kind === "struct") set.add(d.name);
            structs.set(group, set);
        }
        return structs;
    };
    const ownStructs = structsOf(false);
    const networkStructs = structsOf(true);
    for (const f of files) {
        const group = groupOf(f.rel, startList);
        if (starts.has(group)) continue;
        // (Anteara Mod's level files go with its start files, the others with the game's)
        const start = starts.get(group.startsWith("anteara:") ? "anteara" : "start")!;
        for (const d of f.defines) {
            const there = start.get(d.name);
            if (there === undefined) continue;
            problems.push(
                `taken: ${f.rel} defines ${d.kind} ${d.text}, the checksum of ${there.d.kind} ${there.d.text} of ` +
                    `${there.rel} (loaded at start): the level replaces it and its unload takes it away`,
            );
        }
        for (const use of f.profiles) {
            const own = (isNetworkName(f.rel) ? networkStructs : ownStructs).get(group);
            const there = start.get(use.profile);
            if (own?.has(use.profile) || there?.d.kind === "struct") continue;
            problems.push(
                `profile: ${f.rel} node ${use.node} - profile=${use.text} names ` +
                    (there === undefined ? "no structure" : `${there.d.kind} ${there.d.text} of ${there.rel}`),
            );
        }
    }
    return problems;
}

function main(): number {
    const { values, positionals } = parseCli("overlay_names.ts <overlay folder> [--game <folder>]", {
        options: { game: { type: "string" } },
        allowPositionals: true,
    });
    const root = positionals[0];
    if (root === undefined || !fs.existsSync(root)) {
        print("overlay_names.ts <overlay folder> - the overlay's level files' names against its start files'");
        return 2;
    }
    const game = values.game ?? path.dirname(path.resolve(root));
    const problems = checkOverlay(readOverlay(root), startFiles(root, game));
    for (const p of problems) print(p);
    print(`overlay names: ${problems.length} problem(s)`);
    return problems.length === 0 ? 0 : 1;
}

if (isMain(import.meta.url)) await runMain(() => main());
