// NOT ORIGINAL - (round OVERLAYADD) what lets make_menu_level.ts make the data overlay again in the time its changes
// take: the overlay is still made whole, by one code path, from the same inputs - so a run's output is byte for byte
// the one a run without any of this makes - but the work a run did before is not done again:
//   - Memo: results kept by what they were made from (a content hash of their inputs, with the tools' own version for
//     anything their code computes), in a folder beside the overlay (.<overlay>.cache - a name the game never reads).
//     NeverScript's decompiles and compiles are kept by the bytes they read (ns's own version: its file), pictures and
//     maps by their sources' bytes and the tools' version, the checks' findings per file by the file. Each successful
//     run keeps what it used and drops the rest (the cache holds one run's worth).
//   - installLevelFiles: the converted levels' files (most of the overlay's size) linked from the overlay in use when it
//     holds the same file (its copy of the same source: same size and time - the copy keeps the source's time), copied
//     otherwise. A linked file is the overlay in use's own file: it is made read-only while the run goes on (LinkGuard),
//     so no later writer can change the overlay in use through it - a run stopped part way still leaves it as it was.
//   - newProblems: the level editor's add (make_menu_level --add) fails only on the problems a run brings in - each
//     check's findings on the overlay made, less the same check's findings on the overlay in use.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { stagingFolders } from "thug2-level-converter-core/level_port/ported_levels.ts";
import { PIPELINE } from "../pipeline.ts";

// --- the tools' version -------------------------------------------------------------------------------------------

// Every file under `root` (not node_modules, .git or tests), in a stable order.
function sourceFiles(root: string, out: string[]): void {
    let entries: fs.Dirent[];
    try {
        entries = fs.readdirSync(root, { withFileTypes: true });
    } catch {
        return;
    }
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
        if (entry.name === "node_modules" || entry.name === ".git" || entry.name === "out") continue;
        const full = path.join(root, entry.name);
        if (entry.isDirectory()) sourceFiles(full, out);
        else if (entry.isFile() && !entry.name.endsWith(".test.ts") && !entry.name.endsWith(".test.js")) out.push(full);
    }
}

// The packages the pipeline depends on, by their folders (as Node finds them from here).
function dependencyFolders(): string[] {
    const manifest = JSON.parse(fs.readFileSync(path.join(PIPELINE, "package.json"), "utf8")) as {
        dependencies?: Record<string, string>;
    };
    const folders: string[] = [];
    for (const name of Object.keys(manifest.dependencies ?? {}).sort()) {
        try {
            const at = new URL(import.meta.resolve(`${name}/package.json`));
            folders.push(path.dirname(decodeURIComponent(at.pathname.replace(/^\/([A-Za-z]:)/, "$1"))));
        } catch {
            folders.push(`(${name} not found)`);
        }
    }
    return folders;
}

/**
 * The tools' version: a hash of the stamps (size, time - fileStamp) of the pipeline's files, the packages it depends on
 * and the other folders given (Anteara Mod's). Any change to any of them is another version: what was kept by the old
 * one is made again (a file only touched is one too - made again, never wrong).
 */
export function toolsVersion(extra: readonly string[] = []): string {
    const hash = createHash("sha256");
    for (const root of [PIPELINE, ...dependencyFolders(), ...extra]) {
        const files: string[] = [];
        sourceFiles(root, files);
        hash.update(`\0${path.basename(root)}\0${files.length}`);
        for (const file of files) hash.update(`\0${path.relative(root, file)}\0${fileStamp(file)}`);
    }
    return hash.digest("hex");
}

// --- stamps and hashes --------------------------------------------------------------------------------------------

export const sha256 = (data: Uint8Array | string): string => createHash("sha256").update(data).digest("hex");

/** A file's stamp: its size, time and file id ("-" when it isn't there) - what tells a file changed without reading it. */
export function fileStamp(file: string): string {
    try {
        const s = fs.statSync(file, { bigint: true });
        return s.isFile() ? `${s.size}:${s.mtimeNs}:${s.ino}` : "-";
    } catch {
        return "-";
    }
}

