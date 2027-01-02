// NOT ORIGINAL - YOUR OPTIONS, one menu for every career mode, each career-specific item the active career's own (round
// CAREERMENU). THUG2's story and classic, and every ported career (THPS3's, THPS4's; THUG1's once it is ported) pause
// into the same YOUR OPTIONS (gamemenu.qb create_your_options_menu): EDIT TRICKS, CREATE-A-TRICK, EDIT APPEARANCE,
// VIEW GAPS and the restarts are the skater's / the level's and stay as they are. What reads a career's own data asks
// the game which career that is - the script condition Career_Has (src/game/skate/ported_career.h), by the game mode's
// flags, not by game:
//   - GAME PROGRESS (game_progress_menu_create): THUG2's story / classic its own screen (THUG2's story points, classic
//     goals, completion and gaps); a ported career its own progress - its levels open or locked, goals won of each, its
//     points and stat points - on the new front end's progress screen (newfe_ported_progress_vmenu: the game's
//     src/frontend new_frontend.cpp reads it from ported_career::read_progress). Before: only in is_career / is_classic,
//     so the THPS3 career (portedclassic) showed THUG2's classic progress and the THPS4 career (portedcareer) none.
//   - VIEW STATS (create_stats_menu): THUG2's story / classic as ever; a ported career only when it owns stats (its
//     ported_careers entry's `stats` - THPS3's, round C3STATS: the skater's stats are then the career's); a career
//     without stats of its own (THPS4's, until its stat system is ported) has no VIEW STATS - the skater's stats would be
//     THUG2's.

import { exitWith } from "thug2-level-converter-core/lib/cli.ts";

export const YOUR_OPTIONS_QB = "scripts\\game\\menu\\gamemenu.qb";
export const GAME_PROGRESS_QB = "scripts\\game\\menu\\game_progress_menu.qb";

const CAREER_TEST = "if ((GameModeEquals is_career) or (GameModeEquals is_classic)) {";

// gamemenu.qb with create_your_options_menu's GAME PROGRESS and VIEW STATS asking Career_Has (the two career tests of
// the menu: each `if ((GameModeEquals is_career) or (GameModeEquals is_classic)) {` holding one of them).
export function scopeYourOptions(text: string): string {
    const start = text.indexOf("script create_your_options_menu {\n");
    const end = text.indexOf("\nscript ", start + 1);
    if (start < 0 || end < 0) exitWith("gamemenu.qb: create_your_options_menu not found");
    let body = text.slice(start, end);
    const tests = body.split(CAREER_TEST).length - 1;
    if (tests !== 2) exitWith(`gamemenu.qb: create_your_options_menu's career tests: ${tests}, 2 expected`);
    const scope = (item: string, what: string): void => {
        const at = body.indexOf(`text="${item}"`);
        const test = body.lastIndexOf(CAREER_TEST, at);
        if (at < 0 || test < 0 || body.slice(test, at).split("\n").length > 3)
            exitWith(`gamemenu.qb: YOUR OPTIONS' ${item} not under a career test`);
        body = `${body.slice(0, test)}if Career_Has item=${what} {${body.slice(test + CAREER_TEST.length)}`;
    };
    scope("GAME PROGRESS", "progress");
    scope("VIEW STATS", "stats");
    return text.slice(0, start) + body + text.slice(end);
}

