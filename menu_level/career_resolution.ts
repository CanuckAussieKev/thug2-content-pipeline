// NOT ORIGINAL - (round LUGE, round SRCDEFS) which definition a ported career's names resolve to at run time.
//
// The rule (the user, 2026-12-19): in a ported career every script and global its code reaches is the SOURCE game's own
// definition wherever the source game defines the name. THUG2's is allowed only where the source has none, or where
// THUG2's engine calls the name and needs THUG2's form (the host case - career_resolution_hosts.json, each with its
// reason and the engine's call site).
//
// What the career's code is: its levels' converted scripts (<level>.qb and <level>_career.qb - a career level loads both),
// and the overlay's scripts of the career's own prefix (levels.qb `<id>_*`: its layers and sets). A name it names
// resolves at run time to:
//   - the career's own definition: a script or global those files define, a script one of its layers installs over
//     THUG2's of that name while it runs (`<id>_skater_layer`, `<id>_front_end_layer`, `<id>_source_layer` - the engine's
//     career_moves.h), a global one of its sets puts in a global's place (`<id>_trick_set`, `<id>_cas_set`,
//     `<id>_source_globals`) or takes out (`<id>_trick_set_lacks`);
//   - otherwise THUG2's, when THUG2 defines it.
// (round SRCDEFS2) And the scripts THUG2's engine starts by name (engine_started_scripts.json - the decomp's
// tools/engine_started_scripts.ts lists them from its src/): roots as the career's code is - a career doesn't call the
// race's next waypoint, the horse's next spot or the minigame's cash panel, the engine does - but those started only at
// call sites a host entry's `site` covers (net games, the park editor, the tools, the new front end), and a
// hook_script one the career defines under its script_prefix (the engine runs that). One only the source defines is a
// row too (`none`: THUG2's engine would start nothing).
// Reached is closed over: a name the career resolves to the source's definition of (one that is alike, which the career
// leaves THUG2's - the same body) is followed into that definition's own names, as the game would run them.
// The audit lists the names that resolve to THUG2's while the source game's scripts define them too, each with whether
// the two definitions are alike (a script's shape - core scriptShape -, a global's value) and its callers.
// (round SRCDEFS) career_definitions.ts brings every such name that differs into the career's source layer; what remains
// is the host list's. --check fails on a differing name without a host entry, and on an engine value a host entry keeps
// THUG2's whose meaning the source's differs from (checkEnums).
//
//     node tools/pipeline/menu_level/career_resolution.ts --game C:\Games\THUG2-2 [--career thps4]... [--json] [--check]
//         [--thps3 <THPS3>] [--thps4 <THPS4>]
//
// --game: a game with the converted careers and the overlay (packed or unpacked: an unpack keeps every .qb beside its
// .ts, and an archive is read from its list when soft-deleted - core archive_files). The source game's scripts are those its converter staged
// beside the career (careers/<scripts folder>: trick_set.scripts or source_scripts.scripts); --thps3 / --thps4 are read
// when a career staged none.

import * as fs from "node:fs";
import * as path from "node:path";
import * as menuScreens from "thug2-level-converter-core/level_port/menu_screens.ts";
import { type LevelEntry, loadOf, structName } from "thug2-level-converter-core/level_port/ported_levels.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { exitWith, isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { installPath } from "../install_path.ts";
import { ownCheatsOf, ownGlobalFlags, sharedFlags } from "./career_flags.ts";
import { pauseScreens } from "./career_pause.ts";

// A game's definitions as the audit compares them: a script by its shape, a global by its value's text - and the bodies
// and values themselves (the closure follows them).
export interface Definitions {
    scripts: Map<number, string>;
    globals: Map<number, string>;
    files: Map<number, string>; // (the file defining each, for the report)
    names: Map<number, string>;
    bodies: Map<number, readonly scriptPort.Tok[]>;
    values: Map<number, QbValue>;
}

// What a career defines itself (run-time resolution's first step) and the bodies of its code.
export interface CareerCode {
    bodies: Map<string, Map<number, readonly scriptPort.Tok[]>>; // file -> script -> body
    scripts: Set<number>;
    globals: Set<number>;
    names: Map<number, string>; // (its files' names, for the report)
    // (round SRCDEFS2) its levels' globals' values (the career .qb's over the level's; the first level's of a name)
    values?: Map<number, QbValue>;
}

export interface Row {
    name: string;
    kind: "script" | "global";
    file: string; // the source game's
    alike: boolean;
    // (round SRCDEFS2) a script the engine starts by name that only the source game defines: THUG2's engine would start
    // nothing (script_exists fails) - the career is to bring it as any differing one
    none?: boolean;
    // (round TWINTH11) an event table only THUG2 defines that THUG2's builder (a followed host's body, or a script only
    // THUG2 has that it runs) puts on the career's object - eventTable: THUG2's events and their handlers on a source
    // game's ped. The source game has no such table: the career's is none (career_definitions.ts brings it empty)
    noSource?: boolean;
    callers: string[];
    host: string | null; // the host entry's reason
}

// The host entries' reasons by a name (lower case): a Map, or the host list (HostList).
export interface HostLookup {
    get(name: string, file?: string): string | undefined;
    // (round TWIN6) whether the host entry of `name` follows THUG2's definition: THUG2's runs, and the names its body
    // mentions are the career's code's (resolved by the rule) - an engine-run frame whose steps are the source game's
    follows?(name: string, file?: string): boolean;
}

// (round TWINTH11) Whether a global's value is an event table: an exception handler table (ResetEventHandlersFromTable's
// - entries {event ex=<exception> scr=<handler>}) or an animation event table (a structure of clip names, each a list of
// timed events {time=<s> event=<name>} - the animation blender's AnimEventTableName). By its shape, whatever its name.
const EX = qb.checksum("ex");
const SCR = qb.checksum("scr");
const EVENT = qb.checksum("event");
const TIMED = [qb.checksum("time"), qb.checksum("frame")];
// (round TWINTH11) The commands that build an object: its components, its model.
const BUILDS = new Set(["CreateComponentFromStructure", "Obj_InitModel", "Obj_InitModelFromProfile"].map(qb.checksum));
// (round TWINTH11) A body's mentions but the levels it asks about (`LevelIs <load script>` names a level, runs nothing)
// and the components it makes (`component=<name>` is the engine's component, not a script - car_add_components'
// skitch).
const LEVEL_IS = qb.checksum("LevelIs");
const COMPONENT_KEY = qb.checksum("component");
export function runMentions(body: readonly scriptPort.Tok[]): number[] {
    const out: number[] = [];
    body.forEach((t, k) => {
        if (t.t !== 0x16 || body[k + 1]?.t === KEY) return;
        if (body[k - 1]?.t === 0x16 && body[k - 1]!.name() === LEVEL_IS) return;
        if (body[k - 1]?.t === KEY && body[k - 2]?.t === 0x16 && body[k - 2]!.name() === COMPONENT_KEY) return;
        out.push(t.name()!);
    });
    return out;
}
export function isEventTable(v: QbValue | undefined): boolean {
    const has = (x: QbValue | undefined, k: number): boolean => x instanceof Struct && x.get(k) !== undefined;
    if (Array.isArray(v)) return v.length > 0 && v.every((e) => has(e, EX) && has(e, SCR));
    if (!(v instanceof Struct) || v.entries.length === 0) return false;
    return v.entries.every(
        ([k, list]) =>
            k !== null && Array.isArray(list) && list.every((e) => has(e, EVENT) && TIMED.some((t) => has(e, t))),
    );
}

export function emptyDefinitions(): Definitions {
    return {
        scripts: new Map(),
        globals: new Map(),
        files: new Map(),
        names: new Map(),
        bodies: new Map(),
        values: new Map(),
    };
}

const KEY = 0x07; // (`name =`: a structure's key, not a mention of a global or a script)

// Every name a body mentions (not a key: `name = value`'s name is the parameter's).
export function mentions(body: readonly scriptPort.Tok[]): number[] {
    const out: number[] = [];
    body.forEach((t, k) => {
        if (t.t !== 0x16) return;
        if (body[k + 1]?.t === KEY) return;
        out.push(t.name()!);
    });
    return out;
}

// (round TWIN11) The globals a body changes: the names `Change <name>=<value> ...` sets (its statement's keys outside a
// structure, an array or a parenthesised value). A global the source game's code changes is its game's state, not only a
// definition: the counter THUG1's and THUG2's Car_CheckForSkater01 step (`Change Car_CheckForSkater_Pause=(... + 1)`,
// each car's first wait - so its 10-frame skater check's phase) starts at 1 in both games, alike, so it stayed THUG2's,
// and THUG2's cars stepped it before the career began (the new front end's level's cars): NJ's cars checked for the
// skater on other frames than THUG1's - a skitched car speeding up 4 frames late. A changed global is the career's own,
// as a differing one is (career_definitions.ts brings it with the source's value).
const CHANGE = qb.checksum("Change");
export function changedGlobals(body: readonly scriptPort.Tok[], out: Set<number> = new Set()): Set<number> {
    let head = true;
    let changing = false;
    let depth = 0;
    body.forEach((t, k) => {
        if (scriptPort.EOL.includes(t.t)) {
            head = true;
            changing = false;
            depth = 0;
            return;
        }
        if (head) {
            head = false;
            changing = t.t === 0x16 && t.name() === CHANGE;
            return;
        }
        if (!changing) return;
        if (t.t === 0x03 || t.t === 0x05 || t.t === 0x0e) depth += 1;
        else if (t.t === 0x04 || t.t === 0x06 || t.t === 0x0f) depth -= 1;
        else if (depth === 0 && t.t === 0x16 && body[k + 1]?.t === KEY) out.add(t.name()!);
    });
    return out;
}

