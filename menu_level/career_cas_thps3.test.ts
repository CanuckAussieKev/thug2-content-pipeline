// NOT ORIGINAL - career_cas_thps3.ts: THPS3's Create-a-Skater translated (round T3CAS2).

import assert from "node:assert/strict";
import { test } from "node:test";
import * as zlib from "node:zlib";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import {
    boardshopRows,
    deckBitsOf,
    deckUsers,
    editScriptsNs,
    evalMeshes,
    evalTarget,
    exceptionsData,
    exceptionsScript,
    flagsOf,
    LOCKED_ROWS,
    pageRow,
    scriptBodies,
    sourceLooksText,
    statementParams,
} from "./career_cas_thps3.ts";
import { doneNs, doneRows } from "./career_cas_thps3_done.ts";
import { readPngBgra } from "./ported_career_hud.ts";

const SCRIPTS = scriptBodies(
    [
        "script set_male_skintone_2 {",
        "    SetSkaterHSV h=0 s=0 v=78 ",
        '    ReplaceSkinTexture replace="CS_NH_M_wht_hand.png" with="CS_NH_M_bwn_hand.png" image_dir=<image_dir> ',
        "} ",
        "script AddMaleHead2 {",
        '    ReplaceSkinTexture replace="CS_NN_face_M_A_01.png" with=<texture> image_dir="textures/skater_m" ',
        '    set_male_skintone_2 image_dir="textures/skater_m" ',
        "} ",
        "script replace_boardsdown {",
        '    ReplaceSkinTexture {replace="CS_NH_board.png" with=<texture> image_dir="textures/boards"} ',
        "} ",
        "script apply_mesh_with_skintone {",
        "    VerifyParam param=body_part func=apply_mesh_with_skintone <...> ",
        "    if GotParam light_face {",
        "        ApplyMesh partChecksum=<body_part> mesh=<light_mesh> ",
        "    } else {",
        "        if GotParam tan_face {",
        "            ApplyMesh partChecksum=<body_part> mesh=<tan_mesh> ",
        "        } else {",
        '            script_assert "no face" ',
        "        } ",
        "    } ",
        "} ",
        "script possibly_replace_male_skullcap {",
        "    if GotParam <look_for_param> {",
        "        VerifyParam param=skullcap_texture func=possibly_replace_male_skullcap <...> ",
        "        if GotParam light_face {",
        '            ReplaceSkinTexture replace="cs_nn_face_M_W_01.png" with=<skullcap_texture> image_dir="textures\\\\skater_m" ',
        "        } else {",
        "            if GotParam tan_face {",
        '                ReplaceSkinTexture replace="cs_nn_face_M_A_01.png" with=<skullcap_texture> image_dir="textures\\\\skater_m" ',
        "            } ",
        "        } ",
        "    } ",
        "} ",
        "script replace_male_skullcap {",
        "    ForEachIn male_skullcap_list do=possibly_replace_male_skullcap params=<...> ",
        "} ",
        "script apply_beard {",
        '    apply_mesh_with_skintone {body_part=jaw light_mesh="models/skater_m/Jaw_M_W_Beard.skn" tan_mesh="models/skater_m/Jaw_M_A_Beard.skn" <...>} ',
        "} ",
    ].join("\n"),
);
const scripts = (name: string): readonly string[] | undefined => SCRIPTS.get(name.toLowerCase());

test("statementParams: strings, numbers, <params> and <...>", () => {
    const p = statementParams(
        ' replace="a.png" with=<texture> h=12 image_dir=<missing> <...>',
        new Map<string, string | number>([
            ["texture", "b.png"],
            ["x", 1],
        ]),
    );
    assert.equal(p.get("replace"), "a.png");
    assert.equal(p.get("with"), "b.png");
    assert.equal(p.get("h"), 12);
    assert.equal(p.has("image_dir"), false);
    assert.equal(p.get("x"), 1);
});

