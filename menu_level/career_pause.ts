// NOT ORIGINAL - a ported career's pause menu is its source game's list (round THPS3PAUSE).
//
// THUG2's pause menu (gamemenu_pause.qb create_pause_menu) is THUG2's: its goal items, its YOUR OPTIONS, its level
// select... A ported career keeps the source game's own menu instead - the items it had, in its order, drawn by the new
// front end like every pause menu. The lists are DATA, one per source game (PAUSE_LISTS: the facts of each game's
// menu scripts - THPS3's game.qb RefreshGameMenu / Refresh_EndofRunMenu, THPS4's gamemenu.qb create_pause_menu), written
// into the career's entry (`pause`, `end_run_pause`); one builder (ported_career_pause_menu) makes whatever list the
// active career carries, each item a script of its own (ported_pause_<item>) that tests what the source game tested.
// A career whose game has no list keeps THUG2's pause menu as before.
//
// What THUG2 has no system for is named in PAUSE_MISSING and not made (THPS3's and THPS4's SAVE GAME: the career
// saves itself at every change, there is no memory card to save to; THPS4's INSTANT REPLAY: THUG2 has no replay viewer).
// (round T3CHEATS: THPS3's CHEATS is made - the career's own cheats, career_cheats.ts.) Neversoft's debug items of those menus
// (Skip to Restart, the debug menu: `if ! CD`) are tools and no career offers tools - only the one debug item that is
// the career's own (RESET LEVEL GOALS) is made, under the same `! CD` test.
// YOUR OPTIONS is the one item of ours in the lists (`your_options`): the shared hub with the career's progress, stats,
// gaps and restarts, which neither source menu has a place for.

import * as levelPause from "thug2-level-converter-core/level_port/level_pause.ts";
import { exitWith } from "thug2-level-converter-core/lib/cli.ts";
import { PAUSE_HUD } from "./ported_career_hud.ts";

export const PAUSE_BUILDER = "ported_career_pause_menu";
export const END_COMPETITION_SCRIPT = "ported_career_comp_end_competition";

// An item: its script's body (the menu item(s) it adds, under the tests its source game made).
const COMPETITION_LEVEL = "(ported_career_level_competition = 1)";
const END_OF_RUN = "root_window:GetSingleTag no_exit_pause_menu";
// (round T3TUT3) a ported level's End Run in free skate (ITEMS level_end_run)
const LEVEL_END_RUN = "ported_level_end_run";

