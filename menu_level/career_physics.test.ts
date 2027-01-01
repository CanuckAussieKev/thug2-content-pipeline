// NOT ORIGINAL - career_physics.ts: a ported career's physics profile from its game's physics.qb.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import {
    BALANCE_RAMP,
    BONK_BACKS_OFF,
    careerPhysics,
    ENGINE_DIFFERENCES,
    ENGINE_FACTS,
    ENGINE_FACTS_WITHDRAWN,
    GOAL_TIMERS_OWN,
    GOALS_LATE,
    LANDING_GAPS,
    LIP_START_CARRIED,
    OBJECT_EXISTS_ZERO,
    OBJECT_SOUND_RANGE,
    RUN_START_RESEED,
    SPARKS_END,
    STATS_BAIL_RESET,
    statIndexOf,
    WAIT_FRAMES_SIXTIETHS,
    WAIT_WHOLE,
    withEngineFacts,
} from "./career_physics.ts";

// A compiled .qb of globals (`name = value` lines), as the games' files are: 0x16 name, 0x07 =, the value; then the
// names' table (0x2B) and the closing 0x00.
type V =
    | number
    | { f: number }
    | { pair: [number, number] }
    | { name: string }
    | { struct: [string | null, V][] }
    | { expr: [V, number, V] }; // ( a <operator token> b )
function qbFile(globals: [string, V][]): Buffer {
    const parts: Buffer[] = [];
    const names = new Set<string>();
    const u32 = (n: number): Buffer => {
        const b = Buffer.alloc(4);
        b.writeUInt32LE(n >>> 0);
        return b;
    };
    const f32 = (n: number): Buffer => {
        const b = Buffer.alloc(4);
        b.writeFloatLE(n);
        return b;
    };
    const name = (n: string): Buffer => {
        names.add(n);
        return Buffer.concat([Buffer.from([0x16]), u32(checksum(n))]);
    };
    const value = (v: V): Buffer => {
        if (typeof v === "number") return Buffer.concat([Buffer.from([0x17]), u32(v)]);
        if ("f" in v) return Buffer.concat([Buffer.from([0x1a]), f32(v.f)]);
        if ("pair" in v) return Buffer.concat([Buffer.from([0x1f]), f32(v.pair[0]), f32(v.pair[1])]);
        if ("name" in v) return name(v.name);
        if ("expr" in v)
            return Buffer.concat([
                Buffer.from([0x0e]),
                value(v.expr[0]),
                Buffer.from([v.expr[1]]),
                value(v.expr[2]),
                Buffer.from([0x0f]),
            ]);
        const inner = v.struct.map(([k, x]) =>
            k === null ? value(x) : Buffer.concat([name(k), Buffer.from([0x07]), value(x)]),
        );
        return Buffer.concat([Buffer.from([0x03]), ...inner, Buffer.from([0x04])]);
    };
    for (const [n, v] of globals) parts.push(Buffer.from([0x01]), name(n), Buffer.from([0x07]), value(v));
    for (const n of names) parts.push(Buffer.from([0x2b]), u32(checksum(n)), Buffer.from(`${n}\0`, "latin1"));
    parts.push(Buffer.from([0x00]));
    return Buffer.concat(parts);
}

const range = (low: number, high: number, stat: string): V => ({
    struct: [
        [null, { pair: [low, high] }],
        [null, { name: stat }],
        ["switch", { name: "standard_switch" }],
    ],
});

const THUG2 = qbFile([
    ["STATS_AIR", 0],
    ["STATS_RUN", 1],
    ["STATS_OLLIE", 2],
    ["STATS_FLIPSPEED", 5],
    ["Skater_Default_Stats", { f: 5 }],
    ["standard_switch", { pair: [0.9, 1] }],
    ["Physics_Air_hang_Stat", { f: 1 }],
    ["Physics_Jump_Speed_Stat", range(414, 450, "STATS_OLLIE")],
    ["Physics_RunTimer_Duration", range(100, 300, "STATS_RUN")],
    ["Skater_Flip_Speed_Stat", range(1.16, 1.3, "STATS_FLIPSPEED")],
]);

