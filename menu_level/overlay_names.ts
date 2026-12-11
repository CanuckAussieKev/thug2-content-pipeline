// NOT ORIGINAL - the data overlay's global names checked: the names its level files define against the ones the
// game loads at start, and every ped node's profile against the structures it can reach.
//
// The game keeps one table of global names (scripts and values) by checksum - a name's checksum ignores case. The
// files under scripts\ are loaded at start and stay; a level's files (levels\<level>\, a ported career's
// <level>_career, the vehicles' models\...\<x>.qb) are loaded with their level and unloaded with it. A level file
// defining a name the start files define replaces that global while the level is loaded and takes it away when it is
// unloaded: every later level finds nothing there. Round C4PEDCRASH: Alcatraz's career script thps4_Ped_Ollie is the
// checksum of THPS4_ped_ollie, the profile structure of College's ollie peds in profile_ped - College loaded after
// Alcatraz crashed creating them (Obj_InitModelFromProfile with no structure).
//
// Problems reported:
//   taken    a name a level file defines that a start file defines too
//   profile  a node's profile= that names no structure of the start files or its own level's folder
//
// Reads the overlay as make_menu_level.ts writes it (.qb) or as tools/qbjs/unpack_game.ts leaves it (.ts with its
// globals in the .json beside it). anteara\ (Anteara Mod's start files, in place of scripts\ when it is on) is
// checked the same way as a second set of start files.
//
//   node tools/pipeline/run.ts menu_level/overlay_names.ts <overlay folder>      (exit 1 when there are problems)

import * as fs from "node:fs";
import * as path from "node:path";
import { checksum, Name, QbFile, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";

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

function qbProfiles(value: QbValue, textOf: (n: number) => string, out: ProfileUse[]): void {
    if (Array.isArray(value)) {
        for (const v of value) qbProfiles(v, textOf, out);
        return;
    }
    if (!(value instanceof Struct)) return;
    const profile = value.get(PROFILE);
    if (profile instanceof Name) {
        const node = value.get(NAME);
        out.push({
            node: node instanceof Name ? textOf(node.value) : "?",
            profile: profile.value,
            text: textOf(profile.value),
        });
    }
    for (const [, v] of value.entries) qbProfiles(v, textOf, out);
}

export function readQb(data: Uint8Array, rel: string): OverlayScriptFile {
    const q = new QbFile(data, rel);
    const textOf = (n: number): string => q.names.get(n) ?? hex(n);
    const defines: Defined[] = [];
    const profiles: ProfileUse[] = [];
    for (const [key, value] of q.globals) {
        defines.push({ name: key.value, text: textOf(key.value), kind: value instanceof Struct ? "struct" : "value" });
        qbProfiles(value, textOf, profiles);
    }
    for (const name of q.scripts.keys()) defines.push({ name, text: textOf(name), kind: "script" });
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

// Every script file of the overlay (.qb, or .ts with its .json), in name order.
export function readOverlay(root: string): OverlayScriptFile[] {
    const out: OverlayScriptFile[] = [];
    const walk = (dir: string, prefix: string): void => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
            const full = path.join(dir, entry.name);
            const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
            if (entry.isDirectory()) walk(full, rel);
            else if (/\.qb$/i.test(entry.name)) out.push(readQb(fs.readFileSync(full), rel));
            else if (/\.ts$/i.test(entry.name)) {
                const jsonPath = full.replace(/\.ts$/i, ".json");
                const json = fs.existsSync(jsonPath) ? fs.readFileSync(jsonPath, "utf8") : null;
                out.push(readTs(fs.readFileSync(full, "utf8"), json, rel));
            }
        }
    };
    walk(root, "");
    return out;
}

// The set a file belongs to: "start" (scripts\), "anteara" (anteara\scripts\ - Anteara Mod's start files) or its
// folder (loaded with a level: levels\<level>, models\..., front_end\levels\...).
export function groupOf(rel: string): string {
    const lower = rel.toLowerCase();
    if (lower.startsWith("scripts/")) return "start";
    if (lower.startsWith("anteara/scripts/")) return "anteara";
    if (lower.startsWith("anteara/")) return `anteara:${path.posix.dirname(lower)}`;
    return path.posix.dirname(lower);
}

export function checkOverlay(files: readonly OverlayScriptFile[]): string[] {
    const problems: string[] = [];
    // (per start set: name -> where and what)
    const starts = new Map<string, Map<number, { rel: string; d: Defined }>>([
        ["start", new Map()],
        ["anteara", new Map()],
    ]);
    for (const f of files) {
        const set = starts.get(groupOf(f.rel));
        if (set === undefined) continue;
        for (const d of f.defines) if (!set.has(d.name)) set.set(d.name, { rel: f.rel, d });
    }
    // (per level folder: its structures)
    const folderStructs = new Map<string, Set<number>>();
    for (const f of files) {
        const group = groupOf(f.rel);
        if (starts.has(group)) continue;
        const set = folderStructs.get(group) ?? new Set<number>();
        for (const d of f.defines) if (d.kind === "struct") set.add(d.name);
        folderStructs.set(group, set);
    }
    for (const f of files) {
        const group = groupOf(f.rel);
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
            const own = folderStructs.get(group);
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
    const { positionals } = parseCli("overlay_names.ts <overlay folder>", { options: {}, allowPositionals: true });
    const root = positionals[0];
    if (root === undefined || !fs.existsSync(root)) {
        print("overlay_names.ts <overlay folder> - the overlay's level files' names against its start files'");
        return 2;
    }
    const problems = checkOverlay(readOverlay(root));
    for (const p of problems) print(p);
    print(`overlay names: ${problems.length} problem(s)`);
    return problems.length === 0 ? 0 : 1;
}

if (isMain(import.meta.url)) await runMain(() => main());