const ITEMS: Readonly<Record<string, string>> = {
    // (the way back into the run: not in the end-of-run menu, which has no exit)
    continue: `    if ! ${END_OF_RUN} {
        add_roundbar_menu_item text="CONTINUE" id=menu_continue pad_choose_script=handle_pause_continue pad_choose_sound=generic_pause_exit_sound
    }
`,
    // THPS3's Retry (Restart Comp at the end of a run in a competition level: Refresh_EndofRunMenu's IsCompetition)
    retry: `    text = "RETRY"
    if ${END_OF_RUN} {
        if ${COMPETITION_LEVEL} {
            text = "RESTART COMP"
        }
    }
    add_roundbar_menu_item text=<text> id=menu_classic_retry pad_choose_script=classic_mode_retry
`,
    // (as YOUR OPTIONS offers them: the tricks can be edited when nothing forbids it, else only viewed)
    edit_tricks: `    edit_tricks_menu_can_edit
    if (<tricks_editable> = 0) {
        if (<tricks_viewable> = 1) {
            add_roundbar_menu_item text="VIEW TRICKS" id=menu_edit_tricks pad_choose_script=create_edit_tricks_menu
        } else {
            add_roundbar_menu_item text="VIEW TRICKS" id=menu_edit_tricks not_focusable
        }
    } else {
        add_roundbar_menu_item text="EDIT TRICKS" id=menu_edit_tricks pad_choose_script=create_edit_tricks_menu
    }
`,
    // THPS3's View Goals List: not in a competition level (its goal is the competition)
    view_goals_list: `    if (ported_career_level_competition = 0) {
        add_roundbar_menu_item text="VIEW GOALS" id=menu_classic_goals_list pad_choose_script=classic_mode_view_goals
    }
`,
    // THPS3's View Goal Movies - the goals' own cameras, as classic shows them
    view_goal_movies: `    if (ported_career_level_competition = 0) {
        add_roundbar_menu_item text="VIEW GOAL MOVIES" id=menu_classic_goals pad_choose_script=classic_mode_view_goal_cameras
    }
`,
    // THPS3's Reset Level Goals: only `if ! CD` there (a development item)
    reset_level_goals: `    if (ported_career_level_competition = 0) {
        if ! CD {
            add_roundbar_menu_item text="RESET LEVEL GOALS" id=menu_reset_level_goals pad_choose_script=ported_career_reset_goals_confirm
        }
    }
`,
    // (round T3CHEATS) THPS3's Cheats (RefreshGameMenu / Refresh_EndofRunMenu: not in a network game, once its cheats'
    // menu flag - CHEAT_UNLOCKED_1 - is got): the career's cheats' menu (career_cheats.ts ported_career_cheat_menu)
    cheats: `    if ! InNetGame {
        ported_career_active_index
        if GotParam index {
            if StructureContains structure=(ported_careers [<index>]) cheats {
                if PortedCareer_GetFlag flag=((ported_careers [<index>]).cheats.menu_flag) {
                    add_roundbar_menu_item text="CHEATS" id=menu_ported_cheats pad_choose_script=ported_career_cheat_menu
                }
            }
        }
    }
`,
    // THPS3's Sound Options: the options screen on its sound tab
    sound_options: `    if NewFrontend_Item item=options {
        add_roundbar_menu_item text="SOUND OPTIONS" id=menu_sound_options pad_choose_script=newfe_open pad_choose_params={screen=options group=sound}
    }
`,
    // THPS4's Options: the options screen
    options: `    if NewFrontend_Item item=options {
        add_roundbar_menu_item text="OPTIONS" id=menu_newfe_options pad_choose_script=newfe_open pad_choose_params={screen=options}
    }
`,
    // THPS4's Options menu's Change Skater and Spend Cash (beside OPTIONS: the options screen is THUG2's own) - each
    // quits to the career's skater select / shop (ported_careers.ts ported_career_quit_to_menu)
    change_skater: `    add_roundbar_menu_item text="CHANGE SKATER" id=menu_ported_change_skater pad_choose_script=ported_career_quit_to_menu pad_choose_params={to=skater}
`,
    spend_cash: `    add_roundbar_menu_item text="SPEND CASH" id=menu_ported_spend_cash pad_choose_script=ported_career_quit_to_menu pad_choose_params={to=cash}
`,
    your_options: `    add_roundbar_menu_item text="YOUR OPTIONS" id=menu_your_options pad_choose_script=create_your_options_menu
`,
    // THPS3's End Run (the run in progress; at its end the menu has Quit)
    end_run: `    if ! ${END_OF_RUN} {
        add_roundbar_menu_item text="END RUN" id=menu_classic_endrun pad_choose_script=classic_mode_choose_end_run
    }
`,
    // (round T3TUT3) THPS3's End Run in free skate (a ported level's own list, core level_pause.ts): (round T3INTRO3) the
    // run ended through the game flow (LEVEL_END_RUN), whose end shows the level's end-of-run list - no way back into
    // the run -, as THPS3's End Run went to its end-of-run menu
    level_end_run: `    if ! ${END_OF_RUN} {
        add_roundbar_menu_item text="END RUN" id=menu_level_endrun pad_choose_script=${LEVEL_END_RUN}
    }
`,
    // (round T3TUT3) THPS3's Edit stats at the end of a free-skate run (Refresh_EndofRunMenu's stats_menu): the skater's
    // stats screen, back to this menu
    skater_stats: `    add_roundbar_menu_item text="EDIT STATS" id=menu_level_stats pad_choose_script=create_stats_menu pad_choose_params={done_button_pad_choose_script=create_pause_menu}
`,
    // THPS3's End Competition (Refresh's IsCompetition): while the competition is on
    end_competition: `    if ! ${END_OF_RUN} {
        if GoalManager_IsInCompetition {
            add_roundbar_menu_item text="END COMPETITION" id=menu_end_competition pad_choose_script=${END_COMPETITION_SCRIPT}
        }
    }
`,
    // THPS3's Edit Stats at the end of a run (the item is made only there, for a career with stats of its own)
    edit_stats: `    ported_career_stats_item
`,
    change_level: `    if ! LevelEditor_EditorMode {
        add_roundbar_menu_item text="CHANGE LEVEL" id=menu_level_select pad_choose_script=launch_level_select_menu tag_grid_x=1
    }
`,
    // (round CAREERSHOP: ported_career_quit_confirm - THUG2's question; a career with its game's front-end level quits
    // there, its menu over it, as THPS4's Quit went to its skate shop's menu - ported_careers.ts ported_career_quit_to)
    quit: `    add_roundbar_menu_item text="QUIT" id=menu_skateshop pad_choose_script=generic_menu_pad_choose pad_choose_params={callback=ported_career_quit_confirm}
`,
    // (round CAREERSHOP4, D-93) THPS3's Quit (game.qb quitgame_yesno_menu "Quit?" Yes: chosen_leave_server - the game
    // left, no level named, back to its front end's main menu). (round CASSETTE2, D-93 note) Its front end is its own
    // level, the career's front_end (the shop, its main menu there): the same way out as a career's Quit to its front end
    // (ported_career_quit_confirm - THPS4's Quit to its skate shop), THUG2's main menu only for a career without one
    leave_game: `    add_roundbar_menu_item text="QUIT" id=menu_skateshop pad_choose_script=generic_menu_pad_choose pad_choose_params={callback=ported_career_quit_confirm}
`,
    // THPS4's goal items (End Current Run in a competition, Retry Last Goal, End Current Goal): the career's own script
    // (the THPS4 converter's thps4_pause.ts), which brings the ones its goal scripts allow
    career_goal_items: `    if ScriptExists ported_career_pause_items {
        ported_career_pause_items
    }
`,
    view_goals: `    ported_career_view_goals_item
`,
    view_gaps: `    add_roundbar_menu_item text="VIEW GAPS" id=menu_skip_to_gap pad_choose_script=launch_gap_menu
`,
    // (round CAREERFIX) THPS4's Quit Practice (skateshop.qb skateshop_practice_quit: no question - back to its skate shop
    // menu): the career's menu in the front end (ported_careers.ts ported_career_quit_to, to=menu)
    quit_practice: `    add_roundbar_menu_item text="QUIT PRACTICE" id=menu_ported_quit_practice pad_choose_script=ported_career_quit_to pad_choose_params={to=menu}
`,
};