/**
 * A file as a key of what is read from it: a small file by its bytes' hash (one written again with the same bytes, as
 * every run writes the overlay's scripts, is the same key), a large one by its stamp (fileStamp).
 */
export function contentKey(file: string): string {
    try {
        const s = fs.statSync(file);
        if (!s.isFile()) return "-";
        return s.size <= CONTENT_KEY_LIMIT ? `#${sha256(fs.readFileSync(file))}` : fileStamp(file);
    } catch {
        return "-";
    }
}
const CONTENT_KEY_LIMIT = 1 << 20;

/**
 * The stamps of every file under a folder (relative name and stamp, in order) - the folder as an input. `leaveOut`:
 * folders directly under it not counted (lower case).
 */
export function folderStamp(root: string, leaveOut: ReadonlySet<string> = new Set()): string {
    const files: string[] = [];
    const walk = (dir: string): void => {
        let entries: fs.Dirent[];
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
            return;
        }
        for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
            const full = path.join(dir, e.name);
            if (e.isDirectory()) {
                if (dir !== root || !leaveOut.has(e.name.toLowerCase())) walk(full);
            } else if (e.isFile()) files.push(`${path.relative(root, full)}=${fileStamp(full)}`);
        }
    };
    walk(root);
    return sha256(files.join("\n"));
}

// A key's text: the parts as JSON, byte arrays by their hash, maps and sets by their entries. (Byte arrays are
// replaced before JSON.stringify sees them: it would turn a Buffer into an array of its bytes first - toJSON.)
function keyText(parts: readonly unknown[]): string {
    return JSON.stringify(keyValue(parts));
}

function keyValue(value: unknown): unknown {
    if (value instanceof Uint8Array) return { $sha: sha256(value) };
    if (value instanceof Map) return { $map: [...value].map(keyValue) };
    if (value instanceof Set) return { $set: [...value].map(keyValue) };
    if (Array.isArray(value)) return value.map(keyValue);
    if (value !== null && typeof value === "object")
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, keyValue(v)]));
    return value;
}

// --- the memo -----------------------------------------------------------------------------------------------------

/**
 * Bytes made by `make`, kept by `parts` (everything `make` reads: byte arrays by their content) - what a maker of
 * pictures takes so a run makes each once (Memo.blob; without a memo `make` runs).
 */
export type Keep = (parts: readonly unknown[], make: () => Uint8Array) => Buffer;
export const noKeep: Keep = (_parts, make) => asBuffer(make());

const asBuffer = (b: Uint8Array): Buffer =>
    Buffer.isBuffer(b) ? b : Buffer.from(b.buffer, b.byteOffset, b.byteLength);

export interface MemoOptions {
    /** Whether the tools' version is part of the key (default true; false for what only ns makes - its own file is). */
    code?: boolean;
}

/** The cache folder beside an overlay: a name the game never reads (no thug2-decomp- prefix). */
export const cacheOf = (live: string): string => path.join(path.dirname(live), `.${path.basename(live)}.cache`);

/**
 * Results by what they were made from. `dir` null: nothing kept (every result made). A result is made by its
 * function only when no run kept one for the same key; the keys are content hashes, so a kept result is the one the
 * function would make.
 */
export class Memo {
    private readonly used = new Set<string>();
    private readonly tables = new Map<string, Map<string, unknown>>();
    private readonly usedRows = new Map<string, Set<string>>();
    hits = 0;
    misses = 0;
    readonly made = new Map<string, number>(); // (the results made, by kind: a blob's first part, a value's table)

    readonly dir: string | null;
    readonly version: string;

    constructor(dir: string | null, version: string) {
        this.dir = dir;
        this.version = version;
    }

    private key(parts: readonly unknown[], options: MemoOptions): string {
        return sha256(keyText(options.code === false ? parts : [this.version, ...parts]));
    }

    private blobPath(key: string): string {
        return path.join(this.dir!, "blobs", key.slice(0, 2), `${key}.bin`);
    }

