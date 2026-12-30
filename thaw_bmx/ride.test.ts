// NOT ORIGINAL - tests of the BMX ride scripts (tools/pipeline/thaw_bmx/ride.ts) and the pause menu item (install.ts), with
// synthetic data (no game files) - but rideScripts' text holds THAW's bike scripts, made from the user's THAW
// (bike_scripts.ts): those tests run only where THAW is installed (C:\Games\THAW, or THAW_DIR), skipped otherwise.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { checksum, Name, type QbValue, Struct, Vector } from "thug2-level-converter-core/level_port/qb.ts";
import { DECOMP } from "thug2-level-converter-core/lib/decomp.ts";
import { findInstall } from "thug2-level-converter-core/lib/install.ts";
import * as thaw from "thug2-thaw-level-converter/thaw/thaw.ts";
import {
    bailBikeComponents,
    bikeGlobals,
    localStrings,
    readThawBike,
    SOUNDS,
    soundPaths,
    ThawScripts,
} from "./bike_scripts.ts";
import { namedAnimations, OUR_MEMBERS, unknownAnimations } from "./check.ts";
import { addPauseItem, MANIFEST, STAGING } from "./install.ts";
import * as ride from "./ride.ts";

function names(...texts: string[]): Map<number, string> {
    return new Map(texts.map((t) => [checksum(t), t]));
}

function globals(entries: Record<string, QbValue>): {
    get(name: string): QbValue | undefined;
} {
    return { get: (name: string) => entries[name] };
}

const cameraStruct = (behind: number): Struct =>
    new Struct([
        [new Name(checksum("behind")), behind],
        [new Name(checksum("above")), 3.5],
    ]);

