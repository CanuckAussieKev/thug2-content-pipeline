// NOT ORIGINAL - (round OVERLAYADD) two data overlays compared file by file: the names (as written) and the bytes. What
// proves a run with kept results (overlay_build.ts) and the level editor's add make the overlay a run from nothing
// makes.
//
//   node tools/pipeline/menu_level/overlay_diff.ts <overlay A> <overlay B> [--ignore <relative name>]...
//
// Prints each file only one has and each file whose bytes differ, then a count; exit 1 when there is any.

import * as fs from "node:fs";
import * as path from "node:path";
import { isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { treeFiles } from "./overlay_build.ts";

export interface TreeDiff {
    onlyA: string[];
    onlyB: string[];
    differ: string[];
    same: number;
}

// Two files' bytes alike (read in pieces: level files are large).
function sameBytes(a: string, b: string): boolean {
    const sa = fs.statSync(a);
    const sb = fs.statSync(b);
    if (sa.size !== sb.size) return false;
    if (sa.ino === sb.ino && sa.dev === sb.dev && sa.ino !== 0) return true; // (one file, linked)
    const fa = fs.openSync(a, "r");
    const fb = fs.openSync(b, "r");
    try {
        const ba = Buffer.alloc(1 << 20);
        const bb = Buffer.alloc(1 << 20);
        for (let at = 0; at < sa.size; ) {
            const n = fs.readSync(fa, ba, 0, ba.length, at);
            fs.readSync(fb, bb, 0, n, at);
            if (ba.compare(bb, 0, n, 0, n) !== 0) return false;
            at += n;
            if (n === 0) break;
        }
        return true;
    } finally {
        fs.closeSync(fa);
        fs.closeSync(fb);
    }
}

export function diffTrees(a: string, b: string, ignore: ReadonlySet<string> = new Set()): TreeDiff {
    const filesA = treeFiles(a).filter((f) => !ignore.has(f));
    const filesB = treeFiles(b).filter((f) => !ignore.has(f));
    const inB = new Set(filesB);
    const inA = new Set(filesA);
    const out: TreeDiff = { onlyA: [], onlyB: filesB.filter((f) => !inA.has(f)), differ: [], same: 0 };
    for (const f of filesA) {
        if (!inB.has(f)) out.onlyA.push(f);
        else if (sameBytes(path.join(a, ...f.split("/")), path.join(b, ...f.split("/")))) out.same += 1;
        else out.differ.push(f);
    }
    return out;
}

const USAGE = "usage: overlay_diff.ts <overlay A> <overlay B> [--ignore <relative name>]...";

function main(): number {
    const { values, positionals } = parseCli(USAGE, {
        allowPositionals: true,
        options: { ignore: { type: "string", multiple: true } },
    });
    const [a, b] = positionals;
    if (!a || !b) {
        print(USAGE);
        return 2;
    }
    const d = diffTrees(a, b, new Set(values.ignore ?? []));
    for (const f of d.onlyA) print(`only in A: ${f}`);
    for (const f of d.onlyB) print(`only in B: ${f}`);
    for (const f of d.differ) print(`differ: ${f}`);
    print(`${d.same} the same, ${d.differ.length} differ, ${d.onlyA.length} only in A, ${d.onlyB.length} only in B`);
    return d.onlyA.length + d.onlyB.length + d.differ.length === 0 ? 0 : 1;
}

if (isMain(import.meta.url)) await runMain(() => main());
