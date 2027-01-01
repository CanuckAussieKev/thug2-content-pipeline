// NOT ORIGINAL - a ported career's skater physics and stats (round CAREERPHYSICS): the source game's own physics.qb, put
// in the career's ported_careers entry as `physics` (the engine's game/rider/career_physics.h reads it in place of
// THUG2's while the career runs), and each of the career's stats given its stat index.
//
// The profile is the source game's physics.qb as data, nothing chosen by hand:
//   - every global that is a number, a pair, a stat range ({(low, high) STATS_<x> switch=<pair> limit=<n>}) or a
//     structure of stat ranges (ManualParams, GrindParams, LipParams...) - its cameras (structures of other values) and
//     arrays are not physics; its names made values (STATS_<x> -> its index, standard_switch -> its pair), since
//     THUG2's globals of those names aren't the source game's (STATS_HANGTIME is THUG2's STATS_RUN's index);
//   - THUG2's stat ranges the source game has no value of (its physics.qb: skater_physics' members and the globals) that
//     are scaled by a stat the career hasn't at that index (THUG2's run, or flip_speed in THPS3's career): fixed, since
//     the source game had no such stat. THUG2's FlipTrick (airtricks.qb) multiplies a flip's speed by
//     Skater_Flip_Speed_Stat (GetScriptedStat); a game without that stat played the flip at its own speed (THPS3's
//     FlipTrick: PlayAnim ... speed=<speed>) - the factor 1. Any other such value is held at THUG2's value for the
//     default stats (Skater_Default_Stats).
// A career's stat's index: the source game's STATS_<x> constant for it - the constant whose name (STATS_ dropped) is
// the stat's name without underscores, else the longest that begins it (manual_balance: STATS_MANUAL).

import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Float } from "thug2-level-converter-core/lib/numbers.ts";

export interface PhysicsProfile {
    ns: string; // the profile as a NeverScript structure: {Physics_Air_Gravity=-1350 ...}
    values: number; // how many values it has
    statIndex: Map<string, number>; // a career stat's name -> its index
    fixed: string[]; // THUG2's stat ranges fixed for the career (their names)
    keys: number[]; // (round TWIN7) the names it holds (the engine reads them through it: career_definitions leaves them)
}

// THUG2 values whose use fixes them at a factor of 1 when the source game has no stat for them: THUG2's FlipTrick
// (airtricks.qb) multiplies a flip's speed by Skater_Flip_Speed_Stat; a game without the stat played the flip at its own.
const NEUTRAL_FACTORS: ReadonlySet<number> = new Set([qb.checksum("Skater_Flip_Speed_Stat")]);

const STATS_PREFIX = "stats_";
const SKATER_PHYSICS = qb.checksum("skater_physics");

// (round PHYSDIFF) The ways a source game's engine code differed from THUG2's that the engine can play (src/game/rider/
// career_physics.h EngineDifference, its names in that order): a career's `physics.engine` names some, its converter
// stating each with the source executable's address; they become the profile's `engine` flags.
export const ENGINE_DIFFERENCES: readonly string[] = [
    "wobble_from_manual_params",
    "no_robot_rail",
    "speed_cap_whole_velocity",
    "air_jump_only_in_vert_air",
    "air_lean_in_vert_air",
    "upright_at_any_tilt",
    "bash_counts_every_press",
    "no_brake_while_turning",
    "wallride_no_top_landing",
    "air_spin_before_lean",
    "break_vert_keeps_up_speed",
    "vert_wall_no_lowering",
    "vert_wall_any_normal",
    "air_step_up_when_rising",
    "no_air_side_collision",
    "ceiling_onto_hit",
    "ceiling_unit_off_hit",
    "bonk_backs_off_wall",
    "no_air_ledge_snap",
    "wallride_while_tricking",
    "wall_lean_push_right_time",
    "side_feelers_every_side",
    "wall_ahead_onto_hit",
    "wall_bounce_always_flails",
    "no_rail_corner_transfer",
    "rail_leaves_at_any_face",
    "no_rail_feeler_going_on",
    "rail_overshoot_always_carried",
    "regrind_any_alignment",
    "no_rail_end_distance_check",
    "lip_facing_up_by_allow_angle",
    "rail_velocity_not_levelled",
    "rail_snap_straight_down_unaligned",
    "same_grind_whole_rail",
    "balance_start_by_kind_only",
    "adjust_balance_manual_only",
    "balance_cleared_at_reset",
    "exception_ends_balance",
    "bonk_no_object_push",
    "ground_turn_float_rate",
    "ground_snap_acos_unclamped",
    "upright_while_rotating",
    "spine_lean",
    "turns_before_grind",
    "turn_fixed_rate",
    "flip_mirrors_pose",
    "cheat_frame_time",
    "cheat_slomo",
    "script_after_tricks",
    "wait_since_start",
    "wait_whole_ms",
    "ground_step_runs_on",
    "renderware_collision",
    "ground_kept_at_contact",
    "uber_frig_straight_back",
    "ground_backwards_undoes_turn",
    "turn_angle_acos_unclamped",
    "play_anim_steps_at_once",
    "bash_sets_speed",
    "turn_angle_in_place",
    "gravity_after_spin",
    "static_world_only",
    "exceptions_at_object_step",
    "ped_ai_own_streams",
    "jump_speed_before_take_off",
    "terrain_sound_own_streams",
    "cam_anim_skip_by_skater_input",
    "random_seed_at_run_start",
    "anim_wait_keeps_other_waits",
    "frame_end_feeler_plumb",
    "friction_in_doubles",
    "sparks_end_off_the_rail",
    "goals_after_objects",
    "goal_timers_off_run_clock",
    "landing_frame_keeps_ground_gaps",
    "lip_start_rides_object",
    "object_exists_reads_id_zero",
    "object_sound_range_from_wave",
    "balance_ramped_safe_push",
    "stats_bail_reset_ungated",
    "wait_frames_in_sixtieths",
    "wait_frame_sync",
    "turn_angle_sums_xyz",
    "bash_kept_at_reset",
    "wallride_no_wall_above_test",
    "wallride_no_min_speed",
    "wallride_no_ceiling",
    "wallride_left_in_place",
    "no_free_revert",
    "manual_keeps_braking",
    "straight_down_stop_any_air",
    "balance_buttons_current",
    "grind_start_no_coin_toss",
    "bonk_sound_every_bonk",
    "deflect_copies_display",
    "rail_feeler_move_from_frame_start",
    "corner_feeler_one_lift",
    "skitch_keeps_to_ground",
    "wallride_object_change_skate_off",
    "landing_step_up_no_ride_timer",
    "vert_wall_follow_while_riding",
    "recover_during_spine",
    "anim_wait_unclamped",
    "lip_start_no_gap_scan",
    "balance_frame_scale_last",
    "wallplant_press_tested_last",
    "wallplant_while_tricking",
    "no_late_wallplant",
    "wallride_right_after_wallplant",
    "turn_round_keeps_flip",
    "no_shoulder_spin_delay",
    "spin_buttons_independent",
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
    "wait_anim_time_divides",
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
    "new_objects_update_same_frame",
    "collision_two_updates_late",
    "friction_along_direction",
    "align_dot_sums_y_z_x",
    "align_velocity_at_any_speed",
    "wall_deflect_float_sine",
    "normal_blend_frames_first",
    "turn_last_step_through_rate",
    "turn_angle_dot_x_y_z",
    "side_collision_any_state",
    "side_push_distance_x_y_z",
    "path_lengths_x_y_z",
    "path_arc_radius_short_first",
    "node_angles_z_x_y",
    "hover_spread_fixed",
    "preselect_by_redraw",
    "square_up_while_paused",
    "suspend_as_source",
    "random_part_by_redraw",
    "level_reset_at_run_start",
    "stick_to_ground_at_once",
    "goal_clock_is_run_clock",
    "first_update_by_class",
    "hover_on_ms_clock",
    "profile_equals_as_source",
    "skater_after_level_nodes",
    "path_step_divides_by_heading",
    "path_corner_carry",
    "game_object_script_first",
    "chase_camera_one_probe",
    "chase_camera_last_drawn_matrix",
    "viewer_noted_after_objects",
];

