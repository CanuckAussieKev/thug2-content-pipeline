// NOT ORIGINAL - the sound audit of converted levels (round T3GLASS): the sounds a source game's scripts load and play
// that THUG2 can't reach. A converted level's scripts keep the source game's LoadSound / PlaySound / Obj_PlaySound
// statements; THUG2 plays a sound by the checksum of its file's name and reads the file as data\sounds\<path>.snd, so a
// LoadSound whose .snd isn't there loads nothing and every play of its name is silent (THPS3's breaking glass).
//
//   node tools/pipeline/thug2_levels/sound_audit.ts <staging folder> [--thug2 <game folder>] [--ns <ns>] [--detail]
//        [--drops <audit.jsonl>]
//
// Per level folder of the staging (its .qb files - the level's and its career's - decompiled with NeverScript):
//   loads      LoadSound statements, and the ones whose file isn't a .snd in <staging>\sounds or the game's Data\sounds
//   plays      PlaySound / Obj_PlaySound statements naming a sound (not a <parameter>), and the ones whose name no load of
//              the level's scripts loads (nor any file of the game's Data\sounds - THUG2's own are loaded by its scripts)
// --drops <file>: the converter's drop audit (THUG2_DROP_AUDIT=<file>), the classes of source commands left out that
// are sounds or messages (the commands that reach nothing in THUG2), per game.
// The names are the sound file's own name without folders, any case (ingest_sound's checksum).

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { readDrops, reasonClass } from "thug2-level-converter-core/level_port/drop_audit.ts";
import { isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import { requireNs } from "thug2-level-converter-core/lib/neverscript.ts";

const USAGE =
    "usage: sound_audit.ts <staging folder> [--thug2 <game folder>] [--ns <ns>] [--detail] [--drops <audit.jsonl>]";

// The commands that play a sound by name, and the one that loads a file.
const PLAY = /\b(?:Obj_)?PlaySound\s+([A-Za-z_][\w]*)(\s*\{[^\n]*)?/gi;
const LOAD = /\bLoadSound\s+"([^"]+)"/gi;

export interface Level {
    level: string;
    loads: string[]; // LoadSound paths
    plays: string[]; // names played
}

export interface Row {
    level: string;
    loads: number;
    loadsUnresolved: string[];
    plays: number;
    playsUnresolved: string[];
}

// The LoadSound paths and played names of a decompiled script text.
export function scan(decompiled: string): { loads: string[]; plays: string[] } {
    // (NeverScript ends a file with a __register_checksums__ line: every name it knows, in no statement)
    const text = decompiled
        .split(/\r?\n/)
        .filter((l) => !l.startsWith("__register_checksums__"))
        .join("\n");
    return {
        loads: [...text.matchAll(LOAD)].map((m) => m[1]!.replaceAll("\\\\", "\\")),
        // (`PlaySound random { 1 { A } 1 { B } }`: each name of the choices)
        plays: [...text.matchAll(PLAY)].flatMap((m) =>
            m[1]!.toLowerCase() === "random"
                ? [...(m[2] ?? "").matchAll(/\{\s*([A-Za-z_]\w*)\s*\}/g)].map((c) => c[1]!)
                : [m[1]!],
        ),
    };
}

const baseName = (p: string): string => p.split(/[\\/]/).at(-1)!.toLowerCase();

// Every .snd under a folder: its path (lower case, \ separated, without the folders above and the extension).
export function sndFiles(folder: string | null): Set<string> {
    const out = new Set<string>();
    if (folder === null || !fs.existsSync(folder)) return out;
    for (const f of fs.readdirSync(folder, { recursive: true }) as string[]) {
        if (f.toLowerCase().endsWith(".snd")) out.add(f.slice(0, -4).replaceAll("/", "\\").toLowerCase());
    }
    return out;
}

// The audit rows of levels, against the sound files the staging and the game have.
export function audit(levels: readonly Level[], files: ReadonlySet<string>, gameBases: ReadonlySet<string>): Row[] {
    return levels.map((l) => {
        const loadsUnresolved = l.loads.filter((p) => !files.has(p.replaceAll("/", "\\").toLowerCase()));
        const loaded = new Set(
            l.loads.filter((p) => files.has(p.replaceAll("/", "\\").toLowerCase())).map((p) => baseName(p)),
        );
        const playsUnresolved = l.plays.filter((n) => !loaded.has(n.toLowerCase()) && !gameBases.has(n.toLowerCase()));
        return { level: l.level, loads: l.loads.length, loadsUnresolved, plays: l.plays.length, playsUnresolved };
    });
}