// The stats screen (gamemenu_stats.qb, round C4GOALS): its tests of where the skater's stats are - classic's screen
// (create_classic_stats_menu: a stat raised for a point, lowered for one back, the stats the career's) under
// `GameModeEquals is_classic` - ask the game's StatsInCareer instead (src/game/skate/ported_career.h stats_in_career:
// classic rules, or a ported career that owns its stats on any rules - THPS4's career, career rules, gets classic's
// screen as THPS3's does; THUG2's story and classic as before). create_stats_menu hands its parameters on to classic's
// screen, whose Done / Back then run the caller's done_button_pad_choose_script when it gives one (THPS4's goal reward:
// goal_give_rewards opens the stats screen after a stat point and waits for its goal_stats_menu_exit) - else as before.
export const STATS_QB = "scripts\\game\\menu\\gamemenu_stats.qb";
const STATS_CLASSIC_TEST = "GameModeEquals is_classic";
const STATS_EXIT = "        stats_menu_exit \n    } \n} \nscript create_stats_menu {\n";
// (`required` false: a mod's screen - Anteara Mod's - that isn't THUG2's in these places is left as it is)
export function scopeStatsMenu(text: string, required = true): string {
    const original = text;
    const fail = (why: string): string => (required ? exitWith(`gamemenu_stats.qb: ${why}`) : original);
    const tests = text.split(STATS_CLASSIC_TEST).length - 1;
    if (tests !== 10) return fail(`${tests} is_classic tests, 10 expected`);
    text = text.replaceAll(STATS_CLASSIC_TEST, "StatsInCareer");
    const dispatch = "script create_stats_menu {\n    if StatsInCareer {\n        create_classic_stats_menu \n";
    if (text.split(dispatch).length !== 2) return fail("create_stats_menu's classic screen not found once");
    text = text.replace(
        dispatch,
        "script create_stats_menu {\n    if StatsInCareer {\n        create_classic_stats_menu <...> \n",
    );
    if (text.split(STATS_EXIT).length !== 2) return fail("classic_stats_pad_choose's exit not found once");
    text = text.replace(
        STATS_EXIT,
        "        if GotParam done_button_pad_choose_script {\n            <done_button_pad_choose_script> \n" +
            "            return \n        } \n" +
            STATS_EXIT,
    );
    return careerStatRows(text);
}

// (round CAREERPHYSICS) The stats screen's rows - every script of it that reads THUG2's stat_names - read the game's
// PortedCareer_StatNames instead (its stat_list): a ported career's own stats while they are the skater's (THPS3's nine
// with hangtime, THPS4's ten with hangtime and flip_speed - the career entry's stat_names, ported_careers.ts), else
// THUG2's stat_names as before.
const STAT_NAMES_WORD = /\bstat_names\b/g;
export function careerStatRows(text: string): string {
    const parts = text.split(/(?=^script |^__register_checksums__)/m);
    return parts
        .map((part) => {
            if (!part.startsWith("script ") || !STAT_NAMES_WORD.test(part)) return part;
            STAT_NAMES_WORD.lastIndex = 0;
            const head = part.indexOf("\n") + 1;
            return `${part.slice(0, head)}    PortedCareer_StatNames \n${part.slice(head).replace(STAT_NAMES_WORD, "<stat_list>")}`;
        })
        .join("");
}

// The ported career's progress screen: (round CAREERUI) a menu of its levels - and PRO CHALLENGES for a career whose goal
// tier is each skater's own (THPS4's) - whose rows choose nothing: the new front end draws it as the career's progress,
// the selected row's details on the right (src/frontend career_list_view); back to YOUR OPTIONS; (round T3CAS4) to the career's list when its row opened it -
// ported_careers.ts ported_career_menu_row).
export const PROGRESS_SCRIPTS = `script ported_career_progress_menu_create {
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    GoalManager_HidePoints
    GoalManager_HideGoalPoints
    ported_career_active_index
    if ! GotParam index {
        ported_career_progress_menu_exit
        return
    }
    levels = (ported_careers [<index>].levels)
    make_new_roundbar_menu title="GAME PROGRESS" pos=(130.0, 100.0) spacing=6 pad_back_script=ported_career_progress_menu_exit vmenu_id=newfe_ported_progress_vmenu
    GetArraySize <levels>
    num_levels = <array_size>
    l = 0
    while {
        add_roundbar_menu_item text=((<levels> [<l>]).title) pad_choose_script=nullscript
        l = (<l> + 1)
    } repeat <num_levels>
    if StructureContains structure=(ported_careers [<index>]) goal_tiers {
        tiers = (ported_careers [<index>].goal_tiers)
        GetArraySize <tiers>
        num_tiers = <array_size>
        t = 0
        while {
            if StructureContains structure=(<tiers> [<t>]) skater_param {
                add_roundbar_menu_item text="PRO CHALLENGES" pad_choose_script=nullscript
            }
            t = (<t> + 1)
        } repeat <num_tiers>
    }
    roundbar_menu_finish build_pause_parts=0
}
script ported_career_progress_menu_exit {
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    generic_menu_pad_back_sound
    if (ported_career_menu_open = 1) {
        ported_career_menu_reopen
        return
    }
    create_your_options_menu
}
`;