// (round FSPAUSE) The pause menu the new front end draws and the screens its items open: THUG2's create_pause_menu (the
// one the hook in addCareerPauseMenu builds a career's list, a ported level's list or THUG2's own in) and every script
// an item chooses (pad_choose_script= / callback= of ITEMS and the stats reminder, the level item's choose, the end of a
// run's). A source game
// that defines one of these names too - THPS4's and THUG1's gamemenu.qb create_pause_menu (their sprite menus, with their
// own Save Game / Instant Replay / Debug Menu and pictures the port doesn't bring), THPS4's launch_level_select_menu /
// launch_gap_menu, THUG1's handle_pause_continue - never has its own installed over THUG2's: career_resolution.ts's host
// set `pause_menu` (career_resolution_hosts.json) keeps THUG2's in a career's source layer and in a level layer alike.
export const PAUSE_MENU = "create_pause_menu";
export function pauseScreens(): Set<string> {
    const out = new Set<string>([PAUSE_MENU, LEVEL_PAUSE_CHOOSE, LEVEL_END_RUN, levelPause.LEVEL_SWITCH_TO_MENU]);
    for (const body of [...Object.values(ITEMS), STATS_REMINDER_ITEM])
        for (const m of body.matchAll(/\b(?:pad_choose_script|callback)=([A-Za-z_][A-Za-z0-9_]*)/g)) out.add(m[1]!);
    return out;
}

// Items a source game's menu has that THUG2 has no system for: not made (see the header).
export const PAUSE_MISSING: Readonly<Record<string, string>> = {
    save_game: "the career saves itself at every change; there is no memory card",
    instant_replay: "THUG2 has no instant replay viewer",
};

export interface PauseLists {
    // the menu mid-run
    pause: readonly string[];
    // the menu at the end of a run, where the game has one (classic flow: THPS3's Refresh_EndofRunMenu)
    end_run?: readonly string[];
    // (round T3CEND2, D-187) the career flag that, set, has the end-of-run list focus CHANGE LEVEL rather than its first
    // item, where the game's had that rule (THPS3's Refresh_EndofRunMenu: `if IsCareerMode` / `GetGlobalFlag
    // flag=JUST_UNLOCKED_LEVEL` -> SelectElement backend_change_level, else backend_retry2; the flag set by its
    // goal_scripts.qb UnlockNormalLvl, cleared by EndRun_CheckForLevelsOpen first)
    end_run_focus_flag?: string;
    // (round CAREERFIX) the menu while the career's practice level is skated (its entry's `practice`), where the game had
    // one of its own (THPS4's skateshop.qb skateshop_practice_pause_menu)
    practice?: readonly string[];
    // the game's EDIT TRICKS item, when it has one in the menu mid-run, edits there (THPS3's AddLine "Edit Tricks" is the
    // trick editor, whatever the run): THUG2's classic mode only views the tricks mid-run (edit_tricks_menu_can_edit)
    edit_tricks_mid_run?: boolean;
    // (round SKATERUI2, D-100) whether its pause screens showed the player's skater: the new front end stands him beside
    // a pause list only in a career whose game did (its entry's pause_skater=0 when not - the engine's
    // new_frontend.cpp update_skater)
    skater: boolean;
}

// THPS3 (game.qb): RefreshGameMenu - Continue, Retry, Edit Tricks, View Goals List and Reset Level Goals (a career level
// that is not a competition), Sound Options, Cheats (once unlocked), End Run, End Competition (a competition level);
// Refresh_EndofRunMenu - Retry (Restart Comp in a competition level), View Goal Movies, Change Level, Edit Stats, Edit
// Tricks, Save Game, Cheats, Quit (leave_game: chosen_leave_server, the game left for its main menu, its front end - D-93). (The
// replay item and the split-screen Game options are never there for the career.)
// THPS4 (gamemenu.qb create_pause_menu, career mode): Continue, End Current Run / Retry Last Goal / End Current Goal,
// View Goals, Change Level, Save Game, Instant Replay, Options, View Gaps, Quit (quit: level_select_change_level_quit
// level=load_skateshop - its skate shop, the career's front end) (its Set / Goto Custom Restart are in YOUR OPTIONS);
// skateshop.qb skateshop_practice_pause_menu, in its practice - Continue, Quit Practice (View Models and Options only
// `if ! cd`: Neversoft's development items, as the debug items above).
// Neither game drew the skater beside those menus: the scripts that make them (THPS3's game.qb RefreshGameMenu /
// Refresh_EndofRunMenu, THPS4's gamemenu.qb create_pause_menu, skateshop.qb skateshop_practice_pause_menu) make menu
// items only - no 3D element (THPS4's Element3D is made only by its park editor, goal and skutils scripts; THPS3's
// scripts make none).
export const PAUSE_LISTS: Readonly<Record<string, PauseLists>> = {
    THPS3: {
        skater: false,
        edit_tricks_mid_run: true,
        pause: [
            "continue",
            "retry",
            "edit_tricks",
            "view_goals_list",
            "reset_level_goals",
            "sound_options",
            "cheats",
            "your_options",
            "end_run",
            "end_competition",
        ],
        end_run: [
            "retry",
            "view_goal_movies",
            "change_level",
            "edit_stats",
            "edit_tricks",
            "save_game",
            "cheats",
            "your_options",
            "leave_game",
        ],
        end_run_focus_flag: "JUST_UNLOCKED_LEVEL",
    },
    THPS4: {
        skater: false,
        pause: [
            "continue",
            "career_goal_items",
            "view_goals",
            "change_level",
            "save_game",
            "instant_replay",
            "options",
            "change_skater",
            "spend_cash",
            "view_gaps",
            "your_options",
            "quit",
        ],
        practice: ["continue", "quit_practice"],
    },
};

