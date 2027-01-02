// NOT ORIGINAL - (round LUGE) career_resolution.ts's rule on made-up definitions (no game data).

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import {
    addLevelsCode,
    type CareerCode,
    CLASSIC_RUN_START,
    careerEntries,
    careerFlowHosts,
    casLayer,
    changedGlobals,
    checkEnums,
    emptyCode,
    emptyDefinitions,
    engineGlobalRoots,
    engineRoots,
    HostList,
    hostScreens,
    isCompositeStructure,
    isEventTable,
    lostCareerSteps,
    portedLevelNames,
    readEngineScripts,
    readHosts,
    readSource,
    scriptKey,
    skaterLayer,
    sourceWeights,
    thug2Resolved,
} from "./career_resolution.ts";

const n = (s: string): Tok => new Tok(0x16, Buffer.from(Uint32Array.of(checksum(s)).buffer), 0);
const op = (t: number): Tok => new Tok(t, Buffer.alloc(0), 0);

test("(TWIN11) a global the source's code changes is its game's state: never alike THUG2's of the same value", () => {
    // Car_CheckForSkater01: `Change Car_CheckForSkater_Pause=(Car_CheckForSkater_Pause + 1)`, then
    // `Change Other={a=1}` (a structure's key isn't changed) and a statement that isn't a Change
    const body = [
        op(0x01),
        n("Change"),
        n("Car_CheckForSkater_Pause"),
        op(0x07),
        op(0x0e),
        n("Car_CheckForSkater_Pause"),
        op(0x0f),
        op(0x01),
        n("Change"),
        n("Other"),
        op(0x07),
        op(0x03),
        n("a"),
        op(0x07),
        op(0x04),
        op(0x01),
        n("Wait"),
        n("NotChanged"),
        op(0x07),
    ];
    assert.deepEqual(
        [...changedGlobals(body)].sort(),
        [checksum("Car_CheckForSkater_Pause"), checksum("Other")].sort(),
    );
    const source = emptyDefinitions();
    const thug2 = emptyDefinitions();
    for (const g of ["Car_CheckForSkater_Pause", "Constant"]) {
        source.globals.set(checksum(g), "1");
        thug2.globals.set(checksum(g), "1");
        source.names.set(checksum(g), g);
    }
    source.scripts.set(checksum("Car_CheckForSkater01"), "car");
    source.bodies.set(checksum("Car_CheckForSkater01"), body);
    const code: CareerCode = {
        bodies: new Map([["nj.qb", new Map([[checksum("caller"), [n("Car_CheckForSkater01"), n("Constant")]]])]]),
        scripts: new Set([checksum("caller")]),
        globals: new Set(),
        names: new Map(),
    };
    const rows = thug2Resolved(code, source, thug2, new Map());
    const row = (name: string) => rows.find((r) => r.name === name);
    assert.equal(row("Car_CheckForSkater_Pause")?.alike, false); // (reached through the script's body)
    assert.equal(row("Constant")?.alike, true);
});

test("a name the career doesn't define resolves to THUG2's; its own, its layer's and the source-only ones don't count", () => {
    const source = emptyDefinitions();
    const thug2 = emptyDefinitions();
    for (const [name, shape] of [
        ["GetSkaterState", "a"],
        ["Vehicle_Start", "b"],
        ["create_panel_message", "c"],
        ["WaitAnimFinished", "same"],
        ["SourceOnly", "x"],
    ] as const) {
        source.scripts.set(checksum(name), shape);
        source.names.set(checksum(name), name);
        source.files.set(checksum(name), "file.qb");
    }
    for (const [name, shape] of [
        ["GetSkaterState", "a2"],
        ["Vehicle_Start", "b2"],
        ["create_panel_message", "c2"],
        ["WaitAnimFinished", "same"],
    ] as const)
        thug2.scripts.set(checksum(name), shape);
    source.globals.set(checksum("spraycan_details"), "{THPS4}");
    thug2.globals.set(checksum("spraycan_details"), "{THUG2}");
    source.names.set(checksum("spraycan_details"), "spraycan_details");
    const code: CareerCode = {
        bodies: new Map([
            [
                "lon_career.qb",
                new Map([
                    [
                        checksum("caller"),
                        [
                            n("GetSkaterState"),
                            n("Vehicle_Start"),
                            n("create_panel_message"),
                            n("WaitAnimFinished"),
                            n("SourceOnly"),
                            n("spraycan_details"),
                        ],
                    ],
                ]),
            ],
        ]),
        // (GetSkaterState: installed by the career's skater layer)
        scripts: new Set([checksum("caller"), checksum("GetSkaterState")]),
        globals: new Set(),
        names: new Map([[checksum("caller"), "caller"]]),
    };
    const rows = thug2Resolved(code, source, thug2, new Map([["create_panel_message", "a reason"]]));
    assert.deepEqual(
        rows.map((r) => [r.name, r.kind, r.alike, r.host]),
        [
            ["spraycan_details", "global", false, null],
            ["create_panel_message", "script", false, "a reason"],
            ["Vehicle_Start", "script", false, null],
            ["WaitAnimFinished", "script", true, null],
        ],
    );
    assert.deepEqual(rows[2]!.callers, ["lon_career.qb:caller"]);
});

