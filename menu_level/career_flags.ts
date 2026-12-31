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

// A staged scripts folder's .qb reader (by lower-case file name; undefined: no such file, or unreadable).
function folderReader(folder: string, weights: boolean): (file: string) => qb.QbFile | undefined {
    const byLower = new Map(
        fs.existsSync(folder) ? fs.readdirSync(folder).map((n): [string, string] => [n.toLowerCase(), n]) : [],
    );
    return (file) => {
        const n = byLower.get(file.toLowerCase());
        if (n === undefined) return undefined;
        try {
            return new qb.QbFile(fs.readFileSync(path.join(folder, n)), n, weights);
        } catch {
            return undefined;
        }
    };
}

// (round T1FLAGS3) One flag per bit. A game that numbers its global flags (global_flags.qb `NAME = <n>` - THUG1, THPS4)
// keeps a flag as its bit: every name of that number is the same flag (THUG1's LEVEL_UNLOCKED_SCH = 101 is
// LEVEL_UNLOCKED_NJ's bit, and nine other names'; a script that sets SCH opens the level list's NJ). The career's
// flags are kept by name (the engine's PortedCareer_SetFlag...), so the career's entry names, for each such bit, the one
// name the engine keeps it by (`flag_names={<other name>=<its name> ...}`, career_flags flagNamesText): every read and
// write of another name - its layers', the converter's story scripts', a start flag's, a cheat's - is that flag.
// Which names are flags: a name the game's scripts use as one (a Set/UnSet/GetGlobalFlag call's flag=) or a name they
// never mention (only the table has it); a name they use otherwise (THUG1's GOAL_LETTER_K = 60 is a goal's number, the
// level flag commands' and the goal manager's, not SKATESHOP_JUST_GOT_LEVEL4_GOAL's bit) is no flag's other name. A
// bit's name: its first name the scripts use as a flag, in the table's order. THUG2's options' names (shared - the
// player's settings, career_shared_flags.json) are never merged with a career flag: THUG1's 406 SCREEN_MODE_STANDARD /
// MOVIE_UNLOCKED_KONA and 421-424 NO_G_DISPLAY_BALANCE, FLAG_G_EXPERT_MODE_* / CHEAT_ON_20-23 share bits in THUG1 (its
// KONA movie cheat set the screen mode's bit); the option stays the player's, the career's name its own flag (`apart`).
// THPS3 keeps its flags by name (its game's career copy by name - not numbered here).
export const NUMBERED_FLAG_GAMES: ReadonlySet<string> = new Set(["THUG1", "THPS4"]);
export const numbersItsFlags = (game: string | undefined): boolean =>
    NUMBERED_FLAG_GAMES.has((game ?? "").toUpperCase());

export interface FlagBits {
    names: Map<string, string>; // a flag's other name -> the bit's name
    numbers: Map<string, number>; // every name of the table -> its number
    order: string[]; // the table's names, in its order
    flagUsed: Set<string>; // the names the scripts use as a flag
    apart: string[]; // "<n>: <names>" - bits whose names include one of THUG2's options (not merged)
}

const GLOBAL_FLAG_CALLS = new Set(["SetGlobalFlag", "UnSetGlobalFlag", "GetGlobalFlag"].map(qb.checksum));

// The names a statement's global flag calls name (flag=<name>; a call's arguments end with its line).
function flagCallNames(line: readonly (readonly [number, Buffer])[], out: Set<number>, at?: Set<number>): void {
    for (let k = 0; k < line.length; k++) {
        const t = line[k]!;
        if (t[0] !== 0x16 || !GLOBAL_FLAG_CALLS.has(t[1].readUInt32LE(0)) || line[k + 1]?.[0] === 0x07) continue;
        for (let j = k + 1; j < Math.min(line.length - 2, k + 1 + ARGUMENT_WINDOW); j++) {
            const a = line[j]!;
            if (a[0] === 0x16 && a[1].readUInt32LE(0) === FLAG_KEY && line[j + 1]![0] === 0x07) {
                const v = line[j + 2]!;
                if (v[0] === 0x16) {
                    out.add(v[1].readUInt32LE(0));
                    at?.add(j + 2);
                }
                break;
            }
        }
    }
}