const PROGRESS_ANCHOR = "script game_progress_menu_create {\n";
const PROGRESS_DISPATCH =
    "    if GameModeEquals is_ported_career {\n        ported_career_progress_menu_create\n        return\n    }\n";

// game_progress_menu.qb with a ported career's GAME PROGRESS its own screen (game_progress_menu_create sends it there
// first: every way into GAME PROGRESS is scoped), and the screen's scripts.
export function addCareerProgress(text: string): string {
    const at = text.indexOf(PROGRESS_ANCHOR);
    if (at < 0 || text.indexOf(PROGRESS_ANCHOR, at + 1) >= 0)
        exitWith("game_progress_menu.qb: game_progress_menu_create not found once");
    const after = at + PROGRESS_ANCHOR.length;
    text = text.slice(0, after) + PROGRESS_DISPATCH + text.slice(after);
    const register = text.indexOf("\n__register_checksums__");
    const end = register >= 0 ? register + 1 : text.length;
    return text.slice(0, end) + PROGRESS_SCRIPTS + text.slice(end);
}

// (round CAREERRESET) YOUR OPTIONS' RESET LEVEL GOALS - one item for every career, where the career keeps a record of
// the rewards it gave (Career_Has item=reset_goals: a ported career; THUG2's story / classic keep none), between GAME
// PROGRESS and VIEW GAPS. After a confirmation the level's goals are reset (PortedCareer_ResetLevelGoals: unbeaten,
// their saved states dropped - the career's reward record, points, opened levels and stat points kept) and the level
// loads again, its goals as on a first visit; won again, a goal gives its success but not its rewards.
// (round T3CHEATS2) A career whose game had its own Reset Level Goals runs that instead - its entry's
// reset_goals_script (the converter's: THPS3's game.qb ResetLevelGoals, in each career level's copy): no question, the
// pause menu closed (its line's kill_menu), the game's own writes (its goals unset, its stat points and deck taken back,
// its message), no reload.
const RESET_GOALS_ANCHOR = '    add_roundbar_menu_item text="VIEW GAPS" ';
const RESET_GOALS_ITEM =
    "    if Career_Has item=reset_goals {\n" +
    '        add_roundbar_menu_item text="RESET LEVEL GOALS" id=menu_reset_level_goals pad_choose_script=ported_career_reset_goals_confirm \n' +
    "    } \n";