test("evalTarget: a head's target - its face texture, then its skin tone's colour and textures", () => {
    const r = evalTarget(scripts, "AddMaleHead2", new Map([["texture", "face2.png"]]));
    assert.deepEqual(r.swaps, [
        { replace: "CS_NN_face_M_A_01.png", with: "textures/skater_m/face2.png" },
        { replace: "CS_NH_M_wht_hand.png", with: "textures/skater_m/CS_NH_M_bwn_hand.png" },
    ]);
    assert.deepEqual(r.hsv, { h: 0, s: 0, v: 78 });
    assert.deepEqual(r.dynamic, []);
    assert.deepEqual(evalTarget(scripts, "replace_boardsdown", new Map([["texture", "deck.png"]])).swaps, [
        { replace: "CS_NH_board.png", with: "textures/boards/deck.png" },
    ]);
    assert.deepEqual(evalTarget(scripts, "not_there", new Map()).dynamic, ["not_there"]);
});

test("evalTarget: ForEachIn over a list - a hair's skullcap by the head's skin and face flags (round T3CAS3)", () => {
    const lists = (name: string) =>
        name === "male_skullcap_list"
            ? [
                  new Map<string, string | number | boolean>([
                      ["look_for_param", "light_skin_1"],
                      ["skullcap_texture", "cs_nn_face_M_W_H01.png"],
                  ]),
                  new Map<string, string | number | boolean>([
                      ["look_for_param", "tan_skin_2"],
                      ["skullcap_texture", "cs_nn_face_M_A_H02.png"],
                  ]),
              ]
            : undefined;
    const head = (...flags: string[]) => new Map<string, string | number | boolean>(flags.map((f) => [f, true]));
    assert.deepEqual(evalTarget(scripts, "replace_male_skullcap", head("tan_skin_2", "tan_face"), lists).swaps, [
        { replace: "cs_nn_face_M_A_01.png", with: "textures\\skater_m/cs_nn_face_M_A_H02.png" },
    ]);
    assert.deepEqual(evalTarget(scripts, "replace_male_skullcap", head("light_skin_1", "light_face"), lists).swaps, [
        { replace: "cs_nn_face_M_W_01.png", with: "textures\\skater_m/cs_nn_face_M_W_H01.png" },
    ]);
    // no head with a listed skin: nothing; no lists: the ForEachIn is noted as not run
    assert.deepEqual(evalTarget(scripts, "replace_male_skullcap", head("dark_face"), lists).swaps, []);
    assert.equal(evalTarget(scripts, "replace_male_skullcap", head("light_skin_1")).dynamic.length, 1);
});

test("evalMeshes: a meshscript's mesh for each face", () => {
    assert.deepEqual(evalMeshes(scripts, "apply_beard", new Map([["light_face", true]])), [
        "models/skater_m/Jaw_M_W_Beard.skn",
    ]);
    assert.deepEqual(evalMeshes(scripts, "apply_beard", new Map([["tan_face", true]])), [
        "models/skater_m/Jaw_M_A_Beard.skn",
    ]);
    assert.deepEqual(evalMeshes(scripts, "apply_beard", new Map([["dark_face", true]])), []);
});

test("flagsOf: bare flags and the flags structure's", () => {
    const s = new qb.Struct([
        [null, new qb.Name(qb.checksum("hidden"))],
        [new qb.Name(qb.checksum("flags")), new qb.Struct([[null, new qb.Name(qb.checksum("no_hair"))]])],
    ]);
    assert.deepEqual(flagsOf(s), [qb.checksum("hidden"), qb.checksum("no_hair")]);
});

test("exceptionsScript: every condition tested first, then the parts disqualified", () => {
    const n = (s: string): qb.Name => new qb.Name(qb.checksum(s));
    const names = new Map(["hair", "head", "flag", "is_pro_head", "glasses"].map((s) => [qb.checksum(s), s]));
    const table = [
        new qb.Struct([
            [n("condition"), new qb.Struct([[n("flag"), n("is_pro_head")]])],
            [
                n("disqualify"),
                [
                    new qb.Struct([[null, n("hair")]]),
                    new qb.Struct([
                        [null, n("glasses")],
                        [null, "i-Patch"],
                    ]),
                ],
            ],
        ]),
    ];
    const made = exceptionsScript(
        table,
        [
            ["head", "t_m_head"],
            ["hair", "t_m_hair"],
            ["glasses", "t_m_glasses"],
        ],
        names,
        "t_body",
        "t_m_head",
    );
    assert.equal(made.conditions, 1);
    const text = made.text;
    assert.ok(text.indexOf("PartGotFlag part=t_m_head flag=is_pro_head") < text.indexOf("ClearPart part=t_m_hair"));
    assert.match(text, /ChecksumEquals a=<desc_id> b=`i-Patch`/);
});

