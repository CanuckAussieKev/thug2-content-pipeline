import assert from "node:assert/strict";
import { test } from "node:test";
import * as levelPause from "thug2-level-converter-core/level_port/level_pause.ts";
import * as thps3Pause from "thug2-thps3-level-converter/thps3_levels/thps3_pause.ts";
import * as thps4Pause from "thug2-thps4-level-converter/thps4_levels/thps4_pause.ts";
import * as thug1Pause from "thug2-thug1-level-converter/thug1_levels/thug1_pause.ts";
import {
    addCareerPauseMenu,
    addCompetitionEnd,
    addEditTricksMidRun,
    LEVEL_PAUSE_BUILDER,
    PAUSE_LISTS,
    PAUSE_MISSING,
    pauseArray,
    pauseEntryText,
    pauseScreens,
    pauseScripts,
} from "./career_pause.ts";
import { readHosts } from "./career_resolution.ts";
import { type Career, careersGlobal } from "./ported_careers.ts";

// (round THPS3PAUSE) a ported career's pause menu is its source game's list
// (the pause menu's tools as make_menu_level's addLevelEditor leaves them)
const TOOLS =
    '    if Tools_Allowed {\n        if ! CD {\n            add_roundbar_menu_item text="DEBUG OPTIONS" id=menu_debug_options pad_choose_script=create_debug_options_menu \n        } \n    } \n';

test("THPS3's lists are its menu scripts' items in their order", () => {
    assert.equal(
        pauseEntryText("thps3"),
        " pause=[ported_pause_continue ported_pause_retry ported_pause_edit_tricks ported_pause_view_goals_list " +
            "ported_pause_reset_level_goals ported_pause_sound_options ported_pause_cheats ported_pause_your_options " +
            "ported_pause_end_run ported_pause_end_competition] end_run_pause=[ported_pause_retry " +
            "ported_pause_view_goal_movies ported_pause_change_level ported_pause_edit_stats ported_pause_edit_tricks " +
            "ported_pause_cheats ported_pause_your_options ported_pause_leave_game] end_run_focus_flag=JUST_UNLOCKED_LEVEL tricks_mid_run=1 pause_skater=0",
    );
    // (round CAREERSHOP4, D-93; round CASSETTE2, its note) THPS3's Quit leaves for its main menu (chosen_leave_server) -
    // its front end, the shop - as THPS4's goes to its skate shop: the career's quit to its front end
    assert.match(pauseScripts(), /script ported_pause_leave_game \{[^}]*callback=ported_career_quit_confirm\}/);
    assert.match(pauseEntryText("THPS4"), / ported_pause_quit\]/);
    // (THPS4 has one menu; a game without a list keeps THUG2's)
    assert.match(pauseEntryText("THPS4"), /^ pause=\[ported_pause_continue ported_pause_career_goal_items /);
    assert.doesNotMatch(pauseEntryText("THPS4"), /end_run_pause/);
    // (round CAREERFIX: THPS4's practice menu - skateshop_practice_pause_menu's Continue and Quit Practice)
    assert.match(
        pauseEntryText("THPS4"),
        / practice_pause=\[ported_pause_continue ported_pause_quit_practice\] pause_skater=0$/,
    );
    assert.doesNotMatch(pauseEntryText("THPS3"), /practice_pause/);
    assert.equal(pauseEntryText("THUG1"), "");
    // (round SKATERUI2, D-100) neither game drew the skater beside its pause menus: none beside them in their careers
    for (const game of ["THPS3", "THPS4"]) assert.match(pauseEntryText(game), / pause_skater=0/);
});

test("every item of every list has a script or is named as missing", () => {
    for (const lists of Object.values(PAUSE_LISTS)) {
        for (const list of [lists.pause, ...(lists.end_run ? [lists.end_run] : [])]) {
            pauseArray(list); // (exits on an unknown item)
            for (const item of list) if (item in PAUSE_MISSING) assert.ok(!pauseArray(list).includes(item), item);
        }
    }
    const scripts = pauseScripts();
    for (const name of pauseArray(PAUSE_LISTS.THPS3!.pause).split(" "))
        assert.match(scripts, new RegExp(`^script ${name} \\{`, "m"));
});

