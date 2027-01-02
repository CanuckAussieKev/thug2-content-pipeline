// NOT ORIGINAL - (round SRCDEFS) a ported career runs its source game's own definition of every script and global its
// code reaches.
//
// The rule (the user, 2026-12-19: "Why do we keep keeping THUG2 stuff when i explicitly said multiple times we
// shouldn't?"): in a ported career every script and global the career's code reaches is the SOURCE game's own definition
// wherever the source game defines that name. THUG2's stays only where the source has none, or where THUG2's engine calls
// the name and needs THUG2's form - a host entry (career_resolution_hosts.json: its reason and its call site).
//
// The names are career_resolution.ts's: every name the career's code reaches (its levels' scripts the career runs, its
// layers' translated scripts) - closed over the source's definitions the career runs - that the source defines and THUG2
// defines too, differently (a script's shape, a global's value; an alike one is the same definition: THUG2's stays), and
// no host entry keeps. Each comes from the source game's scripts the converter staged beside the career:
//   - a script: translated by the script port (thug2-level-converter-core script_port Translator) as the career's other
//     layers' are, defined as <id>_src_<name> in the overlay and installed over THUG2's name while the career runs - the
//     career's source layer (`<id>_source_layer = {<name>=<id>_src_<name> ...}`, the engine's career_moves.h, as the
//     skater layer). Whoever calls the name then - the career's levels, its other layers, the engine, THUG2's own scripts
//     - runs the source game's: no call site is rewritten (a name a script calls may also be a flag's or an animation's -
//     career_tricks.ts's reason for installing by name). The scripts they reach that only the source has come along the
//     same way;
//   - a global: the source's value, installed over THUG2's while the career runs (`<id>_source_globals = {...}`, as the
//     trick set's and the Create-a-Skater set's), with the data globals the brought scripts read that only the source
//     has; a special item's details structure (Type=SpecialItem) made of the game's own skeleton, model and animations
//     (career_special_items.ts, the trick set's converter of them).
// What the career's other parts install already (its trick set, skater layer, Create-a-Skater set) is theirs.
// (round SRCDEFS2) The roots include the scripts THUG2's engine starts by name (career_resolution.ts engineRoots - the
// decomp's src/ listed by tools/engine_started_scripts.ts): the race's next waypoint, the horse's next spot, the
// minigame's cash panel... - one the source defines differently, or only the source defines, is brought and installed
// under its name the same way, unless a host entry keeps THUG2's (a name, or the engine call site - net games, the park
// editor, the tools, the new front end's screens).
// (round T1BEGIN) The Create-a-Skater layer's names (career_resolution.ts casLayer: the part lists and what they name)
// are never brought alone: their files are the source game's own, which only a Create-a-Skater set converts - a career
// without one keeps THUG2's layer (the host list's set entry create_a_skater).

import * as fs from "node:fs";
import * as path from "node:path";
import * as menuScreens from "thug2-level-converter-core/level_port/menu_screens.ts";
import { particleTextureStrings } from "thug2-level-converter-core/level_port/particle_textures.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { type Decompile, splitGlobals } from "./career_cas.ts";
import { platformOption, sourceTextOption } from "./career_platform.ts";
import {
    addFreeSkateCode,
    addLevelsCode,
    type CareerCode,
    careerFlowHosts,
    careerPrefix,
    type Definitions,
    type EngineScript,
    emptyCode,
    engineGlobalRoots,
    engineRoots,
    type HostList,
    levelMenuHosts,
    mentions,
    ownNameCalls,
    pauseMenuScreens,
    pauseMenuScripts,
    type Row,
    readEngineGlobals,
    readEngineScripts,
    readSource,
    sourceWeights,
    thug2Resolved,
} from "./career_resolution.ts";
import {
    type CareerSpecialItems,
    isSpecialItem,
    portSpecialItems,
    type SpecialItemPort,
} from "./career_special_items.ts";
import {
    CAREER_ENGINE_COMMANDS,
    MODEL_BUILDER,
    modelScripts,
    PARTICLE_SYSTEM,
    particleScripts,
    readSources,
    scriptDataGlobals,
    valueNs,
} from "./career_tricks.ts";

export const layerGlobal = (id: string): string => `${id}_source_layer`;
export const globalsGlobal = (id: string): string => `${id}_source_globals`;
// (round FSMENUS2: core's ownHelperName - the converters call a helper of THUG2's pause menu by it)
export const sourceName = (id: string, name: string): string => menuScreens.ownHelperName(id, name);
// (round TWIN7) the part of the source layer the game's levels reach in every mode but a career's (the engine's
// career_moves.h place_level_layer)
export const levelLayerGlobal = (id: string): string => `${id}_level_layer`;
// (round T3TUT4) THUG2's own state a step of its followed game flow frames sets, which the source's step in its place
// can't: a `change <global>=<value>` at the step's top level (run every time) of a global the source game never names -
// THUG2's GameFlow_PlayRun's `change is_changing_levels=0`, the end of THUG2's level change (its change_level set it),
// which its pause key handler (handle_start_pressed) waits for. THPS3's and THPS4's GameFlow_PlayRun know no such global
// (THUG1's does, and sets it itself): installed in THUG2's step's place, the level change never ended and Start never
// paused. The level layer installs such a step as a script of its own that sets THUG2's state first, then runs the
// source's step (THUG2's sets it before its run: after its first frames).
export interface StepReset {
    global: number;
    value: scriptPort.Tok;
}
export function stepResets(body: readonly scriptPort.Tok[], sourceNames: (n: number) => boolean): StepReset[] {
    const out: StepReset[] = [];
    const change = qb.checksum("change");
    let depth = 0;
    const lines: scriptPort.Tok[][] = [[]];
    for (const t of body) {
        if (t.t === 0x01 || t.t === 0x02) {
            lines.push([]);
            continue;
        }
        if (depth === 0) lines[lines.length - 1]!.push(t);
        if (t.t === 0x47 || t.t === 0x20 || t.t === 0x25) depth += 1;
        else if ((t.t === 0x28 || t.t === 0x21) && depth > 0) depth -= 1;
    }
    for (const line of lines) {
        const [head, global, eq, value] = line;
        if (line.length !== 4 || head?.t !== 0x16 || head.name() !== change || global?.t !== 0x16) continue;
        if (eq?.t !== 0x07 || value === undefined || ![0x16, 0x17, 0x1a].includes(value.t)) continue;
        if (!sourceNames(global.name()!)) out.push({ global: global.name()!, value });
    }
    return out;
}
// The NeverScript text of a step's reset value (an integer, a float or a name).
function resetValueNs(t: scriptPort.Tok, names: ReadonlyMap<number, string>): string {
    if (t.t === 0x17) return String(t.p.readInt32LE(0));
    if (t.t === 0x1a) return String(t.p.readFloatLE(0));
    return qb.nameText(t.name()!, names);
}
export function stepResetNs(
    script: string,
    step: string,
    resets: readonly StepReset[],
    names: ReadonlyMap<number, string>,
): string {
    const sets = resets.map((r) => `    change ${qb.nameText(r.global, names)}=${resetValueNs(r.value, names)}\n`);
    return `script ${script} {\n${sets.join("")}    ${step} <...>\n}\n`;
}
export const levelGlobalsGlobal = (id: string): string => `${id}_level_globals`;