test("(round SRCDEFS) the source's definitions are followed: a callee of a source script the career reaches counts", () => {
    const source = emptyDefinitions();
    const thug2 = emptyDefinitions();
    for (const [name, shape] of [
        ["Car_Generic01", "car"],
        ["Car_Sound_Stop01", "stop"],
    ] as const) {
        source.scripts.set(checksum(name), shape);
        source.names.set(checksum(name), name);
        source.files.set(checksum(name), "sk4_scripts.qb");
        thug2.scripts.set(checksum(name), `${shape}2`);
    }
    // (the source's Car_Generic01 calls Car_Sound_Stop01; THUG2's doesn't)
    source.bodies.set(checksum("Car_Generic01"), [n("Car_Sound_Stop01")]);
    thug2.bodies.set(checksum("Car_Generic01"), []);
    const code: CareerCode = {
        bodies: new Map([["lon.qb", new Map([[checksum("node_script"), [n("Car_Generic01")]]])]]),
        scripts: new Set([checksum("node_script")]),
        globals: new Set(),
        names: new Map([[checksum("node_script"), "node_script"]]),
    };
    const rows = thug2Resolved(code, source, thug2, new HostList([]));
    assert.deepEqual(
        rows.map((r) => [r.name, r.callers]),
        [
            ["Car_Generic01", ["lon.qb:node_script"]],
            ["Car_Sound_Stop01", ["source:Car_Generic01"]],
        ],
    );
    // (a host isn't followed: its source body's callees aren't the career's)
    const hosts = new HostList([{ name: "Car_Generic01", reason: "r", engine: "e" }]);
    assert.deepEqual(
        thug2Resolved(code, source, thug2, hosts).map((r) => [r.name, r.host]),
        [["Car_Generic01", "r"]],
    );
    // (round TWIN6: a host that follows THUG2's - its THUG2 body's callees are the career's, resolved by the rule)
    thug2.bodies.set(checksum("Car_Generic01"), [n("Car_Sound_Stop01")]);
    const follow = new HostList([{ name: "Car_Generic01", follow: "thug2", reason: "r", engine: "e" }]);
    assert.deepEqual(
        thug2Resolved(code, source, thug2, follow).map((r) => [r.name, r.host, r.callers]),
        [
            ["Car_Generic01", "r", ["lon.qb:node_script"]],
            ["Car_Sound_Stop01", null, ["thug2:Car_Generic01"]],
        ],
    );
    // (a follow needs a name entry)
    assert.throws(() => new HostList([{ prefix: "Car_", follow: "thug2", reason: "r", engine: "e" }]));
});