test("create_pause_menu hands a ported career with a list to the builder", () => {
    const pause =
        "script create_pause_menu {\n    add_music_track_text pos=(575.0, 320.0) \n    if GameModeEquals is_singlesession {\n    } \n" +
        TOOLS +
        "}\n__register_checksums__ a b\n";
    const out = addCareerPauseMenu(pause);
    assert.match(
        out,
        /add_music_track_text pos=\(575\.0, 320\.0\) \n {4}if GameModeEquals is_ported_career \{\n {8}ported_career_pause_menu\n/,
    );
    assert.match(out, /roundbar_menu_finish show_deck=show_deck data=<focus_data>\n {12}return/);
    assert.ok(out.indexOf("script ported_career_pause_menu {") < out.indexOf("__register_checksums__"));
    assert.equal(addCareerPauseMenu("script x {\n}\n", false), "script x {\n}\n");
});

test("END COMPETITION: the heat is judged, the final results follow (the engine counts the rest as 0)", () => {
    const text =
        "script goal_comp_expire2 {\n    wait 1 frame \n    PauseSkaters \n    if RoundIs 3 {\n        EndCompetitionRun \n    } \n}\n";
    assert.match(
        addCompetitionEnd(text),
        /ending = 0\n {4}if RoundIs 3 \{\n {8}ending = 1\n {4}\}\n {4}if \(ported_career_comp_ending = 1\) \{\n {8}ending = 1\n {8}change ported_career_comp_ending=0\n {4}\}\n {4}if \(<ending> = 1\) \{\n {8}EndCompetitionRun/,
    );
    assert.match(pauseScripts(), /change ported_career_comp_ending=1\n {8}EndCompetition 1\n/);
});

test("a career's entry carries its game's lists; a competition level says so", () => {
    const career: Career = {
        format: 1,
        id: "thps3",
        title: "THPS3 CAREER",
        game: "THPS3",
        points: { kind: "none" },
        left_out: [],
        levels: [
            {
                level: "sf",
                load_script: "Load_sf",
                title: "SF",
                goals_script: "sf_career_goals",
                goals: [],
                unlock: { kind: "start" },
                competition: true,
            },
        ],
    };
    const text = careersGlobal([career]);
    assert.match(
        text,
        /\]\s* pause=\[ported_pause_continue .*\] end_run_pause=\[ported_pause_retry .*\] end_run_focus_flag=JUST_UNLOCKED_LEVEL tricks_mid_run=1 pause_skater=0 movies="thps3" skin="thps3"\}/,
    );
    assert.match(text, / competition=1\}/);
    assert.match(text, /^ported_career_level_competition = 0$/m);
});

