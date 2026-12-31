// NOT ORIGINAL - THUG2's own levels as the game reads them outside and inside a network game (round NETSCOPE: THUGPRO's
// changes, TP-42, in network games only - thugpro_apply.ts "The two views"), counted:
//   own      each file the overlay has under its own name against THUG2's: the nodes, scripts and collision that differ.
//            What may: the kill zones' trigger scripts (outside story and classic mode), the setup wrapper, and - in an
//            overlay make_menu_level made - the no-proximity-hiding pass (nohide.ts);
//   network  each file as a network game reads it (its network variant first) against another folder's (`--network`: an
//            overlay made before a change).
//
//   node tools/pipeline/thug2_levels/view_audit.ts <folder> [--game <folder>] [--network <folder>]

import * as fs from "node:fs";
import * as path from "node:path";
import { scriptBytes, topGlobals } from "thug2-level-converter-core/level_port/career_source.ts";
import { isNetworkName, networkFile } from "thug2-level-converter-core/level_port/mode_layers.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { findCaseless, resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { Archives, DEFAULT_GAME, LEVELS } from "./sources.ts";

export interface FileDifference {
    nodes: { name: string; kinds: string[] }[]; // nodes that differ, by place in the array (one has no other: "added")
    scripts: string[]; // scripts that differ or only one side has
    bytes: boolean; // a file that is no script: other bytes
}

// The keys (and flags) of a node that two versions of it have different. (THUG2's nodes name the structures of keys they
// share - ncomp_...: read as those keys, an edited node has them written out.)
function nodeKeys(
    [a, b]: readonly [Struct, Struct],
    shared: readonly [ReadonlyMap<number, QbValue>, ReadonlyMap<number, QbValue>],
    names: ReadonlyMap<number, string>,
): string[] {
    const read = (s: Struct, globals: ReadonlyMap<number, QbValue>, into = new Map<string, string>()): typeof into => {
        for (const [k, v] of s.entries) {
            const part = k === null && v instanceof Name ? globals.get(v.value) : undefined;
            if (part instanceof Struct) read(part, globals, into);
            else if (k === null) into.set(`flag ${qb.toNs(v, names)}`, "");
            else into.set(qb.nameText(k.value, names), qb.toNs(v, names));
        }
        return into;
    };
    const [x, y] = [read(a, shared[0]), read(b, shared[1])];
    return [...new Set([...x.keys(), ...y.keys()])].filter((k) => x.get(k) !== y.get(k));
}

// Two versions of a level's file compared: a .qb by its nodes and scripts, any other by its bytes.
export function compareFiles(a: Buffer, b: Buffer, rel: string): FileDifference {
    const out: FileDifference = { nodes: [], scripts: [], bytes: false };
    if (!/\.qb$/i.test(rel)) {
        out.bytes = !a.equals(b);
        return out;
    }
    if (a.equals(b)) return out;
    const [x, y] = [a, b].map((d) => new qb.QbFile(d, rel, true));
    const names = new Map([...x!.names, ...y!.names]);
    const [p, q] = [scriptBytes(a), scriptBytes(b)];
    for (const k of new Set([...p.keys(), ...q.keys()])) {
        const [s, t] = [p.get(k), q.get(k)];
        if (s === undefined || t === undefined || !s.equals(t)) out.scripts.push(qb.nameText(k, names));
    }
    const array = qb.checksum(`${path.posix.basename(rel.replaceAll("\\", "/")).split(".")[0]}_NodeArray`);
    const [m, n] = [x!, y!].map((f) => {
        const v = topGlobals(f).get(array);
        return Array.isArray(v) ? v : [];
    });
    for (let i = 0; i < Math.max(m!.length, n!.length); i++) {
        const [s, t] = [m![i], n![i]];
        const named = [s, t]
            .map((v) => (v instanceof Struct ? v.get("Name") : undefined))
            .find((v) => v instanceof Name);
        const name = named instanceof Name ? qb.nameText(named.value, names) : `node ${i}`;
        if (!(s instanceof Struct) || !(t instanceof Struct)) out.nodes.push({ name, kinds: ["added"] });
        else {
            const kinds = nodeKeys([s, t], [topGlobals(x!), topGlobals(y!)], names);
            if (kinds.length) out.nodes.push({ name, kinds });
        }
    }
    return out;
}

// The level files under `folder`, as levels/<L>/<file> (the names every mode asks for: no variant's).
function levelFiles(folder: string, L: string): string[] {
    const dir = findCaseless(folder, "levels", L);
    if (dir === null) return [];
    const names = fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f)).isFile());
    const own = names.map((f) => f.replace(/_network(?=\.[^.]|$)/i, ""));
    return [...new Set(own)].sort().map((f) => `levels/${path.basename(dir)}/${f}`);
}

const line = (L: string, rel: string, d: FileDifference): string[] => {
    if (!d.nodes.length && !d.scripts.length && !d.bytes) return [];
    const kinds = new Map<string, number>();
    for (const n of d.nodes) for (const k of n.kinds) kinds.set(k, (kinds.get(k) ?? 0) + 1);
    return [
        `${L}\t${path.posix.basename(rel)}\t${d.bytes ? "other bytes" : `${d.nodes.length} nodes (${[...kinds].map(([k, c]) => `${k} ${c}`).join(", ")}), ${d.scripts.length} scripts: ${d.scripts.join(", ")}`}`,
    ];
};

export function auditViews(folder: string, game: Archives, network: string | null): string[] {
    const out: string[] = [];
    for (const L of LEVELS) {
        for (const rel of levelFiles(folder, L)) {
            const file = path.join(folder, rel);
            const vanilla = game.read(rel.replaceAll("/", "\\"));
            if (fs.existsSync(file) && !isNetworkName(rel)) {
                const own = fs.readFileSync(file);
                out.push(
                    ...(vanilla === null
                        ? [`own\t${L}\t${rel}\tnot THUG2's`]
                        : line(L, rel, compareFiles(vanilla, own, rel)).map((l) => `own\t${l}`)),
                );
            }
        }
        if (network === null) continue;
        for (const rel of new Set([...levelFiles(folder, L), ...levelFiles(network, L)])) {
            const read = (root: string): Buffer | null => {
                const f = networkFile(root, rel);
                return f === null ? game.read(rel.replaceAll("/", "\\")) : fs.readFileSync(f);
            };
            const [a, b] = [read(network), read(folder)];
            if (a === null || b === null) out.push(`network\t${L}\t${rel}\tonly one side has it`);
            else {
                const d = compareFiles(a, b, rel);
                out.push(...line(L, rel, d).map((l) => `network\t${l}`));
                for (const n of d.nodes) out.push(`network\t    ${n.name}: ${n.kinds.join(", ")}`);
            }
        }
    }
    return out;
}

function main(): number {
    const { values, positionals } = parseCli("view_audit.ts <folder> [--game <folder>] [--network <folder>]", {
        allowPositionals: true,
        options: { game: { type: "string", default: DEFAULT_GAME }, network: { type: "string" } },
    });
    const pre = findCaseless(resolveInstall(values.game!, "thug2"), "Data", "pre")!;
    for (const l of auditViews(positionals[0] ?? ".", new Archives(pre), values.network ?? null)) print(l);
    return 0;
}

if (isMain(import.meta.url)) await runMain(main);