test("(round SRCDEFS) a host family keeps its names THUG2's, and checkEnums compares a mask's bits by name", () => {
    const hosts = new HostList([{ prefix: "CANCEL_", reason: "masks", engine: "gap_entry.h", check: "flags" }]);
    assert.equal(hosts.get("CANCEL_GROUND"), "masks");
    // (a prefix as written: a lower-case name of the same start is something else)
    assert.equal(hosts.get("cancel_first_anim_or_rot"), undefined);
    assert.equal(hosts.get("PURE_AIR"), undefined);
    // (a file entry: every name the source defines in it)
    const files = new HostList([{ file: "gameflow.qb", reason: "flow", engine: "e" }]);
    assert.equal(files.get("StandardGameFlowBody", "GameFlow.qb"), "flow");
    assert.equal(files.get("StandardGameFlowBody", "goal_utilities.qb"), undefined);
    assert.throws(() => new HostList([{ name: "a", file: "b.qb", reason: "r", engine: "e" }]));
    const source = emptyDefinitions();
    const thug2 = emptyDefinitions();
    const set = (d: typeof source, name: string, v: number): void => {
        d.globals.set(checksum(name), String(v));
        d.values.set(checksum(name), v);
        d.names.set(checksum(name), name);
    };
    // (THUG2 put a bit of its own between the source's two: the same names, other numbers)
    set(source, "CANCEL_GROUND", 1);
    set(source, "CANCEL_AIR", 2);
    set(source, "CANCEL_ALL", 3);
    set(thug2, "CANCEL_GROUND", 1);
    set(thug2, "CANCEL_WALL", 2);
    set(thug2, "CANCEL_AIR", 4);
    set(thug2, "CANCEL_ALL", 7);
    const code: CareerCode = {
        bodies: new Map([["lon.qb", new Map([[checksum("s"), [n("CANCEL_ALL")]]])]]),
        scripts: new Set([checksum("s")]),
        globals: new Set(),
        names: new Map(),
    };
    const rows = thug2Resolved(code, source, thug2, hosts);
    assert.deepEqual(checkEnums(rows, code, source, thug2, hosts), []);
    set(thug2, "CANCEL_ALL", 5); // (GROUND | AIR by THUG2's bits: the same meaning)
    assert.deepEqual(checkEnums(rows, code, source, thug2, hosts), []);
    // (a THUG2 mask lacking a bit the source's sets means something else)
    set(thug2, "CANCEL_ALL", 1);
    assert.equal(checkEnums(rows, code, source, thug2, hosts).length, 1);
});

test("(round SRCDEFS) the host list loads and names a reason and a call site for each entry", () => {
    const hosts = readHosts();
    assert.ok(hosts.entries.length > 0);
    for (const h of hosts.entries) assert.ok(h.reason && h.engine);
});

test("(round T1BEGIN) the Create-a-Skater layer: the structured globals its roots reach, held back as a set entry", () => {
    const source = emptyDefinitions();
    const put = (name: string, value: Struct | Struct[] | number): void => {
        source.values.set(checksum(name), value);
        source.globals.set(checksum(name), name);
        source.names.set(checksum(name), name);
    };
    const part = (p: string): Struct => new Struct([[new Name(checksum("part")), new Name(checksum(p))]]);
    put("master_editable_list", [part("deck_graphic"), part("ped_m_head")]);
    put("deck_graphic", [new Struct([[new Name(checksum("Flag")), new Name(checksum("BOARDS_UNLOCKED_ZERO"))]])]);
    put("ped_m_head", [new Struct()]);
    put("BOARDS_UNLOCKED_ZERO", 12); // (a flag number: the game's flag table, not the layer's)
    put("CHAPTER_GOALS", [new Struct()]); // (reached by no root)
    const layer = casLayer(source);
    assert.deepEqual([...layer].map((k) => source.names.get(k)).sort(), [
        "deck_graphic",
        "master_editable_list",
        "ped_m_head",
    ]);
    const hosts = new HostList([{ set: "create_a_skater", reason: "cas", engine: "e" }]).forSource(source);
    assert.equal(hosts.get("deck_graphic"), "cas");
    assert.equal(hosts.get("Deck_Graphic"), "cas");
    assert.equal(hosts.get("BOARDS_UNLOCKED_ZERO"), undefined);
    assert.equal(hosts.get("CHAPTER_GOALS"), undefined);
    assert.throws(() => new HostList([{ set: "nonesuch" as "create_a_skater", reason: "r", engine: "e" }]));
});