const scriptOf = (item: string): string => `ported_pause_${item}`;

export function pauseListsOf(game: string): PauseLists | undefined {
    return PAUSE_LISTS[game.toUpperCase()];
}

// The items of a list as the career's array has them: the scripts that make them (the missing ones left out).
export function pauseArray(list: readonly string[]): string {
    const made: string[] = [];
    for (const item of list) {
        if (item in PAUSE_MISSING) continue;
        if (!(item in ITEMS)) exitWith(`career_pause: the pause item "${item}" has no script`);
        made.push(scriptOf(item));
    }
    return made.join(" ");
}

// ` pause=[...] end_run_pause=[...]` for a career's entry ("" for a game without lists: THUG2's menu stays).
export function pauseEntryText(game: string): string {
    const lists = pauseListsOf(game);
    if (lists === undefined) return "";
    const end = lists.end_run !== undefined ? ` end_run_pause=[${pauseArray(lists.end_run)}]` : "";
    const focus = lists.end_run_focus_flag !== undefined ? ` end_run_focus_flag=${lists.end_run_focus_flag}` : "";
    const edits = lists.edit_tricks_mid_run ? " tricks_mid_run=1" : "";
    const practice = lists.practice !== undefined ? ` practice_pause=[${pauseArray(lists.practice)}]` : "";
    const skater = lists.skater ? "" : " pause_skater=0";
    return ` pause=[${pauseArray(lists.pause)}]${end}${focus}${practice}${edits}${skater}`;
}

// (round CAREERRULES) EDIT STATS marked at the top of the menu while stat points the career's THUG2 Physics rule gave
// back are unspent (PortedCareer_StatsToSet): mid-run the stats screen back to this menu, at the run's end as the
// end-of-run EDIT STATS (ported_career_stats_item, which then leaves itself out).
const STATS_REMINDER_ITEM = String.raw`script ported_career_stats_reminder_item {
    if PortedCareer_StatsToSet {
        if (<points> = 1) {
            stats_text = "EDIT STATS - 1 POINT TO SET"
        } else {
            FormatText TextName=stats_text "EDIT STATS - %i POINTS TO SET" i=<points>
        }
        if ${END_OF_RUN} {
            add_roundbar_menu_item text=<stats_text> id=menu_ported_career_stats pad_choose_script=create_classic_stats_menu pad_choose_params={end_run}
        } else {
            add_roundbar_menu_item text=<stats_text> id=menu_ported_career_stats pad_choose_script=create_stats_menu pad_choose_params={done_button_pad_choose_script=create_pause_menu}
        }
    }
}
`;

