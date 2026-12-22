// NOT ORIGINAL - (round CAREERFLAGS) a ported career's GLOBAL flags in a number space of their own.
//
// THUG2's SetGlobalFlag / UnSetGlobalFlag / GetGlobalFlag flag=<n> index one table of flag words - the player's THUG2
// career, its unlocks, its options. A source game's scripts call the same three commands with ITS flag numbers (the
// flag names resolve to the numbers of the source's global_flags.qb while its career runs), so in THUG2's table they hit
// whatever THUG2 keeps at that number: THUG1's DIFFICULTY_MODE_TOO_EASY is 228, THUG2's LEVEL_SEEN_DJ - the skater's
// Land script (easy_no_bail) and its grind scripts read it, and landings never bailed once THUG2 had seen Downhill Jam.
// (T1TWIN4 found it against the original: THUG1 bails on that landing.)
//
// The career's flags are its own: PortedCareer_SetFlag / UnSetFlag / GetFlag flag=<name> (the career's `flags`, by the
// flag's name, saved with the career - the way THPS3's career copy, THPS4's points and THUG1's story and level scripts
// already keep theirs). A script of the career's layers - its trick set and its source layer, translated from the source
// game's staged files - gets the same: every call of the three commands is renamed in the source's script bodies before
// they are translated, whatever the statement or expression it stands in. Not renamed:
//   - the settings of THUG2's Options screens (career_shared_flags.json): blood, the HUD's parts, music and sound
//     options, the expert-mode switches, the display mode - the player's, one setting for every game mode (the
//     engine reads them by THUG2's numbers; their numbers are the same in the source games - checked by the test);
//   - CHEAT_* flags: a career's cheats are its own mechanism (career_cheats.ts - the engine maps THUG2's number of a
//     cheat the career owns to the career's flag).
// The flags the source game sets for a new game (startup.qb's SetGlobalFlag statements) are the career's initial ones;
// the converters keep them (thps4_career.ts startupFlags, THUG1's difficulty rows).

import * as fs from "node:fs";
import * as path from "node:path";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";

// The three commands and the career's.
export const FLAG_COMMANDS: ReadonlyMap<string, string> = new Map([
    ["SetGlobalFlag", "PortedCareer_SetFlag"],
    ["UnSetGlobalFlag", "PortedCareer_UnSetFlag"],
    ["GetGlobalFlag", "PortedCareer_GetFlag"],
]);

interface SharedFlag {
    name: string;
    reason: string;
}

// THUG2's options' flags the career reads as the player's (career_shared_flags.json).
export function sharedFlags(): Set<number> {
    const file = path.join(import.meta.dirname, "career_shared_flags.json");
    const rows = JSON.parse(fs.readFileSync(file, "utf8")) as SharedFlag[];
    return new Set(rows.map((r) => qb.checksum(r.name)));
}

const FLAG_KEY = qb.checksum("flag");
const CHEAT_PREFIX = "CHEAT_";
const ARGUMENT_WINDOW = 6;

// Whether the flag a call names stays THUG2's: an option, or a cheat.
function staysThug2(value: scriptPort.Tok, shared: ReadonlySet<number>, names: ReadonlyMap<number, string>): boolean {
    if (value.t !== 0x16) return false;
    const name = value.name()!;
    return shared.has(name) || (names.get(name) ?? "").toUpperCase().startsWith(CHEAT_PREFIX);
}

// The source's scripts with every call of the global flag commands the career's (not a structure's key - `Flag =`).
// `names` (checksum -> text) gets the career's commands; returns how many calls changed.
export function ownGlobalFlags(
    source: scriptPort.Source,
    shared: ReadonlySet<number> = sharedFlags(),
    names: Map<number, string> = source.names,
): number {
    const to = new Map<number, string>();
    for (const [from, own] of FLAG_COMMANDS) to.set(qb.checksum(from), own);
    let changed = 0;
    for (const body of source.scripts.values()) {
        for (let k = 0; k < body.length; k++) {
            const tok = body[k]!;
            const own = tok.t === 0x16 ? to.get(tok.name()!) : undefined;
            if (own === undefined || body[k + 1]?.t === 0x07) continue;
            // (flag=<name> among the call's first arguments; the call ends at its line's end)
            let value: scriptPort.Tok | undefined;
            for (let j = k + 1; j < Math.min(body.length - 2, k + 1 + ARGUMENT_WINDOW); j++) {
                if (body[j]!.t === 0x01 || body[j]!.t === 0x02) break;
                if (body[j]!.t === 0x16 && body[j]!.name() === FLAG_KEY && body[j + 1]!.t === 0x07) {
                    value = body[j + 2];
                    break;
                }
            }
            if (value !== undefined && staysThug2(value, shared, names)) continue;
            names.set(qb.checksum(own), own);
            body[k] = scriptPort.nameTok(qb.checksum(own), tok.i);
            changed++;
        }
    }
    return changed;
}