test("(round HIDEGOAL) a script that works on a host's screen: THUG2's runs - the elements only the host's source form makes", () => {
    const source = emptyDefinitions();
    const thug2 = emptyDefinitions();
    const name = (d: typeof source, s: string): void => void d.names.set(checksum(s), s);
    for (const s of ["id", "vmenu_id", "alpha", "cash_text", "goal_points_text", "own_menu", "made_menu"])
        name(source, s);
    const def = (d: typeof source, s: string, body: Tok[], file = "goal_utilities.qb"): void => {
        d.scripts.set(checksum(s), `${s} ${body.length}`);
        d.bodies.set(checksum(s), body);
        d.files.set(checksum(s), file);
        name(d, s);
    };
    // `DoScreenElementMorph {id=<e> alpha=0}` / `<command> id=<e>` / `if ScreenElementExists id=<e>`
    const morph = (e: string): Tok[] => [
        n("DoScreenElementMorph"),
        op(0x03),
        n("id"),
        op(0x07),
        n(e),
        op(0x04),
        op(0x01),
    ];
    const make = (e: string, key = "id"): Tok[] => [n("CreateScreenElement"), n(key), op(0x07), n(e), op(0x01)];
    const guard = (e: string): Tok[] => [op(0x47), n("ScreenElementExists"), n("id"), op(0x07), n(e), op(0x01)];
    // the source's HUD maker (a host's file: panelstuff.qb) makes cash_text and goal_points_text; THUG2's makes only the
    // goal points
    def(source, "create_panel_stuff", [...make("cash_text"), ...make("goal_points_text")], "panelstuff.qb");
    def(thug2, "create_panel_stuff", make("goal_points_text"), "panelstuff.qb");
    // a menu a non-host source script makes (handed on as vmenu_id=): on screen with that script
    def(source, "make_own_menu", make("own_menu", "vmenu_id"), "menus.qb");
    // a menu only a host makes in the source, which THUG2's script makes too
    def(source, "create_pause_menu", make("made_menu"), "gamemenu.qb");
    def(thug2, "made_menu_maker", make("made_menu"), "gamemenu.qb");
    def(source, "GoalManager_HideGoalPoints", [...morph("cash_text"), ...morph("goal_points_text")]);
    def(thug2, "GoalManager_HideGoalPoints", morph("goal_points_text"));
    def(source, "guarded_hide", [...guard("cash_text"), ...morph("cash_text")]);
    def(thug2, "guarded_hide", []);
    def(source, "source_only_hide", morph("cash_text")); // (no THUG2 form to keep)
    def(source, "own_menu_morph", morph("own_menu"));
    def(thug2, "own_menu_morph", []);
    def(source, "made_menu_morph", morph("made_menu"));
    def(thug2, "made_menu_morph", []);
    const list = new HostList([
        { file: "panelstuff.qb", reason: "hud", engine: "e" },
        { name: "create_pause_menu", reason: "pause", engine: "e" },
        { set: "host_screens", reason: "screens", engine: "e" },
    ]);
    const isHost = (s: string, file?: string): boolean => list.get(s, file) !== undefined;
    assert.deepEqual(
        [...hostScreens(source, { thug2, isHost })].map((k) => source.names.get(k)),
        ["GoalManager_HideGoalPoints"],
    );
    const hosts = list.forSource(source, thug2);
    assert.equal(hosts.get("goalmanager_hidegoalpoints"), "screens");
    assert.equal(hosts.get("guarded_hide"), undefined);
    assert.equal(hosts.get("source_only_hide"), undefined);
    // (without THUG2's definitions the set is empty)
    assert.equal(list.forSource(source).get("GoalManager_HideGoalPoints"), undefined);
});

test("(round CAREERRUN) the skater select a career's menu opens stays THUG2's, up to the shop's menu", () => {
    const source = emptyDefinitions();
    const thug2 = emptyDefinitions();
    const def = (d: ReturnType<typeof emptyDefinitions>, name: string, body: Tok[], file: string): void => {
        d.scripts.set(checksum(name), name);
        d.names.set(checksum(name), name);
        d.bodies.set(checksum(name), body);
        d.files.set(checksum(name), file);
    };
    const shop = "skateshop.qb";
    const menu = [n("CreateScreenElement"), n("type"), op(0x07), n("HMenu"), op(0x01)];
    def(thug2, "launch_select_skater_menu", [n("create_select_skater_menu"), op(0x01)], shop);
    def(thug2, "create_select_skater_menu", [...menu, n("some_helper"), op(0x01), n("launch_ss_menu"), op(0x01)], shop);
    def(thug2, "some_helper", [n("Printf"), op(0x01)], shop);
    def(thug2, "launch_ss_menu", [n("create_ss_menu"), op(0x01)], shop);
    def(thug2, "create_ss_menu", menu, shop);
    const list = new HostList([{ set: "career_screens", reason: "career", engine: "e" }]);
    const hosts = list.forSource(source, thug2);
    for (const s of ["launch_select_skater_menu", "create_select_skater_menu", "launch_ss_menu"])
        assert.equal(hosts.get(s), "career", s);
    // (a helper is no screen; the shop's own menu is past a career's)
    for (const s of ["some_helper", "create_ss_menu"]) assert.equal(hosts.get(s), undefined, s);
});

