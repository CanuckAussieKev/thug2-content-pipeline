// NOT ORIGINAL - career_tricks.ts: what a career's trick set takes from its game's scripts (round CAREERMOVES).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, QbFile, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import {
    careerOnlyScripts,
    directionScripts,
    ENGINE_PAUSE,
    engineEntries,
    enginePauseRewrite,
    inlineRepeatedTriggers,
    isMoveTable,
    isTrick,
    isTrickList,
    killScripts,
    layerBlood,
    layerEngineParticles,
    levelOwnScripts,
    memberCalls,
    modelScripts,
    PAUSE_ALLOWED,
    PAUSE_DISALLOWED,
    PAUSE_KEY_HANDLER,
    padButtons,
    particleScripts,
    pauseKeyRewrite,
    renameCalls,
    scriptDataGlobals,
    shortTriggers,
    skaterLayerScripts,
    splitSkaterInit,
    THUG2_TRIGGERS,
    triggerGlobals,
    withKeyedRepeats,
} from "./career_tricks.ts";

const n = (s: string): Name => new Name(checksum(s));
const struct = (...e: [string | null, QbValue][]): Struct =>
    new Struct(e.map(([k, v]) => [k === null ? null : n(k), v]));

test("a trick: Params with a Name and what runs (Scr, Scripts or Template)", () => {
    assert.ok(isTrick(struct(["Scr", n("FlipTrick")], ["Params", struct(["Name", "Kickflip"], ["Score", 100])])));
    assert.ok(isTrick(struct(["Params", struct(["Name", "Fandangle"])], ["Scripts", n("FandangleArray")])));
    assert.ok(!isTrick(struct(["Params", struct(["Name", "x"])]))); // (nothing runs)
    assert.ok(!isTrick(struct(["Scr", n("FlipTrick")], ["Params", struct(["Score", 100])]))); // (no name)
});

test("a trick list: an array of structures each with a Trigger", () => {
    const entry = struct(["Trigger", struct([null, n("Press")])], ["TrickSlot", n("Air_SquareU")]);
    assert.ok(isTrickList([entry, entry]));
    assert.ok(!isTrickList([])); // (an empty array: not known to be one)
    assert.ok(!isTrickList([entry, struct(["Name", "x"])]));
    assert.ok(!isTrickList([n("Trick_Kickflip")]));
});

test("a move table: every entry names a pad button - a trick list, a trigger table, the flips and rolls (round CAREERTRICKS)", () => {
    const trigger = struct([null, n("Press")], [null, n("Square")], [null, n("GRINDTAP_TIME")]);
    const globals = new Map<number, QbValue>([
        [checksum("AirTricks"), [struct(["Trigger", trigger], ["TrickSlot", n("Air_SquareU")])]],
        [checksum("GRINDTAP_TIME"), 300],
        [checksum("Trigger_Extra_Flip"), struct(["Trigger", trigger], ["Scr", n("FlipTrick")])],
    ]);
    const buttons = padButtons(globals);
    assert.deepEqual([...buttons], [checksum("Square")]); // (the kind and a named time aren't buttons)
    const table = (v: QbValue): boolean => isMoveTable(v, globals, buttons);
    assert.ok(table(globals.get(checksum("AirTricks"))!));
    assert.ok(table([struct([null, n("Press")], [null, n("Square")], [null, 280])])); // (a trigger table)
    assert.ok(table([struct(["button1", n("Square")], ["angleX", 360])])); // (the flips and rolls' shape)
    assert.ok(table([struct([null, n("Trigger_Extra_Flip")], ["Params", struct(["Name", "x"])])])); // (taken in by name)
    assert.ok(!table([struct(["Anim", n("Kickflip")])]));
    assert.ok(!table([]));
    assert.ok(!table([struct(["button1", n("Square")]), struct(["Anim", n("Kickflip")])]));
});

test("THUG2's trigger kinds are names", () => {
    for (const t of THUG2_TRIGGERS) assert.match(t, /^[A-Za-z]+$/);
});

