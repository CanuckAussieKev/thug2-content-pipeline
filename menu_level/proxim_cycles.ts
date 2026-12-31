// NOT ORIGINAL - (round SCHCRASH) the proximity nodes whose scripts switch each other off without end.
//
// THUG2's engine runs a ProximNode's script synchronously on the way out whenever the node is switched off - by a Kill
// of it (`Kill name=<node>` or a `prefix=` its name starts with), and once as it is made, for every skater
// (src/engine/objects/proximity.cpp change_live / nearby_zone_add_node). A node that is still live while its way-out
// script runs: so a node whose script - or a script it calls - Kills a node whose script Kills ... the first again is an
// endless recursion, a stack overflow as its level loads. College's TRG_Clock_SoundsKillerScript (THPS4) kills
// `prefix=TRG_Clock_Sounds`, its own node among them (round SCHCRASH: the game's crash in THPS4's career and free skate).
//
// A node with the ProximAlwaysLive flag - THPS3's and THPS4's lifecycle (proximity.h always_live, written by their
// converters) - is never switched by a Kill and runs nothing as it's made: no edge leaves or enters it. Every other
// ProximNode (THUG1's, THUG2's own, any converter's without the flag) is a vertex; an edge goes from a node to each node
// its script's closure (the scripts it calls in its level's files) Kills. A cycle is reported.
//
//   node tools/pipeline/run.ts menu_level/proxim_cycles.ts --game <game folder> [--json]
//
// Reads every converted level of the game (thug2-decomp-<id>\levels\<level>\*.qb and the overlay's
// thug2-decomp-data\levels - packed or unpacked: an unpack keeps every .qb beside its .ts). Exit 1 if a level has a cycle.
// make_menu_level runs it on the game it makes the overlay for (checkGame) and stops on a cycle.

import * as fs from "node:fs";
import * as path from "node:path";
import { filesOfView, isNetworkName } from "thug2-level-converter-core/level_port/mode_layers.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { exitWith, isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { installPath } from "../install_path.ts";

export const ALWAYS_LIVE = "ProximAlwaysLive";

const NAME = 0x16;
const KEY = 0x07; // (`name =`)
const STRINGS = new Set([0x1b, 0x1c]);
const LINE_ENDS = new Set([0x01, 0x02]);

export interface ProximNode {
    name: number;
    script: number | null;
    alwaysLive: boolean;
}

export interface LevelCycles {
    level: string; // its folder, relative to the game
    proximNodes: number; // with THUG2's lifecycle (the graph's vertices)
    alwaysLive: number; // with ProximAlwaysLive
    edges: number;
    cycles: string[][]; // each: the nodes in order, the first again at the end
    unreadable?: string; // (a level whose files the readers can't take: not checked)
}

// A node's field, the included structures' (a flag naming a global structure) too.
function field(node: Struct, key: string, globals: ReadonlyMap<number, QbValue>): QbValue | undefined {
    const own = node.get(key);
    if (own !== undefined) return own;
    for (const [k, v] of node.entries) {
        if (k !== null || !(v instanceof Name)) continue;
        const included = globals.get(v.value);
        if (included instanceof Struct) {
            const found = included.get(key);
            if (found !== undefined) return found;
        }
    }
    return undefined;
}

function hasFlag(node: Struct, flag: string, globals: ReadonlyMap<number, QbValue>): boolean {
    if (node.hasFlag(flag)) return true;
    for (const [k, v] of node.entries) {
        if (k !== null || !(v instanceof Name)) continue;
        const included = globals.get(v.value);
        if (included instanceof Struct && included.hasFlag(flag)) return true;
    }
    return false;
}

/** The ProximNodes of a level's node arrays (its globals named *_NodeArray). */
export function proximNodes(globals: ReadonlyMap<number, QbValue>, names: ReadonlyMap<number, string>): ProximNode[] {
    const proxim = qb.checksum("ProximNode");
    const out: ProximNode[] = [];
    for (const [k, v] of globals) {
        if (!(names.get(k) ?? "").toLowerCase().endsWith("_nodearray") || !Array.isArray(v)) continue;
        for (const node of v) {
            if (!(node instanceof Struct)) continue;
            const cls = field(node, "Class", globals);
            const name = node.get("Name");
            if (!(cls instanceof Name) || cls.value !== proxim || !(name instanceof Name)) continue;
            const script = field(node, "TriggerScript", globals);
            out.push({
                name: name.value,
                script: script instanceof Name ? script.value : null,
                alwaysLive: hasFlag(node, ALWAYS_LIVE, globals),
            });
        }
    }
    return out;
}

