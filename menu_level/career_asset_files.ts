// NOT ORIGINAL - (round T1BEGIN) the model and texture files a ported career's installed globals name, and which of
// them the game hasn't.
//
// A career installs globals over THUG2's while it runs (career_resolution.ts INSTALLED_GLOBALS: its trick set, its
// Create-a-Skater set, its source globals). Some name files: a Create-a-Skater part's mesh ("models/skater_male/x.skin")
// and its texture swaps (with="textures/boards/x"), a special item's model. THUG2's engine loads what they name - and
// a texture swap whose file isn't there was read through null (the original's TextureSet replace, THUG1's too: the
// source data never named a file its game lacked). Round T1BEGIN: THUG1's part lists, brought by the career's source
// layer while its Create-a-Skater wasn't ported, swapped in THUG1's deck textures (textures/boards/PR_AL_deck01...),
// files only THUG1 has - the career crashed at its start.
//
// The rule this checks: every file a career's installed global names is in the game - THUG2's own data, the overlay,
// or the converters' folders - or the career ships it (a ported set converts its game's files into the overlay:
// career_cas.ts, career_special_items.ts).
//
//   node tools/pipeline/menu_level/career_asset_files.ts --game <folder> [--career <id>]... [--json] [--check]
//
// <folder>: a THUG2 game folder with converted careers (an unpacked one is read from its thug2-decomp-backup's .qb;
// its loose Data files count as the archives' would). Read only. --check: exit 1 on a missing file.

import * as fs from "node:fs";
import * as path from "node:path";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { exitWith, isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { installPath } from "../install_path.ts";
import { gameRoot, INSTALLED_GLOBALS } from "./career_resolution.ts";

// A file a string names, as the game's file system holds it (lower case, "/"), or null for a string that names none:
//   - textures\x[.png] -> textures/x.img.xbx (the engine's texture load: the name without .png, + .img.xbx);
//   - models\x.skin / .mdl / .tex / .col -> models/x.skin.xbx (+ .xbx: every PC file of the game is xbx-suffixed).
export function namedFile(value: string): string | null {
    const p = value.replace(/[\\/]+/g, "/").toLowerCase();
    if (/^textures\//.test(p)) return `${p.replace(/\.png$/, "")}.img.xbx`;
    if (/^models\/.+\.(skin|mdl|tex|col)$/.test(p)) return `${p}.xbx`;
    return null;
}

export interface Named {
    career: string;
    set: string; // the installed global (<id>_source_globals...)
    global: string; // the name it installs
    value: string; // the string as written
    file: string; // namedFile's
}

// Every file the installed globals of `levelsQb` (the overlay's levels.qb) name, by career.
export function namedFiles(levelsQb: Uint8Array, careers?: readonly string[]): Named[] {
    const q = new qb.QbFile(levelsQb, "levels.qb", true);
    const out: Named[] = [];
    const sets = new RegExp(`^(.+)_(${INSTALLED_GLOBALS.join("|")})$`, "i");
    for (const [k, v] of q.globals) {
        const set = q.names.get(k.value) ?? "";
        const m = sets.exec(set);
        if (m === null || !(v instanceof Struct)) continue;
        const career = m[1]!.toLowerCase();
        if (careers?.length && !careers.includes(career)) continue;
        for (const [key, value] of v.entries) {
            const global = key === null ? "" : qb.nameText(key.value, q.names);
            const walk = (x: qb.QbValue): void => {
                if (typeof x === "string") {
                    const file = namedFile(x);
                    if (file !== null) out.push({ career, set, global, value: x, file });
                } else if (x instanceof Struct) for (const [, y] of x.entries) walk(y);
                else if (Array.isArray(x)) for (const y of x) walk(y);
            };
            walk(value);
        }
    }
    return out;
}

// The files a game has (lower case, "/", relative to Data): its loose Data files, its archives' (Data\pre\*.prx), and
// the overlay's (thug2-decomp-data: the engine reads it over Data).
export function gameFiles(game: string): Set<string> {
    const out = new Set<string>();
    const walk = (dir: string, rel: string): void => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            const r = rel ? `${rel}/${e.name.toLowerCase()}` : e.name.toLowerCase();
            if (e.isDirectory()) walk(path.join(dir, e.name), r);
            else out.add(r);
        }
    };
    const root = gameRoot(game);
    for (const top of [installPath(game, "Data"), path.join(game, "thug2-decomp-data")])
        if (fs.existsSync(top)) walk(top, "");
    for (const pre of [installPath(root, "Data", "pre"), installPath(game, "Data", "pre")]) {
        if (!fs.existsSync(pre)) continue;
        for (const f of fs.readdirSync(pre)) {
            if (!f.toLowerCase().endsWith(".prx")) continue;
            try {
                for (const e of prx.readArchive(fs.readFileSync(path.join(pre, f))).entries)
                    out.add(e.name.replace(/[\\/]+/g, "/").toLowerCase());
            } catch {
                // (an archive the reader refuses: its files aren't counted)
            }
        }
    }
    return out;
}

export interface CareerFiles {
    named: number;
    missing: Named[];
}

export function auditFiles(game: string, careers?: readonly string[]): Record<string, CareerFiles> {
    const levelsQb = fs.readFileSync(path.join(gameRoot(game), "thug2-decomp-data", "scripts", "game", "levels.qb"));
    const have = gameFiles(game);
    const report: Record<string, CareerFiles> = {};
    for (const n of namedFiles(levelsQb, careers)) {
        const r = report[n.career] ?? { named: 0, missing: [] };
        report[n.career] = r;
        r.named++;
        if (!have.has(n.file)) r.missing.push(n);
    }
    return report;
}

export function main(argv: string[] = process.argv.slice(2)): number {
    const { values } = parseCli("career_asset_files.ts --game <folder> [--career <id>]... [--json] [--check]", {
        args: argv,
        options: {
            game: { type: "string" },
            career: { type: "string", multiple: true },
            json: { type: "boolean", default: false },
            check: { type: "boolean", default: false },
        },
    });
    if (values.game === undefined) exitWith("career_asset_files.ts: --game is required");
    const report = auditFiles(values.game, values.career ?? []);
    if (values.json) print(JSON.stringify(report, null, 2));
    else
        for (const [id, r] of Object.entries(report)) {
            print(`== ${id}: ${r.named} files named, ${r.missing.length} missing`);
            for (const m of r.missing) print(`missing ${m.set} ${m.global}: ${m.value} (${m.file})`);
        }
    const missing = Object.values(report).reduce((a, r) => a + r.missing.length, 0);
    if (values.check && missing) {
        print(`career_asset_files.ts: ${missing} files a career's installed globals name aren't in the game`);
        return 1;
    }
    return 0;
}

if (isMain(import.meta.url)) await runMain(() => main());
