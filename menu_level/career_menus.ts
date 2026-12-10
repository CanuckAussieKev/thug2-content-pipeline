// NOT ORIGINAL - YOUR OPTIONS, one menu for every career mode, each career-specific item the active career's own (round
// CAREERMENU). THUG2's story and classic, and every ported career (THPS3's, THPS4's; THUG1's once it is ported) pause
// into the same YOUR OPTIONS (gamemenu.qb create_your_options_menu): EDIT TRICKS, CREATE-A-TRICK, EDIT APPEARANCE,
// VIEW GAPS and the restarts are the skater's / the level's and stay as they are. What reads a career's own data asks
// the game which career that is - the script condition Career_Has (src/game/skate/ported_career.h), by the game mode's
// flags, not by game:
//   - GAME PROGRESS (game_progress_menu_create): THUG2's story / classic its own screen (THUG2's story points, classic
//     goals, completion and gaps); a ported career its own progress - its levels open or locked, goals won of each, its
//     points and stat points - on the new front end's progress screen (ported_progress_root: the game's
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

// The ported career's progress screen: the root the new front end draws as the career's progress (its pad handlers
// back to YOUR OPTIONS - the screen has nothing to choose).
export const PROGRESS_SCRIPTS = `script ported_career_progress_menu_create {
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    GoalManager_HidePoints
    GoalManager_HideGoalPoints
    SetScreenElementLock id=root_window off
    CreateScreenElement {
        type=ContainerElement
        parent=root_window
        id=ported_progress_root
        not_focusable
    }
    SetScreenElementProps {
        id=ported_progress_root
        event_handlers=[
            {pad_back ported_career_progress_menu_exit}
            {pad_choose ported_career_progress_menu_exit}
        ]
        replace_handlers
    }
    FireEvent type=focus target=ported_progress_root
}
script ported_career_progress_menu_exit {
    if ObjectExists id=ported_progress_root {
        DestroyScreenElement id=ported_progress_root
    }
    generic_menu_pad_back_sound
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
