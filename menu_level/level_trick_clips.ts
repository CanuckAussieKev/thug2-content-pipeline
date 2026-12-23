// NOT ORIGINAL - (round T3TUT3) the source skater's clips the ported levels' brought tricks play in free skate.
//
// A converter lists in a level's entry (levels.json, core trick_clips.ts TRICK_CLIPS_KEY) the source skater's clips the
// level's brought tricks play - THPS3's tutorials: Remap_Trickslot gives the special slot SpAir_L_R_Circle THPS3's
// Christ Air (ChristAir_Init / ChristAir_Range / ChristAir_Out). In free skate the skater is THUG2's, so the clips are
// retargeted onto THUG2's skater as a career's tricks' clips are (career_anims.ts buildAnims - the rig's `build`, not its
// own skeleton: the career's skater is on its game's skeleton, its clips are under other names), as the set
// trickClipSet(game): its files under anims\<SET>_Tricks, its load script trickClipLoad(game) (the levels'
// load_level_anims run it), every clip under trickClipName(game, clip) - the names the converter wrote.

import { TRICK_CLIPS_KEY, trickClipName, trickClipSet } from "thug2-level-converter-core/level_port/trick_clips.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import * as thps3Skater from "../retarget/thps3_skater.ts";
import { type AnimRow, type BuiltAnims, buildAnims, SKATER_RIGS, type SkaterRig, writeAnims } from "./career_anims.ts";

// A game's skater set's LoadAnim rows from its install (the clips' files): the games whose levels bring tricks.
const SET_ROWS: Readonly<Record<string, (install: string) => readonly AnimRow[]>> = {
    THPS3: (install) => {
        const data = findCaseless(install, "Data");
        if (data === null) throw new Error(`${install}: no Data folder`);
        return thps3Skater.skaterSetRows(data);
    },
};

export interface LevelEntryClips {
    game?: string;
    level: string;
    [key: string]: unknown;
}

// The clips every level of a game lists, by game (upper case): {clip: the levels naming it}.
export function levelClips(levels: readonly LevelEntryClips[]): Map<string, Map<string, string[]>> {
    const out = new Map<string, Map<string, string[]>>();
    for (const e of levels) {
        const clips = e[TRICK_CLIPS_KEY];
        if (!Array.isArray(clips) || !clips.length) continue;
        const game = String(e.game ?? "").toUpperCase();
        let of = out.get(game);
        if (of === undefined) {
            of = new Map();
            out.set(game, of);
        }
        for (const clip of clips) {
            const key = String(clip);
            of.set(key, [...(of.get(key) ?? []), e.level]);
        }
    }
    return out;
}

// Each game's set built (retargeted onto THUG2's skater), with report lines. `installs`: the source games' install
// folders by lower-case game; `thug2`: THUG2's game folder (its skater skeleton). A clip its game's skater set hasn't, or
// an install missing, is an error: the level's trick would play a clip THUG2's skater never loaded (0x00482BA0).
export function buildLevelClips(
    levels: readonly LevelEntryClips[],
    installs: Readonly<Partial<Record<string, string>>>,
    thug2: string,
): { built: BuiltAnims[]; report: string[] } {
    const built: BuiltAnims[] = [];
    const report: string[] = [];
    for (const [game, clips] of levelClips(levels)) {
        const rigOf = SKATER_RIGS[game];
        const rowsOf = SET_ROWS[game];
        if (rigOf === undefined || rowsOf === undefined) throw new Error(`${game}: levels bring tricks, no skater rig`);
        const install = installs[rigOf.install];
        if (install === undefined)
            throw new Error(`${game}: levels bring tricks (${[...clips.keys()].join(" ")}), no install`);
        const set = rowsOf(install);
        const rows: AnimRow[] = [];
        for (const clip of [...clips.keys()].sort()) {
            const row = set.find((r) => r.desc.toLowerCase() === clip.toLowerCase());
            if (row === undefined)
                throw new Error(`${game}: clip ${clip} (${clips.get(clip)!.join(" ")}) is not in its skater set`);
            rows.push({ ...row, as: trickClipName(game, clip) });
        }
        // (retargeted onto THUG2's skater: the rig without its own skeleton)
        const { own: _own, ...rest } = rigOf.rig(install, thug2);
        const rig: SkaterRig = rest;
        const made = buildAnims(trickClipSet(game), rows, rig);
        built.push(made);
        report.push(
            `ported levels' tricks: ${game}'s skater clips ${rows.map((r) => r.desc).join(" ")} - ${made.report.join("; ")}`,
        );
    }
    return { built, report };
}

// A set's files into the overlay (career_anims.ts writeAnims). Returns the count.
export function writeLevelClips(built: BuiltAnims, overlay: string): number {
    return writeAnims(built, overlay);
}

// Levels.qb with the sets' load scripts (NeverScript) before its checksum names.
export function withScripts(text: string, scripts: string): string {
    const register = text.indexOf("\n__register_checksums__");
    const end = register >= 0 ? register + 1 : text.length;
    return text.slice(0, end) + scripts + text.slice(end);
}