export const RESET_GOALS_SCRIPTS = String.raw`script ported_career_reset_goals_confirm {
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    ported_career_active_index
    if GotParam index {
        if StructureContains structure=(ported_careers [<index>]) reset_goals_script {
            reset_goals_script = ((ported_careers [<index>]).reset_goals_script)
            exit_pause_menu
            if ScriptExists <reset_goals_script> {
                <reset_goals_script>
            } else {
                printf "ported career: the game's Reset Level Goals isn't in this level's scripts"
            }
            return
        }
    }
    create_snazzy_dialog_box {
        title="Reset Level Goals"
        text="All goals in this level will be reset so you can play them again.\\nRewards you've already earned won't be given twice.\\nContinue ?"
        text_dims=(400.0, 0.0)
        no_bg
        pad_back_script=ported_career_reset_goals_back
        buttons=[{font=small text="No" pad_choose_script=ported_career_reset_goals_back}
            {font=small text="Yes" pad_choose_script=ported_career_reset_goals_apply}
        ]
    }
}
script ported_career_reset_goals_back {
    dialog_box_exit
    create_your_options_menu
}
script ported_career_reset_goals_apply {
    dialog_box_exit
    GetCurrentLevel
    if PortedCareer_ResetLevelGoals {
        printf "ported career: the level's goals reset - the level loads again"
        really_change_level level=<level>
        exit_pause_menu
    } else {
        create_your_options_menu
    }
}
`;
// (`required` false: a mod's menu - Anteara Mod's - without THUG2's VIEW GAPS item there is left as it is)
export function addResetLevelGoals(text: string, required = true): string {
    const fail = (why: string): string => (required ? exitWith(`gamemenu.qb: ${why}`) : text);
    const start = text.indexOf("script create_your_options_menu {\n");
    const end = text.indexOf("\nscript ", start + 1);
    if (start < 0 || end < 0) return fail("create_your_options_menu not found");
    const at = text.indexOf(RESET_GOALS_ANCHOR, start);
    if (at < 0 || at > end || text.indexOf(RESET_GOALS_ANCHOR, at + 1) >= 0)
        return fail("YOUR OPTIONS' VIEW GAPS not found once");
    text = text.slice(0, at) + RESET_GOALS_ITEM + text.slice(at);
    const register = text.indexOf("\n__register_checksums__");
    const tail = register >= 0 ? register + 1 : text.length;
    return text.slice(0, tail) + RESET_GOALS_SCRIPTS + text.slice(tail);
}

// --- (round CAREERRULES) CAREER RULES ---------------------------------------------------------------------------------
// YOUR OPTIONS' CAREER RULES - a ported career whose entry lists rules (Career_Has item=rules; the engine's
// game/skate/career_rules.h): one switch for each thing the career leaves out to be its game's - each THUG2 move its game
// lacked that the engine refuses, THUG2's HUD, THUG2's physics and stats (career_moves.ts careerRules). Each row is built
// as THUG2's own switch screens build theirs (gamemenu_options.qb create_controller_config_menu: a themed sub menu's
// item with the switch's words, its state a text element of its own under it - menu_autokick_value), so the rule's
// words and its state ("THUG2 PHYSICS" - "OFF") are a label and a value (round BATCH9: the new front end draws them as
// setting rows; one text "THUG2 PHYSICS: OFF" in a roundbar menu was drawn as a big menu); choosing it flips the rule (PortedCareer_SetRule: applied at once, saved in the career's file). THUG2's HUD
// switched: the panel made again by the HUD's own scripts (destroy_panel_stuff / create_panel_stuff, as a network game
// makes it again) and hidden as the pause menu hides it. Stat points given back by THUG2 Physics: a dialog says how many,
// then the stats screen opens with them to spend (its Done / Back: back to CAREER RULES).
const RULES_ITEM =
    "    if Career_Has item=rules {\n" +
    '        add_roundbar_menu_item text="CAREER RULES" id=menu_ported_career_rules pad_choose_script=ported_career_rules_menu_create \n' +
    "    } \n";
