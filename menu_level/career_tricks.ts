// NOT ORIGINAL - (round CAREERMOVES) a ported career's trick set: its game's tricks in THUG2's place while it runs.
//
// The converter stages the source game's scripts (careers/<trick_set.scripts>/*.qb, as the game has them). From them:
//   - the set: every global of the source game that is trick data - a trick (a structure whose Params name it and
//     whose Scr / Scripts / Template says what runs), a trick list (an array of structures with a Trigger), a skater's
//     key map (a skater profile's default_trick_mapping), the list Edit Tricks reads (EDIT_TRICKS_LIST, the engine's
//     GetConfigurableTricksFromType) - and every data global those name (THPS3's grind arrays, its pros' trick groups),
//     closed over;
//   - THUG2's trick lists the source game had no list of: empty in the set, so none of THUG2's tricks is reachable
//     through them while the career runs (a trick list: a global of THUG2's scripts whose array holds structures
//     with a Trigger - the same shape rule);
//   - the scripts the set's data names that THUG2 hasn't (THPS3's special grinds' scripts...): translated by the
//     script port (thug2-level-converter-core script_port Translator, the skater's context), as the levels' are;
// The overlay gets the set as one global (`<id>_trick_set = {...}`) and the scripts, in Levels.qb; the engine puts the
// set's fields in the globals' place while the career runs (src/game/skate/career_moves.h).

import * as fs from "node:fs";
import * as path from "node:path";
import { permSounds } from "thug2-level-converter-core/level_port/perm_sounds.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Local, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { Float } from "thug2-level-converter-core/lib/numbers.ts";
import { installPath } from "../install_path.ts";
import { skeletonName } from "../thps4_skater/own_skeleton.ts";
import {
    type AnimRow,
    animationKeys,
    animName,
    animSetRows,
    type EngineParticles,
    particleFolder,
    renameAnims,
    renameScriptAnims,
    type SkaterRig,
    stateAnims,
    trickAnims,
} from "./career_anims.ts";
import { ownCheatsOf, ownGlobalFlags, sharedFlags } from "./career_flags.ts";
import { platformOption, sourceTextOption } from "./career_platform.ts";
import { globalShape, SKATER_FILES_OFF_BOARD, sourceWeights } from "./career_resolution.ts";
import { type CareerSounds, loaderName, loaderNs, PERM_ENTRY, renameBuilt } from "./career_sounds.ts";
import {
    type CareerSpecialItems,
    portSpecialItems,
    type SpecialItemPort,
    specialItemScripts,
} from "./career_special_items.ts";

// The global THUG2's Edit Tricks lists (the engine's GetConfigurableTricksFromType reads it by this name,
// src/game/commands/trick_cfuncs.cpp kEditableTrickList).
export const EDIT_TRICKS_LIST = "ConfigurableTricks";
// The skater profile field naming a skater's key map (THPS3's / THPS4's skater_profile.qb master_skater_list
// entries' default_trick_mapping): the key maps are trick data. (The bindings themselves are the career profile's -
// the converter's skater_profile.)
const PROFILE_MAPPING = qb.checksum("default_trick_mapping");
const TRIGGER = qb.checksum("Trigger");
const PARAMS = qb.checksum("Params");
const TRICK_NAME = qb.checksum("Name");
const RUNS = ["Scr", "Scripts", "Template"].map(qb.checksum);

// The trigger kinds THUG2's engine knows and how many values each reads after the kind - its buttons, then the time
// (src/game/rider/trick_component.cpp MoveExecutor::check_trigger: read_trigger(node, <buttons>) reads the buttons
// and then the value after them; HoldThree reads three buttons and no time). A source list entry with another kind
// is reported (it never fires in THUG2); one with fewer values than its kind reads is a short trigger (shortTriggers).
export const TRIGGER_VALUES: ReadonlyMap<string, number> = new Map([
    ["Press", 2],
    ["BikePress", 2],
    ["Release", 2],
    ["Tap", 2],
    ["InOrder", 3],
    ["PressAndRelease", 3],
    ["TapTwiceRelease", 3],
    ["TripleInOrderSloppy", 4],
    ["TripleInOrderStrict", 4],
    ["TripleInOrder", 4],
    ["HoldTwoAndPress", 4],
    ["ReleaseTwo", 3],
    ["ReleaseTwoAndPress", 4],
    ["PressTwoAnyOrder", 3],
    ["AirTrickLogic", 3],
    ["PressTwo", 3],
    ["HoldThree", 3],
    ["ReleaseAndTap", 3],
    ["ExtraGrabTrickLogic", 2],
    // (round CAREERANIMS) NOT ORIGINAL: THPS3's and THPS4's TapOnceRelease (their JumpTricks0's No Comply - two buttons
    // and the time), added to THUG2's trigger check for the ported careers' trick sets (src/game/rider/trick_component.cpp
    // kTapOnceRelease)
    ["TapOnceRelease", 3],
]);
export const THUG2_TRIGGERS: readonly string[] = [...TRIGGER_VALUES.keys()];
const TRIGGER_VALUES_BY_CHECKSUM = new Map([...TRIGGER_VALUES].map(([k, v]) => [qb.checksum(k), v]));