// Every name a value mentions (a structure's values, an array's entries).
export function valueMentions(v: QbValue, out: number[] = []): number[] {
    if (v instanceof Name) out.push(v.value);
    else if (v instanceof Struct) for (const [, x] of v.entries) valueMentions(x, out);
    else if (Array.isArray(v)) for (const x of v) valueMentions(x, out);
    return out;
}

// Every name the career's code reaches that the source defines, THUG2 defines and the career doesn't: resolved to
// THUG2's. Closed over the source's definitions the career runs - an alike one, which stays THUG2's but is the same
// body (its names followed as the source's), and a differing one with no host entry (which the career is to run - the
// check's subject; followed so the closure is the one the career's source layer will need). A host's isn't followed:
// THUG2's runs.
// (round SRCDEFS2) `engine`: the scripts THUG2's engine starts by name in the career (engineRoots) - roots as the career's
// code is, with the engine's call sites as their callers; one only the source defines is a row too (`none`).
// (round T3CEND) A career resolves THUG2's game flow frames as its levels do outside a career (thug2Resolved's
// thug2Frames): the run loop is THUG2's StandardGameFlowBody, each step the source game's where it defines it - THPS3's
// GameFlow_PlayRun / GameFlow_WaitEnd / GameFlow_End, whose end of a run (ShouldEndRun, EndRunSelected, then its
// statistics, stats, save and end-of-run screens) its career ran. Before, a source game without THUG2's
// StandardGameFlowBody (THPS3's StandardGameFlow is one script) kept THUG2's steps in its career: the run never ended
// through THPS3's flow. One step stays THUG2's in a career whose runs the classic mode's host starts (its flow
// `classic` - D-146: ported_careers.ts ported_career_own_run_start runs the source's start-of-run scripts from
// classic_mode_play_intro_cams): THUG2's step that starts the classic mode's run - its body runs CLASSIC_RUN_START
// (THUG2's GameFlow_StartRun). The source's step of that name is what the host runs already (the THPS3 converter's
// thps3_career_run_start is GameFlow_StartRun's career block).
export const CLASSIC_RUN_START = "classic_mode_play_intro_cams";
export function careerFlowHosts(hosts: HostLookup, thug2: Definitions, flow: string | undefined): HostLookup {
    if (flow !== "classic") return hosts;
    const start = qb.checksum(CLASSIC_RUN_START);
    const reason = `the classic mode's run start - its host runs the career's start-of-run scripts (D-146: ${CLASSIC_RUN_START})`;
    const startsRun = (name: string): boolean => mentions(thug2.bodies.get(qb.checksum(name)) ?? []).includes(start);
    return {
        get: (name, file) => hosts.get(name, file) ?? (startsRun(name) ? reason : undefined),
        follows: (name, file) => hosts.follows?.(name, file) === true,
    };
}
// (round FSMENUS, port decision D-189 - the user, 2026-12-26: all menus in free skate are THUG2's, unchanged; menu
// changes are only for the careers) THUG2's pause menu and every screen it opens: the scripts its create_pause_menu
// reaches through the scripts THUG2 defines in its menu files (Data\pre qb_scripts.prx scripts\game\menu\ and
// scripts\engine\menu\ - its options, end-of-run, quit, memory-card, keyboard, cheats... screens, with their helpers),
// a fact of THUG2's data. The level layer (career_definitions.ts, outside a career) installs none of the source's
// definitions over them: free skate's menus run THUG2's (round FSMENUS2: and a level's own call of one of their helpers
// runs the source's by its own name - pauseMenuScreens below). Before, a THPS4 /
// THUG1 level's layer put 173 / 289 of them in THUG2's place (THUG2's QUIT opened THPS4's menu_confirm_quit, OPTIONS'
// Game options THUG1's create_options_menu...), reached through the game flow's frames (StandardGameFlowBody's
// create_end_run_menu > create_split_menu > create_options_menu) and the levels' own scripts.
// (round FSMENUS2) The rule is core's (level_port/menu_screens.ts pauseMenuScripts), which the converters read too.
export const MENU_FILES = menuScreens.MENU_FILES;
export function pauseMenuScripts(thug2: Definitions): Set<number> {
    return menuScreens.pauseMenuScripts(thug2);
}
// (round FSMENUS2, D-189) Of them, the SCREENS - what a player navigates: a script that makes a menu (an element of the
// engine's menu types, or a focusable one), runs a screen, or works on an element only screens make (core
// menu_screens.ts menuScreens). They stay THUG2's in the level layer whoever calls them. The rest are the pause menu's
// HELPERS (a panel, a fade, a speech box's close, a sound): a level's own call of one is the source's definition under
// its own name (core ownHelperName, `<id>_src_<name>` - the converters rename their levels' calls, career_definitions.ts
// the level layer's scripts'), while THUG2's pause menu keeps THUG2's under THUG2's name.
export function pauseMenuScreens(
    thug2: Definitions,
    menus: ReadonlySet<number> = pauseMenuScripts(thug2),
): Set<number> {
    return new Set(menuScreens.menuScreens(thug2, menus).keys());
}
export const LEVEL_MENU_HOST =
    "a screen of THUG2's pause menu - outside a career, menus are THUG2's (D-189: a level's own call of one opens THUG2's)";
export function levelMenuHosts(hosts: HostLookup, menus: ReadonlySet<number>): HostLookup {
    return {
        get: (name, file) => hosts.get(name, file) ?? (menus.has(qb.checksum(name)) ? LEVEL_MENU_HOST : undefined),
        follows: (name, file) => !menus.has(qb.checksum(name)) && hosts.follows?.(name, file) === true,
    };
}
// (round FSMENUS2) A level's calls of a source script by the source's own name (`<id>_src_<name>` - core ownHelperName:
// a converter's renamed call of a helper of THUG2's pause menu) as calls of that script: `code`'s bodies with each such
// name put back (so the rule follows the source's definition the call runs). Returns the scripts so called (the level
// layer brings each under that name, alike or not: the name is called).
export function ownNameCalls(code: CareerCode, id: string, source: Definitions, thug2: Definitions): Set<number> {
    const back = new Map<number, number>();
    for (const k of source.scripts.keys()) {
        const text = source.names.get(k) ?? thug2.names.get(k);
        if (text !== undefined) back.set(qb.checksum(menuScreens.ownHelperName(id, text)), k);
    }
    const out = new Set<number>();
    for (const [file, scripts] of code.bodies)
        code.bodies.set(
            file,
            new Map(
                [...scripts].map(([k, body]) => [
                    k,
                    body.map((t) => {
                        const to = t.t === 0x16 ? back.get(t.name()!) : undefined;
                        if (to === undefined) return t;
                        out.add(to);
                        return scriptPort.nameTok(to, t.i);
                    }),
                ]),
            ),
        );
    return out;
}

// (round T3CEND) A converted career's flow (careers/<id>.json `flow`: career, classic, story), if it names one.
export function careerFlow(root: string, id: string): string | undefined {
    const json = path.join(root, `thug2-decomp-${id}`, "careers", `${id}.json`);
    if (!fs.existsSync(json)) return undefined;
    return (JSON.parse(fs.readFileSync(json, "utf-8")) as { flow?: string }).flow;
}

