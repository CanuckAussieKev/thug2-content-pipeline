// NOT ORIGINAL - (round UNDEFHEADS) the names the installed scripts call that nothing defines at run time: a statement's
// head (`Name ...`, `if [NOT] Name ...`, a random's branch), an object call's member (`obj:Name`), the script a command
// hands on (SpawnScript <script>, Goto <script>, callback=...), an event handler's script (`scr=<script>`,
// `event_handlers=[{<event> <script>}]`) and a node's TriggerScript - in every .qb the overlay installs (its start
// files, the ported levels and their career files, the model files, Anteara Mod's set) - each read in the scopes it runs
// in. Such a statement does nothing (src/script_qb/cscript_exec.cpp run_command: "script ... not found", false) and
// a script handed on by a name nothing defines never runs: the source's statement is silently gone (round T1STATS: THPS3's
// career level copies kept a raw SwitchToMenu, a command THUG2 hasn't).
//
// Defined, in a scope, is:
//   - a C function the engine registers (THUG2's table - core level_port/thug2_cfuncs.ts - and the engine's own:
//     engine_commands.json, made from the decomp's src/ by tools/engine_commands.ts) - for a statement's head;
//   - a member function (THUG2's - core thug2_members.ts, script_port Thug2.memberTable - and the engine's published by
//     name: engine_commands.json) - for a head or an object call;
//   - a script the scope's files define:
//       game          the start files: THUG2's qb_scripts.prx, each file the overlay has at its path in its place, and
//                     the overlay's scripts\ (overlay_names.ts groupOf "start"); Anteara Mod's set over them for its
//                     files (anteara\, read first while it is on - the engine's data_overlay.cpp search_folders);
//       free skate    a level's: the start files, the level's files (levels\<folder>\*.qb but <folder>_career.qb, its
//                     sky's folder, THUG2's own level archive's files for a THUG2 level) and, for a converted game's
//                     level, that game's career entry's level layer (`<id>_level_layer`'s names - lent while a level of
//                     that game is the level, career_moves.h front_end_level_launched);
//       network games a level's as a network game reads them: each file's network variant in its place
//                     (<folder>_network.qb - core mode_layers.ts), where the level has one; a use the level's own file
//                     makes the same way is that one's;
//       career <id>   a career level's: free skate's files with its <folder>_career.qb, and the career's layers
//                     (`<id>_skater_layer`, `<id>_source_layer`, `<id>_front_end_layer`, its HUD's scripts - installed
//                     over THUG2's names while the career runs, career_resolution.ts careerOwn) in place of the level
//                     layer; the overlay's `<id>_*` scripts run there too.
// A C function on an object (`obj:Name` naming a C function) runs nothing either (run_command_on: "C functions
// included: not run on an object") - its own kind. A head naming only a global value runs nothing - its own kind.
// A name given by a parameter (`<script>`) or built at run time isn't known here: not read.
//
// The gate: undefined_heads_allow.json lists what can't be ported - per game and name, the count and the reason
// (`why:` with its evidence: the source's own leftover, a command THUG2 lacks that needs an engine command - what the
// source's does and its address...). make_menu_level fails on a use not listed, on more than listed and on fewer (lower
// the entry), as left_out_tests_gate.ts.
//
//   node tools/pipeline/menu_level/undefined_heads.ts --game <game folder> [--list]   (the overlay in use)

