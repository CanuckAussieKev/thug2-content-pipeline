// NOT ORIGINAL - tests of the THUG2-levels comparison with THUGPRO (TP-42; no game data): node differences (flags,
// values, links, added nodes, float rounding), collision differences (faces taken out - the backs of two-sided faces -,
// face flags, terrain), merging edits, choosing entries, the setup wrapper's bytes, the folders never written into, and
// the register file's layout.

import assert from "node:assert/strict";
import { test } from "node:test";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, type QbValue, Struct, Vector } from "thug2-level-converter-core/level_port/qb.ts";
import { encodeValue, scriptSpans } from "thug2-level-converter-core/level_port/qb_write.ts";
import * as thug2Col from "thug2-level-converter-core/level_port/thug2_col.ts";
import { Float } from "thug2-level-converter-core/lib/numbers.ts";
import { type Context, colChanges, type Entry, KLASSES, mergeEdits, nodeChanges, sameValue } from "./diff.ts";
import { loadRegister } from "./register.ts";
import { globalStatement } from "./sources.ts";
import {
    callOnNode,
    callsBody,
    chooseEntries,
    everyModeEntry,
    ifCond,
    keptEdits,
    modeSplit,
    putGlobals,
    refusal,
    splitOutside,
    thugproObject,
} from "./thugpro_apply.ts";

const names = new Map<number, string>();
const nm = (t: string): Name => {
    names.set(checksum(t), t);
    return new Name(checksum(t));
};
const node = (entries: [string | null, QbValue][]): Struct =>
    new Struct(entries.map(([k, v]) => [k === null ? null : nm(k), v]));
const ctx = (): Context => ({
    names,
    colFaces: new Map([[checksum("Wall01"), 12]]),
    scripts: new Map(),
    thug2Scripts: new Set(),
});

test("sameValue: floats within rounding, vectors, names", () => {
    assert.ok(sameValue(new Float(1.0), new Float(1.004)));
    assert.ok(!sameValue(new Float(1.0), new Float(1.02)));
    assert.ok(sameValue(new Vector("vector", [1, 2, 3]), new Vector("vector", [1.001, 2, 3])));
    assert.ok(!sameValue(nm("a"), nm("b")));
    assert.ok(sameValue([1, nm("x")], [1, nm("x")]));
});

test("nodeChanges: flags, values, links and added nodes, classified", () => {
    const ours: QbValue[] = [
        node([
            ["Name", nm("Rail01")],
            ["Class", nm("RailNode")],
            [null, nm("CreatedAtStart")],
            [null, nm("AbsentInNetGames")],
            ["Links", [1]],
        ]),
        node([
            ["Name", nm("Rail02")],
            ["Class", nm("RailNode")],
            ["Pos", new Vector("vector", [0, 0, 0])],
        ]),
        node([
            ["Name", nm("Wall01")],
            ["Class", nm("LevelGeometry")],
            [null, nm("CreatedAtStart")],
        ]),
        node([
            ["Name", nm("Lamp01")],
            ["Class", nm("LevelGeometry")],
            ["SuspendDistance", 0],
        ]),
    ];
    const theirs: QbValue[] = [
        node([
            ["Name", nm("Rail01")],
            ["Class", nm("RailNode")],
            [null, nm("CreatedAtStart")],
            ["Links", [4]],
        ]),
        node([
            ["Name", nm("Rail02")],
            ["Class", nm("RailNode")],
            ["Pos", new Vector("vector", [0, 0.001, 0])],
        ]),
        node([
            ["Name", nm("Wall01")],
            ["Class", nm("LevelGeometry")],
        ]),
        node([
            ["Name", nm("Lamp01")],
            ["Class", nm("LevelGeometry")],
            ["SuspendDistance", 10000],
        ]),
        node([
            ["Name", nm("NewRail")],
            ["Class", nm("RailNode")],
            [null, nm("CreatedAtStart")],
            ["Links", [0]],
        ]),
    ];
    const c = nodeChanges(ours, theirs, ctx());
    const by = (n: string, kind: string) => c.find((x) => x.node === n && x.kind === kind);
    assert.equal(by("Rail01", "net_present")?.klass, "parity");
    assert.deepEqual(by("Rail01", "net_present")?.edit, {
        net_presence: { present: ["Rail01"] },
    });
    assert.deepEqual(by("Rail01", "node_values")?.edit, {
        rails: { links: { Rail01: ["NewRail"] } },
    });
    assert.equal(c.filter((x) => x.node === "Rail02").length, 0, "a rounding difference isn't one");
    assert.equal(by("Wall01", "created_off")?.what, "collision");
    assert.equal(by("Wall01", "created_off")?.klass, "parity");
    assert.equal(by("Lamp01", "node_values")?.klass, "cosmetic");
    const added = by("NewRail", "nodes_added");
    assert.equal(added?.what, "rails");
    assert.deepEqual(added?.edit, {
        rails: {
            added: [
                {
                    Name: "NewRail",
                    Class: "RailNode",
                    Links: ["Rail01"],
                    flags: ["CreatedAtStart"],
                },
            ],
        },
    });
});