export function thug2Resolved(
    code: CareerCode,
    source: Definitions,
    thug2: Definitions,
    hosts: HostLookup,
    engine: readonly EngineRoot[] = [],
    // (round T3TUT4) whether a followed host THUG2 defines and the source game hasn't is followed too - the level layer's
    // (career_definitions.ts): outside a career the source's game flow runs whole
    thug2Frames = false,
): Row[] {
    const text = (n: number): string =>
        source.names.get(n) ?? code.names.get(n) ?? thug2.names.get(n) ?? `#${n.toString(16).padStart(8, "0")}`;
    const rows = new Map<number, Row>();
    const followed = new Set<number>();
    // (round TWIN11) the globals the source game's code and the career's change: its state, never alike THUG2's
    const changed = new Set<number>();
    for (const body of source.bodies.values()) changedGlobals(body, changed);
    for (const scripts of code.bodies.values()) for (const body of scripts.values()) changedGlobals(body, changed);
    const todo: [number, string][] = []; // (a name, its caller)
    // (round TWINTH11) THUG2's builder's own scripts (those only THUG2 has, run by a followed host's body - ped_init_model's
    // set_ped_anim_handlers, ped_add_components' GetAnimEventTableName) walked for the event tables they put on the
    // object: THUG2's builds the object (the host's reason), but the events its clips fire and the handlers that answer
    // them are behaviour - the source game's where it defines them, none where it doesn't (THPS4's peds fire no
    // footstep events: THUG2's PedAnimEventTable keys its clips by the names THPS4's have too, Ped_M_Walk1). Walked
    // apart from the closure: nothing else such a script names becomes a row.
    // The followed hosts that build an object - their bodies make its components or its model (BUILDS) - by caller.
    const builders = new Map<string, Set<number>>(); // (the names each runs: runMentions)
    for (const [n, body] of thug2.bodies)
        if (hosts.follows?.(text(n), thug2.files.get(n)) === true && mentions(body).some((m) => BUILDS.has(m)))
            builders.set(`thug2:${text(n)}`, new Set(runMentions(body)));
    // One step: a name the builder's body runs - an event table itself, or a script only THUG2 has whose body names one
    // (deeper, THUG2's scripts name whole menus and levels: what they run is not the object's building).
    const probed = new Set<number>();
    const ownedBy = (n: number): boolean =>
        source.scripts.has(n) || source.globals.has(n) || code.scripts.has(n) || code.globals.has(n);
    const eventTable = (n: number, from: string): void => {
        if (rows.has(n) || ownedBy(n) || !thug2.globals.has(n) || !isEventTable(thug2.values.get(n))) return;
        const name = text(n);
        rows.set(n, {
            name,
            kind: "global",
            file: thug2.files.get(n) ?? "",
            alike: false,
            noSource: true,
            callers: [from],
            host: hosts.get(name, thug2.files.get(n)) ?? null,
        });
    };
    const probe = (n: number, caller: string): void => {
        if (probed.has(n) || ownedBy(n)) return;
        probed.add(n);
        eventTable(n, caller);
        if (thug2.scripts.has(n))
            for (const m of runMentions(thug2.bodies.get(n) ?? [])) eventTable(m, `thug2:${text(n)}`);
    };
    for (const [file, scripts] of code.bodies)
        for (const [owner, body] of scripts) for (const n of mentions(body)) todo.push([n, `${file}:${text(owner)}`]);
    const started = new Set<number>();
    for (const r of engine) {
        started.add(r.key);
        todo.push([r.key, `engine:${r.sites.join(" ")}`]);
    }
    while (todo.length) {
        const [n, caller] = todo.pop()!;
        let kind: "script" | "global" | null = null;
        let alike = false;
        let none = false;
        if (source.scripts.has(n) && thug2.scripts.has(n) && !code.scripts.has(n)) {
            kind = "script";
            alike = source.scripts.get(n) === thug2.scripts.get(n);
        } else if (started.has(n) && source.scripts.has(n) && !code.scripts.has(n) && !thug2.globals.has(n)) {
            kind = "script";
            none = true;
        } else if (source.globals.has(n) && thug2.globals.has(n) && !code.globals.has(n) && !code.scripts.has(n)) {
            kind = "global";
            alike = source.globals.get(n) === thug2.globals.get(n) && !changed.has(n);
        }
        if (kind === null) {
            // (round T3TUT4, thug2Frames) a host that follows THUG2's definition the source game hasn't - THUG2's
            // StandardGameFlowBody, its run loop (THPS3's StandardGameFlow is one script) -: THUG2's runs, and the names
            // its body calls resolve as any other followed host's. Skipped as a THUG2 name, its steps (GameFlow_StartRun,
            // GameFlow_PlayRun, GameFlow_WaitEnd, GameFlow_End) stayed THUG2's in THPS3's levels while GameFlow_Startup
            // was THPS3's: its start ran without the rest of its flow. (Not in a career's resolution: a THPS3 career's
            // run is its classic host's - D-146, its run scripts at the run's start and end.)
            if (
                thug2Frames &&
                !followed.has(n) &&
                thug2.scripts.has(n) &&
                !source.scripts.has(n) &&
                !code.scripts.has(n) &&
                hosts.follows?.(text(n), thug2.files.get(n)) === true
            ) {
                followed.add(n);
                const from = `thug2:${text(n)}`;
                for (const m of mentions(thug2.bodies.get(n) ?? [])) todo.push([m, from]);
                continue;
            }
            if (builders.get(caller)?.has(n) === true) probe(n, caller); // (round TWINTH11)
            // (a name only the source defines, which the career's code doesn't: the translator brings it with whatever
            // calls it - its own names are the career's too)
            if (
                followed.has(n) ||
                code.scripts.has(n) ||
                code.globals.has(n) ||
                thug2.scripts.has(n) ||
                thug2.globals.has(n)
            )
                continue;
            const body = source.bodies.get(n);
            const value = source.values.get(n);
            if (body === undefined && value === undefined) continue;
            followed.add(n);
            const from = `source:${text(n)}`;
            if (body !== undefined) for (const m of mentions(body)) todo.push([m, from]);
            if (value !== undefined) for (const m of valueMentions(value)) todo.push([m, from]);
            continue;
        }
        let row = rows.get(n);
        if (row === undefined) {
            const name = text(n);
            row = {
                name,
                kind,
                file: source.files.get(n) ?? "",
                alike,
                ...(none ? { none } : {}),
                callers: [],
                host: hosts.get(name, source.files.get(n)) ?? null,
            };
            rows.set(n, row);
        }
        if (!row.callers.includes(caller)) row.callers.push(caller);
        if (
            row.host !== null &&
            !followed.has(n) &&
            kind === "script" &&
            hosts.follows?.(row.name, row.file) === true
        ) {
            // (round TWIN6: a host that follows - THUG2's runs; the names its THUG2 body calls resolve as the career's)
            followed.add(n);
            const from = `thug2:${row.name}`;
            for (const m of mentions(thug2.bodies.get(n) ?? [])) todo.push([m, from]);
            continue;
        }
        if (row.host !== null || followed.has(n)) continue;
        followed.add(n);
        const from = `source:${row.name}`;
        const body = source.bodies.get(n);
        if (kind === "script" && body !== undefined) for (const m of mentions(body)) todo.push([m, from]);
        const value = source.values.get(n);
        if (kind === "global" && value !== undefined) for (const m of valueMentions(value)) todo.push([m, from]);
    }
    return [...rows.values()].sort(
        (a, b) => a.kind.localeCompare(b.kind) || a.file.localeCompare(b.file) || a.name.localeCompare(b.name),
    );
}

// --- reading the games ------------------------------------------------------------------------------------------

// A value with each script held in a structure (a Create-a-Skater part's disqualify_script) as its bytes' hex - its
// shape for the comparison (toNs has no form for one).
function scriptsAsText(v: QbValue): QbValue {
    if (v instanceof qb.StructScript) return `script ${v.code.toString("hex")}`;
    if (v instanceof Struct) return new Struct(v.entries.map(([k, x]) => [k, scriptsAsText(x)]));
    if (Array.isArray(v)) return v.map(scriptsAsText);
    return v;
}

// A global's value as the comparison sees it (two games' definitions are alike when these are equal).
export const globalShape = (v: QbValue): string => qb.toNs(scriptsAsText(v), new Map());

// (`own`: what the career does to the file's scripts before it runs them - readSource's flags)
export function addFile(
    into: Definitions,
    data: Uint8Array,
    label: string,
    weights: boolean,
    own?: (s: scriptPort.Source) => void,
): void {
    try {
        const s = new scriptPort.Source(data, label, weights);
        own?.(s);
        for (const [k, v] of s.scripts) {
            if (into.scripts.has(k)) continue;
            into.scripts.set(k, scriptPort.scriptShape(v));
            into.bodies.set(k, v);
            into.files.set(k, label);
        }
        for (const [k, v] of s.names) if (!into.names.has(k)) into.names.set(k, v);
    } catch {
        // (a file whose scripts the reader can't take)
    }
    try {
        const q = new qb.QbFile(data, label, weights);
        for (const [k, v] of q.globals) {
            if (into.globals.has(k.value)) continue;
            into.globals.set(k.value, globalShape(v));
            into.values.set(k.value, v);
            if (!into.files.has(k.value)) into.files.set(k.value, label);
        }
    } catch {
        // (a file whose globals the reader can't take)
    }
}

// (round T1SHOPAI) Whether a source game's random tokens carry weights (core qb.RANDOM_WEIGHTS: THUG1's do, THPS3's and
// THPS4's don't) - its scripts are read in its own format. Read as another game's, a THUG1 file with a random in it is
// no file at all to the readers (a jump's target off its tokens): 40 of THUG1's 232 staged files - skateshop.qb's
// SkateshopAI among them - were invisible to the audit and the source layer, and their names resolved to THUG2's.
export function sourceWeights(game: string): boolean {
    const weights = (qb.RANDOM_WEIGHTS as Readonly<Record<string, boolean>>)[game.toLowerCase()];
    if (weights === undefined) throw new Error(`career resolution: no script format known for the game ${game}`);
    return weights;
}

// A source game's scripts folder (its game-wide .qb files; the converters stage them so - flat, as the game had them),
// read in the game's own format (`weights`: sourceWeights).
// (round T1FLAGS2) Its scripts as the career runs them: their global flags the career's own (career_flags.ts
// ownGlobalFlags - as every layer translates them; `game`, the career's source game: its cheats' too where the career
// owns them). A script that reads or writes a flag is then never alike THUG2's of the same shape - THUG2's would ask
// THUG2's table, the career's flags are its own (THUG1's toggle_cheat, make_cheats_menu_item: THUG2's ran, and set
// THUG2's cheat flags under a THUG1 career).
export function readSource(folder: string, weights: boolean, game?: string): Definitions {
    const out = emptyDefinitions();
    const shared = sharedFlags();
    const cheats = ownCheatsOf(folder, weights, game);
    for (const f of fs.readdirSync(folder).sort()) {
        if (!f.toLowerCase().endsWith(".qb")) continue;
        addFile(out, fs.readFileSync(path.join(folder, f)), f, weights, (s) => {
            ownGlobalFlags(s, shared, s.names, cheats);
        });
    }
    return out;
}

// THUG2's scripts (Data\pre\qb_scripts.prx).
export function readThug2(game: string): Definitions {
    const out = emptyDefinitions();
    for (const [file, data] of prx.entries(installPath(game, "Data", "pre", "qb_scripts.prx"), (n) =>
        n.toLowerCase().endsWith(".qb"),
    ))
        addFile(out, data, file, true);
    return out;
}