/** What each `Kill` of a body names: `name=` (exact) or `prefix=` (a node name's start, lower case). */
export function kills(
    body: readonly scriptPort.Tok[],
    names: ReadonlyMap<number, string>,
): { names: number[]; prefixes: string[] } {
    const kill = qb.checksum("Kill");
    const nameKey = qb.checksum("name");
    const prefixKey = qb.checksum("prefix");
    const out = { names: [] as number[], prefixes: [] as string[] };
    for (let k = 0; k < body.length; k++) {
        if (body[k]!.name() !== kill || body[k + 1]?.t === KEY) continue;
        for (let j = k + 1; j + 2 < body.length && !LINE_ENDS.has(body[j]!.t); j++) {
            const which = body[j]!.name();
            if (body[j + 1]!.t !== KEY || (which !== nameKey && which !== prefixKey)) continue;
            const value = body[j + 2]!;
            const text = STRINGS.has(value.t)
                ? value.p.toString("latin1").replace(/\0+$/, "")
                : value.t === NAME
                  ? names.get(value.name()!)
                  : undefined;
            if (which === nameKey && value.t === NAME) out.names.push(value.name()!);
            else if (which === nameKey && text !== undefined) out.names.push(qb.checksum(text));
            else if (which === prefixKey && text !== undefined) out.prefixes.push(text.toLowerCase());
        }
    }
    return out;
}

// Every script a script reaches through the calls its body makes (the level's scripts only).
function closure(start: number, scripts: ReadonlyMap<number, readonly scriptPort.Tok[]>): number[] {
    const seen = new Set<number>([start]);
    const todo = [start];
    while (todo.length) {
        const body = scripts.get(todo.pop()!);
        if (body === undefined) continue;
        body.forEach((t, k) => {
            if (t.t !== NAME || body[k + 1]?.t === KEY) return;
            const n = t.name()!;
            if (scripts.has(n) && !seen.has(n)) {
                seen.add(n);
                todo.push(n);
            }
        });
    }
    return [...seen];
}

/** A level's cycles: its files' scripts (the first file's definition of a name wins - a career's file first). */
export function levelCycles(level: string, files: readonly { label: string; data: Uint8Array }[]): LevelCycles {
    const names = new Map<number, string>();
    const scripts = new Map<number, readonly scriptPort.Tok[]>();
    const globals = new Map<number, QbValue>();
    for (const f of files) {
        const source = new scriptPort.Source(f.data, f.label, true);
        for (const [k, v] of source.names) if (!names.has(k)) names.set(k, v);
        for (const [k, v] of source.scripts) if (!scripts.has(k)) scripts.set(k, v);
        const q = new qb.QbFile(f.data, f.label, true);
        for (const [k, v] of q.names) if (!names.has(k)) names.set(k, v);
        for (const [k, v] of q.globals) if (!globals.has(k.value)) globals.set(k.value, v);
    }
    // (a node of a career's copy replaces the free skate's of its name)
    const byName = new Map<number, ProximNode>();
    for (const n of proximNodes(globals, names)) if (!byName.has(n.name)) byName.set(n.name, n);
    const vertices = [...byName.values()].filter((n) => !n.alwaysLive);
    const text = (n: number): string => names.get(n) ?? `#${n.toString(16).padStart(8, "0")}`;
    const edges = new Map<number, number[]>();
    let count = 0;
    for (const v of vertices) {
        const to = new Set<number>();
        if (v.script !== null)
            for (const s of closure(v.script, scripts)) {
                const k = kills(scripts.get(s) ?? [], names);
                for (const m of vertices) {
                    const lower = text(m.name).toLowerCase();
                    if (k.names.includes(m.name) || k.prefixes.some((p) => lower.startsWith(p))) to.add(m.name);
                }
            }
        edges.set(
            v.name,
            [...to].sort((a, b) => a - b),
        );
        count += to.size;
    }
    return {
        level,
        proximNodes: vertices.length,
        alwaysLive: byName.size - vertices.length,
        edges: count,
        cycles: findCycles(edges).map((c) => c.map(text)),
    };
}

/** The graph's cycles: one per strongly connected part that loops (a self-edge, or two or more nodes), in order. */
export function findCycles(edges: ReadonlyMap<number, readonly number[]>): number[][] {
    // (Tarjan's strongly connected components; each looping one reported by a walk round it)
    let index = 0;
    const at = new Map<number, number>();
    const low = new Map<number, number>();
    const stack: number[] = [];
    const on = new Set<number>();
    const parts: number[][] = [];
    const visit = (v: number): void => {
        at.set(v, index);
        low.set(v, index++);
        stack.push(v);
        on.add(v);
        for (const w of edges.get(v) ?? []) {
            if (!at.has(w)) {
                visit(w);
                low.set(v, Math.min(low.get(v)!, low.get(w)!));
            } else if (on.has(w)) low.set(v, Math.min(low.get(v)!, at.get(w)!));
        }
        if (low.get(v) === at.get(v)) {
            const part: number[] = [];
            let w: number;
            do {
                w = stack.pop()!;
                on.delete(w);
                part.push(w);
            } while (w !== v);
            parts.push(part);
        }
    };
    for (const v of [...edges.keys()].sort((a, b) => a - b)) if (!at.has(v)) visit(v);
    const cycles: number[][] = [];
    for (const part of parts) {
        const inPart = new Set(part);
        const first = Math.min(...part);
        if (part.length === 1 && !(edges.get(first) ?? []).includes(first)) continue;
        // a walk from the part's first node back to it, inside the part (breadth first: the shortest)
        if ((edges.get(first) ?? []).includes(first)) {
            cycles.push([first, first]);
            continue;
        }
        const back = new Map<number, number>();
        const queue = [first];
        let found = false;
        while (!found && queue.length) {
            const v = queue.shift()!;
            for (const w of edges.get(v) ?? []) {
                if (!inPart.has(w) || back.has(w)) continue;
                back.set(w, v);
                if ((edges.get(w) ?? []).includes(first)) {
                    found = true;
                    const walk = [w];
                    while (walk[0] !== first) walk.unshift(back.get(walk[0]!)!);
                    cycles.push([...walk, first]);
                    break;
                }
                queue.push(w);
            }
        }
    }
    return cycles;
}