// (round T3INTRO2) A source script's SwitchToMenu of a menu the level's lists are (core LEVEL_SWITCH_TO_MENU - THPS3's
// game_menu / end_run_menu, which its SwitchToMenu 0x00421A40 showed with the game paused): paused as Start pauses
// (gamemenu_helpers.qb handle_start_pressed: PauseGame, the goals paused - not in a network game), then the pause menu
// with the level's list, or with `end_run` its end-of-run list (no way back into the run, as LEVEL_END_RUN).
// (round T3TUT2) A ported level's own pause menu in free skate (core level_port/level_pause.ts): the list script its
// .qb has, built item by item as a career's; its own items close the pause menu and run their level script, as the
// source's kill_menu items ran their target. (round T3TUT3) Once its End Run has ended the run (the pause menu without
// CONTINUE - set_pause_menu_allow_continue off, as THUG2's classic end of run - until a pause is opened again, whose
// handle_start_pressed takes the tag away) the level's end-of-run list instead, where it has one.
// (round T3INTRO3) LEVEL_END_RUN is THPS3's End Run (game.qb do_backend_end_run, a kill_menu item: the menu closed, then
// EndRun 0x004216F0 - the run's end flag, skater +0xF2): the run loop ends through the game flow as THPS3's -
// GameFlow_PlayRun's ShouldEndRun (0x00422040), GameFlow_WaitEnd's EndRunSelected (0x00422470), then GameFlow_End
// (CalculateFinalScores, the level's once_on_exit - EndRunScript -, and its `SwitchToMenu menu=end_run_menu`: the
// layer's LEVEL_SWITCH_TO_MENU end_run, the end-of-run list). Before, it only reopened the pause list, and the run
// never ended.
// (round T3CEND) THPS3's end of a run in its career (gameflow.qb GameFlow_End, the career's step - ported_careers.ts
// LAYER_REWRITES THPS3), its screens and state as ours:
//   LEVEL_SWITCH_TO_MENU `stats` - THPS3's `SwitchToMenu menu=stats_menu` (a stat point got this run:
//     JustGotFlag GOAL_STAT_POINT<n>), then pause_game_flow: in the career the career's stats screen
//     (create_classic_stats_menu), the game flow held until it is done (LEVEL_PAUSE_GAME_FLOW) and the points saved;
//   LEVEL_SWITCH_TO_MENU `save` (with `end_run`) - THPS3's `SwitchToMenu menu=savegame_yesno_menu` (PROMPT_FOR_SAVE: a
//     goal got this run - EndGame sets it): "Save Game", Yes (InGameSave, then end_run_menu) / No (Continue_to_endofrun).
//     (round T3CEND2, D-184) In the career the new front end's SAVE GAME dialog: YES saves the career (PortedCareer_Save
//     - no memory card), NO doesn't; both on to the end-of-run list. Outside a career straight to the list;
//   LEVEL_UPDATE_RECORDS - THPS3's UpdateRecords (0x00420860 -> 0x0043A8A0: the run's records into the level's): (round
//     T3CEND2) the career's THPS3 records (PortedCareer_UpdateRecords - its tables of five with initials, the longest),
//     not in a competition level (GameFlow_End's `if IsCompetition {} else`); THUG2's UpdateRecords outside a career (a
//     THPS3 level in THUG2's single session);
//   LEVEL_STATISTICS_SCREEN - THPS3's statistics_screen (records.qb), in its order: the run's "Statistics" until X
//     (stats_screen_task), then for a new record (NewRecord) new_record_screen's initials keyboard ("New Record.  Enter
//     Initials", one to three letters or digits, GetInitialsString's to start with, SetInitialsString when done) and
//     UpdateInitials, then Records_screen's "Level Records" until X. (round T3CEND2, D-185) In the career the new front
//     end draws the two screens (Kind::Records - ported_statistics_anchor / ported_records_anchor up with a CONTINUE
//     dialog; their words the career's records, PortedCareer_* in the engine, GetRecordText's texts) and the keyboard
//     (create_onscreen_keyboard); not in a competition level. The source's screen outside a career;
//   LEVEL_PAUSE_GAME_FLOW / LEVEL_UNPAUSE_GAME_FLOW - THPS3's PauseGameFlow / UnpauseGameFlow (0x00421CC0 / 0x00421D30:
//     the game flow script held until a screen lets it go): held while one of these screens is up (FLOW_HELD).
export const LEVEL_UPDATE_RECORDS = "ported_level_update_records";
export const LEVEL_STATISTICS_SCREEN = "ported_level_statistics_screen";
export const LEVEL_PAUSE_GAME_FLOW = "ported_level_pause_game_flow";
export const LEVEL_UNPAUSE_GAME_FLOW = "ported_level_unpause_game_flow";
const FLOW_HELD = "ported_level_game_flow_held";
const FLOW_SCREEN = "ported_level_records_screen";
const STATISTICS_ANCHOR = "ported_statistics_anchor";
const RECORDS_ANCHOR = "ported_records_anchor";
const IN_CAREER_COMPETITION = "(ported_career_level_competition = 1)";
// The characters THPS3's initials entry takes (round T3CEND3), as THUG2's keyboard's own option allowed_characters
// (keyboard.qb keyboard_button_pressed: a key - chosen or typed - not in the array is refused with the buzzer).
// create_initials_keyboard is a keyboardcontrol with alphanumeric_charset, THPS3 keyboard.qb's {allow_numbers
// allow_uppercase allow_lowercase allow_foreign}; THPS3.exe's keyboard control reads its allow_* flags (0x004CA540 -
// allow_foreign isn't one of them), makes keys of 0-9, A-Z and a-z for those three (0x004CA880) and takes typed
// characters by the same flags (0x004CA100): no space, no punctuation, no foreign letters.
export const INITIALS_CHARACTERS: readonly string[] = [
    ..."0123456789",
    ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    ..."abcdefghijklmnopqrstuvwxyz",
];
// (round T3CEND3) THPS3's stats_screen_task and records_screen_task begin with `debounce X Time=1.0`: the X that closed
// the screen before (the initials keyboard's Enter / Done, the goals list's) doesn't also pass this one. Here the
// dialog's own option, delay_input (dialogbox.qb dialog_box_delay_input: menu input blocked for that many ms).
const SCREEN_DEBOUNCE_MS = 1000;
function flowEndScripts(): string {
    return String.raw`${FLOW_HELD} = 0
script ${LEVEL_PAUSE_GAME_FLOW} {
    while {
        if (${FLOW_HELD} = 0) {
            break
        }
        wait 1 gameframe
    } repeat
}
script ${LEVEL_UNPAUSE_GAME_FLOW} {
    change ${FLOW_HELD}=0
}
script ${LEVEL_UPDATE_RECORDS} {
    if GameModeEquals is_ported_career {
        if ${IN_CAREER_COMPETITION} {
            return
        }
        PortedCareer_UpdateRecords
    } else {
        UpdateRecords
    }
}
script ${FLOW_SCREEN} {
    PauseGame
    change ${FLOW_HELD}=1
    if ObjectExists id=<anchor> {
        DestroyScreenElement id=<anchor>
    }
    CreateScreenElement type=ContainerElement parent=root_window id=<anchor> pos=(0.0, 0.0) not_focusable
    create_snazzy_dialog_box {title=<title> text="" no_bg delay_input delay_input_time=${SCREEN_DEBOUNCE_MS} buttons=[{font=small text="CONTINUE" pad_choose_script=${FLOW_SCREEN}_done pad_choose_params={anchor=<anchor>}}]}
    ${LEVEL_PAUSE_GAME_FLOW}
    UnPauseGame
}
script ${FLOW_SCREEN}_done {
    dialog_box_exit
    if ObjectExists id=<anchor> {
        DestroyScreenElement id=<anchor>
    }
    ${LEVEL_UNPAUSE_GAME_FLOW}
}
script ported_level_new_record_screen {
    PauseGame
    change ${FLOW_HELD}=1
    PortedCareer_GetInitials
    create_onscreen_keyboard {text=<string> no_back disable_special_character_tabs keyboard_done_script=ported_level_new_record_done keyboard_title="NEW RECORD - ENTER INITIALS" min_length=1 max_length=3 allowed_characters=[${INITIALS_CHARACTERS.map((c) => `"${c}"`).join(" ")}]}
    ${LEVEL_PAUSE_GAME_FLOW}
    UnPauseGame
}
script ported_level_new_record_done {
    GetTextElementString id=keyboard_current_string
    PortedCareer_SetInitials string=<string>
    destroy_onscreen_keyboard
    ${LEVEL_UNPAUSE_GAME_FLOW}
}
script ${LEVEL_STATISTICS_SCREEN} {
    if ! GameModeEquals is_ported_career {
        statistics_screen
        return
    }
    if ${IN_CAREER_COMPETITION} {
        return
    }
    printf "ported level: the run's statistics (statistics_screen)"
    ${FLOW_SCREEN} anchor=${STATISTICS_ANCHOR} title="STATISTICS"
    if PortedCareer_NewRecord {
        printf "ported level: a new record - the initials (new_record_screen)"
        ported_level_new_record_screen
        PortedCareer_UpdateInitials
    }
    ${FLOW_SCREEN} anchor=${RECORDS_ANCHOR} title="LEVEL RECORDS"
}
script ported_level_stats_done {
    if ScreenElementExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    PortedCareer_Save
    ${LEVEL_UNPAUSE_GAME_FLOW}
}
script ported_level_save_choose {
    dialog_box_exit
    if GotParam yes {
        printf "ported level: SAVE GAME - yes, the career saved (savegame_yesno_menu)"
        PortedCareer_Save
    } else {
        printf "ported level: SAVE GAME - no (savegame_yesno_menu)"
    }
    ${levelPause.LEVEL_SWITCH_TO_MENU} end_run
}
`;
}