// (round T3SHOP2, port decision D-121) What each source game's executable did with its random streams at a run's start
// - a fact per game, made the engine difference random_seed_at_run_start where it seeded them again (addPhysics adds it
// to the career's `physics.engine`). Here rather than in the converters' PHYSICS_ENGINE until they state it.
export const RUN_START_RANDOM: Readonly<Record<string, { reseeds: boolean; source: string }>> = {
    THPS3: {
        reseeds: true,
        source:
            "ReplayInit (0x004196D0, GameFlow_StartRun) -> 0x00408450 -> 0x00408490: seed_random (0x0040E430) with the " +
            "frames counted since the last run's start (0x00851030, cleared by 0x00409B50) - in a career, every run",
    },
    THPS4: {
        reseeds: false,
        source:
            "seeded once at start-up (0x00530220 -> 0x00402BB0, 0x06680BF3) and by its Randomize command (0x005077E0), " +
            "which none of its scripts runs",
    },
};
export const RUN_START_RESEED = "random_seed_at_run_start";
// Which source games' engines ended a grind's sparks themselves once the skater was off the rail (their grind scripts only
// turn them on) - where; made the engine difference sparks_end_off_the_rail.
export const SPARKS_END_OFF_RAIL: Readonly<Record<string, string>> = {
    THPS3: "the skater update 0x004A9060, after the physics: the sparks' need of the rail, then the state (4)",
    THPS4: "the skater update 0x004CA030: +0x270C (the need), +0x3520 (the state, 4), +0x270D (on) -> TurnOffSkaterSparks",
    // (round T1DIFFS1)
    THUG1:
        "a skater component's update 0x0055C8E0: the need +0x1E8 (SparksOn 0x00517B42, cleared by RailNotRequired at " +
        "0x00517B59), the state (+0x18 of the core, 4) -> sparks off 0x00517B70 (sparks_off while +0x1E9)",
};
export const SPARKS_END = "sparks_end_off_the_rail";
// Which source games' engines updated the goals after the objects and the skater each frame (THUG2: before them) - where;
// made the engine difference goals_after_objects. THPS3 had no goal manager: its run clock, which the goals stand in
// for (goal_clock_is_run_clock), stepped after them (round TWINTH23).
export const GOALS_AFTER_OBJECTS: Readonly<Record<string, string>> = {
    THPS3:
        "one task list, every task at priority 0, the newest first (0x004107E0): the objects (0x00484790 / 0x00489410 / " +
        "0x00494ED0 / 0x00485020) and the " +
        "skater, then the skate module's (0x00436920: the time left's beeps) and the clock module's made at start-up " +
        "(0x0044A1A0: the run clock stepped at 0x0044A38F, then the spawned scripts 0x00428360 - ShouldEndRun)",
    THPS4:
        "one task list, every task at priority 0, the newest first (0x00405DF0): the objects and the skater (0x004B4EA0), " +
        "then the skate module made at start-up (0x004F7BB0 -> 0x004F9280: Game_Update)",
};
export const GOALS_LATE = "goals_after_objects";
// (round COMPTIMER) Which source games' goals ran their time limits apart from the run clock that PauseClock /
// PauseSkaters stop - where; made the engine difference goal_timers_off_run_clock. THPS3 had no goal manager: its run
// clock was its only clock.
export const GOAL_TIMERS_OFF_RUN_CLOCK: Readonly<Record<string, string>> = {
    THPS4:
        "the goal update 0x004E69A0 takes the frame's time (0x00543D70) off the goal's clock (+0x40) unless the goal is " +
        "paused; PauseClock / PauseSkaters set the skate module's +0x3C (0x005033E0), which only its own clock reads",
};
export const GOAL_TIMERS_OWN = "goal_timers_off_run_clock";
// (round ROOFGAP) Which source games' gap checks left the ground out on the frame the skater landed from the air, so a
// trigger plane passed through in that frame (felt after the check) still ended a gap the ground cancels - where; made
// the engine difference landing_frame_keeps_ground_gaps.
export const LANDING_FRAME_KEEPS_GAPS: Readonly<Record<string, string>> = {
    // (round T3DIFFS1)
    THPS3:
        "the gap check 0x004B2C30 counts the ground only with no balance trick and the update's landed mark +0x8743 " +
        "clear (cleared 0x004A879C as the update begins, set 0x004A8AEE when the air step ends on the ground); the " +
        "trigger feeler 0x004A77C0 runs after it",
    THPS4:
        "the gap check 0x004D6330 (called at 0x004C9B2F) counts the ground only with the update's landed mark +0x36D7 " +
        "clear (set at 0x004C9AF4 after the air step); the trigger faces passed through are felt after it (0x004C9BA8)",
};
export const LANDING_GAPS = "landing_frame_keeps_ground_gaps";
// (round SPECIALGAP) Which source games' lip step carried the lip's start along with a moving object (a lip-out on it
// begins where the skater came up, carried with the object, not on the object's rail) - where; made the engine
// difference lip_start_rides_object. THPS3: its skater met no moving object (static_world_only).
export const LIP_START_RIDES_OBJECT: Readonly<Record<string, string>> = {
    THPS4:
        "the lip step 0x004C56E0 adds the ride tracker's move of the frame (0x00505A80, after 0x005057D0) to the " +
        "position and to the lip's start +0x36E8 (0x004C57A1-0x004C57D4), kept at the lip's start (0x004C7635); " +
        "leaving the lip puts the skater there (0x004BC960)",
    // (round T1DIFFS1)
    THUG1:
        "the lip step 0x0056B010 adds the ride's move of the frame (+0x5C of the ride) to the position " +
        "(0x0056B0AF-0x0056B0D5) and to the lip's start +0x258 (0x0056B0E1-0x0056B11A)",
};
export const LIP_START_CARRIED = "lip_start_rides_object";
// (round LIONS2) Which source games' ObjectExists looked up id 0 - the local skater - when it was given no id= (the id
// unnamed, as in THPS4's skutils.qb ped_speech_accept: `if NOT ObjectExists <ped_id> return`) - where; made the engine
// difference object_exists_reads_id_zero (THUG2's is false then). THPS3's scripts never call it without id=. THUG1's (`ObjectExists nixon_timer_box`) does.
export const OBJECT_EXISTS_ID_ZERO: Readonly<Record<string, string>> = {
    THPS4:
        "ObjectExists 0x00428170 looks up (0x004281B9-0x004281F2) whatever its id resolver 0x00475010 gives back - id= " +
        "as a structure, a name or a number, else 0 - with no test that one was found",
    // (round SOUNDDROP) THUG.exe's ObjectExists 0x0041FD90 does the same with its resolver 0x00491660 (0 when the id= key
    // is absent, as for `ObjectExists nixon_timer_box`): it looks up id 0 and takes whatever it finds
    THUG1:
        "ObjectExists 0x0041FD90 looks up (0x0041FDAA-0x0041FDDB) whatever its id resolver 0x00491660 gives back - 0 when " +
        "the id= key is absent - with no test that one was found",
};
export const OBJECT_EXISTS_ZERO = "object_exists_reads_id_zero";
// (round SOUNDDROP) Which source games' object sounds started from the WAVE's own range (its sound-table entry's
// dropoff, 0: the default 1020), the call's dropoff= only going into the playing sound's record for the frame updates -
// where; made the engine difference object_sound_range_from_wave. THUG1 (0x0042F070) starts from the call's, as THUG2.
export const OBJECT_SOUND_RANGE_FROM_WAVE: Readonly<Record<string, string>> = {
    THPS3:
        "the start 0x004C5A90 works the volume out with 0x004C5580 from the table entry's dropoff (0x008E8E58 + 0x20 * " +
        "entry), the call's dropoff (its struct's [2]) only stored in the voice by 0x004C4DA0",
    THPS4:
        "Obj_Playsound 0x00424130 -> 0x00437B00 -> 0x004376F0 with the table entry's +0x10; the call's dropoff only stored " +
        "in the voice by 0x00437100 (read by the positional update 0x004369D0)",
};
export const OBJECT_SOUND_RANGE = "object_sound_range_from_wave";
// (round T1BRAKE) Which source games' balance (a manual's, a grind's...) let a push against the lean ramp in during
// BalanceSafeButtonPeriod - elapsed / period as a float, THUG2's integer division giving no push at all - with their
// own order of the balance's sums - where; made the engine difference balance_ramped_safe_push.
export const BALANCE_RAMPED_SAFE_PUSH: Readonly<Record<string, string>> = {
    THUG1:
        "the balance's frame 0x0050B9C0: the ramp (float)elapsed / (float)period at 0x0050BC10-0x0050BC30 (THUG2's " +
        "0x00579EC2 DIV); the lean's growth stored part by part 0x0050BB0F-0x0050BB7F; the shake rnd(50) / 100.0 0x0050BD97",
};
export const BALANCE_RAMP = "balance_ramped_safe_push";
// (round T1BONK) Which source games' engines are known (from their code, not their converters' PHYSICS_ENGINE lists)
// to have turned the facing along the wall and put the skater back at the hit, Skater_Min_Distance_To_Wall off it, on
// a bonk in the air - where; made the engine difference bonk_backs_off_wall (THPS3 / THPS4 state it in their
// converters).
export const BONK_BACKS_OFF_WALL: Readonly<Record<string, string>> = {
    THUG1:
        "the air's forward collision 0x005666A0: after the velocity along the wall, the facing's y kept, zeroed, the " +
        "facing aligned to the wall and its y put back (0x00566E04-0x00566E33), then the position the hit less the " +
        "collision height's raise (0x00566ED0-0x00566EF0) plus the normal x Skater_Min_Distance_To_Wall " +
        "(0x00566EF5-0x00566F21)",
};
export const BONK_BACKS_OFF = "bonk_backs_off_wall";
// (round T1BAIL) Which source games' stat tracker ran its bail reset (stats_message_bail, the goals not stood on
// cleared) for every skater in every mode - THUG2's only when the tracker is operative (a career, a custom skater...) -
// where; made the engine difference stats_bail_reset_ungated.
export const STATS_BAIL_RESET_UNGATED: Readonly<Record<string, string>> = {
    THUG1:
        "the stat tracker's bail reset 0x0044FC80 (THUG2's 0x0051CA00 without its 0x0051C950 test): " +
        "stats_message_bail run by name, then the goals and the air / jump counts reset",
};
export const STATS_BAIL_RESET = "stats_bail_reset_ungated";
// (round T1BAIL) Which source games' engines are known (from their code - THPS4 states it in its converter) to have
// counted a script's timed wait down in whole ms, each Update taking its frame time truncated - where; made the engine
// difference wait_whole_ms.
export const WAIT_WHOLE_MS: Readonly<Record<string, string>> = {
    THUG1:
        "Wait 0x0051F050 -> 0x0040DBB0 (the length in ms +0x98, the clock at the start +0x94 - its first-Update mark); " +
        "counted by the script's wait update 0x0040D820 case 2: ftol(0x00582D70's frame time x 1000.0) taken off while " +
        "it fits, else done (the first Update only zeroes it)",
};
export const WAIT_WHOLE = "wait_whole_ms";
// (round T1BAIL) Which source games' Wait n frames worked its milliseconds out as n x 1000.0 / 60.0 (THUG2's: n x
// 16.666666F, a ms short when n is a multiple of 3) - where; made the engine difference wait_frames_in_sixtieths.
export const WAIT_FRAMES_IN_SIXTIETHS: Readonly<Record<string, string>> = {
    THUG1:
        "Wait 0x0051F050: frame / frames (0x4A07C332 / 0x019176C5) -> 0x0051F14F-0x0051F18D: the count x 1000.0 " +
        "(0x0066A460) / 60.0 (0x0062EEA8), ftol",
};
export const WAIT_FRAMES_SIXTIETHS = "wait_frames_in_sixtieths";
// (round T1DIFFS1) Engine differences the engine already had (for THPS3 / THPS4, stated in their converters), each with
// the source games now known from their code to have worked so too - where. withEngineFacts adds them.
export const ENGINE_FACTS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
    // (round TWINTH22) a moving object stuck to the ground put at the ground's point at once
    stick_to_ground_at_once: {
        THPS4:
            "every moving object class's vtable +0x54 is 0x004A8600 (Obj_StickToGround calls it at once, 0x004A7237; " +
            "the path follower each frame, 0x004A0D3F): the right row up x at, a line from |DistAbove| x 12 over to " +
            "|DistBelow| x 12 under, the cached triangle (0x0041CFA0) else the world (0x005061B0), the position the hit",
    },
    // (round TWINTH27) the skater updated before the level's node objects
    skater_after_level_nodes: {
        THPS3:
            "every object's task is at priority 0 (0x00410520's argument) and the task list puts a new one before the " +
            "others of its priority (0x004107E0): the skater's (0x00472A00, made at 0x00475D23), made after the level's " +
            "node objects', runs before theirs - a bouncy object (0x004843D0) or a vehicle (0x00484C00) meets the " +
            "skater where he is this frame; THUG2's skater runs at priority -500, after every object",
    },
    // (round TWINTH28) the distance past a path corner's end carried into the next straight
    path_corner_carry: {
        THPS3:
            "the path tick 0x00493EA0 leaves an arc's overshoot in +0xA8 (0x004940C4-0x004940DC) and sets a blend's to " +
            "its along less twice its length (0x00494389-0x004943A7) before 0x00493220 starts the next segment, which " +
            "adds +0xA8 to the new along; THUG2's 0x0046A640 and THPS4's 0x004ABF60 zero it first",
    },
    // (round TWINTH28) a moving object's path step divided by its heading's dot with the path, not multiplied
    path_step_divides_by_heading: {
        THPS3:
            "the path tick 0x00493EA0, called by every moving object's path step 0x0048B200 with its heading (+0x374) " +
            "unless Obj_PathHeading is off, takes the distance / (the segment's direction . the heading) " +
            "(0x00493EC2-0x00493EF6), 1 when the dot is 0 - THUG2's 0x0046A640 and THPS4's 0x004ABF60 multiply: a ped " +
            "facing across its path leaps along it in its first step (foun's freed valve peds, 0.3347 in frame 2)",
    },
    // (round TWINTH24) Obj_Hover's bob phased by the vblank ms clock, not the game clock
    hover_on_ms_clock: {
        THPS4:
            "the moving object update's bob (0x004A1C60-0x004A1CA9) takes its phase from the ms clock 0x00543E40 (the " +
            "vblank count 0x00B1F368 x 1000 / 60) modulo the period - THUG2's 0x00423740 from the game clock " +
            "(0x0044ECE0 + its offset 0x00696D60)",
    },
    // (round TWINTH25, port decision D-29) ProfileEquals asks the current profile when no skater runs the script, and
    // knows trickstyle - the career's pros take their own pick-up sets (SetUpSkaterDefaults)
    profile_equals_as_source: {
        THPS3:
            "ProfileEquals (0x00421440) with no skater object asks profile 0 (0x004385D0(0)) in a game of one player or " +
            "the front end (0x0043A060, is_frontend 0x004342A0), else false - THUG2's 0x005AEF60 is false in a game of " +
            "one player; its test 0x004AD590 knows is_pro, is_custom, trickstyle (the profile's +0x594), is_named, " +
            "stance and body_type - THUG2's 0x0057FED0 no trickstyle",
    },
    // (round TWINTH23) a node object's first update cut short by its class
    first_update_by_class: {
        THPS3:
            "each node object's task marks its first un-suspended call and does less in it: a game object's (0x00489410) " +
            "runs its script (0x00427940) but not the base update 0x0048B630 (+0x3CC), a pedestrian's (0x00494ED0) " +
            "neither (+0x428), a vehicle's (0x00485020 -> 0x00484DB0) its motion 0x00484C00 but no script (+0x3CC)",
    },
    // (round PORTGAP 6) THPS4's part of that: its game objects only
    game_object_script_first: {
        THPS4:
            "a game object's first un-suspended update (its task 0x0049B3C0 -> 0x0049B2E0) runs its script (0x00412B90) " +
            "but not the base update 0x004A1840(1), and only marks +0x6A8 (0 -> 1); a pedestrian's (0x004AE290) and a " +
            "vehicle's (0x004981A0) are whole from the first - so +0x2A4 is 2 on the game objects and 1 on the others " +
            "at a run's first frame, and an object with a move of its own starts it a frame later",
    },
    // (round THPS4DRIFT) the chase camera kept clear of the world as THPS4's
    chase_camera_one_probe: {
        THPS4:
            "the chase camera's update 0x004DA190 (0x004DBB16-0x004DBCDB): one probe (0x005061B0, movables too, the faces " +
            "flagged 0x80 - 0x00505BA0(0, 0x80)) from the point `distance` in front of the camera to it, the camera put at " +
            "0.9 (0x0058ADEC) of the hit's fraction, at least 11.9 out (0x0058B0EC); no probes to its sides and not turned - " +
            "THUG2's 0x004E4360 stops 2 short, at least 13.9 out, and pushes it 8 off side walls; the zoom by a " +
            "look-around's factor put at once (0x004DBFD0 at 0x004DC0A7)",
    },
    // (round THPS4DRIFT) the chase camera turned with the skater's drawn matrix of the frame before
    chase_camera_last_drawn_matrix: {
        THPS4:
            "the skater's update 0x004C8ED0: the camera (0x004C9DA5 -> 0x004C86C0 -> 0x004DA190, reading the drawn matrix " +
            "+0x32F4) before the matrix is renewed at its end (0x004CA030 -> 0x004C5DC0)",
    },
    // (round THPS4DRIFT) where the far objects are measured from noted after the objects, before the goals
    viewer_noted_after_objects: {
        THPS4:
            "the skate module's update 0x004F9280, last of the task list (goals_after_objects): the camera's place copied " +
            "to +0x8DC (0x004F92D8), then Game_Update and the goals",
    },
    // (round TWINTH23) the goals' time limit is the run clock: exact, beeping as the game mode's clock
    goal_clock_is_run_clock: {
        THPS3:
            "no goal manager: the run's time is the game mode's clock - ResetClock (0x0041EBB0 -> 0x00449CE0) and " +
            "UnpauseClock in GameFlow_StartRun, stepped by ftol(frame x 1000) (0x0044A38F), the run over when its whole " +
            "seconds reach the limit (ShouldEndRun 0x00422040 -> 0x00433D40: no 20 ms over, THUG2's 0x00553EA0); the " +
            "time left (the limit - ms x 0.001F) beeps before the step (0x00437D10 -> 0x00437C80: from 10 s, rate 10)",
    },
    // (round TWINTH22) the level reset at every run's start - THPS4.exe's and THUG.exe's GameFlow_StartRun run none
    level_reset_at_run_start: {
        THPS3:
            "gameflow.qb GameFlow_StartRun runs ResetLevel (0x0043A690 -> 0x004397A0) after ReplayInit in every mode but " +
            "the park editor: the clean-up keeping the skaters 0x00438880(1) (every other object deleted, the spawned " +
            "scripts killed 0x00428270), the node array parsed again 0x00419870(0, 0), +0xF2 = 0, the skaters' graffiti " +
            "0x004BFB00",
    },
    // (round TWINTH9)
    new_objects_update_same_frame: {
        THPS3:
            "each object its own task (a bouncy object's 0x00484790 made in 0x00483320, a game object's 0x00489410 in " +
            "0x00489230, a pedestrian's 0x00494ED0 in " +
            "0x00494480, a vehicle's 0x00485020 in 0x004849E0); a task added while the list runs " +
            "(0x004107E0: stamped one pass back, the list marked changed) runs in that pass, the walk 0x004106F0 starting " +
            "again from the front (0x004107A0)",
        THPS4:
            "each object its own task (0x004AE290 - its script update 0x00412B90 at 0x004AE2F1 -, made at 0x004AD0FD); a " +
            "task added while the list runs (0x00405DF0: stamped one pass back, the list marked changed) runs in that " +
            "pass, the walk 0x00405C40 starting again from the front (0x00405DAA): a level's objects, made by its load in " +
            "the front end's spawned scripts (0x00503960, priority -2000), update in the load's frame - THUG2's walk " +
            "(-900, 0x0045F4A0) ran before them",
    },
    // (round TWINTH12)
    collision_two_updates_late: {
        THPS4:
            "a moving object writes its model frame's local transform from its old position (object +0x50; the frame " +
            "+0x60C -> +0x50, local +0x70..) and the frame's world transform (+0xF0.., what its collision reads) is made " +
            "from it only by the render's scene sync (0x005037D0 -> 0x00474A20 at 0x005039F7 -> 0x004729E0, " +
            "0x00472EBB-0x00472F51): the skater's checks in frame k meet a car where it was at the start of frame k - 2 " +
            "(the twin's sch run: K 1738's wall-ahead hit on TRG_Car_Random_South05) - THUG2 places it after each update " +
            "(0x0041C980)",
    },
    // (round TWINTH13)
    friction_along_direction: {
        THPS3:
            "the friction 0x0049E150 (the speed cap's heavy air friction 0x0049E35B, the stance friction 0x0049E3BC) " +
            "takes the velocity x (its squared length, summed x, y, z, / its length, summed z, x, y) x (friction x frame) " +
            "x 60.0 off, never to rest; the rolling friction 0x0049E410 (from 0x0049E550, the frame x 60.0) the velocity " +
            "made unit x rolling friction x that, to rest (0x0049E533) when a component of the change is larger or the " +
            "speed is at or below 0.0001 (0x0049E43E, 0x0049E4C1-0x0049E506) - THUG2's 0x004FE1F0 / 0x004FE730 work it by " +
            "set_length / (frame / length) and stop the skater when the change is longer",
    },
    // (round TWINTH13)
    align_dot_sums_y_z_x: {
        THPS4:
            "the vector align onto a plane 0x004050D0 (the ground step's velocity 0x004BFE87, the ground check's " +
            "0x004BC229 / 0x004BC239 and 17 more) works its flatten inline: the dot (n.y v.y + n.z v.z) + n.x v.x, " +
            "stored (0x00405103-0x00405117), times the normal 0x00402AC0, taken off 0x00405910 - THUG2's 0x004060F0 " +
            "calls its flatten 0x00406080 (x, z, y)",
    },
    // (round TWINTH13)
    align_velocity_at_any_speed: {
        THPS3: "the ground step calls its align 0x0040FA90 at 0x004A21AE with no speed test before (THUG2: above 0.001)",
        THPS4: "the ground step calls its align 0x004050D0 at 0x004BFE87 with no speed test before (THUG2: above 0.001)",
    },
    // (round TWINTH13)
    wall_deflect_float_sine: {
        THPS3: "the wall deflection turns the velocity with its sine stored as a float (0x0049FD83-0x0049FDBD)",
        THPS4: "the wall deflection 0x004BD120 turns the velocity with its sine stored as a float (0x004BD1F0-0x004BD21B)",
    },
    // (round TWINTH13)
    normal_blend_frames_first: {
        THPS3: "the drawn normal's blend steps by Normal_Lerp_Speed x (frame length x 60) (0x0049EBB1-0x0049EBC2)",
        THPS4: "the drawn normal's blend steps by Normal_Lerp_Speed x (frame length x 60) (0x004BBB96-0x004BBBA4)",
    },
    // (round TWINTH14)
    turn_last_step_through_rate: {
        THPS3:
            "a turn's last step - the angle left, smaller than the step - goes through the rate: (angle / frame) " +
            "stored, x frame (the side feelers' turn along the wall 0x004A1E32-0x004A1E44, the slope turn " +
            "0x0049DBA8-0x0049DBBA) - THUG2's 0x005059A3 / 0x00501C3B take the angle itself",
        THPS4:
            "a turn's last step - the angle left, smaller than the step - goes through the rate: (angle / frame) " +
            "stored, x frame (the side feelers' turn along the wall 0x004BFDA5-0x004BFDB7, the slope turn " +
            "0x004BA792-0x004BA7A4) - THUG2's 0x005059A3 / 0x00501C3B take the angle itself",
    },
    // (round TWINTH14)
    turn_angle_dot_x_y_z: {
        THPS4:
            "the turn about an axis 0x00405730 sums the acos's dot product of its unit directions x, y, z " +
            "(0x004058B7-0x004058C9) - THPS3's 0x0040FFB0 (0x004100E5-0x004100F7) and THUG2's x, z, y",
    },
    // (round TWINTH14)
    side_collision_any_state: {
        THPS3:
            "the side collision 0x004A15E0 (from the lateral hits 0x004A1520) tests no state: no return in a wall " +
            "ride, no extra air reach, no wall ride tried or push out of the wall in the air - the ground's way " +
            "whatever the state, as the ground step runs on after the skater goes into the air - THUG2's 0x0050A2C0 " +
            "has those tests",
    },
    // (round TWINTH15)
    side_push_distance_x_y_z: {
        THPS4:
            "the side collision 0x004BF240's push out of a wall in the air measures the hit's distance from the " +
            "feeler's start with its squared length 0x00403940 (x, y, z - at 0x004BF4BB); THUG2's 0x0050A2C0 sums " +
            "the squares z, y, x (0x0050A504-0x0050A51E); the rest of THPS4's side collision is THUG2's",
    },
    // (round TWINTH16)
    path_lengths_x_y_z: {
        THPS4:
            "the path follower (0x004AB2F0-0x004AC91D) measures the segment and the distance along it where its tick " +
            "0x004ABF60 and corner 0x004ABD20 start a segment, and the arc's four lengths (0x004AB450), with its " +
            "squared length 0x00403940 (x, y, z), and the distance left to the node in its corner test 0x004AB930 " +
            "z, x, y (0x004AB9F7-0x004ABA05) - THUG2's 0x00469B00-0x0046AA9F sums them inline z, y, x or x, z, y",
    },
    // (round TWINTH16)
    path_arc_radius_short_first: {
        THPS4:
            "the path follower's arc radius is (short of the node / the bisector) x the half chord (0x004AB450 at " +
            "0x004AB718-0x004AB71C) - THUG2's 0x00469B80 (half chord / bisector) x short of",
    },
    // (round TWINTH16)
    node_angles_z_x_y: {
        THPS3:
            "the skater put at a node 0x0049BCC0 turns its matrix by the node's Angles about z, then x, then y " +
            "(0x0040F090, 0x0040EFE0, 0x0040F030, each times 0x0040F7A0) - as its moving objects 0x0048A7B0 - " +
            "THUG2's 0x0041A730 x, y, z",
    },
    // (round TWINTH18)
    hover_spread_fixed: {
        THPS4:
            "Obj_Hover (0x004A776A) adds Rnd(201) - 100 to its period 1000 / Freq (0x004A77B3-0x004A77CC) - THUG2's " +
            "0x004238D0 period - period / 10 + Rnd(period / 5)",
    },
    // (round TWINTH19)
    preselect_by_redraw: {
        THPS4:
            "PreselectRandomPedestrians (0x00517DA0) draws num parts by Rnd(the list's size), again while the part " +
            "drawn isn't allowed_to_pick (0x00518089-0x005180B5); the pedestrian nodes' own parts out of the draw - " +
            "THUG2's 0x005AB690 draws among the matching parts first (light / tan / dark), then the rest",
    },
    // (round TWINTH19)
    square_up_while_paused: {
        THPS4:
            "the skater update 0x004C8ED0, paused (+0x3258, PausePhysics 0x004CF8E2), only updates the camera " +
            "(0x004C948F-0x004C958D), then squares both physics matrices up about up at its end (0x00403370 at " +
            "0x004C9EB6 / 0x004C9EC9) - THUG2's PausePhysics 0x00517A80 holds the finalize component that does it",
    },
    // (round TWINTH19, the user's decision) THPS3.exe has no suspension by distance: no SuspendDistance,
    // DefaultMovingObjectSuspendDistance or NeverSuspend name or checksum in it
    suspend_as_source: {
        THPS4:
            "moving objects' and peds' updates suspended by the camera's distance: set-up 0x004A01D1-0x004A0358 (a " +
            "Pedestrian or a node with SuspendDistance; DefaultMovingObjectSuspendDistance x 12; 0: lod_dist1 x 12; " +
            "NeverSuspend / NoLOD never), test 0x004A16E0 (x, z, y squared) - THUG2 suspends only in a net game; " +
            "(round TWINTH20) nothing suspended while the skater's camera animation plays (0x004F9280 +0x8D8), and " +
            "a far object keeps its base update (0x004A1840(0): radii, exception step, sounds, model, shadow); " +
            "(round TWINTH25) the test is the object's own, first thing in its task (0x00496A60, 0x004981A0, " +
            "0x004992E0, 0x0049B2E0, 0x004AE290), so a far object doesn't move that frame, and is refused while its " +
            "first-frames counter +0x2A4 isn't 0 (3 from 0x0049F721, 3 and one off from vtable +0x4C 0x004A2240; one " +
            "off per update proper, 0x004A2260 at 0x004A2469)",
    },
    // (round TWINTH20)
    random_part_by_redraw: {
        THPS4:
            "a random ped's randomized part (0x0045E130, from 0x0045FDBA / 0x0045FE78): no random_set filter, " +
            "Rnd(the list's size) drawn again until the part is allow_random and not already_selected - THUG2's " +
            "0x00485E20 draws Rnd(the fresh allowed parts)",
    },
    // THPS4's converter states wait_whole_ms but not this, which round PHYS6 keyed on wait_whole_ms
    wait_frame_sync: {
        THPS4:
            "Wait 0x00507340: 999 frames at 0x0050740E - one off the vblanks its frame loop waited (0x00429180, " +
            "0x004293AD-0x004293C8), 16 ms (0x00412F70) only when none is left",
    },
    air_spin_before_lean: {
        THUG1: "the air step 0x0056BAD0: the spin 0x0055F050 (0x0056BB46) before the lean 0x0055F6A0 (0x0056BB4D)",
    },
    turn_angle_in_place: {
        THUG1:
            "the turn about an axis 0x00406150 makes the axis unit and flattens + makes unit both directions in the " +
            "vectors given (0x0040615A-0x00406182); callers with the skater's rows: 0x0055D7B1 (up), 0x0055F4F3 " +
            "(facing, the ramp's facing), 0x0056402B (facing, up), 0x00562E79 (up), 0x00564EC6 (facing, up)",
    },
    turn_angle_sums_xyz: {
        THUG1:
            "0x00406150: the dot product and the side summed x, y, z and stored (0x004061BA-0x004061EC), the dot clamped " +
            "to [-1, 1] (0x004061F0-0x00406224), acos 0x005F88D0 stored; unit 0x00403820, flatten 0x00405AD0 (dot x, y, z)",
    },
    bash_counts_every_press: {
        THUG1: "the bash count 0x004546D0: every press of kind 1 or 2 counted, no Triangle test",
    },
    bash_sets_speed: {
        THUG1:
            "the trick component's update 0x004555C0 sets the animation speed (0x00431930) to the bash speed " +
            "0x004546D0 every frame while +0x1330 is on - no RunOut test, no 1.5 threshold, no TantrumOff / quick get-up",
    },
    bash_kept_at_reset: {
        THUG1:
            "+0x1330 turned on only by 0x00452080, called only from the trick component's constructor 0x00454850 " +
            "(0x004548B9); the skater's reset leaves it",
    },
    rail_overshoot_always_carried: {
        THUG1:
            "the grind step 0x0056CE20: the overshoot carried along the facing (0x0056DB39 on) with no test of the new " +
            "segment's length",
    },
    ground_snap_acos_unclamped: {
        THUG1: "kept to the ground 0x00568C80: acos 0x005F88D0 at 0x00569081 of the turn unclamped",
        // (round TWINTH20) as the vanilla exe: PartyMod's clamp of that call is its bug (THUG1's precedent), not ported
        THPS4:
            "kept to the ground 0x004BBD40: the static CRT acos 0x00574AD0 at 0x004BC32B of the turn unclamped " +
            "(past 1 the indefinite, _matherr 0x005697E7 returning 0)",
    },
    frame_end_feeler_plumb: {
        THUG1:
            "the end-of-frame ground feeler 0x0055B530: 0.001 (double 0x0062F900) along the up row, 8 (0x0062F8F8) " +
            "above, 4800 (0x0062F8F0) below (0x0055B5D4-0x0055B64D)",
    },
    anim_wait_keeps_other_waits: {
        THUG1:
            "the animation update 0x00431EA0: a channel's WaitAnim (+0x48) whose object's script isn't waiting on an " +
            "animation (0x0040D7D0: wait type +0x9C == 3) is only forgotten (0x00431F57-0x00431F63)",
    },
    wallride_while_tricking: {
        THUG1:
            "the air's forward collision 0x005666A0 tries the wallplant and wall ride (0x00566CB6 / 0x00566CC5) and the " +
            "side collision 0x005693C0 the wall ride (0x005695BE) with no trick or bail test",
    },
    wallride_no_wall_above_test: {
        THPS3:
            "the wall ride start 0x004A32C0 has no feeler between Wall_Ride_Delay's test (0x004A3341) and the angles' " +
            "(0x004A3446): rising with no wall above the hit is no refusal",
    },
    wallride_no_min_speed: {
        THPS3: "the wall ride start 0x004A32C0 reads no Wall_Ride_Min_Speed (not in its exe or its physics.qb)",
    },
    wallride_no_ceiling: {
        THPS3: "the wall ride step 0x004A38C0 makes two collision calls only: ahead 0x004A3EE6, down 0x004A4091",
        THPS4: "the wall ride step 0x004C2670 never calls the ceiling test 0x004BEB80",
    },
    wallride_left_in_place: {
        THPS3: "the wall ride step 0x004A38C0 straightens up and goes to the air where it is (no 18.0 in the function)",
        THPS4: "the wall ride step 0x004C2670 the same (no 18.0 anywhere in its exe)",
    },
    no_free_revert: {
        THPS3:
            "SetSpecialFriction 0x004AFC5D: the index +0x8820 only zeroed by the landed / bailed clears 0x004AF0A7 / " +
            "0x004B0E02 and the reset 0x004AD338; no Physics_Time_Before_Free_Revert",
    },
    manual_keeps_braking: {
        THPS3: "the ground step 0x004A2130 clears the braking flag +0x84C5 in its no-balance branch only (0x004A22D2)",
    },
    straight_down_stop_any_air: {
        THPS3: "the air step's landing 0x004A3047-0x004A3073: x and z 0 and down held -> y 0, no landed-from-vert test",
    },
    balance_buttons_current: {
        THPS3:
            "the input task 0x00498EA0 (before the skater update) -> 0x004B49D0 leaves out the balance trick's buttons by " +
            "its kind +0x464 as it stands",
    },
    grind_start_no_coin_toss: {
        THPS3: "the rail start 0x004A60F0 goes along the rail when the velocity . rail >= 0, no draw",
        THPS4: "the grind start 0x004C6750 goes forwards when 0 <= direction . velocity - no draw",
    },
    bonk_sound_every_bonk: {
        THPS3: "the air bonk 0x004A08A0 plays 0x004AAFF0 at every bonk no trigger took over (0x004A0D43-0x004A0D5F)",
    },
    deflect_copies_display: {
        THPS3: "the wall deflect 0x0049FCB0 turns the physics matrix and copies it whole to the display (0x0049FE73)",
    },
    rail_feeler_move_from_frame_start: {
        THPS3: "the rail step 0x004A4A60: the feeler's move = pos - the old pos +0x28 (0x004A5910-0x004A591D)",
    },
    corner_feeler_one_lift: {
        THPS3: "the wall bounce 0x0049FF00: the corner feeler from pos + the lift once (0x004A0267-0x004A027C)",
        THPS4: "the wall bounce 0x004BD370 starts its corner feeler one lift up (0x004BD82B-0x004BD88E)",
    },
    // (round T4DIFFS1) THPS4's skater differences from THUG2's found by the THPS4 audits (t4audit #1, #5-#7,
    // t4audit2 #11, #13-#16, #18) - the games whose executables had each, and where.
    skitch_keeps_to_ground: {
        THPS4:
            "the ground step 0x004C0594-0x004C05BB runs the ground check 0x004BBD40 skitching once settled (+0x2868 " +
            "clear): Physics_Ground_Snap_Up_SKITCHING / _Down_Skitching (0x004BBDD5, 0x004BC35B), the skitched object's " +
            "collision left out of the feeler (0x004BBE4C -> 0x0041D7AB)",
    },
    wallride_object_change_skate_off: {
        THPS4: "the wall ride step 0x004C2670 pushes 4 (SKATE_OFF) then 5 (SKATE_ONTO) when the object under it changes (0x004C32EC, 0x004C3304)",
    },
    landing_step_up_no_ride_timer: {
        THPS4: "the air step 0x004C0B70 lands after a step-up (0x004BDDF0) when vel.y <= 10 and normal.y >= 0.1 - no ride timer",
    },
    vert_wall_follow_while_riding: {
        THPS4: "the air step 0x004C0B70 follows the vert wall on +0x340C / +0x3404 alone - no riding test",
    },
    recover_during_spine: {
        THPS4: "the recover 0x004B8870 leaves early (0x004B8895-0x004B88C7) only while riding, rising or on a spine transfer",
    },
    anim_wait_unclamped: {
        THPS4: "the skater's WaitAnim member (0x004CF1E0, case 0x74CF5C94) has no limit at the animation's end",
    },
    lip_start_no_gap_scan: {
        THPS4: "the lip start in 0x004C6750 goes from the matrix to trigger 7 and LipTrick - no gap scan",
    },
    balance_frame_scale_last: {
        THPS4:
            "the balance 0x0049CBF0 rounds each term to a float, then scales it by the frame unrounded (0x004B3F10): the " +
            "cheese rate, the lean's two parts (0x0049CCEE-0x0049CD3D), the push (0x0049CE07, 0x0049CE77)",
    },
    // (round T1DIFFS2)
    wallplant_press_tested_last: {
        THUG1:
            "the wallplant 0x005657B0: the Wallplant_Trick press tested after the speed, the approach and the wall " +
            "above - its trigger check 0x004526F0(trick, 1, -1) at 0x00565B60-0x00565B65: unused presses only, marked used",
    },
    wallplant_while_tricking: {
        THUG1: "the air's forward collision 0x005666A0 calls the wallplant 0x005657B0 at 0x00566CB6 with no trick or bail test",
    },
    no_late_wallplant: {
        THUG1:
            "the wallplant 0x005657B0 returns false on no press (0x00565B76): no late window, back-off or re-align; " +
            "the air step 0x0056BAD0 has no countdown",
    },
    wallride_right_after_wallplant: {
        THUG1: "the wall ride's start 0x00565F40 waits Wall_Ride_Delay after the last ride's start (+0x360) only",
    },
    turn_round_keeps_flip: {
        THUG1: "turned round rolling backwards 0x0055EE80: the facing and right rows of both matrices negated, no call",
    },
    no_shoulder_spin_delay: {
        THUG1: "the spin 0x0055F050: +0xA0 / +0x100 held (the other up) spin at once - no time test",
        THPS4: "the spin 0x004B80E0: +0x810 / +0x858 held (the other up) spin at once (0x004B8253 / 0x004B830B)",
        THPS3: "the spin 0x0049C4C0: +0x8540 / +0x8578 held spin at once (0x0049C5D0 / 0x0049C64B)",
    },
    spin_buttons_independent: {
        THPS3:
            "the spin 0x0049C4C0: taps +0x8550 / +0x8588 queue their half turn with no test of the other button " +
            "(0x0049C4F6-0x0049C535); held, each sets the speed - both held, the second's (0x0049C64B) wins",
    },
    vert_target_feeler_from_point: {
        THUG1: "the vert target search 0x0055DF90: the feeler from the point itself (0x0055E1AE-0x0055E1CE) to 4000 below",
    },
    balance_same_type_only: {
        THUG1: "DoBalanceTrick in 0x0055C370: carried on only when Type equals +0x18 (0x0055C73B); no IsATap",
    },
    // (round T1WALK) walking
    walk_ground_control_scalar: {
        THUG1:
            "the walk's ground update 0x00469C50: speed = |velocity| (0x00469C64-0x00469C9A), the ground control " +
            "0x00465380 on it, velocity = facing x speed (0x00469CEA-0x00469D31); in place 0x0046555D-0x00465822 " +
            "(returns, speed kept), skid 0x00465ABA-0x00465B54, facing eased 0x00465881-0x00465AB5, speed " +
            "0x004659DD-0x00465C2B; slope along the facing 0x00462870; the forward lock's push 0x00464BB3-0x00464C2D; " +
            "the clamp keeps RotateLeft / RotateRight 0x00464F80",
    },
    walk_acid_drop_at_once: {
        THUG1: "the walk tick 0x00469EC0: on the ground the acid drop 0x00463810 every frame (0x00469FED-0x00469FF5)",
    },
    walk_rotate_upright_on_dismount: {
        THUG1:
            "get_begin 0x00467270: up.y <= 0.999 sets the turn (0x004672EA-0x004673AF: axis, angle +0x72C, " +
            "rotate_upright_duration +0x728); up.y < 0: 6 along the up and the air (0x004673B5-0x00467437)",
    },
    walk_uber_frig_stops: {
        THUG1:
            "update_ground_below 0x00463340: 1 above to 4800 below (0x004633E2-0x004633F8), the model shaded by it " +
            "(0x00463432); none: the old position, velocity 0, ground, Land (0x004634A4-0x00463512)",
    },
    ground_turn_ramp_divides: {
        THUG1:
            "the ground turn 0x0055E790: the sharp turn's ramp held x rate / 600.0 (the double 0x00646DE0, " +
            "0x0055E865-0x0055E86D), stored as a float (0x0055E873) before the frame's multiply (0x0055E88A)",
    },
    // (round T1VERTOFF)
    walk_air_steer_keeps_speed: {
        THUG1:
            "the walk's air steering 0x00462CF0: the speed along the jump kept when faster than the push asks " +
            "(0x00462EE6-0x00462F00 - no push: target 0, kept), eased otherwise (0x00462F02-0x00462F72); the side " +
            "always eased (0x00462E3D-0x00462E5F); no unsteered flag (get_begin 0x00467270 sets none)",
    },
    // (round TWIN6CAM) the cameras
    camera_blend_rounds_frame: {
        THUG1:
            "the cameras' blend 0x00435F10: seconds x 60.0 (the double 0x0062EEA8) stored as a float (0x00435F1A), the " +
            "blend stored (0x00435F32); its callers the skater camera 0x0044B550 / 0x0044BED0, the walk camera " +
            "0x004615D0 / 0x00461440",
    },
    walk_camera_settles_closer: {
        THUG1:
            "the walk camera 0x004615D0: still only when each row's dot (stored as a float, the third through " +
            "0x00402110) is above the double 0.99989998 (0x0062FEF0) - 0x00461A71-0x00461AEB",
    },
    walk_camera_swing_rounded: {
        THUG1:
            "the walk camera 0x004615D0: the facings' dot and lock_angle's cosine stored (0x00461703-0x0046174E), the " +
            "flat speed stored before and after its root (0x004617A3-0x004617D6), the lerp 0x004610A0 in floats, the " +
            "stick's turn 0x0042F6D0 with its cosine stored",
    },
    rail_jump_triggers_once: {
        THUG1:
            "a jump off a rail runs its TriggerScript once: the rail 0x0056CE20 pushes 2 (TRIGGER_JUMP_OFF) to " +
            "0x00567140 at 0x0056CFD9, the lip 0x0056B010 pushes 9 (TRIGGER_LIP_JUMP) at 0x0056B20A",
        THPS3: "the rail 0x004A4A60 pushes 2 to 0x004A5FF0 at 0x004A4C0F, the lip 0x004A5B70 pushes 9 at 0x004A5BCC",
        THPS4: "the rail 0x004C4030 pushes 2 to 0x004C60A0 at 0x004C4878, the lip 0x004C56E0 pushes 9 at 0x004C590F",
    },
    // (round TWIN13)
    vert_wall_turned_face_lost: {
        THUG1:
            "the air step 0x0056BAD0 follows the vert wall onto the face its feeler finds only when the root of the dot " +
            "of its normal with the wall's (x, z) - stored as a float, the root 0x005F8400 with no fabs - is above 0.02 " +
            "(0x0056C2DC-0x0056C316): a face turned away gives no root and the wall is lost (0x0056C277)",
    },
    // (round TWIN14)
    line_triangle_sums_in_axis_order: {
        THUG1:
            "the line-triangle test 0x00415C70 (the world's, objects' and instances' line tests 0x00419310, " +
            "0x004195D0, 0x0043D360): p, the offset and q stored as floats, the determinant, u and v each summed x, y, " +
            "z, the distance's dot 0x00402110 y, x, z, 1.00001 a double (0x0062E2F8)",
    },
    // (round TWIN14)
    square_up_dots_sum_y_x_z: {
        THUG1:
            "the matrix square-up 0x00404C60 sums its two dot products y, x, z (0x00404C84-0x00404CDD), each stored " +
            "as a float; they choose which row is rebuilt first",
    },
    // (round TWIN15)
    vector_sums_x_y_z: {
        THUG1:
            "the vector library sums its dot products and squared lengths x, y, z, each stored as a float: the " +
            "flatten onto a plane 0x00405AD0 (the ground step's gravity 0x0056E118, the floor align 0x00405B50), " +
            "the projection 0x00405CA0, the change of heading 0x00405C10, the angle between two vectors 0x00405F50 " +
            "(its degrees the double 57.29577791868205, 0x0062D630); set_length 0x00434480 its length and scale as " +
            "floats; the yaw 0x0042F6D0 (the ground turn 0x0055E8C8, 0x0055EDE3, the wall bounce 0x00561A79) its " +
            "sine and cosine as floats; (round TWIN17) the path follower 0x0050FAB0-0x00510C33 its inline squared " +
            "lengths and its distance along the heading (0x005107C4) x, y, z, its arc's radius (half chord x " +
            "short-of) / bisector, its arc's length from the angle stored as a float; the wall deflection's dot " +
            "0x0055ED25 x, y, z",
    },
    // (round TWIN15)
    friction_rate_first: {
        THUG1:
            "the friction 0x0055D100 takes the slowing as (rate x 60.0 x frame) x the squared length " +
            "(0x0055D16F-0x0055D187), the rolling friction 0x0055D860 its scale as (rate x 60.0 x frame) / the length " +
            "(0x0055D8DC-0x0055D8F0), their squared lengths summed x, y, z and stored as floats",
    },
    // (round TWIN17)
    acos_in_double: {
        THUG1:
            "the C runtime's acos 0x005F88D0 (every acos of its engine: the wall deflection 0x0055ED10, the path " +
            "follower's arc 0x0050FAB0, the ground check 0x00568C80, the turn about an axis 0x00406150) takes its " +
            "SSE2 path 0x00602A70 whenever the exceptions are masked, the x87's precision bits not tested " +
            "(0x005F88F8): a double's acos at the 24-bit precision its game ran at",
    },
    // (round TWIN19)
    random_range_divides: {
        THUG1:
            "a script's float RandomRange 0x0040ACA0 divides the span x the pick by the double 32760.0 " +
            "(0x0040AE30, 0x0062E1A8) - THUG2's 0x0046FBD0 multiplies by the float 1/32760",
    },
    mph_in_steps: {
        THUG1:
            "a script's miles an hour become inches a second x 5280 x 12 / 3600 in doubles (0x0043AFF0, 0x0043CEF0, " +
            "0x00457580; back / 12 / 5280 x 60 x 60 at 0x0045FC40) - THUG2's x the floats 63360 and 1/3600",
    },
    axis_angle_from_stored_cosine: {
        THUG1:
            "the rotation about any axis 0x004048C0 normalizes the axis summed x, y, z (0x00403820) and stores the " +
            "C runtime's cosine as a float before 1 - cos - THUG2's 0x00404C60 sums z, y, x and takes FCOS unrounded",
    },
    acid_drop_ease_scale_first: {
        THUG1:
            "the acid drop's turn eases ((-2 x t) x t) x (t - 1.5) (0x0055F86C) - THUG2's 0x00504A60 " +
            "((t - 1.5) x t) x t x -2",
    },
    wait_anim_time_divides: {
        THUG1:
            "the animation's member functions 0x004329E0: WaitAnim frames / 60.0 (0x0062EEA8), ms / 1000.0 " +
            "(0x0066A460), a percentage's range x n / 100.0 (0x0062EA00), stored as a float (0x00432D10-0x00432D64); " +
            "0x922E7D14's frames / 60.0 (0x00432F57-0x00432F61)",
    },
};
// (round T3DIFFS1) Engine differences a converter's PHYSICS_ENGINE names that its game's code was read NOT to have
// since - where; taken out of the career's flags (until the converter drops them).
export const ENGINE_FACTS_WITHDRAWN: Readonly<Record<string, Readonly<Record<string, string>>>> = {
    upright_while_rotating: {
        THPS3:
            "the upright 0x0049CE20 returns at once while a Rotate x / z turn runs (+0x3DD / +0x3FC, " +
            "0x0049CE2A-0x0049CE40; set by Rotate at 0x004B114C / 0x004B11AE) - as THUG2's caller",
    },
};
// The career's engine flags with its game's facts above added.
export function withEngineFacts(game: string, engine: readonly string[] = []): string[] {
    const source = game.toUpperCase();
    const facts = [
        ...(RUN_START_RANDOM[source]?.reseeds ? [RUN_START_RESEED] : []),
        ...(SPARKS_END_OFF_RAIL[source] !== undefined ? [SPARKS_END] : []),
        ...(GOALS_AFTER_OBJECTS[source] !== undefined ? [GOALS_LATE] : []),
        ...(GOAL_TIMERS_OFF_RUN_CLOCK[source] !== undefined ? [GOAL_TIMERS_OWN] : []),
        ...(LANDING_FRAME_KEEPS_GAPS[source] !== undefined ? [LANDING_GAPS] : []),
        ...(LIP_START_RIDES_OBJECT[source] !== undefined ? [LIP_START_CARRIED] : []),
        ...(OBJECT_EXISTS_ID_ZERO[source] !== undefined ? [OBJECT_EXISTS_ZERO] : []),
        ...(OBJECT_SOUND_RANGE_FROM_WAVE[source] !== undefined ? [OBJECT_SOUND_RANGE] : []),
        ...(BALANCE_RAMPED_SAFE_PUSH[source] !== undefined ? [BALANCE_RAMP] : []),
        ...(BONK_BACKS_OFF_WALL[source] !== undefined ? [BONK_BACKS_OFF] : []),
        ...(STATS_BAIL_RESET_UNGATED[source] !== undefined ? [STATS_BAIL_RESET] : []),
        ...(WAIT_WHOLE_MS[source] !== undefined ? [WAIT_WHOLE] : []),
        ...(WAIT_FRAMES_IN_SIXTIETHS[source] !== undefined ? [WAIT_FRAMES_SIXTIETHS] : []),
        ...Object.entries(ENGINE_FACTS)
            .filter(([, games]) => games[source] !== undefined)
            .map(([fact]) => fact),
    ];
    const withdrawn = (flag: string): boolean => ENGINE_FACTS_WITHDRAWN[flag]?.[source] !== undefined;
    return [...engine.filter((flag) => !withdrawn(flag)), ...facts.filter((fact) => !engine.includes(fact))];
}

