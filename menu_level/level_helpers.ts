// NOT ORIGINAL - (round FSMENUS3, port decision D-189) every `<id>_src_<name>` a ported level calls is defined, with or
// without its game's career.
//
// A converter renames its levels' calls of a helper of THUG2's pause menu (core level_port/menu_screens.ts: a script of
// the pause menu that is no screen) that its source game defines to the source's own name `<id>_src_<name>`
// (ownHelperRenames, round FSMENUS2). The definition under that name is the career's: career_definitions.ts brings the
// source's script from the game's scripts the converter stages beside its career (careers\<id>_scripts). A game
// converted without its career (THUG1's --no-career; THPS4's or THPS3's partial convert, which writes no career entry)
// has no staged scripts and no career entry, so nothing defined the name and the levels' calls ran nothing.
// The rule: whatever the levels call by `<id>_src_<name>` that no career of the game brings is defined here as a call of
// THUG2's script of that name (`script <id>_src_<name> { <name> <...> }`) - what such a level runs for every other name
// its game's level layer would have lent it, which needs the career too (career_moves.h place_level_layer: the career
// entry's level_layer). Named in the report. Whether a game converted without its career should rather bring its own
// definitions (its scripts staged without the career) is a question for the user (round FSMENUS3's record).

import * as fs from "node:fs";
import * as path from "node:path";
import * as menuScreens from "thug2-level-converter-core/level_port/menu_screens.ts";
import type { LevelEntry } from "thug2-level-converter-core/level_port/ported_levels.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";

// Every name a .qb file's tokens give (a script's calls, a global's values).
export function namesIn(data: Uint8Array): Set<number> {
    const out = new Set<number>();
    for (const [, t, p] of qb.tokens(data)) if (t === 0x16 && p.length >= 4) out.add(p.readUInt32LE(0));
    return out;
}

// Per source game (a level entry's game, lower case - the converters' `<id>`), the helpers (THUG2's spelling) its levels'
// .qb files call by `<id>_src_<name>`. `helpers`: THUG2's pause menu's helpers (menu_screens.ts menuHelpers) by name;
// `levelNames(entry)`: the names an entry's level files give.
export function calledOwnHelpers(
    entries: readonly LevelEntry[],
    helpers: readonly string[],
    levelNames: (entry: LevelEntry) => ReadonlySet<number>,
): Map<string, Set<string>> {
    const out = new Map<string, Set<string>>();
    for (const entry of entries) {
        const id = (entry.game ?? "").toLowerCase();
        if (id === "") continue;
        const names = levelNames(entry);
        for (const h of helpers)
            if (names.has(qb.checksum(menuScreens.ownHelperName(id, h)))) {
                if (!out.has(id)) out.set(id, new Set());
                out.get(id)!.add(h);
            }
    }
    return out;
}

// The names a ported level's files give: every .qb of its folder in its staging (`game`: the THUG2 folder).
export function stagedLevelNames(game: string): (entry: LevelEntry) => Set<number> {
    return (entry) => {
        const out = new Set<number>();
        const folder = path.join(game, entry.staging ?? "", "levels", entry.level);
        if (!fs.existsSync(folder)) return out;
        for (const f of fs.readdirSync(folder).sort())
            if (f.toLowerCase().endsWith(".qb"))
                for (const n of namesIn(fs.readFileSync(path.join(folder, f)))) out.add(n);
        return out;
    };
}

// The definitions the levels' calls lack (`brought(id, name)`: a career of the game brings `<id>_src_<name>`), as
// NeverScript, and a report line per game.
export function helperForwarders(
    called: ReadonlyMap<string, ReadonlySet<string>>,
    brought: (id: string, name: string) => boolean,
): { ns: string; lines: string[] } {
    let ns = "";
    const lines: string[] = [];
    for (const id of [...called.keys()].sort()) {
        const missing = [...called.get(id)!].filter((h) => !brought(id, h)).sort();
        if (!missing.length) continue;
        for (const h of missing) ns += `script ${menuScreens.ownHelperName(id, h)} {\n    ${h} <...>\n}\n`;
        lines.push(
            `${id}: no career brings its levels' pause-menu helpers - their calls run THUG2's (${missing.length}): ${missing.join(" ")}`,
        );
    }
    return { ns, lines };
}

// Levels.qb's text with the definitions added before its checksum names.
export function withForwarders(text: string, ns: string): string {
    if (ns === "") return text;
    const register = text.indexOf("\n__register_checksums__");
    const end = register >= 0 ? register + 1 : text.length;
    return text.slice(0, end) + ns + text.slice(end);
}

// THUG2's pause menu's helpers by name (THUG2's spelling): the helpers a converter's renames can name.
export function pauseMenuHelperNames(thug2: menuScreens.MenuDefinitions): string[] {
    return Object.keys(menuScreens.ownHelperRenames("", thug2, () => true)).sort();
}

// What a career's source definitions bring of the helpers (career_definitions.ts SourceDefinitions: levelHelpers, less
// helpersNotBrought), as helperForwarders' `brought`.
export interface CareerHelpers {
    id: string;
    levelHelpers?: readonly string[] | undefined;
    helpersNotBrought?: readonly string[] | undefined;
}
export function careersBring(careers: readonly CareerHelpers[]): (id: string, name: string) => boolean {
    const has = (list: readonly string[] | undefined, k: number): boolean =>
        (list ?? []).some((n) => qb.checksum(n) === k);
    return (id, name) => {
        const k = qb.checksum(name);
        return careers.some((c) => c.id.toLowerCase() === id && has(c.levelHelpers, k) && !has(c.helpersNotBrought, k));
    };
}

// make_menu_level's: the definitions the installed ported levels (`entries`, staged in the THUG2 folder `game`) lack.
export function levelHelperForwarders(
    game: string,
    entries: readonly LevelEntry[],
    careers: readonly CareerHelpers[],
): { ns: string; lines: string[] } {
    const helpers = pauseMenuHelperNames(menuScreens.thug2MenuDefinitions(game));
    return helperForwarders(calledOwnHelpers(entries, helpers, stagedLevelNames(game)), careersBring(careers));
}
