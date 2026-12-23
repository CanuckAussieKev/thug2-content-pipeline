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
// The flags the source game sets for a new game (startup.qb's SetGlobalFlag statements) are the career's initial ones
// (round T1FLAGS2: startFlags below - the career entry's start_flags, set as a new career begins).
// (round T1FLAGS2) A career that owns its cheats (careerOwnsCheats - career_cheats.ts ports them) keeps its CHEAT_*
// flags in its own space too: its layers' reads and writes are the career's commands, a cheat's name (THUG1's cheats.qb
// CHEAT_KID = CHEAT_ON_8) the flag it stands for in its game - the one its cheats' menu switches and the engine reads.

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

// (round T1FLAGS2) The games whose careers own their cheats (career_cheats.ts CHEAT_GAMES - kept here, where the
// layers' flags are decided, as a fact of the port: the games whose cheats career_cheats.ts ports).
export const CHEAT_GAMES: ReadonlySet<string> = new Set(["THPS3", "THUG1"]);
export const careerOwnsCheats = (game: string | undefined): boolean => CHEAT_GAMES.has((game ?? "").toUpperCase());

// A game's cheats' names and the flag each stands for (cheats.qb `CHEAT_KID = CHEAT_ON_8`: a global whose value is
// another CHEAT_ name), by checksum, from its scripts' files.
export function cheatAliases(
    files: Iterable<{ globals: readonly [qb.Name, qb.QbValue][]; names: ReadonlyMap<number, string> }>,
): Map<number, number> {
    const out = new Map<number, number>();
    for (const f of files)
        for (const [k, v] of f.globals) {
            const name = f.names.get(k.value) ?? "";
            if (!(v instanceof qb.Name) || !name.toUpperCase().startsWith(CHEAT_PREFIX)) continue;
            if (!(f.names.get(v.value) ?? "").toUpperCase().startsWith(CHEAT_PREFIX)) continue;
            out.set(k.value, v.value);
        }
    return out;
}

export interface OwnCheats {
    aliases: ReadonlyMap<number, number>; // cheatAliases
    texts: ReadonlyMap<number, string>; // the names' texts (the flags' - CHEAT_ON_8 - for a file that never named them)
}

// The cheats a career of `game` owns, from its staged scripts folder (undefined: its game's cheats aren't the career's -
// careerOwnsCheats - or the folder has none).
export function ownCheatsOf(folder: string, weights: boolean, game: string | undefined): OwnCheats | undefined {
    if (!careerOwnsCheats(game) || !fs.existsSync(folder)) return undefined;
    const files: qb.QbFile[] = [];
    for (const n of fs.readdirSync(folder).filter((f) => f.toLowerCase().endsWith(".qb")))
        try {
            files.push(new qb.QbFile(fs.readFileSync(path.join(folder, n)), n, weights));
        } catch {
            // (a file the reader can't take)
        }
    const aliases = cheatAliases(files);
    const texts = new Map<number, string>();
    for (const f of files) for (const to of aliases.values()) if (f.names.has(to)) texts.set(to, f.names.get(to)!);
    return { aliases, texts };
}

// Whether the flag a call names stays THUG2's: an option, or a cheat (a career that doesn't own its cheats).
function staysThug2(
    value: scriptPort.Tok,
    shared: ReadonlySet<number>,
    names: ReadonlyMap<number, string>,
    cheats: OwnCheats | undefined,
): boolean {
    if (value.t !== 0x16) return false;
    const name = value.name()!;
    return shared.has(name) || (cheats === undefined && (names.get(name) ?? "").toUpperCase().startsWith(CHEAT_PREFIX));
}

// The source's scripts with every call of the global flag commands the career's (not a structure's key - `Flag =`).
// `names` (checksum -> text) gets the career's commands; returns how many calls changed. `cheats`: the career owns its
// cheats - its CHEAT_* flags are the career's too, and every mention of a cheat's name (a call's flag, a menu row's
// cheat_flag=, a comparison) the flag it stands for (OwnCheats.aliases), as its game resolved the name.
export function ownGlobalFlags(
    source: scriptPort.Source,
    shared: ReadonlySet<number> = sharedFlags(),
    names: Map<number, string> = source.names,
    cheats?: OwnCheats,
): number {
    if (cheats !== undefined)
        for (const body of source.scripts.values())
            for (let k = 0; k < body.length; k++) {
                const tok = body[k]!;
                const to = tok.t === 0x16 ? cheats.aliases.get(tok.name()!) : undefined;
                if (to === undefined) continue;
                body[k] = scriptPort.nameTok(to, tok.i);
                const text = cheats.texts.get(to);
                if (text !== undefined) names.set(to, text);
            }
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
            if (value !== undefined && staysThug2(value, shared, names, cheats)) continue;
            names.set(qb.checksum(own), own);
            body[k] = scriptPort.nameTok(qb.checksum(own), tok.i);
            changed++;
        }
    }
    return changed;
}

