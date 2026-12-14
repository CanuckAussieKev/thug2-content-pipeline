// NOT ORIGINAL - career_cas.ts: what a career's Create-a-Skater set takes from its game's scripts (round CAREERCAS).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { namesInText, renameBoneList, renameShape, splitGlobals, textureFile, withFamilies } from "./career_cas.ts";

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
