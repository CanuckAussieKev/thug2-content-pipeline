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
// saves itself at every change, there is no memory card to save to; THPS3's CHEATS: its cheat unlocks are another
// system than THUG2's; THPS4's INSTANT REPLAY: THUG2 has no replay viewer). Neversoft's debug items of those menus
// (Skip to Restart, the debug menu: `if ! CD`) are tools and no career offers tools - only the one debug item that is
// the career's own (RESET LEVEL GOALS) is made, under the same `! CD` test.
// YOUR OPTIONS is the one item of ours in the lists (`your_options`): the shared hub with the career's progress, stats,
// gaps and restarts, which neither source menu has a place for.

import { exitWith } from "thug2-level-converter-core/lib/cli.ts";

export const PAUSE_BUILDER = "ported_career_pause_menu";
export const END_COMPETITION_SCRIPT = "ported_career_comp_end_competition";

// An item: its script's body (the menu item(s) it adds, under the tests its source game made).
const COMPETITION_LEVEL = "(ported_career_level_competition = 1)";
const END_OF_RUN = "root_window:GetSingleTag no_exit_pause_menu";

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
    your_options: `    add_roundbar_menu_item text="YOUR OPTIONS" id=menu_your_options pad_choose_script=create_your_options_menu
`,
    // THPS3's End Run (the run in progress; at its end the menu has Quit)
    end_run: `    if ! ${END_OF_RUN} {
        add_roundbar_menu_item text="END RUN" id=menu_classic_endrun pad_choose_script=classic_mode_choose_end_run
    }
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
    quit: `    add_roundbar_menu_item text="QUIT" id=menu_skateshop pad_choose_script=generic_menu_pad_choose pad_choose_params={callback=menu_confirm_quit}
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
};

// Items a source game's menu has that THUG2 has no system for: not made (see the header).
export const PAUSE_MISSING: Readonly<Record<string, string>> = {
    save_game: "the career saves itself at every change; there is no memory card",
    cheats: "THPS3's cheat unlocks are not THUG2's cheat system",
    instant_replay: "THUG2 has no instant replay viewer",
};

export interface PauseLists {
    // the menu mid-run
    pause: readonly string[];
    // the menu at the end of a run, where the game has one (classic flow: THPS3's Refresh_EndofRunMenu)
    end_run?: readonly string[];
    // the game's EDIT TRICKS item, when it has one in the menu mid-run, edits there (THPS3's AddLine "Edit Tricks" is the
    // trick editor, whatever the run): THUG2's classic mode only views the tricks mid-run (edit_tricks_menu_can_edit)
    edit_tricks_mid_run?: boolean;
}

// THPS3 (game.qb): RefreshGameMenu - Continue, Retry, Edit Tricks, View Goals List and Reset Level Goals (a career level
// that is not a competition), Sound Options, Cheats (once unlocked), End Run, End Competition (a competition level);
// Refresh_EndofRunMenu - Retry (Restart Comp in a competition level), View Goal Movies, Change Level, Edit Stats, Edit
// Tricks, Save Game, Cheats, Quit. (The replay item and the split-screen Game options are never there for the career.)
// THPS4 (gamemenu.qb create_pause_menu, career mode): Continue, End Current Run / Retry Last Goal / End Current Goal,
// View Goals, Change Level, Save Game, Instant Replay, Options, View Gaps (its Set / Goto Custom Restart are in YOUR OPTIONS).
export const PAUSE_LISTS: Readonly<Record<string, PauseLists>> = {
    THPS3: {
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
            "quit",
        ],
    },
    THPS4: {
        pause: [
            "continue",
            "career_goal_items",
            "view_goals",
            "change_level",
            "save_game",
            "instant_replay",
            "options",
            "view_gaps",
            "your_options",
            "quit",
        ],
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
    const edits = lists.edit_tricks_mid_run ? " tricks_mid_run=1" : "";
    return ` pause=[${pauseArray(lists.pause)}]${end}${edits}`;
}