// a PNG of the given header fields and raw (filtered) rows
function png(
    width: number,
    height: number,
    depth: number,
    colour: number,
    interlace: number,
    rows: Buffer,
    plte?: Buffer,
): Buffer {
    const chunk = (type: string, body: Buffer): Buffer => {
        const head = Buffer.alloc(8);
        head.writeUInt32BE(body.length, 0);
        head.write(type, 4, "latin1");
        return Buffer.concat([head, body, Buffer.alloc(4)]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = depth;
    ihdr[9] = colour;
    ihdr[12] = interlace;
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk("IHDR", ihdr),
        ...(plte ? [chunk("PLTE", plte)] : []),
        chunk("IDAT", zlib.deflateSync(rows)),
        chunk("IEND", Buffer.alloc(0)),
    ]);
}

test("readPngBgra: a 4-bit paletted PNG (THPS3's CAS textures)", () => {
    // 3 x 1: indices 1, 2, 0 -> bytes 0x12 0x00 (filter 0)
    const p = readPngBgra(
        png(3, 1, 4, 3, 0, Buffer.from([0, 0x12, 0x00]), Buffer.from([0, 0, 0, 255, 0, 0, 0, 255, 0])),
    );
    assert.deepEqual([...p.bgra], [0, 0, 255, 255, 0, 255, 0, 255, 0, 0, 0, 255]);
});

test("readPngBgra: an interlaced (Adam7) 8-bit greyscale PNG", () => {
    // 2 x 2: pass 1 (0, 0), pass 6 (1, 0), pass 7 row 1 (0, 1) (1, 1) - each row a filter byte and its samples
    const rows = Buffer.from([0, 10, 0, 20, 0, 30, 40]);
    const p = readPngBgra(png(2, 2, 8, 0, 1, rows));
    assert.deepEqual(
        [...p.bgra].filter((_, i) => i % 4 === 0),
        [10, 20, 30, 40],
    );
});

