// (round T3CAS6) THPS3's body scaling (career_cas_thps3_body.ts) and General page (career_cas_thps3_general.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import { bodyShape, bodyShapeNs, bodyShapeScriptNs, evalScalingMode, thug2Bone } from "./career_cas_thps3_body.ts";
import { readGeneralMenus } from "./career_cas_thps3_general.ts";

const SCRIPTS: Record<string, string[]> = {
    apply_normal_mode: ["ResetScale", "SetObjectScale x=1.0 y=1.0 z=1.0"],
    apply_kid_mode: ["ResetScale", 'ApplyScale bone="head" x=1.1 y=1.1 z=1.1', "SetObjectScale x=0.8 y=0.8 z=0.8"],
    apply_uyeda_mode: ["apply_kid_mode"],
};
const scripts = (name: string): string[] | undefined => SCRIPTS[name.toLowerCase()];

test("a scaling mode run as THPS3 runs it: ResetScale, SetObjectScale, ApplyScale, the modes it calls", () => {
    const kid = evalScalingMode(scripts, "apply_uyeda_mode");
    assert.deepEqual(kid.object, [0.8, 0.8, 0.8]);
    assert.deepEqual(kid.bones.get("head"), [1.1, 1.1, 1.1]);
    assert.deepEqual(kid.unknown, []);
    assert.deepEqual(evalScalingMode(scripts, "apply_nobody_mode").unknown, ["apply_nobody_mode"]);
});

test("body_shape: the model's scale is the mode's x height; a bone's (weight-1) x factor + 1, times the mode's", () => {
    const mode = evalScalingMode(scripts, "apply_kid_mode");
    const weights = new Map([
        ["pelvis", [1, 1, 0] as [number, number, number]],
        ["head", [0.5, 0.5, 0.5] as [number, number, number]],
    ]);
    const plain = bodyShape(1, 1, mode, weights);
    assert.deepEqual(plain.bones, [[thug2Bone("head"), [1.1, 1.1, 1.1]]]);
    const heavy = bodyShape(1.25, 1.2, mode, weights);
    assert.deepEqual(heavy.scale, [Math.fround(1), Math.fround(1), Math.fround(1)]);
    const pelvis = heavy.bones.find(([b]) => b === thug2Bone("pelvis"))?.[1];
    assert.deepEqual(pelvis, [Math.fround(1.2), Math.fround(1.2), 1]);
    assert.match(bodyShapeNs(heavy), /^\{scale=\(1\.0, 1\.0, 1\.0\) /);
    const ns = bodyShapeScriptNs("thps3", new Map([["apply_kid_mode", mode]]), weights);
    assert.match(ns, /^script thps3_cas_body_shape \{/);
    assert.match(ns, /if \(<mode> = apply_kid_mode\)/);
    assert.match(
        ns,
        /SetPlayerAppearance player=<CurrentSkaterProfileIndex> appearance_structure=\{<profile> body_shape=<shape>\}/,
    );
});

test("the General page's menus: THPS3's keyboards, sliders and choices", () => {
    const menus = readGeneralMenus([
        'CreateAndAttachMenu {type=keyboardcontrol id=cas_name_keyboard_control parent=x field_id=display_name max_chars=16 title_string="Enter name:"}',
        'CreateAndAttachMenu {type=verticalmenu id=cas_age_menu children=[{type=slidermenuelement id=s text="years" lower=5 upper=80 delta=1 eventhandlers=[{type=showeventhandler target="get_profile_data" params={field_id=age slider_id=s}}]}]}',
        "CreateAndAttachMenu {type=verticalmenu id=cas_height_menu children=[{type=slidermenuelement id=s lower=cas_min_height upper=cas_max_height delta=1 eventhandlers=[{type=showeventhandler params={field_id=height}}]}]}",
        'CreateAndAttachMenu {type=verticalmenu id=cas_stance_menu children=[{type=textmenuelement id=a text="Regular" eventhandlers=[{type=chooseeventhandler params={field_id=stance select_if=regular}}]} {type=textmenuelement id=b text="Goofy" eventhandlers=[{type=chooseeventhandler params={field_id=stance select_if=goofy}}]}]}',
    ]);
    assert.deepEqual(menus.get("cas_name_keyboard_control"), {
        kind: "keyboard",
        field: "display_name",
        max: 16,
        title: "Enter name:",
    });
    assert.deepEqual(menus.get("cas_age_menu"), { kind: "slider", field: "age", lower: 5, upper: 80, delta: 1 });
    assert.deepEqual(menus.get("cas_height_menu"), {
        kind: "slider",
        field: "height",
        lower: "cas_min_height",
        upper: "cas_max_height",
        delta: 1,
    });
    assert.deepEqual(menus.get("cas_stance_menu"), {
        kind: "choice",
        field: "stance",
        choices: [
            { text: "Regular", value: "regular" },
            { text: "Goofy", value: "goofy" },
        ],
    });
});
