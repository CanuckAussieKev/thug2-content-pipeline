// NOT ORIGINAL - (round SRCDEFS) career_definitions.ts's pieces on made-up data (no game data).

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { nameTok, Source, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import {
    _test,
    bodiesOf,
    globalsGlobal,
    injectedOnly,
    layerGlobal,
    levelLoadRenames,
    levelOwnRowsOf,
    physicsStructure,
    renameNames,
    type SourceDefinitionsInput,
    sourceName,
    stagedCareerCode,
    stepResetNs,
    stepResets,
} from "./career_definitions.ts";
import { emptyDefinitions, HostList, type Row, thug2Resolved } from "./career_resolution.ts";

test("the career's source layer names", () => {
    assert.equal(layerGlobal("thps4"), "thps4_source_layer");
    assert.equal(globalsGlobal("thug1"), "thug1_source_globals");
    assert.equal(sourceName("thps4", "TurnOnSpecialItem"), "thps4_src_TurnOnSpecialItem");
});

test("a special item set the trick set made already isn't made again", () => {
    const made = "script anims_SprayCan {\n    a\n}\nscript load_thps4_special_items {\n    anims_SprayCan\n}\n";
    const items = {
        load: "load_thps4_src_special_items",
        ns: "script anims_SprayCan {\n    a\n}\nscript anims_Flag {\n    b\n}\nscript load_thps4_src_special_items {\n    anims_SprayCan\n    anims_Flag\n}\n",
        items: [],
        unconverted: [],
        port: undefined as never,
    };
    assert.equal(
        _test.withoutMade(items, made),
        "script anims_Flag {\n    b\n}\nscript load_thps4_src_special_items {\n    anims_SprayCan\n    anims_Flag\n}\n",
    );
});

test("translated scripts read back as bodies by their names", () => {
    // (`script <name> <call> endscript`: 0x23, the name, a newline 0x01, the call, 0x01, 0x24)
    const name = (s: string): Buffer =>
        Buffer.concat([Buffer.from([0x16]), Buffer.from(Uint32Array.of(checksum(s)).buffer)]);
    const code = Buffer.concat([
        Buffer.from([0x23]),
        name("a"),
        Buffer.from([0x01]),
        name("b"),
        Buffer.from([0x01, 0x24]),
    ]);
    const bodies = bodiesOf(new Map([[checksum("a"), code]]));
    assert.deepEqual(
        bodies
            .get(checksum("a"))
            ?.filter((t) => t.t === 0x16)
            .map((t) => t.p.readUInt32LE(0)),
        [checksum("b")],
    );
});

test("(round T1SHOPAI) a source level's load script is the ported level's in the brought scripts", () => {
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), "loads-"));
    try {
        fs.writeFileSync(
            path.join(staging, "levels.json"),
            JSON.stringify({
                levels: [
                    { folder: "CAS_BEDROOM", level: "thug1_cas_bedroom" },
                    { folder: "NJ", level: "nj" },
                ],
            }),
        );
        const names = new Map<number, string>();
        const globals = new Map<number, QbValue>();
        const level = (key: string, folder: string, load: string): void => {
            names.set(checksum(load), load);
            globals.set(
                checksum(key),
                new Struct([
                    [new Name(checksum("level")), folder],
                    [new Name(checksum("load_script")), new Name(checksum(load))],
                ]),
            );
        };
        level("level_cas", "CAS_BEDROOM", "load_cas");
        level("level_nj", "NJ", "load_nj"); // (the same name: not listed)
        level("level_skateshop", "Skateshop", "load_skateshop"); // (not ported: not listed)
        assert.deepEqual(levelLoadRenames(globals, names, staging), { load_cas: "Load_thug1_cas_bedroom" });
    } finally {
        fs.rmSync(staging, { recursive: true, force: true });
    }
});

test("(round T1SHOPAI) renameNames renames every mention of a name in a source's scripts, a condition's too, not a key", () => {
    const source = new Source(Buffer.from([0]), "x");
    const eq = new Tok(0x07, Buffer.alloc(0), 2);
    source.scripts.set(checksum("s"), [nameTok(checksum("LevelIs"), 0), nameTok(checksum("load_cas"), 1)]);
    source.scripts.set(checksum("t"), [nameTok(checksum("load_cas"), 0), eq, nameTok(checksum("load_cas"), 3)]);
    renameNames(source, new Map([[checksum("load_cas"), checksum("Load_bed")]]));
    assert.deepEqual(
        source.scripts.get(checksum("s"))!.map((t) => t.name()),
        [checksum("LevelIs"), checksum("Load_bed")],
    );
    assert.deepEqual(
        source.scripts.get(checksum("t"))!.map((t) => (t.t === 0x16 ? t.name() : null)),
        [checksum("load_cas"), null, checksum("Load_bed")],
    );
});

test("a physics.qb structure the source brings: THUG2's members with the source's on top (round T1PHYS)", () => {
    const k = (n: string): Name => new Name(checksum(n));
    const walk = checksum("walk_parameters");
    const source = emptyDefinitions();
    const thug2 = emptyDefinitions();
    const theirs = new Struct([
        [k("decel_factor"), 13.5],
        [k("wall_rotate_factor"), 0.3],
    ]);
    thug2.values.set(walk, theirs);
    thug2.files.set(walk, "scripts\\game\\skater\\physics.qb");
    source.files.set(walk, "physics.qb");
    const own = new Struct([[k("decel_factor"), 4.5]]);
    const merged = physicsStructure(walk, own, source, thug2) as Struct;
    assert.deepEqual(
        merged.entries.map(([key, v]) => [key?.value, v]),
        [
            [checksum("wall_rotate_factor"), 0.3],
            [checksum("decel_factor"), 4.5],
        ],
    );
    // (another file's structure, or a value that isn't one: as it is)
    source.files.set(walk, "menu.qb");
    assert.equal(physicsStructure(walk, own, source, thug2), own);
    source.files.set(walk, "physics.qb");
    assert.equal(physicsStructure(walk, 5, source, thug2), 5);
});

