// NOT ORIGINAL - career_cas.ts: what a career's Create-a-Skater set takes from its game's scripts (round CAREERCAS).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, RANDOM_WEIGHTS } from "thug2-level-converter-core/level_port/qb.ts";
import { scriptsDefinedIn } from "thug2-level-converter-core/level_port/script_port.ts";
import {
    CATEGORIES,
    callStructs,
    categoriesMenu,
    namesInText,
    renameBoneList,
    renameShape,
    splitGlobals,
    textureFile,
    withFamilies,
    withLastNames,
} from "./career_cas.ts";

test("splitGlobals: each top-level global's text; scripts and the checksum list end one", () => {
    const text = [
        "skater_m_head = [",
        '    {desc_id=Hawk mesh="models/skater_m/head_hawk.skin"}',
        "]",
        "script cas_temp_disq_remove_socks {",
        "    ClearPart part=skater_m_socks",
        "}",
        "hawk_scale_info = {",
        "    head=(0.9, 0.9, 0.9)",
        "}",
        "__register_checksums__ a b",
    ].join("\n");
    const globals = splitGlobals(text);
    assert.deepEqual(
        globals.map((g) => g.name),
        ["skater_m_head", "hawk_scale_info"],
    );
    assert.match(globals[0]!.value, /head_hawk\.skin/);
    assert.doesNotMatch(globals[1]!.value, /ClearPart/);
});

test("namesInText: the names a value uses, not its strings", () => {
    const names = namesInText('{desc_id=Hawk frontend_desc="Not_A_Name" body_shape=hawk_scale_info `odd name`}');
    assert.ok(names.has(checksum("hawk_scale_info")));
    assert.ok(names.has(checksum("odd name")));
    assert.ok(!names.has(checksum("Not_A_Name")));
});

test("renameShape: bone keys renamed, scale kept, a bone THUG2 hasn't left out", () => {
    const bones = new Map([
        ["head", "Bone_Head"],
        ["neck", "Bone_Neck"],
    ]);
    const dropped = new Set<string>();
    const out = renameShape(
        "{\n    scale=1.04\n    head=(0.9, 0.9, 0.9)\n    mullet_cloth_zz=(1, 1, 1)\n}",
        bones,
        dropped,
    );
    assert.match(out, /Bone_Head=\(0\.9, 0\.9, 0\.9\)/);
    assert.match(out, /scale=1\.04/);
    assert.doesNotMatch(out, /mullet/);
    assert.deepEqual([...dropped], ["mullet_cloth_zz"]);
});

test("renameBoneList: a bone group renamed, each THUG2 bone once; other lists untouched", () => {
    const bones = new Map([
        ["left_wrist", "Bone_Wrist_L"],
        ["left_palm", "Bone_Wrist_L"],
        ["head", "Bone_Head"],
    ]);
    const skeleton = new Set(["left_wrist", "left_palm", "head", "jaw"]);
    const isBone = (n: string): boolean => skeleton.has(n);
    const dropped = new Set<string>();
    assert.equal(renameBoneList("[left_wrist, left_palm]", bones, isBone, dropped), "[Bone_Wrist_L]");
    assert.equal(renameBoneList("[head, jaw, brain_zz]", bones, isBone, dropped), "[Bone_Head]");
    assert.deepEqual([...dropped].sort(), ["brain_zz", "jaw"]);
    assert.equal(renameBoneList("[birdhouse, hawkshoes]", bones, isBone, dropped), null);
    assert.equal(renameBoneList("{scale=1}", bones, isBone, dropped), null);
});

test("withFamilies: each skater's skater_family from its is_pro; a roster with them kept", () => {
    const roster =
        "[\n    {\n        name=hawk\n        is_pro=1\n    }\n    {\n        name=custom\n        is_pro=0\n    }\n]";
    const out = withFamilies(roster);
    assert.match(out, /name=hawk\n {8}is_pro=1\n {8}skater_family=family_pro/);
    assert.match(out, /name=custom\n {8}is_pro=0\n {8}skater_family=family_custom/);
    assert.equal(withFamilies(out), out);
});