export interface SourceDefinitions {
    layerGlobal: string;
    globalsGlobal: string;
    ns: string; // the layer, the globals and the scripts, NeverScript
    rows: Row[]; // what the career resolved to THUG2's before (career_resolution's rows)
    scripts: string[]; // THUG2's names the layer installs the source's over
    // (round TWIN7) the level layer: its global names, the scripts and globals of the source layer it installs
    levelLayerGlobal: string;
    levelGlobalsGlobal: string;
    levelScripts: string[];
    levelGlobals: string[];
    levelMissing?: string[]; // (round DROPROWS) rows its levels reach the level layer doesn't install (`<kind> <name>`)
    levelOwn?: string[]; // (round DROPROWS) its levels' plain rows the career's rows don't bring (`<kind> <name>`)
    // (round FSMENUS2) the helpers of THUG2's pause menu its levels call by the source's own name (`<id>_src_<name>`,
    // not installed); those a career host keeps THUG2's, whose level calls stay THUG2's; those the translation couldn't
    // bring (their calls would run nothing)
    levelHelpers?: string[];
    unseparated?: string[];
    helpersNotBrought?: string[];
    globals: string[]; // THUG2's names (and the source's own data) the globals install
    leftOut: [string, number][]; // the translation's
    notBrought: string[]; // names to bring the translator couldn't (a source script it has no way to take)
    injectedOnly?: string[]; // (round FSPAUSE2) the rows only the injected scripts reach, each with how it resolves
    specialItems?: CareerSpecialItems;
}

