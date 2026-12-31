// NOT ORIGINAL - (round UNDEFHEADS) undefined_heads.ts on made-up script bodies and records: what a body uses (the
// defaults line, statements, if / not, object calls, the scripts commands hand on, event handlers, randoms), how a use
// resolves, the audit's THUG2-own and level-defined marks, and the gate (unlisted, more, fewer, no reason).
import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { nameTok, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import {
    type AllowEntry,
    type Audited,
    audit,
    bodyUses,
    type Commands,
    type Finding,
    gate,
    readAllow,
    readCommands,
    resolveUse,
    type ScriptFile,
    shareAlike,
    valueUses,
} from "./undefined_heads.ts";

const n = (s: string): Tok => nameTok(checksum(s), 0);
const k = (t: number): Tok => new Tok(t, Buffer.alloc(0), 0);
const EOL = k(0x01);
const EQ = k(0x07);
const COLON = k(0x42);
const OPEN = k(0x03);
const CLOSE = k(0x04);
const ARR = k(0x05);
const END_ARR = k(0x06);
const IF = k(0x47);
const NOT = k(0x39);
const ENDIF = k(0x28);
const PARAM = k(0x2d);

const uses = (body: Tok[]): string[] => bodyUses(body).map((u) => `${u.kind} ${(u.name >>> 0).toString(16)}`);
const use = (kind: string, s: string): string => `${kind} ${(checksum(s) >>> 0).toString(16)}`;

test("bodyUses: the first line is the script's defaults; statements after it, an if's and a not's command", () => {
    // (script Foo DefaultParams \n Bar \n if not Baz \n Qux \n endif)
    const body = [
        n("DefaultParams"),
        EOL,
        n("Bar"),
        n("x"),
        EQ,
        n("y"),
        EOL,
        IF,
        NOT,
        n("Baz"),
        EOL,
        n("Qux"),
        EOL,
        ENDIF,
    ];
    assert.deepEqual(uses(body), [use("statement", "Bar"), use("statement", "Baz"), use("statement", "Qux")]);
    // (`name = value` sets a parameter: no statement)
    assert.deepEqual(uses([EOL, n("a"), EQ, n("b"), EOL]), []);
});

test("bodyUses: object calls, the scripts commands hand on and event handlers", () => {
    const body = [
        EOL,
        n("obj"),
        COLON,
        n("Member"),
        EOL,
        PARAM,
        n("id"),
        COLON,
        n("Other"),
        EOL,
        n("SpawnScript"),
        n("Spawned"),
        n("callback"),
        EQ,
        n("Done"),
        EOL,
        n("RunScriptOnScreenElement"),
        n("id"),
        EQ,
        n("elem"),
        n("Blink"),
        EOL,
        n("SetEventHandler"),
        n("scr"),
        EQ,
        n("Handler"),
        EOL,
        n("CreateScreenElement"),
        OPEN,
        n("event_handlers"),
        EQ,
        ARR,
        OPEN,
        n("focus"),
        n("OnFocus"),
        CLOSE,
        END_ARR,
        CLOSE,
        EOL,
    ];
    const got = uses(body);
    for (const want of [
        use("object call", "Member"),
        use("object call", "Other"),
        use("statement", "SpawnScript"),
        use("script handed on", "Spawned"),
        use("script handed on", "Done"),
        use("script handed on", "Blink"),
        use("event handler", "Handler"),
        use("event handler", "OnFocus"),
    ])
        assert.ok(got.includes(want), `${want} in ${got.join(", ")}`);
    // (an event's name, the element's id and the parameter keys are no uses)
    for (const not of ["focus", "elem", "id", "callback"]) assert.ok(!got.some((g) => g.endsWith(use("", not).trim())));
});

test("bodyUses: a random's branches each start a statement", () => {
    // (Random (@ A @ B): each branch's first name - the random token's targets are its branches' tokens' indices in
    // the file, Tok.i: a script's body is a part of its file's tokens)
    const a = n("BranchA");
    a.i = 13;
    const b = n("BranchB");
    b.i = 15;
    const random = new Tok(0x2f, Buffer.alloc(0), 11, [13, 15]);
    const got = uses([EOL, random, k(0x2e), a, k(0x2e), b, EOL]);
    assert.ok(got.includes(use("statement", "BranchA")), got.join(", "));
    assert.ok(got.includes(use("statement", "BranchB")), got.join(", "));
});

test("valueUses: a global's scr= and TriggerScript= and its event tables", () => {
    const v = new Struct([
        [new Name(checksum("TriggerScript")), new Name(checksum("NodeScript"))],
        [new Name(checksum("list")), [new Struct([[new Name(checksum("scr")), new Name(checksum("Waypoint1"))]])]],
    ]);
    const got = valueUses(v).map((u) => `${u.kind} ${(u.name >>> 0).toString(16)}`);
    assert.ok(got.includes(use("node script", "NodeScript")), got.join(", "));
    assert.ok(got.includes(use("event handler", "Waypoint1")), got.join(", "));
});

const commands: Commands = { cfuncs: new Set([checksum("Wait")]), members: new Set([checksum("Obj_Move")]) };
const defined = { scripts: new Set([checksum("Mine")]), values: new Set([checksum("SomeValue")]) };

test("resolveUse: a script in scope, a command as a statement, a member on an object, a value is no script", () => {
    const r = (kind: Parameters<typeof resolveUse>[0]["kind"], s: string): string | null =>
        resolveUse({ name: checksum(s), kind }, defined, commands);
    assert.equal(r("statement", "Mine"), null);
    assert.equal(r("statement", "Wait"), null);
    assert.equal(r("statement", "Obj_Move"), null);
    assert.equal(r("object call", "Obj_Move"), null);
    assert.equal(r("object call", "Wait"), "a C function (not run on an object)");
    assert.equal(r("script handed on", "Wait"), "a C function, not a script");
    assert.equal(r("event handler", "SomeValue"), "a global value, not a script");
    assert.equal(r("statement", "Nowhere"), "nothing");
    // (RunScriptOnScreenElement runs a member of the element too)
    assert.equal(
        resolveUse({ name: checksum("Obj_Move"), kind: "script handed on", memberToo: true }, defined, commands),
        null,
    );
});

const file = (rel: string, scripts: [string, Tok[]][]): ScriptFile => ({
    rel,
    scripts: new Map(scripts.map(([s, b]) => [checksum(s), b])),
    globals: new Map(),
    names: new Map([...scripts.map(([s]) => s), "Missing", "Elsewhere"].map((s) => [checksum(s), s])),
});

test("bodyUses: a command called inside an expression - the parentheses' head and each and / or operand's (round PORTGAP)", () => {
    const P = k(0x0e);
    const Q = k(0x0f);
    const AND = k(0x33);
    const OR = k(0x32);
    const int = (v: number): Tok => {
        const b = Buffer.alloc(4);
        b.writeInt32LE(v);
        return new Tok(0x17, b, 0);
    };
    // if NOT (GMan_GoalIsActive goal=m_pro) / if (IsCreated A and NOT IsCreated B or Other)
    const body = [EOL, IF, NOT, P, n("GMan_GoalIsActive"), n("goal"), EQ, n("m_pro"), Q, EOL, ENDIF, EOL];
    body.push(IF, P, n("IsCreated"), n("A"), AND, NOT, n("IsCreated"), n("B"), OR, n("Other"), Q, EOL, ENDIF);
    assert.deepEqual(uses(body), [
        use("expression call", "GMan_GoalIsActive"),
        use("expression call", "IsCreated"),
        use("expression call", "IsCreated"),
    ]);
    // values, not calls: an operator or a number after the name, a parameter, a parenthesised value operated on, a name
    // alone in an and / or operand (Other above: pushed as its value)
    assert.deepEqual(uses([EOL, IF, P, n("x"), EQ, n("y"), Q, EOL, ENDIF]), []);
    assert.deepEqual(uses([EOL, IF, P, n("chapter"), int(-1), Q, EOL, ENDIF]), []);
    assert.deepEqual(uses([EOL, IF, P, PARAM, n("p"), Q, EOL, ENDIF]), []);
    assert.deepEqual(uses([EOL, IF, P, P, n("STATE"), Q, EQ, n("night"), Q, EOL, ENDIF]), []);
    assert.deepEqual(uses([EOL, n("a"), EQ, P, n("value"), Q, EOL]), []);
    // a name alone in a test's parentheses: a call - unless a global or a `change` makes it (resolveUse)
    const alone = bodyUses([EOL, IF, P, n("Fog_on"), Q, EOL, ENDIF]);
    assert.deepEqual(
        alone.map((u) => [u.kind, u.alone]),
        [["expression call", true]],
    );
    const changed = new Set([checksum("Fog_on")]);
    assert.equal(resolveUse(alone[0]!, { scripts: new Set(), values: new Set() }, commands, changed), null);
    assert.equal(resolveUse(alone[0]!, { scripts: new Set(), values: new Set() }, commands), "nothing");
    // (a C function there is called; a script or a global's value is what the evaluator finds)
    assert.equal(resolveUse({ name: checksum("Wait"), kind: "expression call" }, defined, commands), null);
    assert.equal(resolveUse({ name: checksum("SomeValue"), kind: "expression call" }, defined, commands), null);
    assert.equal(resolveUse({ name: checksum("Nowhere"), kind: "expression call" }, defined, commands), "nothing");
});

test("audit: a use THUG2's own file makes alike of a name THUG2 lacks too is THUG2's; a start file's call of a level's script is listed, not gated", () => {
    const mine = file("scripts/x.qb", [["A", [EOL, n("Missing"), EOL, n("Elsewhere"), EOL]]]);
    const original = file("pre:x.qb", [["A", [EOL, n("Missing"), EOL]]]);
    const a: Audited = {
        file: mine,
        game: "overlay",
        scope: "game",
        defined: { scripts: new Set([checksum("A")]), values: new Set() },
        original,
        originalDefined: { scripts: new Set([checksum("A")]), values: new Set() },
        start: true,
    };
    const found = audit([a], commands, new Map([[checksum("Elsewhere"), new Set(["levels/sch"])]]));
    assert.deepEqual(
        found.map((f) => [f.game, f.name, f.levels ?? null]),
        [
            ["thug2", "Missing", null],
            ["overlay", "Elsewhere", ["levels/sch"]],
        ],
    );
});

const f = (game: string, name: string, levels?: string[]): Finding => ({
    game,
    scope: "free skate",
    file: "levels/x/x.qb",
    script: "S",
    name,
    kind: "statement",
    what: "nothing",
    key: checksum(name),
    ...(levels === undefined ? {} : { levels }),
});

test("undefined names gate: listed at their count pass; unlisted, more and fewer than listed fail", () => {
    const allow: AllowEntry[] = [
        { game: "thps4", name: "Foo", max: 2, why: "the source's own: defined nowhere in THPS4" },
    ];
    assert.deepEqual(gate([f("thps4", "Foo"), f("THPS4", "foo")], allow), []);
    const more = gate([f("thps4", "Foo"), f("thps4", "Foo"), f("thps4", "Foo")], allow);
    assert.equal(more.length, 3);
    assert.match(more[0]!, /3 of thps4 foo, 2 allowed/);
    assert.deepEqual(gate([f("thps4", "Foo")], allow), ["allow-list: thps4 foo allows 2, 1 found - lower the entry"]);
    assert.match(gate([f("thug1", "Bar")], [])[0]!, /not in the allow-list/);
    assert.match(gate([], [{ game: "x", name: "Y", max: 0, why: " " }])[0]!, /has no reason/);
    // (a start file's call of a level's script is listed, never gated)
    assert.deepEqual(gate([f("overlay", "LevelScript", ["levels/sch"])], []), []);
});

test("undefined names gate: the allow-list's every entry has a reason; the engine's command list reads", () => {
    for (const a of readAllow()) assert.ok(a.why.trim().length > 20, `${a.game} ${a.name}`);
    const c = readCommands();
    assert.ok(c.cfuncs.has(checksum("SpawnScript")) && c.cfuncs.has(checksum("PortedCareer_SetFlag")));
});

test("a script handed on is the first unnamed name that isn't the command's flag", () => {
    // (round PORTGAP: THP8's `SpawnScript NoQbId Chalk_AnnounceStateUI` spawns Chalk_AnnounceStateUI - NoQbId is the
    // command's flag 0x01917DF2, never the script)
    const got = uses([EOL, n("SpawnScript"), n("NoQbId"), n("Chalk_AnnounceStateUI"), EOL]);
    assert.ok(got.includes(use("script handed on", "Chalk_AnnounceStateUI")), got.join(", "));
    assert.ok(!got.includes(use("script handed on", "NoQbId")), got.join(", "));
    // (Obj_SpawnScript's script is its first component: `Obj_SpawnScript blink_run_timer PauseWithObject`)
    const obj = uses([EOL, n("Obj_SpawnScript"), n("blink_run_timer"), n("PauseWithObject"), EOL]);
    assert.ok(obj.includes(use("script handed on", "blink_run_timer")), obj.join(", "));
});

test("shareAlike: a network variant keeps its own script where it differs and the level's object where it doesn't", () => {
    const own = file("levels/x/x.qb", [
        ["Same", [EOL, n("Mine"), EOL]],
        ["Other", [EOL, n("Mine"), EOL]],
    ]);
    const net = file("levels/x/x_network.qb", [
        ["Same", [EOL, n("Mine"), EOL]],
        ["Other", [EOL, n("Wait"), EOL]],
    ]);
    own.globals.set(1, [new Struct([]), 2]);
    net.globals.set(1, [new Struct([]), 3]);
    const other = net.scripts.get(checksum("Other"));
    shareAlike(net, own);
    assert.equal(net.scripts.get(checksum("Same")), own.scripts.get(checksum("Same")));
    assert.equal(net.scripts.get(checksum("Other")), other);
    const [mine, theirs] = [own.globals.get(1), net.globals.get(1)];
    assert.ok(Array.isArray(mine) && Array.isArray(theirs));
    assert.equal(theirs[0], mine[0]);
    assert.equal(theirs[1], 3);
});