test("a trigger's repeated buttons keyed a, b, as THUG2's own triggers - the engine keeps one unnamed value of each", () => {
    const trigger = struct(
        [null, n("TripleInOrder")],
        [null, n("Up")],
        [null, n("Up")],
        [null, n("Triangle")],
        [null, 400],
    );
    const [value, changed] = withKeyedRepeats([struct(["Trigger", trigger], ["Duration", 1000])]);
    assert.equal(changed, 1);
    const out = ((value as QbValue[])[0] as Struct).get("Trigger") as Struct;
    assert.deepEqual(
        out.entries.map(([k]) => (k === null ? null : k.value)),
        [null, checksum("a"), checksum("b"), null, null],
    );
    // (a trigger without repeats, and a structure that isn't a trigger, as they are)
    const once = struct(["Trigger", struct([null, n("Press")], [null, n("Square")], [null, 300])]);
    assert.equal(withKeyedRepeats(once)[1], 0);
    assert.equal(withKeyedRepeats(struct(["Params", struct([null, n("X")], [null, n("X")])]))[1], 0);
});

test("the engine's structure: an equal unnamed name, or any unnamed value of the same kind, replaces the earlier", () => {
    const s = struct([null, n("InOrder")], [null, n("Square")], [null, n("Square")], [null, 200]);
    assert.equal(engineEntries(s).length, 3);
    assert.equal(
        engineEntries(struct([null, n("InOrder")], [null, n("Up")], [null, n("Down")], [null, 200])).length,
        4,
    );
    assert.equal(engineEntries(struct([null, 100], [null, 200])).length, 1); // (two unnamed integers: one)
    assert.equal(engineEntries(struct(["a", n("Up")], ["b", n("Up")])).length, 2);
});

test("a trigger a trick names by a global is a trigger: keyed, and a short one found (THPS4's manual branch flip)", () => {
    const flip = checksum("TRIGGER_MANUAL_BRANCHFLIP");
    const list = checksum("CasperBranches");
    const fields = new Map<number, QbValue>([
        [flip, struct([null, n("InOrder")], [null, n("Square")], [null, n("Square")], [null, 200])],
        [list, [struct(["Trigger", n("TRIGGER_MANUAL_BRANCHFLIP")], ["Scr", n("ManualLink")])]],
    ]);
    const names = new Map([[flip, "TRIGGER_MANUAL_BRANCHFLIP"]]);
    assert.deepEqual([...triggerGlobals(fields)], [flip]);
    // before: {InOrder Square 200} as the engine holds it - InOrder reads two buttons and a time
    assert.equal(shortTriggers(fields, names).length, 1);
    const keyed = new Map(
        [...fields].map(([k, v]): [number, QbValue] => [k, withKeyedRepeats(v, triggerGlobals(fields).has(k))[0]]),
    );
    assert.deepEqual(shortTriggers(keyed, names), []);
    assert.deepEqual(
        (keyed.get(flip) as Struct).entries.map(([k]) => (k === null ? null : k.value)),
        [null, checksum("a"), checksum("b"), null],
    );
});

test("a short trigger under a Trigger key is found; an unknown kind isn't measured", () => {
    const fields = new Map<number, QbValue>([
        [
            1,
            [
                struct([
                    "Trigger",
                    struct([null, n("TripleInOrder")], [null, n("Up")], [null, n("Triangle")], [null, 400]),
                ]),
            ],
        ],
        // (a kind THUG2 doesn't know - its values unknown)
        [2, [struct(["Trigger", struct([null, n("PressThrice")], [null, n("Square")])])]],
        [3, [struct(["Trigger", struct([null, n("HoldThree")], [null, n("L1")], [null, n("R1")], [null, n("L2")])])]],
    ]);
    assert.equal(shortTriggers(fields, new Map()).length, 1);
});

test("TapOnceRelease is a trigger kind the engine knows (round CAREERANIMS: THPS3's / THPS4's No Comply)", () => {
    assert.ok(THUG2_TRIGGERS.includes("TapOnceRelease"));
});

