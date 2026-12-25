// NOT ORIGINAL - (round OVERLAYADD) two of make_menu_level.ts's steps that read many files and write few, kept from the
// run before by what they read (overlay_build.ts Memo):
//   - Anteara Mod's script set (tools/anteara's install): its files are made from the tools (Anteara Mod's own files
//     are in the tools' version), ns, the game's Data folder and THUG1's qb.pre - and from the overlay's own edits,
//     which are functions. Each edit is run again on the text it got the run before: the files whose edit gives the
//     same text are the run before's, those whose edit gives another are compiled again (Anteara Mod's own
//     compileTo, as its install compiles them) - Levels.qb and the level select's scripts after a level is added.
//   - The no-proximity-hiding pass over THUG2's own levels (thug2_levels/nohide.ts installNoHide): made from the game's
//     Data folder and the overlay's copies of those levels' scripts (TP-42's, when it wrote some): the files it wrote
//     the run before written again.
// Anything else they read is in the key; when the run before isn't kept, the step runs as it always did.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { LEVELS } from "../thug2_levels/sources.ts";
import { fileStamp, type Memo, sha256, treeFiles } from "./overlay_build.ts";

type Edit = (text: string) => string;

export interface AntearaApi {
    install(game: string, out: string, tool: string, edits?: ReadonlyMap<string, Edit>, thug1?: string): string | null;
    compileTo?(tool: string, text: string, target: string, work: string): void;
}

interface AntearaRecord {
    description: string | null;
    files: { rel: string; bytes: string }[]; // every file of anteara\ (relative with /) and its stored bytes
    edits: { key: string; input: string; output: string; rel: string | null }[]; // each edit run, in order
}

/** The inputs Anteara Mod's install reads besides the tools and the edits. */
export interface AntearaInputs {
    data: string; // the game's Data folder's stamp (overlay_build.ts folderStamp)
    thug1: string; // THUG1's qb.pre's stamp (or where it was looked for)
    tool: string; // ns's stamp
}

/** Anteara Mod's install into `out`\anteara, kept: its description (as install returns it). */
export function installAntearaKept(
    anteara: AntearaApi,
    memo: Memo,
    inputs: AntearaInputs,
    args: { game: string; out: string; tool: string; edits: ReadonlyMap<string, Edit>; thug1?: string },
): string | null {
    const target = path.join(args.out, "anteara");
    const parts = ["anteara", inputs, [...args.edits.keys()].sort()];
    const record = memo.get<AntearaRecord>("anteara", parts);
    const kept = record && anteara.compileTo ? fromRecord(anteara, memo, record, target, args) : null;
    if (kept !== null) {
        memo.put("anteara", parts, kept);
        return kept.description;
    }
    // (made: every edit's text in and out noted, then the files kept)
    const calls: { key: string; input: string; output: string }[] = [];
    const edits = new Map(
        [...args.edits].map(([key, edit]): [string, Edit] => [
            key,
            (text: string) => {
                const output = edit(text);
                calls.push({ key, input: text, output });
                return output;
            },
        ]),
    );
    const description = anteara.install(args.game, args.out, args.tool, edits, args.thug1);
    if (fs.existsSync(target)) memo.put("anteara", parts, record_(memo, description, target, calls));
    return description;
}

function record_(
    memo: Memo,
    description: string | null,
    target: string,
    calls: readonly { key: string; input: string; output: string }[],
): AntearaRecord {
    const files = treeFiles(target).map((rel) => ({
        rel,
        bytes: memo.storeBytes(fs.readFileSync(path.join(target, ...rel.split("/")))),
    }));
    const byKey = new Map(files.map((f) => [f.rel.toLowerCase(), f.rel]));
    return {
        description,
        files,
        edits: calls.map((c) => ({
            key: c.key,
            input: memo.storeBytes(Buffer.from(c.input, "utf8")),
            output: sha256(c.output),
            rel: byKey.get(c.key.toLowerCase().replaceAll("\\", "/")) ?? null,
        })),
    };
}