export const LEVEL_PAUSE_BUILDER = "ported_level_pause_menu";
const LEVEL_PAUSE_CHOOSE = "ported_level_pause_choose";
export function levelPauseScripts(): string {
    return `script ${LEVEL_PAUSE_BUILDER} {
    ${levelPause.LEVEL_PAUSE_LIST}
    if ${END_OF_RUN} {
        if ScriptExists ${levelPause.LEVEL_END_RUN_LIST} {
            ${levelPause.LEVEL_END_RUN_LIST}
        }
    }
    GetArraySize <items>
    if (<array_size> > 0) {
        i = 0
        while {
            item = (<items> [<i>])
            <item>
            i = (<i> + 1)
        } repeat <array_size>
    }
    return made=1
}
script ${levelPause.LEVEL_PAUSE_ITEM} {
    add_roundbar_menu_item text=<text> id=<id> pad_choose_script=${LEVEL_PAUSE_CHOOSE} pad_choose_params={target=<target>}
}
script ${LEVEL_PAUSE_CHOOSE} {
    exit_pause_menu
    SpawnScript <target>
}
script ${LEVEL_END_RUN} {
    exit_pause_menu
    EndRun
}
script ${levelPause.LEVEL_SWITCH_TO_MENU} {
    if GotParam stats {
        if GameModeEquals is_ported_career {
            printf "ported level: a stat point got this run - the career's stats (stats_menu)"
            PauseGame
            change ${FLOW_HELD}=1
            create_classic_stats_menu done_button_pad_choose_script=ported_level_stats_done
        }
        return
    }
    if GotParam save {
        if GameModeEquals is_ported_career {
            printf "ported level: a goal got this run - SAVE GAME? (savegame_yesno_menu)"
            if ! InNetGame {
                PauseGame
                GoalManager_PauseAllGoals
            }
            create_snazzy_dialog_box {title="SAVE GAME" text="" no_bg buttons=[{font=small text="YES" pad_choose_script=ported_level_save_choose pad_choose_params={yes}} {font=small text="NO" pad_choose_script=ported_level_save_choose}]}
            return
        }
    }
    if ! InNetGame {
        PauseGame
        GoalManager_PauseAllGoals
    }
    if GotParam end_run {
        set_pause_menu_allow_continue off
    } else {
        set_pause_menu_allow_continue
    }
    create_pause_menu
}
`;
}