test("(round CAREERRUN) a career's step in a script its layer replaces is reported, unless listed", () => {
    const overlay = emptyDefinitions();
    for (const name of ["with_call", "with_test", "plain", "ported_career_go", "ported_career_up"])
        overlay.names.set(checksum(name), name);
    overlay.bodies.set(checksum("with_call"), [n("ported_career_go"), op(0x01)]);
    overlay.bodies.set(checksum("with_test"), [op(0x47), n("ported_career_up"), op(0x07), op(0x01)]);
    overlay.bodies.set(checksum("plain"), [n("plain"), op(0x01)]);
    const layers = new Map([["a", new Set(["with_call", "with_test", "plain"].map(checksum))]]);
    assert.deepEqual(lostCareerSteps(layers, overlay, []), [
        "a: with_call (?) - ported_career_go",
        "a: with_test (?) - ported_career_up",
    ]);
    assert.deepEqual(
        lostCareerSteps(layers, overlay, [{ career: "a", name: "With_Test", steps: ["ported_career_up"] }]),
        ["a: with_call (?) - ported_career_go"],
    );
});

test("(round SRCDEFS2) the scripts the engine starts by name are roots: a differing one and a source-only one are rows", () => {
    const source = emptyDefinitions();
    const thug2 = emptyDefinitions();
    for (const [name, shape] of [
        ["goal_race_next_waypoint", "t1"],
        ["goal_horse_next_spot", "horse"],
        ["horse_helper", "helper"],
        ["net_lobby_thing", "lobby"],
        ["goal_tour_next_spot", "tour"],
    ] as const) {
        source.scripts.set(checksum(name), shape);
        source.names.set(checksum(name), name);
        source.files.set(checksum(name), "goal.qb");
    }
    thug2.scripts.set(checksum("goal_race_next_waypoint"), "t2");
    thug2.scripts.set(checksum("net_lobby_thing"), "lobby2");
    // (the source's horse script calls a source-only helper: followed, the translator brings it)
    source.bodies.set(checksum("goal_horse_next_spot"), [n("horse_helper")]);
    const code: CareerCode = {
        bodies: new Map(),
        // (the career defines the tour one under its prefix: hook_script runs that)
        scripts: new Set([checksum("thug1_goal_tour_next_spot")]),
        globals: new Set(),
        names: new Map(),
    };
    const hosts = new HostList([{ site: "game/online/", reason: "net", engine: "e" }]);
    const roots = engineRoots(
        [
            { name: "goal_race_next_waypoint", hook: true, sites: ["game/goals/goal_net_types.cpp"] },
            { name: "goal_horse_next_spot", hook: true, sites: ["game/goals/goal_run.cpp"] },
            { name: "goal_tour_next_spot", hook: true, sites: ["game/goals/goal_run.cpp"] },
            { name: "net_lobby_thing", sites: ["game/online/rooms.cpp"] },
        ],
        hosts,
        code,
        "thug1_",
    );
    assert.deepEqual(
        roots.map((r) => r.name),
        ["goal_race_next_waypoint", "goal_horse_next_spot"],
    );
    const rows = thug2Resolved(code, source, thug2, hosts, roots);
    assert.deepEqual(
        rows.map((r) => [r.name, r.alike, r.none ?? false, r.callers]),
        [
            ["goal_horse_next_spot", false, true, ["engine:game/goals/goal_run.cpp"]],
            ["goal_race_next_waypoint", false, false, ["engine:game/goals/goal_net_types.cpp"]],
        ],
    );
    assert.equal(scriptKey("#681bc776"), checksum("goal_horse_next_spot"));
});

test("(round SRCDEFS2) the engine's list loads: hook_script's names among it, every entry with a call site", () => {
    const list = readEngineScripts();
    assert.ok(list.length > 0);
    for (const e of list) assert.ok(e.sites.length > 0);
    const horse = list.find((e) => e.name === "goal_horse_next_spot");
    assert.ok(horse?.hook);
});

test("a career's story data names entry points of its levels: the new story's start, cinematics, after_cas, cas_spawns", () => {
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), "entries-"));
    try {
        fs.mkdirSync(path.join(staging, "careers"));
        fs.writeFileSync(
            path.join(staging, "careers", "x.json"),
            JSON.stringify({
                levels: [{ level: "NJ", load_script: "Load_nj", goals_script: "nj_goals" }],
                story: {
                    new_story: {
                        start: "Load_bed",
                        after_cas: "show_intro_2",
                        cas_spawns: ["set_cas_cam"],
                        cinematics: [
                            { load_script: "Load_bed", script: "bed_cinematic" },
                            { load_script: "Load_nj", script: "nj_cinematic" },
                        ],
                        levels: [{ level: "bed", load_script: "Load_bed", goals_script: "bed_goals" }],
                    },
                },
            }),
        );
        const entries = careerEntries(staging, "x");
        const names = (level: string): number[] => (entries.get(level) ?? []).sort();
        assert.deepEqual(
            names("bed"),
            ["bed_goals", "Load_bed", "bed_cinematic", "show_intro_2", "set_cas_cam"].map(checksum).sort(),
        );
        assert.deepEqual(names("nj"), ["nj_goals", "Load_nj", "nj_cinematic"].map(checksum).sort());
    } finally {
        fs.rmSync(staging, { recursive: true, force: true });
    }
});

