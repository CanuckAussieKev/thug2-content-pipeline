// Every path into a game install (THUG2, THUGPRO, the source games) is found without regard to case - core's
// findCaseless / findPath (installPath) -, never path.join / path.resolve with a folder name spelled in one case: an
// install copied from a CD or another system has "data", "DATA" or "Data", and Linux and macOS tell them apart (round
// BATCH18: THPS4's writeSounds' "Data" failed CI on ubuntu-latest). Paths under a folder the pipeline or a converter
// makes (an overlay, a prop pack, a staging) keep path.join: we chose their spelling.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// The folder names of the games' installs (their Data folder and what is in it).
const INSTALL_FOLDERS = new Set([
    "data",
    "pre",
    "scripts",
    "models",
    "anims",
    "levels",
    "sounds",
    "streams",
    "music",
    "movies",
    "skeletons",
    "textures",
    "images",
    "wav",
    "game",
    "skater",
    "skater_m",
    "skater_f",
    "fonts",
    "videos",
]);

// A path.join into a folder of ours (written by the converter) - not an install: its first argument is one of our
// output folders or a relative path, or it names our staging folder.
// (the pipeline: the overlay and prop-pack folders it makes, a converter's staging, the pipeline's own files; `live`:
// the overlay in use - make_menu_level's, round OVERLAYADD)
const OUR_ROOTS =
    /^(out|staging|target|ours|converted|overlay|overlayDir|props|folder|live|c\.live|PIPELINE|positionals\[1\]|path\.dirname\(folder\))$|^["'`]|^needDecomp\(/;
const OUR_FOLDERS = /\b(STAGING|staging|PROPS_FOLDER|OVERLAY)\b|"thug2-decomp-/;

const here = path.dirname(fileURLToPath(import.meta.url));

function sources(dir: string): string[] {
    const files: string[] = [];
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.name === "node_modules" || e.name.startsWith(".")) continue;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) files.push(...sources(p));
        else if (e.name.endsWith(".ts") && !e.name.endsWith(".test.ts") && !e.name.endsWith(".d.ts")) files.push(p);
    }
    return files;
}

// The arguments of each path.join( / path.resolve( call, split at the top level.
function calls(text: string): { at: number; args: string[] }[] {
    const found: { at: number; args: string[] }[] = [];
    const start = /\bpath\.(join|resolve)\(/g;
    for (let m = start.exec(text); m !== null; m = start.exec(text)) {
        let depth = 1;
        let i = m.index + m[0].length;
        let arg = "";
        const args: string[] = [];
        let quote = "";
        for (; i < text.length && depth > 0; i++) {
            const c = text[i] as string;
            if (quote !== "") {
                arg += c;
                if (c === "\\") {
                    arg += text[i + 1] ?? "";
                    i++;
                } else if (c === quote) quote = "";
                continue;
            }
            if (c === '"' || c === "'" || c === "`") quote = c;
            if (c === "(" || c === "[" || c === "{") depth++;
            if (c === ")" || c === "]" || c === "}") depth--;
            if (depth === 0) break;
            if (c === "," && depth === 1) {
                args.push(arg.trim());
                arg = "";
            } else arg += c;
        }
        if (arg.trim() !== "") args.push(arg.trim());
        found.push({ at: m.index, args });
    }
    return found;
}

export interface FixedCasePath {
    file: string;
    at: number;
    line: number;
    args: string[];
}

export function fixedCaseCalls(root: string): FixedCasePath[] {
    const hits: FixedCasePath[] = [];
    for (const file of sources(root)) {
        const text = fs.readFileSync(file, "utf8");
        for (const { at, args } of calls(text)) {
            const first = args[0] ?? "";
            if (OUR_ROOTS.test(first) || args.some((a) => OUR_FOLDERS.test(a))) continue;
            const named = args.slice(1).some((a) => {
                const lit = /^["'](.*)["']$/.exec(a);
                return lit !== null && INSTALL_FOLDERS.has((lit[1] as string).toLowerCase());
            });
            if (!named) continue;
            hits.push({ file, at, line: text.slice(0, at).split("\n").length, args });
        }
    }
    return hits;
}

export const fixedCaseInstallPaths = (root: string): string[] =>
    fixedCaseCalls(root).map(
        (c) => `${path.relative(root, c.file).replace(/\\/g, "/")}:${c.line}: path.join(${c.args.join(", ")})`,
    );

test("every path into a game install is found without regard to case (no path.join with a fixed-case install folder)", () => {
    assert.deepEqual(fixedCaseInstallPaths(here), []);
});
