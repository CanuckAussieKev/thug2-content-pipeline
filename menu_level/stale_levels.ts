// NOT ORIGINAL - which game to reconvert when make_menu_level's checks find a problem in a converted level: a convert
// older than the pipeline (a stale convert) is fixed by converting that game again, so a failed run names each level
// its problems are in, the game it was converted from and the command that converts it (round STALEMSG).
//
// A problem's level is the level folder its file is in (`levels/<folder>/...` in the overlay or in a staging folder);
// the game is the staging folder whose levels.json lists that folder as a level or a sky (core ported_levels.ts: no
// two staging folders name a level alike). A folder no staging lists (THUG2's own levels, the front end) is not a
// convert: no game is named for it.

import { STAGINGS } from "thug2-level-converter-core/level_port/ported_levels.ts";
import { print } from "thug2-level-converter-core/lib/cli.ts";

// Each converted level's folder name (lower case, its sky's too) -> its game's id (its staging folder's:
// thug2-decomp-<id>, one of core's STAGINGS), from the converted levels' entries (ported_levels.ts loadManifest;
// null: none).
export function portedLevelGames(
    entries: readonly { level: string; sky?: string | null; staging?: string }[] | null | undefined,
): Map<string, string> {
    const out = new Map<string, string>();
    for (const e of entries ?? []) {
        // (a converter's staging folder only: another's levels - the level editor's thug2-decomp-new - have no game)
        const staging = (e.staging ?? "").toLowerCase();
        if (!(STAGINGS as readonly string[]).includes(staging)) continue;
        const game = staging.replace(/^thug2-decomp-/, "");
        out.set(e.level.toLowerCase(), game);
        if (typeof e.sky === "string" && e.sky) out.set(e.sky.toLowerCase(), game);
    }
    return out;
}

// The level folder a path (with /) is in: the folder after its `levels/` (a folder name has no colon or space: the
// path may begin a problem text); undefined when it is in none.
export function levelOfPath(rel: string): string | undefined {
    return /(?:^|\/)levels\/([^/:\s]+)/i.exec(rel.replace(/\\/g, "/"))?.[1];
}

// The line that converts a game's levels again (each converter's command: <id>_levels/<id>_levels.ts).
export function reconvertCommand(game: string, gameFolder: string): string {
    return `node tools/pipeline/run.ts ${game}_levels/${game}_levels.ts convert --thug2 "${gameFolder}"`;
}

// The lines naming, for the level folders a run's problems are in, each game to reconvert and its levels - one line
// per game, in the order first met; none when no folder is a converted level's.
export function reconvertLines(
    levels: Iterable<string>,
    gameOf: ReadonlyMap<string, string>,
    gameFolder: string,
): string[] {
    const byGame = new Map<string, string[]>();
    for (const level of levels) {
        const game = gameOf.get(level.toLowerCase());
        if (game === undefined) continue;
        if (!byGame.has(game)) byGame.set(game, []);
        const list = byGame.get(game)!;
        if (!list.includes(level)) list.push(level);
    }
    return [...byGame].map(
        ([game, list]) =>
            `stale convert: ${list.join(", ")} - reconvert ${game} (${reconvertCommand(game, gameFolder)}), then run make_menu_level again`,
    );
}

// Print reconvertLines as errors.
export function printReconvert(
    levels: Iterable<string>,
    gameOf: ReadonlyMap<string, string>,
    gameFolder: string,
): void {
    for (const line of reconvertLines(levels, gameOf, gameFolder)) print(`ERROR - ${line}`);
}
