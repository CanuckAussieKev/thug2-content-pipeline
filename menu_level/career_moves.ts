// NOT ORIGINAL - (round CAREERMOVES) which of THUG2's moves a ported career's game had: its `moves` in the overlay's
// ported_careers entry, which the engine reads (src/game/skate/career_moves.h: a move the game lacked is refused at
// its one start point while the career runs).
//
// THUG2's moves are not a list kept by hand. auditStarts enumerates, from THUG2's own skater scripts, every point a
// move can start: each exception the scripts set (Ex=: the engine's events - a wallplant, a skitch, a walking state's
// change - that start a script) and each script that reads the pad itself (Held / Released / Pressed...: the freak
// out's button mash, the pressure stance's L2...). Every one must be claimed by a move class here (`starts`) or be
// in NOT_MOVES (a bail's reaction, a goal's event: nothing the player starts) - make_menu_level fails on one that
// isn't, so a move THUG2 has can't be missed. The engine's own start points (C++ pad reads) are in `starts` as
// engine:<function> - the list in career_moves.h.
//
// What is NOT here (round CAREERTRICKS): every move a table or a trick structure starts - flips, grabs, the flips and
// rolls, reverts, manuals, lip tricks, flatland, powerslides, the extra tricks, skate-to-walk. The career's trick
// namespace is closed (career_tricks.ts: only its game's move tables and tricks; THUG2's tables it had none of empty,
// THUG2's tricks absent), so those need no class: their start points are TRICK_NAMESPACE_STARTS. The classes below are
// the start points outside that namespace - THUG2's C++ and THUG2's own skater scripts, which still run in a career -
// each with the fact of THUG2's that makes the move (its tuning value in physics.qb, its command), looked for in the
// source game's own data.
//
// The rule: a source game had a move if its own data has what the move is made of - THUG2's tuning values of the move
// in its physics.qb (an acid drop's Physics_Acid_Drop_*, a skitch's Skitch_*...) or THUG2's commands that make it in
// the source game's own scripts (the freak out's GetSpazzFactor...). Nothing is decided per game or level: THPS3's and
// THPS4's careers get theirs from their own files - the converter stages them.
//
// `refusal` is how the engine refuses a lacked move: "engine" - career_moves.h's Move (move_allowed at the start
// point), "switch" - THUG2's own off switch for it (a global flag constant, `switchFlag`), read as on while the career
// runs, "none" - every source game has it; careerMoves fails if one lacks it (a move with no refusal can't go unrefused).

import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { installPath } from "../install_path.ts";

export interface MoveClass {
    move: string; // the name the engine reads (career_moves.cpp kMoveNames, for refusal "engine")
    title: string;
    // (round CAREERRULES) the CAREER RULES screen's words for the switch that brings the move back in a career whose
    // game lacked it - every move the engine refuses (refusal "engine" / "switch") has one; a move made only from a trick
    // list has none: the career's trick lists aren't switchable (its goals name their tricks)
    rule?: string;
    refusal: "engine" | "switch" | "none";
    // THUG2's global flag constant that turns the move off (refusal "switch")
    switchFlag?: string;
    // what makes the move - the first of these the class has decides:
    // THUG2's physics.qb names of the move's own tuning (any one in the source's physics.qb: it had the move)
    physics?: readonly string[];
    // THUG2's commands / scripts that make the move (any one named in the source game's scripts: it had it)
    scripts?: readonly string[];
    // THUG2's start points of the move: ex:<exception>, script:<script reading the pad>, member:<command>,
    // list:<move table> (the closed trick namespace empties it too), engine:<C++ function>
    starts: readonly string[];
}

const WALKING_STATES = [
    "Rail",
    "Run",
    "Stand",
    "Skid",
    "Land",
    "Air",
    "Jump",
    "Ride",
    "Hang",
    "Ladder",
    "WalkOffEdge",
    "DropToHang",
    "HangMoveLeft",
    "HangMoveRight",
    "PullUpFromHang",
    "LadderOntoBottom",
    "LadderOntoTop",
    "LadderMoveUp",
    "LadderMoveDown",
    "LadderOffBottom",
    "LadderOffTop",
    "Trigger_L1",
    "Trigger_L2",
    "Release_X",
    "JumpRequested",
    "RunTimerUp",
];