test("a trigger written in script code with a repeated button is found (the engine would keep one)", () => {
    const u32 = (v: number): Buffer => {
        const b = Buffer.alloc(4);
        b.writeUInt32LE(v);
        return b;
    };
    const nm = (x: string): Buffer => Buffer.concat([Buffer.from([0x16]), u32(checksum(x))]);
    const kinds = new Set(THUG2_TRIGGERS.map(checksum));
    const statement = (...buttons: string[]): Buffer =>
        Buffer.concat([
            nm("DoTrick"),
            nm("Trigger"),
            Buffer.from([0x07, 0x03]),
            nm("TripleInOrder"),
            ...buttons.map(nm),
            Buffer.from([0x17]),
            u32(400),
            Buffer.from([0x04, 0x01]),
        ]);
    assert.equal(inlineRepeatedTriggers(statement("Up", "Up", "Triangle"), kinds), 1);
    assert.equal(inlineRepeatedTriggers(statement("Up", "Down", "Triangle"), kinds), 0);
    // (a structure whose first entry is a trigger kind, under no trigger key)
    const bare = Buffer.concat([
        nm("Foo"),
        Buffer.from([0x03]),
        nm("InOrder"),
        nm("X"),
        nm("X"),
        Buffer.from([0x04, 0x01]),
    ]);
    assert.equal(inlineRepeatedTriggers(bare, kinds), 1);
});

test("a trick's direction scripts: Prefix + its Template's suffixes (THPS4), its Scripts list (THPS3); not Scr (round THPS4GOALS3)", () => {
    const fields = new Map<number, QbValue>([
        [
            checksum("Trick_Darkslide"),
            struct(
                ["Params", struct(["Name", "Darkslide"], [null, n("IsSpecial")])],
                ["Template", n("Template1")],
                ["Prefix", "Trick_Darkslide"],
            ),
        ],
        [checksum("Template1"), ["_BS", "_FS", "_BS_180"]],
        [
            checksum("Trick_Hurricane"),
            struct(["Params", struct(["Name", "Hurricane"])], ["Scripts", n("HurricaneArray")]),
        ],
        [checksum("Trick_Kickflip"), struct(["Scr", n("FlipTrick")], ["Params", struct(["Name", "Kickflip"])])],
    ]);
    const globals = new Map<number, QbValue>([
        [checksum("HurricaneArray"), [n("Trick_Hurricane_BS"), n("Trick_Hurricane_FS")]],
    ]);
    const d = directionScripts(fields, globals);
    assert.deepEqual(
        [...d.scripts].sort(),
        [
            "Trick_Darkslide_BS",
            "Trick_Darkslide_FS",
            "Trick_Darkslide_BS_180",
            "Trick_Hurricane_BS",
            "Trick_Hurricane_FS",
        ]
            .map(checksum)
            .sort(),
    );
    assert.ok(!d.scripts.has(checksum("FlipTrick")));
    assert.equal(d.prefixes.get(checksum("Trick_Darkslide"))?.prefix, "Trick_Darkslide");
});

test("renameCalls: a translated script's names of renamed scripts replaced (a _180 script's Goto of its base)", () => {
    // script Trick_Darkslide_BS_180 / Goto Trick_Darkslide_BS / endscript (THUG2's format: 0x23 script, 0x16 names)
    const name = (s: string): Buffer => {
        const b = Buffer.alloc(5);
        b[0] = 0x16;
        b.writeUInt32LE(checksum(s) >>> 0, 1);
        return b;
    };
    const code = Buffer.concat([
        Buffer.from([0x23]),
        name("Trick_Darkslide_BS_180"),
        Buffer.from([0x01]),
        name("Goto"),
        name("Trick_Darkslide_BS"),
        Buffer.from([0x01, 0x24]),
    ]);
    const out = renameCalls(code, new Map([[checksum("Trick_Darkslide_BS"), checksum("thps4_Trick_Darkslide_BS")]]));
    assert.equal(out.readUInt32LE(13), checksum("thps4_Trick_Darkslide_BS") >>> 0);
    assert.equal(out.readUInt32LE(8), checksum("Goto") >>> 0);
    assert.equal(code.readUInt32LE(13), checksum("Trick_Darkslide_BS") >>> 0); // (the input untouched)
});