export const RULES_SCRIPTS = String.raw`script ported_career_rules_menu_create {
    hide_current_goal
    make_new_themed_sub_menu title="CAREER RULES"
    SetScreenElementProps id=sub_menu event_handlers=[{pad_back generic_menu_pad_back params={callback=create_your_options_menu}}]
    Theme_GetUnhighlightedTextColor return_value=text_color
    ported_career_active_index
    if GotParam index {
        if StructureContains structure=(ported_careers [<index>]) rules {
            rules = ((ported_careers [<index>]).rules)
            GetArraySize <rules>
            i = 0
            while {
                row = (<rules> [<i>])
                rule = (<row>.rule)
                rule_text = (<row>.text)
                FormatText ChecksumName=item_id "ported_career_rule_%i" i=<i>
                FormatText ChecksumName=value_id "ported_career_rule_%i_value" i=<i>
                if PortedCareer_RuleOn rule=<rule> {
                    value_text = "ON"
                } else {
                    value_text = "OFF"
                }
                theme_menu_add_item text=<rule_text> id=<item_id> pad_choose_script=ported_career_rules_toggle pad_choose_params={rule=<rule> item_id=<item_id>}
                CreateScreenElement {
                    type=TextElement
                    parent=<item_id>
                    id=<value_id>
                    font=small
                    just=[center top]
                    pos=(142.0, -17.0)
                    text=<value_text>
                    rgba=<text_color>
                }
                i = (<i> + 1)
            } repeat <array_size>
        }
    }
    finish_themed_sub_menu
    if GotParam focus_id {
        FireEvent type=focus target=sub_vmenu data={child_id=<focus_id>}
    }
}
script ported_career_rules_toggle {
    if PortedCareer_SetRule rule=<rule> {
        if GotParam rebuild_hud {
            destroy_panel_stuff
            create_panel_stuff
            hide_all_hud_items
        }
        if (<points_returned> > 0) {
            ported_career_rules_points_returned points=<points_returned>
            return
        }
    }
    ported_career_rules_menu_create focus_id=<item_id>
}
script ported_career_rules_points_returned {
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    if (<points> = 1) {
        points_text = "1 STAT POINT RETURNED. SET YOUR STATS."
    } else {
        FormatText TextName=points_text "%i STAT POINTS RETURNED. SET YOUR STATS." i=<points>
    }
    create_snazzy_dialog_box {
        title="Career Rules"
        text=<points_text>
        text_dims=(400.0, 0.0)
        no_bg
        pad_back_script=ported_career_rules_set_stats
        buttons=[{font=small text="OK" pad_choose_script=ported_career_rules_set_stats}
        ]
    }
}
script ported_career_rules_set_stats {
    dialog_box_exit
    create_stats_menu done_button_pad_choose_script=ported_career_rules_menu_create
}
`;
// gamemenu.qb with YOUR OPTIONS' CAREER RULES (after VIEW GAPS: with GAME PROGRESS / RESET LEVEL GOALS, the career's
// own items) and the screen's scripts. (`required` false: a mod's menu without THUG2's VIEW GAPS - left as it is)
export function addCareerRules(text: string, required = true): string {
    const fail = (why: string): string => (required ? exitWith(`gamemenu.qb: ${why}`) : text);
    const start = text.indexOf("script create_your_options_menu {\n");
    const end = text.indexOf("\nscript ", start + 1);
    if (start < 0 || end < 0) return fail("create_your_options_menu not found");
    const at = text.indexOf(RESET_GOALS_ANCHOR, start);
    if (at < 0 || at > end || text.indexOf(RESET_GOALS_ANCHOR, at + 1) >= 0)
        return fail("YOUR OPTIONS' VIEW GAPS not found once");
    const line = text.indexOf("\n", at) + 1;
    text = text.slice(0, line) + RULES_ITEM + text.slice(line);
    const register = text.indexOf("\n__register_checksums__");
    const tail = register >= 0 ? register + 1 : text.length;
    return text.slice(0, tail) + RULES_SCRIPTS + text.slice(tail);
}

