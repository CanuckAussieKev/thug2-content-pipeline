// NOT ORIGINAL - (round LUGE) which definition a ported career's names resolve to at run time.
//
// The rule (the user, 2026-12-19): in a ported career every script and global its code reaches is the SOURCE game's own
// definition wherever the source game defines the name. THUG2's is allowed only where the source has none, or where
// THUG2's engine calls the name and needs THUG2's form (the host case - career_resolution_hosts.json, each with its
// reason and the engine's call site).
//
// What the career's code is: its levels' converted scripts (<level>.qb and <level>_career.qb - a career level loads both),
// and the overlay's scripts of the career's own prefix (levels.qb `<id>_*`: its skater layer and trick set). A name it
// names resolves at run time to:
//   - the career's own definition: a script or global those files define, a script its skater layer installs over
//     THUG2's of that name while it runs (`<id>_skater_layer`, the engine's career_moves.h), a global its trick set puts
//     in a global's place (`<id>_trick_set`'s fields);
//   - otherwise THUG2's, when THUG2 defines it.
// The audit lists the names that resolve to THUG2's while the source game's scripts folder defines them too, each with
// whether the two definitions are alike (a script's shape - core scriptShape -, a global's value) and its callers.
//
//     node tools/pipeline/run.ts menu_level/career_resolution.ts --game C:\Games\THUG2-2 [--thps3 <THPS3>] [--thps4 <THPS4>]
//         [--career thps4] [--json] [--check]
//
// --game: a game with the converted careers and the overlay (an unpacked game - ts_scripts - is read from its
// thug2-decomp-backup, where unpack_game.ts keeps the .qb). --check: exit 1 when a name resolves to THUG2's and differs
// from the source's without a host entry.