test("EDIT TRICKS mid-run: THPS3's item edits, asked of the career", () => {
    assert.match(pauseEntryText("THPS3"), / tricks_mid_run=1 /);
    assert.doesNotMatch(pauseEntryText("THPS4"), /tricks_mid_run/);
    const text =
        "script edit_tricks_menu_can_edit {\n    if GameModeEquals is_classic {\n        if ! LevelIs load_mainmenu {\n" +
        "            if ! root_window:GetSingleTag no_exit_pause_menu {\n                tricks_editable = 0 \n            } \n" +
        "        }\n    }\n}\n__register_checksums__ a\n";
    const out = addEditTricksMidRun(text);
    assert.match(out, /ported_career_edits_mid_run\n {16}if \(<edits> = 0\) \{\n {20}tricks_editable = 0/);
    assert.ok(out.indexOf("script ported_career_edits_mid_run") < out.indexOf("__register_checksums__"));
    assert.equal(addEditTricksMidRun("script x {\n}\n", false), "script x {\n}\n");
});

test("the builder gives the HUD what the career's game's pause left of it (PHYS24, D-113b)", () => {
    assert.match(
        pauseScripts(),
        /pause \{\n {8}if PortedCareer_HudScript name=ported_career_pause_hud \{\n {12}<hud_script>\n {8}\}\n {8}items = /,
    );
});

// (round T3TUT2) A ported level's own list in free skate: built outside a ported career and a network game when the
// level's .qb has it; every shared item a converter names is one of ours.
test("a ported level's own pause list", () => {
    const text = addCareerPauseMenu(
        `script create_pause_menu {\n    add_music_track_text pos=(575.0, 320.0) \n${TOOLS}}\n`,
    );
    assert.match(text, new RegExp(`if ScriptExists ${levelPause.LEVEL_PAUSE_LIST} \\{\\n +${LEVEL_PAUSE_BUILDER}\\n`));
    assert.match(text, new RegExp(`script ${levelPause.LEVEL_PAUSE_ITEM} \\{`));
    for (const item of thps3Pause.SHARED_ITEMS.values())
        assert.equal(pauseArray([item]), levelPause.pauseItemScript(item));
    // (round T3TUT3: our own items - YOUR OPTIONS an item, the tools the pause menu's own block made a script)
    for (const item of levelPause.OUR_ITEMS)
        assert.match(text, new RegExp(`^script ${levelPause.pauseItemScript(item)} \\{`, "m"));
});

// (round T3TUT3) The tools in their own script, called where they were; End Run's list once the run is ended.
test("the pause menu's tools as a script; a level's End Run list (round T3TUT3)", () => {
    const text = addCareerPauseMenu(
        `script create_pause_menu {\n    add_music_track_text pos=(575.0, 320.0) \n${TOOLS}    add_roundbar_menu_item text="GAME OPTIONS" \n}\n`,
    );
    assert.match(text, /\n {4}ported_pause_tools\n {4}add_roundbar_menu_item text="GAME OPTIONS"/);
    assert.match(
        text,
        /^script ported_pause_tools \{\n {4}if Tools_Allowed \{\n {8}if ! CD \{\n {12}add_roundbar_menu_item text="DEBUG OPTIONS"/m,
    );
    assert.equal(text.match(/if Tools_Allowed/g)?.length, 1);
    assert.match(
        text,
        new RegExp(`if ScriptExists ${levelPause.LEVEL_END_RUN_LIST} \\{\\n +${levelPause.LEVEL_END_RUN_LIST}\\n`),
    );
    assert.match(
        text,
        // (round T3INTRO3: THPS3's do_backend_end_run - the menu closed, EndRun: the game flow ends the run)
        /^script ported_level_end_run \{\n {4}exit_pause_menu\n {4}EndRun\n\}/m,
    );
    assert.match(
        text,
        /^script ported_pause_level_end_run \{\n {4}if ! root_window:GetSingleTag no_exit_pause_menu \{/m,
    );
});

test("(round FSPAUSE) THPS4's and THUG1's free-skate lists name only the pause menu's items; the pause menu and its items' screens stay THUG2's", () => {
    for (const shared of [thps4Pause.FREE_SKATE_SHARED, thug1Pause.FREE_SKATE_SHARED])
        for (const item of shared.values()) assert.equal(pauseArray([item]), levelPause.pauseItemScript(item));
    const screens = pauseScreens();
    for (const name of ["create_pause_menu", "launch_level_select_menu", "launch_gap_menu", "handle_pause_continue"])
        assert.ok(screens.has(name), name);
    const hosts = readHosts().forSource({
        names: new Map(),
        scripts: new Map(),
        globals: new Map(),
        values: new Map(),
        bodies: new Map(),
        files: new Map(),
    } as never);
    for (const name of screens) assert.ok(hosts.get(name) !== undefined, `${name} is a host`);
});

test("(round T3CEND3) the initials keyboard takes THPS3's characters: 0-9, A-Z, a-z (alphanumeric_charset)", () => {
    const line = /create_onscreen_keyboard \{[^\n]*keyboard_done_script=ported_level_new_record_done[^\n]*\}/.exec(
        pauseScripts(),
    )?.[0];
    assert.ok(line);
    const allowed = /allowed_characters=\[([^\]]*)\]/.exec(line)?.[1];
    assert.ok(allowed !== undefined);
    const chars = [...allowed.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
    assert.equal(chars.length, 62);
    assert.deepEqual(new Set(chars), new Set([..."0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"]));
    assert.match(line, / min_length=1 max_length=3 /);
});

test("(round T3CEND3) the STATISTICS / LEVEL RECORDS screens take no X for a second, as THPS3's debounce X Time=1.0", () => {
    const screen = /^script ported_level_records_screen \{[\s\S]*?\n\}/m.exec(pauseScripts())?.[0];
    assert.ok(screen);
    assert.match(screen, /create_snazzy_dialog_box \{[^\n]* delay_input delay_input_time=1000 /);
});
