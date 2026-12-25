// NOT ORIGINAL - the data overlay's online level table, net_levels.txt: every level of the level select with what the
// game's level gate (the decomp's src/game/online/level_gate.h) needs to decide who can play it online.
//
// Online a level is known only by its load script's checksum. Each level of the final level select (every section's
// array, THUG2's own included) is one line:
//
//   <load checksum> <kind> <fingerprint> <load script>
//
//   kind  thug2    one of THUG2's own levels (THUG2_LEVELS: every player has it - THUG2's, THUGPRO's, ours);
//         thugpro  a level THUGPRO plays online (register TP-R14: thug2-thugpro-compat/thugpro/online_levels.json - its
//                  load script's checksum is there): played with THUGPRO players and our players who have it (our
//                  files agree with THUGPRO's through the register's other entries);
//         ours     any other level: played online only with our players who have the same one;
//   fingerprint  for `ours`, what "the same one" means: a hash of the level's structure in Levels.qb and of every file
//                in its folders in the overlay (levels\<level>, levels\<sky>) - names and bytes, in name order. Two
//                overlays made from the same game files by the same converters have the same fingerprints. 0 for the
//                other kinds.
//
// Lines starting with # are comments. Written by make_menu_level.ts last (after every level's files are in the overlay).

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { LEVELS } from "../thug2_levels/sources.ts";
import { arrayEntries, field, structureBlocks } from "./frontend_levels.ts";
import type { Section } from "./level_select.ts";
import { fileStamp } from "./overlay_build.ts";

export const NET_LEVELS = "net_levels.txt";

// THUG2's own levels' load scripts (Levels.qb; the level select's first section). The created park
// (load_sk5ed_gameplay) is THUG2's own too: its map travels with the game.
export const THUG2_LEVELS: readonly string[] = [...LEVELS.map((code) => `load_${code}`), "load_sk5ed_gameplay"];

export type NetKind = "thug2" | "thugpro" | "ours";

export interface NetLevel {
    load: string; // the load script, as the level select names it
    kind: NetKind;
    print: number; // the fingerprint (0 unless `ours`)
}

const hex = (value: number): string => `0x${(value >>> 0).toString(16).toUpperCase().padStart(8, "0")}`;

// Every file under `folder` (relative names with '/', in name order); none when it isn't there.
function filesUnder(folder: string): string[] {
    if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) return [];
    const out: string[] = [];
    const walk = (dir: string, prefix: string): void => {
        for (const name of fs.readdirSync(dir).sort()) {
            const full = path.join(dir, name);
            const rel = prefix ? `${prefix}/${name}` : name;
            if (fs.statSync(full).isDirectory()) walk(full, rel);
            else out.push(rel);
        }
    };
    walk(folder, "");
    return out.sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0));
}

// A level's fingerprint: its Levels.qb structure's text and its folders' files (names lower case, sizes, bytes).
export function levelPrint(overlay: string, structure: string, folders: readonly string[]): number {
    const hash = createHash("sha256");
    hash.update(structure.replace(/\r\n?/g, "\n").trim());
    for (const folder of folders) {
        hash.update(`\0folder ${folder.toLowerCase()}\0`);
        const root = path.join(overlay, "levels", folder);
        for (const rel of filesUnder(root)) {
            const data = fs.readFileSync(path.join(root, ...rel.split("/")));
            hash.update(`\0${rel.toLowerCase()}\0${data.length}\0`);
            hash.update(data);
        }
    }
    const value = hash.digest().readUInt32BE(0);
    return value === 0 ? 1 : value; // (0 means "no fingerprint")
}

// The table for the final level select (`selectText`: gamemenu_levelselect.qb's text with every section's array) and
// Levels.qb (`levelsText`), the levels' files in `overlay`. `thugproLoads`: TP-R14's load-script checksums.
export function netLevels(
    sectionList: readonly Section[],
    selectText: string,
    levelsText: string,
    overlay: string,
    thugproLoads: ReadonlySet<number>,
    // (round OVERLAYADD: a level's fingerprint kept by its structure and its files' stamps - make_menu_level's memo)
    keep: (parts: readonly unknown[], make: () => number) => number = (_parts, make) => make(),
): NetLevel[] {
    const structures = new Map<number, string>();
    for (const { body } of structureBlocks(levelsText)) {
        const load = field(body, "load_script");
        if (load) structures.set(checksum(load), body);
    }
    const thug2 = new Set(THUG2_LEVELS.map((l) => checksum(l)));
    const out: NetLevel[] = [];
    const seen = new Set<number>();
    for (const [id, , arrayName] of sectionList) {
        const entries = arrayEntries(selectText, arrayName);
        if (!entries) throw new Error(`level select: ${arrayName} (section ${id}) not found`);
        for (const entry of entries) {
            const load = field(entry, "level");
            if (!load) continue;
            const key = checksum(load);
            if (seen.has(key)) continue;
            seen.add(key);
            if (thug2.has(key)) {
                out.push({ load, kind: "thug2", print: 0 });
            } else if (thugproLoads.has(key)) {
                out.push({ load, kind: "thugpro", print: 0 });
            } else {
                const structure = structures.get(key) ?? "";
                const folders = [field(structure, "level"), field(structure, "sky")].filter(
                    (f): f is string => f !== null && f !== "",
                );
                const stamps = folders.map((f) => {
                    const root = path.join(overlay, "levels", f);
                    return filesUnder(root).map((rel) => [rel, fileStamp(path.join(root, ...rel.split("/")))]);
                });
                out.push({
                    load,
                    kind: "ours",
                    print: keep(["level print", structure, folders, stamps], () =>
                        levelPrint(overlay, structure, folders),
                    ),
                });
            }
        }
    }
    return out;
}

export function netLevelsText(levels: readonly NetLevel[]): string {
    const lines = [
        "# The online level table (make_menu_level.ts - menu_level/net_levels.ts): load checksum, kind, fingerprint, load script.",
        "# thug2: every player has it; thugpro: THUGPRO's players and ours who have it; ours: only ours with the same fingerprint.",
        ...levels.map((l) => `${hex(checksum(l.load))} ${l.kind} ${hex(l.print)} ${l.load}`),
    ];
    return `${lines.join("\n")}\n`;
}

export function writeNetLevels(overlay: string, levels: readonly NetLevel[]): string {
    const file = path.join(overlay, NET_LEVELS);
    fs.writeFileSync(file, netLevelsText(levels));
    const count = (kind: NetKind): number => levels.filter((l) => l.kind === kind).length;
    return `online level table: ${file} (${count("thug2")} THUG2, ${count("thugpro")} THUGPRO's too, ${count("ours")} ours only)`;
}