function valueNames(v: qb.QbValue, out: Set<number>): void {
    if (v instanceof qb.Name) out.add(v.value);
    else if (Array.isArray(v)) for (const x of v) valueNames(x, out);
    else if (v instanceof qb.Struct) for (const [, x] of v.entries) valueNames(x, out);
}

export function flagBits(
    folder: string,
    weights: boolean,
    game: string | undefined,
    shared: ReadonlySet<number> = sharedFlags(),
): FlagBits {
    const out: FlagBits = { names: new Map(), numbers: new Map(), order: [], flagUsed: new Set(), apart: [] };
    if (!numbersItsFlags(game) || !fs.existsSync(folder)) return out;
    const table = folderReader(folder, weights)(GLOBAL_FLAGS_QB);
    if (table === undefined) return out;
    const text = (k: number): string => table.names.get(k) ?? "";
    for (const [k, v] of table.globals)
        if (typeof v === "number" && text(k.value) !== "") {
            out.numbers.set(text(k.value), v);
            out.order.push(text(k.value));
        }
    // (the scripts' uses: as a flag, and any other mention)
    const asFlag = new Set<number>();
    const mentioned = new Set<number>();
    for (const n of fs.readdirSync(folder).filter((f) => f.toLowerCase().endsWith(".qb"))) {
        if (n.toLowerCase() === GLOBAL_FLAGS_QB) continue;
        let f: qb.QbFile;
        try {
            f = new qb.QbFile(fs.readFileSync(path.join(folder, n)), n, weights);
        } catch {
            continue;
        }
        for (const statements of f.scripts.values())
            for (const line of statements) {
                const at = new Set<number>();
                flagCallNames(line, asFlag, at);
                line.forEach((t, j) => {
                    if (t[0] === 0x16 && !at.has(j)) mentioned.add(t[1].readUInt32LE(0));
                });
            }
        for (const [, v] of f.globals) valueNames(v, mentioned);
    }
    for (const name of out.order) if (asFlag.has(qb.checksum(name))) out.flagUsed.add(name);
    const byNumber = new Map<number, string[]>();
    for (const name of out.order)
        byNumber.set(out.numbers.get(name)!, [...(byNumber.get(out.numbers.get(name)!) ?? []), name]);
    for (const [bit, all] of byNumber) {
        if (all.length < 2) continue;
        const own = all.filter((s) => !shared.has(qb.checksum(s)));
        const members = own.filter((s) => out.flagUsed.has(s) || !mentioned.has(qb.checksum(s)));
        const first = members.find((s) => out.flagUsed.has(s));
        if (own.length < all.length && all.some((s) => out.flagUsed.has(s))) out.apart.push(`${bit}: ${all.join(" ")}`);
        if (first === undefined) continue;
        for (const s of members) if (s !== first) out.names.set(s, first);
    }
    return out;
}

// A name as the career keeps it: its bit's name (FlagBits.names), or itself.
export const bitName = (bits: FlagBits | undefined, name: string): string => bits?.names.get(name) ?? name;