test("(round T3TUT4) a followed frame step's THUG2 state the source's step can't set: its top-level changes of globals the source never names", () => {
    const n = (x: string) => nameTok(checksum(x), 0);
    const int = (v: number) => {
        const b = Buffer.alloc(4);
        b.writeInt32LE(v);
        return new Tok(0x17, b, 0);
    };
    const op = (t: number) => new Tok(t, Buffer.alloc(t === 0x47 ? 2 : 0), 0);
    // GameFlow_PlayRun: `if IsTrue AlwaysDump { change AlwaysDump=0 }`, `change is_changing_levels=0`, `change known=1`
    const body = [
        op(0x47),
        n("IsTrue"),
        n("AlwaysDump"),
        op(0x01),
        n("change"),
        n("AlwaysDump"),
        op(0x07),
        int(0),
        op(0x01),
        op(0x28),
        op(0x01),
        n("change"),
        n("is_changing_levels"),
        op(0x07),
        int(0),
        op(0x01),
        n("change"),
        n("known"),
        op(0x07),
        int(1),
        op(0x01),
    ];
    const resets = stepResets(body, (k) => k === checksum("known"));
    assert.deepEqual(
        resets.map((r) => r.global),
        [checksum("is_changing_levels")],
    );
    const names = new Map([[checksum("is_changing_levels"), "is_changing_levels"]]);
    assert.equal(
        stepResetNs("x_level_GameFlow_PlayRun", "x_src_GameFlow_PlayRun", resets, names),
        "script x_level_GameFlow_PlayRun {\n    change is_changing_levels=0\n    x_src_GameFlow_PlayRun <...>\n}\n",
    );
});

test("(round FSPAUSE2) a global an injected career script names is the career's code's: resolved by the rule, so the source definitions hold it", () => {
    // THUG1's cheat_reallygivelevels as the pipeline injects it (`thug1_cheat_cheat_reallygivelevels`, career_cheats.ts):
    // PortedCareer_SetFlag flag=LEVEL_UNLOCKED_AU - a global THUG1's and THUG2's scripts both define, differently
    const n = (x: string): Tok => nameTok(checksum(x), 0);
    const source = emptyDefinitions();
    const thug2 = emptyDefinitions();
    source.globals.set(checksum("LEVEL_UNLOCKED_AU"), "1");
    source.names.set(checksum("LEVEL_UNLOCKED_AU"), "LEVEL_UNLOCKED_AU");
    source.files.set(checksum("LEVEL_UNLOCKED_AU"), "levels.qb");
    thug2.globals.set(checksum("LEVEL_UNLOCKED_AU"), "2");
    const cheat = checksum("thug1_cheat_cheat_reallygivelevels");
    const injected = new Map([
        [cheat, [n("PortedCareer_SetFlag"), n("flag"), new Tok(0x07, Buffer.alloc(0), 0), n("LEVEL_UNLOCKED_AU")]],
    ]);
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), "fspause2-"));
    try {
        const input = {
            id: "thug1",
            staging,
            taken: { scripts: [], globals: [] },
            injected,
        } as unknown as SourceDefinitionsInput;
        const code = stagedCareerCode(input);
        assert.ok(code.scripts.has(cheat), "an injected script is the career's own definition");
        const rows = thug2Resolved(code, source, thug2, new HostList([]));
        // (wanted: differing, no host entry - buildSourceDefinitions brings the source's value into the source globals)
        assert.deepEqual(
            rows.filter((r) => !r.alike && r.host === null).map((r) => [r.kind, r.name]),
            [["global", "LEVEL_UNLOCKED_AU"]],
        );
        // (without its injected scripts the career's code never named it: what --check found, the source globals lacked)
        const without = thug2Resolved(
            stagedCareerCode({ ...input, injected: new Map() }),
            source,
            thug2,
            new HostList([]),
        );
        assert.deepEqual(without, []);
        assert.deepEqual(injectedOnly(rows, without), ["global LEVEL_UNLOCKED_AU (the source's)"]);
    } finally {
        fs.rmSync(staging, { recursive: true, force: true });
    }
});

test("(round DROPROWS) the level layer's own rows: every row its levels reach the career's rows don't bring - plain rows too", () => {
    const row = (kind: "script" | "global", name: string): Row => ({
        name,
        kind,
        file: "x.qb",
        alike: false,
        callers: [],
        host: null,
    });
    // (THPS3's free skate reaches Ped_Idle01 and chosen_leave_server, its career neither: before, only frame steps the
    // career didn't bring were the level layer's own, and these two were never translated)
    const level = [
        row("script", "Ped_Idle01"),
        row("script", "chosen_leave_server"),
        row("global", "nightvision_hud"),
        row("script", "GameFlow_PlayRun"),
        row("script", "Goal_Shared"),
    ];
    const career = [row("script", "goal_shared"), row("global", "GameFlow_PlayRun")];
    assert.deepEqual(
        levelOwnRowsOf(level, career).map((r) => `${r.kind} ${r.name}`),
        ["script Ped_Idle01", "script chosen_leave_server", "global nightvision_hud", "script GameFlow_PlayRun"],
    );
});