    /** Bytes made from `parts`. */
    blob(parts: readonly unknown[], make: () => Uint8Array, options: MemoOptions = {}): Buffer {
        if (this.dir === null) return asBuffer(make());
        const key = this.key(parts, options);
        const file = this.blobPath(key);
        this.used.add(key);
        try {
            const kept = fs.readFileSync(file);
            this.hits += 1;
            return kept;
        } catch {
            // (not kept yet)
        }
        this.miss(typeof parts[0] === "string" ? parts[0] : "?");
        const made = make();
        fs.mkdirSync(path.dirname(file), { recursive: true });
        const part = `${file}.${process.pid}.part`; // (whole or not at all: a stopped run leaves no half entry)
        fs.writeFileSync(part, made);
        fs.renameSync(part, file);
        return asBuffer(made);
    }

    /** Bytes stored by their own hash (code-free): the key to load them again with (bytesOf). */
    storeBytes(data: Uint8Array): string {
        const key = sha256(data);
        if (this.dir === null) return key;
        this.used.add(key);
        const file = this.blobPath(key);
        if (!fs.existsSync(file)) {
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(`${file}.${process.pid}.part`, data);
            fs.renameSync(`${file}.${process.pid}.part`, file);
        }
        return key;
    }

    /** Bytes storeBytes kept, or null when they aren't (any more). */
    bytesOf(key: string): Buffer | null {
        if (this.dir === null) return null;
        try {
            const data = fs.readFileSync(this.blobPath(key));
            this.used.add(key);
            return data;
        } catch {
            return null;
        }
    }

    /** The row `parts` of the table `name`, or undefined. */
    get<T>(name: string, parts: readonly unknown[]): T | undefined {
        if (this.dir === null) return undefined;
        const key = this.key(parts, {});
        const table = this.table(name);
        if (!table.has(key)) return undefined;
        this.markRow(name, key);
        return structuredClone(table.get(key)) as T;
    }

    /** The row `parts` of the table `name` set. */
    put(name: string, parts: readonly unknown[], value: unknown): void {
        if (this.dir === null) return;
        const key = this.key(parts, {});
        this.table(name).set(key, JSON.parse(JSON.stringify(value)) as unknown);
        this.markRow(name, key);
    }

    private markRow(name: string, key: string): void {
        let rows = this.usedRows.get(name);
        if (rows === undefined) {
            rows = new Set();
            this.usedRows.set(name, rows);
        }
        rows.add(key);
    }

    /** This memo as a Keep (blob with the tools' version in the key). */
    keep(): Keep {
        return (parts, make) => this.blob(parts, make);
    }

    /** A JSON value made from `parts`, kept in the table `name`. */
    value<T>(name: string, parts: readonly unknown[], make: () => T, options: MemoOptions = {}): T {
        if (this.dir === null) return make();
        const key = this.key(parts, options);
        const table = this.table(name);
        this.markRow(name, key);
        if (table.has(key)) {
            this.hits += 1;
            return structuredClone(table.get(key)) as T;
        }
        this.miss(name);
        const made = make();
        table.set(key, JSON.parse(JSON.stringify(made)) as unknown);
        return made;
    }

    private miss(kind: string): void {
        this.misses += 1;
        this.made.set(kind, (this.made.get(kind) ?? 0) + 1);
    }

    private table(name: string): Map<string, unknown> {
        let table = this.tables.get(name);
        if (table === undefined) {
            table = new Map();
            try {
                const text = fs.readFileSync(path.join(this.dir!, "tables", `${name}.json`), "utf8");
                for (const [k, v] of Object.entries(JSON.parse(text) as Record<string, unknown>)) table.set(k, v);
            } catch {
                // (none kept)
            }
            this.tables.set(name, table);
        }
        return table;
    }

    /** What the last run that worked was made with (save's `madeWith`), or null. */
    lastMadeWith(): string | null {
        if (this.dir === null) return null;
        try {
            return fs.readFileSync(path.join(this.dir, "made-with.txt"), "utf8");
        } catch {
            return null;
        }
    }