test("(round T1SHOPAI) the skater layer: every script and global of the source's skater files, held back as a set entry", () => {
    const source = emptyDefinitions();
    const put = (name: string, file: string, script: boolean): void => {
        const k = checksum(name);
        if (script) source.scripts.set(k, name);
        else source.globals.set(k, name);
        source.files.set(k, file);
        source.names.set(k, name);
    };
    put("OnGroundAI", "tricks.qb", true);
    put("GroundTricks", "groundtricks.qb", false);
    put("StandState", "walking_control.qb", true);
    put("SkateShopAI", "skateshop.qb", true);
    const layer = skaterLayer(source);
    assert.deepEqual([...layer].map((k) => source.names.get(k)).sort(), ["GroundTricks", "OnGroundAI", "StandState"]);
    const hosts = new HostList([{ set: "skater_layer", reason: "skater", engine: "e" }]).forSource(source);
    assert.equal(hosts.get("OnGroundAI"), "skater");
    assert.equal(hosts.get("SkateShopAI"), undefined);
    assert.ok(readHosts().entries.some((h) => h.set === "skater_layer"));
});

test("(round T1SHOPAI) a source game's scripts are read in its own format: THUG1's randoms carry weights", () => {
    assert.equal(sourceWeights("THUG1"), true);
    assert.equal(sourceWeights("thps4"), false);
    assert.equal(sourceWeights("THPS3"), false);
    assert.throws(() => sourceWeights("THPS2"));
    // a script with a two-way weighted random (THUG1's format): 0x23 name, 0x2F n=2, weights 1 1, two offsets, ...
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "weights-"));
    try {
        const name = (s: string): Buffer =>
            Buffer.concat([Buffer.of(0x16), Buffer.from(Uint32Array.of(checksum(s)).buffer)]);
        const u32 = (v: number): Buffer => Buffer.from(Uint32Array.of(v).buffer);
        const u16 = (v: number): Buffer => Buffer.from(Uint16Array.of(v).buffer);
        // after the random's payload: branch a (name, jump over b), branch b (name), endscript
        const a = Buffer.concat([name("BranchA"), Buffer.of(0x2e), Buffer.from(Int32Array.of(5).buffer)]);
        const b = name("BranchB");
        const random = Buffer.concat([Buffer.of(0x2f), u32(2), u16(1), u16(1), u32(4), u32(a.length)]);
        const code = Buffer.concat([Buffer.of(0x23), name("Weighted"), random, a, b, Buffer.of(0x24, 0x00)]);
        fs.writeFileSync(path.join(dir, "skateshop.qb"), code);
        assert.ok(readSource(dir, true).scripts.has(checksum("Weighted")));
        assert.ok(!readSource(dir, false).scripts.has(checksum("Weighted")));
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("(round T1PAUSE) a converted level's load script and level structure are the career's own, not the source's to bring", () => {
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), "ported-"));
    try {
        fs.writeFileSync(
            path.join(staging, "levels.json"),
            JSON.stringify({
                levels: [
                    { folder: "NJ", level: "nj" },
                    { folder: "CAS_BEDROOM", level: "thug1_cas_bedroom" },
                ],
            }),
        );
        const ported = portedLevelNames(staging);
        assert.deepEqual(ported.scripts, ["Load_nj", "Load_thug1_cas_bedroom"].map(checksum));
        assert.deepEqual(ported.globals, ["Level_nj", "Level_thug1_cas_bedroom"].map(checksum));
        const code = emptyCode();
        addLevelsCode(code, path.join(staging, "levels"), staging, "x");
        // THUG1's Levels.qb defines level_nj / load_nj too (its raw structure: NJ_scripts.qb, NJ.pre): no row - the
        // career's own (the overlay's converted entry); a source structure of a level not converted stays a row
        const source = emptyDefinitions();
        const thug2 = emptyDefinitions();
        for (const name of ["level_nj", "level_zz"]) {
            source.globals.set(checksum(name), "{THUG1}");
            source.names.set(checksum(name), name);
            thug2.globals.set(checksum(name), "{port}");
        }
        source.scripts.set(checksum("load_nj"), "a");
        thug2.scripts.set(checksum("load_nj"), "b");
        code.bodies.set("nj_career.qb", new Map([[checksum("caller"), [n("load_nj"), n("level_nj"), n("level_zz")]]]));
        const rows = thug2Resolved(code, source, thug2, new Map());
        assert.deepEqual(
            rows.map((r) => r.name),
            ["level_zz"],
        );
    } finally {
        fs.rmSync(staging, { recursive: true, force: true });
    }
});