import * as fs from "node:fs";
import * as path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { archivesIn } from "thug2-level-converter-core/level_port/archive_files.ts";
import { filesOfView, isNetworkName, networkName } from "thug2-level-converter-core/level_port/mode_layers.ts";
import { loadManifest } from "thug2-level-converter-core/level_port/ported_levels.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { CFUNC_NAMES, ENGINE_CFUNC_NAMES } from "thug2-level-converter-core/level_port/thug2_cfuncs.ts";
import { exitWith, isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { installPath } from "../install_path.ts";
import { CAREER_ENGINE_COMMANDS } from "./career_tricks.ts";

const { checksum } = qb;
type Tok = scriptPort.Tok;

// --- what the engine runs by name ------------------------------------------------------------------------------------

export const ENGINE_LIST = path.join(import.meta.dirname, "engine_commands.json");

export interface Commands {
    cfuncs: ReadonlySet<number>;
    members: ReadonlySet<number>;
}

export function readCommands(file: string = ENGINE_LIST): Commands {
    const list = JSON.parse(fs.readFileSync(file, "utf-8")) as { commands: string[]; members: string[] };
    // (and the source games' skater commands the engine answers for the ported careers - career_tricks.ts
    // CAREER_ENGINE_COMMANDS: members of its skater's switch, SetExceptionThatPreservesBalanceTrick..., or commands)
    const career = CAREER_ENGINE_COMMANDS.map(checksum);
    const cfuncs = new Set([...[...CFUNC_NAMES, ...ENGINE_CFUNC_NAMES, ...list.commands].map(checksum), ...career]);
    const [thug2Members] = scriptPort.Thug2.memberTable();
    const members = new Set<number>([...thug2Members.keys(), ...list.members.map(checksum), ...career]);
    return { cfuncs, members };
}

// --- the uses of names a script body makes ---------------------------------------------------------------------------

export type UseKind =
    | "statement"
    | "object call"
    | "script handed on"
    | "event handler"
    | "node script"
    | "expression call";

export interface Use {
    name: number;
    kind: UseKind;
    command?: number; // (a script handed on: the command handing it on)
    memberToo?: boolean | undefined; // (RunScriptOnScreenElement: a member of the element runs too)
    alone?: boolean; // (an expression call: a name alone in its parentheses - a global `change` sets is its value)
}

const EOL = (t: number): boolean => t === 0x01 || t === 0x02;
const OPEN = (t: number): boolean => t === 0x03 || t === 0x05 || t === 0x0e;
const CLOSE = (t: number): boolean => t === 0x04 || t === 0x06 || t === 0x0f;
const RANDOMS: readonly number[] = scriptPort.RANDOMS;

// The commands that hand a script on by name (facts about THUG2's engine, the decomp's functions): the first unnamed
// name that isn't one of the command's flags (round PORTGAP: core's SCRIPT_COMMAND_FLAGS - THP8's `SpawnScript NoQbId
// Chalk_AnnounceStateUI` spawns Chalk_AnnounceStateUI), and the keys naming one. SpawnScript 0x0059F330 (callback=),
// SpawnSkaterScript 0x005A4170 (Callback=), RunScriptOnObject 0x00449A10, RunScriptOnScreenElement 0x004AD370 (a member
// of the element, else a script;
// callback=), Goto 0x0044BD60, GotoPreserveParams 0x0044C730, Obj_SpawnScript 0x004617E0, Obj_SwitchScript 0x004618A0;
// GotoRandomScript 0x0044BDC0 picks one of its array's names.
const HANDS_ON: ReadonlyMap<number, { keys: readonly number[]; member?: boolean; array?: boolean }> = new Map([
    [checksum("SpawnScript"), { keys: [checksum("callback")] }],
    [checksum("SpawnSkaterScript"), { keys: [checksum("callback")] }],
    [checksum("RunScriptOnObject"), { keys: [] }],
    [checksum("RunScriptOnScreenElement"), { keys: [checksum("callback")], member: true }],
    [checksum("Goto"), { keys: [] }],
    [checksum("GotoPreserveParams"), { keys: [] }],
    [checksum("Obj_SpawnScript"), { keys: [] }],
    [checksum("Obj_SwitchScript"), { keys: [] }],
    [checksum("GotoRandomScript"), { keys: [], array: true }],
]);
// An event handler's script: SetEventHandler 0x0044AB20 / SetException 0x0044ABD0 / the object's exceptions
// (object_exceptions.cpp) read scr=; an event table's entry {<event> <script> ...} (SignalRouteTable::add_handlers
// 0x004601A0: its second component) in event_handlers= (Entity::change_traits 0x00461710, the screen elements'
// SetProps); a node's TriggerScript (the node's script, run when it is triggered).
const SCR = checksum("scr");
const EVENT_HANDLERS = checksum("event_handlers");
const TRIGGER_SCRIPT = checksum("TriggerScript");

const nameAt = (body: readonly Tok[], k: number): number | null =>
    body[k]?.t === 0x16 && body[k]!.p.length === 4 ? body[k]!.p.readUInt32LE(0) : null;

// A statement's arguments from `from` to its line's end: the scripts the command `head` hands on.
function handedOn(body: readonly Tok[], from: number, head: number, out: Use[]): void {
    const rule = HANDS_ON.get(head);
    if (rule === undefined) return;
    let level = 0;
    let first = true;
    const flags = scriptPort.SCRIPT_COMMAND_FLAGS.get(
        [...scriptPort.SCRIPT_COMMANDS.keys()].find((c) => checksum(c) === head) ?? "",
    );
    for (let j = from; j < body.length; j++) {
        const t = body[j]!.t;
        if (EOL(t) && level === 0) break;
        if (OPEN(t)) {
            level += 1;
            continue;
        }
        if (CLOSE(t)) {
            level -= 1;
            continue;
        }
        const name = nameAt(body, j);
        if (name === null) continue;
        const before = body[j - 1]?.t;
        const after = body[j + 1]?.t;
        if (before === 0x2d) continue; // (<name>: a parameter)
        if (before === 0x07 && level === 0) {
            const key = nameAt(body, j - 2);
            if (key !== null && rule.keys.includes(key))
                out.push({ name, kind: "script handed on", command: head, memberToo: rule.member });
            continue;
        }
        if (after === 0x07) continue; // (a key)
        if (flags?.has(name)) continue; // (the command's flag: never its script)
        if (rule.array ? level === 1 : level === 0 && first) {
            out.push({ name, kind: "script handed on", command: head, memberToo: rule.member });
            if (!rule.array) first = false;
        }
    }
}

// The handlers a body names anywhere: `scr=<script>` and event_handlers' entries' scripts.
function handlers(body: readonly Tok[], out: Use[]): void {
    for (let k = 0; k < body.length; k++) {
        const name = nameAt(body, k);
        if (name === null || body[k + 1]?.t !== 0x07) continue;
        if ((name === SCR || name === TRIGGER_SCRIPT) && body[k - 1]?.t !== 0x2d) {
            const value = nameAt(body, k + 2);
            if (value !== null) out.push({ name: value, kind: name === SCR ? "event handler" : "node script" });
        } else if (name === EVENT_HANDLERS && body[k + 2]?.t === 0x05) {
            // each entry: { <event> <script> ... } - its second unnamed component
            let level = 0;
            let entry: number[] = [];
            for (let j = k + 2; j < body.length; j++) {
                const t = body[j]!.t;
                if (OPEN(t)) {
                    level += 1;
                    if (level === 2) entry = [];
                    continue;
                }
                if (CLOSE(t)) {
                    if (level === 2 && entry.length >= 2) out.push({ name: entry[1]!, kind: "event handler" });
                    level -= 1;
                    if (level === 0) break;
                    continue;
                }
                const n = nameAt(body, j);
                if (level === 2 && n !== null && body[j - 1]?.t !== 0x07 && body[j + 1]?.t !== 0x07) {
                    if (body[j - 1]?.t !== 0x2d) entry.push(n);
                }
            }
        }
    }
}

// Every use of a name a script body makes (THUG2 tokens, as core script_port Source reads them).
export function bodyUses(body: readonly Tok[]): Use[] {
    const out: Use[] = [];
    // (the first line is the script's default parameters - the decomp's cscript_core.cpp: no statement)
    let expect = false; // a statement may start here
    let depth = 0;
    const starts = new Set<number>(); // (a random's branches in statement position: their tokens' file indices, Tok.i)
    for (let k = 0; k < body.length; k++) {
        const tok = body[k]!;
        const t = tok.t;
        if (starts.has(tok.i)) expect = true;
        if (EOL(t)) {
            expect = depth === 0;
            continue;
        }
        if (t === 0x47 || t === 0x25 || t === 0x48 || t === 0x26) {
            expect = true; // (if, else: a statement follows)
            continue;
        }
        if (t === 0x28) {
            expect = false;
            continue;
        }
        if (RANDOMS.includes(t)) {
            if (expect) for (const target of tok.targets ?? []) starts.add(target);
            continue;
        }
        if (t === 0x39 || t === 0x2e || t === 0x20 || t === 0x49) continue; // (not, jumps, begin: the statement follows)
        if (OPEN(t)) depth += 1;
        else if (CLOSE(t)) depth = Math.max(0, depth - 1);
        if (!expect) continue;
        expect = false;
        // (<param>:Name - an object a parameter gives: its member is still known)
        if (t === 0x2d && body[k + 1]?.t === 0x16 && body[k + 2]?.t === 0x42) {
            const member = nameAt(body, k + 3);
            if (member !== null) {
                out.push({ name: member, kind: "object call" });
                handedOn(body, k + 4, member, out);
            }
            k += 3;
            continue;
        }
        const name = nameAt(body, k);
        if (name === null) continue;
        const next = body[k + 1]?.t;
        if (next === 0x07) continue; // (name = value)
        if (next === 0x42) {
            const member = nameAt(body, k + 2);
            if (member !== null) {
                out.push({ name: member, kind: "object call" });
                handedOn(body, k + 3, member, out);
            }
            k += 2;
            continue;
        }
        out.push({ name, kind: "statement" });
        handedOn(body, k + 1, name, out);
    }
    expressionCalls(body, out);
    handlers(body, out);
    return out;
}

// (round PORTGAP) A command called inside an expression: the name heading a parenthesised expression or one of its
// `and` / `or` operands (`if NOT (GMan_GoalIsActive goal=m_pro_margera)`, `if (IsCreated A and IsCreated B)`). THUG2's
// evaluator (the decomp's token_reader.cpp push_name) calls a C function there with the arguments after it; a statement
// that is a parenthesised expression runs the name it gives (cscript_exec.cpp execute_command, `( expression )`). A name
// nothing defines is pushed as itself: the statement runs nothing, the test is a name's value. Not one: a name an
// operator or a number follows (`(<a> = foo)`, `(x.y)`, `(chapter -1)`: a value), an object's (`obj:`), a parameter
// (`<name>`), an argument (after a name); a name alone in its parentheses (`(Fog_on)`) only where nothing operates on the
// parentheses (`((STATE) = night)`, `x = (value)`: a value) - and its name is no global's, nor one a `change` sets.
const OPERAND_STARTS = new Set([0x0e, 0x32, 0x33]); // ( or and
const OPERATORS = new Set([0x05, 0x07, 0x08, 0x0a, 0x0b, 0x0c, 0x0d, 0x12, 0x13, 0x14, 0x15, 0x42]);
const NUMBERS = new Set([0x17, 0x18, 0x1a]);
function expressionCalls(body: readonly Tok[], out: Use[]): void {
    let depth = 0;
    for (let k = 0; k < body.length; k++) {
        const t = body[k]!.t;
        if (t === 0x0e) depth += 1;
        else if (t === 0x0f) depth = Math.max(0, depth - 1);
        if (depth === 0) continue;
        const name = nameAt(body, k);
        if (name === null) continue;
        let j = k - 1;
        while (body[j]?.t === 0x39) j -= 1; // (not)
        const start = body[j]?.t ?? -1;
        if (!OPERAND_STARTS.has(start)) continue;
        const next = body[k + 1]?.t ?? -1;
        if (OPERATORS.has(next) || NUMBERS.has(next)) continue;
        if (next === 0x0f || next === 0x32 || next === 0x33) {
            // (alone: a value unless the parentheses stand as a test or a statement of their own)
            if (next !== 0x0f || start !== 0x0e || j !== k - 1) continue;
            const before = body[j - 1]?.t ?? -1;
            const after = body[k + 2]?.t ?? -1;
            if (OPERATORS.has(before) || OPERATORS.has(after) || NUMBERS.has(after) || before === 0x0e) continue;
            out.push({ name, kind: "expression call", alone: true });
            continue;
        }
        out.push({ name, kind: "expression call" });
    }
}

// The uses a global's value makes: event handlers (scr=, event_handlers' entries) and nodes' TriggerScripts.
export function valueUses(v: QbValue, out: Use[] = []): Use[] {
    if (Array.isArray(v)) {
        for (const x of v) valueUses(x, out);
        return out;
    }
    if (!(v instanceof Struct)) return out;
    for (const [key, value] of v.entries) {
        const k = key?.value;
        if ((k === SCR || k === TRIGGER_SCRIPT) && value instanceof Name)
            out.push({ name: value.value, kind: k === SCR ? "event handler" : "node script" });
        else if (k === EVENT_HANDLERS && Array.isArray(value)) {
            for (const e of value) {
                if (!(e instanceof Struct)) continue;
                const unnamed = e.entries.filter(([ek, ev]) => ek === null && ev instanceof Name);
                if (unnamed.length >= 2) out.push({ name: (unnamed[1]![1] as Name).value, kind: "event handler" });
            }
        }
        valueUses(value, out);
    }
    return out;
}

// --- the files and their scopes --------------------------------------------------------------------------------------

export interface ScriptFile {
    rel: string; // relative to the overlay ('/'), or `<archive>:<name>` for a game archive's file
    scripts: Map<number, readonly Tok[]>;
    globals: Map<number, QbValue>;
    names: Map<number, string>;
}

export function readFile(data: Uint8Array, rel: string): ScriptFile {
    const out: ScriptFile = { rel, scripts: new Map(), globals: new Map(), names: new Map() };
    try {
        const s = new scriptPort.Source(data, rel, true);
        for (const [k, v] of s.scripts) out.scripts.set(k, v);
        for (const [k, v] of s.names) out.names.set(k, v);
    } catch {
        // (a file whose scripts the reader can't take)
    }
    try {
        const q = new qb.QbFile(data, rel, true);
        for (const [k, v] of q.globals) if (!out.globals.has(k.value)) out.globals.set(k.value, v);
        for (const [k, v] of q.names) if (!out.names.has(k)) out.names.set(k, v);
    } catch {
        // (a file whose globals the reader can't take)
    }
    return out;
}

const sameToks = (a: readonly Tok[], b: readonly Tok[]): boolean =>
    a.length === b.length && a.every((t, k) => t.t === b[k]!.t && t.p.equals(b[k]!.p));

/** `f`'s scripts and global values that `other` has alike, `other`'s own objects (an array's items one by one). */
export function shareAlike(f: ScriptFile, other: ScriptFile): void {
    for (const [k, body] of f.scripts) {
        const theirs = other.scripts.get(k);
        if (theirs !== undefined && sameToks(body, theirs)) f.scripts.set(k, theirs);
    }
    for (const [k, v] of f.globals) {
        const theirs = other.globals.get(k);
        if (theirs === undefined) continue;
        if (isDeepStrictEqual(v, theirs)) f.globals.set(k, theirs);
        else if (Array.isArray(v) && Array.isArray(theirs))
            f.globals.set(
                k,
                v.map((item, n) => (isDeepStrictEqual(item, theirs[n]) ? theirs[n]! : item)),
            );
    }
}

// A set of definitions in effect: scripts and global values.
export interface Defined {
    scripts: Set<number>;
    values: Set<number>;
}

const emptyDefined = (): Defined => ({ scripts: new Set(), values: new Set() });
function addDefined(into: Defined, f: ScriptFile): void {
    for (const k of f.scripts.keys()) into.scripts.add(k);
    for (const k of f.globals.keys()) into.values.add(k);
}
function union(...sets: Defined[]): Defined {
    const out = emptyDefined();
    for (const s of sets) {
        for (const k of s.scripts) out.scripts.add(k);
        for (const k of s.values) out.values.add(k);
    }
    return out;
}

// A file audited in a scope: the definitions in effect there.
export interface Audited {
    file: ScriptFile;
    game: string; // the allow-list's game: a converted level's game, a career's, "thug2", "overlay", "anteara"
    scope: string; // "game", "free skate", "network games", "career <id>", "anteara"
    defined: Defined;
    only?: ReadonlySet<number>; // (the scripts of the file run in this scope; all when absent)
    noGlobals?: boolean; // (its globals audited in another entry)
    // THUG2's own file of the same path and THUG2's own definitions there: a use it makes the same way, of a name
    // undefined there too, is THUG2's own statement - game "thug2"
    original?: ScriptFile | undefined;
    originalDefined?: Defined | undefined;
    same?: ScriptFile | undefined; // (a file whose same uses are audited elsewhere: not reported here)
    start?: boolean; // (a start file's: it runs whatever level is loaded)
}

export interface Finding {
    game: string;
    scope: string;
    file: string;
    script: string; // the script the use is in, or `global <name>`
    name: string;
    kind: UseKind;
    what: string; // what the name is there: "nothing", "a global value", "a C function"
    key: number; // (the name's checksum)
    // (a start file's use of a name only level files define: the levels whose files define it - it runs there; which
    // level a start script runs in is the caller's, not this audit's: listed, not gated)
    levels?: string[];
}

export const findingText = (f: Finding): string =>
    `${f.game} ${f.scope}: ${f.file} ${f.script}: ${f.kind} ${f.name} - ${f.what}`;

// What a use's name is in its scope: null when it runs (defined), else what it is.
export function resolveUse(
    use: Use,
    defined: Defined,
    commands: Commands,
    changed?: ReadonlySet<number>,
): string | null {
    const script = defined.scripts.has(use.name);
    const cfunc = commands.cfuncs.has(use.name);
    const member = commands.members.has(use.name);
    if (script) return null;
    switch (use.kind) {
        case "statement":
            if (cfunc || member) return null;
            break;
        case "object call":
            if (member) return null;
            if (cfunc) return "a C function (not run on an object)";
            break;
        case "expression call":
            if (cfunc || member) return null;
            if (defined.values.has(use.name)) return null; // (a global's value: the evaluator reads it)
            if (use.alone && changed?.has(use.name)) return null; // (a global a `change` makes while the game runs)
            break;
        case "script handed on":
            if (use.memberToo && member) return null;
            if (cfunc || member) return `a ${cfunc ? "C" : "member"} function, not a script`;
            break;
        default:
            if (cfunc || member) return `a ${cfunc ? "C" : "member"} function, not a script`;
    }
    return defined.values.has(use.name) ? "a global value, not a script" : "nothing";
}

// The globals a body's `change <name> = ...` / `change <name>=...` statements set.
const CHANGE = checksum("change");
export function changedGlobals(body: readonly Tok[], out: Set<number>): void {
    for (let k = 0; k + 2 < body.length; k++) {
        if (nameAt(body, k) !== CHANGE) continue;
        const name = nameAt(body, k + 1);
        if (name !== null && body[k + 2]?.t === 0x07) out.add(name);
    }
}

export function audit(
    files: readonly Audited[],
    commands: Commands,
    levelDefs: ReadonlyMap<number, ReadonlySet<string>> = new Map(),
): Finding[] {
    const out: Finding[] = [];
    const seen = new Set<string>();
    // (the globals a `change <name> = ...` makes while the game runs, in any file audited: an expression may read them)
    const changed = new Set<number>();
    for (const a of files) for (const body of a.file.scripts.values()) changedGlobals(body, changed);
    const sameUse = (a: Use, b: Use): boolean => a.name === b.name && a.kind === b.kind;
    for (const a of files) {
        const text = (k: number): string => a.file.names.get(k) ?? `#${(k >>> 0).toString(16).padStart(8, "0")}`;
        const report = (
            where: string,
            uses: readonly Use[],
            originalUses: readonly Use[] | undefined,
            sameUses?: readonly Use[],
        ): void => {
            for (const use of uses) {
                if (sameUses?.some((u) => sameUse(u, use))) continue;
                const what = resolveUse(use, a.defined, commands, changed);
                if (what === null) continue;
                const own =
                    originalUses !== undefined &&
                    a.originalDefined !== undefined &&
                    originalUses.some((u) => sameUse(u, use)) &&
                    resolveUse(use, a.originalDefined, commands, changed) !== null;
                const f: Finding = {
                    game: own ? "thug2" : a.game,
                    scope: own ? `${a.scope}, THUG2's own statement` : a.scope,
                    file: a.file.rel,
                    script: where,
                    name: text(use.name),
                    kind: use.kind,
                    what,
                    key: use.name,
                };
                const levels = a.start ? levelDefs.get(use.name) : undefined;
                if (levels !== undefined) {
                    f.levels = [...levels].sort();
                    f.what = `only level files define it (${f.levels.slice(0, 6).join(" ")}${f.levels.length > 6 ? " ..." : ""})`;
                }
                const key = findingText(f).toLowerCase();
                if (seen.has(key)) continue;
                seen.add(key);
                out.push(f);
            }
        };
        for (const [k, body] of a.file.scripts) {
            if (a.only !== undefined && !a.only.has(k)) continue;
            const original = a.original?.scripts.get(k);
            const same = a.same?.scripts.get(k);
            report(
                text(k),
                bodyUses(body),
                original === undefined ? undefined : bodyUses(original),
                same === undefined ? undefined : bodyUses(same),
            );
        }
        if (a.only === undefined && !a.noGlobals)
            for (const [k, v] of a.file.globals) {
                const original = a.original?.globals.get(k);
                const same = a.same?.globals.get(k);
                report(
                    `global ${text(k)}`,
                    valueUses(v),
                    original === undefined ? undefined : valueUses(original),
                    same === undefined ? undefined : valueUses(same),
                );
            }
    }
    return out;
}

// --- the overlay as the game loads it ----------------------------------------------------------------------------------

function walkQb(root: string, rel = ""): string[] {
    const dir = path.join(root, rel);
    if (!fs.existsSync(dir)) return [];
    const out: string[] = [];
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (e.isDirectory()) out.push(...walkQb(root, r));
        else if (/\.qb$/i.test(e.name)) out.push(r);
    }
    return out;
}

