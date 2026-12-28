// NOT ORIGINAL - (round TPCALLEES 3) the overlay's script files through core's QB -> TypeScript translator (qbts
// qb_to_ts.ts translateQb): a file it can't read is one the game can't load in TypeScript mode, and one an unpacked
// game's script sync refuses (core qbts/sync.ts: "doesn't translate"). That sync runs only on an unpacked game, so a
// converted level that doesn't translate went through every check on a packed workspace and failed only when the main
// install was made (Z_EL's THAW_EL_Spring, round TPCALLEES 3). This check runs on any game: make_menu_level fails on
// any such file. The files are the sync's (core game_files.ts folderScripts: every .qb but a career's source scripts).
import * as fs from "node:fs";
import * as path from "node:path";
import { folderScripts } from "thug2-level-converter-core/level_port/qbts/game_files.ts";
import { translateQb } from "thug2-level-converter-core/level_port/qbts/qb_to_ts.ts";

export interface Untranslated {
    file: string; // (relative to the overlay, with /)
    fault: string; // (the translator's message)
}

// Every script file under `root` (an overlay) the translator can't read, in path order.
// (kept: a file's fault as fileFault finds it - make_menu_level's memo, by the file's bytes)
export function untranslatedScripts(
    root: string,
    kept: (full: string, rel: string, find: () => string | null) => string | null = (_f, _r, find) => find(),
): Untranslated[] {
    const out: Untranslated[] = [];
    const files = folderScripts(path.dirname(root), path.basename(root)).sort();
    for (const full of files) {
        const rel = path.relative(root, full).replace(/\\/g, "/");
        const fault = kept(full, rel, () => fileFault(fs.readFileSync(full), rel));
        if (fault !== null) out.push({ file: rel, fault });
    }
    return out;
}

// Why one compiled script file doesn't translate (its name in the game's Data, as the sync names it); null: it does.
export function fileFault(data: Buffer, rel: string): string | null {
    try {
        translateQb(data, `data\\${rel.replace(/\//g, "\\")}`, {});
        return null;
    } catch (e) {
        return e instanceof Error ? e.message : String(e);
    }
}

export const untranslatedText = (u: Untranslated): string => `${u.file}: ${u.fault}`;
