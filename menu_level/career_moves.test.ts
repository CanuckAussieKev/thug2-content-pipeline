// NOT ORIGINAL - career_moves.ts: which of THUG2's moves a ported career's game had (round CAREERMOVES).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import {
    careerMoves,
    careerRules,
    MOVES,
    movesNs,
    NOT_MOVES,
    rulesNs,
    TRICK_NAMESPACE_STARTS,
} from "./career_moves.ts";

const set = (...names: string[]): Set<number> => new Set(names.map(checksum));
const thug2 = new Set(MOVES.flatMap((m) => m.physics ?? []).map(checksum));
test("a move is the game's when its physics.qb has the move's own tuning, or its scripts the move's command", () => {
    const moves = careerMoves(
        set(
            "Spine_Max_Width",
            "Skitch_Max_Distance",
            "Wall_Ride_Gravity",
            "Physics_Brake_Acceleration",
            "Rail_Max_Snap",
        ),
        set("Carplant", "PressureOn"),
        thug2,
        "G",
    );
    const had = (m: string): boolean => moves.find((r) => r.move === m)!.had;
    assert.equal(had("spine_transfer"), true);
    assert.equal(had("skitch"), true);
    assert.equal(had("acid_drop"), false);
    assert.equal(had("wallplant"), false);
    assert.equal(had("vert_wallplant"), false);
    assert.equal(had("sticker_slap"), false);
    assert.equal(had("walking"), false);
    assert.equal(had("focus"), false);
    // (round CAREERTRICKS) no list-made classes: the closed trick namespace decides those moves
    for (const m of ["ground", "air", "revert", "manual", "lip", "flatland", "powerslide"])
        assert.equal(
            moves.find((r) => r.move === m),
            undefined,
            m,
        );
    assert.equal(had("pressure"), true); // (its scripts use PressureOn)
    assert.equal(had("hip_transfer"), false); // (round PHYS4: its scripts don't name SkaterAwardHipTransfer)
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
            "vert_wallplant",
            "sticker_slap",
            "wallpush",
            "natas_spin",
            "point_rail",
            "focus",
            "projectile",
            "created_trick",
            "recover_in_air",
            "turnaround",
            "hip_transfer",
            "walking",
            "freak_out",
            "thug2_hud",
            "thug2_physics",
        ],
    );
    assert.equal(rules.find((r) => r.rule === "wallplant")!.text, "WALLPLANTS");
    // (round T1DIFFS2) the vert wallplant and the sticker slap are classes of their own
    assert.equal(rules.find((r) => r.rule === "sticker_slap")!.text, "STICKER SLAPS");
    assert.match(rulesNs(rules), /^rules=\[\{rule=acid_drop text="ACID DROPS"\} /);
    assert.equal(rulesNs(careerRules(undefined, { hud: false, physics: false })), "");
});

test("every move the engine refuses has words for its rule", () => {
    for (const m of MOVES)
        if (m.refusal === "engine" || m.refusal === "switch") assert.ok(m.rule, `${m.move} has no rule words`);
});

test("a career without physics or tricks of its own has THUG2's moves", () => {
    const moves = careerMoves(undefined, undefined, thug2, "G");
    for (const r of moves) assert.equal(r.had, true, r.move);
    assert.doesNotMatch(movesNs(moves), /switches/);
});

test("every physics name the table uses is THUG2's (a typo would decide nothing)", () => {
    assert.throws(() => careerMoves(set(), undefined, set(), "G"), /isn't in THUG2's physics.qb/);
});

test("a lacked move the engine has no way to refuse is an error, not a move left in", () => {
    assert.throws(() => careerMoves(set(), undefined, thug2, "G"), /lacked push_brake .* no way to refuse/);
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
    for (const s of TRICK_NAMESPACE_STARTS.keys()) {
        assert.equal(seen.get(s), undefined, s);
        assert.equal(NOT_MOVES.get(s), undefined, s);
    }
});