const isNumber = (v: qb.QbValue): boolean => typeof v === "number" || v instanceof Float;
const isPair = (v: qb.QbValue): v is qb.Vector => v instanceof qb.Vector && v.kind === "pair";
// A stat range: a structure with an unnamed pair (the range).
const isStatRange = (v: qb.QbValue): v is qb.Struct =>
    v instanceof qb.Struct && v.entries.some(([k, x]) => k === null && isPair(x));
const isRangeSet = (v: qb.QbValue): v is qb.Struct =>
    v instanceof qb.Struct && v.entries.length > 0 && v.entries.every(([k, x]) => k !== null && isStatRange(x));

interface Globals {
    file: qb.QbFile;
    byName: Map<number, qb.QbValue>;
    stats: Map<string, number>; // STATS_<x> (lower, without STATS_) -> index
}

function readGlobals(data: Uint8Array, label: string): Globals {
    const file = new qb.QbFile(data, label);
    const byName = new Map<number, qb.QbValue>();
    const stats = new Map<string, number>();
    for (const [name, value] of file.globals) {
        byName.set(name.value, value);
        const text = file.names.get(name.value)?.toLowerCase();
        if (text?.startsWith(STATS_PREFIX) && typeof value === "number")
            stats.set(text.slice(STATS_PREFIX.length), value);
    }
    return { file, byName, stats };
}

