// NOT ORIGINAL - (round CAREERSPRITES) the pictures a ported career's screens name, and whose they are.
//
// The rule (the user, 2026-12-20: THPS4's speech box drew THUG2's silver frame, not THPS4's steel blue one): in a ported
// career every picture its scripts name by `texture = <name>` is the SOURCE game's own picture of that name wherever the
// source game has one. THUG2 has pictures of many of the same names (dialog_frame, goal_right, white2, ...) that look
// different; the engine's texture lookup used to find THUG2's first (a texture already loaded wins), so a career's
// screens drew THUG2's.
//
// How a career gets its pictures now (the engine's ported_career.cpp, one path): the career's entry names a `pictures`
// folder (images\<id>\ - ported_career_hud.ts writeCareerPictures: every picture of the source game's install, as THUG2
// files); a screen element that names a picture gets the career's own of that name first, THUG2's only where the career
// has none. This file reads which names the career's scripts reach and where each resolves - the audit and its gate:
//
//     node tools/pipeline/menu_level/career_pictures.ts --game <folder> [--career <id>]... [--check] [--json]
//
// The names: every `<key> = <name>` (a name or a string) in a script or global the career reaches - its own code, the
// source game's definitions, THUG2's - whose value is the name of a picture file of the source game's install or of
// THUG2's (any folder of data\images). --check fails on a name the source game has a picture of that the career's
// folder doesn't hold (it would resolve to THUG2's - or to nothing).