test("an engine-read global both games define is the career's, but not a composite structure (round TWIN7)", () => {
    const comp = (c: string): Struct => new Struct([[new Name(checksum("component")), new Name(checksum(c))]]);
    assert.ok(isCompositeStructure([comp("suspend"), comp("skaterproximity")]));
    assert.ok(!isCompositeStructure([]));
    assert.ok(!isCompositeStructure(new Struct([[new Name(checksum("flush_slerp_factor")), 12]])));
    const source = emptyDefinitions();
    const thug2 = emptyDefinitions();
    for (const [name, v] of [
        ["walk_camera_parameters", new Struct([[new Name(checksum("flush_slerp_factor")), 12]])],
        ["gameobj_composite_structure", [comp("suspend"), comp("skaterproximity")]],
    ] as [string, QbValue][]) {
        source.globals.set(checksum(name), "x.qb");
        source.values.set(checksum(name), v);
        thug2.globals.set(checksum(name), "y.qb");
    }
    const list = [
        { name: "walk_camera_parameters", sites: ["game/rider/walk_camera.cpp"] },
        { name: "gameobj_composite_structure", sites: ["engine/objects/node_objects.cpp"] },
    ];
    const roots = engineGlobalRoots(list, new HostList([]), source, thug2, () => false);
    assert.deepEqual(
        roots.map((r) => r.name),
        ["walk_camera_parameters"],
    );
});

test("(round T3TUT4) thug2Frames: a followed host only THUG2 defines is followed - THPS3's flow steps under its run loop", () => {
    const source = emptyDefinitions();
    const thug2 = emptyDefinitions();
    for (const name of ["GameFlow_Startup", "GameFlow_PlayRun"]) {
        source.scripts.set(checksum(name), `${name}3`);
        source.names.set(checksum(name), name);
        source.files.set(checksum(name), "gameflow.qb");
        thug2.scripts.set(checksum(name), `${name}2`);
    }
    for (const name of ["StandardGameFlow", "StandardGameFlowBody"]) thug2.scripts.set(checksum(name), name);
    thug2.names.set(checksum("StandardGameFlowBody"), "StandardGameFlowBody");
    thug2.bodies.set(checksum("StandardGameFlow"), [n("GameFlow_Startup"), n("StandardGameFlowBody")]);
    thug2.bodies.set(checksum("StandardGameFlowBody"), [n("GameFlow_PlayRun")]);
    // (THPS3 has a StandardGameFlow of its own, no StandardGameFlowBody)
    source.scripts.set(checksum("StandardGameFlow"), "flow3");
    source.names.set(checksum("StandardGameFlow"), "StandardGameFlow");
    const hosts = new HostList(
        ["StandardGameFlow", "StandardGameFlowBody"].map((name) => ({
            name,
            follow: "thug2" as const,
            reason: "r",
            engine: "e",
        })),
    );
    const roots = [
        { name: "StandardGameFlow", key: checksum("StandardGameFlow"), sites: ["game/skate/skate_module_skaters.cpp"] },
    ];
    const code: CareerCode = { bodies: new Map(), scripts: new Set(), globals: new Set(), names: new Map() };
    const steps = (frames: boolean): string[] =>
        thug2Resolved(code, source, thug2, hosts, roots, frames)
            .filter((r) => r.host === null)
            .map((r) => r.name);
    assert.deepEqual(steps(false), ["GameFlow_Startup"]);
    assert.deepEqual(steps(true), ["GameFlow_PlayRun", "GameFlow_Startup"]);
});

