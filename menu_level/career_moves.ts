// NOT ORIGINAL - (round CAREERMOVES) which of THUG2's moves a ported career's game had: its `moves` in the overlay's
// ported_careers entry, which the engine reads (src/game/skate/career_moves.h: a move the game lacked is refused where
// the engine starts it, while the career runs).
//
// The rule: a source game had a move if its own data has what the move is made of - THUG2's tuning values of the move
// in its physics.qb (the engine reads them to make the move: an acid drop's Physics_Acid_Drop_*, a skitch's Skitch_*,
// the spine transfer's Spine_Max_Width...), or for the moves started from a trick list, an entry in the career's own
// trick list (its trick set: the converter's careers/<id>_tricks.qb). Nothing is decided per game: THPS3's and THPS4's
// careers get theirs from their own physics.qb and trick files - the converter stages both.
//
// MOVES is THUG2's side of that: every move class of THUG2's skater, what makes it in THUG2's data (its physics.qb
// names; the trick list), and whether the engine gates it (`gated`: the engine's career_moves.h Move list - the
// moves started by engine code; the others are started from a trick list, so the career's own lists already leave out
// what its game lacked). A gated move is always written (1 / 0); the others too, for the record.

import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";

export interface MoveClass {
    move: string; // the name the engine reads (career_moves.cpp kMoveNames)
    title: string;
    gated: boolean;
    // THUG2's physics.qb names the move's own tuning (any one of them in the source's physics.qb: it had the move)
    physics?: readonly string[];
    // a trick list of the career's trick set with at least one entry
    list?: string;
    // an entry of a trick list whose Params have this flag (THUG2's GroundTricks' ToggleSwitchRegular PowerSlide)
    listFlag?: { list: string; flag: string };
}

export const MOVES: readonly MoveClass[] = [
    {
        move: "acid_drop",
        title: "acid drop",
        gated: true,
        physics: ["Physics_Acid_Drop_Pop_Speed", "Physics_Acid_Drop_Min_Air_Time"],
    },
    { move: "spine_transfer", title: "spine / hip transfer", gated: true, physics: ["Spine_Max_Width"] },
    { move: "skitch", title: "skitching", gated: true, physics: ["Skitch_Max_Distance", "skitch_hold_time"] },
    {
        move: "wallplant",
        title: "wallplant (air and vert: the sticker slap)",
        gated: true,
        physics: ["Physics_Wallplant_Duration", "Physics_vert_wallplant_distance"],
    },
    { move: "wallpush", title: "wall push", gated: true, physics: ["Physics_Wallpush_Speed_Loss"] },
    { move: "natas_spin", title: "Natas spin", gated: true, physics: ["Physics_Natas_Delay", "natas_spin_factor"] },
    {
        move: "point_rail",
        title: "point rail",
        gated: true,
        physics: ["Point_Rail_Speed_Boost", "Physics_Point_Rail_Kick_Upward_Angle"],
    },
    { move: "focus", title: "focus", gated: true, physics: ["focus_time_limit", "focus_button_pressed_time"] },
    {
        move: "walking",
        title: "walking (caveman, ladders, hanging)",
        gated: true,
        physics: ["walk_parameters", "walk_speed", "ladder_move_speed"],
    },
    { move: "revert", title: "revert", gated: false, list: "Reverts" },
    { move: "manual", title: "manual", gated: false, list: "ManualTricks" },
    { move: "lip", title: "lip tricks", gated: false, list: "LipTricks" },
    { move: "flatland", title: "flatland (manual branches)", gated: false, list: "FlatlandBranches" },
    { move: "powerslide", title: "powerslide", gated: false, listFlag: { list: "GroundTricks", flag: "PowerSlide" } },
    { move: "wallride", title: "wallride", gated: false, physics: ["Wall_Ride_Gravity"] },
];

// Every name a .qb defines or sets: its globals and every structure key in them (physics.qb's per-rule structures).
export function namesSet(file: qb.QbFile): Set<number> {
    const out = new Set<number>();
    const walk = (v: QbValue): void => {
        if (v instanceof Struct)
            for (const [k, x] of v.entries) {
                if (k) out.add(k.value);
                walk(x);
            }
        else if (Array.isArray(v)) for (const x of v) walk(x);
    };
    for (const [k, v] of file.globals) {
        out.add(k.value);
        walk(v);
    }
    return out;
}

// Whether a value names `flag` anywhere (an unnamed name item: a flag).
function hasFlag(v: QbValue, flag: number): boolean {
    if (v instanceof Name) return v.value === flag;
    if (v instanceof Struct)
        return (
            v.entries.some(([k, x]) => k === null && hasFlag(x, flag)) ||
            v.entries.some(([k, x]) => k !== null && (x instanceof Struct || Array.isArray(x)) && hasFlag(x, flag))
        );
    if (Array.isArray(v)) return v.some((x) => hasFlag(x, flag));
    return false;
}

export interface MoveRecord {
    move: string;
    title: string;
    gated: boolean;
    had: boolean;
    evidence: string; // what decided it (the name found, or what was looked for)
}

// The career's moves: `own` the names its game's physics.qb sets (namesSet; none: every physics-made move counted as
// THUG2's - had), `tricks` its trick set's fields by checksum (none: every list-made move had), `thug2` THUG2's
// physics.qb names (each physics name MOVES uses must be THUG2's - a typo would decide nothing).
export function careerMoves(
    own: ReadonlySet<number> | undefined,
    tricks: ReadonlyMap<number, QbValue> | undefined,
    thug2: ReadonlySet<number>,
    label: string,
): MoveRecord[] {
    const out: MoveRecord[] = [];
    for (const m of MOVES) {
        if (m.physics !== undefined) {
            for (const n of m.physics)
                if (!thug2.has(qb.checksum(n))) throw new Error(`career_moves: ${n} isn't in THUG2's physics.qb`);
            if (own === undefined) {
                out.push({ ...pick(m), had: true, evidence: "no physics.qb of its own: THUG2's" });
                continue;
            }
            const found = m.physics.find((n) => own.has(qb.checksum(n)));
            out.push({
                ...pick(m),
                had: found !== undefined,
                evidence:
                    found !== undefined
                        ? `${label} physics.qb ${found}`
                        : `${label} physics.qb: none of ${m.physics.join(", ")}`,
            });
        } else if (m.list !== undefined || m.listFlag !== undefined) {
            const list = m.list ?? m.listFlag!.list;
            if (tricks === undefined) {
                out.push({ ...pick(m), had: true, evidence: "no trick set of its own: THUG2's" });
                continue;
            }
            const value = tricks.get(qb.checksum(list));
            const entries = Array.isArray(value) ? value : [];
            const had =
                m.listFlag === undefined
                    ? entries.length > 0
                    : entries.some((e) => hasFlag(e, qb.checksum(m.listFlag!.flag)));
            out.push({
                ...pick(m),
                had,
                evidence: had
                    ? `${label} trick set ${list}${m.listFlag ? ` (an entry with ${m.listFlag.flag})` : ""}`
                    : `${label} trick set: ${list} ${value === undefined ? "none" : m.listFlag ? `has no ${m.listFlag.flag} entry` : "empty"}`,
            });
        }
    }
    return out;
}

function pick(m: MoveClass): { move: string; title: string; gated: boolean } {
    return { move: m.move, title: m.title, gated: m.gated };
}

// The entry's `moves={...}` (every class, 1 / 0).
export function movesNs(moves: readonly MoveRecord[]): string {
    return `moves={${moves.map((m) => `${m.move}=${m.had ? 1 : 0}`).join(" ")}}`;
}
