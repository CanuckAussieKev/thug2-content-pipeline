// NOT ORIGINAL - career_cas.ts: what a career's Create-a-Skater set takes from its game's scripts (round CAREERCAS).

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { checksum, RANDOM_WEIGHTS } from "thug2-level-converter-core/level_port/qb.ts";
import { scriptsDefinedIn } from "thug2-level-converter-core/level_port/script_port.ts";
import {
    CAREER_COMMANDS,
    CAS_RIGS,
    CATEGORIES,
    CATEGORY_ICONS,
    type CasRig,
    callStructs,
    casScreen,
    casScreenNames,
    casScriptName,
    categoriesMenu,
    categoriesValue,
    categoryBar,
    menuRowScripts,
    NONLOCAL_BONES,
    namesInText,
    nonlocalBonesField,
    qbFiles,
    ROSTER_BINDINGS,
    renameBoneList,
    renameShape,
    sameNameRules,
    screenAsTheSets,
    screenScripts,
    splitGlobals,
    textureFile,
    withCareerCommands,
    withFamilies,
    withLastNames,
    withNamesRenamed,
    withoutFields,
    withTextRenamed,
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

test("categoryBar (round BATCH20, D-94): the bar's icons become a list; keys, key pictures and dimming follow it", () => {
    const sprite = (t: string) =>
        `    CreateScreenElement {\n        type=SpriteElement \n        parent=cas_category_hmenu \n        texture=${t} \n        scale=<scale> \n    } \n`;
    const hint = (b: string) =>
        `    CreateScreenElement {\n        type=TextElement \n        parent=cas_category_menu \n        text="\\\\b${b}" \n        font=dialog \n    } \n`;
    const text =
        "script build_cas_category_menu {scale = 0.5 \n" +
        "    CreateScreenElement {\n        type=ContainerElement \n        id=cas_category_menu \n" +
        "        event_handlers=[\n            {pad_square toggle_cas_category_menu params={left}} \n        ] \n    } \n" +
        hint("o") +
        sprite("ED_info") +
        sprite("ED_sticker") +
        hint("p") +
        "} \n" +
        "script update_cas_category_menu {\n    <index> = 0 \n    while {\n        DoScreenElementMorph id={cas_category_hmenu child=<index>} \n" +
        "    } 7 \n    if ! GotParam no_highlight {\n        DoScreenElementMorph id=x \n    } \n} \n" +
        "script other {\n} \n__register_checksums__ a";
    const out = categoryBar(text);
    assert.equal(out.icons, 2);
    assert.match(out.text, new RegExp(`${CATEGORY_ICONS} = \\[\\n    ED_info\\n    ED_sticker\\n\\]`));
    assert.doesNotMatch(out.text, /texture=ED_sticker/);
    assert.match(out.text, new RegExp(`texture=\\(${CATEGORY_ICONS} \\[<icon_index>\\]\\)`));
    // (the keys only with icons, set on the container once made)
    assert.match(
        out.text,
        /if \(<array_size> > 0\) \{\n {8}SetScreenElementProps \{\n {12}id=cas_category_menu \n {12}event_handlers=\[/,
    );
    assert.equal(out.text.match(/text="\\\\b[op]"/g)?.length, 2);
    assert.equal(out.text.match(/GetArraySize cas_category_icons/g)?.length, 5);
    assert.match(out.text, /\} <array_size> \n {8}if ! GotParam no_highlight/);
    assert.doesNotMatch(out.text, /\} 7 /);
});
test("withLastNames: each skater's last_name from its display name's last word; a roster with them kept", () => {
    const roster =
        '[\n    {\n        display_name="Tony Hawk"\n        name=hawk\n    }\n    {\n        display_name="Wolverine"\n    }\n]';
    const out = withLastNames(roster);
    assert.match(out, /display_name="Tony Hawk"\n {8}last_name="Hawk"\n {8}name=hawk/);
    assert.match(out, /display_name="Wolverine"\n {8}last_name="Wolverine"/);
    assert.equal(withLastNames(out), out);
});

// (round CAREERPLAY2) a THPS4-format scripts folder: `script screen` calling `menu` (its main page), `script menu` adding
// two categories (one of them a page THUG2 hasn't), `script other` naming `menu` as a value only.
function screenFolder(): string {
    const name = (n: string): Buffer => Buffer.concat([Buffer.from([0x16]), u32(checksum(n))]);
    const str = (s: string): Buffer => Buffer.concat([Buffer.from([0x1b]), u32(s.length + 1), Buffer.from(`${s}\0`)]);
    const item = (text: string, script: string): Buffer =>
        Buffer.concat([
            name("add_item"),
            Buffer.from([0x03]),
            name("text"),
            Buffer.from([0x07]),
            str(text),
            name("pad_choose_script"),
            Buffer.from([0x07]),
            name(script),
            Buffer.from([0x04, 0x01]),
        ]);
    const data = Buffer.concat([
        Buffer.from([0x23]),
        name("screen"),
        Buffer.from([0x01]),
        name("menu"),
        Buffer.from([0x2c, 0x01, 0x24, 0x23]),
        name("menu"),
        Buffer.from([0x01]),
        item("Head", "thug2_page"),
        item("Secret", "its_page"),
        Buffer.from([0x24, 0x23]),
        name("other"),
        Buffer.from([0x01]),
        name("back"),
        Buffer.from([0x07]),
        name("menu"),
        Buffer.from([0x01, 0x24, 0x00]),
    ]);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cas-screen-"));
    fs.writeFileSync(path.join(dir, "skateshop.qb"), data);
    return dir;
}
const RIG: CasRig = { install: "thps4", menu: { script: "menu", item: "add_item" } };

test("casScreen: the one script calling the main page as a statement - a value naming it isn't a call (round CAREERPLAY2)", () => {
    const dir = screenFolder();
    try {
        assert.deepEqual(casScreen(dir, RIG, new Map([[checksum("screen"), "screen"]])), {
            script: "screen",
            main: "menu",
        });
        assert.equal(casScreen(dir, { ...RIG, menu: { script: "nobody", item: "add_item" } }), undefined);
    } finally {
        fs.rmSync(dir, { recursive: true });
    }
});

test("categoriesValue: a category whose page is its game's opens it in the screen, its params passed on (round CAREERPLAY2)", () => {
    const dir = screenFolder();
    try {
        const names = new Map(
            [
                "thug2_page",
                "its_page",
                "pad_choose_script",
                "pad_choose_params",
                "text",
                "page",
                "thps4_cas_screen",
            ].map((n) => [checksum(n), n] as const),
        );
        const isPage = (k: number): boolean => k === checksum("its_page");
        const plain = categoriesValue(dir, RIG, names)!;
        assert.equal(plain.count, 2);
        assert.doesNotMatch(plain.value, /thps4_cas_screen/);
        const value = categoriesValue(dir, RIG, names, { screen: "thps4_cas_screen", isPage })!.value;
        assert.match(value, /pad_choose_script=thug2_page/);
        assert.match(value, /pad_choose_script=thps4_cas_screen/);
        assert.match(value, /pad_choose_params=\{\s*page=its_page\s*\}/);
        assert.doesNotMatch(value, /pad_choose_script=its_page/);
    } finally {
        fs.rmSync(dir, { recursive: true });
    }
});

test("screenAsTheSets: the screen's own name the set's, its main page call the frame page (round CAREERPLAY2)", () => {
    const name = (n: string): Buffer => Buffer.concat([Buffer.from([0x16]), u32(checksum(n))]);
    // (translated: the main page already renamed create_edit_skater_menu - the port's main page - as the screen's own name)
    const code = Buffer.concat([
        Buffer.from([0x23]),
        name("create_edit_skater_menu"),
        Buffer.from([0x01]),
        name("pulse_blur"),
        Buffer.from([0x01]),
        name("create_edit_skater_menu"),
        Buffer.from([0x2c, 0x01, 0x24]),
    ]);
    const names = casScreenNames("thps4");
    const out = screenAsTheSets(
        code,
        { script: "create_edit_skater_menu", main: "edit_skater_create_main_menu" },
        names,
        { edit_skater_create_main_menu: "create_edit_skater_menu" },
    );
    assert.equal(out.readUInt32LE(2), checksum("thps4_cas_screen"));
    assert.equal(out.readUInt32LE(8), checksum("pulse_blur"));
    assert.equal(out.readUInt32LE(14), checksum("thps4_cas_frame_page"));
    assert.equal(code.readUInt32LE(2), checksum("create_edit_skater_menu"));
    const ns = screenScripts(names);
    assert.match(ns, /script thps4_cas_frame_page \{\n {4}if GotParam page \{\n {8}<page> <page_params>/);
    assert.match(ns, /script thps4_cas_open \{\n {4}ported_career_cas_bar_unfocus\n {4}thps4_cas_screen <\.\.\.>/);
    assert.match(
        ns,
        /script thps4_cas_enter \{\n {4}if ! ScreenElementExists id=cas_category_anchor \{\n {8}ported_career_cas_prepare\n {4}\}\n {4}thps4_cas_open <\.\.\.>/,
    );
});

test("withCareerCommands: its game's career commands the career's wherever named - a statement, a bracketed condition (round CAREERPLAY2)", () => {
    assert.equal(CAREER_COMMANDS.GoalManager_SpendCash, "PortedCareer_SpendCash");
    const name = (n: string): Buffer => Buffer.concat([Buffer.from([0x16]), u32(checksum(n))]);
    // `SetGlobalFlag flag=x` then `if NOT ( GetGlobalFlag flag=x )`
    const data = Buffer.concat([
        Buffer.from([0x01]),
        name("SetGlobalFlag"),
        name("flag"),
        Buffer.from([0x07]),
        name("x"),
        Buffer.from([0x01, 0x47, 0x00, 0x00, 0x39, 0x0e]),
        name("GetGlobalFlag"),
        name("flag"),
        Buffer.from([0x07]),
        name("x"),
        Buffer.from([0x0f, 0x01, 0x00]),
    ]);
    const out = withCareerCommands(data, false);
    // (and the set's renames, a script's own name kept: `script main` calling `main`)
    const own = Buffer.concat([
        Buffer.from([0x23]),
        name("main"),
        Buffer.from([0x01]),
        name("main"),
        Buffer.from([0x24]),
    ]);
    const renamed = withCareerCommands(own, false, { main: "port_main" });
    assert.equal(renamed.readUInt32LE(2), checksum("main"));
    assert.equal(renamed.readUInt32LE(8), checksum("port_main"));
    assert.equal(out.readUInt32LE(2), checksum("PortedCareer_SetFlag"));
    assert.equal(out.readUInt32LE(7), checksum("flag"));
    assert.equal(out.readUInt32LE(24), checksum("PortedCareer_GetFlag"));
    assert.equal(data.readUInt32LE(2), checksum("SetGlobalFlag"));
});

test("menuRowScripts: a script named as a value - a row's pad_choose_script, a parameter a row is given later, a handler (round CAREERPLAY2)", () => {
    const name = (n: string): Buffer => Buffer.concat([Buffer.from([0x16]), u32(checksum(n))]);
    // `pad_choose_script=a`, `buy_deck_script=b`, `{pad_choose c}`, `KillSpawnedScript d` (a call, not a value)
    const code = Buffer.concat([
        Buffer.from([0x23]),
        name("x"),
        Buffer.from([0x01]),
        name("pad_choose_script"),
        Buffer.from([0x07]),
        name("a"),
        Buffer.from([0x01]),
        name("buy_deck_script"),
        Buffer.from([0x07]),
        name("b"),
        Buffer.from([0x01, 0x03]),
        name("pad_choose"),
        name("c"),
        Buffer.from([0x04, 0x01]),
        name("KillSpawnedScript"),
        name("d"),
        Buffer.from([0x01, 0x24]),
    ]);
    const names = new Map([[checksum("pad_choose"), "pad_choose"]]);
    assert.deepEqual(menuRowScripts(code, names), [checksum("a"), checksum("b"), checksum("c")]);
});

test("nonlocalBonesField: the source game's list, none (empty) when it has none - its body shapes scale every bone locally (round SKATERUI)", () => {
    assert.deepEqual(nonlocalBonesField(undefined), [NONLOCAL_BONES, "[\n    ]"]);
    assert.deepEqual(nonlocalBonesField("[\n    left_collar\n]"), [NONLOCAL_BONES, "[\n    left_collar\n]"]);
});

test("withoutFields (round T1CAS): a roster's key bindings left out of the closure, at any depth", () => {
    const roster =
        "[\n    {\n        name=custom\n        trick_mapping={}\n        default_trick_mapping=CustomTricks\n" +
        "        specials={\n            [\n                {trickslot=SpAir_R_D_Circle trickname=Trick_McTwist}\n            ]\n        }\n" +
        "        default_appearance=appearance_custom_skater_male\n    }\n]";
    const out = withoutFields(roster, ROSTER_BINDINGS);
    assert.doesNotMatch(out, /CustomTricks|Trick_McTwist|trick_mapping|specials/);
    assert.match(out, /name=custom/);
    assert.match(out, /default_appearance=appearance_custom_skater_male/);
    // (a key that only ends in a binding's name is kept)
    assert.match(withoutFields("{my_specials=1}", ROSTER_BINDINGS), /my_specials=1/);
});

test("CAS_RIGS.THUG1 (round T1CAS): its main page and item command, its Create-a-Skater level's scripts, its own rig", () => {
    const rig = CAS_RIGS.THUG1!;
    assert.equal(rig.install, "thug1");
    assert.deepEqual(rig.menu, { script: "edit_skater_create_main_menu", item: "edit_skater_icon_menu_add_item" });
    assert.equal(rig.levelScripts, "CAS_BEDROOM");
    assert.equal(typeof rig.retarget, "function");
});

test("qbFiles (round T1CAS): the staged .qb in name order, then the level's script files", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qbfiles"));
    fs.writeFileSync(path.join(dir, "b.qb"), Buffer.from([0]));
    fs.writeFileSync(path.join(dir, "a.qb"), Buffer.from([0]));
    fs.writeFileSync(path.join(dir, "c.txt"), "x");
    const names = qbFiles(dir, new Map([["cas_bedroom_scripts.qb", Buffer.from([0])]])).map(([n]) => n);
    assert.deepEqual(names, ["a.qb", "b.qb", "cas_bedroom_scripts.qb"]);
});

test("(round T1CUTACTORS) sameNameRules: bones by name; those hung from the root in both skeletons carry their clip's positions", () => {
    const rest = (n: number) =>
        Array.from({ length: n }, () => ({
            q: [0, 0, 0, 1] as [number, number, number, number],
            t: [0, 0, 1] as [number, number, number],
        }));
    // source: root, pelvis (root's), spine (pelvis's), jaw (spine's), board (root's)
    const source = { ids: [1, 2, 3, 4, 5], parents: [-1, 0, 1, 2, 0], rest: rest(5) };
    // target: root, pelvis, spine, board, extra (spine's - no source bone)
    const target = { ids: [1, 2, 3, 5, 9], parents: [-1, 0, 1, 0, 2], rest: rest(5) };
    assert.deepEqual(sameNameRules(source, target), [
        { kind: "map", source: 0, carry: null },
        { kind: "map", source: 1, carry: "scale" },
        { kind: "map", source: 2, carry: null },
        { kind: "map", source: 4, carry: "scale" },
        { kind: "rest" },
    ]);
});

const u32le = (n: number): number[] => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(n >>> 0);
    return [...b];
};

test("a set's own names for its game's scripts: calls and values renamed, keys and strings not (round PORTGAP 3)", () => {
    assert.equal(casScriptName("thps4", "launch_boardshop_menu"), "thps4_cas_launch_boardshop_menu");
    const to = new Map([[checksum("page"), checksum("thps4_cas_page")]]);
    // (`page page=page`: the call and the value renamed, the key kept)
    const page = u32le(checksum("page"));
    const code = Buffer.from([0x16, ...page, 0x16, ...page, 0x07, 0x16, ...page, 0x01]);
    const out = withNamesRenamed(code, to);
    assert.equal(out.readUInt32LE(1), checksum("thps4_cas_page"));
    assert.equal(out.readUInt32LE(6), checksum("page"));
    assert.equal(out.readUInt32LE(12), checksum("thps4_cas_page"));
    const names = new Map([["launch_boardshop_menu", "thps4_cas_launch_boardshop_menu"]]);
    assert.equal(
        withTextRenamed(
            '[{pad_choose_script=Launch_Boardshop_Menu text="launch_boardshop_menu" launch_boardshop_menu=1}]',
            names,
        ),
        '[{pad_choose_script=thps4_cas_launch_boardshop_menu text="launch_boardshop_menu" launch_boardshop_menu=1}]',
    );
});