export const MOVES: readonly MoveClass[] = [
    {
        move: "acid_drop",
        rule: "ACID DROPS",
        title: "acid drop",
        refusal: "engine",
        physics: ["Physics_Acid_Drop_Pop_Speed", "Physics_Acid_Drop_Min_Air_Time"],
        starts: ["ex:AcidDrop", "engine:find_acid_drop"],
    },
    {
        move: "spine_transfer",
        rule: "SPINE TRANSFERS",
        title: "spine / hip transfer",
        refusal: "engine",
        physics: ["Spine_Max_Width"],
        starts: ["engine:try_spine_transfer"],
    },
    {
        move: "skitch",
        rule: "SKITCHING",
        title: "skitching",
        refusal: "engine",
        physics: ["Skitch_Max_Distance", "skitch_hold_time"],
        starts: ["ex:Skitched", "ex:SkitchLeft", "ex:SkitchRight", "script:Skitch", "engine:try_start_skitch"],
    },
    {
        // (round T1DIFFS2) the air wallplant only: THUG1 had it (Physics_Wallplant_Duration) but neither the vert one
        // nor the sticker slap - THUG.exe has no vert plant step and no TaggingControl
        move: "wallplant",
        rule: "WALLPLANTS",
        title: "wallplant (from the air, and walking)",
        refusal: "engine",
        physics: ["Physics_Wallplant_Duration"],
        starts: ["ex:Wallplant", "engine:wall_plant"],
    },
    {
        move: "vert_wallplant",
        rule: "VERT WALLPLANTS",
        title: "vert wallplant (planted from vert air, with its sticker)",
        refusal: "engine",
        physics: ["Physics_vert_wallplant_distance"],
        starts: ["ex:Vert_Wallplant", "engine:vert_wallplant"],
    },
    {
        move: "sticker_slap",
        rule: "STICKER SLAPS",
        title: "sticker slap (the sticker a wallplant leaves)",
        refusal: "engine",
        physics: ["sticker_feeler_length"],
        starts: ["engine:wall_plant's slap_sticker"],
    },
    {
        move: "wallpush",
        rule: "WALL PUSHES",
        title: "wall push",
        refusal: "engine",
        physics: ["Physics_Wallpush_Speed_Loss"],
        starts: ["ex:WallPush", "engine:wall_push_off"],
    },
    {
        move: "natas_spin",
        rule: "NATAS SPINS",
        title: "Natas spin (point rail spin)",
        refusal: "engine",
        physics: ["Physics_Natas_Delay", "natas_spin_factor"],
        starts: ["ex:PointRailSpin", "script:ExitPointRailSpin", "engine:start_grind"],
    },
    {
        move: "point_rail",
        rule: "POINT RAILS",
        title: "point rail",
        refusal: "engine",
        physics: ["Point_Rail_Speed_Boost", "Physics_Point_Rail_Kick_Upward_Angle"],
        starts: ["ex:PointRail", "engine:can_grind_rail"],
    },
    {
        move: "focus",
        rule: "FOCUS",
        title: "focus",
        refusal: "engine",
        physics: ["focus_time_limit", "focus_button_pressed_time"],
        starts: ["engine:update_focus_button"],
    },
    {
        move: "projectile",
        rule: "THROWING",
        title: "throwing",
        refusal: "engine",
        physics: ["Physics_Projectile_Targeting_Dist", "Physics_Projectile_Targeting_Angle"],
        starts: ["engine:update_projectiles"],
    },
    {
        move: "pressure",
        rule: "PRESSURE",
        title: "pressure stance",
        refusal: "engine",
        scripts: ["PressureOn", "InPressure"],
        starts: ["member:PressureOn", "script:WaitWhilstChecking_ForPressure"],
    },
    {
        move: "created_trick",
        rule: "CREATED TRICKS",
        title: "created tricks (Create-A-Trick)",
        refusal: "engine",
        scripts: ["CreateATrick"],
        starts: ["script:spawned_trick_anim", "engine:MoveExecutor trick slot"],
    },
    {
        // (round PHYS3) THUG2's air update turns the skater upright with both triggers held (0x00504B40); THPS3.exe's air
        // update (0x004A25A0) has no such step, THPS4.exe's calls its 0x004B8870 - which reads this stat
        move: "recover_in_air",
        rule: "AIR RECOVERY",
        title: "recovering upright in the air (both triggers)",
        refusal: "engine",
        physics: ["Physics_recover_rate_stat"],
        starts: ["engine:recover_in_air"],
    },
    {
        // (round PHYS3) rolling backwards THUG2's engine turns the skater round by these scripts (in a manual the
        // manual turnaround's spin to face the velocity, in a balance BoardRotate and the nollie manual swap); THPS3.exe
        // 0x0049D740 / THPS4.exe 0x004BA3F0 turn it round and toggle its flip with no script
        move: "turnaround",
        rule: "MANUAL TURNAROUNDS",
        title: "turnarounds rolling backwards (THUG2's turn-round scripts, the manual turnaround)",
        refusal: "engine",
        scripts: ["manual_turnaround", "flip_skating_backwards"],
        starts: ["engine:turn_round_if_backwards"],
    },
    {
        // (round PHYS4) THUG2's transfer search takes a hip (a vert face not facing back at the wall left) and runs
        // SkaterAwardHipTransfer for it; THPS3.exe had no transfer, THPS4.exe's search (0x004B93A0) takes only a face
        // facing against the wall's and runs SkaterAwardTransfer - neither game's scripts name the hip's script
        move: "hip_transfer",
        rule: "HIP TRANSFERS",
        title: "hip transfer",
        refusal: "engine",
        scripts: ["SkaterAwardHipTransfer"],
        starts: ["engine:find_vert_target (a hip)"],
    },
    {
        move: "walking",
        rule: "WALKING",
        title: "walking (caveman, skate to walk, ladders, hanging / shimmying, tagging, walking wallplant)",
        refusal: "switch",
        switchFlag: "FLAG_EXPERT_MODE_NO_WALKING",
        physics: ["walk_parameters", "walk_speed", "ladder_move_speed"],
        starts: [...WALKING_STATES.map((s) => `ex:${s}`), "list:SkateToWalkTricks"],
    },
    {
        move: "freak_out",
        rule: "FREAK OUT",
        title: "freak out",
        refusal: "switch",
        switchFlag: "TANTRUM_OFF",
        scripts: ["GetSpazzFactor", "TantrumOn", "EnterTantrum"],
        starts: ["script:TantrumCheck"],
    },
    {
        move: "push_brake",
        title: "pushing, crouching, braking (hand brake, cess slide)",
        refusal: "none",
        physics: ["Physics_Brake_Acceleration"],
        starts: [
            "script:OnGroundAi",
            "script:OnGroundNollieAI",
            "script:DoCrouch_slope",
            "script:OnGround_AutoKickOff_UpHill",
            "script:OnGround_AutoKickOff_Flat",
            "script:HandBrake",
            "script:startskate",
            "engine:should_brake",
        ],
    },
    {
        move: "grind",
        title: "grinds and slides",
        refusal: "none",
        physics: ["Rail_Max_Snap"],
        starts: ["ex:OffRail", "ex:SkaterEnterRail", "script:SkateInOrBail", "engine:try_grind"],
    },
    {
        move: "wallride",
        title: "wallride",
        refusal: "none",
        physics: ["Wall_Ride_Gravity"],
        starts: ["ex:WallRideLeft", "ex:WallRideRight", "engine:check_wall_ride"],
    },
    { move: "carplant", title: "car plant", refusal: "none", scripts: ["Carplant"], starts: ["ex:Carplant"] },
];

