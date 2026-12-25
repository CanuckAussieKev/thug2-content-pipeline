// NOT ORIGINAL - the level editor's edits to THUG2's own levels on a retail THUG2 install (retail/retail_export.ts
// --bake): each layout of one of the install's own levels (the editor's thug2-decomp-layouts\<scene>.txt in --from)
// baked whole by the decomp's bake (tools/game/apply_layout.ts - the editor's tools folder ships it as
// pipeline\bake\apply_layout.ts) into the level's own files, and those files put where the original game reads them:
//
//   Data\pre\<L>scn.prx / <L>col.prx / <L>_scripts.prx   the entries levels\<L>\<L>.scn.xbx, .tex.xbx, .col.xbx, .qb,
//                                                        <L>_scripts.qb - whichever of the level's archives holds each
//                                                        (what the game loads: its start-up loads the levels' archives)
//   Data\levels\<L>\...                                  the loose copy of each, where there is one (an unpacked game's
//                                                        are what it reads)
//
// Every entry's (or file's) bytes from before are kept in the state folder (stock\<n>.bin) and given back by uninstall
// when nothing else changed them since; changed since: refused before anything is written. A baked level's file the
// install has nowhere is refused too (the bake doesn't make new files of a stock level's but its .tex.xbx, which every
// level has).
//
// The bake carries all of a layout the level's own files can hold - moved, hidden and copied pieces and objects, added
// nodes, rails, triggers, the placed prop packs (into the level's own scene: the props path, retail_props.ts, and the
// rails path, retail_rails.ts, are for the levels without a bake), set pieces, faces, clusters, ground pieces. What
// can't travel to the original game is what only this project's engine reads - the bake's report says each
// ("warning:" lines, printed): ed_grind_flat (flat grinds), an emitter's ed_sound / ed_volume, a path's ed_path_speed,
// an object's scale on its collision, the editor's own goals, its cameras' and locks' editor aids; and the level
// properties (time of day, fog, ambient, sky, name - Levels.qb's level structure, merged into qb_scripts.prx by
// insertions only: script_merge.ts) - reported, not carried.

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { archivesIn } from "thug2-level-converter-core/level_port/archive_files.ts";
import { textOutput } from "thug2-level-converter-core/level_port/common.ts";
import {
    type Archive,
    entryIndex,
    makeEntry,
    readArchive,
    writeArchive,
} from "thug2-level-converter-core/level_port/prx.ts";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import { LAYOUTS_FOLDER } from "../prop_packs/retail_props.ts";

// One entry (or loose file) of a THUG2 level replaced by its baked bytes.
export interface StockChange {
    owner: string; // "stock:<L>"
    level: string;
    path: string; // the archive's or the loose file's, relative to the game folder, "/"-separated
    entry: string | null; // the entry's name in the archive (null: a loose file)
    baseFile: string; // the state folder's copy of what was there before (stock/<n>.bin)
    installedSha256: string; // of the entry's bytes or the file, as written
}

export interface BakedLevel {
    level: string;
    files: Map<string, Buffer>; // its file's name (TR.scn.xbx) -> the baked bytes
    report: string[]; // the bake's warnings (what can't travel)
}

export interface StockPlan {
    writes: Map<string, Buffer>; // a game file (relative) -> its new bytes
    changes: StockChange[];
    baseFiles: Map<string, Buffer>; // state-folder file -> bytes
    lines: string[];
    problems: string[];
}

// The entry's bytes as the archive stores them (and back): what the state keeps.
export interface EntryCodec {
    entryBytes: (e: Archive["entries"][number]) => Buffer;
    entryFromBytes: (b: Buffer) => Archive["entries"][number];
    sha256: (data: Uint8Array) => string;
}

const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