    /**
     * The tables written. `sweep` (a run that worked): only what this run used is kept - the rest of the tables'
     * rows and every blob it didn't use are dropped.
     */
    save(sweep: boolean, madeWith?: string): void {
        if (this.dir === null) return;
        if (sweep && madeWith !== undefined) {
            fs.mkdirSync(this.dir, { recursive: true });
            fs.writeFileSync(path.join(this.dir, "made-with.txt"), madeWith);
        }
        const folder = path.join(this.dir, "tables");
        fs.mkdirSync(folder, { recursive: true });
        for (const [name, table] of this.tables) {
            const rows = this.usedRows.get(name) ?? new Set<string>();
            const kept = Object.fromEntries([...table].filter(([k]) => !sweep || rows.has(k)));
            const file = path.join(folder, `${name}.json`);
            fs.writeFileSync(`${file}.part`, JSON.stringify(kept));
            fs.renameSync(`${file}.part`, file);
        }
        if (!sweep) return;
        const blobs = path.join(this.dir, "blobs");
        for (const sub of safeList(blobs)) {
            for (const name of safeList(path.join(blobs, sub))) {
                if (!this.used.has(name.replace(/\.bin$/, ""))) fs.rmSync(path.join(blobs, sub, name), { force: true });
            }
        }
    }
}

function safeList(dir: string): string[] {
    try {
        return fs.readdirSync(dir);
    } catch {
        return [];
    }
}

// --- NeverScript, kept by what it reads ------------------------------------------------------------------------------

export interface NsResult {
    status: number | null;
    error?: Error;
    stdout: Buffer;
    stderr: Buffer;
}

/**
 * ns run with its output kept by the bytes it reads: `-d <in> -o <out>` / `-c <in> -o <out> ...` - the same output file
 * for the same input bytes, arguments and ns (its file's stamp). A failed run is never kept.
 */
export function nsRunner(memo: Memo, tool: string): (args: readonly string[]) => NsResult {
    const toolStamp = fileStamp(tool);
    const spawn = (args: readonly string[]): NsResult => {
        const r = spawnSync(tool, args, { maxBuffer: 1 << 30 });
        return { status: r.status, ...(r.error ? { error: r.error } : {}), stdout: r.stdout, stderr: r.stderr };
    };
    return (args: readonly string[]): NsResult => {
        const input = args.findIndex((a) => a === "-d" || a === "-c");
        const output = args.indexOf("-o");
        if (input < 0 || output < 0 || !args[input + 1] || !args[output + 1]) return spawn(args);
        const from = args[input + 1]!;
        const to = args[output + 1]!;
        // (the files by their names only: the folders are a run's own scratch folders)
        const shape = args.map((a, i) =>
            i === input + 1 ? `<in:${path.basename(from)}>` : i === output + 1 ? `<out:${path.basename(to)}>` : a,
        );
        let failed: NsResult | null = null;
        let made: Uint8Array;
        try {
            made = memo.blob(
                ["ns", toolStamp, shape, fs.readFileSync(from)],
                () => {
                    const r = spawn(args);
                    if (r.error || r.status !== 0) {
                        failed = r;
                        throw new NsFailed();
                    }
                    return fs.readFileSync(to);
                },
                { code: false },
            );
        } catch (e) {
            // (a failure isn't kept: its result as ns gave it)
            if (e instanceof NsFailed && failed !== null) return failed;
            throw e;
        }
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.writeFileSync(to, made);
        return { status: 0, stdout: Buffer.alloc(0), stderr: Buffer.alloc(0) };
    };
}

class NsFailed extends Error {}

// --- linked files ---------------------------------------------------------------------------------------------------

/**
 * Files of the overlay in use linked into the one being made. While the run goes on each is read-only - the overlay in
 * use's file is the same file, and nothing may write it there - and the list of them is kept in a journal file, so a
 * run stopped part way has them writable again at the next run's start (LinkGuard.recover).
 */
export class LinkGuard {
    private readonly linked: string[] = [];
    private journalFd: number | null = null;

    readonly journal: string;

    constructor(journal: string) {
        this.journal = journal;
    }

    /** Links `target` to the overlay in use's `from`; false when the file system can't (then copy it). */
    link(from: string, target: string): boolean {
        try {
            fs.linkSync(from, target);
        } catch {
            return false;
        }
        if (this.journalFd === null) this.journalFd = fs.openSync(this.journal, "a");
        fs.writeSync(this.journalFd, `${from}\n`);
        fs.chmodSync(target, 0o444);
        this.linked.push(target);
        this.total += 1;
        return true;
    }