// THUG2's skater exceptions and pad-reading scripts that start nothing of the player's own (auditStarts).
const BAIL = "a bail's or a fall's reaction, not a move";
const FLOW = "the game's or a goal's flow, not a move";
const VEHICLE =
    "driving a skater vehicle - only a THUG2 goal's vehicle_params or THUG2's skater swap starts one, no ported career's goal";
export const NOT_MOVES: ReadonlyMap<string, string> = new Map([
    ...[
        "CarBail",
        "FlailHitWall",
        "FlailLeft",
        "FlailRight",
        "SkaterCollideBail",
        "MadeOtherSkaterBail",
        "GroundGone",
    ].map((e): [string, string] => [`ex:${e}`, BAIL]),
    ["ex:Landed", "the end of a grind, lip trick, manual or wallride (the move's own script sets it)"],
    ["ex:OffMeterTop", "a balance's end (grind, lip, manual) - a bail"],
    ["ex:OffMeterBottom", "a balance's end (grind, lip, manual) - a bail"],
    ...[
        "RunHasEnded",
        "GoalHasEnded",
        "LostGame",
        "WonGame",
        "SkaterExitCombo",
        "KillingSkater",
        "DumpSkaterEventHandlerTable",
        "OnSkaterStateChange",
        "OnSkaterPhysicsStateChange",
        "OnSkaterTerrainChange",
        "ShowRunTimer",
        "HideRunTimer",
        "ObjectInAvoidRadius",
    ].map((e): [string, string] => [`ex:${e}`, FLOW]),
    ...[
        "ShoppingCart_OnGround_Loop",
        "veh_OnGroundAI",
        "veh_blendturnanims",
        "CarMode_OnGround_Loop",
        "veh_handbrake",
        "Vehicle_Airborne",
        "WaitAnimFinishedOrVehicleTrick",
        "vehicle_grab_trick",
        "vehicle_manual2",
    ].map((s): [string, string] => [`script:${s}`, VEHICLE]),
]);