test("a pro's locked rows: THPS3.exe 0x00441CC0's - Name for a pro, the rest of General and Face for a pro or a locked head (T3CAS5)", () => {
    assert.deepEqual(LOCKED_ROWS["cas_name"], ["is_pro"]);
    assert.deepEqual(LOCKED_ROWS["cas_face"], ["is_pro", "is_head_locked"]);
    assert.equal(LOCKED_ROWS["cas_hair"], undefined);
    const face = pageRow("thps3", "Face", "edit_skater_face", false, "CAS_Face");
    assert.match(
        face,
        /is_enabled_script=thps3_cas_row_enabled\n\s+is_enabled_params=\{locked_if_is_pro locked_if_is_head_locked\}/,
    );
    const hair = pageRow("thps3", "Hair", "edit_skater_hair", true, "cas_hair");
    assert.doesNotMatch(hair, /is_enabled/);
    assert.match(hair, /modifier/);
    const ns = editScriptsNs("thps3");
    assert.match(ns, /script thps3_cas_row_enabled \{/);
    assert.match(
        ns,
        /if GotParam locked_if_is_head_locked \{\n\s+if GotParam is_head_locked \{\n\s+if \(<is_head_locked> = 1\) \{\n\s+return is_enabled=0/,
    );
    // (the page's title: Edit Skater for a locked skater, Create Skater else - 0x00442D40)
    assert.match(
        ns,
        /script thps3_cas_page \{[\s\S]*page_title = "Create Skater"[\s\S]*page_title = "Edit Skater"[\s\S]*title=<page_title>/,
    );
    // (the page opens with its locked rows locked, the first open one selected)
    assert.match(ns, /title=<page_title>\n {4}thps3_cas_page_locks\n\}/);
    assert.match(ns, /script thps3_cas_page_locks \{[\s\S]*not_focusable[\s\S]*data=\{grid_index=<first>\}/);
});

test("THPS3's boardshop rows: Change Deck, Griptape, Wheel Color under THUG2's Deck page's menus (T3CAS8)", () => {
    const menu = [
        'children=[{Type=textmenuelement auto_id text="Boardshop" static dont_gray drawer=Title dont_gray} {Type=textmenuelement auto_id text="Change Deck" target="ChangeToDeckMenu"} {Type=textmenuelement auto_id text="Griptape" target="ChangeToGripTapeMenu"} {Type=textmenuelement auto_id text="Wheel Color" link=wheel_color_menu target="ShowDeck"} {Type=textmenuelement auto_id text="Done" target="MakeBoardshopBackOut"}]',
    ];
    const wheel = ["params={field_id=boarddown subfield_id=hue slider_id=wheel_color_hue}"];
    assert.deepEqual(boardshopRows(menu, wheel), [
        { text: "Change Deck", category: "boarddown", colour: false, menu: "deck_graphic_menu" },
        { text: "Griptape", category: "boardup", colour: false, menu: "grip_tape_style_menu" },
        { text: "Wheel Color", category: "boarddown", colour: true, menu: "wheel_color_menu" },
    ]);
    assert.deepEqual(boardshopRows([], wheel), []);
});

test("a deck set's users: every skater an entry of its deck pictures names (T3CAS8)", () => {
    const names = new Map<number, string>();
    const name = (n: string): qb.Name => {
        names.set(qb.checksum(n), n);
        return new qb.Name(qb.checksum(n));
    };
    const entry = (users: string[], pre: string): qb.Struct =>
        new qb.Struct([
            [new qb.Name(qb.checksum("CanBeUsedBy")), users.map(name)],
            [new qb.Name(qb.checksum("PreName")), pre],
        ]);
    const users = deckUsers(
        [entry(["Hawk"], "Hawk"), entry(["Junnosuke"], "Hawk"), entry(["Custom"], "Custom")],
        names,
    );
    assert.deepEqual(users.get("hawk"), ["Hawk", "Junnosuke"]);
    assert.deepEqual(users.get("junnosuke"), ["Hawk", "Junnosuke"]);
    assert.deepEqual(users.get("custom"), ["Custom"]);
    assert.equal(deckUsers(undefined, names).size, 0);
});

// (round T3LOAD3) a deck's bit in its skater's DeckFlags: its place among the entries with that skater's flag
test("deckBitsOf: the n-th entry of a skater's decks is bit n, counted per skater (T3LOAD3)", () => {
    const names = new Map<number, string>();
    const name = (n: string): qb.Name => {
        names.set(qb.checksum(n), n);
        return new qb.Name(qb.checksum(n));
    };
    const deck = (flag: string): qb.Struct => new qb.Struct([[null, name(flag)]]);
    const decks = new Map([
        ["hawk", ["Hawk"]],
        ["custom", ["Custom"]],
    ]);
    const arr = [deck("hawk"), deck("custom"), deck("hawk"), deck("other"), deck("hawk")];
    const bits = deckBitsOf(arr, decks, names);
    assert.deepEqual(
        arr.map((o) => bits.get(o)),
        [0, 0, 1, undefined, 2],
    );
});

// (round T3LOAD) a saved skater file's looks: each body's parts by THPS3's category, THPS3's info fields and special slots
test("source_looks: THPS3's categories as the set's parts per body, its roster's info fields (T3LOAD)", () => {
    const k = (n: string): qb.Name => new qb.Name(qb.checksum(n));
    const slots = [new qb.Struct([]), new qb.Struct([])];
    const roster = [
        new qb.Struct([
            [k("name"), k("custom")],
            [k("age"), 16],
            [k("specials"), new qb.Struct([[null, slots]])],
        ]),
    ];
    const names = new Map([
        [qb.checksum("name"), "name"],
        [qb.checksum("age"), "age"],
        [qb.checksum("specials"), "specials"],
    ]);
    const text = sourceLooksText(
        [
            { type: "male", set: "m" },
            { type: "female", set: "f" },
        ],
        ["Head", "Torso"],
        (set, c) => `thps3_${set}_${c}`.toLowerCase(),
        "thps3_body",
        roster,
        names,
        "thps3_cas_body_shape",
    );
    assert.match(text, /body_part=thps3_body board_part=board shape_part=body_shape shape_script=thps3_cas_body_shape/);
    assert.match(text, /\{type=male parts=\{Head=thps3_m_head Torso=thps3_m_torso\}\}/);
    assert.match(text, /\{type=female parts=\{Head=thps3_f_head Torso=thps3_f_torso\}\}/);
    assert.match(text, /kept=\[body_type height_scale weight_scale scaling_mode\]/);
    assert.match(text, /info_fields=\[name age specials\]/);
    assert.match(text, /special_slots=2/);
});

// (round T3LOAD) the Done page: THPS3's rows, Save changes and Done run; (round T3LOAD2) Reset Appearance and Randomize
// appearance run their targets' statements, Save changes' files menu
test("the Done page: cas_done_children's rows, their targets run, Save changes' files menu (T3LOAD, T3LOAD2)", () => {
    const row = (text: string, target: string): qb.Struct =>
        new qb.Struct([
            [new qb.Name(qb.checksum("text")), text],
            [new qb.Name(qb.checksum("target")), target],
        ]);
    const scripts = new Map([
        ["reset_to_defaults", ["ResetDefaultAppearance", "ResetDefaultStats", "reload_cas"]],
        ["randomize_appearance", ["RandomizeAppearance", "reload_cas"]],
        ["unknown_target", ["SomethingElse"]],
    ]);
    const rows = doneRows(
        [
            row("Save changes", "_EditCurrentSaveCAS"),
            row("Reset Appearance", "reset_to_defaults"),
            row("Randomize appearance", "randomize_appearance"),
            row("Mystery", "unknown_target"),
            row("Done", "go_back"),
        ],
        new Map(),
        (name) => scripts.get(name),
    );
    assert.deepEqual(
        rows.map((r) => r.runs),
        ["save", "lines", "lines", undefined, "back"],
    );
    assert.deepEqual(rows[1]?.lines, [
        "PortedCareer_ResetAppearance player=<CurrentSkaterProfileIndex>",
        "RefreshSkaterModel skater=0 profile=<CurrentSkaterProfileIndex>",
    ]);
    assert.deepEqual(rows[3]?.missing, ["SomethingElse"]);
    const ns = doneNs("thps3", rows, "Done", 15);
    assert.match(ns, /text="Save changes" [^\n]* pad_choose_script=thps3_cas_save\}/);
    assert.match(ns, /text="Reset Appearance" [^\n]* pad_choose_script=thps3_cas_done_run_1\}/);
    assert.match(
        ns,
        /script thps3_cas_done_run_2 \{\n {4}GetCurrentSkaterProfileIndex\n {4}PortedCareer_RandomizeAppearance/,
    );
    assert.match(ns, /text="Mystery" [^\n]* not_focusable=not_focusable\}/);
    assert.match(ns, /text="Done" [^\n]* pad_choose_script=thps3_cas_done_back\}/);
    assert.match(ns, /keyboard_title="Enter name:"\n\s+min_length=1\n\s+max_length=16/);
    assert.match(ns, /if PortedCareer_CasFileExists name=<string> \{/);
    // (No on "Overwrite previous save?": back to the keyboard with the name typed)
    assert.match(
        ns,
        /title="Overwrite" text="Overwrite previous save\?"[^\n]*text="No" pad_choose_script=thps3_cas_save pad_choose_params=\{typed=<string>\}/,
    );
    // (a new name: THPS3's files menu - Create new first, the files, the free space; none - saved at once)
    assert.match(ns, /if ! PortedCareer_CasFiles own icon_kb=15 \{\n\s+thps3_cas_save_write name=<name>/);
    assert.match(ns, /title="THPS3 files"/);
    assert.match(ns, /add_roundbar_menu_item text="Create new" pad_choose_script=thps3_cas_save_write/);
    assert.match(ns, /title="Overwrite" text="Overwrite previous file\?"[^\n]*replace=<file>/);
    // (round T3LOAD3) both overwrite questions open on Yes, THPS3's first line
    assert.equal(ns.match(/text="Yes" id=thps3_dialog_first_line /g)?.length, 2);
    assert.equal(
        ns.match(/FireEvent type=focus target=dialog_box_vmenu data=\{child_id=thps3_dialog_first_line\}/g)?.length,
        2,
    );
    assert.match(ns, /"Space needed: %k KB" k=<needed_kb>/);
    assert.match(ns, /"Free space: %k KB" k=<free_kb>/);
    assert.match(ns, /if PortedCareer_SaveCas name=<name> replace=<replace> \{/);
    assert.match(ns, /title="Error !" text="Save failed !"/);
});

// (round T3LOAD2) what Reset Appearance and Randomize appearance read: a body's own fields, the categories in order with
// their random_probability, the reset's and the randomizing's facts; an exception table as data
test("source_looks: Reset / Randomize facts and the exception table as data (T3LOAD2)", () => {
    const text = sourceLooksText(
        [{ type: "male", set: "m" }],
        ["Head", "Hat"],
        (set, c) => `thps3_${set}_${c}`.toLowerCase(),
        "thps3_body",
        [],
        new Map(),
        "thps3_cas_body_shape",
        {
            bodies: new Map([["male", ["default_profile=appearance_custom_skater_male", "exceptions=[]"]]]),
            categories: [{ name: "Head" }, { name: "Hat", probability: 0.5 }],
            reset: "{fields={height_scale={scale=1.0}} parts={Hat={h=0}} base=appearance_default_male}",
            randomize: "{fixed=[boardup boarddown] locked=head weight={min=130 max=250 per=0.00555555569}}",
        },
    );
    assert.match(text, /\{type=male parts=\{[^}]*\} default_profile=appearance_custom_skater_male exceptions=\[\]\}/);
    assert.match(text, /categories=\[\{name=Head\} \{name=Hat random_probability=0.5\}\]/);
    assert.match(
        text,
        /reset=\{fields=\{height_scale=\{scale=1.0\}\} parts=\{Hat=\{h=0\}\} base=appearance_default_male\}/,
    );
    assert.match(text, /randomize=\{fixed=\[boardup boarddown\] locked=head weight=/);

    const k = (n: string): qb.Name => new qb.Name(qb.checksum(n));
    const names = new Map(["hat", "head", "flag", "flag_is_not", "no_hats", "is_bald"].map((n) => [qb.checksum(n), n]));
    const table = [
        new qb.Struct([
            [k("condition"), new qb.Struct([[k("flag"), k("no_hats")]])],
            [k("disqualify"), [new qb.Struct([[null, k("hat")]])]],
        ]),
        new qb.Struct([
            [
                k("condition"),
                new qb.Struct([
                    [null, k("head")],
                    [k("flag_is_not"), k("is_bald")],
                ]),
            ],
            [
                k("disqualify"),
                new qb.Struct([
                    [null, k("hat")],
                    [null, "Beanie"],
                ]),
            ],
        ]),
        new qb.Struct([
            [
                k("condition"),
                new qb.Struct([
                    [null, k("head")],
                    [null, "Tony Hawk"],
                ]),
            ],
            [k("disqualify"), [new qb.Struct([[k("flag"), k("is_bald")]])]],
        ]),
    ];
    const data = exceptionsData(
        table,
        [
            ["Head", "thps3_m_head"],
            ["Hat", "thps3_m_hat"],
        ],
        names,
    );
    assert.equal(
        data,
        "[{condition={flag=no_hats} disqualify=[{part=thps3_m_hat}]} " +
            '{condition={part=thps3_m_head flag_is_not=is_bald} disqualify=[{part=thps3_m_hat desc="Beanie"}]} ' +
            '{condition={part=thps3_m_head desc="Tony Hawk"} disqualify=[{flag=is_bald}]}]',
    );
});

test("pageRow: a part's camera - its game's show script as the row's cam_anim_sub (round CAREERFE2)", () => {
    assert.match(
        pageRow("thps3", "Hair", "thps3_hair_menu", false, undefined, "CASHeadCamAnim"),
        /\n {12}cam_anim_sub=CASHeadCamAnim\n/,
    );
    assert.doesNotMatch(pageRow("thps3", "Hair", "thps3_hair_menu", false, undefined), /cam_anim_sub/);
});
