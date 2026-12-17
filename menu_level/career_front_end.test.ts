import assert from "node:assert/strict";
import { test } from "node:test";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import {
    addCasExitHook,
    addCasPlaceHook,
    addSelectLogoHook,
    addShopPlaceHooks,
    addSkaterLightsHook,
    calledPlace,
    dropStatsBlockMadeTwice,
    FRONT_END_HOOKS,
    frontEndLayer,
    frontEndStart,
    SELECT_SHORTCUT,
    type SourceScripts,
    screenPlace,
    selectHandler,
    tvStillLines,
} from "./career_front_end.ts";

// A statement's tokens: names (0x16), `=` (0x07) between a key and its value.
type Tok = [number, Buffer];
const word = (n: number): Buffer => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(n >>> 0);
    return b;
};
function statement(text: string, names: Map<number, string>): Tok[] {
    const out: Tok[] = [];
    for (const part of text.split(" ")) {
        const [k, v] = part.split("=");
        for (const [i, w] of [k!, v].entries()) {
            if (w === undefined) continue;
            if (i === 1) out.push([0x07, Buffer.alloc(0)]);
            const [obj, cmd] = w.includes(":") ? w.split(":") : [undefined, w];
            if (obj !== undefined) {
                names.set(qb.checksum(obj), obj);
                out.push([0x16, word(qb.checksum(obj))], [0x42, Buffer.alloc(0)]);
            }
            names.set(qb.checksum(cmd!), cmd!);
            out.push([0x16, word(qb.checksum(cmd!))]);
        }
    }
    return out;
}
function source(scripts: Record<string, string[]>, clips: string[]): SourceScripts {
    const names = new Map<number, string>();
    const lines = new Map<number, Tok[][]>();
    for (const [name, body] of Object.entries(scripts))
        lines.set(
            qb.checksum(name),
            body.map((s) => statement(s, names)),
        );
    return { names, lines, clips: new Set(clips) };
}

// THPS4's (skateshop.qb): its menu's skater and camera, its CAS page's node, its main CAS page's camera.
const THPS4 = source(
    {
        create_ss_menu: [
            "PlaySkaterCamAnim name=SS_SkaterChoosing play_hold",
            "skater:Obj_MoveToNode name=TRG_SS_SkaterChoosing orient",
        ],
        skateshop_create_cas_menu: ["skater:Obj_MoveToNode name=TRG_SS_Appearance orient"],
        edit_skater_create_main_menu: ["PlaySkaterCamAnim name=SS_Appearance play_hold"],
        create_stats_menu: ["make_new_menu menu_id=stats_menu"],
    },
    ["SS_Appearance", "SS_Appearance_Face"],
);

test("screenPlace: a screen script's node and camera clip, their flags", () => {
    const p = screenPlace(THPS4.lines.get(qb.checksum("create_ss_menu")), THPS4.names);
    assert.deepEqual(p, {
        node: "TRG_SS_SkaterChoosing",
        nodeFlags: ["orient"],
        clip: "SS_SkaterChoosing",
        clipFlags: ["play_hold"],
    });
    assert.deepEqual(screenPlace(THPS4.lines.get(qb.checksum("create_stats_menu")), THPS4.names), {
        nodeFlags: [],
        clipFlags: [],
    });
});