// (round CAREERTRICKS) THUG2's start points that start only what a move table or trick structure holds: the career's
// closed trick namespace decides them (career_tricks.ts - its game's tables and tricks, THUG2's empty or absent), so no
// move class selects them. (These replaced round CAREERMOVES's list-made classes - ground, air, revert, manual, lip,
// flatland, powerslide - which only recorded what the career's own lists already decided.)
const TABLES = "starts only what the career's move tables / trick structures hold - its game's (career_tricks.ts)";
export const TRICK_NAMESPACE_STARTS: ReadonlyMap<string, string> = new Map(
    [
        "ex:Ollied", // (Ollie: JumpTricks / GroundTricks)
        "script:ToggleSwitchRegular", // (a GroundTricks entry's script)
        "script:GrabTrick", // (an AirTricks entry's script)
        "script:HoldAbleFlipTrick", // (FlipTrick's held flips: the trick structure's Params)
        "script:Airborne", // (SetSkaterAirTricks: AirTricks, the specials, the extra tricks)
    ].map((s): [string, string] => [s, TABLES]),
);

// The pad-reading commands a script uses to start a move itself.
const PAD_READS = [
    "Held",
    "Released",
    "Pressed",
    "HeldLongerThan",
    "ControllerPressed",
    "LeftPressed",
    "RightPressed",
    "UpPressed",
    "DownPressed",
];

export interface StartAudit {
    starts: Map<string, string[]>; // start point -> where THUG2 has it (scripts / "a table")
    unclaimed: string[]; // starts neither a move class nor NOT_MOVES claims
}