const obj = (name: string, faces: thug2Col.Face[], verts = 6): thug2Col.ColObject => ({
    checksum: checksum(name),
    flags: 0,
    smallFaces: 0,
    fixedVerts: 0,
    bbox: [0, 0, 0, 1, 1, 1, 1, 1],
    verts: Array.from({ length: verts }, (_, i) => [i, 0, 0]),
    intensities: Buffer.alloc(verts),
    faces,
    reach: Buffer.alloc(0),
    bsp: { kind: "leaf", faces: faces.map((_, i) => i), low: 3 },
});

test("colChanges: backs of two-sided faces taken out, flags and terrain by face", () => {
    names.set(checksum("Sign01"), "Sign01");
    const ours: thug2Col.ColFile = {
        objects: [
            obj("Sign01", [
                [1, 0, 0, 1, 2],
                [1, 0, 2, 1, 0],
                [1, 0, 3, 4, 5],
            ]),
        ],
    };
    const theirs: thug2Col.ColFile = {
        objects: [
            obj("Sign01", [
                [1 | 4, 0, 0, 1, 2],
                [1, 7, 3, 4, 5],
            ]),
        ],
    };
    const c = colChanges(ours, theirs, names);
    const removed = c.find((x) => x.kind === "faces_removed");
    assert.match(removed?.detail ?? "", /1 of 3 faces taken out, all backs of two-sided faces/);
    assert.deepEqual(removed?.edit, {
        collision_removed: { Sign01: { faces: 3, remove: [1] } },
    });
    assert.deepEqual(c.find((x) => x.kind === "face_flags")?.edit, {
        face_values: { Sign01: { faces: 3, set: { "0x0004": [0] } } },
    });
    assert.deepEqual(c.find((x) => x.kind === "terrain")?.edit, {
        face_values: { Sign01: { faces: 3, terrain: [[2, 7]] } },
    });
    // both on one object merge
    const merged = mergeEdits(c.flatMap((x) => (x.edit ? [x.edit] : [])));
    assert.deepEqual(merged.face_values?.Sign01, {
        faces: 3,
        set: { "0x0004": [0] },
        terrain: [[2, 7]],
    });
});

test("mergeEdits: lists join, node values merge per node", () => {
    const m = mergeEdits([
        {
            net_presence: { present: ["a"] },
            node_values: { n: { TriggerScript: "x" } },
        },
        {
            net_presence: { present: ["b"], absent: ["c"] },
            node_values: { n: { "+TrickObject": true } },
        },
        { rails: { added: [{ Name: "r" }] } },
    ]);
    assert.deepEqual(m.net_presence, { present: ["a", "b"], absent: ["c"] });
    assert.deepEqual(m.node_values, {
        n: { TriggerScript: "x", "+TrickObject": true },
    });
    assert.deepEqual(m.rails, { added: [{ Name: "r" }] });
});

