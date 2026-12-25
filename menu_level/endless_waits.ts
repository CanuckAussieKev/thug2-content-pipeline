// NOT ORIGINAL - (round T3TUT4) the overlay's scripts' waits that can never end: a loop whose every way out the port
// decided false (core script_port.ts endlessLoopsIn - a test or a script the translation left out made NEVER). THPS3's
// GameFlow_Startup waited on IntroScriptFinished that way once its level layer ran it in free skate: the game flow
// stopped and Start never paused; THPS3's cars stopped behind another car waited on Obj_ObjectNotInRect for ever. The
// fix is the source's command or the flow it waits for (an engine command, a test of THUG2's - NEGATED_TESTS), never
// the loop taken out: make_menu_level fails on any.
import * as fs from "node:fs";
import * as path from "node:path";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";

export interface EndlessWait {
    file: string; // (relative to the overlay, with /)
    script: string;
    loops: number[]; // (the loops' indices in the script, 0 the first)
}

// Every script of the compiled script files under `root` (an overlay: its .qb files, any folder) with such a loop.
// (kept: a file's waits as fileWaits finds them - round OVERLAYADD: make_menu_level's memo)
export function endlessWaits(
    root: string,
    kept: (full: string, rel: string, find: () => EndlessWait[]) => EndlessWait[] = (_f, _r, find) => find(),
): EndlessWait[] {
    const out: EndlessWait[] = [];
    const walk = (dir: string, rel: string): void => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
            const full = path.join(dir, entry.name);
            const r = rel ? `${rel}/${entry.name}` : entry.name;
            if (entry.isDirectory()) walk(full, r);
            else if (/\.qb$/i.test(entry.name)) out.push(...kept(full, r, () => fileWaits(fs.readFileSync(full), r)));
        }
    };
    walk(root, "");
    return out;
}

// The waits of one compiled script file (THUG2's format); a file the reader can't take has none it can tell.
export function fileWaits(data: Uint8Array, label: string): EndlessWait[] {
    let source: scriptPort.Source;
    try {
        source = new scriptPort.Source(data, label, true);
    } catch {
        return [];
    }
    const out: EndlessWait[] = [];
    for (const [k, body] of source.scripts) {
        const loops = scriptPort.endlessLoopsIn(body);
        if (loops.length) out.push({ file: label, script: qb.nameText(k, source.names), loops });
    }
    return out;
}

export const waitText = (w: EndlessWait): string =>
    `${w.file}: ${w.script} - loop ${w.loops.join(", ")} can never end (its every way out decided false)`;