export interface TrickSet {
    global: string;
    // (round CAREERTRICKS) the global listing THUG2's trick structures the set has none of, and their names
    lacksGlobal: string;
    lacks: string[];
    // the set's fields by checksum (career_moves.ts reads its lists)
    fields: Map<number, QbValue>;
    // (round CAREERSKATER) the global installing the source game's skater layer over THUG2's scripts of its names:
    // {<THUG2's name>=<the set's script> ...} (the engine's career_moves.h)
    layerGlobal: string;
    ns: string; // `<global> = {...}` and the scripts, NeverScript
    // (round UNDEFHEADS) its messages' scripts (LayerMessages: the panel message, KillMessages' and ChangeLocalMessage's
    // and the styles), as NeverScript - read when the overlay is written: the career's other layers translate with the
    // set's rewrites (`rewrites`) after the set is made, and what they use is written then too. Before, only what the
    // set's own scripts used was: THPS3's source layer's GameFlow_StartRun / _End / WaitForPanelDone called
    // thps3_layer_kill_messages, defined nowhere - the run's messages were never taken away
    messagesNs: () => string;
    // (round T4SEL) its special items made its game's own (career_special_items.ts)
    specialItems?: CareerSpecialItems;
    // (round SRCDEFS) the set's translated scripts, by their names in the overlay - the career's code
    // career_definitions.ts reads (what they name of the source game's)
    translated: ReadonlyMap<number, Buffer>;
    layerNames: number[]; // (round SRCDEFS) THUG2's names its skater layer installs
    // (round SRCDEFS) its translation's statement rewrites (its messages, blood, the pause key's binding) and the
    // commands and scripts it takes as there (the career engine's commands, its messages' and blood scripts): the
    // career's other layers translate so too
    rewrites: ReadonlyMap<number, (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null>;
    // (round REACH-T4NODES2, D-151) its translation's renames of its game's own particle textures (CareerRig
    // particleTextureRenames): the career's other layers translate so too
    renames: Readonly<Record<string, string>> | null;
    provided: readonly number[];
    counts: {
        tricks: number;
        lists: number;
        keyMaps: number;
        data: number;
        // (round T4SKIN) the source game's data globals only its brought scripts name (THUG2 has none of the name)
        scriptData: string[];
        emptied: string[]; // THUG2's move tables the source game had none of (isMoveTable)
        thug2TableEntries: number; // (round CAREERTRICKS) their entries: THUG2's table moves reachable before
        lacks: number; // (round CAREERTRICKS) THUG2's trick structures absent while the career runs
        scripts: number;
        scriptsLeftOut: [string, number][];
        unknownTriggers: string[];
        thug2ListTricks: number; // THUG2 list entries reachable before (in the lists the set replaces or empties)
        ownScripts: string[]; // THUG2's scripts the set uses the source game's own of (they start a lacked move, or are a trick's own)
        unread: string[]; // files whose globals couldn't be read (THUG2's and the source game's)
        keyedTriggers: number; // triggers whose repeated buttons were keyed (withKeyedRepeats)
        shortTriggers: string[]; // triggers with fewer values than their kind reads, as the engine holds them (none)
        inlineTriggers: number; // (round CAREERANIMS) translated scripts' triggers with a repeated button (none)
        // (round CAREERSKATER) the source game's skater layer: its scripts, those installed by name while the career runs,
        // those only it has (THUG2 none of the name), and those of it the translator couldn't bring (THUG2's still answer)
        // (round TRICKSALL) and the set's scripts brought under their own names - global in every mode: the shared level
        // files' kills, the levels' own
        layer: { scripts: number; installed: number; ownOnly: number; notBrought: string[]; ownNamed: number };
        // (round CAREERANIMS) the set's animations: the source game's clips it names, those of them THUG2's skater has a
        // clip of the name of (played THUG2's before), the names under animation keys the source game's skater set
        // hasn't, and the clips that can't be read on its skater skeleton (name: why)
        // (round BATCH9) and the clips of THUG2's skater states the career's scripts send the skater into, which THUG2's
        // skater hasn't (career_anims.ts stateAnims): loaded under their own names
        anims:
            | {
                  own: number;
                  thug2Had: number;
                  missing: string[];
                  unreadable: string[];
                  states: string[];
                  named: [number, string][]; // (round T1ANIMS) every name under its animation keys, with its text
              }
            | undefined;
        // (round CAREERPLAY) its menu's mode starts (round CAREERFE2: and its front end's skater scripts): brought
        // (installed under their names), and not brought
        modeStarts: { brought: string[]; notBrought: string[] };
        // (round T3PARTICLES) the members its game's engine answered with its own skater particles: each with the
        // engine's command for it and how many of the game's statements (its scripts' files) run it
        engineParticles: { member: string; command: string; calls: number }[];
    };
    // (round CAREERANIMS) the source game's clips the set names, loaded as `<id>_<name>` (career_anims.ts)
    anims: { rows: AnimRow[]; rig: SkaterRig } | undefined;
    // (round GLOBALSFX3) the game's start-up sounds the built scripts play (career_sounds.ts) and the script loading them
    // (`<id>_career_sounds`, in `ns`; none when the scripts play none)
    sounds?: CareerSounds;
    soundLoader?: string;
}

// (round CAREERANIMS) A career's source skater: its game's skater set (the animload script its skaters run) and its rig.
// (round CAREERSKATER2) A career game's on-screen messages in the layer, written as its converter writes its levels'
// (the converter's rewrite - THPS3's LaunchPanelMessage / LaunchLocalMessage in THPS3's styles): the commands
// rewritten and, made from the source game's globals and the career's name table, the rewrite, the scripts it calls
// (NeverScript, appended to the layer's) and their names. `prefix` names those scripts apart from the levels' copies.
export interface LayerMessages {
    commands: readonly string[];
    make(
        globals: ReadonlyMap<number, QbValue>,
        names: Map<number, string>,
        prefix: string,
    ): { rewrite: (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null; ns: () => string; scripts: readonly string[] };
}

export interface CareerRig {
    animSet: string;
    rig: SkaterRig;
    shopIdle?: string; // (round T3CAS6) its skate shop's skater script (round SHOPCAM: ported_careers.ts shopSkaterScript)
    // (round SKATERUI2) the scripts its game's engine ran for a skater member (SKATER_RIGS: THPS4's SparksOn -> sparks_on)
    memberScripts?: Readonly<Record<string, string>>;
    // (round T3PARTICLES) the skater particles its game's engine made itself (SKATER_RIGS: THPS3's)
    engineParticles?: EngineParticles;
    // (round T4SEL) its game's converter of its special items (SKATER_RIGS: THPS4's)
    specialItems?: SpecialItemPort;
    // (round REACH-T4NODES2, D-151) its own particle textures' names in its scripts (SKATER_RIGS: THPS4's)
    particleTextureRenames?: (sources: readonly scriptPort.Source[]) => Record<string, string>;
}
// (round SKATERUI2) The scripts THUG2's engine runs for those skater members (src/game/rider/rider.cpp: SparksOn /
// SparksOff and Rider::sparks_on / sparks_off - 0x0057FFE0 / 0x00580000 - run SkaterParticles_SparksOn / _SparksOff).
// A career whose game's engine ran a script of its own for the member has that script installed under THUG2's name
// while it runs (`layer`), so the member - and THUG2's engine's own calls - run its game's.
export const THUG2_MEMBER_SCRIPTS: Readonly<Record<string, string>> = {
    SparksOn: "SkaterParticles_SparksOn",
    SparksOff: "SkaterParticles_SparksOff",
};
// (round T3PARTICLES, D-103) The layer's scripts for the members a career's game answered with its engine's own skater
// particles (career_anims.ts EngineParticles): for each member a script `<prefix>_engine_<member>` running the decomp
// engine's command for it with the caller's parameters, the skater's bones by the career skeleton's names (`bones`, the
// game's names its skeleton names otherwise) and the textures' folder; installed under THUG2's script for the member
// (THUG2_MEMBER_SCRIPTS: THUG2's SparksOn runs SkaterParticles_SparksOn) or, where THUG2 answers the name with a script
// of its own (BloodParticlesOn / Off), under that name - so the career's scripts and its levels' all reach the engine's
// command while it runs.
export function layerEngineParticles(
    prefix: string,
    id: string,
    particles: EngineParticles,
    thug2Scripts: ReadonlySet<number>,
): { installs: [string, string][]; ns: string } {
    const renamed = [...particles.bones()].filter(([from, to]) => from.toLowerCase() !== to.toLowerCase());
    const bones = `{${renamed.map(([from, to]) => `${from}=${to}`).join(" ")}}`;
    const installs: [string, string][] = [];
    let ns = "";
    for (const [member, command] of Object.entries(particles.members)) {
        const thug2 = THUG2_MEMBER_SCRIPTS[member] ?? (thug2Scripts.has(qb.checksum(member)) ? member : undefined);
        if (thug2 === undefined)
            throw new Error(`career tricks: THUG2 answers the member ${member} with no script to install over`);
        const script = `${prefix}_engine_${member}`;
        installs.push([thug2, script]);
        // (round REACH-T4NODES2, D-151: `game` - each texture its game's own, `<id>_<name>`: engineParticleTextures)
        ns += `script ${script} {\n    ${command} <...> bones=${bones} textures="${particleFolder(id)}" game="${id}"\n}\n`;
    }
    return { installs, ns };
}
// How many of a game's statements run each of `members` (a statement beginning with its name), in `files`.
export function memberCalls(files: Iterable<qb.QbFile>, members: readonly string[]): Map<string, number> {
    const counts = new Map(members.map((m) => [m, 0]));
    const wanted = new Map(members.map((m) => [qb.checksum(m), m]));
    for (const f of files)
        for (const lines of f.scripts.values())
            for (const line of lines) {
                const first = line[0];
                if (first === undefined || first[0] !== 0x16) continue;
                const member = wanted.get(first[1].readUInt32LE(0));
                if (member !== undefined) counts.set(member, counts.get(member)! + 1);
            }
    return counts;
}
// (round T3CAS6) THUG2's Create-a-Skater skater's idle (CasAI's loop, made a script of its own by ported_careers.ts
// addCareerMenuReturnCas): while a career whose game has a skate-shop skater script runs, that script runs under it
export const CAS_SKATER_IDLE = "cas_skater_idle";
// (round T3CAS7) and the skate shop's (SkateshopAI's idle after its placement, made a script of its own by
// ported_careers.ts addShopSkaterScripts: the skater select's skater, the shop's) - the same script under it; and THUG2's
// front end's skater init (SkateshopAI's and CasAI's `SkaterInit ... ReturnControl`, a script of its own): while such a
// career runs, its shop skater script's own (round SHOPCAM: splitSkaterInit - THPS4's SkateshopAI begins with one), or
// none when that script has none - THPS3's shop skater was given no SkaterInit (mainmenu.qb reset_skateshop_skater:
// MakeSkaterGoto SkateShopDummyAI), and its game's SkaterInit, the layer's, takes the skater (THPS3's ends in Idle and
// Goto OnGroundAI - the skater select's skater pushed along on the floor)
export const SHOP_SKATER_IDLE = "shop_skater_idle";
export const FRONT_END_SKATER_INIT = "front_end_skater_init";
// (round T3LOOK) and THUG2's skater select's board taken away - skateshop.qb select_skater_hmenu_focus:
// `MakeSkaterGoto SkateshopAI params={}` then `skater:SwitchOffBoard`, a script of its own (ported_careers.ts
// addShopSkaterScripts): the goto runs the skater's new script at once up to its first wait (Rider::switch_to_script,
// 0x00582510), so the board-off came after the shop script's start. THUG2's own shop skater has no board anyway
// (SkaterInit no_board); THPS3's SkateShopDummyAI begins with SwitchOnBoard and every pro's idle holds it
// (mainmenu.qb), so while such a career runs, none - the source game's shop skater keeps the board its script shows
export const FRONT_END_SKATER_BOARD_OFF = "front_end_skater_board_off";
// (round T3CAS8) and THUG2's skater select's reaction on choosing a skater - skateshop.qb select_skater_hmenu_choose:
// `skater:Obj_SpawnScript SkateshopGO`, the pro's "go" voice line (PlaySkaterStream type="SSGo"): while such a career
// runs, the source game's own script of the name if its game had one (THPS4's skateshop.qb has), else none - THPS3's
// skater select played no line on choosing (promenu.qb: PlayChooseSkaterSound on moving between pros, go_back on choose)
export const SHOP_SKATER_GO = "SkateshopGO";

// (round SHOPCAM) The source game's shop skater script split as THUG2's own is (ported_careers.ts addShopSkaterScripts:
// SkateshopAI's first statement, `SkaterInit ... ReturnControl`, a call of front_end_skater_init; its physics paused
// after it; its idle a script of its own): a script whose first statement is a SkaterInit (THPS4's SkateshopAI -
// `SkaterInit NoEndRun ReturnControl NoAnims`, which unpauses the skater's physics) gives that statement, as a script
// of its own named `initName`, to front_end_skater_init, and the rest to the idle. Its statements keep their order; THUG2's
// pause comes between them, where THUG2's SkateshopAI has it - run whole after that pause, its SkaterInit set the skater's
// physics going again and the skater rolled round the shop. A script without one (THPS3's SkateShopDummyAI): undefined.
// `code` is a compiled script (0x23, its name, its statements, 0x24); THUG2's random weights.
export function splitSkaterInit(code: Buffer, initName: number): { idle: Buffer; init: Buffer } | undefined {
    const toks = [...qb.tokens(code, true)];
    if (toks[0]?.[1] !== 0x23 || toks[1]?.[1] !== 0x16) return undefined;
    let first = 2;
    while (toks[first] !== undefined && (toks[first]![1] === 0x01 || toks[first]![1] === 0x02)) first++;
    const head = toks[first];
    if (head?.[1] !== 0x16 || head[2].readUInt32LE(0) !== qb.checksum("SkaterInit")) return undefined;
    let end = first;
    while (toks[end] !== undefined && toks[end]![1] !== 0x01 && toks[end]![1] !== 0x02 && toks[end]![1] !== 0x24) end++;
    const close = toks.findIndex(([, t]) => t === 0x24);
    if (toks[end] === undefined || close < 0) return undefined;
    const from = head[0];
    const to = toks[end]![1] === 0x24 ? toks[end]![0] : (toks[end + 1]?.[0] ?? toks[end]![0]); // (with its line's end)
    const name = Buffer.alloc(4);
    name.writeUInt32LE(initName >>> 0);
    const init = Buffer.concat([
        Buffer.from([0x23, 0x16]),
        name,
        code.subarray(toks[2]![0], from), // (the line ends before it)
        code.subarray(from, to),
        code.subarray(toks[close]![0]), // (the script's end)
    ]);
    return { idle: Buffer.concat([code.subarray(0, from), code.subarray(to)]), init };
}

const isStruct = (v: QbValue | undefined): v is Struct => v instanceof Struct;
const params = (s: Struct): Struct | undefined => {
    const p = s.entries.find(([k]) => k !== null && k.value === PARAMS)?.[1];
    return isStruct(p) ? p : undefined;
};
export const isTrick = (v: QbValue): boolean =>
    isStruct(v) &&
    params(v)?.get(TRICK_NAME) !== undefined &&
    v.entries.some(([k]) => k !== null && RUNS.includes(k.value));
export const isTrickList = (v: QbValue): boolean =>
    Array.isArray(v) && v.length > 0 && v.every((e) => isStruct(e) && e.get(TRIGGER) !== undefined);

// (round CAREERTRICKS) The pad's buttons as THUG2's own trick lists name them: each unnamed name of a list entry's
// Trigger after its kind that isn't a global (GRINDTAP_TIME and the like are times named by a constant).
export function padButtons(globals: ReadonlyMap<number, QbValue>): Set<number> {
    const out = new Set<number>();
    for (const v of globals.values()) {
        if (!isTrickList(v)) continue;
        for (const e of v as Struct[]) {
            const t = e.get(TRIGGER);
            if (!isStruct(t)) continue;
            t.entries.forEach(([k, x], i) => {
                if (i > 0 && k === null && x instanceof Name && !globals.has(x.value)) out.add(x.value);
            });
        }
    }
    return out;
}

// (round CAREERTRICKS) A move table: a global array whose every entry is a structure naming a pad button - in itself, in
// a value under it, or in a global structure it takes in by an unnamed name (THUG2's `{Trigger_Extra_Flip Params=...}`).
// That is every table the engine or a script reads to start a move from the pad: the trick lists (Trigger=...), the
// trigger tables (Wallplant_Trick, [{Press X 280}]) and the flips and rolls (AerialFlips, {button1=Up button2=Up
// angleX=360}: the engine's check_flip_spin, src/game/rider/core_physics_moves.cpp). No table is named: the shape is
// the rule, the buttons are THUG2's own (padButtons).
export function isMoveTable(v: QbValue, globals: ReadonlyMap<number, QbValue>, buttons: ReadonlySet<number>): boolean {
    const holds = (x: QbValue, seen: Set<number>): boolean => {
        if (x instanceof Name) {
            if (buttons.has(x.value)) return true;
            const inc = globals.get(x.value);
            if (!isStruct(inc) || seen.has(x.value)) return false;
            seen.add(x.value);
            return holds(inc, seen);
        }
        if (isStruct(x))
            return x.entries.some(([k, y]) =>
                k === null || !(y instanceof Name) ? holds(y, seen) : buttons.has(y.value),
            );
        if (Array.isArray(x)) return x.some((y) => holds(y, seen));
        return false;
    };
    return Array.isArray(v) && v.length > 0 && v.every((e) => isStruct(e) && holds(e, new Set()));
}

// Every name a value holds (keys not counted).
function namesIn(v: QbValue, out: Set<number>): void {
    if (v instanceof Name) out.add(v.value);
    else if (v instanceof Struct) for (const [, x] of v.entries) namesIn(x, out);
    else if (Array.isArray(v)) for (const x of v) namesIn(x, out);
}

function triggerKinds(v: QbValue, out: Set<number>): void {
    if (v instanceof Struct) {
        const t = v.get(TRIGGER);
        if (isStruct(t)) {
            const first = t.entries[0];
            if (first && first[0] === null && first[1] instanceof Name) out.add(first[1].value);
        }
        for (const [, x] of v.entries) triggerKinds(x, out);
    } else if (Array.isArray(v)) for (const x of v) triggerKinds(x, out);
}

// (round CAREERSKATER) The source game's skater layer: the files whose scripts are the skater itself - its trick and
// state scripts (tricks, air / ground / manual / lip / wall / loop tricks, grind scripts, the trick lists' files) and
// its bails (the career audit's skater categories, tools/career_audit.ts CATEGORIES) - by file name, as the games name
// them. (round SKATERUI2, D-101) And its skater particles (THPS4's skater_particlesys.qb: the skater's sparks, blood
// and splash systems, made by InitSkaterParticles - THUG2's engine runs that script by name at the skater's reset -
// and driven by its skater scripts): their commands are THPS4's particle commands, which the engine answers for the
// careers (CAREER_ENGINE_COMMANDS; src/game/skate/career_particles.h). Not (yet) its special items (specialitems.qb:
// prop morphs - DoMorph - and the props' use of those systems; D-44). (round PUSHPED: the list is core's SKATER_FILES -
// the converters keep a career's MakeSkaterGoto to a state of them by name, as the layer's)
export const SKATER_LAYER_FILES = scriptPort.SKATER_FILES;
// The level designers' shared script files (every level may call them): their skater kills are the skater layer's
// too (killScripts).
export const SHARED_LEVEL_FILES =
    /^(skutils|sk[34]_scripts|ajc_scripts|alf_scripts|bdj_scripts|cjr_scripts|cpf_scripts|js_scripts|jku_scripts)\.qb$/i;
// (round CAREERSKATER2) The skater commands the decomp's engine answers for the ported careers - the source games' own
// that THUG2's engine hasn't (src/game/rider: its career engine differences, career_physics.h): a layer script's call
// to one is kept, as a call to THUG2's own is (the translator's `provided`).
export const CAREER_ENGINE_COMMANDS: readonly string[] = [
    // (round CAREERFLAGS) the career's global flags - career_flags.ts renames the source's SetGlobalFlag... to them
    "PortedCareer_SetFlag",
    "PortedCareer_UnSetFlag",
    "PortedCareer_GetFlag",
    "SetExceptionThatPreservesBalanceTrick", // balance_trick.cpp (THPS3.exe 0x004B1752, THPS4.exe 0x004D455B)
    "IsGrind", // ported_career.cpp (THPS3.exe 0x004B1EA5, THPS4.exe 0x004D4E15)
    // (round COMBINEDFE, port decision D-96) THPS3's front-end skater rotation and profile test - front_end_rotation.cpp
    // (THPS3.exe 0x00418450, 0x004184A0, 0x004184F0, 0x004182D0) - and its skater's shadow switches - the shadow
    // component's members (THPS3.exe 0x004AB380 / 0x004AB2F0): its board shop's walk to the counter and back. (round
    // SHOPCAM4) THPS4's SkaterInit calls EnableSkaterRotation too; its facing was never drawn - the engine faces the
    // skater only in a career whose game drew it (career_front_end.ts FRONT_END_ROTATION_DRAWN)
    "EnableSkaterRotation",
    "DisableSkaterRotation",
    "ResetSkaterRotation",
    "CurrentSkaterProfileIs",
    "SwitchOffShadow",
    "SwitchOnShadow",
    // (round SKATERUI2, D-101) THPS4's particle commands - career_particles.cpp (THPS4.exe 0x005105A0-0x00510AF6, its
    // command table's whole particle family; SetParticleSysVisibility, the one other, was a stub in THPS4's PC build -
    // "STUBBED: ScriptSetParticleSysVisibility" - and no skater script calls it)
    "CreateParticleSystem",
    "SetScript",
    "DestroyParticleSystem",
    "EmptyParticleSystem",
    "ParticleExists",
    "ShouldEmitParticles",
    "ParticlesOn",
    "ParticlesOff",
];
// (round BATCH13) The source games' blood commands (THPS3's / THPS4's skater members BloodOn / BloodOff - THPS3.exe
// 0x004B26F0 is BloodOff: the blood-on-bone bit cleared): the user's decision 2026-12-14 - THUG2's blood in their place,
// following THUG2's blood setting (its global flag BLOOD_OFF, which THUG2's own bails test): BloodOn is THUG2's BloodOn
// (the splat THUG2's own bails call with the same size / freq / rnd_radius) when THUG2's blood is on; BloodOff is
// THUG2's blood off (BloodParticlesOff). Each call is rewritten to a layer script of the career's (`<id>_layer_blood_on`
// / `_off`, NeverScript appended to the layer's) - THPS3's scripts call BloodOn without testing the flag.
// (round SOURCEBLOOD, port decision D-156) The wrapper stays - blood follows THUG2's blood setting - but where the source
// game defines a script of the command's name it calls that, the source's own (`own`: the command -> the career's name
// of the source's definition, brought by buildTrickSet): THPS4's and THUG1's BloodOn (bails.qb: TextureSplat with the
// game's own blood_01) and their BloodOff (skutils.qb: an empty script). THUG2's stand-in only where the source has
// none - THPS3, whose BloodOn / BloodOff are its engine's skater members.
export const BLOOD_COMMANDS: Readonly<Record<string, string>> = { BloodOn: "blood_on", BloodOff: "blood_off" };
const BLOOD_STAND_INS: Readonly<Record<string, string>> = { BloodOn: "BloodOn <...>", BloodOff: "BloodParticlesOff" };
export function layerBlood(
    prefix: string,
    own: ReadonlyMap<string, string> = new Map(),
): {
    rewrites: Map<number, (toks: scriptPort.Tok[]) => scriptPort.Tok[]>;
    scripts: string[];
    ns: string;
} {
    const rewrites = new Map<number, (toks: scriptPort.Tok[]) => scriptPort.Tok[]>();
    const scripts: string[] = [];
    const call = (command: string): string => {
        const source = own.get(command);
        return source === undefined ? BLOOD_STAND_INS[command]! : `${source} <...>`;
    };
    for (const [command, suffix] of Object.entries(BLOOD_COMMANDS)) {
        const script = `${prefix}_${suffix}`;
        scripts.push(script);
        const to = qb.checksum(script);
        rewrites.set(qb.checksum(command), (toks) => [scriptPort.nameTok(to, toks[0]!.i), ...toks.slice(1)]);
    }
    const ns =
        `script ${prefix}_blood_on {\n    if ! GetGlobalFlag flag=BLOOD_OFF {\n        ${call("BloodOn")}\n    }\n}\n` +
        `script ${prefix}_blood_off {\n    ${call("BloodOff")}\n}\n`;
    return { rewrites, scripts, ns };
}
// (round LUGE) The source game's reset is the layer's SkaterInit as it is: the career's rides are its game's own
// skater states (thug2-thps4-level-converter thps4_rides.ts), which that reset ends as the source's did. (Rounds
// PUSHPED2 / C4LUGE had wrapped it in a script of the career's running THUG2's kill_all_vehicles first, while a ride was
// THUG2's vehicle.)
// (round CAREERPLAY) The pause key: a source script's binding of the root window's pad_start (THPS4's start_practice_run:
// `SetScreenElementProps id=root_window event_handlers=[{pad_start skateshop_practice_start_pressed}]`, the handler that
// opens its practice pause menu) binds THUG2's pause key handler, handle_start_pressed - the port's pause, which shows the
// career's own pause list for the mode (career_pause.ts: THPS4's practice list in its practice level, the items of
// skateshop_practice_pause_menu). The source's handler is its game's pause screen, which the new front end draws.
export const PAUSE_KEY_HANDLER = "handle_start_pressed";
export function pauseKeyRewrite(toks: scriptPort.Tok[]): scriptPort.Tok[] {
    const [rootWindow, padStart] = [qb.checksum("root_window"), qb.checksum("pad_start")];
    if (!toks.some((t) => t.name() === rootWindow)) return toks;
    const to = qb.checksum(PAUSE_KEY_HANDLER);
    return toks.map((t, k) =>
        k > 0 && toks[k - 1]!.name() === padStart && t.name() !== null ? scriptPort.nameTok(to, t.i) : t,
    );
}
// (round T3TUT4) The pause key by its game's engine command: THPS3's AllowPause (THPS3.exe 0x00421740) set its front end's
// no-pause flag (0x00440940, +0x19) - `AllowPause off` set it, `AllowPause` cleared it; its game flow allowed the pause so
// (gameflow.qb's EnablePause in GameFlow_PlayRun, DisablePause in GameFlow_StartRun / GameFlow_WaitEnd). THUG2's pause
// key is the root window's pad_start handler: allowed, THUG2's restore_start_key_binding; not, kill_start_key_binding.
// THPS4's AllowPause (THPS4.exe 0x0050E020) and THUG1's (THUG.exe 0x00521040) were stubs - their game flows bind the key
// themselves - so theirs stay the engine's stub (core thug2_cfuncs.ts ENGINE_CFUNC_NAMES).
export const ENGINE_PAUSE: Readonly<Record<string, string>> = { THPS3: "AllowPause" };
export const PAUSE_ALLOWED = "restore_start_key_binding";
export const PAUSE_DISALLOWED = "kill_start_key_binding";
export function enginePauseRewrite(toks: scriptPort.Tok[]): scriptPort.Tok[] {
    const off = toks.slice(1).some((t) => t.name() === qb.checksum("off"));
    return [scriptPort.nameTok(qb.checksum(off ? PAUSE_DISALLOWED : PAUSE_ALLOWED), toks[0]!.i)];
}
// The engine's skater kill (THUG2's member, as the source games': the skater put back at a restart).
const KILL_COMMAND = qb.checksum("Killskater");
const careerCommands = new Set(CAREER_ENGINE_COMMANDS.map(qb.checksum));

// Every name a script's statements hold.
function scriptNames(statements: readonly qb.Statement[]): Set<number> {
    const out = new Set<number>();
    for (const line of statements) for (const [t, p] of line) if (t === 0x16) out.add(p.readUInt32LE(0));
    return out;
}

// (round CAREERSKATER) The source game's skater kills in its shared level files: every script there that runs the
// engine's kill (KILL_COMMAND) or calls one that does, and the scripts of those files they name (the kill's bail,
// THPS3's Killskater_Bail). From the scripts' bodies - no kill is named.
export function killScripts(files: readonly qb.QbFile[]): Set<number> {
    const shared = new Map<number, Set<number>>();
    for (const f of files)
        if (SHARED_LEVEL_FILES.test(path.basename(f.name)))
            for (const [k, v] of f.scripts) shared.set(k, scriptNames(v));
    const kills = new Set<number>();
    for (let grew = true; grew; ) {
        grew = false;
        for (const [k, names] of shared)
            if (!kills.has(k) && (names.has(KILL_COMMAND) || [...names].some((n) => kills.has(n)))) {
                kills.add(k);
                grew = true;
            }
    }
    const todo = [...kills];
    while (todo.length) {
        for (const n of shared.get(todo.pop()!) ?? [])
            if (shared.has(n) && !kills.has(n)) {
                kills.add(n);
                todo.push(n);
            }
    }
    return kills;
}

// (round SKINDARK) The file whose scripts build the skater's model from its Create-a-Skater parts (THPS4's casutils.qb,
// the same file and names as THUG2's: create_model_from_appearance, color_model_from_appearance...), and the part lists
// they build from (career_cas.ts ROOTS: the parts, the bone scales).
export const MODEL_FILES = /^casutils\.qb$/i;
const MODEL_ROOTS = new Set(["master_editable_list", "master_scaling_list"].map(qb.checksum));

// (round SKINDARK) The source game's skater model scripts: every script of its model file that builds from the skater's
// part lists - names one, or names another of the file's scripts that does - and the file's scripts those name (the
// commands they hand process_cas_command: model_hide_geom). Not the file's ped scripts (preselect_random_parts and its
// PreSelectRandomPed*: pedPreselectScripts). From the scripts' bodies - no script is named. In the layer, the
// career's skater is built by its game's own steps: THUG2's create_model_from_appearance adds ModelPropagateHeadColor
// (THUG2's skin colour: the head's colour put on the body), which colours a THPS4 body black - THPS4's heads carry no
// colour, its skin tone is the body's texture.
export function modelScripts(files: readonly qb.QbFile[]): Set<number> {
    const own = new Map<number, Set<number>>();
    for (const f of files)
        if (MODEL_FILES.test(path.basename(f.name))) for (const [k, v] of f.scripts) own.set(k, scriptNames(v));
    const out = new Set<number>();
    for (let grew = true; grew; ) {
        grew = false;
        for (const [k, names] of own)
            if (!out.has(k) && [...names].some((n) => MODEL_ROOTS.has(n) || out.has(n))) {
                out.add(k);
                grew = true;
            }
    }
    const todo = [...out];
    while (todo.length) {
        for (const n of own.get(todo.pop()!) ?? [])
            if (own.has(n) && !out.has(n)) {
                out.add(n);
                todo.push(n);
            }
    }
    return out;
}

// (round TWINTH20) The source game's random people's preselect scripts: every script of its model file that runs the
// engine's PreselectRandomPedestrians or calls one of the file's scripts that does (THPS4's preselect_random_parts and
// its PreSelectRandomPed*). In the career's layer (skaterLayerScripts): load_level's `preselect_random_parts <...>`
// runs the source game's - its parts and nums (THPS4: men's and women's heads, torsos and legs, 3 3 3 3 3 2; THUG2's
// adds the accessories, 8 and 3) - so the level's people's parts are drawn as the source drew them (its people draw
// from its own lists - thps4_peds.ts randomList - preselected by the engine's drawn_from). Before, THUG2's people kept
// THUG2's preselect; THPS4's people are THPS4's now.
const PRESELECT_COMMAND = qb.checksum("PreselectRandomPedestrians");
export function pedPreselectScripts(files: readonly qb.QbFile[]): Set<number> {
    const own = new Map<number, Set<number>>();
    for (const f of files)
        if (MODEL_FILES.test(path.basename(f.name))) for (const [k, v] of f.scripts) own.set(k, scriptNames(v));
    const out = new Set<number>();
    for (let grew = true; grew; ) {
        grew = false;
        for (const [k, names] of own)
            if (!out.has(k) && [...names].some((n) => n === PRESELECT_COMMAND || out.has(n))) {
                out.add(k);
                grew = true;
            }
    }
    return out;
}

// (round SKINDARK) Who runs the model scripts: THUG2's model builder (ModelAssembler, an object of class 00648920 -
// src/engine/gfx/model_builder.h), which runs the build script on itself - its members (ModelClearAllGeoms,
// ModelFinalize, ModelResetScale...) are the steps. In the skater's context they were left out: a model never cleared
// or finished.
export const MODEL_BUILDER = scriptPort.addContext("modelbuilder", new Set(["object class 00648920"]), new Set());

// (round SKATERUI2) Who runs a particle system's scripts: the system itself. THPS4's CreateParticleSystem / SetScript
// (THPS4.exe 0x005105A0 / 0x00510760) bind emitscript= and updatescript= with the system as their object, and the
// system's update (0x00469A60) runs them every frame; in the career THUG2's flexibleparticle object answers them
// (src/game/skate/career_particles.cpp). In the skater's context their members - setpos, setcolor, emit,
// SetEmitTarget... - were left out: sparks with no colour, no place and no particles.
export const PARTICLE_SYSTEM = scriptPort.addContext(
    "particlesystem",
    new Set(["flexibleparticle", "compositeobject", "object", scriptPort.BASE]),
    new Set(),
);
const PARTICLE_SCRIPT_KEYS = new Set(["emitscript", "updatescript"].map(qb.checksum));

// (round SKATERUI2) The source game's skater layer's particle-system scripts: every script a statement of its skater
// files hands a system as emitscript= / updatescript=, every script of them that runs a member only a particle system
// has (`members`: THUG2's member -> components; THPS4's jump jets' update_jumpjets and the special items' props' emit
// scripts - chad_sparks_emit, jango_laser_emit, laser_update - are handed over by other files' data, emitscript=<Particles>),
// and the files' scripts those name. From the statements - no script is named.
export function particleScripts(
    files: readonly qb.QbFile[],
    members: ReadonlyMap<number, readonly string[]> = new Map(),
): Set<number> {
    const own = new Map<number, Set<number>>();
    const out = new Set<number>();
    for (const f of files) {
        if (!SKATER_LAYER_FILES.test(path.basename(f.name))) continue;
        for (const [k, v] of f.scripts) {
            const named = scriptNames(v);
            own.set(k, named);
            if (
                [...named].some((n) => members.get(n)?.every((c) => c === "flexibleparticle") && members.get(n)?.length)
            )
                out.add(k);
            for (const line of v)
                for (let i = 0; i + 2 < line.length; i++) {
                    const [t, p] = line[i]!;
                    if (t !== 0x16 || !PARTICLE_SCRIPT_KEYS.has(p.readUInt32LE(0))) continue;
                    const [eq] = line[i + 1]!;
                    const [vt, vp] = line[i + 2]!;
                    if (eq === 0x07 && vt === 0x16) out.add(vp.readUInt32LE(0));
                }
        }
    }
    const todo = [...out];
    while (todo.length) {
        for (const n of own.get(todo.pop()!) ?? [])
            if (own.has(n) && !out.has(n)) {
                out.add(n);
                todo.push(n);
            }
    }
    for (const n of [...out]) if (!own.has(n)) out.delete(n);
    return out;
}

// (round PUSHPED2) The converted levels' own scripts the set leaves to them (careerOnlyScripts, the translator's
// provided): `levelScripts` but the source game's skater files' scripts. A level brings a skater state of those files
// that THUG2's skater lacks for free skate (core script_port's skater states: THPS4's SkaterPushPed, THPS3's Loop...),
// translated for THUG2's skater - its animation names THUG2's; in a career the state is the skater layer's, as every
// other script of those files: brought with the career's animations and held over the level's copy while the career
// runs (src/game/skate/career_moves.cpp: a layer name is held - script/load.h definition_held). Left to the levels, the
// career ran the free-skate copy (THPS4's SkaterPushPed tested THPS4's clip names without the career's renaming).
export function levelOwnScripts(files: readonly qb.QbFile[], levelScripts: ReadonlySet<number>): Set<number> {
    const skater = new Set<number>();
    for (const f of files)
        if (SKATER_LAYER_FILES.test(path.basename(f.name))) for (const k of f.scripts.keys()) skater.add(k);
    return new Set([...levelScripts].filter((s) => !skater.has(s)));
}

// (round CAREERSKATER) The scripts of the source game's skater layer: every script its skater files define, its
// skater kills and (round SKINDARK) its skater model scripts.
// (round T1WALK) and its walking files' (SKATER_FILES_OFF_BOARD: THUG1's walking_control.qb): career_resolution's
// skater_layer set leaves them to the set, which brought only their globals - THUG1's career ran THUG2's walking states,
// SwitchToWalkingPhysics' flip_skater_if_180_off turning a switch skater round as it stepped off (THUG1 has no such
// command), and nothing took the RotateLeft / RotateRight exceptions THUG1's walking raises
export function skaterLayerScripts(files: readonly qb.QbFile[]): Set<number> {
    const out = killScripts(files);
    for (const k of modelScripts(files)) out.add(k);
    for (const k of pedPreselectScripts(files)) out.add(k); // (round TWINTH20)
    for (const f of files) {
        const name = path.basename(f.name);
        if (SKATER_LAYER_FILES.test(name) || SKATER_FILES_OFF_BOARD.test(name))
            for (const k of f.scripts.keys()) out.add(k);
    }
    return out;
}

// A .qb read (undefined - and noted in `unread` - when its globals can't be read).
const unread: string[] = [];
function parsed(data: Uint8Array, name: string, weights = false): qb.QbFile | undefined {
    try {
        return new qb.QbFile(data, name, weights);
    } catch {
        unread.push(name);
        return undefined;
    }
}

// The source game's scripts folder's .qb files, sorted (later files win, as the game loads them all), in the game's
// script format (`weights`: career_resolution sourceWeights - a trick set's THPS3 / THPS4 have none; round T1SHOPAI:
// THUG1's source layer read its files so lost every file with a random in it).
// (round T1FLAGS2) `game`: the career's source game - a game whose cheats the career owns (career_flags.ts
// careerOwnsCheats) has its CHEAT_* flags the career's too.
export function readSources(
    folder: string,
    weights = false,
    game?: string,
): { files: qb.QbFile[]; sources: scriptPort.Source[] } {
    const names = fs
        .readdirSync(folder)
        .filter((n) => n.toLowerCase().endsWith(".qb"))
        .sort();
    const files: qb.QbFile[] = [];
    const sources: scriptPort.Source[] = [];
    const shared = sharedFlags();
    const cheats = ownCheatsOf(folder, weights, game);
    for (const n of names) {
        const data = fs.readFileSync(path.join(folder, n));
        const file = parsed(data, n, weights);
        if (file === undefined) continue;
        files.push(file);
        const source = new scriptPort.Source(data, n, weights);
        // (round CAREERFLAGS: its global flags the career's own - career_flags.ts)
        ownGlobalFlags(source, shared, file.names, cheats);
        sources.push(source);
    }
    return { files, sources };
}

// THUG2's scripts' globals (Data\pre\qb_scripts.prx).
function thug2Globals(game: string): {
    globals: Map<number, QbValue>;
    names: Map<number, string>;
    files: qb.QbFile[];
} {
    const globals = new Map<number, QbValue>();
    const names = new Map<number, string>();
    const files: qb.QbFile[] = [];
    for (const [n, data] of prx.entries(installPath(game, "Data", "pre", "qb_scripts.prx"), (n) =>
        n.toLowerCase().endsWith(".qb"),
    )) {
        const file = parsed(data, n, true); // (THUG2's random jumps carry weights)
        if (file === undefined) continue;
        files.push(file);
        for (const [k, v] of file.names) names.set(k, v);
        for (const [k, v] of file.globals) globals.set(k.value, v);
    }
    return { globals, names, files };
}

const nameText = (v: number, names: ReadonlyMap<number, string>): string =>
    names.get(v) ?? `#"${v.toString(16).padStart(8, "0")}"`;

// THUG2's script runtime builds a structure one entry at a time, and an entry replaces an earlier one with the same
// key (an unnamed value: key 0) of the same kind (src/engine/script/param_struct.cpp Struct::attach_module): an
// unnamed name only when it is the same name; any other kind always (an integer and a float count as one kind); the
// replaced one is gone, the new one goes last. `valueKind` is that kind, `replaces` that rule, `engineEntries` a
// structure's entries as the engine holds them.
function valueKind(v: QbValue): string {
    if (v instanceof Name) return "name";
    if (typeof v === "number" || v instanceof Float) return "number";
    if (v instanceof Local) return "local";
    if (v instanceof qb.Vector) return v.kind;
    if (v instanceof Struct) return "struct";
    if (Array.isArray(v)) return "array";
    return typeof v === "string" ? "string" : typeof v;
}
function replaces([ka, a]: qb.Entry, [kb, b]: qb.Entry): boolean {
    if ((ka?.value ?? 0) !== (kb?.value ?? 0) || valueKind(a) !== valueKind(b)) return false;
    return !(a instanceof Name && ka === null) || (a as Name).value === (b as Name).value;
}
export function engineEntries(s: Struct): qb.Entry[] {
    const kept: qb.Entry[] = [];
    for (const e of s.entries) {
        for (let i = kept.length - 1; i >= 0; i--) if (replaces(kept[i]!, e)) kept.splice(i, 1);
        kept.push(e);
    }
    return kept;
}

// A trigger's values the engine would drop keyed, as THUG2's own triggers are ({TripleInOrder a=Up b=Up Triangle 400}
// - its grindlist.qb GrindTricks): THPS3's and THPS4's {TripleInOrder Up Up Triangle 400} would lose an Up (the
// replacing rule above) and the trick system read past the trigger's end. Every trigger - a structure under a trigger
// key (Trigger, Alt_Trigger, Xbox_Trigger, NGC_Trigger), or a global one names (`triggerGlobals`: THPS4's
// `Trigger = TRIGGER_MANUAL_BRANCHFLIP`, a global {InOrder Square Square 200}); `trigger` says `value` itself is one -:
// each of its unnamed values (after the kind) that another unnamed value would replace gets a key - the next of a, b,
// c... the trigger doesn't use. Returns the value and how many triggers changed.
const REPEAT_KEYS = ["a", "b", "c", "d", "e", "f", "g", "h"];
export function withKeyedRepeats(value: QbValue, trigger = false): [QbValue, number] {
    let changed = 0;
    const keyed = (v: Struct): Struct => {
        const clash = v.entries.map(
            ([k, x], i) =>
                i > 0 &&
                k === null &&
                v.entries.some(([k2, y], j) => j !== i && k2 === null && replaces([null, x], [null, y])),
        );
        if (!clash.includes(true)) return v;
        changed++;
        const used = new Set(v.entries.flatMap(([k]) => (k === null ? [] : [k.value])));
        const free = REPEAT_KEYS.map(qb.checksum).filter((k) => !used.has(k));
        let next = 0;
        return new Struct(
            v.entries.map(([k, x], i): qb.Entry => {
                if (!clash[i]) return [k, x];
                const key = free[next++];
                if (key === undefined) throw new Error("career tricks: a trigger with more repeated values than keys");
                return [new Name(key), x];
            }),
        );
    };
    const walk = (v: QbValue, isTrigger: boolean): QbValue => {
        if (Array.isArray(v)) return v.map((x) => walk(x, false));
        if (!(v instanceof Struct)) return v;
        if (isTrigger) return keyed(v);
        return new Struct(v.entries.map(([k, x]): qb.Entry => [k, walk(x, k !== null && TRIGGER_KEYS.has(k.value))]));
    };
    return [walk(value, trigger), changed];
}
// (the trigger keys by checksum - the set's names are those of the source files, so the keys are matched by checksum)
const TRIGGER_KEYS = new Set(["Trigger", "Alt_Trigger", "Xbox_Trigger", "NGC_Trigger"].map(qb.checksum));

// The globals a trigger key names, followed through globals that name another (`Trigger = TRIGGER_MANUAL_BRANCHFLIP`):
// the engine reads the named global as the trigger (Struct read_sub_struct).
export function triggerGlobals(globals: ReadonlyMap<number, QbValue>): Set<number> {
    const out = new Set<number>();
    const follow = (v: QbValue): void => {
        while (v instanceof Name && globals.has(v.value) && !out.has(v.value)) {
            out.add(v.value);
            v = globals.get(v.value)!;
        }
    };
    const walk = (v: QbValue): void => {
        if (Array.isArray(v)) for (const x of v) walk(x);
        else if (v instanceof Struct)
            for (const [k, x] of v.entries) {
                if (k !== null && TRIGGER_KEYS.has(k.value)) follow(x);
                walk(x);
            }
    };
    for (const v of globals.values()) walk(v);
    return out;
}

// Every trigger in `fields` (the set: its globals by checksum) whose kind THUG2 knows and that, as the engine holds it
// (engineEntries), has fewer values after the kind than the kind reads (TRIGGER_VALUES): read_trigger would read
// past its end. Each as "<where>: <the trigger>". The set must have none.
export function shortTriggers(fields: ReadonlyMap<number, QbValue>, names: ReadonlyMap<number, string>): string[] {
    const out: string[] = [];
    const check = (s: Struct, where: string): void => {
        const kept = engineEntries(s);
        const kind = kept[0]?.[1];
        if (!(kind instanceof Name)) return;
        const wanted = TRIGGER_VALUES_BY_CHECKSUM.get(kind.value);
        if (wanted === undefined || kept.length - 1 >= wanted) return;
        const text = s.entries
            .map(
                ([k, x]) =>
                    (k === null ? "" : `${nameText(k.value, names)}=`) +
                    (x instanceof Name ? nameText(x.value, names) : String(x)),
            )
            .join(" ");
        out.push(
            `${where}: {${text}} keeps ${kept.length - 1} of the ${wanted} values ${nameText(kind.value, names)} reads`,
        );
    };
    const walk = (v: QbValue, where: string, isTrigger: boolean): void => {
        if (Array.isArray(v)) for (const [i, x] of v.entries()) walk(x, `${where}[${i}]`, false);
        else if (v instanceof Struct) {
            if (isTrigger) check(v, where);
            for (const [k, x] of v.entries)
                walk(
                    x,
                    `${where}.${k === null ? "_" : nameText(k.value, names)}`,
                    k !== null && TRIGGER_KEYS.has(k.value),
                );
        }
    };
    const named = triggerGlobals(fields);
    for (const [k, v] of fields) walk(v, nameText(k, names), named.has(k));
    return out;
}

// (round CAREERANIMS) Triggers written in script code - a structure under one of the keys above in a statement, or
// any structure whose first entry is an unnamed trigger kind - with a repeated unnamed button (the engine would keep
// one: the same loss as in the set's data). Returns how many. THPS3's and THPS4's scripts write none (their triggers are
// all trick-list data; the kinds' names appear in scripts only as other things - casmenu.qb's <press>, gamemenu.qb's
// InOrder); buildTrickSet refuses a translated script with one, so a game whose scripts do would be seen.
export function inlineRepeatedTriggers(code: Uint8Array, kinds: ReadonlySet<number>): number {
    const toks = [...qb.tokens(Buffer.concat([Buffer.from(code), Buffer.from([0])]), true)].map(([, t, p]) => ({
        t,
        v: t === 0x16 ? p.readUInt32LE(0) : -1,
    }));
    const eol = (t: number): boolean => t === 0x01 || t === 0x02;
    let found = 0;
    for (let i = 0; i < toks.length; i++) {
        if (toks[i]!.t !== 0x03) continue;
        let j = i + 1;
        while (j < toks.length && eol(toks[j]!.t)) j++;
        const underKey = i >= 2 && toks[i - 1]!.t === 0x07 && TRIGGER_KEYS.has(toks[i - 2]!.v);
        const kindFirst = toks[j]?.t === 0x16 && kinds.has(toks[j]!.v) && toks[j + 1]?.t !== 0x07;
        if (!underKey && !kindFirst) continue;
        const counts = new Map<number, number>();
        let depth = 0;
        for (let k = i; k < toks.length; k++) {
            const t = toks[k]!.t;
            if (t === 0x03 || t === 0x05) depth++;
            else if (t === 0x04 || t === 0x06) depth--;
            if (depth === 0) break;
            if (depth === 1 && t === 0x16 && toks[k + 1]?.t !== 0x07 && toks[k - 1]?.t !== 0x07)
                counts.set(toks[k]!.v, (counts.get(toks[k]!.v) ?? 0) + 1);
        }
        if ([...counts.values()].some((c) => c > 1)) found++;
    }
    return found;
}

// A value as NeverScript, its local strings (the tricks' names, 0x1C) in NeverScript's %"..." form - core's toNs
// writes the others.
const hasLocal = (v: QbValue): boolean =>
    v instanceof Local ||
    (Array.isArray(v) && v.some(hasLocal)) ||
    (v instanceof Struct && v.entries.some(([, x]) => hasLocal(x)));
export function valueNs(value: QbValue, names: ReadonlyMap<number, string>, indent: number): string {
    const pad = "    ".repeat(indent);
    if (value instanceof Local) return `%"${value.text.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
    if (!hasLocal(value)) return qb.toNs(value, names, indent).trimStart();
    if (Array.isArray(value))
        return `[\n${value.map((v) => `${pad}    ${valueNs(v, names, indent + 1)}`).join("\n")}\n${pad}]`;
    const s = value as Struct;
    const lines = s.entries.map(([k, v]) => {
        const text = valueNs(v, names, indent + 1);
        return `${pad}    ${k === null ? text : `${qb.nameText(k.value, names)}=${text}`}`;
    });
    return `{\n${lines.join("\n")}\n${pad}}`;
}

// `value` with each name in `renamed` replaced (a trick's Scr= naming one of the set's own scripts).
function renameNames(value: QbValue, renamed: ReadonlyMap<number, number>): QbValue {
    if (value instanceof Name) {
        const to = renamed.get(value.value);
        return to === undefined ? value : new Name(to);
    }
    if (value instanceof Struct) return new Struct(value.entries.map(([k, v]) => [k, renameNames(v, renamed)]));
    if (Array.isArray(value)) return value.map((v) => renameNames(v, renamed));
    return value;
}

// (round THPS4GOALS3) The scripts the set's tricks name per direction - the trick system runs one of them by the
// skater's direction and stance (the engine's trick_queue.cpp): a trick's Prefix + each suffix of its Template (THPS4's
// grinds: Prefix "Trick_Darkslide", Template1's "_BS" "_FS" "_BS_180"...), or the names of its Scripts list (THPS3's:
// Scripts=DarkSlideArray). `prefixes`: each Prefix trick's prefix and its scripts.
export function directionScripts(
    fields: ReadonlyMap<number, QbValue>,
    globals: ReadonlyMap<number, QbValue>,
): { scripts: Set<number>; prefixes: Map<number, { prefix: string; scripts: number[] }> } {
    const scripts = new Set<number>();
    const prefixes = new Map<number, { prefix: string; scripts: number[] }>();
    for (const [k, v] of fields) {
        if (!isStruct(v) || !isTrick(v)) continue;
        const prefix = v.get("Prefix");
        const template = v.get("Template");
        const suffixes =
            template instanceof Name ? (fields.get(template.value) ?? globals.get(template.value)) : undefined;
        if (typeof prefix === "string" && Array.isArray(suffixes)) {
            const its = [
                ...new Set(
                    suffixes.filter((x): x is string => typeof x === "string").map((x) => qb.checksum(prefix + x)),
                ),
            ];
            for (const s of its) scripts.add(s);
            prefixes.set(k, { prefix, scripts: its });
        }
        const list = v.get("Scripts");
        const array = list instanceof Name ? (fields.get(list.value) ?? globals.get(list.value)) : list;
        if (Array.isArray(array)) for (const x of array) if (x instanceof Name) scripts.add(x.value);
    }
    return { scripts, prefixes };
}

// A trick structure with its Prefix text changed.
function withPrefix(value: Struct, text: string): Struct {
    const key = qb.checksum("Prefix");
    return new Struct(value.entries.map(([k, v]) => [k, k?.value === key ? text : v]));
}

// A translated script (THUG2's format) with each name in `renamed` replaced: the set's own scripts calling each other
// (THPS4's Trick_Darkslide_BS_180 `Goto Trick_Darkslide_BS`) call the set's, not THUG2's of the old name.
export function renameCalls(code: Uint8Array, renamed: ReadonlyMap<number, number>): Buffer {
    const copy = Buffer.from(code);
    if (!renamed.size) return copy;
    for (const [at, t, p] of qb.tokens(copy, true)) {
        if (t !== 0x16) continue;
        const to = renamed.get(p.readUInt32LE(0));
        if (to !== undefined) copy.writeUInt32LE(to, at + 1);
    }
    return copy;
}

// (round T4SKIN) The source globals compiled scripts (`codes`, THUG2's format) name - a name token whose checksum is a
// global of `globals` and not `taken` - closed over the globals their values name (not taken either), in the order found.
export function scriptDataGlobals(
    codes: Iterable<Uint8Array>,
    globals: ReadonlyMap<number, QbValue>,
    taken: (name: number) => boolean,
): number[] {
    const out: number[] = [];
    const seen = new Set<number>();
    const take = (n: number): void => {
        if (seen.has(n) || !globals.has(n) || taken(n)) return;
        seen.add(n);
        out.push(n);
    };
    for (const code of codes) for (const [, t, p] of qb.tokens(code, true)) if (t === 0x16) take(p.readUInt32LE(0));
    for (let i = 0; i < out.length; i++) {
        const named = new Set<number>();
        namesIn(globals.get(out[i]!)!, named);
        for (const n of named) take(n);
    }
    return out;
}

// (round TRICKSALL) The source scripts the set brings that are the career's alone - defined as <id>_set_<name> and
// installed by name while it runs (the skater layer's install, src/game/skate/career_moves.cpp): every root the source
// game defines that isn't `taken` (THUG2 has it - installed over it already - or it is defined so already), except the
// shared level files' kills (`kills`) and the scripts its converted levels define (`levelScripts`) - the game's levels
// call those in every mode. In order of their checksums.
// (round T3CAS6) The source scripts a `GotoRandomScript [a b ...]` goes to, in `roots` or in the source scripts they
// name (followed through): the translator brings what a script calls and goes to, not the scripts GotoRandomScript's
// list names - THPS3's SkateShopDummyAI's GotoRandomScript [MuskaIdle] went to a script never brought.
const GOTO_RANDOM = qb.checksum("GotoRandomScript");
export function randomGotoScripts(
    files: readonly qb.QbFile[],
    roots: Iterable<number>,
    scripts: ReadonlySet<number>,
): Set<number> {
    const bodies = new Map<number, qb.Statement[]>();
    for (const f of files) for (const [k, v] of f.scripts) bodies.set(k, v);
    const seen = new Set<number>();
    const found = new Set<number>();
    const todo = [...roots];
    while (todo.length) {
        const s = todo.pop()!;
        if (seen.has(s)) continue;
        seen.add(s);
        for (const st of bodies.get(s) ?? []) {
            for (let i = 0; i < st.length; i++) {
                const [t, p] = st[i]!;
                if (t !== 0x16) continue;
                const n = p.readUInt32LE(0);
                if (n === GOTO_RANDOM && st[i + 1]?.[0] === 0x05) {
                    for (let j = i + 2; j < st.length && st[j]![0] !== 0x06; j++) {
                        if (st[j]![0] !== 0x16) continue;
                        const x = st[j]![1].readUInt32LE(0);
                        if (!scripts.has(x)) continue;
                        found.add(x);
                        todo.push(x);
                    }
                } else if (scripts.has(n)) todo.push(n);
            }
        }
    }
    return found;
}

export function careerOnlyScripts(
    roots: Iterable<number>,
    taken: (script: number) => boolean,
    kills: ReadonlySet<number>,
    levelScripts: ReadonlySet<number>,
    sourceScripts: ReadonlySet<number>,
): number[] {
    return [...roots]
        .filter((s) => sourceScripts.has(s) && !taken(s) && !kills.has(s) && !levelScripts.has(s))
        .sort((a, b) => a - b);
}

// The career `id`'s trick set from its staged source scripts (`folder`) and THUG2's (`game`). `compileScripts` turns
// translated scripts into NeverScript text (make_menu_level: appendScripts onto an empty file, decompiled by ns).
export function buildTrickSet(
    id: string,
    folder: string,
    game: string,
    compileScripts: (scripts: ReadonlyMap<number, Uint8Array>, names: ReadonlyMap<number, string>) => string,
    refused: ReadonlySet<number> = new Set(),
    career?: CareerRig,
    careerCode: Iterable<qb.QbFile> = [],
    levelScripts: ReadonlySet<number> = new Set(),
    messages?: LayerMessages,
    modeStarts: readonly string[] = [],
    skaterStarts: readonly string[] = [],
    soundGame?: string, // (round GLOBALSFX3) the game whose start-up sounds the scripts play: "THPS3" / "THPS4"
): TrickSet {
    unread.length = 0;
    // (round T1SKATER: the scripts in their game's format - THUG1's randoms carry weights; THPS3 / THPS4's none)
    const { files, sources } = readSources(
        folder,
        soundGame === undefined ? false : sourceWeights(soundGame),
        soundGame,
    );
    const levelOwn = levelOwnScripts(files, levelScripts); // (round PUSHPED2)
    const globals = new Map<number, QbValue>();
    const scripts = new Set<number>();
    const names = new Map<number, string>();
    for (const f of files) {
        for (const [k, v] of f.names) names.set(k, v);
        for (const [k, v] of f.globals) globals.set(k.value, v);
        for (const s of f.scripts.keys()) scripts.add(s);
    }
    const thug2 = thug2Globals(game);
    for (const [k, v] of thug2.names) if (!names.has(k)) names.set(k, v);
    for (const n of REPEAT_KEYS) names.set(qb.checksum(n), n);
    const buttons = padButtons(thug2.globals);

    // the skaters' key maps: any global array of structures with a default_trick_mapping (the skater profiles)
    const keyMaps = new Set<number>();
    for (const [, v] of globals) {
        if (!Array.isArray(v)) continue;
        for (const e of v) {
            const mapping = isStruct(e) ? e.get(PROFILE_MAPPING) : undefined;
            if (mapping instanceof Name) keyMaps.add(mapping.value);
        }
    }

    // the set: tricks, trick lists, key maps and the Edit Tricks list, closed over the data globals they name
    const chosen = new Set<number>();
    let tricks = 0;
    let lists = 0;
    for (const [k, v] of globals) {
        if (isTrick(v)) {
            chosen.add(k);
            tricks++;
        } else if (isMoveTable(v, globals, buttons)) {
            chosen.add(k);
            lists++;
        }
    }
    for (const k of keyMaps) if (globals.has(k)) chosen.add(k);
    const editList = qb.checksum(EDIT_TRICKS_LIST);
    if (globals.has(editList)) chosen.add(editList);
    const roots = new Set<number>();
    const todo = [...chosen];
    while (todo.length) {
        const k = todo.pop()!;
        const value = globals.get(k)!;
        const named = new Set<number>();
        namesIn(value, named);
        // (a grind of THPS4's form: its scripts are its Prefix + each of its Template's suffixes - the trick system's
        // naming, the engine's trick_queue.cpp)
        const prefix = isStruct(value) ? value.get("Prefix") : undefined;
        const template = isStruct(value) ? value.get("Template") : undefined;
        const suffixes = template instanceof Name ? globals.get(template.value) : undefined;
        if (typeof prefix === "string" && Array.isArray(suffixes))
            for (const s of suffixes) if (typeof s === "string") named.add(qb.checksum(prefix + s));
        for (const n of named) {
            if (globals.has(n) && !chosen.has(n)) {
                chosen.add(n);
                todo.push(n);
            } else if (scripts.has(n)) roots.add(n);
        }
    }

    // (round CAREERTRICKS) the career's trick namespace is closed - only what its game defines starts a move:
    //   - THUG2's move tables (isMoveTable: trick lists, trigger tables, the flips and rolls) the source game had none
    //     of: empty;
    //   - THUG2's trick structures the set has no field of: absent while the career runs (`lacks` - the engine takes
    //     THUG2's global of the name out of the table, src/game/skate/career_moves.h).
    const emptied: string[] = [];
    let thug2ListTricks = 0;
    let thug2TableEntries = 0;
    for (const [k, v] of thug2.globals) {
        if (!isMoveTable(v, thug2.globals, buttons)) continue;
        thug2ListTricks += (v as QbValue[]).length;
        if (!chosen.has(k)) {
            emptied.push(nameText(k, names));
            thug2TableEntries += (v as QbValue[]).length;
        }
    }
    emptied.sort();
    const lacksKeys = [...thug2.globals]
        .filter(([k, v]) => isTrick(v) && !chosen.has(k))
        .map(([k]) => k)
        .sort((a, b) => a - b);
    const lacks = lacksKeys.map((k) => nameText(k, names)).sort();

    const fields = new Map<number, QbValue>();
    let keyedTriggers = 0;
    const namedTriggers = triggerGlobals(new Map([...chosen].map((k) => [k, globals.get(k)!])));
    for (const k of [...chosen].sort((a, b) => a - b)) {
        const [value, keyed] = withKeyedRepeats(globals.get(k)!, namedTriggers.has(k));
        fields.set(k, value);
        keyedTriggers += keyed;
    }
    for (const n of emptied) fields.set(qb.checksum(n), []);

    // the scripts the set names that THUG2 hasn't, translated in the skater's context - and two kinds THUG2 has, the
    // source game's own of them instead, translated under the set's name for it (<id>_set_<script>: not a level's
    // name - a ported level brings tricks of its own under <id>_<name>, thps4_goal_tricks) and named so by the set's tricks:
    //   - those whose THUG2 body starts a move the career's game lacked (`refused`: the start commands of those moves,
    //     career_moves.ts refusedCommands - THUG2's ToggleNollieRegular puts the skater in the pressure stance THPS3 /
    //     THPS4 never had);
    //   - (round THPS4GOALS3) a trick's own scripts - the ones it names per direction (directionScripts): the trick IS
    //     its script there (THPS4's Trick_Darkslide_BS: `grind {name score anims type IsSpecial ...}`). THUG2 reuses
    //     some of those names for other tricks - its Trick_Darkslide_BS is a grind tap (IsATap: DoBalanceTrick starts
    //     no balance, src/game/rider/balance_trick.cpp), so the career's special grind had no balance and never fell.
    //     A script a trick names with Scr= runs the trick's Params (FlipTrick, GrabTrick): THUG2's of that name stays.
    const t2 = new scriptPort.Thug2(game);
    // (its body, or a THUG2 script its body runs - one level: deeper is the skater's state flow, Goto OnGroundAi...)
    const startsRefused = (script: number, depth = 0): boolean =>
        [...(t2.bodies.get(script) ?? [])].some(
            (n) => refused.has(n) || (depth === 0 && t2.scripts.has(n) && startsRefused(n, 1)),
        );
    const direction = directionScripts(fields, globals);
    const own = [...roots].filter((s) => t2.scripts.has(s) && (startsRefused(s) || direction.scripts.has(s)));
    // (a trick naming its scripts by Prefix + Template: all of them under the set's prefix once one is the source's)
    const prefixed = new Map<number, string>();
    for (const [trick, { prefix, scripts: its }] of direction.prefixes) {
        if (!its.some((s) => own.includes(s))) continue;
        prefixed.set(trick, `${id}_set_${prefix}`);
        for (const s of its) if (scripts.has(s) && !own.includes(s)) own.push(s);
    }
    const renamed = new Map<number, number>();
    for (const s of own) {
        const name = `${id}_set_${nameText(s, names)}`;
        names.set(qb.checksum(name), name);
        renamed.set(s, qb.checksum(name));
    }
    if (renamed.size) for (const [k, v] of fields) fields.set(k, renameNames(v, renamed));
    for (const [k, text] of prefixed) fields.set(k, withPrefix(fields.get(k) as Struct, text));
    // (round CAREERSKATER) the source game's skater layer (skaterLayerScripts): every script of it is brought - those
    // THUG2 has a script of the name of are defined as <id>_set_<name> and installed over THUG2's by name while the
    // career runs (`layer`, the engine's career_moves.h), so whatever calls the name - the engine, an exception, a
    // trick's Scr, THUG2's own scripts - runs the source game's; calls to them are left by name (a name a script calls
    // may also be an animation's or a flag's: only the definition is renamed).
    const layerScripts = skaterLayerScripts(files);
    const model = modelScripts(files);
    const particle = particleScripts(files, t2.members); // (round SKATERUI2)
    const defined = new Map(renamed);
    const layer = new Map<number, number>();
    for (const s of [...layerScripts].sort((a, b) => a - b)) {
        roots.add(s);
        if (!t2.scripts.has(s)) continue;
        const name = `${id}_set_${nameText(s, names)}`;
        names.set(qb.checksum(name), name);
        defined.set(s, qb.checksum(name));
        layer.set(s, qb.checksum(name));
    }
    // (round TRICKSALL) and every other script the set brings - the source game's own that THUG2 has none of - the same
    // way: defined as <id>_set_<name>, installed by name while the career runs. Brought under its own name it was a
    // global of the one overlay every career shares, and two careers' of a name collided - the later career's in both
    // (THPS3's FlipGrabBlend, bails and special grinds - Trick_Handstand5050_BS - ran in the THPS4 career with THPS3's
    // clips, which that career never loads). Kept under their own names: the shared level files' kills (killScripts),
    // which the game's levels call in every mode, and the scripts its converted levels define.
    // (round T3CAS6) the source game's skate-shop skater script (THPS3's SkateShopDummyAI: each pro's own idle, picked
    // by ProfileEquals) brought as the layer's are, and installed as THUG2's cas_skater_idle while the career runs - the
    // career's Create-a-Skater skater idles as its game's shop skater did
    const shopIdle = career?.shopIdle === undefined ? undefined : qb.checksum(career.shopIdle);
    if (shopIdle !== undefined && scripts.has(shopIdle)) {
        roots.add(shopIdle);
        // (round SHOPCAM: one THUG2 has a script of the name of - THPS4's SkateshopAI - brought under the layer's name
        // as SHOP_SKATER_GO's is below; THUG2's of the name ran in its place)
        if (t2.scripts.has(shopIdle) && !defined.has(shopIdle)) {
            const name = `${id}_set_${nameText(shopIdle, names)}`;
            names.set(qb.checksum(name), name);
            defined.set(shopIdle, qb.checksum(name));
        }
    }
    // (round T3CAS8: its skater select's reaction on choosing - SHOP_SKATER_GO - its game's own when it had one, brought
    // and installed as the layer's are)
    const shopGo = qb.checksum(SHOP_SKATER_GO);
    if (shopIdle !== undefined && scripts.has(shopIdle) && scripts.has(shopGo)) {
        roots.add(shopGo);
        if (t2.scripts.has(shopGo) && !defined.has(shopGo)) {
            const name = `${id}_set_${SHOP_SKATER_GO}`;
            names.set(qb.checksum(name), name);
            defined.set(shopGo, qb.checksum(name));
            layer.set(shopGo, qb.checksum(name));
        }
    }
    // (round CAREERPLAY) the scripts its career menu's mode rows run to start their mode in a level (career_menu.ts
    // modeStarts: THPS4's Practice, start_practice_run) - run by no object (the menu ran them), installed as the layer's
    // are; the port runs each once its level has loaded (ported_careers.ts ported_career_mode_start)
    const modeRoots = new Set(modeStarts.map(qb.checksum).filter((s) => scripts.has(s)));
    for (const s of modeRoots) roots.add(s);
    // (round CAREERFE2) the scripts its front end's screens send the skater to (MakeSkaterGoto - career_front_end.ts
    // frontEndGotos: THPS3's MoveToCounter, Player1MoveBack): run by the skater, translated as its other scripts are
    for (const s of skaterStarts.map(qb.checksum)) if (scripts.has(s) && !modeRoots.has(s)) roots.add(s);
    // (and the scripts the roots' GotoRandomScript lists go to - randomGotoScripts)
    const randomGotos = randomGotoScripts(files, roots, scripts);
    for (const s of randomGotos) roots.add(s);
    // (round T4SEL: and the scripts the special items those scripts make run - specialItemScripts)
    const itemScripts = specialItemScripts(new Map(files.flatMap((f) => [...f.scripts])), globals, roots);
    for (const s of itemScripts) roots.add(s);
    // (round SOURCEBLOOD, D-156: the blood commands the source game defines a script of - layerBlood calls the source's
    // own, brought as <id>_set_<name> like the layer's: every call of the name is rewritten to the layer's wrapper, so
    // the definition is the career's under that name only; a skater-layer one THUG2 has a script of is installed over it
    // above, as the layer's are)
    const bloodOwn = new Map<string, string>();
    for (const command of Object.keys(BLOOD_COMMANDS)) {
        const k = qb.checksum(command);
        if (!scripts.has(k)) continue;
        roots.add(k);
        if (!defined.has(k)) {
            const name = `${id}_set_${command}`;
            names.set(qb.checksum(name), name);
            defined.set(k, qb.checksum(name));
        }
        bloodOwn.set(command, names.get(defined.get(k)!)!);
    }
    const kills = killScripts(files);
    for (const s of careerOnlyScripts(roots, (x) => t2.scripts.has(x) || defined.has(x), kills, levelOwn, scripts)) {
        const name = `${id}_set_${nameText(s, names)}`;
        names.set(qb.checksum(name), name);
        defined.set(s, qb.checksum(name));
        layer.set(s, qb.checksum(name));
    }
    // (round SKATERUI2) the scripts its game's engine ran for a skater member, installed under THUG2's script for that
    // member (THUG2_MEMBER_SCRIPTS) - brought (the layer's, or the set's own) like any other
    for (const [member, own] of Object.entries(career?.memberScripts ?? {})) {
        const thug2Script = THUG2_MEMBER_SCRIPTS[member];
        const k = qb.checksum(own);
        if (thug2Script === undefined)
            throw new Error(`career tricks: THUG2's script for the member ${member} isn't known`);
        if (!roots.has(k)) continue;
        names.set(qb.checksum(thug2Script), thug2Script);
        layer.set(qb.checksum(thug2Script), defined.get(k) ?? k);
    }
    const noInit = `${id}_set_${FRONT_END_SKATER_INIT}`;
    const shopRuns = shopIdle !== undefined && roots.has(shopIdle);
    if (shopRuns) {
        for (const n of [CAS_SKATER_IDLE, SHOP_SKATER_IDLE]) {
            names.set(qb.checksum(n), n);
            layer.set(qb.checksum(n), defined.get(shopIdle) ?? shopIdle);
        }
        names.set(qb.checksum(FRONT_END_SKATER_INIT), FRONT_END_SKATER_INIT);
        names.set(qb.checksum(FRONT_END_SKATER_BOARD_OFF), FRONT_END_SKATER_BOARD_OFF);
        names.set(qb.checksum(noInit), noInit);
        names.set(shopGo, SHOP_SKATER_GO);
    }
    // (none when its game had no such script: the empty script the front end's skater init gets)
    const shopGoNone = shopRuns && !layer.has(shopGo);
    const missing = [...roots].filter((s) => !t2.scripts.has(s) || defined.has(s));
    // (THUG2 seen without those scripts, so the translator brings the source game's)
    const view: scriptPort.Thug2 = defined.size
        ? Object.assign(Object.create(t2) as scriptPort.Thug2, {
              scripts: new Set([...t2.scripts].filter((s) => !defined.has(s))),
          })
        : t2;
    // (round CAREERSKATER2) the layer's messages, as the career's levels write theirs (LayerMessages)
    const written = messages?.make(globals, names, `${id}_layer`);
    const rewrites = new Map(
        written === undefined ? [] : (messages?.commands ?? []).map((c) => [qb.checksum(c), written.rewrite] as const),
    );
    // (round BATCH13: the blood commands - by THUG2's setting: layerBlood; round SOURCEBLOOD: the source's own where it
    // defines them)
    const blood = layerBlood(`${id}_layer`, bloodOwn);
    const bloodBrought = new Set([...bloodOwn.keys()].map(qb.checksum));
    // (round T3PARTICLES: the skater particles its game's engine made - layerEngineParticles)
    const engineParticles =
        career?.engineParticles === undefined
            ? undefined
            : layerEngineParticles(`${id}_layer`, id, career.engineParticles, t2.scripts);
    for (const [thug2, script] of engineParticles?.installs ?? []) {
        names.set(qb.checksum(thug2), thug2);
        names.set(qb.checksum(script), script);
    }
    for (const [k, rewrite] of blood.rewrites) rewrites.set(k, rewrite);
    // (round REACH-T4NODES2, D-151: its particle systems' textures by its own names - its levels load them so)
    const textureRenames = career?.particleTextureRenames?.(sources) ?? null;
    // (round CAREERPLAY: the pause key's binding - pauseKeyRewrite - after any other rewrite of the command)
    {
        const command = qb.checksum("SetScreenElementProps");
        const before = rewrites.get(command);
        rewrites.set(command, (toks) => {
            const out = before === undefined ? toks : before(toks);
            return out === null ? null : pauseKeyRewrite(out);
        });
        names.set(qb.checksum(PAUSE_KEY_HANDLER), PAUSE_KEY_HANDLER);
    }
    // (round T3TUT4: its engine's pause command, where it had a real one - ENGINE_PAUSE; soundGame is the source game)
    {
        const command = soundGame === undefined ? undefined : ENGINE_PAUSE[soundGame.toUpperCase()];
        if (command !== undefined) {
            rewrites.set(qb.checksum(command), enginePauseRewrite);
            for (const n of [PAUSE_ALLOWED, PAUSE_DISALLOWED]) names.set(qb.checksum(n), n);
        }
    }
    for (const n of blood.scripts) names.set(qb.checksum(n), n);
    const messageScripts = [...(written?.scripts ?? []), ...blood.scripts].map(qb.checksum);
    let translatedOut = new Map<number, Buffer>();
    let brought = 0;
    let leftOut: [string, number][] = [];
    if (missing.length) {
        // (the scripts run on the skater, as the source game's trick system ran them: the commands the port leaves out
        // of level scripts that THUG2's skater has - its C functions, member functions and scripts - are kept; a first
        // pass finds which; and THUG2's scripts they call are taken as THUG2's skater runs them - its own tricks call
        // them on the skater: provided, not checked against the level objects' components)
        const translate = (keptIn: string[]): [scriptPort.Translator, Map<number, Buffer>] => {
            // (round CAREERSKATER: and the scripts its game's converted levels define - their own, never brought into
            // the overlay too: a level replacing an overlay script takes it away at its unload)
            const tr = new scriptPort.Translator(sources, view, () => true, [], [], names, {
                ...platformOption(game), // (round PLATFORMTESTS, D-157: the source game's PC platform answers)
                ...sourceTextOption(game), // (round T3TUT3: its game's button glyphs as THUG2's tags)
                keptIn,
                // (round T1SKATER: and the blood commands' names - the layer rewrites every call of them to its blood
                // scripts; THUG1's skutils.qb has a `script BloodOff {}` of its own, which brought under its name was a
                // second global BloodOff beside the one THPS4's levels define, taken away at their unload)
                // (round SOURCEBLOOD: but those the source defines - brought under the set's names, bloodOwn - though
                // its levels define one too: THPS4's levels' BloodOff, theirs under its own name)
                provided: [
                    ...view.scripts,
                    ...levelOwn,
                    ...careerCommands,
                    ...messageScripts,
                    ...blood.rewrites.keys(),
                ].filter((k) => !bloodBrought.has(k)),
                auditPart: "career tricks",
                rewrites,
                // (round REACH-T4NODES2, D-151: its particle systems' textures by its own names - its levels load them so)
                renames: textureRenames,
                // (round T4GOALS5: its game's exception commands on the object when its engine had them so)
                objectExceptions: scriptPort.OBJECT_EXCEPTION_GAMES.has(id),
                // (round LUGE: a `Skater:command` statement of its scripts kept, run on the skater - THPS4's
                // GetSkaterState is `Skater:GetTags` and `return state=<state>`: without the object, the translator left
                // its one call out and every caller read no state - London's net trap D, the coppers' hats)
                objects: new Map([[qb.checksum("Skater"), [scriptPort.SKATER, true]]]),
            });
            // (round SKINDARK: the model scripts as THUG2's model builder runs them - MODEL_BUILDER; round SKATERUI2: the
            // particle systems' scripts as the system runs them - PARTICLE_SYSTEM)
            return [
                tr,
                tr.run(
                    missing
                        .filter((s) => tr.canBring(s))
                        .map((s) => [
                            s,
                            modeRoots.has(s)
                                ? scriptPort.NONE
                                : model.has(s)
                                  ? MODEL_BUILDER
                                  : particle.has(s)
                                    ? PARTICLE_SYSTEM
                                    : scriptPort.SKATER,
                        ]),
                ),
            ];
        };
        const [first] = translate([]);
        const keptIn = [...first.leftOut.keys()]
            .filter((r) => r.startsWith("left out: "))
            .map((r) => r.slice("left out: ".length))
            .filter((c) => {
                const k = qb.checksum(c);
                // (round BATCH13: and a command the layer rewrites - the translator tests the source's name, which
                // THUG2 may not have: THPS3's BloodOff)
                return (
                    t2.cfuncs.has(k) ||
                    t2.members.has(k) ||
                    view.scripts.has(k) ||
                    layerScripts.has(k) ||
                    rewrites.has(k)
                );
            });
        const [tr, translated] = translate(keptIn);
        const out = new Map(
            [...translated].map(([k, v]): [number, Buffer] => {
                const to = defined.get(k);
                if (to === undefined) return [k, renameCalls(v, renamed)];
                // (the script's name: its bytes start 0x23, then the name token 0x16 and its checksum)
                const copy = renameCalls(v, renamed);
                if (copy[0] !== 0x23 || copy[1] !== 0x16)
                    throw new Error(`career tricks: ${nameText(k, names)} isn't a script`);
                copy.writeUInt32LE(to, 2);
                return [to, copy];
            }),
        );
        // (round TRICKSALL) a shared level file's kill brought under its own name (the levels call it in every mode) is
        // the career's too while it runs: a copy as <id>_set_<name> installed by name - two games' shared files define
        // some of the same names (THPS3's sk3_scripts and THPS4's SK4_Scripts: ScottKills), and the overlay's one
        // global of the name is the later career's
        for (const [k, v] of [...out])
            if (kills.has(k) && !defined.has(k)) {
                const name = `${id}_set_${nameText(k, names)}`;
                const to = qb.checksum(name);
                names.set(to, name);
                const copy = Buffer.from(v);
                copy.writeUInt32LE(to, 2);
                out.set(to, copy);
                layer.set(k, to);
            }
        brought = out.size;
        leftOut = [...tr.leftOut].sort((a, b) => b[1] - a[1]);
        translatedOut = out;
    }
    // (round SHOPCAM) the shop skater script's own SkaterInit, its first statement, front_end_skater_init's
    // (splitSkaterInit); none: front_end_skater_init does nothing (noInit)
    const ownInit = `${id}_set_shop_skater_init`;
    let initOwn = false;
    if (shopRuns && shopIdle !== undefined) {
        const key = defined.get(shopIdle) ?? shopIdle;
        const code = translatedOut.get(key);
        const split = code === undefined ? undefined : splitSkaterInit(code, qb.checksum(ownInit));
        if (split !== undefined) {
            names.set(qb.checksum(ownInit), ownInit);
            translatedOut.set(key, split.idle);
            translatedOut.set(qb.checksum(ownInit), split.init);
            initOwn = true;
        }
    }

    // (round T4SKIN) the source game's data globals the brought scripts read that THUG2 has none of: with the set, closed
    // over the globals they name - a name only the source game defines resolves to nothing otherwise. THPS4's grinds
    // (Trick_5050_FS: `grind {... ExtraTricks=Extra_5050_FS}`) name their extra-trick lists by aliases
    // (grindscripts.qb `Extra_5050_FS = Extra_FS_Grinds`), which no trick's data names: SetExtraTricks read the list
    // through null in a grind.
    // (round T1ANIMS) and the skater layer's own data globals (its skater files') that THUG2 defines differently: the set
    // brings the layer whole (career_resolution.ts skaterLayer leaves them to it), so the source's value, not THUG2's -
    // THUG1's BailBoardComponents (its bail board on the skater's skeleton) stayed THUG2's, on THPS6_human
    const layerGlobals = new Map<number, QbValue>();
    for (const f of files)
        if (SKATER_LAYER_FILES.test(f.name) || SKATER_FILES_OFF_BOARD.test(f.name))
            for (const [k, v] of f.globals) layerGlobals.set(k.value, v);
    const keepsThug2 = (n: number): boolean => {
        const theirs = layerGlobals.get(n);
        const ours = thug2.globals.get(n);
        return ours !== undefined && (theirs === undefined || globalShape(theirs) === globalShape(ours));
    };
    const fromScripts = scriptDataGlobals(
        translatedOut.values(),
        globals,
        (n) => chosen.has(n) || keepsThug2(n) || scripts.has(n),
    );
    for (const k of fromScripts) chosen.add(k);
    const scriptTriggers = triggerGlobals(new Map(fromScripts.map((k) => [k, globals.get(k)!])));
    for (const k of fromScripts)
        fields.set(k, renameNames(withKeyedRepeats(globals.get(k)!, scriptTriggers.has(k))[0], renamed));
    const scriptData = fromScripts.map((k) => nameText(k, names)).sort();

    // (round CAREERANIMS) triggers written in the translated scripts with a repeated button: none may be
    const kindsKnown = new Set(THUG2_TRIGGERS.map(qb.checksum));
    let inlineTriggers = 0;
    for (const [k, code] of translatedOut) {
        const n = inlineRepeatedTriggers(code, kindsKnown);
        if (n) throw new Error(`career tricks: ${nameText(k, names)} writes a trigger with a repeated button (${n})`);
        inlineTriggers += n;
    }

    // (round CAREERANIMS) the set's animations: the source game's own (career_anims.ts), renamed `<id>_<name>`
    let anims: TrickSet["anims"];
    let animCounts: TrickSet["counts"]["anims"];
    if (career !== undefined) {
        const keys = animationKeys([...files, ...thug2.files]);
        const found = trickAnims(id, fields, translatedOut, keys, animSetRows(files, career.animSet), t2.anims, names);
        const unreadable: string[] = [];
        const rows = found.rows.filter((r) => {
            const why = career.rig.unreadable(r);
            if (why !== undefined) unreadable.push(`${r.desc}: ${why}`);
            return why === undefined;
        });
        // (round T4CAS3: a skater on its game's own skeleton plays its game's clips under their own names - the set's
        // names stay as they are, and every clip of its game's skater sets is loaded with it, THUG2's states' too)
        const own = career.rig.own !== undefined;
        const renamed = new Map<number, number>();
        for (const r of own ? [] : rows) {
            const to = animName(id, r.desc);
            names.set(qb.checksum(to), to);
            renamed.set(qb.checksum(r.desc), qb.checksum(to));
        }
        for (const [k, v] of fields) fields.set(k, renameAnims(v, keys, renamed));
        for (const [k, code] of translatedOut) translatedOut.set(k, renameScriptAnims(code, keys, renamed));
        // (round T1ANIMS) on its own skeleton, the skeleton its game's skater scripts name is that one: THUG1's bail
        // board (BailBoardComponents' skeleton component, THPS5_human) is the skater's board geometry, skinned to the
        // skater's skeleton - drawn on THUG2's 50 bones, its bones were past the board's palette (render::get_skin)
        const source = career.rig.sourceSkeleton;
        if (own && source !== undefined) {
            const to = skeletonName(id);
            names.set(qb.checksum(to), to);
            const map = new Map([[qb.checksum(source), qb.checksum(to)]]);
            for (const [k, v] of fields) fields.set(k, renameNames(v, map));
            for (const [k, code] of translatedOut) translatedOut.set(k, renameCalls(code, map));
        }
        // (round BATCH9: the clips of THUG2's skater states the career's levels send the skater into - stateAnims)
        const states = own
            ? []
            : stateAnims(careerCode, t2, animSetRows(files, career.animSet)).rows.filter((r) => {
                  const why = career.rig.unreadable(r);
                  if (why !== undefined) unreadable.push(`${r.desc}: ${why}`);
                  return why === undefined;
              });
        anims = { rows: [...rows, ...states], rig: career.rig };
        animCounts = {
            own: rows.length,
            thug2Had: rows.filter((r) => t2.anims.has(qb.checksum(r.desc))).length,
            missing: found.missing,
            unreadable,
            states: states.map((r) => r.desc),
            named: found.named.map((n) => [n, nameText(n, names)]),
        };
    }
    // (round GLOBALSFX3) the game's start-up sounds of THUG2's names are its own, under names of their own
    let madeSounds: CareerSounds | undefined;
    const soundEntry = soundGame === undefined ? undefined : PERM_ENTRY[soundGame.toUpperCase()];
    if (soundGame !== undefined && soundEntry !== undefined) {
        const sfx = sources.find((src) => src.label.toLowerCase() === "skater_sfx.qb");
        madeSounds = renameBuilt(
            soundGame,
            sfx === undefined ? [] : permSounds(sfx, soundEntry),
            translatedOut,
            names,
            t2,
        );
    }
    const soundNs = madeSounds === undefined ? "" : loaderNs(id, madeSounds, names);
    const scriptsNs =
        (translatedOut.size ? compileScripts(translatedOut, names) : "") +
        blood.ns +
        (engineParticles?.ns ?? "") +
        (shopRuns ? `script ${noInit} {\n}\n` : "") +
        soundNs;

    const unknown = new Set<number>();
    for (const v of fields.values()) triggerKinds(v, unknown);
    for (const k of triggerGlobals(fields)) {
        const first = (fields.get(k) as Struct | undefined)?.entries?.[0];
        if (first && first[0] === null && first[1] instanceof Name) unknown.add(first[1].value);
    }
    const known = new Set(THUG2_TRIGGERS.map(qb.checksum));
    const unknownTriggers = [...unknown].filter((k) => !known.has(k)).map((k) => nameText(k, names));
    const short = shortTriggers(fields, names);

    // (round T4SEL) its special items: its game's own models, skeletons and animation sets
    const specialItems =
        career?.specialItems === undefined ? undefined : portSpecialItems(id, fields, career.specialItems, names);
    const global = `${id}_trick_set`;
    const struct = new Struct([...fields].map(([k, v]) => [new Name(k), v]));
    // (round CAREERSKATER) the layer's install: each of THUG2's names its translated script
    const installs = [...layer].filter(([, to]) => translatedOut.has(to));
    if (shopRuns) {
        installs.push([qb.checksum(FRONT_END_SKATER_INIT), qb.checksum(initOwn ? ownInit : noInit)]);
        installs.push([qb.checksum(FRONT_END_SKATER_BOARD_OFF), qb.checksum(noInit)]);
    }
    if (shopGoNone) installs.push([shopGo, qb.checksum(noInit)]);
    for (const [thug2, script] of engineParticles?.installs ?? [])
        installs.push([qb.checksum(thug2), qb.checksum(script)]);
    const notBrought = [...layerScripts]
        .filter((s) => !translatedOut.has(layer.get(s) ?? s))
        .map((s) => nameText(s, names))
        .sort();
    const layerGlobal = `${id}_skater_layer`;
    const layerNs = `${layerGlobal} = ${valueNs(new Struct(installs.map(([k, to]) => [new Name(k), new Name(to)])), names, 0)}\n`;
    const lacksGlobal = `${global}_lacks`;
    const lacksNs = `${lacksGlobal} = ${valueNs(
        lacksKeys.map((k) => new Name(k)),
        names,
        0,
    )}\n`;
    const ns = `${global} = ${valueNs(struct, names, 0)}\n${lacksNs}${layerNs}${scriptsNs}${specialItems?.ns ?? ""}`;
    return {
        global,
        lacksGlobal,
        lacks,
        fields,
        layerGlobal,
        ns,
        messagesNs: () => written?.ns() ?? "",
        translated: translatedOut,
        layerNames: installs.map(([k]) => k),
        rewrites,
        renames: textureRenames,
        provided: [...careerCommands, ...messageScripts],
        ...(specialItems === undefined ? {} : { specialItems }),
        ...(madeSounds === undefined ? {} : { sounds: madeSounds }),
        ...(soundNs === "" ? {} : { soundLoader: loaderName(id) }),
        counts: {
            tricks,
            lists,
            keyMaps: keyMaps.size,
            data: chosen.size - tricks - lists - scriptData.length,
            scriptData,
            emptied,
            thug2TableEntries,
            lacks: lacks.length,
            scripts: brought,
            scriptsLeftOut: leftOut,
            unknownTriggers,
            thug2ListTricks,
            ownScripts: own.map((k) => nameText(k, names)),
            unread: [...unread],
            keyedTriggers,
            shortTriggers: short,
            inlineTriggers,
            layer: {
                scripts: layerScripts.size,
                installed: installs.length,
                ownOnly: [...layerScripts].filter((s) => !t2.scripts.has(s) && translatedOut.has(layer.get(s) ?? s))
                    .length,
                ownNamed: [...translatedOut.keys()].filter((s) => scripts.has(s)).length,
                notBrought,
            },
            anims: animCounts,
            modeStarts: {
                // (round SHOPCAM: under the layer's name, or the set's own - the shop skater script, run by name)
                brought: [...modeStarts, ...skaterStarts].filter((n) =>
                    translatedOut.has(layer.get(qb.checksum(n)) ?? defined.get(qb.checksum(n)) ?? qb.checksum(n)),
                ),
                notBrought: [...modeStarts, ...skaterStarts].filter(
                    (n) =>
                        !translatedOut.has(layer.get(qb.checksum(n)) ?? defined.get(qb.checksum(n)) ?? qb.checksum(n)),
                ),
            },
            engineParticles: (() => {
                const members = Object.entries(career?.engineParticles?.members ?? {});
                const calls = memberCalls(
                    files,
                    members.map(([m]) => m),
                );
                return members.map(([member, command]) => ({ member, command, calls: calls.get(member) ?? 0 }));
            })(),
        },
        anims,
    };
}