// The run before's files, the edits run again on their texts, the files whose edit gives another text compiled again.
// null when something it needs isn't kept (then the install runs).
function fromRecord(
    anteara: AntearaApi,
    memo: Memo,
    record: AntearaRecord,
    target: string,
    args: { tool: string; edits: ReadonlyMap<string, Edit> },
): AntearaRecord | null {
    const files = new Map<string, Buffer>();
    for (const f of record.files) {
        const data = memo.bytesOf(f.bytes);
        if (data === null) return null;
        files.set(f.rel, data);
    }
    const inputs: string[] = [];
    for (const e of record.edits) {
        const data = memo.bytesOf(e.input);
        if (data === null || (e.rel === null && args.edits.has(e.key))) return null;
        inputs.push(data.toString("utf8"));
    }
    fs.rmSync(target, { recursive: true, force: true });
    for (const [rel, data] of files) {
        const file = path.join(target, ...rel.split("/"));
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, data);
    }
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "tmp"));
    try {
        const edits = record.edits.map((e, i) => {
            const edit = args.edits.get(e.key);
            if (edit === undefined) return e;
            const output = edit(inputs[i]!);
            const sum = sha256(output);
            if (sum === e.output || e.rel === null) return e;
            const file = path.join(target, ...e.rel.split("/"));
            anteara.compileTo!(args.tool, output, file, work);
            const bytes = memo.storeBytes(fs.readFileSync(file));
            const entry = record.files.find((f) => f.rel === e.rel);
            if (entry) entry.bytes = bytes;
            return { ...e, output: sum };
        });
        return { description: record.description, files: record.files, edits };
    } finally {
        fs.rmSync(work, { recursive: true, force: true });
    }
}

// --- THUG2's levels without proximity hiding ---------------------------------------------------------------------------

interface NoHideRecord {
    lines: string[];
    files: { rel: string; bytes: string }[]; // what it wrote into the overlay (relative with /)
}

// The overlay's copies of THUG2's levels' files (levels\<L>\ for its levels): relative name -> content hash.
function levelCopies(out: string): Map<string, string> {
    const copies = new Map<string, string>();
    const levels = path.join(out, "levels");
    let names: string[];
    try {
        names = fs.readdirSync(levels);
    } catch {
        return copies;
    }
    const ours = new Set(LEVELS.map((l) => l.toLowerCase()));
    for (const name of names.sort()) {
        if (!ours.has(name.toLowerCase())) continue;
        for (const rel of treeFiles(path.join(levels, name)))
            copies.set(`levels/${name}/${rel}`, sha256(fs.readFileSync(path.join(levels, name, ...rel.split("/")))));
    }
    return copies;
}

/** installNoHide(game, out) kept: its report lines. `data`: the game's Data folder's stamp. */
export function noHideKept(
    memo: Memo,
    data: string,
    out: string,
    installNoHide: (game: string, overlay: string) => string[],
    game: string,
): string[] {
    const before = levelCopies(out);
    const parts = ["nohide", data, [...before]];
    const record = memo.get<NoHideRecord>("nohide", parts);
    if (record) {
        const files = record.files.map((f) => [f.rel, memo.bytesOf(f.bytes)] as const);
        if (files.every(([, d]) => d !== null)) {
            for (const [rel, d] of files) {
                const file = path.join(out, ...rel.split("/"));
                fs.mkdirSync(path.dirname(file), { recursive: true });
                fs.writeFileSync(file, d!);
            }
            memo.put("nohide", parts, record);
            return record.lines;
        }
    }
    const lines = installNoHide(game, out);
    const after = levelCopies(out);
    const files = [...after]
        .filter(([rel, sum]) => before.get(rel) !== sum)
        .map(([rel]) => ({ rel, bytes: memo.storeBytes(fs.readFileSync(path.join(out, ...rel.split("/")))) }));
    memo.put("nohide", parts, { lines, files });
    return lines;
}

/** A file's stamp, or the folder it would be in when it isn't there (what THUG1's qb.pre was looked for in). */
export const stampOrPlace = (file: string | null, place: string): string =>
    file === null ? `none:${place}` : `${file}=${fileStamp(file)}`;