// A .qb of scripts, each a list of statements of names (0x23 script, 0x16 name, 0x01 line end, 0x24 end, 0x00).
function qbOf(file: string, scripts: Record<string, string[][]>): QbFile {
    const name = (t: string): number[] => {
        const b = Buffer.alloc(4);
        b.writeUInt32LE(checksum(t));
        return [0x16, ...b];
    };
    const bytes: number[] = [];
    for (const [s, lines] of Object.entries(scripts)) {
        bytes.push(0x23, ...name(s), 0x01);
        for (const line of lines) bytes.push(...line.flatMap((t) => (t === "=" ? [0x07] : name(t))), 0x01);
        bytes.push(0x24, 0x01);
    }
    bytes.push(0x00);
    return new QbFile(Buffer.from(bytes), file);
}

test("the skater layer: every script of the skater files and the shared files' kills, found by Killskater (round CAREERSKATER)", () => {
    const files = [
        qbOf("tricks.qb", { Ollie: [["Jump"]], Manual: [["DoBalanceTrick"]] }),
        qbOf("bails.qb", { Nutter: [["PlayAnim"]] }),
        qbOf("sk3_scripts.qb", {
            Kill_Water: [["PlaySound"], ["Kill_Finish"]],
            Kill_Finish: [["MakeSkaterGoto", "Kill_Bail"], ["Killskater"]],
            Kill_Bail: [["PlayAnim"]],
            Car_Generic: [["Obj_MoveToNode"]],
        }),
        qbOf("levels.qb", { Killer: [["Killskater"]] }), // (not a shared level file)
        qbOf("skater_particlesys.qb", { InitSkaterParticles: [["CreateParticleSystem"]] }), // (THPS4's: round SKATERUI2)
        qbOf("walking_control.qb", { SwitchToWalkingPhysics: [["SkaterPhysicsControl_SwitchSkatingToWalking"]] }), // (THUG1's: round T1WALK)
    ];
    const names = (s: Set<number>): number[] => [...s].sort((a, b) => a - b);
    const ids = (...t: string[]): number[] => t.map(checksum).sort((a, b) => a - b);
    assert.deepEqual(names(killScripts(files)), ids("Kill_Water", "Kill_Finish", "Kill_Bail"));
    assert.deepEqual(
        names(skaterLayerScripts(files)),
        ids(
            "Ollie",
            "Manual",
            "Nutter",
            "Kill_Water",
            "Kill_Finish",
            "Kill_Bail",
            "InitSkaterParticles",
            "SwitchToWalkingPhysics",
        ),
    );
});

test("the particle systems' scripts: those a skater file hands a system as emitscript= / updatescript=, and theirs (round SKATERUI2)", () => {
    const files = [
        qbOf("skater_particlesys.qb", {
            InitSkaterParticles: [
                ["CreateParticleSystem", "emitscript", "=", "sparks_emit", "updatescript", "=", "sparks_update"],
            ],
            sparks_on: [["SetScript", "emitscript", "=", "flames_emit"], ["ParticlesOn"]],
            sparks_emit: [["setcolor"], ["emit"]],
            flames_emit: [["emit_common"]],
            emit_common: [["setlife"]],
            sparks_update: [["setpos"]],
            sparks_off: [["ParticlesOff"]],
        }),
        // (not a skater file: its systems aren't the layer's)
        qbOf("specialitems.qb", { prop_on: [["SetScript", "emitscript", "=", "prop_emit"]], prop_emit: [["emit"]] }),
    ];
    const names = (s: Set<number>): number[] => [...s].sort((a, b) => a - b);
    const ids = (...t: string[]): number[] => t.map(checksum).sort((a, b) => a - b);
    assert.deepEqual(names(particleScripts(files)), ids("sparks_emit", "sparks_update", "flames_emit", "emit_common"));
    // (and a skater file's script that runs a member only a particle system has: handed over by other data)
    const members = new Map<number, readonly string[]>([
        [checksum("setpos"), ["flexibleparticle"]],
        [checksum("PlayAnim"), ["animblender"]],
    ]);
    const more = [...files, qbOf("airtricks.qb", { jets_update: [["setpos"]], jets_on: [["PlayAnim"]] })];
    assert.deepEqual(
        names(particleScripts(more, members)),
        ids("sparks_emit", "sparks_update", "flames_emit", "emit_common", "jets_update"),
    );
});