// A game's folder its .qb are read from: the folder itself, packed or unpacked (an unpack keeps every .qb beside its .ts).
function qbRoot(game: string): string {
    return game;
}

/**
 * Every converted level of a game (each thug2-decomp-<id>\levels and the overlay's), checked. `staged`: an overlay being
 * made beside the one in use (make_menu_level's staging folder) - read in place of the overlay folder of the same name.
 */
// (kept: a level's finding as levelCycles makes it, by its files - round OVERLAYADD: make_menu_level's memo)
export function checkGame(
    game: string,
    staged?: { overlay: string; folder: string },
    kept: (label: string, files: readonly string[], find: () => LevelCycles) => LevelCycles = (_l, _f, find) => find(),
): LevelCycles[] {
    const root = qbRoot(game);
    const out: LevelCycles[] = [];
    if (!fs.existsSync(root)) return out;
    for (const folder of fs
        .readdirSync(root)
        .filter((f) => f.startsWith("thug2-decomp-"))
        .sort()) {
        const here = path.join(root, folder);
        const levels =
            staged && path.resolve(here).toLowerCase() === path.resolve(staged.overlay).toLowerCase()
                ? installPath(staged.folder, "levels")
                : installPath(root, folder, "levels");
        if (!fs.existsSync(levels) || !fs.statSync(levels).isDirectory()) continue;
        for (const level of fs.readdirSync(levels).sort()) {
            const dir = path.join(levels, level);
            if (!fs.statSync(dir).isDirectory()) continue;
            const all = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".qb"));
            // (what a network game reads apart from every other mode's: core mode_layers.ts)
            for (const network of all.some(isNetworkName) ? [false, true] : [false]) {
                const qbs = filesOfView(all, (f) => f, network);
                if (!qbs.length) continue;
                // (the career's file first: its copies replace the free skate's nodes and scripts)
                qbs.sort(
                    (a, b) =>
                        Number(!a.toLowerCase().includes("_career")) - Number(!b.toLowerCase().includes("_career")) ||
                        a.localeCompare(b),
                );
                const label = `${folder}/levels/${level}${network ? " (network games)" : ""}`;
                out.push(
                    kept(
                        label,
                        qbs.map((f) => path.join(dir, f)),
                        () => {
                            const files = qbs.map((f) => ({ label: f, data: fs.readFileSync(path.join(dir, f)) }));
                            try {
                                return levelCycles(label, files);
                            } catch (e) {
                                return {
                                    level: label,
                                    proximNodes: 0,
                                    alwaysLive: 0,
                                    edges: 0,
                                    cycles: [],
                                    unreadable: (e as Error).message,
                                };
                            }
                        },
                    ),
                );
            }
        }
    }
    return out;
}

/** A report's lines: each level with nodes, its cycles, the totals. */
export function reportLines(levels: readonly LevelCycles[]): string[] {
    const lines: string[] = [];
    for (const l of levels) {
        if (l.unreadable !== undefined) {
            lines.push(`proximity cycles: ${l.level} - not checked, unreadable: ${l.unreadable}`);
            continue;
        }
        if (!l.proximNodes && !l.alwaysLive) continue;
        lines.push(
            `proximity cycles: ${l.level} - ${l.proximNodes} nodes with THUG2's lifecycle (${l.edges} kills of one by another's script), ${l.alwaysLive} ProximAlwaysLive; ${l.cycles.length ? `CYCLES: ${l.cycles.map((c) => c.join(" -> ")).join("; ")}` : "no cycle"}`,
        );
    }
    const sum = (f: (l: LevelCycles) => number): number => levels.reduce((a, l) => a + f(l), 0);
    lines.push(
        `proximity cycles: ${levels.length} levels, ${sum((l) => l.proximNodes)} nodes with THUG2's lifecycle, ${sum((l) => l.alwaysLive)} ProximAlwaysLive, ${sum((l) => l.cycles.length)} cycles`,
    );
    return lines;
}

export function main(argv: string[] = process.argv.slice(2)): number {
    const { values } = parseCli("proxim_cycles.ts --game <folder> [--json]", {
        args: argv,
        options: { game: { type: "string" }, json: { type: "boolean", default: false } },
    });
    if (values.game === undefined) exitWith("proxim_cycles.ts: --game is required");
    const levels = checkGame(values.game);
    if (values.json) print(JSON.stringify(levels, null, 2));
    else for (const line of reportLines(levels)) print(line);
    return levels.some((l) => l.cycles.length) ? 1 : 0;
}

if (isMain(import.meta.url)) await runMain(() => main());