    /** How many files the run linked. */
    total = 0;

    /** Every linked file writable again (the overlay in use's too: one file), the journal removed. */
    release(): void {
        for (const file of this.linked) {
            try {
                fs.chmodSync(file, 0o666);
            } catch {
                // (gone already)
            }
        }
        this.linked.length = 0;
        if (this.journalFd !== null) fs.closeSync(this.journalFd);
        this.journalFd = null;
        fs.rmSync(this.journal, { force: true });
    }

    /** A journal an earlier run left (it was stopped): its files writable again. */
    static recover(journal: string): number {
        let text: string;
        try {
            text = fs.readFileSync(journal, "utf8");
        } catch {
            return 0;
        }
        let n = 0;
        for (const file of text.split("\n").filter(Boolean)) {
            try {
                fs.chmodSync(file, 0o666);
                n += 1;
            } catch {
                // (gone)
            }
        }
        fs.rmSync(journal, { force: true });
        return n;
    }
}

export const journalOf = (live: string): string => path.join(path.dirname(live), `.${path.basename(live)}.links`);

// The copy of `from` the overlay in use holds at `live` - the same size, and the source's time (a copy keeps it): the
// file the copy would make again.
function sameCopy(from: fs.Stats, live: string): boolean {
    try {
        const l = fs.statSync(live);
        return l.isFile() && l.size === from.size && Math.abs(l.mtimeMs - from.mtimeMs) < 0.01;
    } catch {
        return false;
    }
}

// A folder copied as fs.cpSync(from, target, {recursive, preserveTimestamps}) copies it into a target that isn't
// there - each file linked from `live` (the same folder in the overlay in use) when that holds the same copy.
function copyTreeLinked(from: string, target: string, live: string | null, guard: LinkGuard | null): void {
    fs.mkdirSync(target);
    for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
        const src = path.join(from, entry.name);
        const dst = path.join(target, entry.name);
        const there = live === null ? null : path.join(live, entry.name);
        if (entry.isDirectory()) {
            copyTreeLinked(src, dst, there, guard);
            continue;
        }
        const stat = fs.statSync(src);
        if (guard !== null && there !== null && sameCopy(stat, there) && guard.link(there, dst)) continue;
        fs.copyFileSync(src, dst, fs.constants.COPYFILE_EXCL);
        fs.utimesSync(dst, stat.atimeMs / 1000, stat.mtimeMs / 1000); // (as cpSync keeps them: below the millisecond)
    }
}

/**
 * The converted levels (every staging folder's) into the overlay - exactly what thug2-level-converter-core's
 * ported_levels.ts installFiles makes (the same files, the same order, the same list returned), but each level
 * folder's files linked from the overlay in use (`live`) where it holds the same copy.
 */
export function installLevelFiles(
    game: string,
    overlay: string,
    live: string | null,
    guard: LinkGuard | null,
): string[] {
    const installed: string[] = [];
    const isDir = (p: string): boolean => fs.existsSync(p) && fs.statSync(p).isDirectory();
    for (const staging of stagingFolders(game)) {
        const source = path.join(game, staging, "levels");
        if (isDir(source)) {
            for (const entry of fs.readdirSync(source)) {
                const target = path.join(overlay, "levels", entry);
                if (isDir(target)) fs.rmSync(target, { recursive: true });
                const from = path.join(source, entry);
                if (!fs.statSync(from).isDirectory()) throw new Error(`copytree: ${from} is not a directory`);
                if (fs.existsSync(target)) throw new Error(`copytree: ${target} exists`);
                fs.mkdirSync(path.dirname(target), { recursive: true });
                copyTreeLinked(from, target, live === null ? null : path.join(live, "levels", entry), guard);
                installed.push(entry);
            }
        }
        // (the rest as installFiles: small, copied)
        const scripts = path.join(game, staging, "scripts");
        if (isDir(scripts)) {
            fs.cpSync(scripts, path.join(overlay, "scripts"), {
                recursive: true,
                preserveTimestamps: true,
                force: true,
            });
            installed.push(`scripts (${staging})`);
        }
        for (const folder of ["models", "anims", "skeletons", "sounds", "streams", "movies", "cutscenes"]) {
            const from = path.join(game, staging, folder);
            if (!isDir(from)) continue;
            for (const entry of fs.readdirSync(from)) {
                const target = path.join(overlay, folder, entry);
                fs.cpSync(path.join(from, entry), target, { recursive: true, preserveTimestamps: true, force: true });
                installed.push(`${folder}\\${entry}`);
            }
        }
    }
    return installed.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

// --- files made in memory ------------------------------------------------------------------------------------------

/** How a file made in memory is put in the overlay being made (its folders made first). */
export type Place = (to: string, bytes: Uint8Array) => void;

export const writePlace: Place = (to, bytes) => {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, bytes);
};