test("the skater model scripts: the model file's scripts that build from the part lists, and theirs (round SKINDARK)", () => {
    const files = [
        qbOf("casutils.qb", {
            create_model_from_appearance: [
                ["process_cas_command", "ModelAddGeom", "master_editable_list"],
                ["process_cas_command", "model_hide_geom", "master_editable_list"],
                ["model_apply_scale"],
            ],
            model_apply_scale: [["process_cas_command", "ModelApplyBoneScale", "master_scaling_list"]],
            scale_model_from_appearance: [["model_apply_scale"]],
            model_hide_geom: [["ModelHideGeom"]],
            process_cas_command: [["ForEachIn", "master_editable_list"]],
            preselect_random_parts: [["PreSelectRandomPedMHeads"]],
            PreSelectRandomPedMHeads: [["PreselectRandomPedestrians", "ped_m_head"]],
        }),
        qbOf("skutils.qb", { other: [["master_editable_list"]] }), // (not the model file)
    ];
    const names = (s: Set<number>): number[] => [...s].sort((a, b) => a - b);
    const ids = (...t: string[]): number[] => t.map(checksum).sort((a, b) => a - b);
    const want = ids(
        "create_model_from_appearance",
        "model_apply_scale",
        "scale_model_from_appearance",
        "model_hide_geom",
        "process_cas_command",
    );
    assert.deepEqual(names(modelScripts(files)), want);
    // (round TWINTH20: the layer brings the file's preselect scripts too - pedPreselectScripts)
    assert.deepEqual(
        names(skaterLayerScripts(files)),
        [...want, ...ids("preselect_random_parts", "PreSelectRandomPedMHeads")].sort((a, b) => a - b),
    );
});

test("the engine particles' members: a script each running the engine's command, under THUG2's name (round T3PARTICLES)", () => {
    const particles = {
        members: { SparksOn: "CareerSparksOn", BloodParticlesOff: "CareerBloodParticlesOff" },
        bones: () =>
            new Map([
                ["head", "bone_head"],
                ["pelvis", "pelvis"],
            ]),
        textures: ["Models", "Bits", "bits.tdx"],
    };
    const made = layerEngineParticles("thps3_layer", "thps3", particles, new Set([checksum("BloodParticlesOff")]));
    assert.deepEqual(made.installs, [
        ["SkaterParticles_SparksOn", "thps3_layer_engine_SparksOn"],
        ["BloodParticlesOff", "thps3_layer_engine_BloodParticlesOff"],
    ]);
    assert.ok(
        made.ns.includes(
            'script thps3_layer_engine_SparksOn {\n    CareerSparksOn <...> bones={head=bone_head} textures="thps3_particles" game="thps3"\n}\n',
        ),
    );
    // a member THUG2 answers with no script: refused
    assert.throws(() => layerEngineParticles("thps3_layer", "thps3", particles, new Set()));
    const file = new QbFile(Buffer.alloc(0), "x.qb");
    file.scripts.set(checksum("a"), [
        [[0x16, Buffer.from(Uint32Array.of(checksum("SparksOn")).buffer)]],
        [[0x16, Buffer.from(Uint32Array.of(checksum("Other")).buffer)]],
        [[0x16, Buffer.from(Uint32Array.of(checksum("SparksOn")).buffer)]],
    ]);
    assert.deepEqual(
        memberCalls([file], ["SparksOn", "SparksOff"]),
        new Map([
            ["SparksOn", 2],
            ["SparksOff", 0],
        ]),
    );
});

test("the blood commands: THUG2's blood by THUG2's blood setting, the arguments kept (round BATCH13)", () => {
    const blood = layerBlood("thps3_layer");
    assert.deepEqual(blood.scripts, ["thps3_layer_blood_on", "thps3_layer_blood_off"]);
    const size = Buffer.alloc(4);
    size.writeInt32LE(10);
    const call = [
        scriptPort.nameTok(checksum("BloodOn"), 0),
        scriptPort.nameTok(checksum("size"), 0),
        new scriptPort.Tok(0x07, Buffer.alloc(0), 0),
        new scriptPort.Tok(0x17, size, 0),
    ];
    const out = blood.rewrites.get(checksum("BloodOn"))!(call);
    assert.equal(out[0]!.name(), checksum("thps3_layer_blood_on"));
    assert.deepEqual(out.slice(1), call.slice(1));
    assert.equal(
        blood.rewrites.get(checksum("BloodOff"))!([scriptPort.nameTok(checksum("BloodOff"), 0)])[0]!.name(),
        checksum("thps3_layer_blood_off"),
    );
    assert.ok(
        blood.ns.includes(
            "script thps3_layer_blood_on {\n    if ! GetGlobalFlag flag=BLOOD_OFF {\n        BloodOn <...>\n",
        ),
    );
    assert.ok(blood.ns.includes("script thps3_layer_blood_off {\n    BloodParticlesOff\n}"));
});