import * as fs from "node:fs";
import * as path from "node:path";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { exitWith, isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { installPath } from "../install_path.ts";

// A game's definitions as the audit compares them: a script by its shape, a global by its value's text.
export interface Definitions {
    scripts: Map<number, string>;
    globals: Map<number, string>;
    files: Map<number, string>; // (the file defining each, for the report)
    names: Map<number, string>;
}

// What a career defines itself (run-time resolution's first step) and the bodies of its code.
export interface CareerCode {
    bodies: Map<string, Map<number, readonly scriptPort.Tok[]>>; // file -> script -> body
    scripts: Set<number>;
    globals: Set<number>;
    names: Map<number, string>; // (its files' names, for the report)
}

export interface Row {
    name: string;
    kind: "script" | "global";
    file: string; // the source game's
    alike: boolean;
    callers: string[];
    host: string | null; // the host entry's reason
}

export function emptyDefinitions(): Definitions {
    return { scripts: new Map(), globals: new Map(), files: new Map(), names: new Map() };
}

// Every name the career's code names that the source defines, THUG2 defines and the career doesn't: resolved to THUG2's.
export function thug2Resolved(
    code: CareerCode,
    source: Definitions,
    thug2: Definitions,
    hosts: ReadonlyMap<string, string>,
): Row[] {
    const text = (n: number): string =>
        source.names.get(n) ?? code.names.get(n) ?? thug2.names.get(n) ?? `#${n.toString(16).padStart(8, "0")}`;
    const rows = new Map<number, Row>();
    for (const [file, scripts] of code.bodies) {
        for (const [owner, body] of scripts) {
            for (const t of body) {
                if (t.t !== 0x16) continue;
                const n = t.name()!;
                let kind: "script" | "global" | null = null;
                let alike = false;
                if (source.scripts.has(n) && thug2.scripts.has(n) && !code.scripts.has(n)) {
                    kind = "script";
                    alike = source.scripts.get(n) === thug2.scripts.get(n);
                } else if (
                    source.globals.has(n) &&
                    thug2.globals.has(n) &&
                    !code.globals.has(n) &&
                    !code.scripts.has(n)
                ) {
                    kind = "global";
                    alike = source.globals.get(n) === thug2.globals.get(n);
                }
                if (kind === null) continue;
                let row = rows.get(n);
                if (row === undefined) {
                    const name = text(n);
                    row = {
                        name,
                        kind,
                        file: source.files.get(n) ?? "",
                        alike,
                        callers: [],
                        host: hosts.get(name.toLowerCase()) ?? null,
                    };
                    rows.set(n, row);
                }
                const caller = `${file}:${text(owner)}`;
                if (!row.callers.includes(caller)) row.callers.push(caller);
            }
        }
    }
    return [...rows.values()].sort(
        (a, b) => a.kind.localeCompare(b.kind) || a.file.localeCompare(b.file) || a.name.localeCompare(b.name),
    );
}

// --- reading the games ------------------------------------------------------------------------------------------

function addFile(into: Definitions, data: Buffer, label: string, weights: boolean): void {
    try {
        const s = new scriptPort.Source(data, label, weights);
        for (const [k, v] of s.scripts) {
            if (into.scripts.has(k)) continue;
            into.scripts.set(k, scriptPort.scriptShape(v));
            into.files.set(k, label);
        }
        for (const [k, v] of s.names) if (!into.names.has(k)) into.names.set(k, v);
    } catch {
        // (a file whose scripts the reader can't take)
    }
    try {
        const q = new qb.QbFile(data, label, weights);
        for (const [k, v] of q.globals) {
            if (into.globals.has(k.value)) continue;
            into.globals.set(k.value, qb.toNs(v, new Map()));
            if (!into.files.has(k.value)) into.files.set(k.value, label);
        }
    } catch {
        // (a file whose globals the reader can't take)
    }
}

// A source game's scripts folder (its game-wide .qb files).
export function readSource(folder: string): Definitions {
    const out = emptyDefinitions();
    for (const f of fs.readdirSync(folder).sort()) {
        if (!f.toLowerCase().endsWith(".qb")) continue;
        addFile(out, fs.readFileSync(path.join(folder, f)), f, false);
    }
    return out;
}

// THUG2's scripts (Data\pre\qb_scripts.prx).
export function readThug2(game: string): Definitions {
    const out = emptyDefinitions();
    for (const [file, data] of prx.entries(installPath(game, "Data", "pre", "qb_scripts.prx"), (n) =>
        n.toLowerCase().endsWith(".qb"),
    ))
        addFile(out, data, file, true);
    return out;
}

// The career `id`'s code in a game's files (`root`: the game, or its thug2-decomp-backup when unpacked).
export function readCareer(root: string, id: string): { code: CareerCode; levels: string[] } {
    const overlay = path.join(root, "thug2-decomp-data");
    const staged = path.join(root, "thug2-decomp-" + id, "levels");
    const code: CareerCode = { bodies: new Map(), scripts: new Set(), globals: new Set(), names: new Map() };
    const levels = fs.existsSync(staged)
        ? fs
              .readdirSync(staged)
              .filter((l) => fs.existsSync(path.join(overlay, "levels", l, `${l}_career.qb`)))
              .sort()
        : [];
    for (const l of levels) {
        for (const f of [`${l}.qb`, `${l}_career.qb`]) {
            const file = path.join(overlay, "levels", l, f);
            if (!fs.existsSync(file)) continue;
            const data = fs.readFileSync(file);
            const s = new scriptPort.Source(data, f, true);
            code.bodies.set(f, s.scripts);
            for (const [k, v] of s.names) code.names.set(k, v);
            for (const k of s.scripts.keys()) code.scripts.add(k);
            for (const [k] of new qb.QbFile(data, f, true).globals) code.globals.add(k.value);
        }
    }
    const levelsQb = fs.readFileSync(path.join(overlay, "scripts", "game", "levels.qb"));
    const shared = new scriptPort.Source(levelsQb, "levels.qb", true);
    for (const [k, v] of shared.names) if (!code.names.has(k)) code.names.set(k, v);
    const own = new Map<number, readonly scriptPort.Tok[]>();
    const prefix = `${id}_`;
    for (const [k, v] of shared.scripts) {
        if (!(shared.names.get(k) ?? "").toLowerCase().startsWith(prefix)) continue;
        own.set(k, v);
        code.scripts.add(k);
    }
    code.bodies.set("levels.qb", own);
    const q = new qb.QbFile(levelsQb, "levels.qb", true);
    for (const [k, v] of q.globals) {
        const name = (q.names.get(k.value) ?? "").toLowerCase();
        if (!name.startsWith(prefix)) continue;
        code.globals.add(k.value);
        if (!(v instanceof qb.Struct)) continue;
        if (name === `${id}_skater_layer`) for (const [key] of v.entries) if (key) code.scripts.add(key.value);
        if (name === `${id}_trick_set`) for (const [key] of v.entries) if (key) code.globals.add(key.value);
    }
    return { code, levels };
}

// The host entries: the names THUG2's engine calls and needs in THUG2's form (career_resolution_hosts.json).
export interface Host {
    name: string;
    reason: string;
    engine: string; // the C++ call site
}
export function readHosts(): Map<string, string> {
    const file = new URL("./career_resolution_hosts.json", import.meta.url);
    const hosts = JSON.parse(fs.readFileSync(file, "utf-8")) as Host[];
    return new Map(hosts.map((h) => [h.name.toLowerCase(), h.reason]));
}

export function main(argv: string[] = process.argv.slice(2)): number {
    const { values } = parseCli(
        "career_resolution.ts --game <folder> [--thps3 <THPS3>] [--thps4 <THPS4>] [--career <id>]... [--json] [--check]",
        {
            args: argv,
            options: {
                game: { type: "string" },
                thps3: { type: "string", default: "C:/Games/THPS3" },
                thps4: { type: "string", default: "C:/Games/THPS4" },
                career: { type: "string", multiple: true },
                json: { type: "boolean", default: false },
                check: { type: "boolean", default: false },
            },
        },
    );
    if (values.game === undefined) exitWith("career_resolution.ts: --game is required");
    const game = values.game;
    const backup = path.join(game, "thug2-decomp-backup");
    const root = fs.existsSync(installPath(backup, "Data", "pre", "qb_scripts.prx")) ? backup : game;
    const sources: Record<string, string[]> = {
        thps3: [installPath(values.thps3, "Data", "Scripts")],
        thps4: [installPath(values.thps4, "Game", "data", "scripts"), installPath(values.thps4, "data", "scripts")],
    };
    const careers = values.career?.length ? values.career : Object.keys(sources);
    const thug2 = readThug2(root);
    const hosts = readHosts();
    const report: Record<string, { levels: string[]; rows: Row[] }> = {};
    let unlisted = 0;
    for (const id of careers) {
        const folder = sources[id]?.find((f) => fs.existsSync(f));
        if (folder === undefined) exitWith(`career_resolution.ts: no scripts folder for ${id}`);
        const { code, levels } = readCareer(root, id);
        const rows = thug2Resolved(code, readSource(folder), thug2, hosts);
        report[id] = { levels, rows };
        unlisted += rows.filter((r) => !r.alike && r.host === null).length;
    }
    if (values.json) print(JSON.stringify(report, null, 2));
    else {
        for (const [id, { levels, rows }] of Object.entries(report)) {
            print(`== ${id} (career levels: ${levels.join(" ")})`);
            for (const r of rows.filter((x) => !x.alike))
                print(
                    `${r.host === null ? "THUG2" : "host "} ${r.kind} ${r.file} ${r.name} (${r.callers.length} callers: ${r.callers.slice(0, 2).join(", ")}${r.callers.length > 2 ? " ..." : ""})`,
                );
            const count = (k: string, alike: boolean): number =>
                rows.filter((r) => r.kind === k && r.alike === alike).length;
            print(
                `${id}: resolved to THUG2's where the source defines the name - scripts ${count("script", false)} different + ${count("script", true)} alike, globals ${count("global", false)} different + ${count("global", true)} alike; host entries ${rows.filter((r) => r.host !== null).length}`,
            );
        }
    }
    if (values.check && unlisted) {
        print(`career_resolution.ts: ${unlisted} names resolve to THUG2's own different definition with no host entry`);
        return 1;
    }
    return 0;
}

if (isMain(import.meta.url)) await runMain(() => main());