test("textureFile: the exact file, or the one the disc cut to 30 characters", () => {
    const entries = ["CS_DM_Tat_Head_Chest_06img.da", "CS_JB_F_shirt_buttondwn_camo.i", "NS_Head_AaronSimg.dat"];
    assert.equal(textureFile(entries, "NS_Head_AaronS"), "NS_Head_AaronSimg.dat");
    assert.equal(textureFile(entries, "CS_DM_Tat_Head_Chest_06"), "CS_DM_Tat_Head_Chest_06img.da");
    assert.equal(textureFile(entries, "CS_JB_F_shirt_buttondwn_camo"), "CS_JB_F_shirt_buttondwn_camo.i");
    assert.equal(textureFile(entries, "NS_Head_Aaron"), undefined);
});

// (round CAREERCAS2) a THPS-format file: `script menu` calling `add_item {text="A" ... }` over two lines, then a Random
// (no weights: THPS4's) and `script after`.
function menuFile(): Buffer {
    const name = (n: string): Buffer => Buffer.concat([Buffer.from([0x16]), u32(checksum(n))]);
    const str = (t: string): Buffer => Buffer.concat([Buffer.from([0x1b]), u32(t.length + 1), Buffer.from(`${t}\0`)]);
    return Buffer.concat([
        Buffer.from([0x23]),
        name("menu"),
        Buffer.from([0x01]),
        name("add_item"),
        Buffer.from([0x03]),
        name("text"),
        Buffer.from([0x07]),
        str("A"),
        Buffer.from([0x01]),
        name("pad_choose_script"),
        Buffer.from([0x07]),
        name("go"),
        Buffer.from([0x04, 0x01]),
        // Random(1) with one offset, THPS4's: count then offsets
        Buffer.from([0x2f]),
        u32(1),
        u32(0),
        Buffer.from([0x01, 0x24, 0x23]),
        name("after"),
        Buffer.from([0x01, 0x24, 0x00]),
    ]);
}
function u32(v: number): Buffer {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(v >>> 0);
    return b;
}

test("callStructs: each call's structure across its lines; THPS4's file read without weights past a Random (core's table)", () => {
    const data = menuFile();
    const calls = callStructs(data, checksum("menu"), checksum("add_item"), RANDOM_WEIGHTS.thps4);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.get("text"), "A");
    assert.deepEqual(scriptsDefinedIn(data, "thps4"), [checksum("menu"), checksum("after")]);
});

test("categoriesMenu: the categories become the list and a loop; DONE stays", () => {
    const text = [
        "script create_edit_skater_menu {",
        "    SetScreenElementProps {",
        "    } ",
        "    add_roundbar_menu_item {",
        '        text="HEAD OPTIONS" ',
        "        id=cas_head_options ",
        "        pad_choose_script=edit_skater_create_options_menu ",
        "        pad_choose_params={category=1 options_array=edit_skater_head_options} ",
        "        index=1 ",
        "    } ",
        "    RemoveParameter not_focusable ",
        "    check_if_group_editable group=scaling_options ",
        "    if (<is_enabled> = 0) {",
        "        <not_focusable> = not_focusable ",
        "    } ",
        "    add_roundbar_menu_item {",
        '        text="SCALE OPTIONS" ',
        "        pad_choose_script=create_scale_options_menu ",
        "        <not_focusable> ",
        "    } ",
        "    add_roundbar_menu_item {",
        '        text="DONE" ',
        "        index=10 ",
        "    } ",
        "} ",
        "script edit_skater_menu_exit {",
        "} ",
        "__register_checksums__ a",
    ].join("\n");
    const out = categoriesMenu(text);
    assert.equal(out.categories, 2);
    assert.match(out.text, new RegExp(`GetArraySize ${CATEGORIES}`));
    assert.match(out.text, /text="DONE"/);
    assert.doesNotMatch(out.text, /text="HEAD OPTIONS" \n/);
    assert.match(out.text, /is_enabled_script=check_if_group_editable\n\s*is_enabled_params=\{group=scaling_options\}/);
    assert.ok(out.text.indexOf(`${CATEGORIES} = [`) < out.text.indexOf("__register_checksums__"));
});

test("withLastNames: each skater's last_name from its display name's last word; a roster with them kept", () => {
    const roster =
        '[\n    {\n        display_name="Tony Hawk"\n        name=hawk\n    }\n    {\n        display_name="Wolverine"\n    }\n]';
    const out = withLastNames(roster);
    assert.match(out, /display_name="Tony Hawk"\n {8}last_name="Hawk"\n {8}name=hawk/);
    assert.match(out, /display_name="Wolverine"\n {8}last_name="Wolverine"/);
    assert.equal(withLastNames(out), out);
});