// (round PORTGAP 5) The game's own copies of its flag constants (core scopedGlobalName: `thug1_global_LEVEL_UNLOCKED_SE`)
// as other names of the flags. A source global a converted script names is written under the game's own name for it; a flag
// command's own flag= keeps the flag's name (core namesGlobalFlag), but a flag also travels as a value - a parameter
// (THPS3's `UnlockSecretLvl S_Flag=LEVEL_UNLOCKED_WAREHOUSE`), a list's field (THPS4's movie_info `flag=`) - and ends in a
// flag command all the same. So every flag constant's copy is the flag: `<id>_global_<name>` -> its bit's name. Which are
// flag constants: the numbers of each file that defines a flag the scripts use (global_flags.qb, cheats.qb, THPS3's
// goal_scripts.qb) - a number of such a file that is no flag is never given to a flag command, its row never read.
export function scopedFlagNames(folder: string, weights: boolean, id: string, bits?: FlagBits): Map<string, string> {
    const out = new Map<string, string>();
    if (!fs.existsSync(folder)) return out;
    const used = new Set<number>();
    const numbers: { names: string[]; keys: Set<number> }[] = [];
    for (const n of fs.readdirSync(folder).filter((f) => f.toLowerCase().endsWith(".qb"))) {
        let f: qb.QbFile;
        try {
            f = new qb.QbFile(fs.readFileSync(path.join(folder, n)), n, weights);
        } catch {
            continue;
        }
        for (const statements of f.scripts.values()) for (const line of statements) flagCallNames(line, used);
        const keys = [...f.globals].filter(([, v]) => typeof v === "number").map(([k]) => k.value);
        numbers.push({ names: keys.flatMap((k) => f.names.get(k) ?? []), keys: new Set(keys) });
    }
    for (const file of numbers) {
        if (![...file.keys].some((k) => used.has(k))) continue;
        for (const name of file.names) out.set(scriptPort.scopedGlobalName(id, name), bitName(bits, name));
    }
    return out;
}

// The career entry's ` flag_names={<other name>=<the bit's name> ...}` ("" for none).
export function flagNamesText(bits: FlagBits, scoped: ReadonlyMap<string, string> = new Map()): string {
    const names = [...bits.names, ...scoped];
    if (names.length === 0) return "";
    return ` flag_names={${names.map(([a, b]) => `${a}=${b}`).join(" ")}}`;
}

// (round T1FLAGS3) What a new career keeps: THUG1's new story (skateshop.qb reset_career) clears only the flags its
// CLEAR_GLOBAL_FLAGS list numbers - and those only while none of the GAME_COMPLETED_* flags it tests is set (`if !
// GetGlobalFlag flag=GAME_COMPLETED_TOO_EASY` ... around the loop's UnSetGlobalFlag) - and the ones it unsets outright
// (GOT_ALL_GOALS, CAREER_STARTED); every other global flag stays: cheats, movies, skaters, boards unlocked... (its engine's
// CareerReset - THUG1.exe 0x00519D80 - clears the levels' goals and first 64 level flags, never a global flag). The
// rule is read from the script: its depth-0 UnSetGlobalFlag flag=<name> statements (`always`), the list its
// ArrayContains array= names (`listed` - each number's flag), the flags its GetGlobalFlag tests between that and the
// loop's UnSetGlobalFlag (`unless`); `keep` is every flag of the game's table (each bit once, by its name; THUG2's
// options never - the player's) but the `always` ones. THPS4's reset_career unsets every one of its 512 flags (a counter
// over them, no list - `all`): nothing kept, as a game without reset_career (THPS3: its new career is a new save - its
// ResetSkaterProfile, the created skater's, is Create-a-Skater's) - its new career starts with nothing kept.
export interface NewCareerFlags {
    keep: string[];
    listed: string[];
    unless: string[];
    always: string[];
    source: string; // "<file> <script>" ("" - none)
    notFlags: string[]; // the list's numbers no career flag has (only THUG2's options' names)
    all: boolean; // it clears every flag (THPS4's: `UnSetGlobalFlag flag=<index>` over all 512) - nothing kept
}
const NEW_CAREER = { file: "skateshop.qb", script: "reset_career" };