/**
 * A Place that links a file from the overlay in use (`live`, the same name under it as under `out`) when that has the
 * same bytes - the overlay's thousands of career animation and sound files, made the same every run: no new file
 * written for them (what their writing cost was creating them). Otherwise written.
 */
export function linkedPlace(out: string, live: string, guard: LinkGuard): Place {
    return (to, bytes) => {
        fs.mkdirSync(path.dirname(to), { recursive: true });
        const there = path.join(live, path.relative(out, to));
        let same = false;
        try {
            same = fs.statSync(there).size === bytes.length && fs.readFileSync(there).equals(bytes);
        } catch {
            // (not in the overlay in use)
        }
        if (same && !fs.existsSync(to) && guard.link(there, to)) return;
        fs.writeFileSync(to, bytes);
    };
}

// --- the scripts' TypeScript twins (an unpacked game) ------------------------------------------------------------

/**
 * On an unpacked game the overlay's scripts have .ts / .json twins, made after the swap by core's qbts sync from each
 * .qb. Those of a .qb the overlay in use has byte for byte are linked from it beforehand - what the sync would make
 * from it again, when the overlay in use was made by these tools from this game (`sameMaker`): the sync then finds
 * them in step. The count linked.
 */
export function linkScriptTwins(out: string, live: string): number {
    let n = 0;
    for (const rel of treeFiles(out)) {
        if (!/\.qb$/i.test(rel)) continue;
        const ours = path.join(out, ...rel.split("/"));
        const theirs = path.join(live, ...rel.split("/"));
        if (!sameFile(ours, theirs)) continue;
        for (const twin of [".ts", ".json"]) {
            const from = theirs.replace(/\.qb$/i, twin);
            const to = ours.replace(/\.qb$/i, twin);
            if (fs.existsSync(to) || !fs.existsSync(from)) continue;
            try {
                fs.linkSync(from, to);
                n += 1;
            } catch {
                fs.copyFileSync(from, to);
                n += 1;
            }
        }
    }
    return n;
}

// Two files with the same bytes.
function sameFile(a: string, b: string): boolean {
    let sa: fs.Stats;
    let sb: fs.Stats;
    try {
        sa = fs.statSync(a);
        sb = fs.statSync(b);
    } catch {
        return false;
    }
    if (!sa.isFile() || !sb.isFile() || sa.size !== sb.size) return false;
    if (sa.ino !== 0 && sa.ino === sb.ino && sa.dev === sb.dev) return true;
    return fs.readFileSync(a).equals(fs.readFileSync(b));
}

// --- the add's checks ---------------------------------------------------------------------------------------------

/** The findings of a check on the overlay made that its findings on the overlay in use haven't (by their text). */
export function newProblems(made: readonly string[], inUse: readonly string[]): { added: string[]; kept: string[] } {
    const before = new Set(inUse);
    return { added: made.filter((p) => !before.has(p)), kept: made.filter((p) => before.has(p)) };
}

/** Every file under `root`, relative with '/', sorted. */
export function treeFiles(root: string): string[] {
    const out: string[] = [];
    const walk = (dir: string, rel: string): void => {
        for (const e of safeEntries(dir)) {
            const r = rel ? `${rel}/${e.name}` : e.name;
            if (e.isDirectory()) walk(path.join(dir, e.name), r);
            else if (e.isFile()) out.push(r);
        }
    };
    walk(root, "");
    return out.sort();
}

function safeEntries(dir: string): fs.Dirent[] {
    try {
        return fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
    } catch {
        return [];
    }
}
