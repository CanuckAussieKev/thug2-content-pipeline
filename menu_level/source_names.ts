// (round SHOPNAME) What its source game called a converted level, when ours had to be called something else.
//
// A source game's scripts ask which level it is by its load script (`LevelIs load_skateshop`). A converted level keeps
// its game's name - but not where that name means something else to THUG2, or a network game needs another one: THPS4's
// skate shop is Load_practice, and THUG2's main menu when that is at home in it (home_front_end.ts). There every such
// test answered no, and the shop's pros took the run THPS4 wrote for its other levels: standing on the tail of the board
// across the half pipe. The level's structure says the source's name - source_load_script=Load_SkateShop - and the
// game's LevelIs answers to it too (game_flow_cfuncs.cpp cfunc_level_is).
//
// Not for a name THUG2 has a level of its own under (Load_LA...): its scripts mean that level by it.

import { structureBlocks } from "./frontend_levels.ts";

export const SOURCE_KEY = "source_load_script";

// A converted level: our load script's name and its source game's folder (Load_<folder> is its load script there).
export interface NamedLevel {
    load: string;
    folder: string;
}

// `levelsText` (Levels.qb with the converted levels added) with each renamed level's source name in its structure.
export function addSourceNames(levelsText: string, levels: readonly NamedLevel[]): string {
    const taken = new Set([...levelsText.matchAll(/^\s*load_script=(\w+)/gim)].map((m) => m[1]!.toLowerCase()));
    let text = levelsText;
    for (const level of levels) {
        const source = `Load_${level.folder}`;
        if (!/^\w+$/.test(level.folder) || taken.has(source.toLowerCase())) continue;
        const line = new RegExp(`^( *)load_script=${level.load}\\b.*$`, "im");
        const block = structureBlocks(text).find((b) => line.test(b.body));
        if (block === undefined) continue;
        const body = block.body.replace(line, (own, indent: string) => `${own}\n${indent}${SOURCE_KEY}=${source} `);
        text = text.slice(0, block.start) + body + text.slice(block.start + block.body.length);
    }
    return text;
}