test("callsBody: one call per line, flags after the script", () => {
    const body = callsBody([["BO_setup"], ["bo_LEVEL_CHANGE_01", "off"]]);
    const data = Buffer.concat([
        Buffer.from([0x23, 0x16]),
        Buffer.alloc(4),
        Buffer.from([0x01]),
        body,
        Buffer.from([0x24, 0x00]),
    ]);
    assert.ok(scriptSpans(data).has(0));
    const words = [...qb.tokens(body, true)].filter(([, t]) => t === 0x16).map(([, , p]) => p.readUInt32LE(0));
    assert.deepEqual(words, ["BO_setup", "bo_LEVEL_CHANGE_01", "off"].map(checksum));
    assert.equal(body.filter((b) => b === 0x01).length, 2);
});

// (Windows folders: the guard is for this project's own installs - elsewhere the paths don't exist)
test("refusal: the main install, backups and THUGPRO's folders", {
    skip: process.platform !== "win32",
}, () => {
    assert.ok(refusal("C:\\Games\\THUG2", false));
    assert.equal(refusal("C:\\Games\\THUG2", true), null);
    assert.ok(refusal("C:\\Games\\THUG2-BACKUP\\Game", true));
    assert.ok(refusal("C:\\Games\\THUGPRO\\Game", true));
    assert.ok(refusal("C:\\Users\\x\\AppData\\Local\\THUG Pro", true));
    assert.equal(refusal("C:\\Games\\THUG2-3", false), null);
});

test("the register: ids, classes, applicable entries on, applicable ones carry their data", () => {
    const reg = loadRegister();
    assert.ok(reg, "thug2-thugpro-compat/thugpro/thug2_levels.json");
    assert.equal(reg._register, "TP-42");
    const ids = new Set<string>();
    for (const [L, lr] of Object.entries(reg.levels)) {
        for (const e of lr.entries) {
            assert.equal(e.level, L);
            assert.ok(!ids.has(e.id), e.id);
            ids.add(e.id);
            assert.ok(KLASSES.includes(e.class), `${e.id} ${e.class}`);
            assert.equal(
                e.enabled,
                e.applicable,
                `${e.id}: on by default when applicable (THUGPRO compatibility wins over vanilla THUG2)`,
            );
            if (e.applicable) assert.ok(e.edits || e.scripts || e.replace_scripts || e.level_setup || e.geometry, e.id);
        }
    }
    assert.ok(ids.size > 0);
    assert.ok(chooseEntries(reg, undefined).length > 0, "applicable entries switched on by default");
    assert.ok(chooseEntries(reg, "parity").every((e) => e.class === "parity" && e.applicable));
    assert.equal(loadRegister("none"), null, "--compat none: no entries");
});

test("a host option list by reference: the global's statement, put into another file with its names", () => {
    const key = checksum("ZZ_option_items");
    const list = [new Struct([[nm("FLAG"), nm("SERVER_LEVEL_CHANGE_01_ON")]])];
    const header = (name: number): Buffer => {
        const h = Buffer.alloc(6);
        h[0] = 0x16;
        h.writeUInt32LE(name >>> 0, 1);
        h[5] = 0x07;
        return h;
    };
    const theirs = Buffer.concat([header(key), encodeValue(list), Buffer.from([0x01, 0x00])]);
    const statement = globalStatement(theirs, key);
    assert.ok(statement, "the statement is found");
    assert.equal(globalStatement(theirs, checksum("nothing")), null);
    const ours = Buffer.concat([header(checksum("Other")), encodeValue([1]), Buffer.from([0x01, 0x00])]);
    const out = putGlobals(ours, [[key, statement]], new Map([[checksum("FLAG"), "FLAG"]]));
    const q = new qb.QbFile(out, "ours.qb", true);
    assert.deepEqual(
        q.globals.map(([k]) => k.value),
        [checksum("Other"), key],
    );
    assert.equal(q.names.get(checksum("FLAG")), "FLAG");
    // (already there: not added twice)
    const again = putGlobals(out, [[key, statement]], new Map());
    assert.equal(new qb.QbFile(again, "ours.qb", true).globals.length, 2);
});