// Where a level's file is in the install: the level's archives that hold levels\<L>\<file>, and its loose copy.
export function stockTargets(
    game: string,
    level: string,
    file: string,
    read: (relative: string) => Buffer | null,
): { path: string; entry: string | null }[] {
    const out: { path: string; entry: string | null }[] = [];
    const pre = findCaseless(game, "Data", "pre");
    const entry = `levels\\${level}\\${file}`;
    if (pre) {
        for (const name of archivesIn(pre, ".prx")) {
            // (the level's own archives: <L>scn.prx, <L>col.prx, <L>_scripts.prx - named after it)
            if (!/\.prx$/i.test(name) || !name.toLowerCase().startsWith(level.toLowerCase())) continue;
            const relative = `Data/pre/${name}`;
            const bytes = read(relative);
            if (bytes && entryIndex(readArchive(bytes), entry) >= 0) out.push({ path: relative, entry });
        }
    }
    const folder = findCaseless(game, "Data", "levels", level);
    const loose = folder ? fs.readdirSync(folder).find((f) => sameName(f, file)) : undefined;
    if (folder && loose) out.push({ path: `Data/levels/${path.basename(folder)}/${loose}`, entry: null });
    return out;
}

// Ours out (the bytes from before where nothing changed them since), then the baked levels' files in.
export function planStock(
    game: string,
    stateDir: string,
    before: readonly StockChange[],
    baked: readonly BakedLevel[],
    codec: EntryCodec,
    readFile: (relative: string) => Buffer | null = (relative) => {
        const file = path.join(game, ...relative.split("/"));
        return fs.existsSync(file) ? fs.readFileSync(file) : null;
    },
): StockPlan {
    const plan: StockPlan = { writes: new Map(), changes: [], baseFiles: new Map(), lines: [], problems: [] };
    const archives = new Map<string, { path: string; archive: Archive }>(); // (by the path in lower case)
    const loose = new Map<string, { path: string; data: Buffer }>();
    const archiveOf = (p: string): Archive | null => {
        let a = archives.get(p.toLowerCase());
        if (!a) {
            const bytes = readFile(p);
            if (!bytes) return null;
            a = { path: p, archive: readArchive(bytes) };
            archives.set(p.toLowerCase(), a);
        }
        return a.archive;
    };
    // (what's there now: an entry's own bytes, or the file - as changed so far)
    const current = (t: { path: string; entry: string | null }): Buffer | null => {
        if (t.entry === null) return loose.get(t.path.toLowerCase())?.data ?? readFile(t.path);
        const a = archiveOf(t.path);
        const at = a ? entryIndex(a, t.entry) : -1;
        return a && at >= 0 ? codec.entryBytes(a.entries[at]!) : null;
    };
    const put = (t: { path: string; entry: string | null }, bytes: Buffer): void => {
        if (t.entry === null) {
            loose.set(t.path.toLowerCase(), { path: t.path, data: bytes });
            return;
        }
        const a = archiveOf(t.path)!;
        a.entries[entryIndex(a, t.entry)] = codec.entryFromBytes(bytes);
    };
    const startBytes = new Map<string, Buffer>();
    const key = (t: { path: string; entry: string | null }) => `${t.path}|${t.entry ?? ""}`.toLowerCase();
    // ours out
    for (const change of before) {
        const now = current(change);
        if (!now) {
            plan.lines.push(
                `${change.path}${change.entry ? `: ${change.entry}` : ""} is gone - ${change.level}'s baked edits with it`,
            );
            continue;
        }
        if (!startBytes.has(key(change))) startBytes.set(key(change), now);
        const base = fs.readFileSync(path.join(stateDir, ...change.baseFile.split("/")));
        if (codec.sha256(now) !== change.installedSha256) {
            plan.problems.push(
                `${change.path}${change.entry ? ` (${change.entry})` : ""}: changed since the export baked ${change.level} into it`,
            );
            continue;
        }
        put(change, base);
    }
    // ours in
    for (const level of baked) {
        for (const [file, data] of level.files) {
            const targets = stockTargets(game, level.level, file, (p) => {
                const there = archives.get(p.toLowerCase());
                return there ? writeArchive(there.archive) : readFile(p);
            });
            if (!targets.length) {
                plan.problems.push(
                    `${level.level}: the install has no ${file} (in Data\\pre\\${level.level}*.prx or Data\\levels\\${level.level})`,
                );
                continue;
            }
            for (const t of targets) {
                const base = current(t)!;
                if (!startBytes.has(key(t))) startBytes.set(key(t), base);
                let bytes: Buffer = data;
                if (t.entry !== null) {
                    const like = codec.entryFromBytes(base);
                    bytes = codec.entryBytes({
                        ...makeEntry(like.name, data, like.compressedSize > 0),
                        nameField: like.nameField,
                        checksum: like.checksum,
                    });
                }
                const baseFile = `stock/${plan.changes.length}.bin`;
                plan.baseFiles.set(baseFile, base);
                plan.changes.push({
                    owner: `stock:${level.level}`,
                    level: level.level,
                    path: t.path,
                    entry: t.entry,
                    baseFile,
                    installedSha256: codec.sha256(bytes),
                });
                put(t, bytes);
            }
        }
        plan.lines.push(`${level.level}: its layout baked into its own files (${[...level.files.keys()].join(", ")})`);
        for (const line of level.report) plan.lines.push(`${level.level}: the bake says: ${line}`);
    }
    for (const { path: p, data } of loose.values()) {
        if (!startBytes.get(key({ path: p, entry: null }))?.equals(data)) plan.writes.set(p, data);
    }
    for (const { path: p, archive } of archives.values()) {
        const bytes = writeArchive(archive);
        const on = readFile(p);
        if (!on || !bytes.equals(on)) plan.writes.set(p, bytes);
    }
    return plan;
}

