// NOT ORIGINAL - applies the register's entries for THUGPRO's changes to THUG2's own levels (TP-42,
// thug2-thugpro-compat/thugpro/thug2_levels.json - thugpro_compare.ts --extract-thugpro writes it) through our data overlay:
// never the game's files. Each changed file is made from the user's THUG2 files (Data\pre) plus the entries' data and
// written where the game reads it first (<game>\thug2-decomp-data - src/game/front/data_overlay.h):
//   levels\<L>\<L>.qb          the node array (edited nodes in their places, added nodes appended - every other node's
//                              bytes kept: qb_write.replaceGlobalArray) and the trigger scripts THUGPRO's file changed;
//   levels\<L>\<L>_scripts.qb  THUGPRO's scripts the entries need (by reference: read from the THUGPRO install, checked
//                              by CRC-32) and the level's setup wrapper (THUGPRO's host options' state after loading);
//   levels\<L>\<L>.col.xbx     the collision with the entries' face / object edits (thug2-thugpro-compat/hand_edits.ts's
//                              applyColEdits) and THUGPRO's added objects (by reference);
//   levels\<L>\<L>.scn.xbx     THUGPRO's added sectors (by reference) - only when an entry adds geometry;
//   scripts\game\Levels.qb     (the overlay's, and Anteara Mod's copy) Level_<L>'s setup_script, when an entry
//                              changes it.
// Which entries: those `enabled` in the register (applicable ones on by default), or --enable <ids / classes>.
// make_menu_level.ts calls installEnabled() after making the overlay (so a rebuilt overlay keeps them); this tool's
// --install writes into a workspace's overlay directly (make_menu_level.ts empties the overlay: install again after).
//
//   node tools/pipeline/thug2_levels/thugpro_apply.ts [--enable T2-BO-4,T2-AU-6 | parity | all] [--level BO] [--game <folder>]
//        [--thugpro <dir>] [--out <folder>] [--install] [--allow-main] [--dry-run]
// Without --install the files go to --out (default out\thug2_levels in the repo).