// Every move start point in THUG2's skater scripts (the .qb files of Data\pre\qb_scripts.prx under skater\): the
// exceptions they set and the scripts that read the pad. `files` [name, data] of THUG2's script files.
export function auditStarts(files: Iterable<readonly [string, Uint8Array]>): StartAudit {
    const pads = new Set(PAD_READS.map(qb.checksum));
    const ex = qb.checksum("Ex");
    const names = new Map<number, string>();
    const found = new Map<string, Set<number | null>>();
    const add = (key: number, kind: string, where: number | null): void => {
        const k = `${kind}:${key}`;
        const set = found.get(k) ?? new Set<number | null>();
        set.add(where);
        found.set(k, set);
    };
    for (const [name, data] of files) {
        if (!/(^|[\\/])skater[\\/]/i.test(name)) continue;
        const toks = [...qb.tokens(data, true)];
        let script: number | null = null;
        toks.forEach(([, t, p], k) => {
            if (t === 0x2b)
                names.set(
                    p.readUInt32LE(0),
                    p
                        .subarray(4)
                        .toString("latin1")
                        .replace(/\0[\s\S]*$/, ""),
                );
            if (t === 0x23 && toks[k + 1]?.[1] === 0x16) script = toks[k + 1]![2].readUInt32LE(0);
            else if (t === 0x24) script = null;
            else if (t === 0x16) {
                const v = p.readUInt32LE(0);
                if (script !== null && pads.has(v)) add(script, "script", null);
                if (v === ex && toks[k + 1]?.[1] === 0x07 && toks[k + 2]?.[1] === 0x16)
                    add(toks[k + 2]![2].readUInt32LE(0), "ex", script);
            }
        });
    }
    const text = (c: number): string => names.get(c) ?? `#"0x${c.toString(16).padStart(8, "0")}"`;
    const keyOf = (start: string): string => {
        const at = start.indexOf(":");
        return `${start.slice(0, at)}:${qb.checksum(start.slice(at + 1))}`;
    };
    const claimed = new Set(
        [...MOVES.flatMap((m) => m.starts), ...NOT_MOVES.keys(), ...TRICK_NAMESPACE_STARTS.keys()].map(keyOf),
    );
    const starts = new Map<string, string[]>();
    const unclaimed: string[] = [];
    for (const [k, where] of found) {
        const [kind, value] = k.split(":") as [string, string];
        const key = `${kind}:${text(Number(value))}`;
        starts.set(
            key,
            [...where].map((w) => (w === null ? (kind === "ex" ? "a table" : "") : text(w))).filter((w) => w !== ""),
        );
        if (!claimed.has(k)) unclaimed.push(key);
    }
    return { starts, unclaimed: unclaimed.sort() };
}

// THUG2's script files, [name, data] (Data\pre\qb_scripts.prx).
export function thug2ScriptFiles(game: string): (readonly [string, Uint8Array])[] {
    return [...prx.entries(installPath(game, "Data", "pre", "qb_scripts.prx"), (n) => n.toLowerCase().endsWith(".qb"))];
}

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

export interface MoveRecord {
    move: string;
    title: string;
    rule?: string;
    refusal: MoveClass["refusal"];
    switchFlag?: string;
    had: boolean;
    evidence: string; // what decided it (the name found, or what was looked for)
}

