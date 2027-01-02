// YOUR OPTIONS scoped to the active career (career_menus.ts, round CAREERMENU).

import assert from "node:assert/strict";
import { test } from "node:test";
import {
    addCareerProgress,
    addCareerRules,
    addResetLevelGoals,
    addRunHost,
    addStatFloor,
    careerStatRows,
    scopeStatsMenu,
    scopeYourOptions,
} from "./career_menus.ts";

// create_your_options_menu as NeverScript writes it (the parts the edit reads).
const OPTIONS =
    "script create_your_options_menu {\n" +
    '    add_roundbar_menu_item text="EDIT TRICKS" id=menu_edit_tricks pad_choose_script=create_edit_tricks_menu \n' +
    "    if ((GameModeEquals is_career) or (GameModeEquals is_classic)) {\n" +
    '        add_roundbar_menu_item text="GAME PROGRESS" id=menu_game_progress pad_choose_script=game_progress_menu_create \n' +
    "    } \n" +
    '    add_roundbar_menu_item text="VIEW GAPS" id=menu_skip_to_gap pad_choose_script=launch_gap_menu \n' +
    "    if ((GameModeEquals is_career) or (GameModeEquals is_classic)) {\n" +
    "        if Skater:IsSkaterOnVehicle {\n" +
    '            add_roundbar_menu_item text="VIEW STATS" id=menu_edit_stats pad_choose_script=create_stats_menu not_focusable \n' +
    "        } else {\n" +
    '            add_roundbar_menu_item text="VIEW STATS" id=menu_edit_stats pad_choose_script=create_stats_menu \n' +
    "        } \n" +
    "    } \n" +
    "    if ! GameModeEquals is_career {\n" +
    '        add_roundbar_menu_item text="SET RESTART" id=menu_set_custom \n' +
    "    } \n" +
    "} \n" +
    "script create_debug_options_menu {\n" +
    "    if ((GameModeEquals is_career) or (GameModeEquals is_classic)) {\n" +
    "    } \n" +
    "} \n";

