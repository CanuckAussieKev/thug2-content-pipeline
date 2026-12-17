// A ported career's own menu rows (career_menu.ts, round T3CAS4).

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import {
    ASKS_SKATER,
    appearanceScript,
    asksSkater,
    levelSelectSigns,
    type MenuRow,
    menuReport,
    menuRowsNs,
    menuScreenScripts,
    modeStarts,
    NOT_RUN_WHY,
    RUNS,
    THPS3_LINKS,
    THPS4_SCRIPTS,
} from "./career_menu.ts";
import { addCareerMenuReturnSkateshop } from "./ported_careers.ts";

test("a THPS4 menu screen the port has a screen of runs the port's (round CAREERPLAY / CAREERPLAY2)", () => {
    const screens = menuScreenScripts("THPS4");
    assert.equal(screens.get("create_secrets_menu"), "ported_career_shop");
    assert.equal(screens.get("create_secrets_sub_menu"), "ported_career_shop_list");
    assert.equal(screens.get("edit_skater_create_main_menu"), "create_edit_skater_menu");
    // (its Create-a-Skater screen is the set's: career_cas.ts casScreenNames' enter)
    assert.equal(screens.has("skateshop_create_cas_menu"), false);
    assert.equal(appearanceScript("THPS4"), "skateshop_create_cas_menu");
    assert.equal(menuScreenScripts("THPS3").size, 0);
    assert.equal(appearanceScript("THPS3"), undefined);
});

test("the scripts a career menu's mode rows run to start their mode (round CAREERPLAY)", () => {
    const rows: MenuRow[] = [
        { text: "Practice", action: "practice", source: "start_practice_run" },
        { text: "Change Appearance", action: "appearance", source: "skateshop_create_cas_menu" },
        { text: "Practice", action: "practice", source: "start_practice_run" },
    ];
    assert.deepEqual(modeStarts(rows), ["start_practice_run"]);
    assert.deepEqual(modeStarts([]), []);
});

test("a career's rows as the careers entry's menu=[...]", () => {
    const rows: MenuRow[] = [
        { text: "Change Appearance", action: "appearance", source: "cas_menu_container" },
        { text: "-------", action: "divider", source: "static" },
        { text: 'Say "hi"', action: undefined, source: "x" },
    ];
    assert.equal(
        menuRowsNs(rows),
        'menu=[{text="Change Appearance" action=appearance} {text="-------" action=divider} {text="Say \\"hi\\"" action=unknown}]',
    );
    assert.equal(menuReport(rows), 'Change Appearance (appearance), ------- (divider), Say "hi" (? x)');
});

test("the rows the port runs open THUG2's screen of their job", () => {
    assert.equal(THPS3_LINKS.cas_menu_container, "appearance");
    assert.equal(THPS4_SCRIPTS.skateshop_create_cas_menu, "appearance");
    for (const a of ["appearance", "tricks", "skater", "progress", "board", "practice", "load"] as const)
        assert.ok(RUNS.has(a));
});

test("a row the port doesn't run says what keeps it from running; stats runs (T3CAS5)", () => {
    assert.ok(RUNS.has("stats"));
    assert.ok(RUNS.has("cash")); // (round CAREERUI: THPS4's Spend Cash, its secrets shop)
    // (round T3LOAD: Load Skater runs - a career with its game's saved skaters, cas_files; what keeps it from running
    // without them said, as practice's)
    assert.ok(RUNS.has("load"));
    assert.ok(NOT_RUN_WHY.load);
    const report = menuReport([{ text: "Load Skater", action: "load", source: "load_skater" }]);
    assert.doesNotMatch(report, /not run yet/);
    assert.match(menuReport([{ text: "Mystery", action: undefined, source: "x" }]), /\? x/);
});