// The levels.qb globals of a career that put the career's own definitions in THUG2's names' place while it runs (the
// engine's career_moves.h): the layers' keys are scripts, the sets' globals, the trick set's lacks names taken out.
export const INSTALLED_SCRIPTS = ["skater_layer", "front_end_layer", "source_layer"];
export const INSTALLED_GLOBALS = ["trick_set", "cas_set", "source_globals"];
export const TAKEN_OUT = ["trick_set_lacks"];
export const LEVEL_LAYER = "level_layer"; // (round T3TUT4: free skate's - not the career's)

// What a career defines or installs itself, from the overlay's levels.qb (`<id>_*`).
export function careerOwn(levelsQb: Uint8Array, id: string, into: CareerCode): void {
    const shared = new scriptPort.Source(levelsQb, "levels.qb", true);
    for (const [k, v] of shared.names) if (!into.names.has(k)) into.names.set(k, v);
    const own = new Map<number, readonly scriptPort.Tok[]>();
    const prefix = `${id}_`;
    const q = new qb.QbFile(levelsQb, "levels.qb", true);
    // (round T3TUT4) the scripts only its level layer installs (`<id>_level_layer`, free skate's - career_moves.h
    // place_level_layer: never while the career runs) aren't the career's code: THPS3's game flow steps
    const installedBy = (part: string): Set<number> => {
        const v = q.globals.find(([k]) => (q.names.get(k.value) ?? "").toLowerCase() === prefix + part)?.[1];
        const out = new Set<number>();
        if (v instanceof Struct) for (const [, to] of v.entries) if (to instanceof Name) out.add(to.value);
        return out;
    };
    const careerInstalled = new Set(INSTALLED_SCRIPTS.flatMap((part) => [...installedBy(part)]));
    const levelOnly = new Set([...installedBy(LEVEL_LAYER)].filter((s) => !careerInstalled.has(s)));
    for (const [k, v] of shared.scripts) {
        if (!(shared.names.get(k) ?? "").toLowerCase().startsWith(prefix) || levelOnly.has(k)) continue;
        own.set(k, v);
        into.scripts.add(k);
    }
    into.bodies.set("levels.qb", own);
    for (const [k, v] of q.globals) {
        const name = (q.names.get(k.value) ?? "").toLowerCase();
        if (!name.startsWith(prefix)) continue;
        into.globals.add(k.value);
        const part = name.slice(prefix.length);
        if (v instanceof Struct && INSTALLED_SCRIPTS.includes(part))
            for (const [key] of v.entries) if (key) into.scripts.add(key.value);
        if (v instanceof Struct && INSTALLED_GLOBALS.includes(part))
            for (const [key] of v.entries) if (key) into.globals.add(key.value);
        if (Array.isArray(v) && TAKEN_OUT.includes(part))
            for (const x of v) if (x instanceof Name) into.globals.add(x.value);
    }
    // (the career entry's HUD scripts - hud={... scripts={<THUG2's name>=<the career's>}}: run in THUG2's names' place,
    // src/game/skate/career_hud.h)
    const careers = q.globals.find(([k]) => k.value === qb.checksum("ported_careers"))?.[1];
    for (const entry of Array.isArray(careers) ? careers : []) {
        if (!(entry instanceof Struct) || (entry.get("career") as Name | undefined)?.value !== qb.checksum(id))
            continue;
        const hud = entry.get("hud");
        const scripts = hud instanceof Struct ? hud.get("scripts") : undefined;
        if (scripts instanceof Struct) for (const [key] of scripts.entries) if (key) into.scripts.add(key.value);
    }
}

// (round SRCDEFS) The scripts of a career level the career runs: from its entry points - every script a global of the
// level's files names (its nodes' TriggerScripts, the career's nodes, goal parameters), the career's goals and load
// scripts, and every name the overlay's levels.qb names (its level structures' setup / startup scripts, the load
// scripts' calls) - but the free-skate level's goals script (`notRun`: load_level runs the career's goals script in its
// place) - through every script they name. `bodies`: the definitions in effect (the career .qb's over the level's).
export function reachedInLevel(
    bodies: ReadonlyMap<number, readonly scriptPort.Tok[]>,
    values: Iterable<QbValue>,
    entries: Iterable<number>,
    notRun: ReadonlySet<number>,
): Set<number> {
    const todo: number[] = [...entries];
    for (const v of values) for (const n of valueMentions(v)) todo.push(n);
    const reached = new Set<number>();
    while (todo.length) {
        const k = todo.pop()!;
        if (reached.has(k) || notRun.has(k) || !bodies.has(k)) continue;
        reached.add(k);
        for (const n of mentions(bodies.get(k)!)) todo.push(n);
    }
    return reached;
}

// Every name the overlay's levels.qb names: its scripts' and its globals'.
function overlayMentions(levelsQb: Uint8Array): Set<number> {
    const out = new Set<number>();
    for (const body of new scriptPort.Source(levelsQb, "levels.qb", true).scripts.values())
        for (const n of mentions(body)) out.add(n);
    for (const [, v] of new qb.QbFile(levelsQb, "levels.qb", true).globals)
        for (const n of valueMentions(v)) out.add(n);
    return out;
}

// A converted game's levels' scripts the career doesn't run (levels.json: each level's free-skate goals_script), and the
// names its level entries give the engine (setup_script, ...: entry points of the level in every mode).
export function freeSkateLevels(staging: string): { notRun: Map<string, number>; named: Map<string, number[]> } {
    const notRun = new Map<string, number>();
    const named = new Map<string, number[]>();
    const file = path.join(staging, "levels.json");
    if (!fs.existsSync(file)) return { notRun, named };
    const data = JSON.parse(fs.readFileSync(file, "utf-8")) as { levels?: Record<string, unknown>[] };
    for (const l of data.levels ?? []) {
        const level = String(l.level ?? "").toLowerCase();
        if (typeof l.goals_script === "string") notRun.set(level, qb.checksum(l.goals_script));
        named.set(
            level,
            Object.entries(l)
                .filter(([k, v]) => k !== "goals_script" && typeof v === "string" && /^[A-Za-z0-9_]+$/.test(v))
                .map(([, v]) => qb.checksum(v as string)),
        );
    }
    return { notRun, named };
}

// The career entry's own scripts per level (careers/<id>.json levels[]: goals_script, load_script).
// (round GATEFIX) And the scripts the career's story data has the engine run in a level: its new story's start level's
// entry (story.new_story.levels[]), each cinematic's script in the level its load script loads and the script the
// Create-a-Skater's DONE goes on with (after_cas) in the start level. The overlay's story scripts call them by name, so
// they are entry points of those levels (THUG1's show_intro_2 -> end_intro_2 -> exit_cas -> load_cas_textures_to_main_memory:
// without them the conversion never saw the source's definition of what they reach, and the audit did).
// (round T1SHOPAI) And the scripts the Create-a-Skater menu spawns each time it opens (cas_spawns: THUG1's set_cas_cam,
// which sends the skater to SkateshopAI) in the start level, as after_cas.
export function careerEntries(staging: string, id: string): Map<string, number[]> {
    const out = new Map<string, number[]>();
    const file = path.join(staging, "careers", `${id}.json`);
    if (!fs.existsSync(file)) return out;
    interface Entry {
        level: string;
        goals_script?: string;
        load_script?: string;
    }
    const data = JSON.parse(fs.readFileSync(file, "utf-8")) as {
        levels?: Entry[];
        story?: {
            new_story?: {
                start?: string;
                after_cas?: string;
                cas_spawns?: string[];
                cinematics?: { load_script: string; script: string }[];
                levels?: Entry[];
            };
        };
    };
    const add = (level: string, names: (string | undefined)[]): void => {
        const key = level.toLowerCase();
        const list = out.get(key) ?? [];
        for (const n of names) if (n !== undefined) list.push(qb.checksum(n));
        out.set(key, list);
    };
    const story = data.story?.new_story;
    const entries = [...(data.levels ?? []), ...(story?.levels ?? [])];
    for (const l of entries) add(l.level, [l.goals_script, l.load_script]);
    if (story !== undefined) {
        const levelOf = (load: string | undefined): string | undefined =>
            load === undefined ? undefined : entries.find((l) => l.load_script === load)?.level;
        for (const c of story.cinematics ?? []) {
            const level = levelOf(c.load_script);
            if (level !== undefined) add(level, [c.script]);
        }
        const start = levelOf(story.start);
        if (start !== undefined) add(start, [story.after_cas, ...(story.cas_spawns ?? [])]);
    }
    return out;
}

// (round T1PAUSE) The converted levels' own load scripts and level structures (levels.json: core ported_levels - the
// overlay's Load_<level> / Level_<level>): the converter's port of the source game's (its Levels.qb's level structure:
// the level's folder, its scripts' and skies' names, its lighting - in THUG2's form, its files the converted ones). A
// name the source's Levels.qb defines too (THUG1's level_nj / load_nj) is the career's own definition, not THUG2's: the
// source layer never puts the source's raw structure over it (THUG1's level_nj names levels\NJ\NJ_scripts.qb and
// NJ.pre, files only THUG1 has - the career's NJ asked for them).
export function portedLevelNames(staging: string): { scripts: number[]; globals: number[] } {
    const out = { scripts: [] as number[], globals: [] as number[] };
    const file = path.join(staging, "levels.json");
    if (!fs.existsSync(file)) return out;
    for (const l of (JSON.parse(fs.readFileSync(file, "utf-8")) as { levels?: LevelEntry[] }).levels ?? []) {
        if (typeof l.level !== "string") continue;
        out.scripts.push(qb.checksum(`Load_${loadOf(l)}`));
        out.globals.push(qb.checksum(structName(l)));
    }
    return out;
}