import * as fs from "node:fs";
import * as path from "node:path";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import type * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { exitWith, isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import {
    careerGame,
    careerPrefix,
    type Definitions,
    engineRoots,
    gameRoot,
    mentions,
    readCareer,
    readEngineScripts,
    readHosts,
    readSource,
    readThug2,
    sourceWeights,
    stagedScripts,
} from "./career_resolution.ts";
import { findInstalls } from "./loading_art_games.ts";
import { picturesFolder, sourcePictureFiles } from "./ported_career_hud.ts";

// The keys whose value is a picture's name in a screen element's parameters (found by listing every key whose value
// names a picture file: texture, its l_ / m_ / r_ / sign_ forms, icon, logo, loading_screen - the rest were text, ids
// and names that happen to equal a file's).
const PICTURE_KEY = /(^|_)(texture|icon|logo|sprite|image|picture|graphic|frame|background)s?$/i;

const KEY = 0x07; // `name =`
const T_STRING = 0x1b;

// A picture file's name as the engine finds it: the file's name without its extension, lower case.
export interface PictureFile {
    name: string;
    file: string;
}

// THUG2's pictures: every .img.xbx under the game's Data\images and the overlay's images (not the career folders').
export function thug2PictureFiles(game: string, careerFolders: ReadonlySet<string>): Map<number, PictureFile> {
    const out = new Map<number, PictureFile>();
    const walk = (folder: string, top: boolean): void => {
        if (!fs.existsSync(folder)) return;
        for (const e of fs.readdirSync(folder, { withFileTypes: true })) {
            const file = path.join(folder, e.name);
            if (e.isDirectory()) {
                if (!(top && careerFolders.has(e.name.toLowerCase()))) walk(file, false);
            } else if (/\.img\.xbx$/i.test(e.name)) {
                const name = e.name.slice(0, -".img.xbx".length);
                const key = qb.checksum(name);
                if (!out.has(key)) out.set(key, { name, file });
            }
        }
    };
    const root = gameRoot(game);
    walk(path.join(game, "thug2-decomp-data", "images"), true);
    for (const r of new Set([game, root])) {
        const data = findCaseless(r, "Data", "images");
        if (data !== null) walk(data, true);
    }
    return out;
}

// What a career's scripts name: a picture's name, the keys it is the value of, and who names it.
export interface NamedPicture {
    name: string;
    keys: Set<string>;
    callers: Set<string>;
    origins: Set<"career" | "source" | "thug2">;
}

export interface PictureLookup {
    thug2: ReadonlyMap<number, PictureFile>;
    source: ReadonlyMap<number, PictureFile>;
}

const textOf = (p: Buffer): string => p.toString("latin1").replace(/\0.*$/, "");

// Every `key = value` of a body whose value names a picture.
function bodyPairs(body: readonly scriptPort.Tok[]): [number, string | number][] {
    const out: [number, string | number][] = [];
    for (let i = 0; i + 2 < body.length; i++) {
        const k = body[i]!;
        if (k.t !== 0x16 || body[i + 1]!.t !== KEY) continue;
        const v = body[i + 2]!;
        if (v.t === 0x16) out.push([k.name()!, v.name()!]);
        else if (v.t === T_STRING) out.push([k.name()!, textOf(v.p)]);
    }
    return out;
}

function valuePairs(v: QbValue, key: number | null, out: [number, string | number][]): void {
    if (v instanceof Name) {
        if (key !== null) out.push([key, v.value]);
    } else if (typeof v === "string") {
        if (key !== null) out.push([key, v]);
    } else if (v instanceof Struct) {
        for (const [k, x] of v.entries) valuePairs(x, k === null ? key : k.value, out);
    } else if (Array.isArray(v)) {
        for (const x of v) valuePairs(x, key, out);
    }
}

export interface Reached {
    pictures: Map<number, NamedPicture>;
    scripts: number;
    globals: number;
}

// The names of pictures the career's code reaches: its own scripts, then every script and global it mentions in the
// source game's definitions and THUG2's (a name with a definition in each is read in both - which of them runs is
// career_resolution's question; a picture is named by whichever).
export function reachedPictures(
    code: { bodies: Map<string, Map<number, readonly scriptPort.Tok[]>> },
    source: Definitions,
    thug2: Definitions,
    roots: readonly number[],
    pictures: PictureLookup,
    names: ReadonlyMap<number, string>,
): Reached {
    const out = new Map<number, NamedPicture>();
    const seen = new Set<number>();
    const todo: [number, string][] = [];
    const nameOf = (n: number): string =>
        names.get(n) ?? source.names.get(n) ?? thug2.names.get(n) ?? `#${n.toString(16)}`;
    let scripts = 0;
    let globals = 0;
    const note = (pairs: [number, string | number][], origin: "career" | "source" | "thug2", caller: string): void => {
        for (const [k, v] of pairs) {
            if (!PICTURE_KEY.test(nameOf(k))) continue;
            if (typeof v === "string" && !/^[\x20-\x7e]*$/.test(v)) continue;
            const key = typeof v === "string" ? qb.checksum(v) : v;
            if (!pictures.thug2.has(key) && !pictures.source.has(key)) continue;
            let n = out.get(key);
            if (n === undefined) {
                n = {
                    name: typeof v === "string" ? v : nameOf(v),
                    keys: new Set(),
                    callers: new Set(),
                    origins: new Set(),
                };
                out.set(key, n);
            }
            n.keys.add(nameOf(k));
            n.callers.add(caller);
            n.origins.add(origin);
        }
    };
    for (const [file, bodies] of code.bodies)
        for (const [owner, body] of bodies) {
            note(bodyPairs(body), "career", `${file}:${nameOf(owner)}`);
            for (const m of mentions(body)) todo.push([m, `${file}:${nameOf(owner)}`]);
        }
    for (const r of roots) todo.push([r, "engine"]);
    while (todo.length) {
        const [n] = todo.pop()!;
        if (seen.has(n)) continue;
        seen.add(n);
        for (const [defs, origin] of [
            [source, "source"],
            [thug2, "thug2"],
        ] as const) {
            const body = defs.bodies.get(n);
            if (body !== undefined) {
                scripts++;
                note(bodyPairs(body), origin, `${origin}:${nameOf(n)}`);
                for (const m of mentions(body)) todo.push([m, ""]);
            }
            const value = defs.values.get(n);
            if (value !== undefined) {
                globals++;
                const pairs: [number, string | number][] = [];
                valuePairs(value, null, pairs);
                note(pairs, origin, `${origin}:${nameOf(n)}`);
                const into: number[] = [];
                const walk = (v: QbValue): void => {
                    if (v instanceof Name) into.push(v.value);
                    else if (v instanceof Struct) for (const [, x] of v.entries) walk(x);
                    else if (Array.isArray(v)) for (const x of v) walk(x);
                };
                walk(value);
                for (const m of into) todo.push([m, ""]);
            }
        }
    }
    return { pictures: out, scripts, globals };
}

export interface PictureRow {
    name: string;
    keys: string[];
    callers: number;
    origins: string[];
    thug2: string | null; // THUG2's picture file of the name
    source: string | null; // the source game's
    inFolder: boolean; // the career's folder holds it
    kind: "source's own" | "THUG2's only" | "source has it, the career's folder doesn't" | "both (differing)";
}

export function pictureRows(
    reached: Reached,
    pictures: PictureLookup,
    folder: ReadonlySet<number>,
    same: (a: string, b: string) => boolean,
): PictureRow[] {
    const rows: PictureRow[] = [];
    for (const [key, n] of reached.pictures) {
        const t = pictures.thug2.get(key);
        const s = pictures.source.get(key);
        const inFolder = folder.has(key);
        let kind: PictureRow["kind"];
        if (s === undefined) kind = "THUG2's only";
        else if (!inFolder) kind = "source has it, the career's folder doesn't";
        else if (t !== undefined && !same(t.file, s.file)) kind = "both (differing)";
        else kind = "source's own";
        rows.push({
            name: n.name,
            keys: [...n.keys].sort(),
            callers: n.callers.size,
            origins: [...n.origins].sort(),
            thug2: t?.file ?? null,
            source: s?.file ?? null,
            inFolder,
            kind,
        });
    }
    return rows.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
}

// --- the audit ---------------------------------------------------------------------------------------------------

export function main(argv: string[] = process.argv.slice(2)): number {
    const { values } = parseCli(
        "career_pictures.ts --game <folder> [--career <id>]... [--thps3 <dir>] [--thps4 <dir>] [--thug1 <dir>] [--check] [--json]",
        {
            args: argv,
            options: {
                game: { type: "string" },
                career: { type: "string", multiple: true },
                thps3: { type: "string" },
                thps4: { type: "string" },
                thug1: { type: "string" },
                check: { type: "boolean", default: false },
                json: { type: "boolean", default: false },
            },
        },
    );
    if (values.game === undefined) exitWith("career_pictures.ts: --game is required");
    const game = values.game;
    const root = gameRoot(game);
    const found = findInstalls({
        ...(values.thps3 ? { thps3: values.thps3 } : {}),
        ...(values.thps4 ? { thps4: values.thps4 } : {}),
        ...(values.thug1 ? { thug1: values.thug1 } : {}),
    });
    const installs: Record<string, string> = {};
    for (const g of ["thps3", "thps4", "thug1"] as const) if (found[g] !== undefined) installs[g] = found[g];
    const ids = values.career?.length ? values.career : Object.keys(installs);
    const careerFolders = new Set(Object.keys(installs));
    const thug2Files = thug2PictureFiles(game, careerFolders);
    const thug2 = readThug2(root);
    const hosts = readHosts();
    let failed = 0;
    const json: Record<string, unknown> = {};
    for (const id of ids) {
        const scripts = stagedScripts(game, id);
        if (scripts === null) {
            print(`== ${id}: not converted in ${game}`);
            continue;
        }
        const { code } = readCareer(root, id, game);
        const source = readSource(scripts, sourceWeights(careerGame(game, id)));
        const sourceFiles = new Map<number, PictureFile>();
        for (const f of sourcePictureFiles(id, installs[id] ?? "")) sourceFiles.set(qb.checksum(f.name), f);
        const pictures: PictureLookup = { thug2: thug2Files, source: sourceFiles };
        const engine = engineRoots(
            readEngineScripts(),
            hosts,
            code,
            careerPrefix(path.join(game, `thug2-decomp-${id}`), id),
        );
        const reached = reachedPictures(
            code,
            source,
            thug2,
            engine.map((r) => r.key),
            pictures,
            code.names,
        );
        // the career's folder: what the overlay holds under images\<folder>
        const folderName = picturesFolder(id);
        const folder = new Set<number>();
        if (folderName !== undefined) {
            const dir = path.join(game, "thug2-decomp-data", "images", folderName);
            if (fs.existsSync(dir))
                for (const f of fs.readdirSync(dir))
                    if (/\.img\.xbx$/i.test(f)) folder.add(qb.checksum(f.slice(0, -".img.xbx".length)));
        }
        const rows = pictureRows(reached, pictures, folder, (a, b) => {
            const x = fs.readFileSync(a);
            const y = fs.readFileSync(b);
            return x.length === y.length && x.subarray(32).equals(y.subarray(32));
        });
        const wrong = rows.filter((r) => r.kind === "source has it, the career's folder doesn't");
        failed += wrong.length;
        if (values.json) json[id] = { scripts: reached.scripts, globals: reached.globals, rows };
        else {
            print(
                `== ${id}: ${reached.scripts} scripts and ${reached.globals} globals reached; ${rows.length} picture names; ` +
                    `source's own ${rows.filter((r) => r.kind === "source's own").length}, both differing ${rows.filter((r) => r.kind === "both (differing)").length}, ` +
                    `THUG2's only ${rows.filter((r) => r.kind === "THUG2's only").length}, source's missing from the folder ${wrong.length}`,
            );
            const own = rows.filter((r) => r.origins.some((o) => o !== "thug2"));
            print(
                `  (${rows.length - own.length} more named only by THUG2's own scripts the career reaches - the engine gives them the same rule)`,
            );
            for (const r of own)
                print(
                    `  ${r.kind.padEnd(8)} ${r.name} (${r.keys.join("/")}; ${r.callers} caller(s): ${r.origins.join("+")}) ` +
                        `${r.thug2 === null ? "" : "THUG2: " + path.relative(game, r.thug2) + " "}${r.source === null ? "" : "source: " + r.source}`,
                );
        }
    }
    if (values.json) print(JSON.stringify(json, null, 2));
    if (values.check && failed > 0) {
        print(
            `career_pictures.ts: ${failed} picture name(s) the source game has that the career's folder doesn't hold`,
        );
        return 1;
    }
    return 0;
}

if (isMain(import.meta.url)) await runMain(() => main());