test("CAREERUI2: THPS4 and THPS3 ask for a skater at every start, each with its reason", () => {
    assert.ok(asksSkater("thps4") && asksSkater("THPS3"));
    assert.ok(!asksSkater("THUG1"));
    assert.match(ASKS_SKATER.THPS4!, /create_career_options_menu/);
    assert.match(ASKS_SKATER.THPS3!, /user's decision/);
});

test("CAREERUI2: the skater select's Back goes to the career's while a career screen opened it", () => {
    const shop = [
        "script launch_ss_menu {\n    x\n}\n",
        // (round CAREERSHOP2: the placements and lights career_front_end.ts makes scripts of their own)
        "script select_skater_menu_back {\n    skater:Obj_MoveToNode name=trg_playerrestart orient\n    call <callback>\n}\n",
        "script SkateshopAI {\n    SkaterInit a ReturnControl\n    skater:Obj_MoveToNode name=trg_playerrestart orient\n" +
            "    skater:Rotate y=190\n    FakeLights percent=100 prefix=TRG_TR_Level_Light\n    stream_freq = 0\n    idle\n}\n",
        // (round T3LOOK: the select's board-off after its goto, which addShopSkaterScripts requires once)
        // (round T3SEL: its front-end test and lights, which addSelectFrontEnd / addSelectLightsHook require once)
        "script select_skater_hmenu_focus {\n    if LevelIs Load_MainMenu {\n        load_pro_skater\n" +
            "        if (<name> = ped) {\n            front_end_level_lights percent=0\n        } else {\n" +
            "            select_skater_relight_skater\n        }\n" +
            "        MakeSkaterGoto SkateshopAI Params={}\n        skater:SwitchOffBoard\n    }\n" +
            // (round RESUMELIVE: the stats block it makes again, which dropStatsBlockMadeTwice requires)
            "    if ObjectExists id=stats_block_anchor {\n        DestroyScreenElement id=stats_block_anchor\n    }\n}\n",
        "script select_skater_menu_add_hmenu_items {\n        if ! GetGlobalFlag flag=(<unlock_flag> + 0) {\n        }\n}\n",
        // (round T3LOAD: the select's Load Skater, which addSkaterSelectLoad requires once)
        "script ss_overwrite_warning {\n    x\n}\n",
        // (round COMBINEDFE: the select's logo sprite, which addSelectLogoHook requires once - port decision D-97)
        "script create_select_skater_menu {\n    CreateScreenElement {\n        Type=SpriteElement \n        texture=thug_2 \n    } \n" +
            "    stats_menu_create_stats_block parent=p on=on\n    FireEvent type=focus target=select_skater_hmenu data={x}\n}\n",
        // (round CAREERFE: the select's choice - in a level, the choice applied, then back to the game)
        "script select_skater_hmenu_choose {\n    if LevelIs Load_MainMenu {\n        launch_ss_menu\n    } else {\n" +
            "        load_pro_skater\n        exit_pause_menu\n    }\n}\n",
    ].join("");
    const out = addCareerMenuReturnSkateshop(shop);
    assert.match(
        out,
        /load_pro_skater\n {8}if \(ported_career_menu_open = 1\) \{\n {12}ported_career_menu_reopen\n {8}\} else \{\n {12}exit_pause_menu\n {8}\}\n/,
    );
    assert.match(
        out,
        /script select_skater_menu_back \{\n {4}if \(ported_career_menu_open = 1\) \{\n {8}callback = ported_career_select_back\n/,
    );
    assert.match(out, /ported_career_menu_start = 0\n/);
    // (round T3SEL: the highlighted pro loaded in a career's front-end level too - THPS3.exe 0x0041FE30, THPS4's
    // skateshop.qb - and the lights a hook the career lends)
    assert.match(
        out,
        /script select_skater_hmenu_focus \{\n {4}<select_front_end> = 0\n {4}if LevelIs Load_MainMenu \{\n {8}<select_front_end> = 1\n {4}\}\n {4}if \(ported_career_front_end_up = 1\) \{\n {8}<select_front_end> = 1\n {4}\}\n {4}if \(<select_front_end> = 1\) \{\n {8}load_pro_skater\n {8}front_end_select_lights name=<name>\n {8}MakeSkaterGoto/,
    );
    assert.match(
        out,
        /script front_end_select_lights \{\n {4}if \(<name> = ped\) \{\n {8}front_end_level_lights percent=0\n {4}\} else \{\n {8}select_skater_relight_skater\n {4}\}\n\}\n/,
    );
});

test("levelSelectSigns (round SHOPCAM): a prefix removed then the entry's object made, the locked one by name", () => {
    const names: Buffer[] = [];
    const name = (n: string): Buffer => {
        const b = Buffer.alloc(5);
        b[0] = 0x16;
        b.writeUInt32LE(qb.checksum(n) >>> 0, 1);
        const entry = Buffer.alloc(5);
        entry[0] = 0x2b;
        entry.writeUInt32LE(qb.checksum(n) >>> 0, 1);
        names.push(entry, Buffer.from(`${n}\0`, "latin1"));
        return b;
    };
    const str = (t: string): Buffer => {
        const b = Buffer.alloc(5);
        b[0] = 0x1b;
        b.writeUInt32LE(t.length + 1, 1);
        return Buffer.concat([b, Buffer.from(`${t}\0`, "latin1")]);
    };
    const nl = Buffer.from([0x01]);
    const eq = Buffer.from([0x07]);
    const code = Buffer.concat([
        Buffer.from([0x23]),
        name("level_select_menu_focus"),
        nl,
        ...[name("kill"), name("prefix"), eq, str("Cab_sign_"), nl],
        ...[name("create"), name("name"), eq, Buffer.from([0x2d]), name("taxi_id"), nl],
        ...[name("kill"), name("prefix"), eq, str("Cab_sign_"), nl],
        ...[name("create"), name("name"), eq, name("Cab_sign_11_Locked"), nl],
        Buffer.from([0x24]),
        nl,
        ...[Buffer.from([0x03]), name("level"), eq, name("load_sch"), name("taxi_id"), eq, name("Cab_sign_1_College")],
        Buffer.from([0x04]),
        nl,
    ]);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "signs-"));
    try {
        fs.writeFileSync(path.join(dir, "gamemenu.qb"), Buffer.concat([code, ...names, Buffer.from([0x00])]));
        assert.deepEqual(levelSelectSigns(dir), {
            tvs: [{ level: "load_sch", tv: "Cab_sign_1_College", tvLocked: "Cab_sign_11_Locked" }],
            hide: "Kill",
            show: "Create",
        });
    } finally {
        fs.rmSync(dir, { recursive: true });
    }
    assert.deepEqual(levelSelectSigns("").tvs, []);
});