// A staging folder's level folders and their decompiled scripts.
function readLevels(staging: string, ns: string): Level[] {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sound_audit_"));
    try {
        const levels: Level[] = [];
        const root = path.join(staging, "levels");
        for (const dir of fs.readdirSync(root).sort()) {
            const folder = path.join(root, dir);
            if (!fs.statSync(folder).isDirectory()) continue;
            const level: Level = { level: dir, loads: [], plays: [] };
            for (const f of fs.readdirSync(folder)) {
                if (!f.toLowerCase().endsWith(".qb")) continue;
                const out = path.join(tmp, `${dir}_${f}.q`);
                const r = spawnSync(ns, ["-d", path.join(folder, f), "-o", out, "-targetGame", "THUG2"], { cwd: tmp });
                if (!fs.existsSync(out)) {
                    // (a file NeverScript can't decompile - THPS3's skate shop node array - is reported, not read)
                    process.stderr.write(
                        `${path.join(folder, f)}: not decompiled (${String(r.stdout).trim().split("\n").pop()})\n`,
                    );
                    continue;
                }
                const found = scan(fs.readFileSync(out, "utf-8"));
                level.loads.push(...found.loads);
                level.plays.push(...found.plays);
            }
            if (level.loads.length || level.plays.length) levels.push(level);
        }
        return levels;
    } finally {
        fs.rmSync(tmp, { recursive: true, force: true });
    }
}

// The drop audit's sound and message classes, per game: "left out: LaunchPanelMessage" and the like.
export function messageSoundDrops(file: string): string[] {
    const rows = new Map<string, number>();
    for (const d of readDrops(file)) {
        const [cls, name] = reasonClass(d.reason);
        if (!/sound|stream|music|message/i.test(name || d.reason)) continue;
        const key = `${d.scope.split("/")[0]}\t${d.part}\t${cls}: ${name}`;
        rows.set(key, (rows.get(key) ?? 0) + d.count);
    }
    return [...rows].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, n]) => `${k}\t${n}`);
}

function main(): number {
    const { values, positionals } = parseCli(USAGE, {
        options: {
            thug2: { type: "string" },
            ns: { type: "string" },
            detail: { type: "boolean" },
            drops: { type: "string" },
        },
        allowPositionals: true,
    });
    const staging = positionals[0] === undefined ? undefined : path.resolve(positionals[0]);
    if (staging === undefined && values.drops === undefined) {
        process.stderr.write(`${USAGE}\n`);
        return 2;
    }
    if (staging !== undefined) {
        const game = values.thug2 === undefined ? null : findCaseless(values.thug2, "Data", "sounds");
        const files = new Set([...sndFiles(path.join(staging, "sounds")), ...sndFiles(game)]);
        const gameBases = new Set([...sndFiles(game)].map(baseName));
        const rows = audit(readLevels(staging, requireNs(values.ns)), files, gameBases);
        print("level\tloads\tunresolved\tplays\tunresolved");
        let loads = 0;
        let loadsBad = 0;
        let plays = 0;
        let playsBad = 0;
        for (const r of rows) {
            print(`${r.level}\t${r.loads}\t${r.loadsUnresolved.length}\t${r.plays}\t${r.playsUnresolved.length}`);
            if (values.detail) {
                for (const p of new Set(r.loadsUnresolved)) print(`  load  ${p}`);
                for (const p of new Set(r.playsUnresolved)) print(`  play  ${p}`);
            }
            loads += r.loads;
            loadsBad += r.loadsUnresolved.length;
            plays += r.plays;
            playsBad += r.playsUnresolved.length;
        }
        print(`total\t${loads}\t${loadsBad}\t${plays}\t${playsBad}`);
    }
    if (values.drops !== undefined) {
        print("game\tpart\tclass\tcount");
        for (const line of messageSoundDrops(values.drops)) print(line);
    }
    return 0;
}

if (isMain(import.meta.url)) await runMain(main);