// --- the bake ------------------------------------------------------------------------------------------------------

// The layouts in `from` of the install's own levels (a level the install has archives or a folder of, not one of
// `imported`): [layout file, level].
export function stockLayouts(from: string, game: string, imported: ReadonlySet<string>): [string, string][] {
    const folder = path.join(from, LAYOUTS_FOLDER);
    if (!fs.existsSync(folder)) return [];
    const names = new Map<number, string>();
    const pre = findCaseless(game, "Data", "pre");
    for (const f of pre ? archivesIn(pre) : []) {
        const m = /^(.+?)(scn|col|_scripts)\.prx$/i.exec(f);
        if (m) names.set(checksum(m[1]!), m[1]!);
    }
    const levels = findCaseless(game, "Data", "levels");
    for (const f of levels ? fs.readdirSync(levels) : []) if (!names.has(checksum(f))) names.set(checksum(f), f);
    const out: [string, string][] = [];
    for (const file of fs.readdirSync(folder).sort()) {
        const m = /^([0-9a-f]{8})\.txt$/i.exec(file);
        if (!m) continue;
        const text = fs.readFileSync(path.join(folder, file), "utf8");
        const scene = /^scene\s+([0-9a-f]{8})/im.exec(text)?.[1];
        const level = names.get(Number.parseInt(scene ?? m[1]!, 16) >>> 0);
        if (level && !imported.has(level.toLowerCase())) out.push([path.join(folder, file), level]);
    }
    return out;
}

// A layout baked (the bake tool run by this Node) into `out`; its files and its report's warnings.
export function bakeLayout(bake: string, layout: string, level: string, from: string, out: string): BakedLevel {
    fs.rmSync(out, { recursive: true, force: true });
    const run = spawnSync(process.execPath, [bake, layout, "--level", level, "--game", from, "--out", out], {
        maxBuffer: 1 << 28,
    });
    if (run.error) throw run.error;
    const output = `${textOutput(run.stdout)}${textOutput(run.stderr)}`;
    if (run.status !== 0) throw new Error(`the bake of ${level} failed:\n${output}`);
    const dir = findCaseless(out, "levels", level);
    const files = new Map<string, Buffer>();
    for (const f of dir ? fs.readdirSync(dir).sort() : []) {
        if (/\.(scn|col|tex)\.xbx$|\.qb$/i.test(f)) files.set(f, fs.readFileSync(path.join(dir!, f)));
    }
    const reportFile = path.join(out, "bake_report.txt");
    const report = (fs.existsSync(reportFile) ? fs.readFileSync(reportFile, "utf8") : output)
        .split(/\r?\n/)
        .map((l) => /^\s*warning:?\s*(.*)$/i.exec(l)?.[1]?.trim() ?? "")
        .filter(Boolean);
    if (fs.existsSync(path.join(out, "scripts", "game")))
        report.push("its level properties (time of day, fog, ambient, sky, name) - Levels.qb takes only insertions");
    return { level, files, report };
}