// The stats screen's lowering (stats_change_menu_left: down to 0) asks the game for the stat's floor
// (PortedCareer_StatFloor: 0 - THUG2's - outside a ported career; in one, its entry's stat_floor for every stat - the
// converters' STAT_FLOOR, 5 by the user's choice -, and at least the base for a stat its game hadn't, so lowering it
// makes no points).
const LOWER_TEST = /(script stats_change_menu_left \{\n[\s\S]*?\n)( +)if \(<value> > 0\) \{/;
export function addStatFloor(text: string, required = true): string {
    const at = LOWER_TEST.exec(text);
    if (at === null)
        return required ? exitWith("gamemenu_stats.qb: stats_change_menu_left's `<value> > 0` not found") : text;
    const indent = at[2]!;
    return text.replace(
        LOWER_TEST,
        () => `${at[1]}${indent}PortedCareer_StatFloor name=<name>\n${indent}if (<value> > <stat_floor>) {`,
    );
}

// A ported career's own steps around every run's start, in the run loop (gameflow.qb StandardGameFlowBody), either side of
// its GameFlow_StartRun. The loop is THUG2's in every career; its steps are not (career_resolution.ts careerFlowHosts:
// each the source game's where it defines it), so what the career's host does at a run's start is never put in a step.
// (round CAREERRUN: it was in THUG2's GameFlow_StartRun. THPS4's and THUG1's careers run their own, without it: the
// THPS4 career's menu waited for ever for the run to start, its skater riding round the shop.)
//   before (ported_career_run_begin): the engine's run start, and while stat points its THUG2 Physics rule gave back are
//          unspent, a reminder (PortedCareer_StatsToSet)
//   after  (ported_career_run_began): the script the level's load left for the run's start (ported_career_at_run_start)
export const GAMEFLOW_QB = "scripts\\game\\gameflow.qb";
const RUN_LOOP_HEAD = "script StandardGameFlowBody {\n";
const RUN_HOST_SCRIPTS = String.raw`script ported_career_run_begin {
    PortedCareer_RunStarted
    ported_career_stats_reminder
}
script ported_career_at_run_start {
    change ported_career_run_script=<run_script>
    change ported_career_run_params=<run_params>
}
script ported_career_run_began {
    if (ported_career_run_script = none) {
        return
    }
    run_script = (ported_career_run_script)
    run_params = (ported_career_run_params)
    change ported_career_run_script=none
    change ported_career_run_params={}
    printf "ported career: the run started - the script its level's load left for it"
    SpawnScript <run_script> params=<run_params>
}
script ported_career_stats_reminder {
    if (ported_career_front_end_up = 1) {
        return
    }
    if PortedCareer_StatsToSet {
        if (<points> = 1) {
            reminder_text = "1 STAT POINT TO SET - PAUSE TO EDIT STATS"
        } else {
            FormatText TextName=reminder_text "%i STAT POINTS TO SET - PAUSE TO EDIT STATS" i=<points>
        }
        create_panel_message id=ported_career_stats_reminder text=<reminder_text> time=5000
    }
}
`;
export function addRunHost(text: string, required = true): string {
    const at = text.indexOf(RUN_LOOP_HEAD);
    if (at < 0 || text.indexOf(RUN_LOOP_HEAD, at + 1) >= 0)
        return required ? exitWith("gameflow.qb: StandardGameFlowBody not found once") : text;
    const end = text.indexOf("\nscript ", at);
    const body = text.slice(at, end < 0 ? text.length : end);
    const starts = [...body.matchAll(/^( *)GameFlow_StartRun *\n/gm)];
    if (starts.length !== 1)
        return required ? exitWith("gameflow.qb: StandardGameFlowBody's GameFlow_StartRun not found once") : text;
    const s = starts[0]!;
    const step = (name: string): string =>
        `${s[1]}if GameModeEquals is_ported_career {\n${s[1]}    ${name}\n${s[1]}}\n`;
    // (round T3SHOP2: before the step - its game's random streams at a run's start, the engine's career_physics
    // run_started: THPS3's ReplayInit, then its ResetLevel, both ahead of the rest of its GameFlow_StartRun. That reset
    // ends every spawned script, the level load's too: what the career starts for the run is spawned after the step)
    const from = at + s.index;
    const to = from + s[0].length;
    text = `${text.slice(0, from)}${step("ported_career_run_begin")}${s[0]}${step("ported_career_run_began")}${text.slice(to)}`;
    // (round T3SHOP) classic's run (its intro cameras, which start the timed run) not started in a career's front end
    // (ported_career_front_end_up), as THUG2's front end (Load_MainMenu) starts none
    const intro = /^( *)classic_mode_play_intro_cams *\n/gm;
    if ([...text.matchAll(intro)].length !== 1)
        return required ? exitWith("gameflow.qb: classic_mode_play_intro_cams' call not found once") : text;
    text = text.replace(
        intro,
        (_m, i: string) => `${i}if (ported_career_front_end_up = 0) {\n${i}    classic_mode_play_intro_cams\n${i}}\n`,
    );
    const register = text.indexOf("\n__register_checksums__");
    const tail = register >= 0 ? register + 1 : text.length;
    return text.slice(0, tail) + RUN_HOST_SCRIPTS + text.slice(tail);
}