export function emptyCode(): CareerCode {
    return { bodies: new Map(), scripts: new Set(), globals: new Set(), names: new Map() };
}

// (round TWIN7) The game's levels' free-skate code (`levelsDir`\<level>\<level>.qb - every mode's but a career's: free
// skate, net games, the physics twin) into `code`: of each level's scripts those its level structure's scripts
// (levels.json: startup / setup / goals script...) and its globals (the node array's TriggerScripts...) reach. Returns
// the levels.
export function addFreeSkateCode(code: CareerCode, levelsDir: string, staging: string): string[] {
    const levels = fs.existsSync(levelsDir)
        ? fs
              .readdirSync(levelsDir)
              .filter((l) => fs.existsSync(path.join(levelsDir, l, `${l}.qb`)))
              .sort()
        : [];
    const { notRun, named } = freeSkateLevels(staging);
    const ported = portedLevelNames(staging);
    for (const n of ported.scripts) code.scripts.add(n);
    for (const n of ported.globals) code.globals.add(n);
    for (const l of levels) {
        const f = `${l}.qb`;
        const data = fs.readFileSync(path.join(levelsDir, l, f));
        const source = new scriptPort.Source(data, f, true);
        const values: QbValue[] = [];
        for (const [k, v] of new qb.QbFile(data, f, true).globals) {
            code.globals.add(k.value);
            values.push(v);
        }
        for (const [k, v] of source.names) code.names.set(k, v);
        for (const k of source.scripts.keys()) code.scripts.add(k);
        const level = l.toLowerCase();
        const goals = notRun.get(level);
        const reached = reachedInLevel(
            source.scripts,
            values,
            [...(named.get(level) ?? []), ...(goals === undefined ? [] : [goals])],
            new Set(),
        );
        code.bodies.set(f, new Map([...source.scripts].filter(([k]) => reached.has(k))));
    }
    return levels;
}

// The career levels' code (`levelsDir`\<level>\<level>.qb and <level>_career.qb) into `code`: the definitions in
// effect - the career .qb loads after the level's, and a script it defines again replaces the level's: the level's body
// of that name never runs in the career - and of them the scripts the career runs (reachedInLevel, `extraRoots` more
// entry points). The career levels: those with a career .qb. Returns them.
export function addLevelsCode(
    code: CareerCode,
    levelsDir: string,
    staging: string,
    id: string,
    extraRoots: Iterable<number> = [],
    only?: ReadonlySet<string>,
): string[] {
    const levels = fs.existsSync(levelsDir)
        ? fs
              .readdirSync(levelsDir)
              .filter(
                  (l) =>
                      (only === undefined || only.has(l)) && fs.existsSync(path.join(levelsDir, l, `${l}_career.qb`)),
              )
              .sort()
        : [];
    const { notRun, named } = freeSkateLevels(staging);
    const entries = careerEntries(staging, id);
    const more = [...extraRoots];
    const ported = portedLevelNames(staging);
    for (const n of ported.scripts) code.scripts.add(n);
    for (const n of ported.globals) code.globals.add(n);
    for (const l of levels) {
        const sources: [string, scriptPort.Source][] = [];
        const values = new Map<number, QbValue>();
        for (const f of [`${l}_career.qb`, `${l}.qb`]) {
            const file = path.join(levelsDir, l, f);
            if (!fs.existsSync(file)) continue;
            const data = fs.readFileSync(file);
            sources.push([f, new scriptPort.Source(data, f, true)]);
            for (const [k, v] of new qb.QbFile(data, f, true).globals) {
                code.globals.add(k.value);
                if (!values.has(k.value)) values.set(k.value, v);
            }
        }
        const effective = new Map<number, readonly scriptPort.Tok[]>();
        const fileOf = new Map<number, string>();
        for (const [f, s] of sources) {
            for (const [k, v] of s.scripts)
                if (!effective.has(k)) {
                    effective.set(k, v);
                    fileOf.set(k, f);
                }
            for (const [k, v] of s.names) code.names.set(k, v);
            for (const k of s.scripts.keys()) code.scripts.add(k);
        }
        const level = l.toLowerCase();
        const freeGoals = notRun.get(level);
        const reached = reachedInLevel(
            effective,
            values.values(),
            [...(entries.get(level) ?? []), ...(named.get(level) ?? []), ...more],
            new Set(freeGoals === undefined ? [] : [freeGoals]),
        );
        for (const [f] of sources)
            code.bodies.set(f, new Map([...effective].filter(([k]) => reached.has(k) && fileOf.get(k) === f)));
        code.values ??= new Map();
        for (const [k, v] of values) if (!code.values.has(k)) code.values.set(k, v);
    }
    return levels;
}

// The career `id`'s code in a game's files (`root`: the game's folder its .qb are read from - gameRoot;
// `game`: the game - the converters' .json).
export function readCareer(root: string, id: string, game: string = root): { code: CareerCode; levels: string[] } {
    const overlay = overlayFolder(game, root);
    const staging = path.join(game, "thug2-decomp-" + id);
    const code = emptyCode();
    const levelsQb = fs.readFileSync(path.join(overlay, "scripts", "game", "levels.qb"));
    // (the career's levels as the overlay has them - beside the staging's: those its staging folder has)
    const staged = new Set(
        fs.existsSync(path.join(staging, "levels")) ? fs.readdirSync(path.join(staging, "levels")) : [],
    );
    const levels = addLevelsCode(code, path.join(overlay, "levels"), staging, id, overlayMentions(levelsQb), staged);
    careerOwn(levelsQb, id, code);
    return { code, levels };
}

// --- the host list ---------------------------------------------------------------------------------------------------

// A host entry: a name THUG2's engine calls and needs in THUG2's form - one name, or every name of a family (`prefix`).
// `engine`: the C++ (or the new front end's) call site. `check`, for engine values kept THUG2's by name (checkEnums):
// "names" - the name means one thing to THUG2's engine whatever its number in either game (a terrain); "flags" - a mask,
// its bits' names compared ("bits": the family whose single bits make its masks).
export interface Host {
    name?: string;
    prefix?: string;
    file?: string; // (every name the source game defines in that file: one of its screens' files - its menus)
    // (round T1BEGIN) every name of a layer the source's own data delimits - "create_a_skater": casLayer's names
    set?: keyof typeof HOST_SETS;
    // (round SRCDEFS2) an engine call site - a file or a folder (ending in /) of the decomp's src/, as
    // engine_started_scripts.json gives them: a script the engine starts there only is no root of a career's closure
    // (THUG2's runs; the career's code may still reach the name - then the other entries decide)
    site?: string;
    // (round TWIN6) "thug2": THUG2's definition runs (the entry holds), and the names THUG2's body mentions are followed
    // as the career's code - the engine's frame kept, its steps resolved by the rule (StandardGameFlow: THUG2's game
    // flow states, each step - GameFlow_StartRun... - the source game's where it defines it)
    follow?: "thug2";
    reason: string;
    engine: string;
    check?: "names" | "flags";
    bits?: string;
}