// The career's moves: `own` the names its game's physics.qb sets (namesSet; none: every physics-made move counted as
// THUG2's - had), `scripts` every name
// its game's scripts use (none: every script-made move had), `thug2` THUG2's physics.qb names (each physics name
// MOVES uses must be THUG2's - a typo would decide nothing).
export function careerMoves(
    own: ReadonlySet<number> | undefined,
    scripts: ReadonlySet<number> | undefined,
    thug2: ReadonlySet<number>,
    label: string,
): MoveRecord[] {
    const out: MoveRecord[] = [];
    for (const m of MOVES) {
        let had: boolean;
        let evidence: string;
        if (m.physics !== undefined) {
            for (const n of m.physics)
                if (!thug2.has(qb.checksum(n))) throw new Error(`career_moves: ${n} isn't in THUG2's physics.qb`);
            const found = own === undefined ? undefined : m.physics.find((n) => own.has(qb.checksum(n)));
            had = own === undefined || found !== undefined;
            evidence =
                own === undefined
                    ? "no physics.qb of its own: THUG2's"
                    : found !== undefined
                      ? `${label} physics.qb ${found}`
                      : `${label} physics.qb: none of ${m.physics.join(", ")}`;
        } else if (m.scripts !== undefined) {
            const found = scripts === undefined ? undefined : m.scripts.find((n) => scripts.has(qb.checksum(n)));
            had = scripts === undefined || found !== undefined;
            evidence =
                scripts === undefined
                    ? "no scripts of its own: THUG2's"
                    : found !== undefined
                      ? `${label} scripts use ${found}`
                      : `${label} scripts: none of ${m.scripts.join(", ")}`;
        } else throw new Error(`career_moves: ${m.move} says nothing it is made of`);
        if (!had && m.refusal === "none")
            throw new Error(
                `career_moves: ${label} lacked ${m.move} (${evidence}), which the engine has no way to refuse`,
            );
        out.push({
            move: m.move,
            title: m.title,
            ...(m.rule !== undefined ? { rule: m.rule } : {}),
            refusal: m.refusal,
            ...(m.switchFlag !== undefined ? { switchFlag: m.switchFlag } : {}),
            had,
            evidence,
        });
    }
    return out;
}

// The start commands (member:<command> starts) of the engine-refused moves a game whose scripts use `scripts` (every
// name) lacked by its scripts' evidence - a THUG2 script that runs one is replaced by the game's own in its trick set
// (career_tricks.ts).
export function refusedCommands(scripts: ReadonlySet<number>): Set<number> {
    const out = new Set<number>();
    for (const m of MOVES) {
        if (m.refusal !== "engine" || m.physics !== undefined || m.scripts === undefined) continue;
        if (m.scripts.some((n) => scripts.has(qb.checksum(n)))) continue;
        for (const s of m.starts) if (s.startsWith("member:")) out.add(qb.checksum(s.slice("member:".length)));
    }
    return out;
}

// The entry's `moves={...}`: every class 1 / 0, and `switches` - THUG2's off switches of the lacked "switch" moves, by
// move (round CAREERRULES: the engine lets a move's switch go when the player switches the move back on).
export function movesNs(moves: readonly MoveRecord[]): string {
    const switches = moves.filter((m) => !m.had && m.switchFlag !== undefined);
    const text = switches.map((m) => `${m.move}=${m.switchFlag!}`).join(" ");
    return `moves={${moves.map((m) => `${m.move}=${m.had ? 1 : 0}`).join(" ")}${switches.length ? ` switches={${text}}` : ""}}`;
}

// (round CAREERRULES) The career's rules - its CAREER RULES screen's switches, the engine's game/skate/career_rules.h:
// one for each move its game lacked that the engine refuses (MOVES order), then THUG2's HUD when the career has a HUD of
// its own, then THUG2's physics (and stats) when it has physics or stats of its own. Nothing else is switchable.
export interface RuleRecord {
    rule: string;
    text: string;
}
export function careerRules(
    moves: readonly MoveRecord[] | undefined,
    own: { hud: boolean; physics: boolean },
): RuleRecord[] {
    const out: RuleRecord[] = [];
    for (const m of moves ?? []) {
        if (m.had || (m.refusal !== "engine" && m.refusal !== "switch")) continue;
        if (m.rule === undefined)
            throw new Error(`career_moves: ${m.move} is refused by the engine but has no rule words`);
        out.push({ rule: m.move, text: m.rule });
    }
    if (own.hud) out.push({ rule: "thug2_hud", text: "THUG2 HUD" });
    if (own.physics) out.push({ rule: "thug2_physics", text: "THUG2 PHYSICS" });
    return out;
}
export function rulesNs(rules: readonly RuleRecord[]): string {
    return rules.length
        ? `rules=[${rules.map((r) => `{rule=${r.rule} text=${JSON.stringify(r.text)}}`).join(" ")}]`
        : "";
}
