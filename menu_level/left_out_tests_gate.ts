// NOT ORIGINAL - (round DROPROWS) the negated tests of something left out in the converted careers and levels: every
// `if NOT <command>` a translation decided false because it left the command out (core level_port/left_out_tests.ts)
// - the converters' (each staging folder's left_out_tests.json, written by their last convert) and make_menu_level's
// own translations' (the careers' source / level layers, trick sets, CAS sets: this process's). Decided false is the
// source's answer only where the source's command would have answered true; a test of state answered otherwise and the
// branch the source ran never runs (round T3TUT4: THPS3's IntroScriptFinished, THPS4's RunningReplay). The fix is the
// source's command - kept (THUG2 has it with the source's meaning), an engine command - never the condition's branch
// taken out. What can't be ported is listed in left_out_tests_allow.json: per game and command, the count and the
// reason (`why:` - read in the source: dead in the source's mode too, a command THUG2 can't answer safely...). The
// gate fails on a test that isn't listed or on more than listed (a new one), and on fewer (lower the entry).
//
//   node tools/pipeline/menu_level/left_out_tests_gate.ts --game <game folder>   (the converters' alone: the careers'
//   own translations are make_menu_level's - their entries then show as fewer than listed)
import * as fs from "node:fs";
import * as path from "node:path";
import {
    type LeftOutTest,
    leftOutTests,
    leftOutTestText,
    readLeftOutTests,
} from "thug2-level-converter-core/level_port/left_out_tests.ts";
import { stagingFolders } from "thug2-level-converter-core/level_port/ported_levels.ts";
import { exitWith, isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";

export interface AllowEntry {
    game: string; // the scope's game: `thps4` of `thps4/sch` (a converter's level) and of `thps4/overlay` (the career's)
    command: string;
    max: number;
    why: string;
}

export const ALLOW_FILE = path.join(import.meta.dirname, "left_out_tests_allow.json");

export function readAllow(file: string = ALLOW_FILE): AllowEntry[] {
    return JSON.parse(fs.readFileSync(file, "utf-8")) as AllowEntry[];
}

const gameOf = (t: LeftOutTest): string => (t.scope ? t.scope.split("/")[0]!.toLowerCase() : "overlay");

// Every left-out test the converters wrote into the game's staging folders, then this process's own (make_menu_level's:
// a career's translations under the scope `<career>/overlay` - ported_careers.ts).
export function collect(game: string, own: readonly LeftOutTest[] = leftOutTests()): LeftOutTest[] {
    const out: LeftOutTest[] = [];
    for (const staging of stagingFolders(game)) out.push(...readLeftOutTests(path.join(game, staging)));
    out.push(...own);
    return out;
}

// The problems of `tests` against the allow-list: unlisted, more than listed, fewer than listed, no reason.
export function gate(tests: readonly LeftOutTest[], allow: readonly AllowEntry[]): string[] {
    const problems: string[] = [];
    const counts = new Map<string, LeftOutTest[]>();
    for (const t of tests) {
        const key = `${gameOf(t)} ${t.command.toLowerCase()}`;
        if (!counts.has(key)) counts.set(key, []);
        counts.get(key)!.push(t);
    }
    const listed = new Map<string, AllowEntry>();
    for (const a of allow) {
        const key = `${a.game.toLowerCase()} ${a.command.toLowerCase()}`;
        if (listed.has(key)) problems.push(`allow-list: ${a.game} ${a.command} listed twice`);
        listed.set(key, a);
        if (!a.why.trim()) problems.push(`allow-list: ${a.game} ${a.command} has no reason`);
    }
    for (const [key, found] of [...counts].sort(([a], [b]) => (a < b ? -1 : 1))) {
        const entry = listed.get(key);
        if (entry === undefined || found.length > entry.max)
            for (const t of found)
                problems.push(
                    `${leftOutTestText(t)}${entry ? ` - ${found.length} of ${key}, ${entry.max} allowed` : " - not in the allow-list"}`,
                );
    }
    for (const [key, entry] of listed) {
        const n = counts.get(key)?.length ?? 0;
        if (n < entry.max) problems.push(`allow-list: ${key} allows ${entry.max}, ${n} found - lower the entry`);
    }
    return problems;
}

export function main(argv: string[] = process.argv.slice(2)): number {
    const { values } = parseCli("left_out_tests_gate.ts --game <game folder>", {
        args: argv,
        options: { game: { type: "string" } },
    });
    if (!values.game) exitWith("give --game <game folder>");
    const tests = collect(values.game);
    for (const t of tests) print(leftOutTestText(t));
    const problems = gate(tests, readAllow());
    for (const p of problems) print(`ERROR - negated left-out test: ${p}`);
    print(`negated left-out tests: ${tests.length}, ${problems.length} problem(s)`);
    return problems.length ? 1 : 0;
}

if (isMain(import.meta.url)) await runMain(() => main());