// A game file's name as a path key: lower case, '/', without the overlay's own folders (anteara\, front_end\).
const gameKey = (name: string): string =>
    name
        .toLowerCase()
        .replaceAll("\\", "/")
        .replace(/^anteara\//, "")
        .replace(/^front_end\//, "");

// The names a layer of a career entry lends (levels.qb `<id>_<part>`: a structure {<name>=<the career's script>}) and
// the career's scripts it installs under them.
function layer(levels: ScriptFile, global: string): { names: Set<number>; scripts: Set<number> } {
    const v = levels.globals.get(checksum(global));
    const names = new Set<number>();
    const scripts = new Set<number>();
    if (v instanceof Struct)
        for (const [key, to] of v.entries) {
            if (key) names.add(key.value);
            if (to instanceof Name) scripts.add(to.value);
        }
    return { names, scripts };
}
// The career entry's HUD scripts (ported_careers [{career=<id> hud={scripts={<THUG2's name>=<the career's>}}}]).
function hudNames(levels: ScriptFile, id: string): Set<number> {
    const out = new Set<number>();
    const careers = levels.globals.get(checksum("ported_careers"));
    for (const entry of Array.isArray(careers) ? careers : []) {
        if (!(entry instanceof Struct) || (entry.get("career") as Name | undefined)?.value !== checksum(id)) continue;
        const hud = entry.get("hud");
        const scripts = hud instanceof Struct ? hud.get("scripts") : undefined;
        if (scripts instanceof Struct) for (const [key] of scripts.entries) if (key) out.add(key.value);
    }
    return out;
}
const CAREER_LAYERS = ["skater_layer", "source_layer", "front_end_layer"];

// The career ids converted in the game (a staging folder with careers/<id>.json - career_resolution.ts
// convertedCareers' rule), with their staging's level folders.
function careers(game: string): Map<string, Set<string>> {
    const out = new Map<string, Set<string>>();
    for (const f of fs.existsSync(game) ? fs.readdirSync(game).sort() : []) {
        if (!/^thug2-decomp-/i.test(f)) continue;
        const id = f.slice("thug2-decomp-".length).toLowerCase();
        if (!fs.existsSync(installPath(game, f, "careers", `${id}.json`))) continue;
        const levels = installPath(game, f, "levels");
        out.set(id, new Set(fs.existsSync(levels) ? fs.readdirSync(levels).map((l) => l.toLowerCase()) : []));
    }
    return out;
}

// The texts a file's tokens hold (lower case, '\'): the models its nodes name (model="<folder>\<name>.mdl").
function strings(data: Uint8Array): Set<string> {
    const out = new Set<string>();
    try {
        for (const [, t, p] of qb.tokens(data, true))
            if (t === 0x1b)
                out.add(
                    p
                        .subarray(0, Math.max(0, p.length - 1))
                        .toString("latin1")
                        .toLowerCase(),
                );
    } catch {
        // (a file the reader can't take)
    }
    return out;
}

const withNames = (base: Defined, names: Iterable<number>): Defined => {
    const out = union(base);
    for (const n of names) out.scripts.add(n);
    return out;
};

// Every name a value holds (a structure's values, an array's items - not its keys).
function valueNames(v: QbValue, out: Set<number>): void {
    if (v instanceof Name) out.add(v.value);
    else if (Array.isArray(v)) for (const x of v) valueNames(x, out);
    else if (v instanceof Struct) for (const [, x] of v.entries) valueNames(x, out);
}
function bodyNames(body: readonly Tok[], out: Set<number>): void {
    for (const t of body) if (t.t === 0x16 && t.p.length === 4) out.add(t.p.readUInt32LE(0));
}

// The scripts the engine starts by name (engine_started_scripts.json, made from the decomp's src/ by
// tools/engine_started_scripts.ts): roots of what runs.
export const ENGINE_STARTED = path.join(import.meta.dirname, "engine_started_scripts.json");
function engineStarted(): Set<number> {
    const list = JSON.parse(fs.readFileSync(ENGINE_STARTED, "utf-8")) as { scripts: { name: string }[] };
    return new Set(
        list.scripts.map((s) =>
            s.name.startsWith("#") ? Number.parseInt(s.name.slice(1), 16) >>> 0 : checksum(s.name),
        ),
    );
}

/** Every .qb the overlay `overlay` installs in `game`, with the scopes it runs in. */
export function overlayFiles(
    game: string,
    overlay: string,
): { audited: Audited[]; levelDefs: Map<number, Set<string>>; notRun: number } {
    const readBytes = (rel: string): Buffer => fs.readFileSync(path.join(overlay, rel));
    const memo = new Map<string, ScriptFile>();
    const read = (rel: string): ScriptFile => {
        let f = memo.get(rel);
        if (f === undefined) {
            f = readFile(readBytes(rel), rel);
            // (a file's network variant is that file but for a few scripts and nodes: one copy kept of what they share)
            const own = isNetworkName(rel)
                ? lower.get(rel.toLowerCase().replace(/_network(?=\.[^/]*$)/, ""))
                : undefined;
            if (own !== undefined) shareAlike(f, read(own));
            memo.set(rel, f);
        }
        return f;
    };
    const all = walkQb(overlay);
    const lower = new Map(all.map((r) => [r.toLowerCase(), r]));
    // THUG2's own files by path (its start archive's; a level's archive's are added as its level is read): what the
    // overlay's edited copies are compared with - a use THUG2's own file makes the same way, of a name THUG2 defines
    // nowhere either, is THUG2's own statement (as per the original).
    const originals = new Map<string, ScriptFile>();
    // The start files: THUG2's archive, the overlay's file at a path in its place (front_end\ first), the overlay's
    // scripts\.
    const start = emptyDefined();
    const thug2Start = emptyDefined();
    const startFiles: ScriptFile[] = [];
    for (const [name, data] of prx.entries(installPath(game, "Data", "pre", "qb_scripts.prx"), (n) =>
        n.toLowerCase().endsWith(".qb"),
    )) {
        const key = gameKey(name);
        const original = readFile(data, `qb_scripts.prx:${name}`);
        originals.set(key, original);
        addDefined(thug2Start, original);
        if (lower.get(`front_end/${key}`) === undefined && lower.get(key) === undefined) addDefined(start, original);
    }
    for (const r of all) {
        if (!/^(front_end\/)?scripts\//i.test(r)) continue;
        const f = read(r);
        startFiles.push(f);
        addDefined(start, f);
    }
    // Anteara Mod's set over them, for its own files (anteara\ read first while it is on).
    const anteara = union(start);
    const antearaFiles = all.filter((r) => /^anteara\//i.test(r)).map(read);
    for (const f of antearaFiles) addDefined(anteara, f);

    // The careers' layers (levels.qb).
    const levelsFile = startFiles.find((f) => f.rel.toLowerCase() === "scripts/game/levels.qb");
    const careerIds = careers(game);
    const careerLent = new Map<string, Set<number>>(); // (the names the career's layers lend while it runs)
    const levelLent = new Map<string, Set<number>>(); // (its level layer's: free skate in its game's levels)
    const careerRun = new Map<string, Set<number>>(); // (the career's own scripts of levels.qb: `<id>_*`)
    const levelRun = new Map<string, Set<number>>(); // (those only its level layer lends: free skate's)
    if (levelsFile !== undefined) {
        for (const id of careerIds.keys()) {
            const lent = new Set<number>(hudNames(levelsFile, id));
            const installed = new Set<number>();
            for (const part of CAREER_LAYERS) {
                const l = layer(levelsFile, `${id}_${part}`);
                for (const n of l.names) lent.add(n);
                for (const n of l.scripts) installed.add(n);
            }
            careerLent.set(id, lent);
            const level = layer(levelsFile, `${id}_level_layer`);
            levelLent.set(id, level.names);
            const levelOnly = new Set([...level.scripts].filter((n) => !installed.has(n)));
            const own = new Set<number>();
            for (const k of levelsFile.scripts.keys())
                if ((levelsFile.names.get(k) ?? "").toLowerCase().startsWith(`${id}_`) && !levelOnly.has(k)) own.add(k);
            careerRun.set(id, own);
            levelRun.set(id, levelOnly);
        }
    }

    // (a career's own scripts of levels.qb run only when something names them: a layer, a HUD entry, another file, the
    // engine - a copy nothing names, a source script translated and installed under no name, never runs: not audited,
    // counted - notRun)
    const careerOwned = new Set<number>();
    for (const own of [...careerRun.values(), ...levelRun.values()]) for (const k of own) careerOwned.add(k);
    const named = engineStarted();
    for (const r of all) {
        const f = read(r);
        if (/^anteara\//i.test(r)) continue;
        for (const [k, body] of f.scripts) if (!(f === levelsFile && careerOwned.has(k))) bodyNames(body, named);
        for (const [, v] of f.globals) valueNames(v, named);
    }
    const reachedOwn = new Set<number>();
    const calleesOwned = new Set<number>(); // (round TPCALLEES: below)
    if (levelsFile !== undefined) {
        const engineSuffix = (k: number): boolean => {
            const text = (levelsFile.names.get(k) ?? "").toLowerCase();
            return [...careerIds.keys()].some((id) =>
                [`${id}_src_`, `${id}_set_`, `${id}_`].some(
                    (p) => text.startsWith(p) && named.has(checksum(text.slice(p.length))),
                ),
            );
        };
        const todo = [...careerOwned].filter((k) => named.has(k) || engineSuffix(k));
        while (todo.length) {
            const k = todo.pop()!;
            if (reachedOwn.has(k) || !careerOwned.has(k)) continue;
            reachedOwn.add(k);
            const more = new Set<number>();
            bodyNames(levelsFile.scripts.get(k) ?? [], more);
            for (const n of more) if (careerOwned.has(n)) todo.push(n);
        }
        for (const own of [...careerRun.values(), ...levelRun.values()])
            for (const k of [...own]) if (!reachedOwn.has(k)) own.delete(k);
        // (round TPCALLEES) and a script of levels.qb under no career's prefix that only a career's scripts name -
        // nothing else names it, the engine starts no script of its name: the callee a career's script brought under
        // its own name (THPS3's boardselect.qb LookAtBoard, which its front end's Player1MoveBack goes to) - runs where
        // its callers run, in their scope, with the names their layers lend (LookAtBoard's `Goto SkateShopDummyAI`,
        // the skater layer's)
        for (const own of [...careerRun.values(), ...levelRun.values()]) {
            const todo = [...own];
            while (todo.length) {
                const more = new Set<number>();
                bodyNames(levelsFile.scripts.get(todo.pop()!) ?? [], more);
                for (const n of more) {
                    if (own.has(n) || careerOwned.has(n) || named.has(n) || !levelsFile.scripts.has(n)) continue;
                    own.add(n);
                    calleesOwned.add(n);
                    todo.push(n);
                }
            }
        }
    }
    const notRun = [...careerOwned].filter((k) => !reachedOwn.has(k)).length;

    const out: Audited[] = [];
    const levelDefs = new Map<number, Set<string>>();
    const startFile = (f: ScriptFile, rest: Omit<Audited, "file" | "original" | "originalDefined">): Audited => ({
        file: f,
        ...rest,
        start: true,
        original: originals.get(gameKey(f.rel)),
        originalDefined: thug2Start,
    });
    // Start files: the game's scope; levels.qb's career scripts and globals (`<id>_*`) in their career's.
    for (const f of startFiles) {
        if (f !== levelsFile) {
            out.push(startFile(f, { game: "overlay", scope: "game", defined: start }));
            continue;
        }
        const owned = new Set([...careerOwned, ...calleesOwned]);
        for (const [id, own] of careerRun) {
            out.push({
                file: f,
                game: id,
                scope: `career ${id}`,
                defined: withNames(start, careerLent.get(id)!),
                only: own,
                start: true,
            });
        }
        for (const [id, only] of levelRun) {
            out.push({
                file: f,
                game: id,
                scope: "free skate",
                defined: withNames(start, levelLent.get(id)!),
                only,
                start: true,
            });
        }
        out.push(
            startFile(f, {
                game: "overlay",
                scope: "game",
                defined: start,
                only: new Set([...f.scripts.keys()].filter((k) => !owned.has(k))),
                noGlobals: true,
            }),
        );
        const globalsOf = (keep: (name: string) => boolean): ScriptFile => ({
            ...f,
            scripts: new Map(),
            globals: new Map([...f.globals].filter(([k]) => keep((f.names.get(k) ?? "").toLowerCase()))),
        });
        const ids = [...careerRun.keys()];
        for (const id of ids)
            out.push({
                file: globalsOf((n) => n.startsWith(`${id}_`)),
                game: id,
                scope: `career ${id}`,
                defined: withNames(start, careerLent.get(id)!),
                start: true,
            });
        out.push(
            startFile(
                globalsOf((n) => !ids.some((id) => n.startsWith(`${id}_`))),
                { game: "overlay", scope: "game", defined: start },
            ),
        );
    }
    // Anteara Mod's files: the uses its own changes make - a use the overlay's file of its path (else THUG2's) makes the
    // same way is that file's, audited there. Its levels.qb's career scripts with every career's lent names.
    const allLent = new Set<number>();
    for (const lent of [...careerLent.values(), ...levelLent.values()]) for (const n of lent) allLent.add(n);
    for (const f of antearaFiles) {
        const key = gameKey(f.rel);
        const same = startFiles.find((s) => gameKey(s.rel) === key) ?? originals.get(key);
        out.push({
            file: f,
            game: "anteara",
            scope: "anteara",
            defined: key === "scripts/game/levels.qb" ? withNames(anteara, allLent) : anteara,
            same,
            start: true,
            original: originals.get(key),
            originalDefined: thug2Start,
        });
    }

    // Levels: each level folder with its sky's (levels.json: the converted levels' games and skies).
    const games = new Map<string, string>(); // level / sky folder (lower) -> game
    const skyOf = new Map<string, string>(); // level folder -> its sky's
    for (const e of loadManifest(game)?.levels ?? []) {
        const g = (e.staging ?? "").toLowerCase().replace(/^thug2-decomp-/, "");
        if (!g) continue;
        // (the overlay's folder is the level's name; `folder` is the source game's)
        const folders = typeof e.level === "string" ? [e.level.toLowerCase()] : [];
        for (const l of folders) games.set(l, g);
        if (typeof e.sky === "string" && e.sky) {
            games.set(e.sky.toLowerCase(), g);
            for (const l of folders) skyOf.set(l, e.sky.toLowerCase());
        }
    }
    const byFolder = new Map<string, string[]>(); // level folder (lower) -> its .qb (overlay rel)
    for (const r of all) {
        const m = /^(?:front_end\/)?levels\/([^/]+)\//i.exec(r);
        if (m === null) continue;
        const folder = m[1]!.toLowerCase();
        if (!byFolder.has(folder)) byFolder.set(folder, []);
        byFolder.get(folder)!.push(r);
    }
    const withLevel = new Set([...skyOf].filter(([l]) => byFolder.has(l)).map(([, s]) => s));
    // The models each level's files name (model="<folder>\<name>.mdl"): a model's .qb is loaded with it.
    const models = all.filter((r) => /^models\//i.test(r));
    const modelKey = (r: string): string =>
        gameKey(r)
            .replace(/^models\//, "")
            .replace(/\.qb$/, ".mdl")
            .replaceAll("/", "\\");
    const modelScopes = new Map<string, Audited[]>(); // model rel -> the scopes of the levels naming it
    for (const [folder, rels] of byFolder) {
        if (withLevel.has(folder)) continue; // (read with its level)
        const sky = skyOf.get(folder);
        const own = [...rels, ...(sky !== undefined ? (byFolder.get(sky) ?? []) : [])];
        const files = own.map(read);
        const careerFiles = files.filter((f) => /_career\.qb$/i.test(f.rel));
        const anyMode = files.filter((f) => !careerFiles.includes(f));
        const levelFiles = filesOfView(anyMode, (f) => f.rel, false);
        const netFiles = filesOfView(anyMode, (f) => f.rel, true);
        const level = emptyDefined();
        for (const f of levelFiles) addDefined(level, f);
        const mark = (f: ScriptFile): void => {
            for (const k of f.scripts.keys()) {
                if (!levelDefs.has(k)) levelDefs.set(k, new Set());
                levelDefs.get(k)!.add(folder);
            }
        };
        for (const f of files) mark(f);
        // (the models its files name: their files are loaded with it)
        const named = new Set<string>();
        for (const r of own) for (const s of strings(readBytes(r))) named.add(s);
        const levelModels = models.filter((m) => named.has(modelKey(m)));
        for (const m of levelModels) addDefined(level, read(m));
        // (a THUG2 level's own archive: its files the overlay hasn't, and THUG2's own copies of those it has)
        const archive = installPath(game, "Data", "pre", `${folder}_scripts.prx`);
        const thug2Level = fs.existsSync(archive) || fs.existsSync(`${archive}.files.json`);
        const thug2Defined = union(thug2Start);
        const plain = (f: ScriptFile): string => gameKey(f.rel).replace(/_network(?=\.[^/]*$)/, "");
        const network = emptyDefined(); // (what a network game's level files define)
        for (const f of netFiles) addDefined(network, f);
        for (const m of levelModels) addDefined(network, read(m));
        const networkNames = new Set(netFiles.map(plain));
        if (thug2Level) {
            const ownNames = new Set(own.map(gameKey));
            for (const [name, data] of prx.entries(archive, (n) => n.toLowerCase().endsWith(".qb"))) {
                const original = readFile(data, `${folder}_scripts.prx:${name}`);
                originals.set(gameKey(name), original);
                addDefined(thug2Defined, original);
                if (!networkNames.has(gameKey(name))) addDefined(network, original);
                if (!ownNames.has(gameKey(name))) {
                    addDefined(level, original);
                    mark(original);
                }
            }
        }
        const g = games.get(folder) ?? (thug2Level ? "thug2" : "overlay");
        const scopes: Audited[] = [];
        const free = withNames(union(start, level), levelLent.get(g) ?? []);
        const original = (f: ScriptFile): Pick<Audited, "original" | "originalDefined"> =>
            thug2Level ? { original: originals.get(gameKey(f.rel)), originalDefined: thug2Defined } : {};
        for (const f of levelFiles)
            scopes.push({ file: f, game: g, scope: "free skate", defined: free, ...original(f) });
        const variants = netFiles.filter((f) => !levelFiles.includes(f));
        if (variants.length) {
            // (without its game's level layer: the engine places none in a network game - career_moves.cpp
            // place_level_layer)
            const net = union(start, network);
            for (const f of variants) {
                const own = levelFiles.find((o) => networkName(o.rel).toLowerCase() === f.rel.toLowerCase());
                const of = thug2Level ? { original: originals.get(plain(f)), originalDefined: thug2Defined } : {};
                scopes.push({ file: f, game: g, scope: "network games", defined: net, same: own, ...of });
            }
        }
        let career: Defined | null = null;
        if (careerFiles.length && careerIds.get(g)?.has(folder)) {
            const c = union(start, level);
            for (const f of careerFiles) addDefined(c, f);
            career = withNames(c, careerLent.get(g) ?? []);
            for (const f of [...levelFiles, ...careerFiles])
                scopes.push({ file: f, game: g, scope: `career ${g}`, defined: career });
        } else
            for (const f of careerFiles)
                scopes.push({ file: f, game: g, scope: "career (none converted)", defined: free });
        out.push(...scopes);
        for (const m of levelModels) {
            const f = read(m);
            const list = modelScopes.get(m) ?? [];
            list.push({ file: f, game: g, scope: `free skate (${folder})`, defined: free });
            if (career !== null) list.push({ file: f, game: g, scope: `career ${g} (${folder})`, defined: career });
            modelScopes.set(m, list);
        }
    }
    // Model files: in each scope of the levels naming them; one no level names, with the start files.
    for (const m of models) {
        const scopes = modelScopes.get(m);
        if (scopes !== undefined) out.push(...scopes);
        else {
            const f = read(m);
            out.push({ file: f, game: "overlay", scope: "model no level names", defined: addTo(start, f) });
        }
    }
    // (THUG2's levels the overlay has no folder of: their archives' scripts are level files too)
    for (const archive of archivesIn(installPath(game, "Data", "pre"), ".prx")) {
        const m = /^(.+)_scripts\.prx$/i.exec(archive);
        if (m === null || byFolder.has(m[1]!.toLowerCase())) continue;
        for (const [name, data] of prx.entries(installPath(game, "Data", "pre", archive), (n) =>
            n.toLowerCase().endsWith(".qb"),
        ))
            for (const k of readFile(data, name).scripts.keys()) {
                if (!levelDefs.has(k)) levelDefs.set(k, new Set());
                levelDefs.get(k)!.add(m[1]!.toLowerCase());
            }
    }
    return { audited: out, levelDefs, notRun };
}

function addTo(base: Defined, f: ScriptFile): Defined {
    const out = union(base);
    addDefined(out, f);
    return out;
}

// --- the gate ----------------------------------------------------------------------------------------------------------

export interface AllowEntry {
    game: string;
    name: string;
    max: number;
    why: string;
}

export const ALLOW_FILE = path.join(import.meta.dirname, "undefined_heads_allow.json");

export function readAllow(file: string = ALLOW_FILE): AllowEntry[] {
    return JSON.parse(fs.readFileSync(file, "utf-8")) as AllowEntry[];
}

export function gate(findings: readonly Finding[], allow: readonly AllowEntry[]): string[] {
    const problems: string[] = [];
    const counts = new Map<string, Finding[]>();
    for (const f of findings) {
        if (f.levels !== undefined) continue;
        const key = `${f.game.toLowerCase()} ${f.name.toLowerCase()}`;
        if (!counts.has(key)) counts.set(key, []);
        counts.get(key)!.push(f);
    }
    const listed = new Map<string, AllowEntry>();
    for (const a of allow) {
        const key = `${a.game.toLowerCase()} ${a.name.toLowerCase()}`;
        if (listed.has(key)) problems.push(`allow-list: ${a.game} ${a.name} listed twice`);
        listed.set(key, a);
        if (!a.why.trim()) problems.push(`allow-list: ${a.game} ${a.name} has no reason`);
    }
    for (const [key, found] of [...counts].sort(([a], [b]) => (a < b ? -1 : 1))) {
        const entry = listed.get(key);
        if (entry === undefined || found.length > entry.max)
            for (const f of found)
                problems.push(
                    `${findingText(f)}${entry ? ` - ${found.length} of ${key}, ${entry.max} allowed` : " - not in the allow-list"}`,
                );
    }
    for (const [key, entry] of listed) {
        const n = counts.get(key)?.length ?? 0;
        if (n < entry.max) problems.push(`allow-list: ${key} allows ${entry.max}, ${n} found - lower the entry`);
    }
    return problems;
}

/** The overlay `overlay` (made or in use) of `game` audited. */
export function auditOverlay(game: string, overlay: string, commands: Commands = readCommands()): Finding[] {
    return auditOverlayFull(game, overlay, commands).findings;
}
// (with the count of the career copies in levels.qb nothing names - never run, not audited)
export function auditOverlayFull(
    game: string,
    overlay: string,
    commands: Commands = readCommands(),
): { findings: Finding[]; notRun: number } {
    const { audited, levelDefs, notRun } = overlayFiles(game, overlay);
    return { findings: audit(audited, commands, levelDefs), notRun };
}

// make_menu_level's line: the undefined names, the start files' calls of names only level files define (listed by
// --list, not gated) and the problems.
export function undefinedSummary(findings: readonly Finding[], problems: readonly string[], notRun?: number): string {
    const scoped = findings.filter((f) => f.levels !== undefined).length;
    const unrun = notRun === undefined ? "" : `, ${notRun} career script copies nothing names (not run)`;
    return `undefined names: ${findings.length - scoped} (+${scoped} start-file calls of level-defined names${unrun}), ${problems.length} problem(s)`;
}

export function main(argv: string[] = process.argv.slice(2)): number {
    const { values } = parseCli("undefined_heads.ts --game <game folder> [--overlay <folder>] [--list] [--json]", {
        args: argv,
        options: {
            game: { type: "string" },
            overlay: { type: "string" },
            list: { type: "boolean", default: false },
            json: { type: "boolean", default: false },
        },
    });
    if (!values.game) exitWith("give --game <game folder>");
    const overlay = values.overlay ?? path.join(values.game, "thug2-decomp-data");
    const { findings, notRun } = auditOverlayFull(values.game, overlay);
    if (values.json) {
        print(JSON.stringify(findings, null, 1));
        return 0;
    }
    if (values.list) for (const f of findings) print(findingText(f));
    const problems = gate(findings, readAllow());
    for (const p of problems) print(`ERROR - undefined name: ${p}`);
    print(undefinedSummary(findings, problems, notRun));
    return problems.length ? 1 : 0;
}

if (isMain(import.meta.url)) await runMain(() => main());