// The scripts: the builder, every item, End Competition.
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
        items = ((ported_careers [<index>]).pause)
        if ${END_OF_RUN} {
            if StructureContains structure=(ported_careers [<index>]) end_run_pause {
                items = ((ported_careers [<index>]).end_run_pause)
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
}
` +
        items +
        `script ${END_COMPETITION_SCRIPT} {
    if GoalManager_IsInCompetition {
        printf "ported career: END COMPETITION - the heat in progress scores nothing, then the final results"
        EndCompetition
        ported_career_comp_end_heat goal_id=<goal_id>
    }
}
`
    );
}

// create_pause_menu: after its frame is made, a ported career whose game has a list builds that and finishes the menu
// (THUG2's own items - goals, restart, level select, options... - are for THUG2's modes). The one focus THUG2's
// CHANGE LEVEL asks for on coming back (highlight_change_level) is dropped: the list's first item is focused.
const FRAME_END = /^( {4})add_music_track_text pos=\(575\.0, 320\.0\) *\n/gm;
export function addCareerPauseMenu(text: string, required = true): string {
    const at = [...text.matchAll(FRAME_END)];
    if (at.length !== 1 && !required) return text;
    if (at.length !== 1) exitWith("gamemenu_pause.qb: create_pause_menu's add_music_track_text not found once");
    const m = at[0]!;
    const end = m.index + m[0].length;
    const hook =
        `    if GameModeEquals is_ported_career {\n        ${PAUSE_BUILDER}\n        if GotParam made {\n` +
        `            kill_blur start=0\n            if root_window:GetSingleTag highlight_change_level {\n` +
        `                root_window:RemoveTags tags=[highlight_change_level]\n            }\n` +
        `            roundbar_menu_finish show_deck=show_deck\n            return\n        }\n    }\n`;
    const register = text.indexOf("\n__register_checksums__");
    const scripts = pauseScripts();
    const tail = register >= 0 ? register + 1 : text.length;
    const withHook = text.slice(0, end) + hook + text.slice(end);
    const shifted = tail + hook.length;
    return withHook.slice(0, shifted) + scripts + withHook.slice(shifted);
}

// A competition ended by the pause menu's END COMPETITION goes to its final results with the heats finished so far, the
// heat in progress not scored - as THPS3's: EndCompetition, the run ends, EndCompetitionRun adds nothing (the engine's
// ended competition ignores the score), then the standings (leader_screen_gameflow; no judges' screen). THUG2's
// goal_comp_expire2 only knows the third heat as the last: `CompetitionEnded` joins `RoundIs 3` there, and the judges'
// screens, which the leaderboard waits for (goal_comp_scores_done), are skipped by firing that event.
// THUG2's own flow never ends a competition early (CompetitionEnded is false till the goal deactivates): unchanged there.
// The screen the leaderboard is drawn on: the judges' script (goal_comp_show_run_scores, spawned as a heat is judged) makes
// comp_root_anchor and the "press to continue" box, and the leaderboard script returns without them.
const ENDED_SCREEN = `            SetScreenElementLock id=root_window off
            CreateScreenElement type=ContainerElement parent=root_window id=comp_root_anchor dims=(640.0, 480.0) pos=(340.0, 250.0)
            create_speech_box text="Press \\m0 to continue" pos=(320.0, 400.0) pad_choose_script=goal_comp_continue
`;
const EXPIRE2_FINAL = /^(script goal_comp_expire2 \{[\s\S]*?\n {4})if RoundIs 3 \{\n( {8}EndCompetitionRun *\n)/m;
export function addCompetitionEnd(text: string): string {
    if (!text.includes("script goal_comp_expire2 {")) return text; // (a file without it: nothing to change)
    if (!EXPIRE2_FINAL.test(text)) exitWith("goal_competition.qb: goal_comp_expire2's `if RoundIs 3` not found");
    return text.replace(
        EXPIRE2_FINAL,
        (_all: string, head: string, run: string) =>
            `${head}ending = 0\n    if RoundIs 3 {\n        ending = 1\n    }\n    if CompetitionEnded {\n        ending = 1\n    }\n` +
            `    if (<ending> = 1) {\n        if CompetitionEnded {\n${ENDED_SCREEN}        }\n${run}        if CompetitionEnded {\n` +
            `            wait 1 gameframe\n            FireEvent type=goal_comp_scores_done\n        }\n`,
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