// (round T1BEGIN) The Create-a-Skater layer: the source game's globals its Create-a-Skater roots (CAS_ROOTS - the part
// list, the scaling list, the roster) reach, closed over the structured globals their values name - every part list
// (the skaters' and the people's, master_editable_list's part=), each part's options, the pros' appearances, the body
// shapes. A number a value names (a part's Flag=, the roster's unlock flags) is the game's global flag table, which the
// rest of the career shares: not the layer's. Its
// models and textures are the source game's own files: a career's Create-a-Skater set (career_cas.ts) converts them into
// the overlay and installs the set whole; the source layer never brings one of these names on its own - a part list
// alone names files no converter made (THUG1's deck_graphic: "textures/boards/PR_AL_deck01", a file only THUG1 has).
export const CAS_ROOTS: readonly string[] = ["master_editable_list", "master_scaling_list", "master_skater_list"];
export function casLayer(source: Definitions): Set<number> {
    const out = new Set<number>();
    const todo = CAS_ROOTS.map(qb.checksum).filter((k) => source.values.has(k));
    for (const k of todo) out.add(k);
    while (todo.length) {
        const k = todo.pop()!;
        for (const n of valueMentions(source.values.get(k)!)) {
            const v = source.values.get(n);
            if (out.has(n) || !(v instanceof Struct || Array.isArray(v))) continue;
            out.add(n);
            todo.push(n);
        }
    }
    return out;
}
// (round T1SHOPAI) The skater layer: every script and global of the source game's skater files - its tricks and trick
// lists, grinds, bails, skater particles (core SKATER_FILES, the trick set's SKATER_LAYER_FILES) and its walking
// (walking_control.qb: THUG1's skater states off the board; THPS3 and THPS4 had none). A career's trick set (career_tricks.ts) brings them whole, with what
// they need besides the scripts - the trick lists, the animation sets, the rewrites of THUG2's engine-started states, the
// physics - and installs them as the skater layer; the source layer never brings one of them alone. A career without a
// trick set keeps THUG2's whole skater layer (THUG1's has one since round T1SKATER).
export const SKATER_FILES_OFF_BOARD = /^walking_control\.qb$/i;
export function skaterLayer(source: Definitions): Set<number> {
    const out = new Set<number>();
    for (const [k, file] of source.files)
        if (scriptPort.SKATER_FILES.test(file) || SKATER_FILES_OFF_BOARD.test(file)) out.add(k);
    return out;
}
// (round FSPAUSE) The pause menu the new front end draws and the screens its items open (career_pause.ts pauseScreens):
// THUG2's, whatever the source game defines under those names.
export function pauseMenu(_source: Definitions): Set<number> {
    return new Set([...pauseScreens()].map(qb.checksum));
}
// (round CAREERRUN) The THUG2 screen a career's own menu opens as its host: the skater select (ported_careers.ts runs it with
// its `callback`, and the port's steps for a career are written into its scripts - choosing a skater or going back returns
// to the career's menu). The set is its screens: what launch_select_skater_menu reaches through its own file (skateshop.qb)
// that core's menuScreens counts a screen, up to launch_ss_menu - THUG2's shop menu, where a career's own menu opens
// instead. Before, THPS4's and THUG1's own skater select was installed over it: outside their own skate shop level,
// choosing a skater closed the menus and left the skater riding round the career's front-end level.
export const CAREER_SCREEN_ROOT = "launch_select_skater_menu";
export const CAREER_MENU_SCRIPT = "launch_ss_menu";
export function careerScreens(_source: Definitions, context?: HostSetContext): Set<number> {
    if (context === undefined) return new Set();
    const { thug2 } = context;
    const root = qb.checksum(CAREER_SCREEN_ROOT);
    const stop = qb.checksum(CAREER_MENU_SCRIPT);
    const reached = new Set([root, stop]);
    const todo = [root];
    while (todo.length)
        for (const m of mentions(thug2.bodies.get(todo.pop()!) ?? [])) {
            if (reached.has(m) || !thug2.scripts.has(m) || thug2.files.get(m) !== thug2.files.get(root)) continue;
            reached.add(m);
            todo.push(m);
        }
    return new Set([root, stop, ...menuScreens.menuScreens(thug2, reached).keys()]);
}
// (round CAREERRUN) The gate (overlay_checks.ts): the port's steps for a career written into a THUG2 script do nothing in a
// career whose layer puts its game's own script in that name's place. `overlay`: the overlay's start-up scripts by name,
// with their bodies; `allowed`: where that is right, by career and name (career_steps_allow.json, each with its reason).
const CAREER_STEP = /^(?:PortedCareer_|ported_career|is_ported_career$)/i;
export interface AllowedStep {
    career: string;
    name: string;
    steps: readonly string[]; // (the steps of that script it covers: another put there is reported)
}
export function lostCareerSteps(
    layers: ReadonlyMap<string, ReadonlySet<number>>,
    overlay: Definitions,
    allowed: readonly AllowedStep[],
): string[] {
    const out: string[] = [];
    for (const [career, names] of layers)
        for (const k of names) {
            // (every name of its body: a test of a global - (ported_career_menu_open = 1) - reads as a key to mentions)
            const name = overlay.names.get(k) ?? k.toString(16);
            const fine = new Set(
                allowed
                    .filter((a) => a.career === career && a.name.toLowerCase() === name.toLowerCase())
                    .flatMap((a) => a.steps.map((s) => s.toLowerCase())),
            );
            const steps = (overlay.bodies.get(k) ?? [])
                .map((x) => (x.t === 0x16 ? (overlay.names.get(x.name()!) ?? "") : ""))
                .filter((m) => CAREER_STEP.test(m) && !fine.has(m.toLowerCase()));
            if (!steps.length) continue;
            out.push(`${career}: ${name} (${overlay.files.get(k) ?? "?"}) - ${[...new Set(steps)].join(" ")}`);
        }
    return out.sort();
}
// (round HIDEGOAL) The scripts that work on a host's screen: a source script whose screen-element commands (unguarded -
// no ScreenElementExists / ObjectExists of that id in its body) name an element the source game makes only in the
// definitions a host entry keeps THUG2's, and which THUG2 makes nowhere - THUG2's definition of that maker runs, so the
// element isn't on screen: the source's HUD (THUG1's / THPS4's create_panel_stuff makes cash_goal_sprite and cash_text at
// start-up in every mode - THUG1 startup.qb new_screen_element_test; THUG2's panelstuff.qb, the host, has no cash).
// THUG2's definition of such a script works on the screen that is there: kept, as its maker is. (Only one THUG2
// defines too - a source-only one has no THUG2 form to keep.) THUG1's DoScreenElementMorph (0x004921A0) and
// SetScreenElementProps (0x004920E0) call through the element FUN_00491E30 resolves with no test of it - the source game
// never runs these with its element missing; THUG2's engine (screen_element_cfuncs.cpp element_missing) logs and skips.
export const ELEMENT_COMMANDS: readonly string[] = [
    "DoScreenElementMorph",
    "SetScreenElementProps",
    "GetScreenElementProps",
    "RunScriptOnScreenElement",
    "SetScreenElementLock",
    "GetScreenElementDims",
    "GetScreenElementChildren",
    "GetScreenElementPosition",
    "TextElementConcatenate",
    "TextElementBackspace",
    "GetTextElementString",
    "GetTextElementLength",
];
const elementCommands = new Set(ELEMENT_COMMANDS.map(qb.checksum));
const ELEMENT_GUARDS = new Set(["ScreenElementExists", "ObjectExists"].map(qb.checksum));
const NOT_MAKING = new Set([...elementCommands, ...ELEMENT_GUARDS, qb.checksum("DestroyScreenElement")]);
const isElementKey = (name: string | undefined): boolean => name !== undefined && /(^|_)id$/i.test(name);
// The elements a body makes or hands on to be made: every `<key>=<name>` of a key naming an element (id, menu_id,
// vmenu_id...) outside the statements that only work on, test or destroy one.
export function elementsMade(
    body: readonly scriptPort.Tok[],
    names: ReadonlyMap<number, string>,
    out: Set<number> = new Set(),
): Set<number> {
    for (const st of scriptPort.statements(body)) {
        const head = st.find((t) => t.t === 0x16)?.name();
        if (head != null && NOT_MAKING.has(head)) continue;
        for (let k = 0; k + 2 < st.length; k++) {
            const key = st[k]!.name();
            if (key !== null && st[k + 1]!.t === KEY && st[k + 2]!.t === 0x16 && isElementKey(names.get(key)))
                out.add(st[k + 2]!.name()!);
        }
    }
    return out;
}
function elementsInValue(v: QbValue, names: ReadonlyMap<number, string>, out: Set<number>): void {
    if (v instanceof Struct)
        for (const [k, x] of v.entries) {
            if (k !== null && x instanceof Name && isElementKey(names.get(k.value))) out.add(x.value);
            elementsInValue(x, names, out);
        }
    else if (Array.isArray(v)) for (const x of v) elementsInValue(x, names, out);
}
// The elements a body's element commands name (`id=<name>`), and those its guards test.
export function elementsWorkedOn(body: readonly scriptPort.Tok[]): { used: Set<number>; guarded: Set<number> } {
    const ID = qb.checksum("id");
    const used = new Set<number>();
    const guarded = new Set<number>();
    for (const st of scriptPort.statements(body))
        for (let k = 0; k < st.length; k++) {
            const n = st[k]!.name();
            if (n === null || !(elementCommands.has(n) || ELEMENT_GUARDS.has(n))) continue;
            for (let j = k + 1; j + 2 < st.length; j++) {
                const m = st[j]!.name();
                if (m !== null && (elementCommands.has(m) || ELEMENT_GUARDS.has(m))) break;
                if (m === ID && st[j + 1]!.t === KEY && st[j + 2]!.t === 0x16) {
                    (ELEMENT_GUARDS.has(n) ? guarded : used).add(st[j + 2]!.name()!);
                    break;
                }
            }
        }
    return { used, guarded };
}
export function hostScreens(source: Definitions, context?: HostSetContext): Set<number> {
    const out = new Set<number>();
    if (context === undefined) return out;
    const { thug2, isHost } = context;
    const names = new Map([...thug2.names, ...source.names]);
    const thug2Made = new Set<number>();
    for (const body of thug2.bodies.values()) elementsMade(body, names, thug2Made);
    for (const v of thug2.values.values()) elementsInValue(v, names, thug2Made);
    const hostMade = new Set<number>();
    const otherMade = new Set<number>();
    for (const [k, body] of source.bodies)
        elementsMade(body, names, isHost(names.get(k) ?? "", source.files.get(k)) ? hostMade : otherMade);
    for (const v of source.values.values()) elementsInValue(v, names, otherMade);
    const offScreen = new Set([...hostMade].filter((e) => !otherMade.has(e) && !thug2Made.has(e)));
    if (!offScreen.size) return out;
    for (const [k, body] of source.bodies) {
        if (!thug2.scripts.has(k)) continue;
        const { used, guarded } = elementsWorkedOn(body);
        if ([...used].some((e) => offScreen.has(e) && !guarded.has(e))) out.add(k);
    }
    return out;
}
// What a set entry's names may be derived from besides the source game's data (round HIDEGOAL: THUG2's definitions,
// and whether the host list keeps a name THUG2's - the list's other entries).
export interface HostSetContext {
    thug2: Definitions;
    isHost: (name: string, file?: string) => boolean;
}
export const HOST_SETS = {
    create_a_skater: casLayer,
    skater_layer: skaterLayer,
    pause_menu: pauseMenu,
    host_screens: hostScreens,
    career_screens: careerScreens,
} as const satisfies Record<string, (source: Definitions, context?: HostSetContext) => Set<number>>;

