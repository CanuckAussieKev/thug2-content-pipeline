// NOT ORIGINAL - career_moves.ts: which of THUG2's moves a ported career's game had (round CAREERMOVES).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { careerMoves, careerRules, MOVES, movesNs, NOT_MOVES, rulesNs } from "./career_moves.ts";

const set = (...names: string[]): Set<number> => new Set(names.map(checksum));
const thug2 = new Set(MOVES.flatMap((m) => m.physics ?? []).map(checksum));
const entry = (...flags: string[]): Struct =>
    new Struct([
        [new Name(checksum("Trigger")), new Struct([])],
        ...flags.map((f): [null, QbValue] => [null, new Name(checksum(f))]),
    ]);

test("a move is the game's when its physics.qb has the move's own tuning, or its trick set the move's list", () => {
    const tricks = new Map<number, QbValue>([
        [checksum("Reverts"), [entry()]],
        [checksum("ManualTricks"), []],
        [
            checksum("GroundTricks"),
            [
                entry(),
                new Struct([
                    [new Name(checksum("Params")), new Struct([[null, new Name(checksum("PowerSlide"))]])],
                    [new Name(checksum("Trigger")), new Struct([])],
                ]),
            ],
        ],
    ]);
    const moves = careerMoves(
        set("Spine_Max_Width", "Skitch_Max_Distance", "Wall_Ride_Gravity", "Physics_Brake_Acceleration"),
        new Map([...tricks, [checksum("GrindTricks"), [entry()]]]),
        set("Carplant", "PressureOn"),
        thug2,
        "G",
    );
    const had = (m: string): boolean => moves.find((r) => r.move === m)!.had;
    assert.equal(had("spine_transfer"), true);
    assert.equal(had("skitch"), true);
    assert.equal(had("acid_drop"), false);
    assert.equal(had("wallplant"), false);
    assert.equal(had("walking"), false);
    assert.equal(had("focus"), false);
    assert.equal(had("revert"), true);
    assert.equal(had("manual"), false); // (an empty list)
    assert.equal(had("lip"), false); // (no list)
    assert.equal(had("powerslide"), true);
    assert.equal(had("pressure"), true); // (its scripts use PressureOn)
    assert.equal(had("freak_out"), false);
    assert.equal(had("created_trick"), false);
    assert.match(moves.find((r) => r.move === "skitch")!.evidence, /G physics.qb Skitch_Max_Distance/);
    assert.match(movesNs(moves), /^moves=\{acid_drop=0 spine_transfer=1 skitch=1 wallplant=0 /);
    // THUG2's own off switches of the lacked script-started moves
    assert.match(movesNs(moves), / switches=\{walking=FLAG_EXPERT_MODE_NO_WALKING freak_out=TANTRUM_OFF\}\}$/);
    // (round CAREERRULES) a rule for each lacked move the engine refuses - not for a list-made one - then the HUD and physics
    const rules = careerRules(moves, { hud: true, physics: true });
    assert.deepEqual(
        rules.map((r) => r.rule),
        [
            "acid_drop",
            "wallplant",
            "wallpush",
            "natas_spin",
            "point_rail",
            "focus",
            "projectile",
            "created_trick",
            "walking",
            "freak_out",
            "thug2_hud",
            "thug2_physics",
        ],
    );
    assert.equal(rules.find((r) => r.rule === "wallplant")!.text, "STICKER SLAP");
    assert.match(rulesNs(rules), /^rules=\[\{rule=acid_drop text="ACID DROPS"\} /);
    assert.equal(rulesNs(careerRules(undefined, { hud: false, physics: false })), "");
});

test("every move the engine refuses has words for its rule", () => {
    for (const m of MOVES)
        if (m.refusal === "engine" || m.refusal === "switch") assert.ok(m.rule, `${m.move} has no rule words`);
});

test("a career without physics or tricks of its own has THUG2's moves", () => {
    const moves = careerMoves(undefined, undefined, undefined, thug2, "G");
    for (const r of moves) assert.equal(r.had, true, r.move);
    assert.doesNotMatch(movesNs(moves), /switches/);
});

test("every physics name the table uses is THUG2's (a typo would decide nothing)", () => {
    assert.throws(() => careerMoves(set(), undefined, undefined, set(), "G"), /isn't in THUG2's physics.qb/);
});

test("a lacked move the engine has no way to refuse is an error, not a move left in", () => {
    assert.throws(() => careerMoves(set(), undefined, undefined, thug2, "G"), /lacked push_brake .* no way to refuse/);
});

test("every start point is claimed once, and each switch / engine move says how it is refused", () => {
    const seen = new Map<string, string>();
    for (const m of MOVES) {
        for (const s of m.starts) {
            assert.match(s, /^(ex|script|member|list|engine):/, s);
            if (!s.startsWith("list:")) {
                assert.equal(seen.get(s), undefined, `${s}: ${seen.get(s)} and ${m.move}`);
                seen.set(s, m.move);
            }
        }
        assert.equal(m.refusal === "switch", m.switchFlag !== undefined, m.move);
    }
    for (const s of NOT_MOVES.keys()) assert.equal(seen.get(s), undefined, s);
});