test("YOUR OPTIONS: GAME PROGRESS and VIEW STATS ask Career_Has; the rest of the menu as it was", () => {
    const out = scopeYourOptions(OPTIONS);
    assert.match(out, /if Career_Has item=progress \{\n {8}add_roundbar_menu_item text="GAME PROGRESS"/);
    assert.match(out, /if Career_Has item=stats \{\n {8}if Skater:IsSkaterOnVehicle \{/);
    const menu = out.slice(0, out.indexOf("script create_debug_options_menu"));
    assert.ok(!menu.includes("GameModeEquals is_classic"));
    assert.ok(menu.includes('text="VIEW GAPS"') && menu.includes('text="SET RESTART"'));
    // (another script's career test untouched)
    assert.ok(out.slice(out.indexOf("script create_debug_options_menu")).includes("GameModeEquals is_classic"));
});

test("YOUR OPTIONS: a menu whose career tests aren't the two expected is refused", () => {
    assert.throws(() =>
        scopeYourOptions(
            OPTIONS.replace(
                "if ((GameModeEquals is_career) or (GameModeEquals is_classic)) {\n        if Skater",
                "if Skater",
            ),
        ),
    );
});

test("GAME PROGRESS: a ported career goes to its own screen first; the screen's scripts added", () => {
    const text =
        "script game_progress_menu_create {\n    GetCareerLevelScore get_total \n} \n__register_checksums__ a b\n";
    const out = addCareerProgress(text);
    assert.ok(
        out.startsWith(
            "script game_progress_menu_create {\n    if GameModeEquals is_ported_career {\n        ported_career_progress_menu_create\n        return\n    }\n    GetCareerLevelScore",
        ),
    );
    assert.ok(out.indexOf("script ported_career_progress_menu_create {") < out.indexOf("__register_checksums__"));
    assert.match(out, /vmenu_id=newfe_ported_progress_vmenu/);
    assert.match(out, /script ported_career_progress_menu_exit \{[\s\S]*create_your_options_menu/);
});

// (round C4GOALS) the stats screen's is_classic tests as StatsInCareer; classic's screen given the caller's parameters,
// its exit the caller's done_button_pad_choose_script.
test("scopeStatsMenu: StatsInCareer, the classic screen with the caller's done script", () => {
    const tests = "    if GameModeEquals is_classic {\n        x \n    } \n".repeat(9);
    const stats =
        "script classic_stats_pad_choose {\n    if GotParam end_run {\n    } else {\n" +
        "        stats_menu_exit \n    } \n} \nscript create_stats_menu {\n" +
        "    if GameModeEquals is_classic {\n        create_classic_stats_menu \n        return \n    } \n" +
        tests +
        "} \n";
    const out = scopeStatsMenu(stats);
    assert.equal(out.includes("is_classic"), false);
    assert.equal(out.split("if StatsInCareer {").length - 1, 10);
    assert.ok(out.includes("create_classic_stats_menu <...> \n"));
    assert.ok(
        out.includes(
            "        if GotParam done_button_pad_choose_script {\n            <done_button_pad_choose_script> \n" +
                "            return \n        } \n        stats_menu_exit \n",
        ),
    );
    assert.equal(scopeStatsMenu("script other {\n}\n", false), "script other {\n}\n");
});

// (round CAREERRESET) RESET LEVEL GOALS: between GAME PROGRESS and VIEW GAPS, asking Career_Has; its scripts added.
test("YOUR OPTIONS: RESET LEVEL GOALS before VIEW GAPS, for a career with a reward record; its confirmation", () => {
    const out = addResetLevelGoals(scopeYourOptions(`${OPTIONS}__register_checksums__ a\n`));
    const item = out.indexOf(
        'if Career_Has item=reset_goals {\n        add_roundbar_menu_item text="RESET LEVEL GOALS"',
    );
    assert.ok(item > out.indexOf('text="GAME PROGRESS"') && item < out.indexOf('text="VIEW GAPS"'));
    assert.match(out, /pad_choose_script=ported_career_reset_goals_confirm/);
    // (round T3CHEATS2: a career's own Reset Level Goals - its entry's reset_goals_script - runs, the menu closed first)
    const confirm = out.slice(out.indexOf("script ported_career_reset_goals_confirm {"));
    assert.ok(confirm.indexOf("exit_pause_menu") < confirm.indexOf("<reset_goals_script>\n"));
    const apply = out.slice(out.indexOf("script ported_career_reset_goals_apply {"));
    assert.ok(apply.indexOf("GetCurrentLevel") < apply.indexOf("if PortedCareer_ResetLevelGoals {"));
    assert.ok(apply.indexOf("if PortedCareer_ResetLevelGoals {") < apply.indexOf("really_change_level level=<level>"));
    assert.ok(out.indexOf("script ported_career_reset_goals_confirm {") < out.indexOf("__register_checksums__"));
    assert.match(out, /"All goals in this level will be reset so you can play them again\.\\\\n/);
    // (a menu without VIEW GAPS: refused, or - a mod's - left as it is)
    const without = OPTIONS.replace('add_roundbar_menu_item text="VIEW GAPS"', 'add_roundbar_menu_item text="GAPS"');
    assert.throws(() => addResetLevelGoals(without));
    assert.equal(addResetLevelGoals(without, false), without);
});

test("careerStatRows: the stats screen's scripts read PortedCareer_StatNames' stat_list, not stat_names", () => {
    const text =
        "script a {\n    GetArraySize stat_names \n    x=((stat_names [0]).string) \n}\nscript b {\n    other \n}\n";
    assert.equal(
        careerStatRows(text),
        "script a {\n    PortedCareer_StatNames \n    GetArraySize <stat_list> \n    x=((<stat_list> [0]).string) \n}\n" +
            "script b {\n    other \n}\n",
    );
});

// (round CAREERRULES)
test("CAREER RULES: after VIEW GAPS under Career_Has item=rules; the screen's scripts added", () => {
    const out = addCareerRules(`${OPTIONS}__register_checksums__ a\n`);
    assert.match(
        out,
        /text="VIEW GAPS" [^\n]*\n {4}if Career_Has item=rules \{\n {8}add_roundbar_menu_item text="CAREER RULES"/,
    );
    assert.ok(out.indexOf("script ported_career_rules_menu_create {") < out.indexOf("__register_checksums__"));
    assert.match(out, /PortedCareer_SetRule rule=<rule>/);
    assert.match(out, /STAT POINTS RETURNED\. SET YOUR STATS\./);
    // (round BATCH9: each row a themed item with its state as a text element of its own - a label and a value)
    assert.match(out, /theme_menu_add_item text=<rule_text> id=<item_id>/);
    assert.match(out, /parent=<item_id>\n {20}id=<value_id>/);
    assert.doesNotMatch(out, /"%t: ON"/);
    assert.equal(addCareerRules("script x {\n} \n", false), "script x {\n} \n");
});

test("the stats screen lowers a stat to the game's floor, not 0", () => {
    const text =
        "script stats_change_menu_left {\n    GetStatValue <name> \n    value = <stat_value> \n    if (<value> > 0) {\n" +
        "        x \n    } \n} \nscript other {\n    if (<value> > 0) {\n    } \n} \n";
    const out = addStatFloor(text);
    assert.match(out, / {4}PortedCareer_StatFloor name=<name>\n {4}if \(<value> > <stat_floor>\) \{/);
    assert.equal(out.split("if (<value> > 0)").length, 2); // (another script's test untouched)
    assert.throws(() => addStatFloor("script x {\n} \n"));
});

test("a ported career's steps are in the run loop, around whichever GameFlow_StartRun runs", () => {
    const startRun =
        "script GameFlow_StartRun {\n    if ! LevelIs Load_MainMenu {\n        ResetSkaters \n    } \n    if GameModeEquals is_classic {\n        classic_mode_play_intro_cams \n    } \n} \n";
    const loop =
        "script StandardGameFlowBody {\n    while {\n        GameFlow_StartRun \n        GameFlow_PlayRun \n        break \n    } repeat \n} \n";
    const out = addRunHost(`${startRun}${loop}__register_checksums__ a\n`);
    // (round T3SHOP: no classic run started in a career's front end)
    assert.match(out, /\n {8}if \(ported_career_front_end_up = 0\) \{\n {12}classic_mode_play_intro_cams\n {8}\}\n/);
    // (round CAREERRUN: a source game's own GameFlow_StartRun takes THUG2's place - none of the career's steps in it)
    const step = out.slice(0, out.indexOf("script StandardGameFlowBody"));
    assert.doesNotMatch(step, /PortedCareer_|ported_career_run|is_ported_career/);
    assert.match(
        out,
        / {8}if GameModeEquals is_ported_career \{\n {12}ported_career_run_begin\n {8}\}\n {8}GameFlow_StartRun \n {8}if GameModeEquals is_ported_career \{\n {12}ported_career_run_began\n {8}\}\n {8}GameFlow_PlayRun/,
    );
    assert.match(
        out,
        /script ported_career_run_begin \{\n {4}PortedCareer_RunStarted\n {4}ported_career_stats_reminder\n/,
    );
    assert.ok(out.indexOf("script ported_career_stats_reminder {") < out.indexOf("__register_checksums__"));
    assert.throws(() => addRunHost(startRun));
});