export function newCareerFlags(
    folder: string,
    weights: boolean,
    bits: FlagBits,
    shared: ReadonlySet<number> = sharedFlags(),
): NewCareerFlags {
    const out: NewCareerFlags = { keep: [], listed: [], unless: [], always: [], source: "", notFlags: [], all: false };
    const read = folderReader(folder, weights);
    const f = read(NEW_CAREER.file);
    const statements = f?.scripts.get(qb.checksum(NEW_CAREER.script)) as readonly Statement[] | undefined;
    const table = read(GLOBAL_FLAGS_QB);
    if (f === undefined || statements === undefined || table === undefined || bits.order.length === 0) return out;
    out.source = `${NEW_CAREER.file} ${NEW_CAREER.script}`;
    const text = (k: number): string => f.names.get(k) ?? table.names.get(k) ?? "";
    const own = (s: string): boolean => !shared.has(qb.checksum(s));
    const add = (list: string[], s: string): void => {
        const b = bitName(bits, s);
        if (own(b) && !list.includes(b)) list.push(b);
    };
    const u = (t: readonly [number, Buffer] | undefined): number | undefined =>
        t?.[0] === 0x16 ? t[1].readUInt32LE(0) : undefined;
    const unset = qb.checksum("UnSetGlobalFlag");
    const getFlag = qb.checksum("GetGlobalFlag");
    const contains = qb.checksum("ArrayContains");
    const arrayKey = qb.checksum("array");
    let depth = 0;
    let inLoop = false;
    for (const st of statements) {
        const first = st[0];
        if (first === undefined) continue;
        if (BLOCK_OPEN.has(first[0])) depth++;
        else if (BLOCK_CLOSE.has(first[0])) depth--;
        const at = st.findIndex((t) => u(t) === contains);
        if (at >= 0) {
            const k = st.findIndex((t, j) => j > at && u(t) === arrayKey && st[j + 1]?.[0] === 0x07);
            const list = k < 0 ? undefined : table.globals.find(([g]) => g.value === u(st[k + 2]))?.[1];
            if (Array.isArray(list)) {
                for (const n of list) {
                    if (typeof n !== "number") continue;
                    const names = bits.order.filter((s) => bits.numbers.get(s) === n);
                    const flag = names.map((s) => bitName(bits, s)).find(own);
                    if (flag === undefined) out.notFlags.push(`${n} (${names.join(" ") || "no name"})`);
                    else if (!out.listed.includes(flag)) out.listed.push(flag);
                }
                inLoop = true;
            }
        }
        if (inLoop) {
            for (let j = 0; j + 3 < st.length; j++)
                if (u(st[j]) === getFlag && st[j + 2]?.[0] === 0x07 && u(st[j + 3]) !== undefined)
                    add(out.unless, text(u(st[j + 3])!));
            if (u(first) === unset) inLoop = false;
        } else if (u(first) === unset && st[2]?.[0] === 0x07 && st[3]?.[0] === 0x2d) {
            // (an UnSetGlobalFlag of a counter outside a list's test: every flag - THPS4's reset_career clears its 512)
            out.all = true;
        } else if (depth === 0 && st.length === 4 && u(first) === unset && st[2]?.[0] === 0x07) {
            const flag = u(st[3]);
            if (flag !== undefined) add(out.always, text(flag));
        }
    }
    if (out.all) return out;
    for (const s of bits.order) {
        const b = bitName(bits, s);
        if (own(b) && !out.always.includes(b) && !out.keep.includes(b)) out.keep.push(b);
    }
    return out;
}

// The career entry's ` new_career={keep=[...] listed=[...] unless=[...]}` ("" - nothing kept).
export function newCareerText(n: NewCareerFlags): string {
    if (n.source === "" || n.keep.length === 0) return "";
    return ` new_career={keep=[${n.keep.join(" ")}] listed=[${n.listed.join(" ")}] unless=[${n.unless.join(" ")}]}`;
}

// `weights`: the game's script format (career_resolution sourceWeights - THUG1's randoms carry weights). `bits`
// (round T1FLAGS3): a numbered game's - a flag is set by its bit's name only, the engine reads its other names as it.
export function startFlags(
    folder: string,
    weights: boolean,
    shared: ReadonlySet<number> = sharedFlags(),
    bits?: FlagBits,
): StartFlags {
    const out: StartFlags = { flags: [], options: [], cheats: [], aliases: [], sources: [] };
    if (!fs.existsSync(folder)) return out;
    const read = folderReader(folder, weights);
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
            const own = f.names.get(flag) ?? texts.get(flag) ?? "";
            if (bits !== undefined && bits.order.length > 0) {
                // (one flag per bit: its name)
                add(qb.checksum(bitName(bits, own)), bitName(bits, own), false);
                continue;
            }
            add(flag, own, false);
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