test("physicsText: THAW's bicycle_physics and bike cameras under our names, the array in THAW's order", () => {
    const physics = new Struct([
        [new Name(checksum("Physics_Rolling_Friction")), 0.5],
        [
            new Name(checksum("Skater_Max_Speed_Stat")),
            new Struct([
                [null, new Vector("pair", [625, 800])],
                [null, new Name(checksum("STATS_SPEED"))],
                [new Name(checksum("switch")), new Name(checksum("no_switch"))],
            ]),
        ],
    ]);
    const thaw = globals({
        bicycle_physics: physics,
        Skater_Camera_Bike_Near: cameraStruct(7),
        Skater_Camera_Bike_Medium: cameraStruct(10),
        Skater_Camera_Bike_Far: cameraStruct(14),
        Skater_Camera_Bike_Medium_LTG: cameraStruct(12),
        Skater_Camera_Bike_Array: [
            new Name(checksum("Skater_Camera_Undefined")),
            new Name(checksum("Skater_Camera_Bike_Near")),
            new Name(checksum("Skater_Camera_Bike_Medium")),
            new Name(checksum("Skater_Camera_Bike_Far")),
            new Name(checksum("Skater_Camera_Bike_Medium_LTG")),
        ],
        Normal_Lerp_Speed_Bike: 0.5,
        bike_forward_jump_boost: 100,
        stall_slip_time: 130,
    });
    const text = ride.physicsText(
        thaw,
        names(
            "Physics_Rolling_Friction",
            "Skater_Max_Speed_Stat",
            "STATS_SPEED",
            "no_switch",
            "behind",
            "above",
            "Skater_Camera_Undefined",
        ),
    );
    assert.match(text, /^thaw_bicycle_physics = \{\n {4}Physics_Rolling_Friction=0\.5\n/);
    // (`switch` is a NeverScript keyword: written as its checksum's bytes)
    assert.match(text, /#E7B41690=no_switch/);
    assert.match(text, /\nthaw_bmx_camera_medium = \{\n {4}behind=10\n/);
    assert.match(
        text,
        /\nthaw_bmx_camera_array = \[Skater_Camera_Undefined, thaw_bmx_camera_near, thaw_bmx_camera_medium, thaw_bmx_camera_far, thaw_bmx_camera_medium_ltg\]\n/,
    );
    // (phase 3: THAW's globals the bike's physics reads, under THAW's names)
    assert.match(text, /\nNormal_Lerp_Speed_Bike = 0\.5\nbike_forward_jump_boost = 100\nstall_slip_time = 130\n$/);
    assert.throws(() => ride.physicsText(globals({}), names()), /no bicycle_physics/);
});

// The user's THAW, when there is one (the ride scripts' THAW part is made from it).
const THAW = findInstall(process.env["THAW_DIR"] ?? "C:\\Games\\THAW", "thaw");
const NO_THAW = !THAW && "needs the user's THAW (C:\\Games\\THAW or THAW_DIR): THAW's bike scripts are made from it";
let rideText: string | null = null;
function rideScripts(): string {
    rideText ??= ride.rideScripts(new ThawScripts(path.join(THAW!, "data", "pak", "qb.pak.wpc"), THAW!));
    return rideText;
}

const scriptNames = (text: string): Set<string> =>
    new Set([...text.matchAll(/\nscript (\w+)(?: [^{\n]*)? \{/g)].map((m) => m[1]!));

// THAW's first-line defaults (BIKE_OLLIE's JumpHeight = 380 ...): in the header, where ns.exe compiles them as the
// script's defaults the caller's arguments override - never as body lines, which would run as assignments over them
// (the stall's `BIKE_OLLIE JumpHeight=0` became a second jump of 380).
const THAW_DEFAULTS: Readonly<Record<string, string>> = {
    BIKE_OLLIE: "JumpHeight=380",
    bike_grab_trick: "speed=1.0",
    bike_grab_trick2: "speed=1.0",
    BikeStallTrick: "speed=1.0 Type=grind",
    BIKE_GRIND: "ButtonA=",
    bike_manual: "score=100",
    bike_wallplant: "score=750",
    bike_land2: "RevertTime=5",
    bike_Flail: "speed=0 bailspeed=999",
    bike_playturnanim: "controller=0",
    bike_getpedalanimspeed: "max=1.2 min=0.3",
    bike_OnGroundAi: "Coasting=0 Pushes=0 PressureTimer=0",
    bike_bail: "BoardOffFrame=1 BoardVel=",
    bike_SkateInOrBail: "moveleft=1 moveright=-1 movey=-5",
};
test("rideScripts: THAW's first-line defaults are the scripts' defaults (header), not assignments", {
    skip: NO_THAW,
}, () => {
    const text = rideScripts();
    for (const [name, defaults] of Object.entries(THAW_DEFAULTS)) {
        const m = new RegExp(`\\nscript ${name}( [^{\\n]*)? \\{\\n([\\s\\S]*?)\\n\\}\\n`).exec(text);
        assert.ok(m, name);
        assert.ok((m[1] ?? "").startsWith(` ${defaults}`), `${name}: header ${JSON.stringify(m[1])}`);
        for (const [, key] of defaults.matchAll(/(\w+)=/g))
            assert.doesNotMatch(m[2]!, new RegExp(`^\\s*${key} = `, "m"), `${name}: ${key} assigned in the body`);
    }
    // the stall's ollie out: one jump, then the bunnyhop with JumpHeight=0 (THAW's ExitPointRailSpin)
    assert.match(text, /BIKE_OLLIE JumpHeight=0/);
});

test("parkedScripts: the career modes are the engine's gate (ThawBmx_Available), no per-mode check in the scripts", () => {
    const text = ride.parkedScripts();
    assert.doesNotMatch(text, /GameModeEquals|IsCareerMode/);
    assert.match(text, /script thaw_bmx_home_bike \{[\s\S]*?\n {4}if ! ThawBmx_Available \{\n {8}return\n {4}\}/);
});

test("rideScripts (phase 4): no vehicle - THAW's own bike scripts; the toggle, getting on and off", {
    skip: NO_THAW,
}, () => {
    const text = rideScripts();
    assert.doesNotMatch(text, /Vehicle_Start|SkaterVehicleOn|SkaterVehicleOff|racemode|thaw_bmx_params/);
    assert.match(text, /script thaw_bmx_toggle \{\n {4}if ! ThawBmx_Available \{/);
    assert.match(text, /script thaw_bmx_get_on \{[\s\S]*?\n {4}thaw_bmx_load_sounds\n[\s\S]*?\n {4}bmx_finish_on\n\}/);
    assert.match(text, /script thaw_bmx_get_off \{[\s\S]*?\n {4}thaw_bmx_off\n {4}bmx_finish_off\n\}/);
    assert.match(text, /script bmx_finish_on \{[\s\S]*?\n {4}SkaterOnBike\n[\s\S]*?\n {4}bike_start\n\}/);
    assert.match(text, /script bmx_finish_off \{\n {4}SkaterOffBike\n[\s\S]*?\n {4}create_bike_spot\n/);
    // every bike sound loaded, from the folder convert.ts writes them to
    for (const sound of SOUNDS) assert.match(text, new RegExp(`LoadSound "thaw_bmx\\\\\\\\${sound}"`), sound);
    // the parked bike is THAW's bike_spot: its model and skeleton the special item's
    assert.match(text, /component=skeleton skeletonName=THAW_SI_BMX/);
    // braces balance (a cheap syntax check; ns.exe compiles it in convert.ts)
    assert.equal((text.match(/\{/g) ?? []).length, (text.match(/\}/g) ?? []).length);
});

// A file of the decomp's src/ by its name, wherever the source tree keeps it (its folders get reorganised).
function decompSource(name: string): string {
    const found = fs
        .readdirSync(path.join(DECOMP!, "src"), { recursive: true, encoding: "utf8" })
        .filter((rel) => path.basename(rel) === name);
    if (found.length !== 1) throw new Error(`${name}: ${found.length} files of that name under the decomp's src/`);
    return fs.readFileSync(path.join(DECOMP!, "src", found[0]!), "utf8");
}

// (the game's script names: the decomp's THAW BMX sources - skipped when this repository is on its own)
test("rideScripts: every script the game runs is there; THAW's under THAW's names", {
    skip: (!DECOMP && "needs the decomp checkout (its THAW BMX sources)") || NO_THAW,
}, () => {
    const text = rideScripts();
    const scripts = scriptNames(text);
    // (thaw_bmx_physics.cpp's and thaw_bmx.cpp's script names)
    const cpp = ["thaw_bmx_physics.cpp", "thaw_bmx.cpp"].map(decompSource).join("\n");
    const run = [...cpp.matchAll(/constexpr const char\* k\w+Script = "(\w+)";/g)].map((m) => m[1]!);
    assert.ok(run.includes("bike_enter_manual") && run.includes("thaw_bmx_after_reset"), run.join(" "));
    for (const name of run.filter((n) => !n.startsWith("animload_") && n !== "thaw_bmx_load_skeleton"))
        assert.ok(scripts.has(name), `${name} (the game runs it) isn't in the scripts`);
    // THAW's bike scripts are there under their own names
    for (const name of [
        "bike_start",
        "bike_onground",
        "BIKE_OLLIE",
        "bike_air_state",
        "BIKE_LAND",
        "bike_land2",
        "bike_manual",
        "bike_grab_trick",
        "bike_grab_trick2",
        "bike_partial_barspin",
        "bike_wallride",
        "bike_wallplant",
        "bike_skitch",
        "bike_bail",
        "BIKE_GRIND",
        "bike_OffRail",
        "Skater_PlayBikeAnim",
        "bike_play_looping_sounds",
    ])
        assert.ok(scripts.has(name), name);
    // no THAW-only animation-tree command is left (the shims play them)
    const code = text.replace(/\/\/[^\n]*/g, "");
    assert.doesNotMatch(
        code,
        /Anim_Command|Skater_Playanim|Skater_waitanimfinished|Skater_AnimComplete|iscreated|SI_Bike/,
    );
    // the bike's members in the C++ (thaw_bmx.cpp kMembers) are the ones check.ts allows
    // (either spelling of the table: a C array, or std::to_array once the decomp's arrays became std::array)
    const block =
        /const char\* const kMembers\[\] = \{([\s\S]*?)\};/.exec(cpp) ??
        /kMembers = std::to_array<const char\*>\(\{([\s\S]*?)\}\);/.exec(cpp);
    assert.ok(block, "kMembers");
    const members = [...block[1]!.matchAll(/"(\w+)"/g)].map((m) => m[1]!);
    assert.deepEqual([...members].sort(), [...OUR_MEMBERS].sort());
});

test("rideScripts (phase 5): THUG2's manual and revert inputs on the bike, the bike thrown on a bail", {
    skip: NO_THAW,
}, () => {
    const text = rideScripts();
    const body = (name: string): string => {
        const m = new RegExp(`\\nscript ${name}(?: [^{\\n]*)? \\{\\n([\\s\\S]*?)\\n\\}\\n`).exec(text);
        assert.ok(m, name);
        return m[1]!;
    };
    // up-down / down-up: the manual / nose manual, THUG2's timings; the air's kept for the landing
    assert.match(
        text,
        /thaw_bmx_GroundManualTricks = \[\n {4}\{Trigger=\{InOrder, leftup, leftdown, 220\} Scr=thaw_bmx_manual\}/,
    );
    assert.match(
        text,
        /\{Trigger=\{InOrder, leftdown, leftup, 400\} Duration=700 Scr=thaw_bmx_manual Params=\{nose\}\}/,
    );
    assert.match(body("thaw_bmx_manual"), /EnterWheelieFromAir nose\n\s+Goto bike_manual params=\{nose\}/);
    assert.match(body("bike_onground"), /SetManualTricks thaw_bmx_GroundManualTricks/);
    assert.match(body("bike_onground_loop"), /DoNextManualTrick\n/);
    assert.match(body("bike_Airborne"), /SetManualTricks thaw_bmx_AirManualTricks/);
    const land = body("bike_land2");
    // the manual window comes before the combo lands
    assert.ok(land.indexOf("DoNextManualTrick FromAir") < land.indexOf("\n    LandSkaterTricks"));
    // no revert on the bike (THAW has none: no SetExtraTricks_Reverts in its bike_land2); THAW's own backwards
    // revert stays
    assert.doesNotMatch(text, /thaw_bmx_Reverts|script bike_revert /);
    assert.doesNotMatch(land, /SetExtraTricks/);
    assert.match(land, /if ! LandedFromVert \{\n\s+while \{\n\s+DoNextManualTrick FromAir/);
    assert.match(body("bike_backwards_revert"), /Rotate\n[\s\S]*anim=bmx_pivot_frombackwards/);
    // the bail: the ridden bike hidden, a rigid body one thrown; taken away at the get-up, a reset, getting on
    assert.match(
        body("bike_bail"),
        /Obj_SpawnScript thaw_bmx_bail_bike_control\n {4}thaw_bmx_waitanim\n {4}kill_bail_bike/,
    );
    const control = body("thaw_bmx_bail_bike_control");
    assert.match(control, /ThawBmx:Hide[\s\S]*CreateCompositeObject Components=thaw_bmx_bail_bike_components/);
    assert.match(control, /RigidBody_Wake/);
    assert.match(body("kill_bail_bike"), /<mangled_id>:Die[\s\S]*ThawBmx:Unhide/);
    assert.match(body("bike_start"), /kill_bail_bike/);
    assert.match(body("thaw_bmx_after_reset"), /kill_bail_bike/);
    assert.equal((text.match(/\{/g) ?? []).length, (text.match(/\}/g) ?? []).length);
});

test("rideScripts (phase 6): the wheels' cycles played whole - never from=current (the shrunk cycle hung the game)", {
    skip: NO_THAW,
}, () => {
    const text = rideScripts();
    const m = /\nscript thaw_bmx_bike_wheels \{\n([\s\S]*?)\n\}\n/.exec(text);
    assert.ok(m);
    const plays = m[1]!.split("\n").filter((line) => /^\s*PlayAnim /.test(line));
    assert.equal(plays.length, 2);
    for (const line of plays) {
        assert.match(line, /\bCycle\b/);
        assert.doesNotMatch(line, /from=/i);
    }
    // no cycle anywhere played from=current (the same trap; bike_playturnanim had one)
    const code = text.replace(/\/\/[^\n]*/g, "");
    assert.doesNotMatch(code, /\bCycle\b[^\n]*from=current/i);
    assert.doesNotMatch(code, /from=current[^\n]*\bCycle\b/i);
});

test("rideScripts (tricks): the getting on / off animations, the grind's fall-off and the air on the bike's own", {
    skip: NO_THAW,
}, () => {
    const text = rideScripts();
    const body = (name: string): string => {
        const m = new RegExp(`\\nscript ${name}(?: [^{\\n]*)? \\{\\n([\\s\\S]*?)\\n\\}\\n`).exec(text);
        assert.ok(m, name);
        return m[1]!;
    };
    const code = (name: string): string => body(name).replace(/\/\/[^\n]*/g, "");
    // getting on: off the board (BrakeToStand from skating, the board put away with THAW's board catch backwards,
    // WStand) before bmx_getup; off: GetUp_S_RunJump onto it
    const on = code("thaw_bmx_get_on");
    assert.match(on, /if ! Walking \{\n\s+PlayAnim Anim=BrakeToStand Speed=1.3\n\s+WaitAnim 50 Percent\n\s+\}/);
    assert.match(on, /PlayAnim Anim=THPS7_BoardCatch_Stand Backwards Speed=1.2\n\s+WaitAnimFinished/);
    assert.ok(
        on.indexOf("if ! IsBoardMissing") < on.indexOf("Anim=BrakeToStand") &&
            on.indexOf("Anim=BrakeToStand") < on.indexOf("Anim=THPS7_BoardCatch_Stand") &&
            on.indexOf("Anim=THPS7_BoardCatch_Stand") < on.indexOf("SwitchOffBoard") &&
            on.indexOf("SwitchOffBoard") < on.indexOf("Anim=WStand") &&
            on.indexOf("Anim=WStand") < on.indexOf("bmx_finish_on"),
    );
    const off = code("bmx_finish_off");
    assert.match(off, /PlayAnim Anim=GetUp_S_RunJump[^\n]*\n[\s\S]*WaitAnim 50 Percent\n\s+UnpausePhysics/);
    // the grind's balance lost: the bike's skate-in (THAW's SkateInOrBail's bike branches), never THUG2's skater one
    const grind = code("BIKE_GRIND");
    assert.match(grind, /Ex=OffMeterTop Scr=bike_SkateInOrBail params=\{<\.\.\.> FallingLeft\}/);
    assert.match(grind, /Ex=OffMeterBottom Scr=bike_SkateInOrBail params=\{<\.\.\.> FallingRight\}/);
    assert.doesNotMatch(text.replace(/\/\/[^\n]*/g, ""), /Scr=SkateInOrBail\b|Goto SkateIn_(Right|Left)\b/);
    for (const side of ["Right", "Left"]) {
        const skateIn = code(`bike_SkateIn_${side}`);
        assert.match(skateIn, /Goto bike_rail_exit params=\{callback=BIKE_LAND\}/);
        assert.match(skateIn, /Goto bike_rail_exit params=\{callback=bike_bail\}/);
        assert.doesNotMatch(skateIn, /SkateInLand|SkateIn_Bail|OnGroundExceptions_NoOllie|SetExtraTricks_Reverts/);
    }
    const ground = code("bike_OnGroundExceptions");
    assert.match(ground, /ResetEventHandlersFromTable Bike_OnGroundExceptionTable/);
    assert.doesNotMatch(ground, /SwitchOnBoard|SetSkaterGroundTricks/);
    // off a ledge: the bike's air tricks (THAW's SetSkaterAirTricks' bike branch), no skater's extra grind tricks
    assert.doesNotMatch(code("bike_GroundGone"), /SetSkaterAirTricks/);
    assert.match(code("bike_GroundGone"), /SetQueueTricks Bike_AirTricks/);
    assert.match(code("bike_start"), /SetExtraGrindTricks NoTricks/);
    // a ped's knock-down on the bike: the bike's bail (THAW's PedKnockDown bike branch), not the skater's manual bails
    const knock = code("bike_PedKnockDown");
    assert.match(knock, /Obj_SpawnScript BloodSmall/);
    assert.match(knock, /if Skating \{[\s\S]*Goto bike_bail\n\s+\} else \{\n\s+Goto WalkBailState/);
    assert.doesNotMatch(knock, /ManualBail|vehicle_bail|FiftyFiftyFall|IsSkaterOnBike|OnStall/);
    assert.equal((text.match(/\{/g) ?? []).length, (text.match(/\}/g) ?? []).length);
});

test("namedAnimations / unknownAnimations: every key naming an animation; load scripts and flags left out", () => {
    const text = [
        "script a {",
        "    thaw_bmx_playanim anim=bmx_idle Cycle",
        "    PlayAnim Anim=GetUp_S_RunJump BlendPeriod=0.0",
        "    bike_grab_trick init_anim=bmx_tailwhip_init Idle_Anim=bmx_tailwhip_idle Out_Anim=bmx_tailwhip_out flip_anim=flip_anim",
        "    BIKE_GRIND InitAnim=bmx_grind_init anim_backwards=1",
        "    bike_playturnanim TurnIdle=bmx_turnl_pedaling TurnAnim=bmx_turnl_coasting_idle",
        "    {component=animblender AnimName=animload_thaw_bmx_bike}",
        '    LoadAnim name="anims\\\\x.ska" descChecksum=bmx_idle',
        "}",
    ].join("\n");
    assert.deepEqual([...namedAnimations(text).keys()].sort(), [
        "bmx_grind_init",
        "bmx_idle",
        "bmx_tailwhip_idle",
        "bmx_tailwhip_init",
        "bmx_tailwhip_out",
        "bmx_turnl_coasting_idle",
        "bmx_turnl_pedaling",
        "getup_s_runjump",
    ]);
    const have = new Set(
        [
            "bmx_idle",
            "GetUp_S_RunJump",
            "bmx_tailwhip_init",
            "bmx_tailwhip_idle",
            "bmx_grind_init",
            "bmx_turnl_pedaling",
            "bmx_turnl_coasting_idle",
        ].map(checksum),
    );
    assert.deepEqual(unknownAnimations(text, have), ["Out_Anim=bmx_tailwhip_out"]);
});

test("bailBikeComponents: THAW's rigid body on our bike's skeleton, model and animations - no SoundType", () => {
    const n = names("component", "rigidbody", "motion", "coeff_friction", "SoundType", "SkaterBikeWhenBail", "shadow");
    const thawComponents: QbValue = [
        new Struct([[new Name(checksum("component")), new Name(checksum("motion"))]]),
        new Struct([
            [new Name(checksum("component")), new Name(checksum("rigidbody"))],
            [new Name(checksum("coeff_friction")), 0.7],
            [new Name(checksum("SoundType")), new Name(checksum("SkaterBikeWhenBail"))],
        ]),
        new Struct([[new Name(checksum("component")), new Name(checksum("shadow"))]]),
    ];
    const text = bailBikeComponents(thawComponents, n);
    assert.match(text, /component=rigidbody\n\s+coeff_friction=0\.69/);
    assert.doesNotMatch(text, /SoundType|SkaterBikeWhenBail|shadow/);
    assert.match(text, /\{component=skeleton skeletonName=THAW_SI_BMX\}/);
    assert.match(text, /\{component=model UseModelLights model="specialitems\/thaw_bmx\/si_bmx\.skin"\}/);
    assert.match(text, /AnimName=animload_thaw_bmx_bike/);
    assert.throws(() => bailBikeComponents([thawComponents[0]!], n), /no rigidbody/);
});

test("bikeGlobals: THAW's trick lists as THAW has them - BikePress on the right stick, its held checks' buttons=", {
    skip: NO_THAW,
}, () => {
    const n = thaw.loadNames(THAW!);
    const text = bikeGlobals(readThawBike(path.join(THAW!, "data", "pak", "qb.pak.wpc"), n), n);
    const list = (name: string): string => {
        const m = new RegExp(`\\n${name} = \\[\\n([\\s\\S]*?)\\n\\]\\n`).exec(`\n${text}`);
        assert.ok(m, name);
        return m[1]!;
    };
    const air = list("Bike_AirTricks");
    // the right stick's flips: BikePress, THAW's 50 ms flick; the held check's buttons (double / triple whips)
    assert.match(air, /Trigger=\{\s+BikePress\s+rightright\s+50\s+\}\s+scr=bike_grab_trick/);
    assert.match(air, /buttons=\[rightright, RightUpRight, RightDownRight\]/);
    assert.match(air, /Trigger=\{\s+BikePress\s+rightdown\s+50\s+\}\s+scr=bike_partial_barspin/);
    // the grabs on THAW's buttons: the superman down then square (the movement stick's leftdown), the tabletop square
    assert.match(air, /Trigger=\{\s+InOrder\s+leftdown\s+square\s+500\s+\}/);
    assert.match(air, /Trigger=\{\s+Press\s+square\s+500\s+\}/);
    for (const name of ["Bike_AirTricks", "Bike_ManualTricks", "Bike_NoseManualTricks"])
        assert.doesNotMatch(list(name), /AirTrickLogic/, name);
    assert.match(list("Bike_ManualTricks"), /BikePress/);
    assert.equal(localStrings("Name = 'Double Peg Grind' x = \"don't\""), 'Name = %"Double Peg Grind" x = "don\'t"');
});

test("rideScripts: THAW's stick buttons and its d-pad camera on the bike", {
    skip: NO_THAW,
}, () => {
    const text = rideScripts();
    const code = (name: string): string => {
        const m = new RegExp(`\\nscript ${name}(?: [^{\\n]*)? \\{\\n([\\s\\S]*?)\\n\\}\\n`).exec(text);
        assert.ok(m, name);
        return m[1]!.replace(/\/\/[^\n]*/g, "");
    };
    // getting on: the d-pad turns the camera, the stick no longer drives the menus' d-pad; off (and a reset) back
    assert.match(code("bike_start"), /skatercam0:LookaroundOnDPad_On\n\s+SetAnalogStickActiveForMenus 0/);
    assert.match(code("bmx_finish_off"), /skatercam0:LookaroundOnDPad_Off\n\s+SetAnalogStickActiveForMenus 1/);
    assert.match(code("thaw_bmx_after_reset"), /LookaroundOnDPad_Off[\s\S]*SetAnalogStickActiveForMenus 1/);
    // THAW's movement-stick names, not THUG2's d-pad ones (the d-pad is the camera)
    assert.match(code("BIKE_GRIND"), /DoBalanceTrick ButtonA=<ButtonA> ButtonB=<ButtonB>/);
    assert.match(text, /\nscript BIKE_GRIND ButtonA=leftright ButtonB=leftleft \{/);
    assert.match(text, /DoBalanceTrick ButtonA=leftright ButtonB=leftleft Type=Manual/);
    assert.match(code("bike_grab_trick"), /Held <button> buttons=<buttons>/);
    assert.match(text, /Held leftleft/);
    assert.doesNotMatch(text.replace(/\/\/[^\n]*/g, ""), /Held (Up|UpLeft|UpRight|DownLeft|DownRight)\b/);
    assert.match(text, /\{InOrder, leftup, leftdown, 220\}/);
});

test("soundPaths: THAW's sound names as THUG2's terrain files - ours under thaw_bmx, THUG2's own in Terrains", () => {
    const n = names("sound", "Bmx_land_default", "GrindMetalOn02", "maxPitch", "NotABikeSound");
    const entry = (sound: string): Struct =>
        new Struct([
            [new Name(checksum("sound")), new Name(checksum(sound))],
            [new Name(checksum("maxPitch")), 120],
        ]);
    const out = soundPaths([entry("Bmx_land_default"), entry("GrindMetalOn02")], n);
    assert.ok(Array.isArray(out));
    assert.equal((out[0] as Struct).get("sound"), "thaw_bmx\\Bmx_land_default");
    assert.equal((out[1] as Struct).get("sound"), "Terrains\\GrindMetalOn02");
    assert.equal((out[0] as Struct).get("maxPitch"), 120);
    assert.throws(() => soundPaths([entry("NotABikeSound")], n), /isn't converted/);
});

test("addPauseItem: RIDE BMX before DEBUG OPTIONS, IsSkaterOnBike only asked behind ThawBmx_Available", () => {
    const pause =
        '        add_roundbar_menu_item text="YOUR OPTIONS" id=menu_your_options pad_choose_script=create_your_options_menu \n' +
        "        if ! CD {\n" +
        '            add_roundbar_menu_item text="DEBUG OPTIONS" id=menu_debug_options pad_choose_script=create_debug_options_menu \n' +
        "        } \n";
    const game = fs.mkdtempSync(path.join(os.tmpdir(), "bmx-"));
    try {
        assert.equal(addPauseItem(pause, game), pause, "no staging folder: unchanged");
        fs.mkdirSync(path.join(game, STAGING));
        fs.writeFileSync(path.join(game, STAGING, MANIFEST), "{}");
        const out = addPauseItem(pause, game);
        const options = out.indexOf('"YOUR OPTIONS"');
        const available = out.indexOf("if ThawBmx_Available {");
        const onBike = out.indexOf("if skater:IsSkaterOnBike {");
        const debug = out.indexOf('"DEBUG OPTIONS"');
        assert.ok(options < available && available < onBike && onBike < debug, out);
        assert.match(out, /text="GET OFF BMX" id=menu_thaw_bmx pad_choose_script=thaw_bmx_pause_toggle/);
        assert.match(out, /text="RIDE BMX" id=menu_thaw_bmx pad_choose_script=thaw_bmx_pause_toggle/);
        assert.equal((out.match(/\{/g) ?? []).length, (out.match(/\}/g) ?? []).length);
        assert.throws(() => addPauseItem("nothing here\n", game), /DEBUG OPTIONS item not found/);
    } finally {
        fs.rmSync(game, { recursive: true, force: true });
    }
});

test("withBikeState: a global the bike's scripts declare and set goes by the bike's name (round PORTGAP 3)", () => {
    const text =
        "dont_create_speech_boxes = 0\nthaw_bmx_spot_radius = 12\nscript a {\n    change dont_create_speech_boxes=1\n" +
        "    change thaw_bmx_spot_radius=3\n    change globalname=Skater_Camera_Array newValue=x\n" +
        '    if (dont_create_speech_boxes = 0) {\n        printf "dont_create_speech_boxes"\n    }\n}\n';
    assert.equal(
        ride.withBikeState(text),
        "thaw_bmx_dont_create_speech_boxes = 0\nthaw_bmx_spot_radius = 12\nscript a {\n    change thaw_bmx_dont_create_speech_boxes=1\n" +
            "    change thaw_bmx_spot_radius=3\n    change globalname=Skater_Camera_Array newValue=x\n" +
            '    if (thaw_bmx_dont_create_speech_boxes = 0) {\n        printf "dont_create_speech_boxes"\n    }\n}\n',
    );
    // (a global set but declared elsewhere - THUG2's - keeps its name)
    assert.equal(ride.withBikeState("script a {\n    change other=1\n}\n"), "script a {\n    change other=1\n}\n");
});