test("the blood commands: the source's own definitions where it has them, still by THUG2's blood setting (round SOURCEBLOOD, D-156)", () => {
    const blood = layerBlood(
        "thps4_layer",
        new Map([
            ["BloodOn", "thps4_set_BloodOn"],
            ["BloodOff", "thps4_set_BloodOff"],
        ]),
    );
    assert.ok(
        blood.ns.includes(
            "script thps4_layer_blood_on {\n    if ! GetGlobalFlag flag=BLOOD_OFF {\n        thps4_set_BloodOn <...>\n",
        ),
    );
    assert.ok(blood.ns.includes("script thps4_layer_blood_off {\n    thps4_set_BloodOff <...>\n}"));
    assert.equal(
        blood.rewrites.get(checksum("BloodOn"))!([scriptPort.nameTok(checksum("BloodOn"), 0)])[0]!.name(),
        checksum("thps4_layer_blood_on"),
    );
    // (one only: the other stays THUG2's stand-in)
    const half = layerBlood("x_layer", new Map([["BloodOn", "x_set_BloodOn"]]));
    assert.ok(half.ns.includes("x_set_BloodOn <...>"));
    assert.ok(half.ns.includes("script x_layer_blood_off {\n    BloodParticlesOff\n}"));
});

test("the source globals only the brought scripts name come with the set, closed over their names (round T4SKIN: THPS4's grind aliases)", () => {
    // script Trick_5050_FS / grind ExtraTricks=Extra_5050_FS GrindBail=FiftyFiftyFall / endscript - as name tokens
    const name = (t: string): Buffer => {
        const b = Buffer.alloc(5);
        b[0] = 0x16;
        b.writeUInt32LE(checksum(t) >>> 0, 1);
        return b;
    };
    const code = Buffer.concat([
        Buffer.from([0x23]),
        name("Trick_5050_FS"),
        Buffer.from([0x01]),
        name("grind"),
        name("Extra_5050_FS"),
        name("FiftyFiftyFall"),
        name("GRINDTAP_TIME"),
        Buffer.from([0x01, 0x24]),
    ]);
    const list = [struct(["Trigger", struct([null, n("InOrder")])], ["Scr", n("Trick_5050_FS")])];
    const globals = new Map<number, QbValue>([
        [checksum("Extra_5050_FS"), n("Extra_FS_Grinds")], // an alias
        [checksum("Extra_FS_Grinds"), list],
        [checksum("FiftyFiftyFall"), [n("Bail_A")]], // THUG2 has one of the name: not taken
        [checksum("GRINDTAP_TIME"), 300], // already in the set: not taken
    ]);
    const taken = new Set([checksum("FiftyFiftyFall"), checksum("GRINDTAP_TIME"), checksum("Trick_5050_FS")]);
    assert.deepEqual(
        scriptDataGlobals([code], globals, (k) => taken.has(k)),
        [checksum("Extra_5050_FS"), checksum("Extra_FS_Grinds")],
    );
});

test("the set's scripts THUG2 hasn't are the career's alone - not the shared kills, the levels' own, THUG2's or the defined (round TRICKSALL)", () => {
    const [a, b, kill, level, thug2, notSource] = [1, 2, 3, 4, 5, 6];
    const out = careerOnlyScripts(
        [notSource, b, a, kill, level, thug2],
        (s) => s === thug2,
        new Set([kill]),
        new Set([level]),
        new Set([a, b, kill, level, thug2]),
    );
    assert.deepEqual(out, [a, b]);
});