// (round T3TUT3) The pause menu's tools (DEBUG OPTIONS, and DEMOS / STOP RECORDING, PHOTO MODE, RIDE BMX - make_menu_level's
// addLevelEditor block under Tools_Allowed, with what demo_menu / photo_menu / thaw_bmx put in it) as a script of their
// own, PAUSE_TOOLS, called in their place: a ported level's free-skate list carries them as the shared item `tools`
// (core level_pause.ts OUR_ITEMS - every free-skate pause menu has them; careers never: their lists don't name it).
export const PAUSE_TOOLS = levelPause.pauseItemScript("tools");
const TOOLS_BLOCK = /^( *)if Tools_Allowed \{ *\n/m;
export function extractPauseTools(text: string): string {
    const found = [...text.matchAll(new RegExp(TOOLS_BLOCK.source, "gm"))];
    if (found.length !== 1) exitWith("gamemenu_pause.qb: the pause menu's tools (if Tools_Allowed) not found once");
    const m = found[0]!;
    const indent = m[1]!;
    const close = new RegExp(`^${indent}\\} *\\n`, "m");
    const rest = text.slice(m.index + m[0].length);
    const end = close.exec(rest);
    if (end === null) exitWith("gamemenu_pause.qb: the end of the pause menu's tools not found");
    const block = text.slice(m.index, m.index + m[0].length + end.index + end[0].length);
    const body = block
        .split("\n")
        .map((l) => (l.startsWith(indent) ? `    ${l.slice(indent.length)}` : l))
        .join("\n");
    const replaced = text.slice(0, m.index) + `${indent}${PAUSE_TOOLS}\n` + text.slice(m.index + block.length);
    const register = replaced.indexOf("\n__register_checksums__");
    const at = register >= 0 ? register + 1 : replaced.length;
    return `${replaced.slice(0, at)}script ${PAUSE_TOOLS} {\n${body}}\n${replaced.slice(at)}`;
}

// The scripts: the builder, every item, End Competition. (round PHYS24, D-113b) The builder first gives the career's HUD
// what its game's pause left of it (its HUD profile's PAUSE_HUD, when it has one - THPS4's goal-points panel): THUG2's
// create_pause_menu has hidden the whole HUD just before (hide_all_hud_items).
export function pauseScripts(): string {
    const items = Object.entries(ITEMS)
        .map(([item, body]) => `script ${scriptOf(item)} {\n${body}}\n`)
        .join("");
    return (
        `script ${PAUSE_BUILDER} {
    ported_career_active_index
    if ! GotParam index {
        return
    }
    if StructureContains structure=(ported_careers [<index>]) pause {
        if PortedCareer_HudScript name=${PAUSE_HUD} {
            <hud_script>
        }
        items = ((ported_careers [<index>]).pause)
        if ${END_OF_RUN} {
            if StructureContains structure=(ported_careers [<index>]) end_run_pause {
                items = ((ported_careers [<index>]).end_run_pause)
            }
        }
        if StructureContains structure=(ported_careers [<index>]) practice_pause {
            if StructureContains structure=(ported_careers [<index>]) practice {
                if LevelIs ((ported_careers [<index>]).practice) {
                    items = ((ported_careers [<index>]).practice_pause)
                }
            }
        }
        ported_career_stats_reminder_item
        GetArraySize <items>
        if (<array_size> > 0) {
            i = 0
            while {
                item = (<items> [<i>])
                <item>
                i = (<i> + 1)
            } repeat <array_size>
        }
        if ${END_OF_RUN} {
            if StructureContains structure=(ported_careers [<index>]) end_run_focus_flag {
                if PortedCareer_GetFlag flag=((ported_careers [<index>]).end_run_focus_flag) {
                    return made=1 focus_data={grid_index=1}
                }
            }
        }
        return made=1
    }
}
` +
        items +
        STATS_REMINDER_ITEM +
        levelPauseScripts() +
        flowEndScripts() +
        `script ${END_COMPETITION_SCRIPT} {
    if GoalManager_IsInCompetition {
        change ${COMP_ENDING_GLOBAL}=1
        EndCompetition 1
        printf "ported career: END COMPETITION - the heat is judged, the heats not skated score 0, then the final results"
        ported_career_comp_end_heat goal_id=<goal_id>
    }
}
`
    );
}

// create_pause_menu: after its frame is made, a ported career whose game has a list builds that and finishes the menu
// (THUG2's own items - goals, restart, level select, options... - are for THUG2's modes). The one focus THUG2's
// CHANGE LEVEL asks for on coming back (highlight_change_level) is dropped: the list's first item is focused - (round
// T3CEND2, D-187) or, at the end of a run, CHANGE LEVEL while the career's end_run_focus_flag is set (the builder's
// focus_data: the item's tag_grid_x).
// (round T3TUT2) Outside a ported career and a network game, a level with its own list (LEVEL_PAUSE_BUILDER) builds it
// the same way.
const FRAME_END = /^( {4})add_music_track_text pos=\(575\.0, 320\.0\) *\n/gm;
export function addCareerPauseMenu(text: string, required = true): string {
    const at = [...text.matchAll(FRAME_END)];
    if (at.length !== 1 && !required) return text;
    if (at.length !== 1) exitWith("gamemenu_pause.qb: create_pause_menu's add_music_track_text not found once");
    const m = at[0]!;
    const end = m.index + m[0].length;
    const finish =
        `            kill_blur start=0\n            if root_window:GetSingleTag highlight_change_level {\n` +
        `                root_window:RemoveTags tags=[highlight_change_level]\n            }\n` +
        `            roundbar_menu_finish show_deck=show_deck data=<focus_data>\n            return\n`;
    const hook =
        `    if GameModeEquals is_ported_career {\n        ${PAUSE_BUILDER}\n        if GotParam made {\n` +
        finish +
        `        }\n    } else {\n        if ! InNetGame {\n            if ScriptExists ${levelPause.LEVEL_PAUSE_LIST} {\n` +
        `                ${LEVEL_PAUSE_BUILDER}\n` +
        finish.replace(/^ {12}/gm, "                ") +
        `            }\n        }\n    }\n`;
    const register = text.indexOf("\n__register_checksums__");
    const scripts = pauseScripts();
    const tail = register >= 0 ? register + 1 : text.length;
    const withHook = text.slice(0, end) + hook + text.slice(end);
    const shifted = tail + hook.length;
    // (round T3TUT3: the tools as a script of their own - extractPauseTools - for the levels' lists)
    return extractPauseTools(withHook.slice(0, shifted) + scripts + withHook.slice(shifted));
}

// A competition ended by the pause menu's END COMPETITION (a deliberate difference from THPS3's, which scored nothing for
// the heat in progress and went straight to the standings): the heat in progress is judged as END RUN judges it, every
// heat not skated scores 0, and the competition goes to its final results as after the third heat.
// `ported_career_comp_ending` (set by the item, taken here, which clears it) joins `RoundIs 3` in goal_comp_expire2's
// final branch; `EndCompetition 1` (the item) makes the engine count all three heats once the run is judged.
// THUG2's own flow never ends a competition early: unchanged there.
const EXPIRE2_FINAL = /^(script goal_comp_expire2 \{[\s\S]*?\n {4})if RoundIs 3 \{/m;
export const COMP_ENDING_GLOBAL = "ported_career_comp_ending";
export function addCompetitionEnd(text: string): string {
    if (!text.includes("script goal_comp_expire2 {")) return text; // (a file without it: nothing to change)
    if (!EXPIRE2_FINAL.test(text)) exitWith("goal_competition.qb: goal_comp_expire2's `if RoundIs 3` not found");
    return text.replace(
        EXPIRE2_FINAL,
        (_all: string, head: string) =>
            `${head}ending = 0\n    if RoundIs 3 {\n        ending = 1\n    }\n    if (${COMP_ENDING_GLOBAL} = 1) {\n        ending = 1\n        change ${COMP_ENDING_GLOBAL}=0\n    }\n    if (<ending> = 1) {`,
    );
}

// EDIT TRICKS mid-run in a career whose source menu edits there (the entry's `tricks_mid_run`): THUG2's rule for classic
// mid-run (view only) is not the career's. The one test of edit_tricks_menu_can_edit asks the career.
export const EDIT_TRICKS_QB = "scripts\\game\\menu\\edit_tricks_menu.qb";
const CAN_EDIT_MID_RUN =
    /^( {12})if ! root_window:GetSingleTag no_exit_pause_menu \{ *\n {16}tricks_editable = 0 *\n {12}\} *\n/m;
const EDITS_MID_RUN_SCRIPT = `script ported_career_edits_mid_run {
    if GameModeEquals is_ported_career {
        ported_career_active_index
        if GotParam index {
            if StructureContains structure=(ported_careers [<index>]) tricks_mid_run {
                return edits=1
            }
        }
    }
    return edits=0
}
`;
export function addEditTricksMidRun(text: string, required = true): string {
    const at = CAN_EDIT_MID_RUN.exec(text);
    if (at === null)
        return required ? exitWith("edit_tricks_menu.qb: edit_tricks_menu_can_edit's classic test not found") : text;
    const i = at[1]!;
    const replaced =
        `${i}if ! root_window:GetSingleTag no_exit_pause_menu {\n${i}    ported_career_edits_mid_run\n` +
        `${i}    if (<edits> = 0) {\n${i}        tricks_editable = 0\n${i}    }\n${i}}\n`;
    const out = text.replace(CAN_EDIT_MID_RUN, () => replaced);
    const register = out.indexOf("\n__register_checksums__");
    const end = register >= 0 ? register + 1 : out.length;
    return out.slice(0, end) + EDITS_MID_RUN_SCRIPT + out.slice(end);
}