export class HostList implements HostLookup {
    readonly entries: Host[];
    constructor(entries: Host[]) {
        for (const h of entries)
            if (
                [h.name, h.prefix, h.file, h.set, h.site].filter((x) => x !== undefined).length !== 1 ||
                !h.reason ||
                !h.engine ||
                (h.set !== undefined && !(h.set in HOST_SETS)) ||
                (h.follow !== undefined && (h.follow !== "thug2" || h.name === undefined))
            )
                throw new Error(
                    `career_resolution_hosts.json: an entry needs one of a name, a prefix, a file, a set or a site, a reason and an engine: ${JSON.stringify(h)}`,
                );
        this.entries = entries;
    }
    // The list as it applies to a source game: its set entries' names (HOST_SETS, from the source's data) too.
    // (round HIDEGOAL) `thug2`: THUG2's definitions, for the sets derived from them too (host_screens)
    forSource(source: Definitions, thug2?: Definitions): HostLookup {
        const plain = this.entries.filter((h) => h.set !== "host_screens");
        const others = new HostList(plain);
        const firstSets = plain
            .filter((h) => h.set !== undefined)
            .map((h) => ({
                host: h,
                names: HOST_SETS[h.set!](source, thug2 === undefined ? undefined : { thug2, isHost: () => false }),
            }));
        // (a set derived from what the host list keeps THUG2's: the other entries - names, files, the plain sets)
        const context: HostSetContext | undefined =
            thug2 === undefined
                ? undefined
                : {
                      thug2,
                      isHost: (name, file) =>
                          others.get(name, file) !== undefined || firstSets.some((s) => s.names.has(qb.checksum(name))),
                  };
        const sets = [
            ...firstSets,
            ...this.entries
                .filter((h) => h.set === "host_screens")
                .map((h) => ({ host: h, names: HOST_SETS[h.set!](source, context) })),
        ];
        return {
            get: (name: string, file?: string): string | undefined =>
                this.get(name, file) ?? sets.find((s) => s.names.has(qb.checksum(name)))?.host.reason,
            follows: (name: string, file?: string): boolean => this.follows(name, file),
        };
    }
    // (a name entry and a file any case, as the game's checksums; a prefix as written: the engine's families are
    // capitals in every game - TERRAIN_, CANCEL_ - and a lower-case name of the same start is something else, THUG1's
    // Create-a-Trick cancel_first_anim_or_rot)
    find(name: string, file?: string): Host | undefined {
        const lower = name.toLowerCase();
        return (
            this.entries.find((h) => h.name?.toLowerCase() === lower) ??
            this.entries.find((h) => h.prefix !== undefined && name.startsWith(h.prefix)) ??
            (file === undefined ? undefined : this.entries.find((h) => h.file?.toLowerCase() === file.toLowerCase()))
        );
    }
    get(name: string, file?: string): string | undefined {
        return this.find(name, file)?.reason;
    }
    follows(name: string, file?: string): boolean {
        return this.find(name, file)?.follow === "thug2";
    }
    // (round SRCDEFS2) The site entry covering an engine call site (a file of src/), if any.
    siteOf(site: string): Host | undefined {
        const s = site.toLowerCase();
        return this.entries.find(
            (h) =>
                h.site !== undefined &&
                (h.site.endsWith("/") ? s.startsWith(h.site.toLowerCase()) : s === h.site.toLowerCase()),
        );
    }
}

// --- the scripts the engine starts by name (round SRCDEFS2) ----------------------------------------------------------

// engine_started_scripts.json (the decomp's tools/engine_started_scripts.ts makes it from src/): every script the C++
// starts by a constant name, with the files of its calls; `hook`: started through ported_career::hook_script, which runs
// the career's `<script_prefix><name>` instead when the career defines one.
export interface EngineScript {
    name: string; // (#xxxxxxxx: a checksum src/ doesn't spell)
    hook?: boolean;
    sites: string[];
}
export interface EngineRoot {
    key: number;
    name: string;
    sites: string[]; // (the sites no host entry covers)
}

export function readEngineScripts(): EngineScript[] {
    const file = new URL("./engine_started_scripts.json", import.meta.url);
    return (JSON.parse(fs.readFileSync(file, "utf-8")) as { scripts: EngineScript[] }).scripts;
}

// (round TWIN7) engine_read_globals.json (the decomp's tools/engine_read_globals.ts makes it from src/): every global the
// C++ reads by a constant name (script::fetch_float / read_sub_struct / fetch_list... - walk_camera_parameters). No
// script names them, so a career's closure never reached them.
export function readEngineGlobals(): EngineScript[] {
    const file = new URL("./engine_read_globals.json", import.meta.url);
    return (JSON.parse(fs.readFileSync(file, "utf-8")) as { globals: EngineScript[] }).globals;
}

// (round TWIN7) The roots the engine's reads give a career's closure: each engine-read name with a call site no host
// entry's `site` covers that both games define as a global (a name either defines as a script is read only to see
// that it is there - starting it is engineRoots'), and that `taken` - the career's other parts' installs, its physics
// profile (career_physics.ts: the engine reads those through the profile) - doesn't hold.
export function engineGlobalRoots(
    list: readonly EngineScript[],
    hosts: HostList,
    source: Definitions,
    thug2: Definitions,
    taken: (key: number) => boolean,
): EngineRoot[] {
    const out: EngineRoot[] = [];
    for (const e of list) {
        const key = scriptKey(e.name);
        if (taken(key) || !source.globals.has(key) || !thug2.globals.has(key)) continue;
        if (source.scripts.has(key) || thug2.scripts.has(key)) continue;
        // (round TWIN7) a composite structure - entries naming `component=` - names its engine's components: the
        // engine builds THUG2's (the *_add_components host entries' class; THUG1's skaterproximity is no THUG2
        // component, a null one crashes build_modules_from_list)
        if (isCompositeStructure(source.values.get(key))) continue;
        const sites = e.sites.filter((s) => hosts.siteOf(s) === undefined);
        if (sites.length) out.push({ key, name: e.name, sites });
    }
    return out;
}

const COMPONENT = qb.checksum("component");

// Whether a value is a composite structure: an array of structures each naming its component.
export function isCompositeStructure(v: QbValue | undefined): boolean {
    return (
        Array.isArray(v) &&
        v.length > 0 &&
        v.every((x) => x instanceof Struct && x.entries.some(([k]) => k?.value === COMPONENT))
    );
}

export const scriptKey = (name: string): number =>
    name.startsWith("#") ? Number.parseInt(name.slice(1), 16) >>> 0 : qb.checksum(name);

// The roots the engine gives a career's closure: every engine-started script with a call site no host entry's `site`
// covers - but a hook-started one the career defines under its script_prefix (the engine runs that one).
export function engineRoots(
    list: readonly EngineScript[],
    hosts: HostList,
    code: CareerCode,
    prefix: string | null,
): EngineRoot[] {
    const out: EngineRoot[] = [];
    for (const e of list) {
        if (e.hook && prefix && code.scripts.has(qb.checksum(prefix + e.name))) continue;
        const sites = e.sites.filter((s) => hosts.siteOf(s) === undefined);
        if (sites.length) out.push({ key: scriptKey(e.name), name: e.name, sites });
    }
    return out;
}

// A career's script_prefix (careers/<id>.json in its converter's staging folder), or null.
export function careerPrefix(staging: string, id: string): string | null {
    const file = path.join(staging, "careers", `${id}.json`);
    if (!fs.existsSync(file)) return null;
    const p = (JSON.parse(fs.readFileSync(file, "utf-8")) as { script_prefix?: string }).script_prefix;
    return typeof p === "string" && p !== "" ? p : null;
}

export function readHosts(): HostList {
    const file = new URL("./career_resolution_hosts.json", import.meta.url);
    return new HostList(JSON.parse(fs.readFileSync(file, "utf-8")) as Host[]);
}

// --- engine values kept THUG2's by name -------------------------------------------------------------------------

// The single-bit globals of a family (prefix) by bit: lower-case names.
function bitNames(d: Definitions, prefix: string): Map<number, string[]> {
    const out = new Map<number, string[]>();
    for (const [k, v] of d.values) {
        const name = (d.names.get(k) ?? "").toLowerCase();
        if (!name.startsWith(prefix.toLowerCase()) || typeof v !== "number" || !Number.isInteger(v) || v <= 0) continue;
        if ((v & (v - 1)) !== 0) continue;
        if (!out.has(v)) out.set(v, []);
        out.get(v)!.push(name);
    }
    return out;
}

// A mask as its bits' names (a bit no name of the family has: `bit<n>`).
function decompose(value: number, bits: Map<number, string[]>): Set<string> {
    const out = new Set<string>();
    for (let b = 0; b < 31; b++) {
        const bit = 1 << b;
        if ((value & bit) === 0) continue;
        for (const n of bits.get(bit) ?? [`bit${b}`]) out.add(n);
    }
    return out;
}

