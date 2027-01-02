// NOT ORIGINAL - make_menu_level.ts's checks on the overlay it has made, before it is put in place: the level files'
// global names against the start files' (overlay_names.ts), the waits a port made endless (endless_waits.ts), the
// particle pictures the scripts name (particle_pictures.ts), the proximity nodes that kill each other
// (proxim_cycles.ts) and the script files core's QB -> TypeScript translator can't read (script_translation.ts).
//
// A full run (make_menu_level) fails on any problem. (round OVERLAYADD) The level editor's add (--add: after New Level
// / Import) fails on the problems the run brings in - each check's findings on the overlay made, less its findings on
// the overlay in use - so a level the editor didn't touch, whose problem is in the overlay in use already, doesn't stop
// it; a new level's problem, and one a new level makes with the rest (a name of its taken by a start file, a start
// file's new name taken by a level), still do. The problems the overlay in use has already are listed.
// Each file's findings are kept by its bytes or stamp (overlay_build.ts contentKey): the overlay in use's files and the ones linked
// from it are read once.

import * as fs from "node:fs";
import * as path from "node:path";
import { print } from "thug2-level-converter-core/lib/cli.ts";
import { lostStepsOfOverlay } from "./career_steps.ts";
import * as endlessWaits from "./endless_waits.ts";
import { contentKey, type Memo, newProblems } from "./overlay_build.ts";
import * as overlayNames from "./overlay_names.ts";
import * as particlePictures from "./particle_pictures.ts";
import * as proximCycles from "./proxim_cycles.ts";
import * as scriptTranslation from "./script_translation.ts";
import { levelOfPath, printReconvert } from "./stale_levels.ts";

export interface Checked {
    game: string; // the game folder
    live: string; // the overlay in use (it may not be there)
    out: string; // the overlay made
    levelsOf: ReadonlyMap<string, readonly string[]>; // each ported game's level folders (particle_pictures.ts)
    gameOf: ReadonlyMap<string, string>; // each converted level's folder (and sky) -> its game (stale_levels.ts)
}

// (round STALEMSG) The converted levels a check's problems are in, with the game to reconvert for each.
function reconvert(c: Checked, texts: Iterable<string>): void {
    const levels: string[] = [];
    for (const t of texts) {
        const level = levelOfPath(t);
        if (level !== undefined) levels.push(level);
    }
    printReconvert(levels, c.gameOf, c.game);
}

// --- each check's findings as texts -----------------------------------------------------------------------------------

// (`game`: the THUG2 folder - its qdir.txt names the start files, overlay_names.ts startFiles)
export function nameProblems(root: string, memo: Memo, game: string): string[] {
    return overlayNames.checkOverlay(
        overlayNames.readOverlay(root, (full, rel, read) => {
            // (a .ts with its .json: both stamps)
            const json = /\.ts$/i.test(full) ? contentKey(full.replace(/\.ts$/i, ".json")) : "";
            return memo.value("overlay_names", [contentKey(full), json, rel], read);
        }),
        overlayNames.startFiles(root, game),
    );
}

export function waitProblems(root: string, memo: Memo): endlessWaits.EndlessWait[] {
    return endlessWaits.endlessWaits(root, (full, rel, find) =>
        memo.value("endless_waits", [contentKey(full), rel], find),
    );
}

export function missingPictures(
    root: string,
    levelsOf: ReadonlyMap<string, readonly string[]>,
    memo: Memo,
): particlePictures.MissingPicture[] {
    return particlePictures.missingParticlePictures(root, levelsOf, (full, find) =>
        memo.value("particle_pictures", [contentKey(full)], find),
    );
}

// (one text per missing picture in one level, named by one script: what an overlay lacks, piece by piece)
export function pictureTexts(missing: readonly particlePictures.MissingPicture[]): string[] {
    return missing.flatMap((m) =>
        m.levels.flatMap((level) => m.scripts.map((script) => `${m.game}\n${m.name}\n${level}\n${script}`)),
    );
}

// The pictures `missing` lists, only those of `texts` (pictureTexts).
function picturesOf(
    missing: readonly particlePictures.MissingPicture[],
    texts: ReadonlySet<string>,
): particlePictures.MissingPicture[] {
    const out: particlePictures.MissingPicture[] = [];
    for (const m of missing) {
        const levels = m.levels.filter((l) => m.scripts.some((s) => texts.has(`${m.game}\n${m.name}\n${l}\n${s}`)));
        const scripts = m.scripts.filter((s) => m.levels.some((l) => texts.has(`${m.game}\n${m.name}\n${l}\n${s}`)));
        if (levels.length) out.push({ ...m, levels, scripts });
    }
    return out;
}

export function levelCycles(
    game: string,
    staged: { overlay: string; folder: string } | undefined,
    memo: Memo,
): proximCycles.LevelCycles[] {
    return proximCycles.checkGame(game, staged, (label, files, find) =>
        memo.value("proxim_cycles", [label, files.map((f) => [path.basename(f), contentKey(f)])], find),
    );
}

// (round TPCALLEES 3) The script files that don't translate to TypeScript, as texts (path first: the level to reconvert).
export function translationProblems(root: string, memo: Memo): string[] {
    return scriptTranslation
        .untranslatedScripts(root, (full, rel, find) => memo.value("script_translation", [contentKey(full), rel], find))
        .map(scriptTranslation.untranslatedText);
}

// (a level it couldn't read is reported, not a problem - as in a full run)
export function cycleTexts(levels: readonly proximCycles.LevelCycles[]): string[] {
    return levels.flatMap((l) => l.cycles.map((c) => `${l.level}: ${c.join(" -> ")}`));
}