export interface SourceDefinitionsInput {
    id: string;
    game: string; // (round T1SHOPAI) the source game (Career.game): its scripts' format - career_resolution sourceWeights
    scripts: string; // the staged source scripts folder
    staging: string; // the converter's staging folder (levels\, levels.json, careers\<id>.json)
    levels?: string; // its levels' folder, if not the staging's
    thug2: Definitions; // career_resolution readThug2
    t2: scriptPort.Thug2;
    hosts: HostList;
    // what the career's other parts already install: names (THUG2's) of scripts and globals
    taken: { scripts: Iterable<number>; globals: Iterable<number> };
    // the career's other layers' scripts (the trick set's translated ones - bodiesOf), the career's code too
    layerBodies?: ReadonlyMap<number, readonly scriptPort.Tok[]>;
    // (round FSPAUSE2) the career's scripts the pipeline injects into the overlay's levels.qb (`<id>_*`: its cheats, its
    // Create-a-Skater screens, its front-end layer, its trick set's NeverScript - ported_careers.ts careerInjected):
    // the career's code as career_resolution's careerOwn reads them back, so roots too - every name they reach is
    // resolved by the rule (THUG1's cheat_reallygivelevels sets LEVEL_UNLOCKED_AU: its source's global, not THUG2's)
    injected?: ReadonlyMap<number, readonly scriptPort.Tok[]>;
    // the trick set's translation's rewrites and what it takes as there (TrickSet.rewrites / provided): translated so too
    rewrites?: ReadonlyMap<number, (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null>;
    // (round REACH-T4NODES2, D-151) and its renames of its game's own particle textures (TrickSet.renames)
    renames?: Readonly<Record<string, string>> | null;
    provided?: readonly number[];
    compileScripts: (scripts: ReadonlyMap<number, Uint8Array>, names: ReadonlyMap<number, string>) => string;
    // NeverScript's text of a source file: a value holding a script in a structure (THPS4's / THUG1's Create-a-Skater
    // part lists' disqualify_script) has no value text of the core's - its file's (career_cas.ts the same)
    decompile?: Decompile;
    specialItems?: SpecialItemPort;
    // the special items' scripts the trick set made already (their NeverScript - not made twice)
    madeItems?: string;
    // (round SRCDEFS2) the scripts the engine starts by name (default: engine_started_scripts.json)
    engine?: readonly EngineScript[];
    // (round TWIN7) the globals the engine reads by name (default: engine_read_globals.json), and the names the
    // career's physics profile holds (career_physics.ts PhysicsProfile.keys: the engine reads those through it)
    engineGlobals?: readonly EngineScript[];
    physicsKeys?: Iterable<number>;
    // (round T3CEND) the career's flow (Career.flow: career, classic, story) - careerFlowHosts
    flow?: string;
}

// (round T1SHOPAI) The source game's level load scripts as the career's levels are loaded: each of the source's level
// structures (a global {level="<its folder>" load_script=<name>}, its Levels.qb) whose folder the converter ported
// (levels.json: folder, level) - its load script is the ported level's Load_<level>. A brought script's `LevelIs
// load_cas` (THUG1's SkateshopAI: in the CAS room, no board, physics on) then asks for the level the career loads
// (Load_thug1_cas_bedroom), as the converter's career scripts are renamed (thug1_career.ts CareerInput.loads). One
// whose name is the same already isn't listed.
export function levelLoadRenames(
    sourceGlobals: ReadonlyMap<number, QbValue>,
    names: ReadonlyMap<number, string>,
    staging: string,
): Record<string, string> {
    const file = path.join(staging, "levels.json");
    if (!fs.existsSync(file)) return {};
    const ported = new Map<string, string>();
    for (const l of (JSON.parse(fs.readFileSync(file, "utf-8")) as { levels?: { folder?: string; level?: string }[] })
        .levels ?? [])
        if (l.folder !== undefined && l.level !== undefined) ported.set(l.folder.toLowerCase(), l.level);
    const out: Record<string, string> = {};
    for (const v of sourceGlobals.values()) {
        if (!(v instanceof Struct)) continue;
        const folder = v.get("level");
        const load = v.get("load_script");
        if (typeof folder !== "string" || !(load instanceof Name)) continue;
        const level = ported.get(folder.toLowerCase());
        const from = names.get(load.value);
        if (level === undefined || from === undefined) continue;
        const to = `Load_${level}`;
        if (qb.checksum(to) !== load.value) out[from] = to;
    }
    return out;
}

// A source's scripts with every name `map` holds renamed (not a structure's key - `name =`).
export function renameNames(source: scriptPort.Source, map: ReadonlyMap<number, number>): void {
    if (map.size === 0) return;
    for (const [k, body] of source.scripts)
        source.scripts.set(
            k,
            body.map((t, i) => {
                const to = t.t === 0x16 && body[i + 1]?.t !== 0x07 ? map.get(t.name()!) : undefined;
                return to === undefined ? t : scriptPort.nameTok(to, t.i);
            }),
        );
}

// Translated scripts (THUG2's format, each `script <name> ... endscript`) as script bodies.
export function bodiesOf(code: ReadonlyMap<number, Uint8Array>): Map<number, readonly scriptPort.Tok[]> {
    const out = new Map<number, readonly scriptPort.Tok[]>();
    for (const [k, v] of code) {
        try {
            const s = new scriptPort.Source(Buffer.concat([Buffer.from(v), Buffer.from([0])]), "layer", true);
            for (const [, body] of s.scripts) out.set(k, body);
        } catch {
            // (a script the reader can't take: its names aren't followed)
        }
    }
    return out;
}

// The career's code as the mechanism sees it before the overlay is made: its staged levels (career_resolution
// addLevelsCode) and its other layers' scripts.
export function stagedCareerCode(input: SourceDefinitionsInput): CareerCode {
    const code = emptyCode();
    addLevelsCode(code, input.levels ?? path.join(input.staging, "levels"), input.staging, input.id);
    for (const n of input.taken.scripts) code.scripts.add(n);
    for (const n of input.taken.globals) code.globals.add(n);
    if (input.layerBodies !== undefined || input.injected !== undefined) {
        const own = new Map([...(input.layerBodies ?? []), ...(input.injected ?? [])]);
        code.bodies.set("levels.qb", own);
        for (const k of own.keys()) code.scripts.add(k);
    }
    return code;
}

// Whether one of the career's other parts installs the global already.
function takenGlobal(input: SourceDefinitionsInput, k: number): boolean {
    for (const n of input.taken.globals) if (n === k) return true;
    return false;
}

// A translated script's bytes under another name (its header: 0x23, the name token 0x16 and its checksum).
function withName(code: Uint8Array, to: number, label: string): Buffer {
    const copy = Buffer.from(code);
    if (copy[0] !== 0x23 || copy[1] !== 0x16) throw new Error(`career definitions: ${label} isn't a script`);
    copy.writeUInt32LE(to, 2);
    return copy;
}

// (round T1PHYS) A structure of the source's physics.qb that THUG2's physics.qb has too - THUG1's walk_parameters, which
// its walking scripts read (walk_parameters.max_slow_walk_speed) - installed as THUG2's members with the source's on
// top: THUG2's engine reads its own members of it by name (game/rider/walk_fields.h asserts each - wall_rotate_factor,
// slop_lock_angle... THUG1 had none of them), so those the source game hadn't keep THUG2's, as the career's physics
// profile is THUG2's skater_physics with the source's values on top (career_physics.cpp). Any other value: as it is.
const PHYSICS_FILE = /(^|[\\/])physics\.qb$/i;
export function physicsStructure(name: number, value: QbValue, source: Definitions, thug2: Definitions): QbValue {
    const theirs = thug2.values.get(name);
    if (
        !(value instanceof Struct) ||
        !(theirs instanceof Struct) ||
        !PHYSICS_FILE.test(source.files.get(name) ?? "") ||
        !PHYSICS_FILE.test(thug2.files.get(name) ?? "")
    )
        return value;
    const own = new Set(value.entries.flatMap(([k]) => (k === null ? [] : [k.value])));
    return new Struct([...theirs.entries.filter(([k]) => k !== null && !own.has(k.value)), ...value.entries]);
}

// (round FSPAUSE2) The rows only the injected scripts reach (`rows` with them, `without` the rows without): how each
// resolves - brought (the source's, the source layer installs it), alike or the host entry's.
export function injectedOnly(rows: readonly Row[], without: readonly Row[]): string[] {
    const before = new Set(without.map((r) => `${r.kind} ${r.name.toLowerCase()}`));
    return rows
        .filter((r) => !before.has(`${r.kind} ${r.name.toLowerCase()}`))
        .map((r) => `${r.kind} ${r.name} (${r.host !== null ? "host" : r.alike ? "alike" : "the source's"})`);
}

// (round DROPROWS) The level layer's own rows: every row its levels reach (`level`: the free-skate rows and the frame
// steps) that the career's rows (`career`: those it brings) don't - by kind and name (checksums ignore case).
export function levelOwnRowsOf(level: readonly Row[], career: readonly Row[]): Row[] {
    const brought = new Set(career.map((r) => `${r.kind} ${qb.checksum(r.name)}`));
    return level.filter((r) => !brought.has(`${r.kind} ${qb.checksum(r.name)}`));
}

export function buildSourceDefinitions(input: SourceDefinitionsInput): SourceDefinitions {
    const { id, thug2, t2, hosts } = input;
    const weights = sourceWeights(input.game);
    const source = readSource(input.scripts, weights, input.game);
    const code = stagedCareerCode(input);
    // (round FSMENUS2) the scripts the career's levels call by the source's own name (a converter's call of a helper of
    // THUG2's pause menu - career_resolution.ts ownNameCalls): followed as calls of the source's script
    const ownCalled = ownNameCalls(code, id, source, thug2);
    // (round SRCDEFS2) the scripts the engine starts by name are roots too: the career brings the source's own
    const engine = engineRoots(input.engine ?? readEngineScripts(), hosts, code, careerPrefix(input.staging, id));
    // (round TWIN7) and the globals it reads by name (TWIN6CAM: walk_camera_parameters - THUG1's flush_slerp_factor 12,
    // THUG2's 3; no script reads it): the source's own where it defines the name otherwise, as a script's global
    const physics = new Set(input.physicsKeys ?? []);
    const engineScripts = [...engine]; // (the level layer's engine roots: what the engine starts, not what it reads)
    engine.push(
        ...engineGlobalRoots(
            input.engineGlobals ?? readEngineGlobals(),
            hosts,
            source,
            thug2,
            (k) => physics.has(k) || takenGlobal(input, k) || code.globals.has(k),
        ),
    );
    const lookup = hosts.forSource(source, thug2);
    // (round T3CEND) the career's own rows resolve THUG2's game flow frames too, its classic host's run start kept
    // THUG2's (career_resolution.ts careerFlowHosts)
    const careerLookup = careerFlowHosts(lookup, thug2, input.flow);
    const rows = thug2Resolved(code, source, thug2, careerLookup, engine, true);
    const reachedByInjected =
        input.injected === undefined || input.injected.size === 0
            ? []
            : injectedOnly(
                  rows,
                  thug2Resolved(
                      stagedCareerCode({ ...input, injected: new Map() }),
                      source,
                      thug2,
                      careerLookup,
                      engine,
                      true,
                  ),
              );
    const wanted = rows.filter((r) => !r.alike && r.host === null);
    const key = (r: Row): number => qb.checksum(r.name);
    const bringScripts = new Set(wanted.filter((r) => r.kind === "script").map(key));
    const bringGlobals = new Set(wanted.filter((r) => r.kind === "global").map(key));
    // (round TWIN7) the level layer: of the source's definitions, what the game's levels reach in every other mode -
    // their free-skate scripts (free skate, net games, the twin) and the scripts the engine starts there (the object
    // builders, the game flow's frame) - all of it, what the source layer brings or not (round DROPROWS). (round T3TUT4)
    // And what THUG2's frames the source hasn't reach (thug2Resolved's thug2Frames - THPS3's game flow steps under
    // THUG2's StandardGameFlowBody): translated with the rest and installed in the level layer alone
    const levelCode = emptyCode();
    addFreeSkateCode(levelCode, input.levels ?? path.join(input.staging, "levels"), input.staging);
    const unwanted = (r: Row): boolean => !r.alike && r.host === null;
    for (const n of ownNameCalls(levelCode, id, source, thug2)) ownCalled.add(n);
    // (round FSMENUS, D-189) THUG2's pause menu and the screens it opens stay THUG2's in the level layer
    // (career_resolution.ts pauseMenuScripts): hosts of the layer's lookup, and the layer's closure stops at them.
    // (round FSMENUS2) Only its SCREENS (pauseMenuScreens: what a player navigates). Its HELPERS a level's own code
    // reaches (a panel, a fade, a speech box's close...) are the source's for the level's calls: brought under the
    // source's own name `<id>_src_<name>`, the level layer's scripts' calls renamed to it (as the converters rename
    // their levels' - core menu_screens.ts ownHelperRenames), and NOT installed over THUG2's name - THUG2's pause menu
    // keeps calling THUG2's.
    const allMenus = pauseMenuScripts(thug2);
    const levelMenus = pauseMenuScreens(thug2, allMenus);
    const menuHelpers = new Set([...allMenus].filter((n) => !levelMenus.has(n)));
    const levelLookup = levelMenuHosts(lookup, levelMenus);
    const levelPlain = thug2Resolved(levelCode, source, thug2, levelLookup, engineScripts).filter(unwanted);
    const plainKeys = new Set(levelPlain.map(key));
    // (round T3CEND: the frame steps the career brings too stay the level layer's - levelFrame)
    const levelFrame = thug2Resolved(levelCode, source, thug2, levelLookup, engineScripts, true)
        .filter(unwanted)
        .filter((r) => !plainKeys.has(key(r)));
    const levelWanted = [...levelPlain, ...levelFrame];
    // (round DROPROWS) the level layer's own rows: every row its levels reach that the career's rows don't bring - the
    // plain free-skate rows as well as the frame steps. Before, only the frame steps (T3TUT4's frameRows) were brought
    // for the level layer alone, and a plain row the career never reaches was never translated: the layer's closure
    // runs over what was translated, so THPS3's Ped_Idle01 / chosen_leave_server and THUG1's goal_race_* /
    // nightvision_hud, reached in free skate only, were silently left out of it.
    const levelOwnRows = levelOwnRowsOf(levelWanted, wanted);
    const levelOnlyGlobals = new Set(levelOwnRows.filter((r) => r.kind === "global").map(key));
    // (round FSMENUS2) the helpers the levels' code reaches, and the scripts it calls by the source's own name: called
    // by `<id>_src_<name>`, never installed by the level layer. A helper a host entry keeps THUG2's in the career can't
    // be renamed in the scripts both layers share (the career's would call the source's): its level calls stay THUG2's,
    // named in the report (`unseparated`).
    const levelHelpers = new Set<number>(ownCalled);
    for (const r of levelWanted) if (r.kind === "script" && menuHelpers.has(key(r))) levelHelpers.add(key(r));
    const unseparated: string[] = [];
    const helperRenames: Record<string, string> = {};
    for (const h of [...levelHelpers].sort((a, b) => a - b)) {
        const text = source.names.get(h) ?? thug2.names.get(h);
        if (text === undefined) continue;
        if (careerLookup.get(text, source.files.get(h)) !== undefined && !ownCalled.has(h)) {
            unseparated.push(text);
            levelHelpers.delete(h);
        } else helperRenames[text] = sourceName(id, text);
    }

    const { files, sources } = readSources(input.scripts, weights, input.game);
    const names = new Map<number, string>();
    for (const f of files) for (const [k, v] of f.names) names.set(k, v);
    for (const [k, v] of thug2.names) if (!names.has(k)) names.set(k, v);
    for (const [k, v] of code.names) if (!names.has(k)) names.set(k, v);
    const sourceGlobals = new Map<number, QbValue>();
    for (const f of files) for (const [k, v] of f.globals) sourceGlobals.set(k.value, v);

    // the globals: the source's values; special items made of the game's own files. (round OWNPARTICLES, D-153) The
    // trick set's renames made in them as its translator makes them in the globals it brings - a particle structure's
    // texture its game's own picture (THUG1's iron_particles, data its brought scripts read: thug1_dt_ironblast01)
    const valueRenames = new Map(
        Object.entries(input.renames ?? {}).map(([a, b]) => {
            names.set(qb.checksum(b), b);
            return [qb.checksum(a), qb.checksum(b)];
        }),
    );
    // (round ENGINEPARTICLES, D-155: and in a string given as a texture - core particleTextureStrings)
    const valueStrings = particleTextureStrings(input.renames);
    const values = new Map<number, QbValue>();
    // (round TWINTH11) an event table THUG2's object builder puts on the career's objects that the source game has none of
    // (career_resolution.ts noSource - THUG2's PedAnimEventTable on THPS4's peds): the source's - none, an empty table of
    // its kind, so the career's peds fire no event and run no handler their game hadn't
    const noSource = new Map<number, QbValue>();
    for (const r of [...wanted, ...levelOwnRows])
        if (r.kind === "global" && r.noSource === true) {
            const theirs = thug2.values.get(key(r));
            noSource.set(key(r), Array.isArray(theirs) ? [] : new Struct());
        }
    for (const g of [...bringGlobals, ...levelOnlyGlobals].sort((a, b) => a - b)) {
        const v = sourceGlobals.get(g);
        if (v !== undefined)
            values.set(g, physicsStructure(g, scriptPort.renamedValue(v, valueRenames, valueStrings), source, thug2));
        else if (noSource.has(g)) values.set(g, noSource.get(g)!);
    }
    // (round SRCDEFS2) a special item the career's levels carry as the source game's own structure - the converter's copy
    // of a game-wide one its level names (THPS4 cnv's gun_details, specialitems.qb's) - is the source's: made of the
    // game's own files as the layer's are and installed over the level's copy while the career runs (THPS4's model path,
    // skeleton and animation set are no THUG2 files)
    for (const [k, v] of code.values ?? []) {
        const theirs = sourceGlobals.get(k);
        if (values.has(k) || !isSpecialItem(v) || theirs === undefined || takenGlobal(input, k)) continue;
        if (qb.toNs(v, new Map()) === qb.toNs(theirs, new Map())) values.set(k, theirs);
    }
    let specialItems: CareerSpecialItems | undefined;
    const ported = new Set<number>();
    if (input.specialItems !== undefined) {
        for (const [k, v] of values) if (isSpecialItem(v)) ported.add(k);
        specialItems = portSpecialItems(`${id}_src`, values, input.specialItems, names);
        for (const label of specialItems.unconverted) ported.delete(qb.checksum(label));
        // (a set the trick set made already isn't made again - its load script is the trick set's)
        if (input.madeItems && specialItems.ns)
            specialItems = { ...specialItems, ns: withoutMade(specialItems, input.madeItems) };
    }
    // (a special item's own animation load script - the source's animName - isn't run once the item is the game's own:
    // our set loads its clips)
    for (const r of wanted) {
        if (r.kind !== "script") continue;
        const from = r.callers.map((c) => (c.startsWith("source:") ? c.slice(7) : null));
        if (from.every((c) => c !== null && (ported.has(qb.checksum(c)) || c.toLowerCase() === r.name.toLowerCase())))
            bringScripts.delete(key(r));
    }
    // (a source script only a value names isn't brought for it: the names a value holds are data - a ped head's
    // level_specific={load_cnv Load_Alc} names its levels -, and the scripts a value runs are rows of their own, reached
    // through it - career_resolution's closure follows values)
    const sourceScripts = new Set(sources.flatMap((s) => [...s.scripts.keys()]));
    // (round SRCDEFS2) but the scripts a special item the layer brings runs are the engine's to run (CreateSpecialItem:
    // its TriggerScript / CleanupScript on the prop - THPS4's Gun_Script, which THUG2 hasn't): brought with it, the
    // source's where THUG2's differs or THUG2 has none - not its animation set's load script (ours, the item made the
    // game's own) or a host's
    const notItemScripts = new Set(["skeletonName", "animName", "model"].map(qb.checksum));
    for (const [, v] of values) {
        if (!isSpecialItem(v)) continue;
        for (const [key, x] of v.entries) {
            if (key !== null && notItemScripts.has(key.value)) continue;
            if (!(x instanceof Name) || !sourceScripts.has(x.value) || code.scripts.has(x.value)) continue;
            const t = thug2.scripts.get(x.value);
            if (t !== undefined && t === source.scripts.get(x.value)) continue;
            if (hosts.get(names.get(x.value) ?? "", source.files.get(x.value)) !== undefined) continue;
            bringScripts.add(x.value);
        }
    }

    // (round T3TUT4) the level layer's own scripts, translated with the career's
    const careerRoots = new Set(bringScripts);
    for (const r of levelOwnRows) if (r.kind === "script") bringScripts.add(key(r));
    // (round FSMENUS2: and every script the levels call by the source's own name - alike or not, the name is called)
    for (const h of levelHelpers) bringScripts.add(h);
    // the scripts: translated with THUG2 seen without them, so the translator takes the source's
    const levelOwn = new Set(code.scripts);
    for (const n of input.taken.scripts) levelOwn.add(n);
    const view: scriptPort.Thug2 = Object.assign(Object.create(t2) as scriptPort.Thug2, {
        scripts: new Set([...t2.scripts].filter((s) => !bringScripts.has(s))),
    });
    const model = modelScripts(files);
    const particle = particleScripts(files, t2.members);
    const anyRunner = new Set<string>(scriptPort.COMPONENT_NAMES);
    for (const who of t2.members.values()) for (const w of who) anyRunner.add(w);
    // (round T1SHOPAI) the source's level load scripts as the career's - every mention, a condition's too (`if (LevelIs
    // load_boardshop or LevelIs load_cas)`), as the converter renames its career's sources (thug1_career.ts)
    const loads = new Map(
        Object.entries(levelLoadRenames(sourceGlobals, names, input.staging)).map(([a, b]) => {
            names.set(qb.checksum(b), b);
            return [qb.checksum(a), qb.checksum(b)];
        }),
    );
    for (const s of sources) renameNames(s, loads);
    const translate = (keptIn: string[]): [scriptPort.Translator, Map<number, Buffer>] => {
        const tr = new scriptPort.Translator(sources, view, () => true, [], [], names, {
            ...platformOption(input.game), // (round PLATFORMTESTS, D-157: the source game's PC platform answers)
            ...sourceTextOption(input.game), // (round T3TUT3: its game's button glyphs as THUG2's tags)
            keptIn,
            provided: [
                ...view.scripts,
                ...[...levelOwn].filter((n) => !bringScripts.has(n)),
                ...CAREER_ENGINE_COMMANDS.map(qb.checksum),
                ...(input.provided ?? []),
                // (round CAREERRUN) what the host list names is THUG2's, where THUG2 defines it in a file this doesn't
                // read too (the main menu's archive: create_main_menu) - else a call of it brought the source's
                ...hosts.entries.flatMap((h) => (h.name === undefined ? [] : [qb.checksum(h.name)])),
            ],
            ...(input.rewrites === undefined ? {} : { rewrites: input.rewrites }),
            // (round FSMENUS2: and the level helpers' calls by the source's own name - helperRenames)
            renames: menuScreens.addedRenames(input.renames, helperRenames),
            auditPart: "career source layer",
            full: true,
            // (a skater state by its own name: the career's skater layer, or this layer, installs the source's)
            skaterLayer: true,
            objectExceptions: scriptPort.OBJECT_EXCEPTION_GAMES.has(id),
            objects: new Map([[qb.checksum("Skater"), [scriptPort.SKATER, true]]]),
            // (whoever runs them - a level's object, a ped, a car: its command kept, as the converters' career scripts
            // whose object isn't known - the game reports a member its object hasn't and goes on)
            components: { [scriptPort.NONE]: anyRunner, [scriptPort.OBJECT]: anyRunner },
        });
        const roots = [...bringScripts]
            .filter((s) => tr.canBring(s))
            .sort((a, b) => a - b)
            .map((s): [number, scriptPort.Context] => [
                s,
                // (as the trick set's: a model script as THUG2's model builder runs it, a particle system's as the
                // system does, a skater file's on the skater)
                model.has(s)
                    ? MODEL_BUILDER
                    : particle.has(s)
                      ? PARTICLE_SYSTEM
                      : tr.inSkaterFile(s)
                        ? scriptPort.SKATER
                        : scriptPort.NONE,
            ]);
        return [tr, tr.run(roots)];
    };
    // (the commands the port leaves out of level scripts that THUG2 has - its C functions, members and scripts -
    // kept: these are the source game's own scripts, as the rides' and the trick set's - a first pass finds which)
    const [first] = translate([]);
    const keptIn = [...first.leftOut.keys()]
        .filter((r) => r.startsWith("left out: "))
        .map((r) => r.slice("left out: ".length))
        .filter((c) => {
            const k = qb.checksum(c);
            return t2.cfuncs.has(k) || t2.members.has(k) || t2.scripts.has(k) || (input.rewrites?.has(k) ?? false);
        });
    const [tr, translated] = translate(keptIn);
    const out = new Map<number, Buffer>();
    const installs: [number, number][] = [];
    for (const [k, v] of [...translated].sort(([a], [b]) => a - b)) {
        const text = sourceName(id, names.get(k) ?? k.toString(16).padStart(8, "0"));
        const to = qb.checksum(text);
        names.set(to, text);
        out.set(to, withName(v, to, names.get(k) ?? String(k)));
        installs.push([k, to]);
    }
    const notBrought = [...bringScripts].filter((s) => !translated.has(s)).map((s) => names.get(s) ?? String(s));
    const installed = new Map(installs);
    const bodies = bodiesOf(new Map([...installs].map(([k, to]) => [k, out.get(to)!])));
    // (round T3TUT4) each layer the closure of its roots over the translated scripts (the level layer's below): the
    // career's source layer what the career's rows reach
    // (round FSMENUS2: a call by the source's own name - helperRenames - followed into that script)
    const renamedBack = new Map(Object.entries(helperRenames).map(([a, b]) => [qb.checksum(b), qb.checksum(a)]));
    const closure = (roots: Iterable<number>, globalsOut?: Set<number>, stop?: ReadonlySet<number>): Set<number> => {
        const reached = new Set<number>();
        const todo = [...roots];
        while (todo.length) {
            const k = todo.pop()!;
            if (!installed.has(k) || reached.has(k) || stop?.has(k)) continue;
            reached.add(k);
            for (const called of mentions(bodies.get(k) ?? [])) {
                const m = renamedBack.get(called) ?? called;
                if (installed.has(m)) todo.push(m);
                else if (globalsOut !== undefined && values.has(m)) globalsOut.add(m);
            }
        }
        return reached;
    };
    const careerScripts = closure(careerRoots);
    const careerInstalls = installs.filter(([k]) => careerScripts.has(k));

    // the data the brought scripts read that only the source has
    const takenGlobals = new Set(input.taken.globals);
    // (round T3TUT4: the career's scripts' first, then the level layer's own scripts' - those are the level layer's alone)
    const dataOf = (scripts: Iterable<Buffer>, levelOnly: boolean): void => {
        for (const k of scriptDataGlobals(
            scripts,
            sourceGlobals,
            (n) =>
                values.has(n) ||
                takenGlobals.has(n) ||
                code.globals.has(n) ||
                (thug2.globals.has(n) && !bringGlobals.has(n)) ||
                sourceScripts.has(n),
        )) {
            values.set(k, scriptPort.renamedValue(sourceGlobals.get(k)!, valueRenames, valueStrings));
            if (levelOnly) levelOnlyGlobals.add(k);
        }
    };
    dataOf(
        careerInstalls.map(([, to]) => out.get(to)!),
        false,
    );
    dataOf(
        installs.filter(([k]) => !careerScripts.has(k)).map(([, to]) => out.get(to)!),
        true,
    );

    // (a value holding a script in a structure - THPS4's Create-a-Skater part lists' disqualify_script - has no value
    // text of the core's: its file's NeverScript text, `globalText`)
    // (NeverScript refusing the scripts: the one it refuses named - a translation the game would misread too)
    const compileEach = (scripts: Map<number, Buffer>): string => {
        try {
            return input.compileScripts(scripts, names);
        } catch (e) {
            for (const [k, v] of scripts)
                try {
                    input.compileScripts(new Map([[k, v]]), names);
                } catch {
                    throw new Error(
                        `career definitions ${id}: NeverScript refuses ${names.get(k)} (${v.toString("hex")})`,
                    );
                }
            throw e;
        }
    };
    // (round TWIN7) the level layer closed over the layer's own scripts, with the globals those read
    const levelGlobals = new Set<number>(levelWanted.filter((r) => r.kind === "global").map(key));
    const levelScripts = closure([...levelWanted.map(key), ...levelHelpers], levelGlobals, levelMenus);
    // (round FSMENUS2: not the helpers - defined under the source's own name, THUG2's stays under THUG2's)
    let levelLayer = installs.filter(([k]) => levelScripts.has(k) && !levelHelpers.has(k));
    const helpersNotBrought = [...levelHelpers].filter((h) => !installed.has(h)).map((h) => names.get(h) ?? String(h));
    // (round DROPROWS) a row of the levels' that the level layer still doesn't install - named in the report, never
    // silently left out
    const levelMissing = levelWanted
        .filter((r) => (r.kind === "script" ? !levelScripts.has(key(r)) : !values.has(key(r))))
        .map((r) => `${r.kind} ${r.name}`)
        .sort();
    // (round T3TUT4) the steps of THUG2's followed frames (the host entries THUG2's engine runs) whose THUG2 state the
    // source's step can't set - stepResets: installed as a script of the layer's setting it first
    const frameSteps = new Set<number>();
    for (const h of hosts.entries)
        if (h.follow === "thug2" && h.name !== undefined)
            for (const t of thug2.bodies.get(qb.checksum(h.name)) ?? [])
                if (t.t === 0x16 && thug2.scripts.has(t.name()!)) frameSteps.add(t.name()!);
    const sourceNames = (n: number): boolean => source.globals.has(n) || source.names.has(n);
    let stepNs = "";
    // (round T3CEND: the career's source layer installs the same step scripts - its frame steps are the source's too)
    const stepped = new Map<number, number>();
    const withResets = ([k, to]: [number, number]): [number, number] => {
        const made = stepped.get(k);
        if (made !== undefined) return [k, made];
        const resets = frameSteps.has(k) ? stepResets(thug2.bodies.get(k) ?? [], sourceNames) : [];
        if (!resets.length) return [k, to];
        const script = `${id}_level_${names.get(k) ?? String(k)}`;
        names.set(qb.checksum(script), script);
        stepNs += stepResetNs(script, qb.nameText(to, names), resets, names);
        stepped.set(k, qb.checksum(script));
        return [k, qb.checksum(script)];
    };
    levelLayer = levelLayer.map(withResets);
    const careerLayer = careerInstalls.map(withResets);
    const levelValues = [...values].filter(([k]) => levelGlobals.has(k));
    const layer = layerGlobal(id);
    const globals = globalsGlobal(id);
    const layerNs = `${layer} = ${valueNs(new Struct(careerLayer.map(([k, to]) => [new Name(k), new Name(to)])), names, 0)}\n`;
    // (round T3TUT4: the level layer's own globals aren't the career's)
    const careerValues = [...values].filter(([k]) => !levelOnlyGlobals.has(k));
    const decompiled = new Map<string, Map<number, string>>();
    const textOf = (k: number, v: QbValue): string => {
        if (!qb.holdsScript(v)) return valueNs(v, names, 1);
        const file = source.files.get(k);
        if (file === undefined || input.decompile === undefined)
            throw new Error(
                `career definitions ${id}: ${names.get(k) ?? k} holds a script - no NeverScript text of it`,
            );
        if (!decompiled.has(file)) {
            const text = input.decompile(fs.readFileSync(path.join(input.scripts, file)), file);
            decompiled.set(file, new Map(splitGlobals(text).map((g) => [nameKey(g.name), g.value])));
        }
        const text = decompiled.get(file)!.get(k);
        if (text === undefined) throw new Error(`career definitions ${id}: no ${names.get(k) ?? k} in ${file}'s text`);
        return text;
    };
    const globalsNs = `${globals} = {\n${careerValues.map(([k, v]) => `    ${qb.nameText(k, names)}=${textOf(k, v)}\n`).join("")}}\n`;
    const levelLayerNs =
        `${levelLayerGlobal(id)} = ${valueNs(new Struct(levelLayer.map(([k, to]) => [new Name(k), new Name(to)])), names, 0)}\n` +
        `${levelGlobalsGlobal(id)} = {\n${levelValues.map(([k, v]) => `    ${qb.nameText(k, names)}=${textOf(k, v)}\n`).join("")}}\n`;
    const ns =
        layerNs + globalsNs + levelLayerNs + (out.size ? compileEach(out) : "") + stepNs + (specialItems?.ns ?? "");
    return {
        layerGlobal: layer,
        globalsGlobal: globals,
        ns,
        rows,
        scripts: careerInstalls.map(([k]) => names.get(k) ?? String(k)).sort(),
        levelLayerGlobal: levelLayerGlobal(id),
        levelGlobalsGlobal: levelGlobalsGlobal(id),
        levelScripts: levelLayer.map(([k]) => names.get(k) ?? String(k)).sort(),
        levelHelpers: [...levelHelpers].map((k) => names.get(k) ?? String(k)).sort(),
        unseparated: unseparated.sort(),
        helpersNotBrought: helpersNotBrought.sort(),
        levelGlobals: levelValues.map(([k]) => names.get(k) ?? String(k)).sort(),
        levelMissing,
        levelOwn: levelOwnRows
            .filter((r) => plainKeys.has(key(r)))
            .map((r) => `${r.kind} ${r.name}`)
            .sort(),
        globals: careerValues.map(([k]) => names.get(k) ?? String(k)).sort(),
        leftOut: [...tr.leftOut].sort((a, b) => b[1] - a[1]),
        notBrought,
        injectedOnly: reachedByInjected,
        ...(specialItems === undefined ? {} : { specialItems }),
    };
}

const nameKey = (name: string): number => {
    if (name.startsWith("`")) return qb.checksum(name.slice(1, -1));
    if (name.startsWith("#")) return Buffer.from(name.slice(1), "hex").readUInt32LE(0);
    return qb.checksum(name);
};

// The special items' NeverScript without the scripts `made` defines already (the trick set's: one item set loaded once).
function withoutMade(items: CareerSpecialItems, made: string): string {
    const defined = new Set([...made.matchAll(/^script (\S+) \{/gm)].map((m) => m[1]!.toLowerCase()));
    const parts = items.ns.split(/(?=^script \S+ \{)/m);
    return parts.filter((p) => !defined.has(/^script (\S+) \{/.exec(p)?.[1]?.toLowerCase() ?? "")).join("");
}

// A report line for the career.
export function report(id: string, d: SourceDefinitions): string {
    const counts = (kind: string): string => {
        const r = d.rows.filter((x) => x.kind === kind);
        return `${r.filter((x) => !x.alike && x.host === null).length} different, ${r.filter((x) => x.alike).length} alike (THUG2's: the same), ${r.filter((x) => x.host !== null).length} host entries`;
    };
    return (
        `career ${id}: its source game's own definitions (career_definitions.ts) - scripts ${counts("script")}; globals ${counts("global")}; ` +
        `the source layer installs ${d.scripts.length} scripts, ${d.globals.length} globals; its levels' layer (every other mode) ${d.levelScripts.length} scripts, ${d.levelGlobals.length} globals${d.notBrought.length ? `; not brought: ${d.notBrought.join(" ")}` : ""}` +
        `${d.levelOwn?.length ? `; its levels' own rows (not the career's): ${d.levelOwn.length} - ${d.levelOwn.join(" ")}` : ""}` +
        `${d.levelMissing?.length ? `; its levels' layer doesn't install: ${d.levelMissing.join(" ")}` : ""}` +
        `${d.levelHelpers?.length ? `; its levels' calls of THUG2's pause-menu helpers by the source's own name: ${d.levelHelpers.length} - ${d.levelHelpers.join(" ")}` : ""}` +
        `${d.unseparated?.length ? `; helpers a career host keeps THUG2's (the levels' calls THUG2's too): ${d.unseparated.join(" ")}` : ""}` +
        `${d.helpersNotBrought?.length ? `; ERROR helpers not brought (their calls run nothing): ${d.helpersNotBrought.join(" ")}` : ""}` +
        `${d.leftOut.length ? `; left out ${d.leftOut.map(([k, v]) => `${k} x${v}`).join(", ")}` : ""}` +
        `${d.specialItems?.items.length ? `; special items ${d.specialItems.items.join(" ")}` : ""}` +
        `${d.injectedOnly?.length ? `; reached only by its injected scripts: ${d.injectedOnly.join(", ")}` : ""}`
    );
}

export const _test = { withoutMade };