// What the host entries with a check keep THUG2's that means something else in the source game: for every name of the
// rows (the names the career reaches) a "flags" host keeps, its bits by name - every bit the source sets THUG2's sets
// too, and THUG2's sets no bit of a name the source has unless the source sets it (THUG2's extra bits are its own
// moves'); a "names" host's name must be THUG2's (it is, a row). And a name of such a family the career's code names that
// THUG2 hasn't: the source's own number, which THUG2's engine reads by its own bits - it needs a translation.
export function checkEnums(
    rows: readonly Row[],
    code: CareerCode,
    source: Definitions,
    thug2: Definitions,
    hosts: HostList,
): string[] {
    const problems: string[] = [];
    const key = (d: Definitions, name: string): number | undefined =>
        [...d.names].find(([, v]) => v.toLowerCase() === name.toLowerCase())?.[0];
    for (const r of rows) {
        const host = hosts.find(r.name);
        if (host?.check !== "flags") continue;
        const sk = key(source, r.name);
        const tk = key(thug2, r.name) ?? sk;
        const a = sk === undefined ? undefined : source.values.get(sk);
        const b = tk === undefined ? undefined : thug2.values.get(tk);
        if (typeof a !== "number" || typeof b !== "number") {
            problems.push(`${r.name}: not a number in both games`);
            continue;
        }
        const family = host.bits ?? host.prefix ?? "";
        const sourceBits = bitNames(source, family);
        const theirs = decompose(b, bitNames(thug2, family));
        const ours = decompose(a, sourceBits);
        const sourceNames = new Set([...sourceBits.values()].flat());
        const missing = [...ours].filter((n) => !theirs.has(n));
        const extra = [...theirs].filter((n) => !ours.has(n) && sourceNames.has(n));
        if (missing.length || extra.length)
            problems.push(
                `${r.name}: the source's ${a} (${[...ours].join(" ")}) isn't THUG2's ${b} (${[...theirs].join(" ")}) by name${missing.length ? ` - THUG2's lacks ${missing.join(" ")}` : ""}${extra.length ? ` - THUG2's adds ${extra.join(" ")}` : ""}`,
            );
    }
    const flagHosts = hosts.entries.filter((h) => h.check !== undefined && h.prefix !== undefined);
    const seen = new Set<number>();
    for (const scripts of code.bodies.values())
        for (const body of scripts.values())
            for (const n of mentions(body)) {
                if (seen.has(n)) continue;
                seen.add(n);
                const name = source.names.get(n);
                if (name === undefined || !source.globals.has(n) || thug2.globals.has(n) || code.globals.has(n))
                    continue;
                const host = flagHosts.find((h) => name.startsWith(h.prefix!));
                if (host !== undefined)
                    problems.push(
                        `${name}: the source's own ${source.globals.get(n)} - THUG2 has no ${host.prefix}* of the name; its engine reads the number by THUG2's own meanings`,
                    );
            }
    return problems;
}

// --- the careers in a game -------------------------------------------------------------------------------------------

// (round T1SHOPAI) A converted career's source game (careers/<id>.json `game`: THPS3, THPS4, THUG1), else its id (the
// install folders' careers - thps3, thps4 - are named as their games).
export function careerGame(root: string, id: string): string {
    const json = path.join(root, `thug2-decomp-${id}`, "careers", `${id}.json`);
    if (!fs.existsSync(json)) return id;
    return (JSON.parse(fs.readFileSync(json, "utf-8")) as { game?: string }).game ?? id;
}

// A career's staged source scripts (careers/<id>.json: source_scripts or trick_set's folder), or null.
export function stagedScripts(root: string, id: string): string | null {
    const careers = path.join(root, `thug2-decomp-${id}`, "careers");
    const json = path.join(careers, `${id}.json`);
    if (!fs.existsSync(json)) return null;
    const entry = JSON.parse(fs.readFileSync(json, "utf-8")) as {
        trick_set?: { scripts: string };
        source_scripts?: { scripts: string };
    };
    const folder = entry.source_scripts?.scripts ?? entry.trick_set?.scripts;
    if (folder === undefined) return null;
    const full = path.join(careers, folder);
    return fs.existsSync(full) ? full : null;
}

export interface CareerReport {
    levels: string[];
    rows: Row[];
    problems: string[];
}

export function auditCareer(
    root: string,
    id: string,
    folder: string,
    thug2: Definitions,
    hosts: HostList,
    game: string = root,
): CareerReport {
    const { code, levels } = readCareer(root, id, game);
    const source = readSource(folder, sourceWeights(careerGame(game, id)), careerGame(game, id));
    const engine = engineRoots(
        readEngineScripts(),
        hosts,
        code,
        careerPrefix(path.join(game, `thug2-decomp-${id}`), id),
    );
    // (round T3CEND: the game flow's frames resolved as the career's source layer resolves them - careerFlowHosts)
    const lookup = careerFlowHosts(hosts.forSource(source, thug2), thug2, careerFlow(game, id));
    const rows = thug2Resolved(code, source, thug2, lookup, engine, true);
    return { levels, rows, problems: checkEnums(rows, code, source, thug2, hosts) };
}

// Every converted career of a game (`game`: its folder, packed or unpacked - or
// `careers`), audited. `installs`: a career's source scripts where its converter staged none (an install's folders).
export function auditGame(
    game: string,
    careers: readonly string[] = [],
    installs: Readonly<Record<string, string[]>> = {},
): Record<string, CareerReport> {
    const root = gameRoot(game);
    const known = convertedCareers(game).filter((id) => stagedScripts(game, id) !== null || installs[id] !== undefined);
    const thug2 = readThug2(root);
    const hosts = readHosts();
    const report: Record<string, CareerReport> = {};
    for (const id of careers.length ? careers : known) {
        const folder = stagedScripts(game, id) ?? installs[id]?.find((f) => fs.existsSync(f));
        if (folder === undefined) exitWith(`career_resolution.ts: no scripts folder for ${id}`);
        report[id] = auditCareer(root, id, folder, thug2, hosts, game);
    }
    return report;
}

// A game's folder its files are read from: the folder itself, packed or unpacked (an unpack keeps every .qb beside its
// .ts and leaves each soft-deleted archive's list in Data\\pre, which prx.entries reads: core archive_files).
export function gameRoot(game: string): string {
    return game;
}

// (round T1FLAGS2) The data overlay's folder: the game's own - unpacking leaves every .qb where it is (unpack_game.ts) -,
// else its thug2-decomp-backup's (an older unpacking moved the overlay's .qb there). Read from the backup alone, an
// unpacked workspace had no careers: the audit checked none and passed.
export function overlayFolder(game: string, root: string = gameRoot(game)): string {
    const own = fs.existsSync(path.join(game, "thug2-decomp-data", "scripts", "game", "levels.qb"));
    return path.join(own ? game : root, "thug2-decomp-data");
}

// The careers a game's converters made (thug2-decomp-<id>\careers) and the overlay holds.
export function convertedCareers(game: string): string[] {
    const root = fs.existsSync(path.join(game, "thug2-decomp-data", "scripts", "game", "levels.qb"))
        ? game
        : gameRoot(game);
    if (!fs.existsSync(path.join(root, "thug2-decomp-data", "scripts", "game", "levels.qb"))) return [];
    // (the .json in the game itself: unpacking moves only the .qb)
    return fs
        .readdirSync(game)
        .filter(
            (f) => f.startsWith("thug2-decomp-") && fs.existsSync(path.join(game, f, "careers", `${f.slice(13)}.json`)),
        )
        .map((f) => f.slice("thug2-decomp-".length))
        .sort();
}

export function main(argv: string[] = process.argv.slice(2)): number {
    const { values } = parseCli(
        "career_resolution.ts --game <folder> [--thps3 <THPS3>] [--thps4 <THPS4>] [--career <id>]... [--json] [--check]",
        {
            args: argv,
            options: {
                game: { type: "string" },
                thps3: { type: "string", default: "C:/Games/THPS3" },
                thps4: { type: "string", default: "C:/Games/THPS4" },
                career: { type: "string", multiple: true },
                json: { type: "boolean", default: false },
                check: { type: "boolean", default: false },
            },
        },
    );
    if (values.game === undefined) exitWith("career_resolution.ts: --game is required");
    const installs: Record<string, string[]> = {
        thps3: [installPath(values.thps3, "Data", "Scripts")],
        thps4: [installPath(values.thps4, "Game", "data", "scripts"), installPath(values.thps4, "data", "scripts")],
    };
    const report = auditGame(values.game, values.career ?? [], installs);
    const unlisted = Object.values(report).reduce(
        (a, r) => a + r.rows.filter((x) => !x.alike && x.host === null).length,
        0,
    );
    const problems = Object.values(report).reduce((a, r) => a + r.problems.length, 0);
    if (values.json) print(JSON.stringify(report, null, 2));
    else {
        for (const [id, { levels, rows, problems: wrong }] of Object.entries(report)) {
            print(`== ${id} (career levels: ${levels.join(" ")})`);
            for (const r of rows.filter((x) => !x.alike))
                print(
                    `${r.host === null ? (r.none || r.noSource ? "none " : "THUG2") : "host "} ${r.kind} ${r.file} ${r.name} (${r.callers.length} callers: ${r.callers.slice(0, 2).join(", ")}${r.callers.length > 2 ? " ..." : ""})`,
                );
            for (const p of wrong) print(`value: ${p}`);
            const count = (k: string, alike: boolean, host: boolean): number =>
                rows.filter((r) => r.kind === k && r.alike === alike && (r.host !== null) === host).length;
            print(
                `${id}: resolved to THUG2's where the source defines the name - scripts ${count("script", false, false)} different + ${count("script", true, false)} alike, globals ${count("global", false, false)} different + ${count("global", true, false)} alike; host entries: scripts ${rows.filter((r) => r.kind === "script" && r.host !== null).length}, globals ${rows.filter((r) => r.kind === "global" && r.host !== null).length}; value problems ${wrong.length}`,
            );
        }
    }
    if (values.check && (unlisted || problems)) {
        print(
            `career_resolution.ts: ${unlisted} names resolve to THUG2's own different definition with no host entry; ${problems} engine values differ in meaning`,
        );
        return 1;
    }
    return 0;
}

if (isMain(import.meta.url)) await runMain(() => main());