// The index of a career's stat: its game's STATS_<x> for it (see the head), or undefined.
export function statIndexOf(stat: string, stats: ReadonlyMap<string, number>): number | undefined {
    const squashed = stat.replaceAll("_", "").toLowerCase();
    if (stats.has(squashed)) return stats.get(squashed);
    let best: string | undefined;
    for (const name of stats.keys()) {
        if (squashed.startsWith(name) && (best === undefined || name.length > best.length)) best = name;
    }
    return best === undefined ? undefined : stats.get(best);
}

// A value with the source file's names made values: a stat range's STATS_<x> its index, a named pair its pair.
function resolved(value: qb.QbValue, g: Globals, where: string): qb.QbValue {
    if (value instanceof qb.Expr) return evaluated(value, g, where);
    if (value instanceof qb.Name) {
        const target = g.byName.get(value.value);
        if (target === undefined || !(isNumber(target) || isPair(target)))
            throw new Error(
                `${g.file.name}: ${where} names ${qb.nameText(value.value, g.file.names)}, not a number or pair`,
            );
        return target;
    }
    if (value instanceof qb.Struct) {
        return new qb.Struct(value.entries.map(([k, v]) => [k, resolved(v, g, where)] as qb.Entry));
    }
    return value;
}

// (round T1PHYS) A global's expression as the game's loader evaluates it when it reads the file (THUG2's
// parse_expression - its loader for a global whose value starts with `(`): THUG1's `Physics_Wallplant_Duration =
// (0.16 * 1000)` is 160. Integers stay integers (their / truncates); with a float in it, it's a float - worked in
// double, kept as a float (the evaluator's multiply_values / divide_values / add_values / subtract_values).
function evaluated(value: qb.Expr, g: Globals, where: string): number | Float {
    const operand = (v: qb.QbValue): number | Float => {
        const r = resolved(v, g, where);
        if (typeof r === "number" || r instanceof Float) return r;
        throw new Error(`${g.file.name}: ${where}'s expression has ${qb.toNs(v, g.file.names)}, not a number`);
    };
    const a = operand(value.left);
    const b = operand(value.right);
    if (typeof a === "number" && typeof b === "number") {
        if (value.op === "/" && b === 0) throw new Error(`${g.file.name}: ${where}'s expression divides by 0`);
        const ints: Record<string, number> = { "+": a + b, "-": a - b, "*": Math.imul(a, b), "/": Math.trunc(a / b) };
        return ints[value.op]! | 0;
    }
    const x = typeof a === "number" ? a : a.value;
    const y = typeof b === "number" ? b : b.value;
    const reals: Record<string, number> = { "+": x + y, "-": x - y, "*": x * y, "/": x / y };
    return new Float(Math.fround(reals[value.op]!));
}