test("(round T3CEND) careerFlowHosts: a classic career keeps THUG2's step that starts the classic run, the others the source's", () => {
    const source = emptyDefinitions();
    const thug2 = emptyDefinitions();
    for (const name of ["GameFlow_StartRun", "GameFlow_End"]) {
        source.scripts.set(checksum(name), `${name}3`);
        source.names.set(checksum(name), name);
        source.files.set(checksum(name), "gameflow.qb");
        thug2.scripts.set(checksum(name), `${name}2`);
    }
    thug2.scripts.set(checksum("StandardGameFlowBody"), "body");
    thug2.names.set(checksum("StandardGameFlowBody"), "StandardGameFlowBody");
    thug2.bodies.set(checksum("StandardGameFlowBody"), [n("GameFlow_StartRun"), n("GameFlow_End")]);
    thug2.bodies.set(checksum("GameFlow_StartRun"), [n(CLASSIC_RUN_START)]);
    const hosts = new HostList([{ name: "StandardGameFlowBody", follow: "thug2", reason: "r", engine: "e" }]);
    const roots = [{ name: "StandardGameFlowBody", key: checksum("StandardGameFlowBody"), sites: ["x.cpp"] }];
    const code: CareerCode = { bodies: new Map(), scripts: new Set(), globals: new Set(), names: new Map() };
    const brought = (flow: string | undefined): string[] =>
        thug2Resolved(code, source, thug2, careerFlowHosts(hosts, thug2, flow), roots, true)
            .filter((r) => r.host === null)
            .map((r) => r.name);
    assert.deepEqual(brought("classic"), ["GameFlow_End"]);
    assert.deepEqual(brought("career"), ["GameFlow_End", "GameFlow_StartRun"]);
});

test("(round TWINTH11) an event table THUG2's object builder puts on the career's objects that the source hasn't is a row: none", () => {
    const source = emptyDefinitions();
    const thug2 = emptyDefinitions();
    const key = (s: string): Name => new Name(checksum(s));
    const handlers: QbValue = [
        new Struct([
            [null, key("event")],
            [key("ex"), key("FootstepWalkSoundEffect")],
            [key("scr"), key("HandlePedFootstep")],
        ]),
    ];
    const clips: QbValue = new Struct([
        [
            key("Ped_M_Walk1"),
            [
                new Struct([
                    [key("time"), 0.1],
                    [key("event"), key("FootstepWalkSoundEffect")],
                ]),
            ],
        ],
    ]);
    assert.equal(isEventTable(handlers), true);
    assert.equal(isEventTable(clips), true);
    assert.equal(isEventTable(new Struct([[key("x"), 1]])), false);
    assert.equal(isEventTable([]), false);
    const script = (name: string, body: Tok[]): void => {
        thug2.scripts.set(checksum(name), name);
        thug2.names.set(checksum(name), name);
        thug2.bodies.set(checksum(name), body);
    };
    const global = (name: string, v: QbValue): void => {
        thug2.globals.set(checksum(name), name);
        thug2.names.set(checksum(name), name);
        thug2.values.set(checksum(name), v);
    };
    // ped_init_model (the engine's, followed) builds the model and runs set_ped_anim_handlers, which installs THUG2's
    // handler table; a level select it names (`LevelIs load_x`) and a component (`component=skitch`) run nothing
    script("ped_init_model", [n("Obj_InitModel"), n("set_ped_anim_handlers"), n("LevelIs"), n("load_x")]);
    script("set_ped_anim_handlers", [n("ResetEventHandlersFromTable"), n("PedHandlers")]);
    script("ped_add_components", [n("CreateComponentFromStructure"), n("component"), op(0x07), n("skitch")]);
    script("load_x", [n("LevelTable")]);
    script("skitch", [n("SkitchTable")]);
    global("PedHandlers", handlers);
    global("LevelTable", clips);
    global("SkitchTable", handlers);
    global("NotATable", new Struct([[key("x"), 1]]));
    const hosts = new HostList([
        { name: "ped_init_model", follow: "thug2", reason: "r", engine: "e" },
        { name: "ped_add_components", follow: "thug2", reason: "r", engine: "e" },
    ]);
    const engine = ["ped_init_model", "ped_add_components"].map((s) => ({
        key: checksum(s),
        name: s,
        sites: ["x.cpp"],
    }));
    const rows = thug2Resolved(emptyCode(), source, thug2, hosts, engine, true);
    assert.deepEqual(
        rows.map((r) => [r.name, r.noSource, r.callers]),
        [["PedHandlers", true, ["thug2:set_ped_anim_handlers"]]],
    );
    // (the source's own handlers script: its definition is the career's - a row of its own, no table of THUG2's)
    source.scripts.set(checksum("set_ped_anim_handlers"), "theirs");
    assert.deepEqual(
        thug2Resolved(emptyCode(), source, thug2, hosts, engine, true).map((r) => [r.name, r.noSource]),
        [["set_ped_anim_handlers", undefined]],
    );
});