// (round T1FLAGS2) The flags a source game sets for every new game: the SetGlobalFlag statements its start-up and its new
// career run outside any condition or loop - startup.qb default_system_startup (THUG1: LEVEL_UNLOCKED_SCH,
// SOUNDS_SONGORDER_RANDOM; THPS4: LEVEL_UNLOCKED_SCH / SF2 / ZOO / CPK...) and skateshop.qb reset_career (THUG1's NEW
// STORY: LEVEL_UNLOCKED_SCH). Each is the career's own (`flags`) unless it is one of THUG2's options (shared - the
// player's setting stays THUG2's: `options`) or a cheat (`cheats` - none in these games' start-ups). A flag is its bit:
// its game's other names of the same number (global_flags.qb - THUG1's LEVEL_UNLOCKED_SCH = 101 is LEVEL_UNLOCKED_NJ's
// bit too, and nine others') are set with it, as the game read them (`aliases`).
export const START_SCRIPTS: readonly { file: string; script: string }[] = [
    { file: "startup.qb", script: "default_system_startup" },
    { file: "skateshop.qb", script: "reset_career" },
];
const GLOBAL_FLAGS_QB = "global_flags.qb";

export interface StartFlags {
    flags: string[]; // the career's, in order (each name once)
    options: string[]; // THUG2's options the start-up sets (left THUG2's)
    cheats: string[];
    aliases: string[]; // the flags among `flags` set as another's other name
    sources: string[]; // "<file> <script>" read
}

type Statement = readonly (readonly [number, Buffer])[];
const BLOCK_OPEN = new Set([0x25, 0x47, 0x20, 0x3c]); // if, if (long), while, switch
const BLOCK_CLOSE = new Set([0x28, 0x4a, 0x21, 0x3d]); // endif, endif (long), repeat, endswitch

// `weights`: the game's script format (career_resolution sourceWeights - THUG1's randoms carry weights).
export function startFlags(folder: string, weights: boolean, shared: ReadonlySet<number> = sharedFlags()): StartFlags {
    const out: StartFlags = { flags: [], options: [], cheats: [], aliases: [], sources: [] };
    if (!fs.existsSync(folder)) return out;
    const byLower = new Map(fs.readdirSync(folder).map((n) => [n.toLowerCase(), n]));
    const read = (file: string): qb.QbFile | undefined => {
        const n = byLower.get(file);
        if (n === undefined) return undefined;
        try {
            return new qb.QbFile(fs.readFileSync(path.join(folder, n)), n, weights);
        } catch {
            return undefined;
        }
    };
    // the flags' numbers (global_flags.qb's integer globals) and the names of each number, in the file's order
    const numbers = new Map<number, number>();
    const ofNumber = new Map<number, number[]>();
    const texts = new Map<number, string>();
    const flagsFile = read(GLOBAL_FLAGS_QB);
    for (const [k, v] of flagsFile?.globals ?? []) {
        if (typeof v !== "number") continue;
        numbers.set(k.value, v);
        ofNumber.set(v, [...(ofNumber.get(v) ?? []), k.value]);
        texts.set(k.value, flagsFile!.names.get(k.value) ?? "");
    }
    const setFlag = qb.checksum("SetGlobalFlag");
    const add = (name: number, text: string, alias: boolean): void => {
        if (shared.has(name)) {
            if (!out.options.includes(text)) out.options.push(text);
        } else if (text.toUpperCase().startsWith(CHEAT_PREFIX)) {
            if (!out.cheats.includes(text)) out.cheats.push(text);
        } else if (!out.flags.includes(text)) {
            out.flags.push(text);
            if (alias) out.aliases.push(text);
        }
    };
    for (const { file, script } of START_SCRIPTS) {
        const f = read(file);
        const statements = f?.scripts.get(qb.checksum(script)) as readonly Statement[] | undefined;
        if (f === undefined || statements === undefined) continue;
        out.sources.push(`${file} ${script}`);
        let depth = 0;
        for (const st of statements) {
            const first = st[0];
            if (first === undefined) continue;
            if (BLOCK_OPEN.has(first[0])) depth++;
            else if (BLOCK_CLOSE.has(first[0])) depth--;
            // (SetGlobalFlag flag = <name>: four tokens)
            const name = (k: number): number | undefined =>
                st[k]?.[0] === 0x16 ? st[k]![1].readUInt32LE(0) : undefined;
            if (depth !== 0 || st.length !== 4 || name(0) !== setFlag || st[2]?.[0] !== 0x07) continue;
            const flag = name(3);
            if (flag === undefined) continue;
            add(flag, f.names.get(flag) ?? texts.get(flag) ?? "", false);
            const n = numbers.get(flag);
            for (const other of n === undefined ? [] : (ofNumber.get(n) ?? []))
                if (other !== flag) add(other, texts.get(other) ?? "", true);
        }
    }
    return out;
}

// The career entry's ` start_flags=[...]` ("" for none).
export function startFlagsText(s: StartFlags): string {
    return s.flags.length ? ` start_flags=[${s.flags.join(" ")}]` : "";
}