test("statIndexOf: the STATS_ constant named as the stat, else the longest that begins it", () => {
    const stats = new Map([
        ["air", 0],
        ["hangtime", 1],
        ["flipspeed", 5],
        ["manual", 9],
    ]);
    assert.equal(statIndexOf("hangtime", stats), 1);
    assert.equal(statIndexOf("flip_speed", stats), 5);
    assert.equal(statIndexOf("manual_balance", stats), 9);
    assert.equal(statIndexOf("run", stats), undefined);
});

test("careerPhysics: the source's values with its names made values; THUG2's stat ranges of stats it lacks fixed", () => {
    const source = qbFile([
        ["STATS_AIR", 0],
        ["STATS_HANGTIME", 1],
        ["STATS_OLLIE", 2],
        ["standard_switch", { pair: [0.8, 1] }],
        ["Physics_Air_Gravity", -1350],
        ["Physics_Air_hang_Stat", range(1, 1.1, "STATS_HANGTIME")],
        ["Physics_Jump_Speed_Stat", range(400, 450, "STATS_OLLIE")],
        ["Some_Camera", { struct: [["name", { name: "cam" }]] }],
    ]);
    const p = careerPhysics(source, THUG2, ["air", "hangtime", "ollie"], "test");
    assert.deepEqual(
        [...p.statIndex],
        [
            ["air", 0],
            ["hangtime", 1],
            ["ollie", 2],
        ],
    );
    // (THUG2's run timer: by STATS_RUN at index 1 - the career's 1 is hangtime: fixed at the default stats, 5 -> 200;
    // the flip speed factor: no flip_speed in the career - 1)
    assert.deepEqual(p.fixed, ["Physics_RunTimer_Duration", "Skater_Flip_Speed_Stat"]);
    assert.match(p.ns, /Physics_Air_Gravity=-1350/);
    assert.match(
        p.ns,
        /Physics_Air_hang_Stat=\{\s*\(1\.0, 1\.100000023841858\)\s*1\s*#[0-9A-F]{8}=\(0\.800000011920929, 1\.0\)/,
    );
    assert.match(
        p.ns,
        /Physics_RunTimer_Duration=\{\s*\(200\.0, 200\.0\)\s*1\s*#[0-9A-F]{8}=\(0\.8999999761581421, 1\.0\)/,
    );
    assert.match(p.ns, /Skater_Flip_Speed_Stat=\{\s*\(1\.0, 1\.0\)\s*5/);
    assert.ok(!p.ns.includes("Some_Camera"));
    assert.ok(!p.ns.includes("STATS_"));
});

test("careerPhysics: a stat the career has at THUG2's index keeps THUG2's range out of the profile", () => {
    const source = qbFile([
        ["STATS_FLIPSPEED", 5],
        ["standard_switch", { pair: [0.8, 1] }],
        ["Physics_Jump_Speed_Stat", range(400, 450, "STATS_FLIPSPEED")],
    ]);
    const p = careerPhysics(source, THUG2, ["flip_speed"], "test");
    assert.ok(!p.fixed.includes("Skater_Flip_Speed_Stat"));
});

test("careerPhysics: the source engine's differences become the profile's engine flags", () => {
    const source = qbFile([["Physics_Air_Gravity", -1350]]);
    const p = careerPhysics(source, THUG2, [], "test", ["no_robot_rail", "bash_counts_every_press"]);
    assert.match(p.ns, /engine=\{\s*no_robot_rail\s+bash_counts_every_press\s*\}/);
    assert.throws(() => careerPhysics(source, THUG2, [], "test", ["not_a_difference"]), /isn't an engine difference/);
    assert.ok(!careerPhysics(source, THUG2, [], "test").ns.includes("engine"));
});

test("careerPhysics: the source game's skater exception list becomes the profile's exception_order (round PHYS17)", () => {
    const source = qbFile([["Physics_Air_Gravity", -1350]]);
    const p = careerPhysics(source, THUG2, [], "test", [], ["Ollied", "GroundGone"]);
    assert.match(p.ns, /exception_order=\[\s*Ollied\s*,?\s*GroundGone\s*\]/);
    assert.ok(!careerPhysics(source, THUG2, [], "test").ns.includes("exception_order"));
});

// (round T3SHOP2, D-121) THPS3 seeded its random streams again at every run's start (ReplayInit), THPS4 never
// - both ended a grind's sparks off the rail
test("withEngineFacts: what a career's game's engine did added, once", () => {
    const thps3Facts = Object.keys(ENGINE_FACTS).filter((fact) => ENGINE_FACTS[fact]?.THPS3 !== undefined);
    const thps4Facts = Object.keys(ENGINE_FACTS).filter((fact) => ENGINE_FACTS[fact]?.THPS4 !== undefined);
    assert.deepEqual(withEngineFacts("thps3", ["no_robot_rail"]), [
        "no_robot_rail",
        RUN_START_RESEED,
        SPARKS_END,
        GOALS_LATE,
        LANDING_GAPS,
        OBJECT_SOUND_RANGE,
        ...thps3Facts,
    ]);
    assert.deepEqual(withEngineFacts("THPS3", [RUN_START_RESEED]), [
        RUN_START_RESEED,
        SPARKS_END,
        GOALS_LATE,
        LANDING_GAPS,
        OBJECT_SOUND_RANGE,
        ...thps3Facts,
    ]);
    assert.deepEqual(withEngineFacts("thps4", ["no_robot_rail", SPARKS_END]), [
        "no_robot_rail",
        SPARKS_END,
        GOALS_LATE,
        GOAL_TIMERS_OWN,
        LANDING_GAPS,
        LIP_START_CARRIED,
        OBJECT_EXISTS_ZERO,
        OBJECT_SOUND_RANGE,
        ...thps4Facts,
    ]);
    assert.deepEqual(withEngineFacts("thug1"), [
        SPARKS_END,
        LIP_START_CARRIED,
        OBJECT_EXISTS_ZERO,
        BALANCE_RAMP,
        BONK_BACKS_OFF,
        STATS_BAIL_RESET,
        WAIT_WHOLE,
        WAIT_FRAMES_SIXTIETHS,
        "air_spin_before_lean",
        "turn_angle_in_place",
        "turn_angle_sums_xyz",
        "bash_counts_every_press",
        "bash_sets_speed",
        "bash_kept_at_reset",
        "rail_overshoot_always_carried",
        "ground_snap_acos_unclamped",
        "frame_end_feeler_plumb",
        "anim_wait_keeps_other_waits",
        "wallride_while_tricking",
        "wallplant_press_tested_last",
        "wallplant_while_tricking",
        "no_late_wallplant",
        "wallride_right_after_wallplant",
        "turn_round_keeps_flip",
        "no_shoulder_spin_delay",
        "vert_target_feeler_from_point",
        "balance_same_type_only",
        "walk_ground_control_scalar",
        "walk_acid_drop_at_once",
        "walk_rotate_upright_on_dismount",
        "walk_uber_frig_stops",
        "ground_turn_ramp_divides",
        "walk_air_steer_keeps_speed",
        "camera_blend_rounds_frame",
        "walk_camera_settles_closer",
        "walk_camera_swing_rounded",
        "rail_jump_triggers_once",
        "vert_wall_turned_face_lost",
        "line_triangle_sums_in_axis_order",
        "square_up_dots_sum_y_x_z",
        "vector_sums_x_y_z",
        "friction_rate_first",
        "acos_in_double",
        "random_range_divides",
        "mph_in_steps",
        "axis_angle_from_stored_cosine",
        "acid_drop_ease_scale_first",
        "wait_anim_time_divides",
    ]);
    // (round T1BAIL) THPS4 states wait_whole_ms in its converter: not added twice
    assert.equal(withEngineFacts("thps4", [WAIT_WHOLE]).filter((f) => f === WAIT_WHOLE).length, 1);
});

const thps3Withdrawn = Object.keys(ENGINE_FACTS_WITHDRAWN).filter(
    (flag) => ENGINE_FACTS_WITHDRAWN[flag]?.THPS3 !== undefined,
);
// (round T3DIFFS1) a flag a converter names that its game was read not to have is taken out; every fact names a
// difference the engine knows
test("withEngineFacts: a withdrawn flag taken out, the facts the engine's", () => {
    assert.ok(thps3Withdrawn.every((flag) => !withEngineFacts("thps3", [flag, "no_robot_rail"]).includes(flag)));
    assert.ok(withEngineFacts("thps4", ["upright_while_rotating"]).includes("upright_while_rotating"));
    for (const flag of [...Object.keys(ENGINE_FACTS), ...Object.keys(ENGINE_FACTS_WITHDRAWN)])
        assert.ok(ENGINE_DIFFERENCES.includes(flag), flag);
    assert.ok(!thps3Withdrawn.some((flag) => ENGINE_FACTS[flag]?.THPS3 !== undefined));
});

// (round T4DIFFS1) every fact names an engine difference
test("ENGINE_FACTS: engine differences only", () => {
    for (const flag of Object.keys(ENGINE_FACTS)) assert.ok(ENGINE_DIFFERENCES.includes(flag), flag);
});

test("careerPhysics: a global's expression as the game's loader evaluates it (round T1PHYS)", () => {
    const source = qbFile([
        ["Physics_Wallplant_Duration", { expr: [{ f: 0.16 }, 0x0d, 1000] }], // THUG1's (0.16 * 1000)
        ["An_Int", { expr: [7, 0x0c, 2] }],
    ]);
    const p = careerPhysics(source, THUG2, [], "test");
    assert.match(p.ns, /Physics_Wallplant_Duration=160\.0(\s|$)/);
    assert.match(p.ns, /An_Int=3(\s|$)/);
});

test("careerPhysics: the source's own skater_physics members are the profile's; its STATS_ the career's stats when it has none (round T1PHYS)", () => {
    const source = qbFile([
        ["STATS_AIR", 0],
        ["STATS_RUN", 1],
        ["STATS_OLLIE", 2],
        ["STATS_FLIPSPEED", 5],
        ["standard_switch", { pair: [0.9, 1] }],
        ["Ground_stick_angle_forward", 45],
        [
            "skater_physics",
            {
                struct: [
                    ["Ground_stick_angle_forward", 60],
                    ["Physics_RunTimer_Duration", range(3, 4, "STATS_RUN")],
                    ["Physics_Air_Gravity", -1350],
                    ["name", { name: "skater" }],
                ],
            },
        ],
    ]);
    const p = careerPhysics(source, THUG2, [], "test");
    assert.match(p.ns, /Physics_Air_Gravity=-1350/);
    assert.match(p.ns, /Physics_RunTimer_Duration=\{\s*\(3\.0, 4\.0\)\s*1/);
    // (a member that is also a global: the global's; a member not a physics value left out)
    assert.equal(p.ns.match(/Ground_stick_angle_forward=/g)?.length, 1);
    assert.match(p.ns, /Ground_stick_angle_forward=45/);
    assert.ok(!/\bname=/.test(p.ns));
    // (THUG2's ranges by stats the game has at THUG2's indexes: none fixed)
    assert.deepEqual(p.fixed, []);
});

// (round TWINTH9) THPS3's and THPS4's objects each had a task of their own, run in the pass that added it: an object made
// after the frame's object walk (a level's, by its load) updated in that frame - their careers only (THUG1 walked its
// objects as THUG2 does: the THUG1 twin is identical from the level's start)
test("withEngineFacts: stick_to_ground_at_once for THPS4 only", () => {
    assert.ok(withEngineFacts("thps4").includes("stick_to_ground_at_once"));
    assert.ok(!withEngineFacts("thps3").includes("stick_to_ground_at_once"));
    assert.ok(!withEngineFacts("thug1").includes("stick_to_ground_at_once"));
});
test("withEngineFacts: level_reset_at_run_start for THPS3 only", () => {
    assert.ok(withEngineFacts("thps3").includes("level_reset_at_run_start"));
    assert.ok(!withEngineFacts("thps4").includes("level_reset_at_run_start"));
    assert.ok(!withEngineFacts("thug1").includes("level_reset_at_run_start"));
});
test("withEngineFacts: new_objects_update_same_frame for THPS3 and THPS4 only", () => {
    assert.ok(withEngineFacts("thps3").includes("new_objects_update_same_frame"));
    assert.ok(withEngineFacts("thps4").includes("new_objects_update_same_frame"));
    assert.ok(!withEngineFacts("thug1").includes("new_objects_update_same_frame"));
});

// (round TWINTH12) THPS4's moving collision follows its model's frame, whose world transform the render makes from the
// local the object wrote from its old position: two updates late - THPS4's career only so far (THPS3's not read yet)
test("withEngineFacts: collision_two_updates_late for THPS4 only", () => {
    assert.ok(withEngineFacts("thps4").includes("collision_two_updates_late"));
    assert.ok(!withEngineFacts("thps3").includes("collision_two_updates_late"));
    assert.ok(!withEngineFacts("thug1").includes("collision_two_updates_late"));
});

// (round TWINTH13) THPS3's friction and rolling friction slow the velocity along its direction, never to rest - THPS3's
// career only (THPS4's are PartyMod's doubles, THUG1's rate first)
test("withEngineFacts: friction_along_direction for THPS3 only", () => {
    assert.ok(withEngineFacts("thps3").includes("friction_along_direction"));
    assert.ok(!withEngineFacts("thps4").includes("friction_along_direction"));
    assert.ok(!withEngineFacts("thug1").includes("friction_along_direction"));
});

// (round TWINTH13) THPS4's vector align sums its dot y, z, x - THPS4's career only (THPS3's 0x0040FA90 calls its flatten,
// x, z, y as THUG2's)
test("withEngineFacts: align_dot_sums_y_z_x for THPS4 only", () => {
    assert.ok(withEngineFacts("thps4").includes("align_dot_sums_y_z_x"));
    assert.ok(!withEngineFacts("thps3").includes("align_dot_sums_y_z_x"));
    assert.ok(!withEngineFacts("thug1").includes("align_dot_sums_y_z_x"));
});

// (round TWINTH13) THPS3 / THPS4 align the ground step's velocity at any speed
test("withEngineFacts: align_velocity_at_any_speed for THPS3 and THPS4", () => {
    assert.ok(withEngineFacts("thps3").includes("align_velocity_at_any_speed"));
    assert.ok(withEngineFacts("thps4").includes("align_velocity_at_any_speed"));
    assert.ok(!withEngineFacts("thug1").includes("align_velocity_at_any_speed"));
});

// (round TWINTH13) THPS3 / THPS4 turn a wall's deflection with a float sine
test("withEngineFacts: wall_deflect_float_sine for THPS3 and THPS4", () => {
    assert.ok(withEngineFacts("thps3").includes("wall_deflect_float_sine"));
    assert.ok(withEngineFacts("thps4").includes("wall_deflect_float_sine"));
    assert.ok(!withEngineFacts("thug1").includes("wall_deflect_float_sine"));
});

// (round TWINTH13) THPS3 / THPS4 step the drawn normal's blend by speed x (frame x 60)
test("withEngineFacts: normal_blend_frames_first for THPS3 and THPS4", () => {
    assert.ok(withEngineFacts("thps3").includes("normal_blend_frames_first"));
    assert.ok(withEngineFacts("thps4").includes("normal_blend_frames_first"));
    assert.ok(!withEngineFacts("thug1").includes("normal_blend_frames_first"));
});

// (round TWINTH14) THPS3 / THPS4 take a turn's last step through the rate; THPS4 sums the turn angle's dot x, y, z
test("withEngineFacts: turn_last_step_through_rate for THPS3 and THPS4, turn_angle_dot_x_y_z for THPS4", () => {
    assert.ok(withEngineFacts("thps3").includes("turn_last_step_through_rate"));
    assert.ok(withEngineFacts("thps4").includes("turn_last_step_through_rate"));
    assert.ok(!withEngineFacts("thug1").includes("turn_last_step_through_rate"));
    assert.ok(withEngineFacts("thps4").includes("turn_angle_dot_x_y_z"));
    assert.ok(!withEngineFacts("thps3").includes("turn_angle_dot_x_y_z"));
    assert.ok(!withEngineFacts("thug1").includes("turn_angle_dot_x_y_z"));
});

// (round TWINTH14) THPS3's side collision tests no state
test("withEngineFacts: side_collision_any_state for THPS3", () => {
    assert.ok(withEngineFacts("thps3").includes("side_collision_any_state"));
    assert.ok(!withEngineFacts("thps4").includes("side_collision_any_state"));
    assert.ok(!withEngineFacts("thug1").includes("side_collision_any_state"));
});

// (round TWINTH15) THPS4's side push distance summed x, y, z
test("withEngineFacts: side_push_distance_x_y_z for THPS4", () => {
    assert.ok(withEngineFacts("thps4").includes("side_push_distance_x_y_z"));
    assert.ok(!withEngineFacts("thps3").includes("side_push_distance_x_y_z"));
    assert.ok(!withEngineFacts("thug1").includes("side_push_distance_x_y_z"));
});

// (round TWINTH16) THPS4's path follower: lengths by its helper (x, y, z), the arc radius short of the node first
test("withEngineFacts: path_lengths_x_y_z and path_arc_radius_short_first for THPS4", () => {
    for (const name of ["path_lengths_x_y_z", "path_arc_radius_short_first"]) {
        assert.ok(withEngineFacts("thps4").includes(name));
        assert.ok(!withEngineFacts("thps3").includes(name));
        assert.ok(!withEngineFacts("thug1").includes(name));
    }
});

// (round TWINTH16) THPS3's skater at a node turned about z, x, y
test("withEngineFacts: hover_spread_fixed for THPS4 (round TWINTH18)", () => {
    assert.ok(withEngineFacts("thps4").includes("hover_spread_fixed"));
    assert.ok(!withEngineFacts("thps3").includes("hover_spread_fixed"));
    assert.ok(!withEngineFacts("thug1").includes("hover_spread_fixed"));
});

test("withEngineFacts: preselect_by_redraw for THPS4 (round TWINTH19)", () => {
    assert.ok(withEngineFacts("thps4").includes("preselect_by_redraw"));
    assert.ok(!withEngineFacts("thps3").includes("preselect_by_redraw"));
    assert.ok(!withEngineFacts("thug1").includes("preselect_by_redraw"));
});

test("withEngineFacts: square_up_while_paused for THPS4 (round TWINTH19)", () => {
    assert.ok(withEngineFacts("thps4").includes("square_up_while_paused"));
    assert.ok(!withEngineFacts("thps3").includes("square_up_while_paused"));
    assert.ok(!withEngineFacts("thug1").includes("square_up_while_paused"));
});

test("withEngineFacts: suspend_as_source for THPS4 only (round TWINTH19)", () => {
    assert.ok(withEngineFacts("thps4").includes("suspend_as_source"));
    assert.ok(!withEngineFacts("thps3").includes("suspend_as_source"));
    assert.ok(!withEngineFacts("thug1").includes("suspend_as_source"));
});

test("withEngineFacts: node_angles_z_x_y for THPS3", () => {
    assert.ok(withEngineFacts("thps3").includes("node_angles_z_x_y"));
    assert.ok(!withEngineFacts("thps4").includes("node_angles_z_x_y"));
    assert.ok(!withEngineFacts("thug1").includes("node_angles_z_x_y"));
});
test("withEngineFacts: goal_clock_is_run_clock and goals_after_objects for THPS3 (round TWINTH23)", () => {
    assert.ok(withEngineFacts("thps3").includes("goal_clock_is_run_clock"));
    assert.ok(!withEngineFacts("thps4").includes("goal_clock_is_run_clock"));
    assert.ok(!withEngineFacts("thug1").includes("goal_clock_is_run_clock"));
    assert.ok(withEngineFacts("thps3").includes(GOALS_LATE));
    assert.ok(!withEngineFacts("thug1").includes(GOALS_LATE));
});
test("withEngineFacts: hover_on_ms_clock for THPS4 only (round TWINTH24)", () => {
    assert.ok(withEngineFacts("thps4").includes("hover_on_ms_clock"));
    assert.ok(!withEngineFacts("thps3").includes("hover_on_ms_clock"));
    assert.ok(!withEngineFacts("thug1").includes("hover_on_ms_clock"));
});

test("withEngineFacts: profile_equals_as_source for THPS3 only (round TWINTH25)", () => {
    assert.ok(withEngineFacts("thps3").includes("profile_equals_as_source"));
    assert.ok(!withEngineFacts("thps4").includes("profile_equals_as_source"));
    assert.ok(!withEngineFacts("thug1").includes("profile_equals_as_source"));
});

test("withEngineFacts: skater_after_level_nodes for THPS3 only (round TWINTH27)", () => {
    assert.ok(withEngineFacts("thps3").includes("skater_after_level_nodes"));
    assert.ok(!withEngineFacts("thps4").includes("skater_after_level_nodes"));
    assert.ok(!withEngineFacts("thug1").includes("skater_after_level_nodes"));
});

test("withEngineFacts: first_update_by_class for THPS3 only (round TWINTH23)", () => {
    assert.ok(withEngineFacts("thps3").includes("first_update_by_class"));
    assert.ok(!withEngineFacts("thps4").includes("first_update_by_class"));
    assert.ok(!withEngineFacts("thug1").includes("first_update_by_class"));
});

test("withEngineFacts: path_step_divides_by_heading for THPS3 only (round TWINTH28)", () => {
    assert.ok(withEngineFacts("thps3").includes("path_step_divides_by_heading"));
    assert.ok(!withEngineFacts("thps4").includes("path_step_divides_by_heading"));
    assert.ok(!withEngineFacts("thug1").includes("path_step_divides_by_heading"));
});

test("withEngineFacts: game_object_script_first for THPS4 only (round PORTGAP 6)", () => {
    assert.ok(withEngineFacts("thps4").includes("game_object_script_first"));
    assert.ok(!withEngineFacts("thps3").includes("game_object_script_first"));
    assert.ok(!withEngineFacts("thug1").includes("game_object_script_first"));
});

test("withEngineFacts: THPS4's chase camera and where its far objects are measured from (round THPS4DRIFT)", () => {
    for (const fact of ["chase_camera_one_probe", "chase_camera_last_drawn_matrix", "viewer_noted_after_objects"]) {
        assert.ok(withEngineFacts("thps4").includes(fact), fact);
        assert.ok(!withEngineFacts("thps3").includes(fact), fact);
        assert.ok(!withEngineFacts("thug1").includes(fact), fact);
    }
});

test("withEngineFacts: path_corner_carry for THPS3 only (round TWINTH28)", () => {
    assert.ok(withEngineFacts("thps3").includes("path_corner_carry"));
    assert.ok(!withEngineFacts("thps4").includes("path_corner_carry"));
    assert.ok(!withEngineFacts("thug1").includes("path_corner_carry"));
});