// THUG2's stat range at `stat` (the default stats): low + (high - low) * stat / 10, as the engine's get_scaled_value.
function rangeAt(range: qb.Struct, stat: number): number {
    const pair = range.entries.find(([k, x]) => k === null && isPair(x))![1] as qb.Vector;
    const [low, high] = pair.values as [number, number];
    return Math.fround(Math.fround(high - low) * stat * Math.fround(0.1) + low);
}

// The profile's `engine` structure: each difference a bare flag.
function engineFlags(engine: readonly string[]): qb.Struct {
    return new qb.Struct(engine.map((n) => [null, new qb.Name(qb.checksum(n))] as qb.Entry));
}

// The career's physics from its game's physics.qb (`source`) and THUG2's (`thug2`), for its stats (`stats`: names).
export function careerPhysics(
    source: Uint8Array,
    thug2: Uint8Array,
    stats: readonly string[],
    label: string,
    engine: readonly string[] = [],
    exceptions: readonly string[] = [],
): PhysicsProfile {
    const g = readGlobals(source, label);
    const t = readGlobals(thug2, "THUG2 physics.qb");
    const statIndex = new Map<string, number>();
    for (const stat of stats) {
        const index = statIndexOf(stat, g.stats);
        if (index !== undefined) statIndex.set(stat, index);
    }
    const entries: qb.Entry[] = [];
    const physicsValue = (v: qb.QbValue): boolean =>
        isNumber(v) || isPair(v) || isStatRange(v) || isRangeSet(v) || v instanceof qb.Expr;
    for (const [name, value] of g.file.globals) {
        const text = g.file.names.get(name.value)?.toLowerCase() ?? "";
        if (text.startsWith(STATS_PREFIX)) continue; // (the stat indexes: made values above)
        const where = qb.nameText(name.value, g.file.names);
        if (physicsValue(value)) entries.push([name, resolved(value, g, where)]);
    }
    // (round T1PHYS) A source game whose physics.qb has a skater_physics structure of its own (THUG1's - THUG2's form,
    // its members the skater's physics structure's): its members are the profile's too. The engine reads the skater's
    // structure as THUG2's skater_physics with the profile's values on top (career_physics.cpp use), so THUG1's
    // Ground_stick_angle_forward 60 replaces THUG2's 30 there. A member that is also a global of the file: the global's.
    const sourceSkater = g.byName.get(SKATER_PHYSICS);
    if (sourceSkater instanceof qb.Struct) {
        for (const [key, value] of sourceSkater.entries) {
            if (key === null || g.byName.has(key.value) || !physicsValue(value)) continue;
            entries.push([key, resolved(value, g, `skater_physics.${qb.nameText(key.value, g.file.names)}`)]);
            g.byName.set(key.value, value);
        }
    }
    // THUG2's stat ranges the source game hasn't, by a stat the career hasn't at that index. (round T1PHYS) A career
    // with no stats of its own plays THUG2's - its game's STATS_<x> are its stats (THUG1's are THUG2's).
    const thug2Stat = new Map<number, string>([...t.stats].map(([n, i]) => [i, n]));
    const careerStat = new Map<number, string>(
        stats.length
            ? [...statIndex].map(([n, i]) => [i, n.replaceAll("_", "").toLowerCase()])
            : [...g.stats].map(([n, i]) => [i, n]),
    );
    const defaults = t.byName.get(qb.checksum("Skater_Default_Stats"));
    const defaultStat = typeof defaults === "number" ? defaults : defaults instanceof Float ? defaults.value : 5;
    const fixed: string[] = [];
    const thug2Ranges: [number, qb.Struct][] = [];
    for (const [name, value] of t.file.globals) {
        if (isStatRange(value)) thug2Ranges.push([name.value, value]);
        if (name.value === SKATER_PHYSICS && value instanceof qb.Struct)
            for (const [k, v] of value.entries) if (k !== null && isStatRange(v)) thug2Ranges.push([k.value, v]);
    }
    const seen = new Set<number>();
    for (const [name, range] of thug2Ranges) {
        if (seen.has(name) || g.byName.has(name)) continue;
        seen.add(name);
        const statName = range.entries.find(([k, x]) => k === null && x instanceof qb.Name)?.[1];
        const index = statName instanceof qb.Name ? t.byName.get(statName.value) : undefined;
        if (typeof index !== "number") continue;
        const thug2Name = thug2Stat.get(index);
        const careers = careerStat.get(index);
        if (thug2Name !== undefined && careers !== undefined && careers.startsWith(thug2Name)) continue; // (same stat)
        const value = NEUTRAL_FACTORS.has(name) ? 1 : rangeAt(range, defaultStat);
        const fixedRange = new qb.Struct([
            [null, new qb.Vector("pair", [value, value])],
            [null, index],
            ...range.entries
                .filter(([k]) => k !== null)
                .map(([k, v]) => [k, resolved(v, t, qb.nameText(name, t.file.names))] as qb.Entry),
        ]);
        entries.push([new qb.Name(name), fixedRange]);
        fixed.push(t.file.names.get(name) ?? qb.nameText(name, t.file.names));
    }
    // (round PHYSDIFF) the source engine's code differences: engine={<flag> ...}
    for (const flag of engine) {
        if (!ENGINE_DIFFERENCES.includes(flag)) throw new Error(`${label}: "${flag}" isn't an engine difference`);
    }
    if (engine.length) entries.push([new qb.Name(qb.checksum("engine")), engineFlags(engine)]);
    // (round PHYS17) the source game's skater exception list, in its order: exception_order=[<event> ...] (the order
    // exceptions_at_object_step runs the reached ones in)
    if (exceptions.length)
        entries.push([new qb.Name(qb.checksum("exception_order")), exceptions.map((n) => new qb.Name(qb.checksum(n)))]);
    const names = new Map([
        ...t.file.names,
        ...g.file.names,
        ...[...engine, "engine", ...exceptions, "exception_order"].map((n) => [qb.checksum(n), n] as const),
    ]);
    const ns = qb.toNs(new qb.Struct(entries), names, 2).trimStart();
    const keys = entries.flatMap(([k]) => (k === null ? [] : [k.value]));
    return { ns, values: entries.length, statIndex, fixed, keys };
}