// --- the checks ---------------------------------------------------------------------------------------------------------

/** A full run's checks: false (with the problems printed) on the first that finds any - as make_menu_level had them. */
export function checkFull(c: Checked, memo: Memo): boolean {
    // And the level files' global names against the start files' (overlay_names.ts): a level file defining a start
    // file's name takes it away from every later level when it is unloaded (round C4PEDCRASH) - the run fails.
    const names = nameProblems(c.out, memo, c.game);
    for (const problem of names) print(`ERROR - overlay names: ${problem}`);
    print(`overlay names: ${names.length} problem(s)`);
    if (names.length > 0) {
        reconvert(c, names);
        return false;
    }
    // (round T3TUT4) And the waits the port made endless (endless_waits.ts): a loop whose every way out was decided
    // false - the run fails.
    const waits = waitProblems(c.out, memo);
    for (const w of waits) print(`ERROR - endless wait: ${endlessWaits.waitText(w)}`);
    print(`endless waits: ${waits.length}`);
    if (waits.length > 0) {
        reconvert(
            c,
            waits.map((w) => w.file),
        );
        return false;
    }
    // (round CAREERRUN) And the port's steps for a career written into a THUG2 script that the career's own layer replaces
    // (career_steps.ts): they would never run - the run fails.
    const lost = lostStepsOfOverlay(c.out);
    for (const l of lost) print(`ERROR - career steps lost: ${l}`);
    print(`career steps lost: ${lost.length}`);
    if (lost.length > 0) return false;
    // (round SPLATGUARD) And every `<game>_<name>` particle picture the overlay's scripts name against the converted
    // levels it was made with (particle_pictures.ts): a convert older than the pipeline lacks them - the run fails,
    // reconvert that game.
    const pictures = missingPictures(c.out, c.levelsOf, memo);
    if (pictures.length > 0) {
        print(`ERROR - ${particlePictures.missingPicturesText(pictures, c.game)}`);
        return false;
    }
    print("particle pictures: every one the overlay's scripts name is there");
    // And the proximity nodes whose scripts switch each other off without end (proxim_cycles.ts - round
    // SCHCRASH): every converted level of the game and the overlay's - a cycle is a stack overflow as the level
    // loads; the run fails.
    const cycles = levelCycles(c.game, { overlay: c.live, folder: c.out }, memo);
    for (const line of proximCycles.reportLines(cycles).filter((l) => !l.endsWith("no cycle"))) print(line);
    const cycled = cycles.filter((l) => l.cycles.length);
    reconvert(
        c,
        cycled.map((l) => l.level),
    );
    if (cycled.length) return false;
    // (round TPCALLEES 3) And the script files core's translator can't read (script_translation.ts): TypeScript mode
    // can't load them, an unpacked game's sync refuses them - checked on any game; the run fails.
    const untranslated = translationProblems(c.out, memo);
    for (const problem of untranslated) print(`ERROR - doesn't translate: ${problem}`);
    print(`scripts that don't translate: ${untranslated.length}`);
    reconvert(c, untranslated);
    return untranslated.length === 0;
}

/**
 * The add's checks: every check run on the overlay made and on the overlay in use; false (each problem printed) when
 * the overlay made has any the overlay in use hasn't. Those it has already are listed, and don't fail the run.
 */
export function checkAdd(c: Checked, memo: Memo, liveThere: boolean): boolean {
    let ok = true;
    const report = (check: string, made: readonly string[], inUse: readonly string[], text: (p: string) => string) => {
        const { added, kept } = newProblems(made, inUse);
        for (const p of added) print(`ERROR - ${check}: ${text(p)}`);
        reconvert(c, added);
        for (const p of kept) print(`${check} (the overlay in use has it already - not this run's): ${text(p)}`);
        print(`${check}: ${added.length} problem(s) this run brings in, ${kept.length} the overlay in use has already`);
        if (added.length) ok = false;
        return new Set(added);
    };
    report(
        "overlay names",
        nameProblems(c.out, memo, c.game),
        liveThere ? nameProblems(c.live, memo, c.game) : [],
        (p) => p,
    );

    const waitText = (w: endlessWaits.EndlessWait): string => endlessWaits.waitText(w);
    report(
        "endless wait",
        waitProblems(c.out, memo).map(waitText),
        liveThere ? waitProblems(c.live, memo).map(waitText) : [],
        (p) => p,
    );

    // (the overlay in use's own levels: those of the list it has a folder of - a level new to this run has none there)
    const pictures = missingPictures(c.out, c.levelsOf, memo);
    const liveLevels = new Map<string, string[]>();
    if (liveThere) {
        for (const [g, levels] of c.levelsOf)
            liveLevels.set(
                g,
                levels.filter((l) => dirThere(path.join(c.live, "levels", l))),
            );
    }
    const added = report(
        "particle pictures",
        pictureTexts(pictures),
        liveThere ? pictureTexts(missingPictures(c.live, liveLevels, memo)) : [],
        (p) => p.split("\n").join(" "),
    );
    if (added.size) print(`ERROR - ${particlePictures.missingPicturesText(picturesOf(pictures, added), c.game)}`);

    report(
        "proximity cycles",
        cycleTexts(levelCycles(c.game, { overlay: c.live, folder: c.out }, memo)),
        liveThere ? cycleTexts(levelCycles(c.game, undefined, memo)) : [],
        (p) => p,
    );

    report(
        "doesn't translate",
        translationProblems(c.out, memo),
        liveThere ? translationProblems(c.live, memo) : [],
        (p) => p,
    );
    return ok;
}

function dirThere(dir: string): boolean {
    try {
        return fs.statSync(dir).isDirectory();
    } catch {
        return false;
    }
}