// The scope split's bytes are what NeverScript's compiler writes for the same statements (checked against ns: `if
// InNetGame { Kill name=Foo } else { Create name=Bar }` compiles to the hex below).
test("ifCond writes the compiler's if / else", () => {
    const got = ifCond(["InNetGame"], callOnNode("Kill", "Foo"), callOnNode("Create", "Bar"));
    const want =
        "471c0016e96fdaa1011696a9d6f816f981dca10716de9a8c730148150001" + "16041f297016f981dca107165573008901" + "2801";
    assert.equal(got.toString("hex"), want);
});

test("modeSplit: career and classic keep the base, the others get the outside one", () => {
    const a = callOnNode("Kill", "Foo");
    const b = callOnNode("Create", "Bar");
    assert.deepEqual(
        modeSplit(a, b),
        ifCond(["GameModeEquals", "is_career"], a, ifCond(["GameModeEquals", "is_classic"], a, b)),
    );
});

test("everyModeEntry: outside network games only the kill zones' entries act (the register's)", () => {
    const reg = loadRegister();
    if (reg === null) return;
    const every = Object.values(reg.levels).flatMap((l) => l.entries.filter((e) => e.applicable && everyModeEntry(e)));
    assert.ok(every.length > 0);
    for (const e of every) {
        assert.ok(e.what.split("+").includes("kill_zones"), e.id);
        splitOutside(e.level, keptEdits(e)[0] ?? {}); // (each can be split from story and classic mode)
    }
});

test("splitOutside: what a kill-zone entry may change", () => {
    const e = splitOutside("AU", { created_at_start: { off: ["A"], on: ["B"] } });
    assert.deepEqual([e.kills, e.creates], [["A"], ["B"]]);
    assert.throws(() => splitOutside("AU", { net_presence: { present: ["A"], absent: [] } }), /can't split/);
    assert.throws(() => splitOutside("AU", { node_values: { A: { Pos: null } } }), /only a TriggerScript/);
});

test("keptEdits: an entry's original_objects keep the original game's collision", () => {
    const e = {
        id: "T2-XX-1",
        edits: { collision_removed: { A: { faces: 4, remove: [2, 3] }, b: { faces: 4, remove: [3] } } },
        original_objects: ["B"],
    } as unknown as Entry;
    assert.deepEqual(keptEdits(e), [{ collision_removed: { A: { faces: 4, remove: [2, 3] } } }]);
    assert.deepEqual(keptEdits({ ...e, original_objects: ["a", "B"] } as Entry), [{}]);
    const { original_objects: _, ...plain } = e;
    assert.deepEqual(keptEdits(plain as Entry), [e.edits]);
});

test("thugproObject: THUGPRO's object gets a tree of its own faces (its file's leaves list vertex indices)", () => {
    // THUGPRO's file as its tool writes it: the leaf lists the faces' vertex indices (up to 5 for 2 faces)
    const theirs = obj("Piece01", [
        [1, 0, 0, 1, 2],
        [1, 0, 3, 4, 5],
    ]);
    theirs.bsp = { kind: "leaf", faces: [0, 1, 2, 3, 4, 5], low: 3 };
    const other = obj("Other01", [[1, 0, 0, 1, 2]]);
    for (const o of [other, theirs]) thug2Col.setReaches(o);
    const file = thug2Col.writeCol({ objects: [other, theirs] });
    const o = thugproObject(file, checksum("Piece01"));
    assert.ok(o);
    assert.deepEqual(o.faces, theirs.faces);
    assert.deepEqual(o.bsp, { kind: "leaf", faces: [0, 1], low: 3 });
    assert.equal(thugproObject(file, checksum("Missing01")), undefined);
});