import * as fs from "node:fs";
import * as path from "node:path";
import { crc32 } from "node:zlib";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import {
    addNames,
    putScripts,
    replaceGlobalArray,
    scriptSpans,
    setStructEntries,
} from "thug2-level-converter-core/level_port/qb_write.ts";
import { reportLines as syncReportLines, syncWritten } from "thug2-level-converter-core/level_port/qbts/sync.ts";
import * as thug2Col from "thug2-level-converter-core/level_port/thug2_col.ts";
import * as thug2Scene from "thug2-level-converter-core/level_port/thug2_scene.ts";
import { isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { NEVER_WRITTEN, WORK } from "thug2-level-converter-core/lib/decomp.ts";
import { findCaseless, resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { applyColEdits, applyNodeEdits, type LevelEdits } from "thug2-thugpro-compat/hand_edits.ts";
import type * as compat from "thug2-thugpro-compat/profile.ts";
import { nodeArray } from "thug2-thugpro-compat/thugpro_nodes.ts";
import { type Entry, type GlobalRef, mergeEdits, type Scope, type ScriptRef } from "./diff.ts";
import { loadRegister, type Register } from "./register.ts";
import { Archives, DEFAULT_GAME, DEFAULT_THUGPRO, globalStatement, LEVELS, namesOf, usedNames } from "./sources.ts";

// (where out\ is: the decomp root - lib/decomp.ts)
const REPO = WORK;

const hasNodeEdits = (e: LevelEdits): boolean =>
    !!(e.moved_nodes || e.net_presence || e.created_at_start || e.node_values || e.rails);
const hasColEdits = (e: LevelEdits): boolean => !!(e.face_values || e.collision_removed || e.collision_reshaped);

// --- choosing entries -----------------------------------------------------------------------------------------------

// The entries to apply: `enable` ("T2-BO-4,T2-AU-6", "parity", "all") or else those `enabled` in the register; only
// applicable ones, of `levels` when given.
export function chooseEntries(reg: Register, enable: string | undefined, levels?: readonly string[]): Entry[] {
    const wanted = enable?.split(",").map((s) => s.trim().toLowerCase()) ?? [];
    const out: Entry[] = [];
    for (const [L, lr] of Object.entries(reg.levels)) {
        if (levels?.length && !levels.includes(L)) continue;
        for (const e of lr.entries) {
            const on = wanted.length
                ? wanted.includes("all") || wanted.includes(e.class) || wanted.includes(e.id.toLowerCase())
                : e.enabled;
            if (on && e.applicable) out.push(e);
        }
    }
    return out;
}

// --- by reference ---------------------------------------------------------------------------------------------------

export class ThugproFiles {
    private archives: Archives | null = null;
    private cache = new Map<string, Buffer | null>();
    private readonly dir: string;
    constructor(dir: string) {
        this.dir = dir;
    }
    file(from: string): Buffer | null {
        // from: "<archive>: <entry>"
        const at = from.indexOf(": ");
        const entry = at < 0 ? from : from.slice(at + 2);
        if (!this.cache.has(entry)) {
            if (this.archives === null) {
                const pre = findCaseless(this.dir, "data", "pre");
                if (pre === null)
                    throw new Error(`${this.dir}: no THUGPRO install (data\\pre) - its own items can't be read`);
                this.archives = new Archives(pre);
            }
            this.cache.set(entry, this.archives.read(entry));
        }
        return this.cache.get(entry) ?? null;
    }
    script(ref: ScriptRef): Buffer {
        const data = this.file(ref.from);
        if (data === null) throw new Error(`THUGPRO's ${ref.from} not found (for ${ref.name})`);
        const span = scriptSpans(data).get(qb.checksum(ref.name));
        if (!span) throw new Error(`THUGPRO's ${ref.from} has no script ${ref.name}`);
        const bytes = data.subarray(span[0], span[1]);
        if (crc32(bytes) >>> 0 !== ref.crc)
            throw new Error(`THUGPRO's ${ref.name} changed since it was compared (CRC)`);
        return bytes;
    }
}

// `data` with the statements (each: 16 <name> 07 <value> 01) added before the file's name table, as a compiled file has
// its globals' place - unless a global of that name is there already; `newNames` into the name table.
export function putGlobals(
    data: Buffer,
    statements: readonly [number, Buffer][],
    newNames: ReadonlyMap<number, string>,
): Buffer {
    const have = new Set(new qb.QbFile(data, "", true).globals.map(([k]) => k.value));
    const added = statements.filter(([name]) => !have.has(name)).map(([, bytes]) => bytes);
    let out = data;
    if (added.length) {
        const toks = [...qb.tokens(out, true)];
        let at = toks.length;
        while (at > 0 && (toks[at - 1]![1] === 0x2b || toks[at - 1]![1] === 0x00)) at--;
        const offset = at < toks.length ? toks[at]![0] : out.length;
        const previous = at > 0 ? toks[at - 1]![1] : 0x01;
        const lead = previous === 0x01 || previous === 0x02 ? [] : [Buffer.from([0x01])];
        out = Buffer.concat([out.subarray(0, offset), ...lead, ...added, out.subarray(offset)]);
    }
    return addNames(out, newNames);
}

// A script's body as putScripts takes it (after 23 16 <name> 01, before 24).
function bodyOf(bytes: Buffer): Buffer {
    let start = 6;
    while (start < bytes.length && (bytes[start] === 0x01 || bytes[start] === 0x02))
        start += bytes[start] === 0x02 ? 5 : 1;
    return bytes.subarray(start, bytes.length - 1);
}

// `script <name>` calling each [script, flags...] in turn (the setup wrapper): 16 <script> [16 <flag>...] 01 per line.
export function callsBody(calls: readonly (readonly string[])[]): Buffer {
    const parts: Buffer[] = [];
    for (const call of calls) {
        for (const word of call) {
            const b = Buffer.alloc(5);
            b[0] = 0x16;
            b.writeUInt32LE(qb.checksum(word) >>> 0, 1);
            parts.push(b);
        }
        parts.push(Buffer.from([0x01]));
    }
    return Buffer.concat(parts);
}

// --- scopes ------------------------------------------------------------------------------------------------------------
// An entry with a `scope` applies only in some modes (diff.ts Entry.scope). "outside career": not in story and classic
// mode (GameModeEquals is_career / is_classic - the modes THUG2's own goals, gaps, events and cutscenes run in); "network
// games only": only where InNetGame is true. The script bytes below are what the compiler writes for
//     if GameModeEquals is_career { <a> } else { if GameModeEquals is_classic { <a> } else { <b> } }
// (offsets as it counts them: `47 <|a| + 5 * words + 6>` ... `48 <|b| + 4> 01` ... `28 01`).
// One level takes one scope (the second collision file and the setup split are one each).

const word = (w: string): Buffer => {
    const b = Buffer.alloc(5);
    b[0] = 0x16;
    b.writeUInt32LE(qb.checksum(w) >>> 0, 1);
    return b;
};

// One `if <condition words> { a } else { b }`.
export function ifCond(condition: readonly string[], a: Buffer, b: Buffer): Buffer {
    const length = (n: number): Buffer => {
        const l = Buffer.alloc(2);
        l.writeUInt16LE(n);
        return l;
    };
    return Buffer.concat([
        Buffer.from([0x47]),
        length(a.length + 5 * condition.length + 6),
        ...condition.map(word),
        Buffer.from([0x01]),
        a,
        Buffer.from([0x48]),
        length(b.length + 4),
        Buffer.from([0x01]),
        b,
        Buffer.from([0x28, 0x01]),
    ]);
}

// `base` where the scope doesn't apply, `scoped` where it does.
export function modeSplit(scope: Scope, base: Buffer, scoped: Buffer): Buffer {
    if (scope === "network games only") return ifCond(["InNetGame"], scoped, base);
    return ifCond(["GameModeEquals", "is_career"], base, ifCond(["GameModeEquals", "is_classic"], base, scoped));
}

// A call of `name` with the caller's own parameters passed on (`name <...>`).
export function callWithParams(name: string): Buffer {
    return Buffer.concat([word(name), Buffer.from([0x2c, 0x01])]);
}

// `Kill name=<node>` / `Create name=<node>`.
export function callOnNode(command: "Kill" | "Create", node: string): Buffer {
    return Buffer.concat([word(command), word("name"), Buffer.from([0x07]), word(node), Buffer.from([0x01])]);
}

const MODE_WORDS = ["GameModeEquals", "is_career", "is_classic", "InNetGame", "Kill", "Create", "name"];

// The collision file made for the scoped modes: levels\<L>\<L>_outside_career.col.xbx / <L>_network.col.xbx
// (engine/gfx/engine_scene_sectors.cpp reads these names).
export const SCOPE_COL: Record<Scope, string> = {
    "outside career": "_outside_career",
    "network games only": "_network",
};

export interface OutsideEdits {
    kills: string[]; // nodes taken out at the start (CreatedAtStart off)
    creates: string[]; // nodes put in (CreatedAtStart on)
    triggers: Map<string, string | null>; // node -> THUGPRO's TriggerScript (null: none)
    col: LevelEdits; // the collision edits (the face / object edits)
}

// What an outside-career entry's edits are made of, or an error: the node array is one array for every mode, so only
// what a script can do at the start of the level (Kill / Create), what a trigger script can switch (the node's
// TriggerScript, through a dispatcher) and the collision (a second file) can be split by mode.
export function splitOutside(L: string, e: LevelEdits): OutsideEdits {
    const unsupported = (["moved_nodes", "net_presence", "rails"] as const).filter((k) => e[k] !== undefined);
    if (unsupported.length)
        throw new Error(
            `${L}: a scoped entry can't split ${unsupported.join(", ")} (the node array is the same in every mode)`,
        );
    const triggers = new Map<string, string | null>();
    for (const [node, values] of Object.entries(e.node_values ?? {})) {
        const keys = Object.keys(values);
        if (keys.length !== 1 || keys[0] !== "TriggerScript")
            throw new Error(
                `${L}: a scoped entry can't split ${node}'s ${keys.join(", ")} (only a TriggerScript can be switched by mode)`,
            );
        const to = values.TriggerScript;
        if (to !== null && typeof to !== "string") throw new Error(`${L}: ${node}'s TriggerScript is not a name`);
        triggers.set(node, to ?? null);
    }
    return {
        kills: e.created_at_start?.off ?? [],
        creates: e.created_at_start?.on ?? [],
        triggers,
        col: {
            ...(e.face_values ? { face_values: e.face_values } : {}),
            ...(e.collision_removed ? { collision_removed: e.collision_removed } : {}),
            ...(e.collision_reshaped ? { collision_reshaped: e.collision_reshaped } : {}),
        },
    };
}

// An entry's edits without the collision of its `original_objects` (kept as the original game's in every mode).
export function keptEdits(e: Entry): LevelEdits[] {
    if (!e.edits) return [];
    const keep = new Set((e.original_objects ?? []).map((o) => o.toLowerCase()));
    if (!keep.size) return [e.edits];
    const without = <T>(m: Record<string, T> | undefined): Record<string, T> | undefined =>
        m && Object.fromEntries(Object.entries(m).filter(([k]) => !keep.has(k.toLowerCase())));
    const out: LevelEdits = { ...e.edits };
    for (const k of ["face_values", "collision_removed", "collision_reshaped"] as const) {
        const v = without(e.edits[k] as Record<string, unknown> | undefined);
        if (v && Object.keys(v).length) (out as Record<string, unknown>)[k] = v;
        else delete (out as Record<string, unknown>)[k];
    }
    return [out];
}

// --- one level --------------------------------------------------------------------------------------------------------

export interface LevelOutput {
    files: Map<string, Buffer>; // overlay path -> bytes
    levelsQb: [number, QbValue][]; // Level_<L> entries to set in Levels.qb
    report: string[];
}

// A collision object of THUGPRO's collision file `data` by its checksum, with a BSP tree of its own faces (or undefined).
// THUGPRO's trees are a tool's, not the game's own: their leaves list vertex indices (TR's SkWare_Main_8a_QP: one leaf
// of 51 entries up to 31 for its 17 faces) - faces past the object's. The engine refuses a collision file whose leaves
// reach past their object's faces (the whole file: TR had no collision, and its first LevelObject on a collision-only
// sector crashed - round STORYCRASH). So their trees aren't read and the object gets one built as the shipped files'
// (thug2Col.buildTree).
export function thugproObject(data: Uint8Array, checksum: number): thug2Col.ColObject | undefined {
    const theirs = thug2Col
        .readCol(data, "THUGPRO col", [thug2Col.VERSION], { tree: false })
        .objects.find((x) => x.checksum === checksum);
    return theirs === undefined ? undefined : { ...theirs, bsp: thug2Col.buildTree(theirs.verts, theirs.faces) };
}

export function applyLevel(
    L: string,
    entries: readonly Entry[],
    game: Archives,
    thugpro: ThugproFiles,
    gameLevels: Buffer,
): LevelOutput {
    const out: LevelOutput = { files: new Map(), levelsQb: [], report: [] };
    const outsideEntries = entries.filter((e) => e.scope !== undefined);
    const everyEntries = entries.filter((e) => e.scope === undefined);
    const scopes = new Set(outsideEntries.map((e) => e.scope!));
    if (scopes.size > 1)
        throw new Error(`${L}: entries of two scopes (${[...scopes].join(", ")}): one scope per level`);
    const scope: Scope = [...scopes][0] ?? "outside career";
    const edits = mergeEdits(everyEntries.flatMap(keptEdits));
    const outside = splitOutside(L, mergeEdits(outsideEntries.flatMap(keptEdits)));
    const read = (name: string): Buffer => {
        const b = game.read(name);
        if (b === null) throw new Error(`THUG2: no ${name}`);
        return b;
    };
    const nodesName = `levels\\${L}\\${L}.qb`;
    const scriptsName = `levels\\${L}\\${L}_scripts.qb`;
    let nodes = read(nodesName);
    let scripts = game.read(scriptsName);
    const names = new Map<number, string>();
    // node array (the trigger scripts an outside-career entry changes go through a dispatcher script: the node's
    // TriggerScript becomes `thug2decomp_career_<node>`, which runs THUG2's script in career and the entry's outside it)
    const dispatchers = new Map<string, { script: string; vanilla: string; thugpro: string | null }>();
    if (outside.triggers.size) {
        const [vanillaArray, vanillaNames] = nodeArray(nodes, nodesName);
        for (const [k, v] of vanillaNames) names.set(k, v);
        const own = new Map<string, QbValue | undefined>();
        for (const n of vanillaArray)
            if (n instanceof Struct) {
                const name = n.get("Name");
                if (name instanceof Name)
                    own.set((vanillaNames.get(name.value) ?? "").toLowerCase(), n.get("TriggerScript"));
            }
        for (const [node, to] of outside.triggers) {
            const was = own.get(node.toLowerCase());
            if (!(was instanceof Name))
                throw new Error(`${L}: ${node} has no TriggerScript of THUG2's to keep in career mode`);
            const vanilla = vanillaNames.get(was.value);
            if (vanilla === undefined) throw new Error(`${L}: ${node}'s TriggerScript has no name`);
            dispatchers.set(node, { script: `thug2decomp_career_${node}`, vanilla, thugpro: to });
            edits.node_values = { ...edits.node_values, [node]: { TriggerScript: `thug2decomp_career_${node}` } };
        }
    }
    if (hasNodeEdits(edits)) {
        const [array, arrayNames] = nodeArray(nodes, nodesName);
        for (const [k, v] of arrayNames) names.set(k, v);
        const before = [...array];
        const lines = applyNodeEdits(array, names, edits, L);
        const q = new qb.QbFile(nodes, nodesName, true);
        const arrayKey = q.globals.find(
            ([k, v]) => Array.isArray(v) && (q.names.get(k.value) ?? "").toLowerCase().endsWith("_nodearray"),
        )?.[0];
        if (!arrayKey) throw new Error(`${nodesName}: no node array`);
        const elements = array.map((n, i) => (i < before.length && n === before[i] ? { keep: i } : { value: n }));
        nodes = replaceGlobalArray(nodes, arrayKey.value, elements, names, true);
        out.report.push(...lines.map((l) => l.replace("THUGPRO hand edits", "node array")));
    }
    // scripts: THUGPRO's (by reference) - a script of the same name in the node file or the scripts file is replaced
    // there, a new one goes into the scripts file
    const refs = new Map<string, ScriptRef>();
    for (const e of entries)
        for (const r of [...(e.replace_scripts ?? []), ...(e.scripts ?? [])]) refs.set(r.name.toLowerCase(), r);
    // (a script an outside-career entry brings and no other entry does: THUG2's own of that name stays for career)
    const outsideNames = new Set<string>();
    for (const e of outsideEntries)
        for (const r of [...(e.replace_scripts ?? []), ...(e.scripts ?? [])]) outsideNames.add(r.name.toLowerCase());
    for (const e of everyEntries)
        for (const r of [...(e.replace_scripts ?? []), ...(e.scripts ?? [])]) outsideNames.delete(r.name.toLowerCase());
    const inNodes: [number, Buffer][] = [];
    const items = new Map<string, GlobalRef>(); // the host options' lists (`<L>_option_items`), by reference
    for (const e of entries) for (const g of e.option_items ?? []) items.set(g.name.toLowerCase(), g);
    // (THUGPRO's <L>_LevelChanges, by reference: run at a network game's start by our engine - diff.ts Entry.level_changes)
    const changes = new Map<string, GlobalRef>();
    for (const e of entries) for (const g of e.level_changes ?? []) changes.set(g.name.toLowerCase(), g);
    const inScripts: [number, Buffer][] = [];
    const nodeSpans = scriptSpans(nodes);
    const scriptsSpans = scripts === null ? new Map<number, [number, number]>() : scriptSpans(scripts);
    // THUG2's own script of a name, and the file it is in
    const vanillaScript = (k: number): { bytes: Buffer; list: [number, Buffer][] } | null => {
        const n = nodeSpans.get(k);
        if (n) return { bytes: nodes.subarray(n[0], n[1]), list: inNodes };
        const sp = scriptsSpans.get(k);
        return sp && scripts !== null ? { bytes: scripts.subarray(sp[0], sp[1]), list: inScripts } : null;
    };
    const modeNames = (): void => {
        for (const w of MODE_WORDS) names.set(qb.checksum(w), w);
    };
    const known = namesOf([nodes, ...(scripts === null ? [] : [scripts])]); // (THUG2's own spellings, for a name THUGPRO's file lacks)
    for (const r of refs.values()) {
        const k = qb.checksum(r.name);
        names.set(k, r.name);
        const bytes = thugpro.script(r);
        // every name the script uses goes into the written file's name table too (its own spelling, from THUGPRO's file
        // of the script): without it the unpacked TypeScript calls them as cmd._0x<checksum> (GotParam, THUGPRO_SafeKill)
        const spelled = namesOf([thugpro.file(r.from)!]);
        for (const u of usedNames(bytes)) {
            const text = spelled.get(u) ?? known.get(u);
            if (text !== undefined && !names.has(u)) names.set(u, text);
        }
        const mine = outsideNames.has(r.name.toLowerCase()) ? vanillaScript(k) : null;
        if (mine) {
            // career mode keeps THUG2's script (under another name), every other mode runs THUGPRO's
            const kept = `thug2decomp_vanilla_${r.name}`;
            const theirs = `thug2decomp_thugpro_${r.name}`;
            names.set(qb.checksum(kept), kept);
            names.set(qb.checksum(theirs), theirs);
            modeNames();
            mine.list.push(
                [qb.checksum(kept), bodyOf(mine.bytes)],
                [qb.checksum(theirs), bodyOf(bytes)],
                [k, modeSplit(scope, callWithParams(kept), callWithParams(theirs))],
            );
            out.report.push(`  script ${r.name}: THUG2's in career mode, THUGPRO's outside it`);
        } else (nodeSpans.has(k) ? inNodes : inScripts).push([k, bodyOf(bytes)]);
    }
    // the trigger scripts an outside-career entry changes: a node's dispatcher
    for (const [node, d] of dispatchers) {
        const found = vanillaScript(qb.checksum(d.vanilla));
        names.set(qb.checksum(d.script), d.script);
        names.set(qb.checksum(d.vanilla), d.vanilla);
        if (d.thugpro !== null) names.set(qb.checksum(d.thugpro), d.thugpro);
        modeNames();
        (found?.list ?? inScripts).push([
            qb.checksum(d.script),
            modeSplit(
                scope,
                callWithParams(d.vanilla),
                d.thugpro === null ? Buffer.alloc(0) : callWithParams(d.thugpro),
            ),
        ]);
        out.report.push(`  trigger of ${node}: ${d.vanilla} in career mode, ${d.thugpro ?? "none"} outside it`);
    }
    // the nodes an outside-career entry takes out of the level at the start (CreatedAtStart off) / puts in
    const outsideCalls: Buffer[] = [
        ...outside.kills.map((n) => callOnNode("Kill", n)),
        ...outside.creates.map((n) => callOnNode("Create", n)),
    ];
    for (const n of [...outside.kills, ...outside.creates]) names.set(qb.checksum(n), n);
    // THUGPRO's level setup (its setup_script) and host options' state after loading
    const setupEntries = entries.filter((e) => e.level_setup);
    if (setupEntries.length || outsideCalls.length) {
        const levelsQ = new qb.QbFile(gameLevels, "Levels.qb", true);
        const struct = levelsQ.globals.find(([k]) => k.value === qb.checksum(`Level_${L}`))?.[1];
        const own = struct instanceof Struct ? struct.get("setup_script") : undefined;
        const ownName = own instanceof Name ? (levelsQ.names.get(own.value) ?? `#${own.value.toString(16)}`) : null;
        const named = (n: string | null | undefined): n is string =>
            n !== null && n !== undefined && !n.startsWith("#");
        const everySetup = everyEntries.flatMap((e) => (e.level_setup ? [e.level_setup] : []));
        const outsideSetup = outsideEntries.flatMap((e) => (e.level_setup ? [e.level_setup] : []));
        const everyBase = everySetup.find((x) => x.setup_script)?.setup_script;
        const outsideBase = outsideSetup.find((x) => x.setup_script)?.setup_script;
        const base = everyBase ?? (outsideBase === undefined ? ownName : null); // (null: chosen by mode below)
        const everyOptions = everySetup.flatMap((x) => x.options ?? []);
        const outsideOptions = outsideSetup.flatMap((x) => x.options ?? []);
        const split = outsideOptions.length > 0 || outsideCalls.length > 0 || outsideBase !== undefined;
        let target = base;
        if (everyOptions.length || split) {
            target = `thug2decomp_thugpro_${L}_setup`;
            const first: string[][] = [];
            if (named(base)) first.push([base]);
            const after = everyOptions.map((o) => [o.script, ...o.params]);
            const inCareer: string[][] = [];
            if (outsideBase !== undefined && named(ownName)) inCareer.push([ownName]);
            const outsideList: string[][] = [];
            if (outsideBase !== undefined) outsideList.push([outsideBase]);
            for (const o of outsideOptions) outsideList.push([o.script, ...o.params]);
            const body: Buffer[] = [callsBody(first)];
            if (split) {
                modeNames();
                body.push(
                    modeSplit(scope, callsBody(inCareer), Buffer.concat([callsBody(outsideList), ...outsideCalls])),
                );
            }
            body.push(callsBody(after));
            const k = qb.checksum(target);
            names.set(k, target);
            for (const c of [...first, ...after, ...inCareer, ...outsideList])
                for (const w of c) names.set(qb.checksum(w), w);
            inScripts.push([k, Buffer.concat(body)]);
            out.report.push(
                `  setup: ${target} = ${[...first, ...after].map((c) => c.join(" ")).join("; ")}${split ? `; career mode: ${inCareer.map((c) => c.join(" ")).join("; ") || "-"}, outside it: ${[...outsideList.map((c) => c.join(" ")), ...outside.kills.map((n) => `Kill ${n}`), ...outside.creates.map((n) => `Create ${n}`)].join("; ")}` : ""}`,
            );
        }
        if (named(target)) {
            out.levelsQb.push([qb.checksum("setup_script"), new Name(qb.checksum(target))]);
            names.set(qb.checksum(target), target);
            out.report.push(`  Levels.qb: Level_${L} setup_script = ${target}`);
        }
    }
    // the host options' list and the level changes: THUGPRO's globals, appended to the level's scripts file (names as
    // its file spells them)
    const globals: [number, Buffer][] = [];
    for (const g of [...items.values(), ...changes.values()]) {
        const data = thugpro.file(g.from);
        const statement = data === null ? null : globalStatement(data, qb.checksum(g.name));
        if (data === null || statement === null) throw new Error(`THUGPRO's ${g.from} has no ${g.name}`);
        if (crc32(statement) >>> 0 !== g.crc)
            throw new Error(`THUGPRO's ${g.name} changed since it was compared (CRC)`);
        const spelled = namesOf([data]);
        for (const u of usedNames(statement)) {
            const text = spelled.get(u);
            if (text !== undefined && !names.has(u)) names.set(u, text);
        }
        globals.push([qb.checksum(g.name), statement]);
    }
    if (globals.length) {
        if (scripts === null) throw new Error(`THUG2: no ${scriptsName} for THUGPRO's host options`);
        scripts = putGlobals(scripts, globals, names);
        if (items.size)
            out.report.push(
                `  host options: ${[...items.values()].map((g) => g.name).join(", ")} (THUGPRO's, by reference)`,
            );
        if (changes.size)
            out.report.push(
                `  level changes: ${[...changes.values()].map((g) => g.name).join(", ")} (THUGPRO's, by reference: run at a network game's start)`,
            );
        out.files.set(scriptsName, scripts);
    }
    if (inNodes.length) nodes = putScripts(nodes, inNodes, names);
    if (inScripts.length) {
        if (scripts === null) throw new Error(`THUG2: no ${scriptsName} for THUGPRO's scripts`);
        scripts = putScripts(scripts, inScripts, names);
    }
    if (inNodes.length || inScripts.length)
        out.report.push(`  scripts: ${inNodes.length + inScripts.length} of THUGPRO's (by reference)`);
    if (hasNodeEdits(edits) || inNodes.length) out.files.set(nodesName, nodes);
    if (inScripts.length && scripts !== null) out.files.set(scriptsName, scripts);
    // collision and scene
    const geometry = entries.flatMap((e) => e.geometry ?? []);
    if (hasColEdits(edits) || geometry.length || hasColEdits(outside.col)) {
        const colName = `levels\\${L}\\${L}.col.xbx`;
        let [col, lines] = applyColEdits(thug2Col.readCol(read(colName), colName), edits, L);
        out.report.push(...lines.map((l) => l.replace("THUGPRO hand edits", "collision")));
        let scene: thug2Scene.Scene | null = null;
        for (const g of geometry) {
            const k = qb.checksum(g.name);
            const tpCol = thugpro.file(`levels\\${L}\\${L}.col.xbx`);
            const o = tpCol === null ? undefined : thugproObject(tpCol, k);
            if (o === undefined) throw new Error(`THUGPRO's ${L} collision has no ${g.name}`);
            col = {
                ...col,
                objects: [...col.objects.filter((x) => x.checksum !== k), o],
            };
            const tpScn = thugpro.file(`levels\\${L}\\${L}.scn.xbx`);
            if (tpScn !== null) {
                const theirs = thug2Scene.readScene(tpScn, "THUGPRO scn");
                const sector = theirs.sectors.find((s) => s.checksum === k);
                if (sector) {
                    const current: thug2Scene.Scene =
                        scene ?? thug2Scene.readScene(read(`levels\\${L}\\${L}.scn.xbx`), `${L}.scn`);
                    const have = new Set<number>(current.materials.map((m) => m.checksum));
                    const used = new Set<number>(sector.meshes.map((m) => m.material));
                    const missing: thug2Scene.Material[] = theirs.materials.filter(
                        (m) => used.has(m.checksum) && !have.has(m.checksum),
                    );
                    scene = {
                        ...current,
                        materials: [...current.materials, ...missing],
                        sectors: [...current.sectors.filter((s) => s.checksum !== k), sector],
                    };
                    out.report.push(
                        `  geometry: ${g.name} (collision ${o.faces.length} faces, sector of ${sector.meshes.length} meshes${missing.length ? `, ${missing.length} materials` : ""})`,
                    );
                }
            }
        }
        out.files.set(colName, thug2Col.writeCol(col));
        if (hasColEdits(outside.col)) {
            // the collision outside career mode: the engine loads this file in place of the level's when the game mode
            // isn't story or classic (WorldScene::load_collision_file); career mode keeps the file above
            const [variant, variantLines] = applyColEdits(col, outside.col, L);
            out.report.push(
                ...variantLines.map((l) => l.replace("THUGPRO hand edits", "collision outside career mode")),
            );
            out.files.set(`levels\\${L}\\${L}${SCOPE_COL[scope]}.col.xbx`, thug2Col.writeCol(variant));
        }
        if (scene) out.files.set(`levels\\${L}\\${L}.scn.xbx`, thug2Scene.writeScene(scene));
    }
    return out;
}

// --- installing -------------------------------------------------------------------------------------------------------

// Folders nothing is written into, and the main install (only with allowMain) - as tools/game/apply_layout.ts.
export function refusal(folder: string, allowMain: boolean): string | null {
    const norm = path.resolve(folder).toLowerCase().replace(/\\+$/, "");
    for (const never of NEVER_WRITTEN)
        if (norm === never || norm.startsWith(`${never}\\`)) return `${folder}: never written into`;
    if (norm.includes("\\thug pro")) return `${folder}: THUGPRO's folder - never written into`;
    if ((norm.startsWith("c:\\games\\thug2\\") || norm === "c:\\games\\thug2") && !allowMain)
        return "C:\\Games\\THUG2 is the main install: writing there needs --allow-main (the user's own runs only)";
    return null;
}

// Applies `entries` and writes the files under `out` (the overlay folder or a staging folder). Returns report lines.
export function install(
    gameDir: string,
    out: string,
    entries: readonly Entry[],
    thugproDir = DEFAULT_THUGPRO,
    dryRun = false,
): string[] {
    const root = resolveInstall(gameDir, "thug2");
    const pre = findCaseless(root, "Data", "pre");
    if (pre === null) throw new Error(`${root}: no Data\\pre`);
    const game = new Archives(pre);
    const thugpro = new ThugproFiles(thugproDir);
    const gameLevels = game.read("scripts\\game\\Levels.qb");
    if (gameLevels === null) throw new Error("THUG2: no scripts\\game\\Levels.qb");
    const report: string[] = [];
    const levelsEdits: [string, [number, QbValue][]][] = [];
    for (const L of LEVELS) {
        const mine = entries.filter((e) => e.level === L);
        if (!mine.length) continue;
        const r = applyLevel(L, mine, game, thugpro, gameLevels);
        report.push(`${L}: ${mine.map((e) => e.id).join(", ")}`, ...r.report);
        for (const [name, data] of r.files) {
            const target = path.join(out, ...name.split(/[\\/]/));
            report.push(`  ${dryRun ? "would write" : "wrote"} ${target}`);
            if (!dryRun) {
                fs.mkdirSync(path.dirname(target), { recursive: true });
                fs.writeFileSync(target, data);
            }
        }
        if (r.levelsQb.length) levelsEdits.push([L, r.levelsQb]);
    }
    if (levelsEdits.length) {
        // the overlay's Levels.qb (and Anteara Mod's), else the game's copied in
        const targets = [
            path.join(out, "scripts", "game", "Levels.qb"),
            path.join(out, "anteara", "scripts", "game", "Levels.qb"),
        ];
        const existing = targets.filter((t) => fs.existsSync(t));
        for (const t of existing.length ? existing : [targets[0]!]) {
            let data = fs.existsSync(t) ? fs.readFileSync(t) : gameLevels;
            for (const [L, set] of levelsEdits) data = setStructEntries(data, qb.checksum(`Level_${L}`), set);
            report.push(`  ${dryRun ? "would write" : "wrote"} ${t}`);
            if (!dryRun) {
                fs.mkdirSync(path.dirname(t), { recursive: true });
                fs.writeFileSync(t, data);
            }
        }
    }
    return report;
}

// For make_menu_level.ts: the register's switched-on entries into the overlay it has just made.
export function installEnabled(
    gameDir: string,
    overlay: string,
    thugproDir = DEFAULT_THUGPRO,
    profile: compat.ProfileName = "thugpro", // none: no entries (make_menu_level.ts --compat none)
): string[] {
    const reg = loadRegister(profile);
    if (reg === null) return ["THUG2 levels as THUGPRO's (TP-42): no register"];
    const entries = chooseEntries(reg, undefined);
    if (!entries.length)
        return ["THUG2 levels as THUGPRO's (TP-42): none switched on (thug2-thugpro-compat/thugpro/thug2_levels.json)"];
    try {
        return ["THUG2 levels as THUGPRO's (TP-42):", ...install(gameDir, overlay, entries, thugproDir)];
    } catch (e) {
        return [`THUG2 levels as THUGPRO's (TP-42): not applied - ${e instanceof Error ? e.message : String(e)}`];
    }
}

const USAGE =
    "usage: thugpro_apply.ts [--enable <ids|parity|all>] [--level <L>] [--game <folder>] [--thugpro <dir>] " +
    "[--out <folder>] [--install] [--allow-main] [--dry-run]";

export function main(argv: readonly string[] = process.argv.slice(2)): number {
    const { values } = parseCli(USAGE, {
        args: [...argv],
        options: {
            enable: { type: "string" },
            level: { type: "string", multiple: true },
            game: { type: "string", default: DEFAULT_GAME },
            thugpro: { type: "string", default: DEFAULT_THUGPRO },
            out: { type: "string" },
            install: { type: "boolean", default: false },
            "allow-main": { type: "boolean", default: false },
            "dry-run": { type: "boolean", default: false },
        },
    });
    const reg = loadRegister();
    if (reg === null) throw new Error("no register: run thugpro_compare.ts --extract-thugpro first");
    const levels = (values.level ?? []).map((l) => l.toUpperCase());
    const entries = chooseEntries(reg, values.enable, levels);
    if (!entries.length) {
        print("nothing to apply: no entry switched on (the register's `enabled`, or --enable)");
        return 0;
    }
    let out = values.out ?? path.join(REPO, "out", "thug2_levels");
    if (values.install) {
        const root = resolveInstall(values.game, "thug2");
        const why = refusal(root, values["allow-main"]);
        if (why) throw new Error(why);
        out = path.join(root, "thug2-decomp-data");
    }
    for (const l of install(values.game, out, entries, values.thugpro, values["dry-run"])) print(l);
    if (!values.install || values["dry-run"]) return 0;
    // (an unpacked game: the .qb / .ts pairs written brought into step - core qbts/sync.ts syncWritten; nothing on a
    // packed game or outside one)
    const synced = syncWritten(out);
    for (const line of synced ? syncReportLines(synced) : []) print(`scripts (unpacked game): ${line}`);
    return synced?.errors.length || synced?.failed.length ? 1 : 0;
}

if (isMain(import.meta.url)) await runMain(() => main());