test("the pause key's binding binds THUG2's pause key handler (round CAREERPLAY)", () => {
    const n = (s: string) => scriptPort.nameTok(checksum(s), 0);
    const op = (t: number) => new scriptPort.Tok(t, Buffer.alloc(0), 0);
    // SetScreenElementProps {id=root_window event_handlers=[{pad_start skateshop_practice_start_pressed}] replace_handlers}
    const call = [
        n("SetScreenElementProps"),
        op(0x03),
        n("id"),
        op(0x07),
        n("root_window"),
        n("event_handlers"),
        op(0x07),
        op(0x05),
        op(0x03),
        n("pad_start"),
        n("skateshop_practice_start_pressed"),
        op(0x04),
        op(0x06),
        n("replace_handlers"),
        op(0x04),
    ];
    const out = pauseKeyRewrite(call);
    assert.equal(out[10]!.name(), checksum(PAUSE_KEY_HANDLER));
    assert.deepEqual(
        out.filter((_, k) => k !== 10),
        call.filter((_, k) => k !== 10),
    );
    // (another element's pad_start - a menu's - is its own)
    const menu = call.map((t, k) => (k === 4 ? n("current_menu") : t));
    assert.equal(pauseKeyRewrite(menu)[10]!.name(), checksum("skateshop_practice_start_pressed"));
});

test("THPS3's engine pause command as THUG2's pause key binding (round T3TUT4)", () => {
    const n = (x: string) => scriptPort.nameTok(checksum(x), 0);
    assert.deepEqual(Object.keys(ENGINE_PAUSE), ["THPS3"]);
    const names = (toks: scriptPort.Tok[]) => toks.map((t) => t.name());
    assert.deepEqual(names(enginePauseRewrite([n("AllowPause")])), [checksum(PAUSE_ALLOWED)]);
    assert.deepEqual(names(enginePauseRewrite([n("AllowPause"), n("off")])), [checksum(PAUSE_DISALLOWED)]);
});

test("a skater file's script a converted level defines is the layer's, not left to the level (round PUSHPED2)", () => {
    const file = (name: string, scripts: string[]) =>
        ({ name, scripts: new Map(scripts.map((x) => [checksum(x), []])) }) as unknown as QbFile;
    const files = [file("tricks.qb", ["SkaterPushPed", "BigBrake"]), file("sk4_scripts.qb", ["SK3_KillSkater"])];
    const levels = new Set(["SkaterPushPed", "SK3_KillSkater", "Zoo_Lion_Walk"].map(checksum));
    assert.deepEqual(
        [...levelOwnScripts(files, levels)].sort((a, b) => a - b),
        [checksum("SK3_KillSkater"), checksum("Zoo_Lion_Walk")].sort((a, b) => a - b),
    );
});

test("splitSkaterInit (round SHOPCAM): a shop skater script's first SkaterInit a script of its own, the rest its idle", () => {
    const name = (n: string): Buffer => {
        const b = Buffer.alloc(5);
        b[0] = 0x16;
        b.writeUInt32LE(checksum(n) >>> 0, 1);
        return b;
    };
    const nl = Buffer.from([0x01]);
    const code = Buffer.concat([
        Buffer.from([0x23]),
        name("SkateshopAI"),
        nl,
        name("SkaterInit"),
        name("NoEndRun"),
        name("ReturnControl"),
        nl,
        name("BlinkEyes"),
        nl,
        Buffer.from([0x24]),
    ]);
    const split = splitSkaterInit(code, checksum("thps4_set_front_end_skater_init"));
    assert.ok(split);
    assert.deepEqual(
        split.init,
        Buffer.concat([
            Buffer.from([0x23]),
            name("thps4_set_front_end_skater_init"),
            nl,
            name("SkaterInit"),
            name("NoEndRun"),
            name("ReturnControl"),
            nl,
            Buffer.from([0x24]),
        ]),
    );
    assert.deepEqual(
        split.idle,
        Buffer.concat([Buffer.from([0x23]), name("SkateshopAI"), nl, name("BlinkEyes"), nl, Buffer.from([0x24])]),
    );
    // a script that doesn't begin with one (THPS3's SkateShopDummyAI): none
    const plain = Buffer.concat([
        Buffer.from([0x23]),
        name("SkateShopDummyAI"),
        nl,
        name("BlinkEyes"),
        nl,
        Buffer.from([0x24]),
    ]);
    assert.equal(splitSkaterInit(plain, checksum("x")), undefined);
});