test("frontEndLayer: its game's nodes and clips in THUG2's front-end names, THUG2's main menu's none", () => {
    const screens = new Map([
        ["menu", "create_ss_menu"],
        ["appearance", "skateshop_create_cas_menu"],
        ["stats", "create_stats_menu"],
    ]);
    const layer = frontEndLayer("thps4", THPS4, screens, "edit_skater_create_main_menu");
    assert.equal(layer.global, "thps4_front_end_layer");
    // the menu's place: its clip then its node; the stats screen none
    assert.match(
        layer.ns,
        /if ChecksumEquals a=<screen> b=menu \{\n {8}KillSkaterCamAnim all\n {8}PlaySkaterCamAnim name=SS_SkaterChoosing play_hold\n {8}skater:Obj_MoveToNode name=TRG_SS_SkaterChoosing orient\n {4}\}/,
    );
    assert.doesNotMatch(layer.ns, /b=stats/);
    assert.match(
        layer.ns,
        /script thps4_front_end_cas_skater \{\n {4}Obj_MoveToNode name=TRG_SS_Appearance orient\n\}/,
    );
    // the CAS camera: the main page's clip, its own clips as named, THUG2's careerCam its menu's
    assert.match(layer.ns, /script thps4_front_end_camera \{\n {4}clip = SS_Appearance\n/);
    assert.match(layer.ns, /b=SS_Appearance_Face \{\n {12}clip = SS_Appearance_Face/);
    assert.match(layer.ns, /b=careerCam \{\n {12}clip = SS_SkaterChoosing/);
    for (const hook of Object.values(FRONT_END_HOOKS))
        assert.match(layer.ns, new RegExp(`\\n {4}${hook}=thps4_front_end_`));
    assert.match(layer.ns, /\n {4}spin_menu_visible=thps4_front_end_none\n/);
    assert.match(layer.ns, /\n {4}cas_setup_rotating_camera=thps4_front_end_camera\n/);
    // nothing of THUG2's main menu
    assert.doesNotMatch(layer.ns, /trg_playerrestart|TRG_TR_Level_Light|virtual_cam/i);
    // its game handed pad_select nothing: THUG2's Select shortcut none (round CAREERSHOP3)
    assert.match(layer.ns, new RegExp(`\\n {4}${SELECT_SHORTCUT}=thps4_front_end_none\\n`));
});

test("frontEndLayer (round T4SEL, D-126): the skater select at its Edit Skater's node and camera, its script its own", () => {
    const src = source(
        {
            create_ss_menu: [
                "PlaySkaterCamAnim name=SS_SkaterChoosing play_hold",
                "skater:Obj_MoveToNode name=TRG_SS_SkaterChoosing orient",
            ],
            skateshop_create_cas_menu: ["skater:Obj_MoveToNode name=TRG_SS_Appearance orient"],
            edit_skater_create_main_menu: ["PlaySkaterCamAnim name=SS_Appearance play_hold"],
            launch_select_skater_menu: [
                "PlaySkaterCamAnim name=SS_SkaterChoosing play_hold",
                "skater:Obj_MoveToNode name=TRG_SS_SkaterChoosing orient",
                "MakeSkaterGoto SkateshopAI",
            ],
        },
        ["SS_Appearance"],
    );
    const screens = new Map([
        ["menu", "create_ss_menu"],
        ["appearance", "skateshop_create_cas_menu"],
        ["skater", "launch_select_skater_menu"],
    ]);
    const extras = { shop: "SkateshopAI", placedAs: { skater: ["appearance", "casMain"] } };
    const layer = frontEndLayer("thps4", src, screens, "edit_skater_create_main_menu", extras);
    assert.match(
        layer.ns,
        /b=skater \{\n {8}KillSkaterCamAnim all\n {8}PlaySkaterCamAnim name=SS_Appearance play_hold\n {8}skater:Obj_MoveToNode name=TRG_SS_Appearance orient\n {4}\}/,
    );
    // the menu keeps its own place
    assert.match(layer.ns, /b=menu \{\n {8}KillSkaterCamAnim all\n {8}PlaySkaterCamAnim name=SS_SkaterChoosing/);
    assert.ok(layer.report.some((l) => /its skater screen at the place of its appearance \+ casMain/.test(l)));
    // the shop skater script, run again on each skater the select shows, keeps him at the open screen's place
    assert.match(layer.ns, /script thps4_front_end_place \{\n {4}change thps4_front_end_screen=<screen>\n/);
    assert.match(
        layer.ns,
        /script thps4_front_end_screen_skater \{\n(?:.*\n)*? {4}if ChecksumEquals a=\(thps4_front_end_screen\) b=skater \{\n {8}Obj_MoveToNode name=TRG_SS_Appearance orient\n {8}return\n {4}\}\n(?:.*\n)*? {4}Obj_MoveToNode name=TRG_SS_SkaterChoosing orient\n\}/,
    );
    assert.match(layer.ns, /\n {4}front_end_shop_place=thps4_front_end_screen_skater\n/);
    // without the decision: its own place
    const own = frontEndLayer("thps4", src, screens, "edit_skater_create_main_menu", { shop: "SkateshopAI" });
    assert.match(own.ns, /b=skater \{\n {8}KillSkaterCamAnim all\n {8}PlaySkaterCamAnim name=SS_SkaterChoosing/);
});

test("selectHandler: the script a game hands pad_select as an event handler, none for a button mapping", () => {
    const tok = (t: number, name?: string): Tok => [t, name === undefined ? Buffer.alloc(0) : word(qb.checksum(name))];
    const names = new Map(
        [
            ["pad_select", "my_select"],
            ["select", "x"],
        ]
            .flat()
            .map((n) => [qb.checksum(n), n] as const),
    );
    const handler: Tok[] = [
        tok(0x05),
        tok(0x03),
        tok(0x16, "pad_select"),
        tok(0x16, "my_select"),
        tok(0x04),
        tok(0x06),
    ];
    const mapping: Tok[] = [tok(0x05), tok(0x16, "select"), tok(0x16, "pad_select"), tok(0x06)];
    const mk = (line: Tok[]): SourceScripts => ({ names, lines: new Map([[1, [line]]]), clips: new Set() });
    assert.equal(selectHandler(mk(handler)), "my_select");
    assert.equal(selectHandler(mk(mapping)), undefined);
});

const SKATESHOP = `script SkateshopAI {
    skater:Obj_MoveToNode name=trg_playerrestart orient
    skater:Rotate y=190
    FakeLights percent=100 prefix=TRG_TR_Level_Light
}
script select_skater_menu_back {
    skater:Obj_MoveToNode name=trg_playerrestart orient
    FakeLights percent=50 prefix=TRG_TR_Level_Light
}
__register_checksums__ x
`;

test("addShopPlaceHooks: THUG2's main-menu placements and lights made scripts of their own, as they were", () => {
    const out = addShopPlaceHooks(SKATESHOP);
    assert.match(
        out,
        /script SkateshopAI \{\n {4}skater:front_end_shop_place\n {4}front_end_level_lights percent=100\n\}/,
    );
    assert.match(
        out,
        /script select_skater_menu_back \{\n {4}skater:front_end_select_back_place\n {4}front_end_level_lights percent=50\n\}/,
    );
    assert.match(
        out,
        /script front_end_shop_place \{\n {4}Obj_MoveToNode name=trg_playerrestart orient\n {4}Rotate y=190\n\}/,
    );
    assert.match(out, /script front_end_select_back_place \{\n {4}Obj_MoveToNode name=trg_playerrestart orient\n\}/);
    assert.match(
        out,
        /script front_end_level_lights \{\n {4}FakeLights percent=<percent> prefix=TRG_TR_Level_Light\n\}\n__register_checksums__/,
    );
    assert.throws(() => addShopPlaceHooks(SKATESHOP.replace("    skater:Rotate y=190\n", "")), /not found once/);
});

// (round T3SHOP3) THUG2's main-menu skater lights (mainmenu_scripts.qb's globals) a hook; a career's layer lends none.
const CAS_AI = `script CasAI {
    if ! GotParam no_init {
        ClearExceptions 
        if ! Obj_HasModelLights {
            script_assert "No skater lighting!" 
        } 
        Obj_SetLightAmbientColor {
            r=(skater_ambient_color [0]) 
        } 
        Obj_SetLightDirection index=0 heading=60 pitch=350 
        Obj_SetLightDirection index=1 heading=-190 pitch=270 
        CancelRotateDisplay 
    } 
} 
__register_checksums__ x
`;
test("addSkaterLightsHook: CasAI's main-menu lights a script of their own, THUG2's statements as they were", () => {
    const out = addSkaterLightsHook(CAS_AI, "CasAI", "mainmenu_cas.qb", true);
    assert.match(out, /ClearExceptions \n {8}front_end_skater_lights\n {8}CancelRotateDisplay/);
    assert.match(
        out,
        /script front_end_skater_lights \{\n {4}if ! Obj_HasModelLights \{\n {8}script_assert[^\n]*\n {4}\} \n {4}Obj_SetLightAmbientColor \{\n {8}r=\(skater_ambient_color \[0\]\) \n {4}\} \n {4}Obj_SetLightDirection index=0 [^\n]*\n {4}Obj_SetLightDirection index=1 heading=-190 pitch=270 \n\}\n__register_checksums__/,
    );
    // TauntAI's file only calls it
    const taunt = addSkaterLightsHook(CAS_AI.replace("CasAI", "TauntAI"), "TauntAI", "mainmenu_options.qb", false);
    assert.doesNotMatch(taunt, /script front_end_skater_lights/);
    assert.match(taunt, /front_end_skater_lights\n/);
    assert.throws(
        () => addSkaterLightsHook(CAS_AI.replace("skater_ambient_color", "x"), "CasAI", "mainmenu_cas.qb", true),
        /aren't the main menu's/,
    );
});

test("addCasPlaceHook: CasAI's placement a script of its own, THUG2's statements as they were", () => {
    const cas =
        "script CasAI {\n    Obj_MoveToNode name=trg_playerrestart orient\n    FakeLights percent=1\n    Rotate y=190\n}\n";
    const out = addCasPlaceHook(cas);
    assert.match(out, /script CasAI \{\n {4}front_end_cas_place\n {4}FakeLights percent=1\n\}/);
    assert.match(
        out,
        /script front_end_cas_place \{\n {4}Obj_MoveToNode name=trg_playerrestart orient\n {4}Rotate y=190\n\}/,
    );
});

// (round CAREERFE) THPS3's screens: a camera clip named by a string, played by a script the screen's script calls.
test("calledPlace: a string clip in a called script (THPS3's SetCareerMode > MainMenuToPlayer1CamAnim)", () => {
    const t3 = source(
        {
            SetCareerMode: ["SetNetworkMode", "SetGameType Career", "MainMenuToPlayer1CamAnim"],
            MainMenuToPlayer1CamAnim: ["EnableSkaterRotation"],
            Player1ToChangeAppearance: ["SetCurrentSkaterProfile"],
        },
        [],
    );
    // the clip's statement: PlaySkaterCamAnim skater=0 name="Cam_MainMenu01_Anim" play_hold
    const str = Buffer.from("Cam_MainMenu01_Anim\0", "latin1");
    const int0 = Buffer.alloc(4);
    t3.lines.get(qb.checksum("MainMenuToPlayer1CamAnim"))!.unshift([
        [0x16, word(qb.checksum("PlaySkaterCamAnim"))],
        [0x16, word(qb.checksum("skater"))],
        [0x07, Buffer.alloc(0)],
        [0x17, int0],
        [0x16, word(qb.checksum("name"))],
        [0x07, Buffer.alloc(0)],
        [0x1b, str],
        [0x16, word(qb.checksum("play_hold"))],
    ]);
    t3.names.set(qb.checksum("play_hold"), "play_hold");
    const menu = calledPlace(t3, qb.checksum("SetCareerMode"), new Set());
    assert.equal(menu.clip, "Cam_MainMenu01_Anim");
    assert.deepEqual(menu.clipFlags, ["play_hold"]);
    assert.equal(menu.node, undefined);
    // a screen whose scripts play none has no place: the camera stays the menu's
    const cas = calledPlace(t3, qb.checksum("Player1ToChangeAppearance"), new Set());
    assert.equal(cas.clip, undefined);
});

// (round CAREERFE2) THPS3's screens: player 1's branch of `if CurrentSkaterProfileIs 1`, the skater's script
// (MakeSkaterGoto ... skater=0), the level's objects shown / hidden, a screen's way back.
const t = (n: number, p?: Buffer): Tok => [n, p ?? Buffer.alloc(0)];
const nm = (names: Map<number, string>, n: string): Tok => {
    names.set(qb.checksum(n), n);
    return t(0x16, word(qb.checksum(n)));
};
const int = (v: number): Tok => {
    const b = Buffer.alloc(4);
    b.writeInt32LE(v);
    return t(0x17, b);
};
const str = (v: string): Tok => t(0x1b, Buffer.from(`${v}\0`, "latin1"));
function thps3Like(): SourceScripts {
    const names = new Map<number, string>();
    const n = (x: string): Tok => nm(names, x);
    const play = (clip: string): Tok[] => [
        n("PlaySkaterCamAnim"),
        n("skater"),
        t(0x07),
        int(0),
        n("name"),
        t(0x07),
        str(clip),
        n("play_hold"),
    ];
    const lines = new Map<number, Tok[][]>([
        [
            qb.checksum("ToBoard"),
            [[n("ToBoardCam")], [n("MakeSkaterGoto"), n("MoveToCounter"), n("skater"), t(0x07), int(0)]],
        ],
        [
            qb.checksum("ToBoardCam"),
            [
                [t(0x25), n("CurrentSkaterProfileIs"), int(1)],
                play("Cam_Board02"),
                [t(0x26)],
                play("Cam_Board01"),
                [t(0x28)],
            ],
        ],
        [
            qb.checksum("BoardBack"),
            [
                play("Cam_BoardBack01"),
                [n("MakeSkaterGoto"), n("MoveBack")],
                [n("TVInit")],
                [n("ResetSkaterRotation")],
                [n("EnableSkaterRotation")],
            ],
        ],
        [
            qb.checksum("TVInit"),
            [
                [n("Invisible"), n("prefix"), t(0x07), str("tv_")],
                [n("Visible"), n("name"), t(0x07), n("tv_idle")],
            ],
        ],
        [qb.checksum("Menu"), [play("Cam_Menu01")]],
        [qb.checksum("Head"), [play("Cam_Head01")]],
        [qb.checksum("HeadBack"), [play("Cam_HeadBack01")]],
        [qb.checksum("HeadStatic"), [play("Cam_HeadStatic01")]],
        [qb.checksum("Flow"), [[n("LoadRequestedLevel")], [t(0x25), n("InFrontEnd")], [n("TVInit")], [t(0x28)]]],
    ]);
    return { names, lines, clips: new Set() };
}

test("screenPlace / calledPlace: player 1's branch, the skater's script, the objects shown", () => {
    const src = thps3Like();
    const board = calledPlace(src, qb.checksum("ToBoard"), new Set());
    assert.equal(board.clip, "Cam_Board01");
    assert.equal(board.goto, "MoveToCounter");
    const back = calledPlace(src, qb.checksum("BoardBack"), new Set());
    assert.equal(back.clip, "Cam_BoardBack01");
    // (round COMBINEDFE: THPS3's rotation switches kept in order with the shows - port decision D-96)
    assert.deepEqual(back.shows, [
        'Invisible prefix="tv_"',
        "Visible name=tv_idle",
        "ResetSkaterRotation",
        "EnableSkaterRotation",
    ]);
});

test("frontEndLayer (round CAREERFE2): ways back, the level's start, the TV, the part cameras", () => {
    const src = thps3Like();
    const screens = new Map([
        ["menu", "Menu"],
        ["board", "ToBoard"],
    ]);
    const layer = frontEndLayer("t3", src, screens, "Menu", {
        backs: new Map([["board", "BoardBack"]]),
        start: frontEndStart(src),
        brought: new Set(["movetocounter", "moveback", "shopidle"]),
        tvs: { shown: ["tv_a", "tv_a_l"], idle: "tv_idle" },
        casAnims: [{ show: "Head", back: "HeadBack", reload: "HeadStatic" }],
    });
    // the menu from the board: its way back's camera and skater script, else its own
    assert.match(
        layer.ns,
        /b=menu \{\n {8}placed = 0\n {8}if GotParam from \{\n {12}if ChecksumEquals a=<from> b=board \{\n {16}KillSkaterCamAnim all\n {16}PlaySkaterCamAnim name=Cam_BoardBack01 play_hold\n {16}MakeSkaterGoto MoveBack\n {16}Invisible prefix="tv_"\n {16}Visible name=tv_idle\n {16}ResetSkaterRotation\n {16}EnableSkaterRotation\n {16}placed = 1\n/,
    );
    assert.match(
        layer.ns,
        /if \(<placed> = 0\) \{\n {12}KillSkaterCamAnim all\n {12}PlaySkaterCamAnim name=Cam_Menu01 play_hold/,
    );
    assert.match(layer.ns, /b=board \{\n[^}]*MakeSkaterGoto MoveToCounter\n/);
    // (round T3SHOP2, D-122: the TV's pictures held still as the level starts)
    assert.match(
        layer.ns,
        /b=start \{\n {8}Invisible prefix="tv_"\n {8}Visible name=tv_idle\n {8}SetUVWibbleParams sector=tv_idle\n {8}SetUVWibbleParams sector=tv_a\n {8}SetUVWibbleParams sector=tv_a_l\n {4}\}/,
    );
    // (a TV of objects made and removed - THPS4's taxi signs: none)
    assert.equal(tvStillLines({ shown: ["sign_a"], hide: "Kill", show: "Create" }), "");
    assert.doesNotMatch(layer.ns, /shop_skater/);
    assert.match(
        layer.ns,
        /script t3_front_end_level_tv \{\n {4}Invisible name=tv_idle\n {4}Invisible name=tv_a\n {4}Invisible name=tv_a_l\n/,
    );
    // (round SHOPCAM3, D-116) the picture shown the screen's focus
    assert.match(layer.ns, /Visible name=<tv>\n {12}FrontEnd_FocusNode name=<tv>\n/);
    assert.match(layer.ns, /Visible name=<tv_locked>\n {12}FrontEnd_FocusNode name=<tv_locked>\n/);
    assert.match(
        layer.ns,
        /b=Head \{\n {12}clip = Cam_Head01\n {12}if ChecksumEquals a=\(t3_front_end_cas_show\) b=Head \{\n {16}clip = Cam_HeadStatic01/,
    );
    assert.match(layer.ns, /change t3_front_end_cas_back=Cam_HeadBack01/);
    assert.match(layer.ns, /\n {4}front_end_cas_exit=t3_front_end_cas_exit\n/);
    // a skater script not brought: none
    const bare = frontEndLayer("t3", src, screens, "Menu", { brought: new Set() });
    assert.doesNotMatch(bare.ns, /MakeSkaterGoto/);
    assert.match(bare.report.join("\n"), /not brought[^\n]*MoveToCounter/);
});

test("addCasExitHook: THUG2's statement made a hook, as they were", () => {
    const cas = addCasExitHook(
        "script edit_skater_exit_sub_menu {\n    if GotParam use_cam_anim_for_back {\n        x\n    }\n}\n",
    );
    assert.match(cas, /\n {4}front_end_cas_exit\n {4}if GotParam use_cam_anim_for_back/);
    assert.match(cas, /script front_end_cas_exit \{\n\}/);
});

test("addSelectLogoHook (port decision D-97): THUG2's logo sprite on its skater select a hook, as it was; a career's none", () => {
    const ss =
        "script create_select_skater_menu {\n    x\n    CreateScreenElement {\n        Type=SpriteElement \n        texture=goal_grad \n    } \n" +
        "    CreateScreenElement {\n        Type=SpriteElement \n        parent=select_skater_anchor \n        texture=thug_2 \n        alpha=0.5 \n    } \n    y\n}\n";
    const out = addSelectLogoHook(ss);
    assert.match(out, /texture=goal_grad \n {4}\} \n {4}front_end_select_logo\n {4}y\n/);
    assert.match(
        out,
        /script front_end_select_logo \{\n {4}CreateScreenElement \{\n {8}Type=SpriteElement \n {8}parent=select_skater_anchor \n {8}texture=thug_2 \n {8}alpha=0\.5 \n {4}\}\n\}\n/,
    );
    const layer = frontEndLayer("t3", thps3Like(), new Map([["menu", "Menu"]]), "Menu");
    assert.match(layer.ns, /\n {4}front_end_select_logo=t3_front_end_none\n/);
});

test("dropStatsBlockMadeTwice (round RESUMELIVE): the stats block the row's focus destroys and makes again isn't made first", () => {
    const focus =
        "script select_skater_hmenu_focus {\n    if ObjectExists id=stats_block_anchor {\n" +
        "        DestroyScreenElement id=stats_block_anchor \n    } \n    if ! (<name> = ped) {\n" +
        "        stats_menu_create_stats_block {\n            parent=p \n        } \n    } \n}\n";
    const create = (block: string, fire: string) =>
        `script create_select_skater_menu {\n    x \n${block}    y \n${fire}}\n`;
    const block = "    stats_menu_create_stats_block parent=p not_focusable on=on scale=0.85 \n";
    const fire = "    FireEvent Type=focus target=select_skater_hmenu data={child_id=<current_skater>} \n";
    assert.equal(dropStatsBlockMadeTwice(create(block, fire) + focus), create("", fire) + focus);
    // (no focus given, or a focus that leaves the block: the first one is the one seen)
    assert.throws(() => dropStatsBlockMadeTwice(create(block, "") + focus));
    assert.throws(() => dropStatsBlockMadeTwice(create(block, fire) + "script select_skater_hmenu_focus {\n}\n"));
});

test("screenPlace (round SHOPCAM): its literal Kill / Create kept in order, none under a switch's case", () => {
    const src = source(
        {
            create_ss_menu: [
                "PlaySkaterCamAnim name=SS_SkaterChoosing play_hold",
                "kill name=SSO_Fence05",
                "create name=SSO_Fence02",
            ],
            practice: ["kill name=TRG_SS_PedPro", "SWITCH", "kill name=TRG_SS_PedProTony", "ENDSWITCH"],
        },
        [],
    );
    // (a switch and its end: tokens 0x3c / 0x3d)
    const practice = src.lines.get(qb.checksum("practice"))!;
    practice[1] = [[0x3c, Buffer.alloc(0)]];
    practice[3] = [[0x3d, Buffer.alloc(0)]];
    assert.deepEqual(screenPlace(src.lines.get(qb.checksum("create_ss_menu")), src.names).shows, [
        "Kill name=SSO_Fence05",
        "Create name=SSO_Fence02",
    ]);
    assert.deepEqual(screenPlace(practice, src.names).shows, ["Kill name=TRG_SS_PedPro"]);
});

test("frontEndLayer (round SHOPCAM): a skater select its game gave no place has its menu's (OPENED_FROM)", () => {
    const src = source({ menu_script: ["PlaySkaterCamAnim name=Cam_Menu play_hold"] }, []);
    const layer = frontEndLayer("thps3", src, new Map([["menu", "menu_script"]]), "cas_main");
    assert.match(
        layer.ns,
        /if ChecksumEquals a=<screen> b=skater \{\n {8}KillSkaterCamAnim all\n {8}PlaySkaterCamAnim name=Cam_Menu play_hold\n {4}\}/,
    );
    assert.match(layer.ns, /b=selectSkater \{\n {12}clip = Cam_Menu/);
    // its own place kept when it has one
    const own = source(
        { menu_script: ["PlaySkaterCamAnim name=Cam_Menu play_hold"], select: ["PlaySkaterCamAnim name=Cam_Select"] },
        [],
    );
    const layer2 = frontEndLayer(
        "thps4",
        own,
        new Map([
            ["menu", "menu_script"],
            ["skater", "select"],
        ]),
        "cas_main",
    );
    assert.match(layer2.ns, /b=skater \{\n {8}KillSkaterCamAnim all\n {8}PlaySkaterCamAnim name=Cam_Select\n/);
});
