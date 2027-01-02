// NOT ORIGINAL - ported_careers.ts: the careers' overlay edits, and none without a career.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { type HudProfile, PAUSE_HUD } from "./ported_career_hud.ts";
import {
    addCareerPauseExitMusic,
    addCareerPauseItems,
    addCareerScreenReturns,
    addCasSkaterIdle,
    addCasStatsReturn,
    addDeckLock,
    addFrontEndHudGate,
    addHud,
    addShopSkaterScripts,
    addSkaterSelectLoad,
    addToClassicMenu,
    addToCompetition,
    addToFrontEnd,
    addToGameModes,
    addToGapMenu,
    addToGoalUtilities,
    addToLevelSelect,
    addToLevels,
    addToPanelStuff,
    addToTimedScoreRun,
    type Career,
    careerFrontEndLoads,
    careersGlobal,
    casFilesText,
    DECK_LOCKED_TEXT,
    DECK_REFUSED_SCRIPT,
    FRAMEWORK_SOURCE_SCRIPTS,
    FRONT_END_LEVEL_SCRIPTS,
    foreignBindings,
    gapMenuChanged,
    goalUtilitiesChanged,
    levelEntryText,
    levelLoadHandsOverFlow,
    mainMenuQuitReturn,
    PAUSE_EXIT_MUSIC_SCRIPT,
    perSkaterNs,
    REPLAY_SCRIPTS,
    SOURCE_NAMES_FILE,
    saveImportText,
    shopGlobalScripts,
    sourceNamesText,
    storyCasNextScript,
    storyEntryText,
    streamPacksBeside,
    unlockText,
    withFrontEndMenus,
    withLevelFlowKept,
    withStoryGoalManager,
    writeSourceNames,
} from "./ported_careers.ts";

const CAREER: Career = {
    format: 1,
    id: "thps4",
    title: "THPS4 CAREER",
    game: "THPS4",
    points: { kind: "goal_points", per_goal: 1 },
    levels: [
        {
            level: "sch",
            load_script: "Load_sch",
            title: "College",
            goals_script: "sch_career_goals",
            goals: ["sch_goal_highscore"],
            unlock: { kind: "start" },
            career_qb: "levels\\sch\\sch_career.qb",
            career_nodes: "sch_career_nodes",
        },
        {
            level: "sf2",
            load_script: "Load_sf2",
            title: "San Francisco",
            goals_script: "sf2_career_goals",
            goals: [],
            unlock: { kind: "points", points: 8 },
        },
    ],
    left_out: [],
};

const LEVELS = `script load_level {
    do_unload_unloadable 
    if gotparam qb {
        preselect_random_parts <...>
    }
    if gotparam goals_script {
        <goals_script>
    }
    if GameModeEquals is_classic {
        if ! (<load_script> = Load_Mainmenu) {
            AddGoal_TimedScorerun 
        } 
    } 
}
__register_checksums__ a b
`;

// (as NeverScript writes it: a space after each line's last token)
const GAME_MODES = [
    "mode_info = [",
    '    {name="Free Skate" ',
    "        checksum=freeskate ",
    '        definition="mode_freeskate" ',
    "    } ",
    "] ",
    "mode_career = {",
    "    name=career ",
    "    is_career=1 ",
    "    is_classic=0 ",
    "} ",
    "mode_classic = {",
    "    name=classic ",
    "    default_time_limit=120 ",
    "    is_career=0 ",
    "    is_classic=1 ",
    "} ",
    "__register_checksums__ a",
    "",
].join("\n");

const CLASSIC = `script classic_mode_view_goals {
    CheckNeedCompletionMessages 
} 
script classic_mode_end_run {
    change classic_mode_in_end_run_sequence=1 
} 
script classic_mode_play_intro_cams {
    GoalManager_ActivateAllGoals 
    change ParseNodeArrayIgnoreGaps=0 
    if (classic_mode_skip_intro = 1) {
        return 
    } 
} 
script classic_mode_menu_add_pause_options {
    add_roundbar_menu_item text="RETRY LEVEL" id=menu_classic_retry pad_choose_script=classic_mode_retry 
    if root_window:GetSingleTag no_exit_pause_menu {
        add_roundbar_menu_item text="VIEW GOAL CAMERAS" id=menu_classic_goals pad_choose_script=classic_mode_view_goal_cameras 
    } 
    add_roundbar_menu_item text="VIEW GOALS" id=menu_classic_goals_list pad_choose_script=classic_mode_view_goals 
} 
script classic_mode_retry {
    change classic_mode_skip_intro=1 
    change ParseNodeArrayIgnoreGaps=1 
    retry 
}
script classic_mode_choose_end_run {
    GoalManager_ExpireGoal name=<classic_ghost_timed_run_goal> 
}
script classic_mode_do_high_scores {
    UpdateRecords 
}
script gamemode_end_run_maybe_save {
    if ScreenElementExists id=current_menu_anchor {
    } 
}
script classic_mode_view_goal_cameras {
    classic_mode_process_intro_cameras 
}
script PlayClassicIntroCameras {
        while {
            if (((<GoalList> [<index>]).show) = 1) {
                skip_me = 0 
            } 
            if (<skip_me> = 0) {
                spawnscript display_classic_goal_intro_panel params={goal_name=((<GoalList> [<index>]).view_goals_text) 
                } 
                while {
                    if classic_intro_root:GetSingleTag pressed_x {
                        break 
                    } 
                    if SkaterCamAnimFinished {
                        break 
                    } 
                    wait 1 gameframes 
                } 
            } 
            <index> = (<index> + 1) 
        } <array_size> 
}
script CheckClassicAdvancementStatus {
    if ! GameModeEquals is_classic {
        return
    }
}
script classic_mode_process_intro_cameras {show_beaten = 0 
    while {
        RemoveParameter view_goals_cameras 
        GoalManager_GetGoalParams name=((<GoalList> [<index>]).goalId) 
        show = 0 
        timer = 180 
        style = classic_goal_intro_style 
        SetArrayElement ArrayName=GoalList index=<index> newvalue={(<GoalList> [<index>]) 
            timer=<timer> 
            style=<style> 
        } 
    } repeat <array_size> 
} 
`;

const FRONT_END = `script newfe_career_menu {
    add_roundbar_menu_item text="EXTRAS" id=menu_newfe_extras not_focusable
    add_roundbar_menu_item text="THUG STORY" id=menu_newfe_thugstory not_focusable
}
`;

test("no career: the files as they are", () => {
    assert.equal(addToLevels(LEVELS, []), LEVELS);
    assert.equal(addToGameModes(GAME_MODES, []), GAME_MODES);
    assert.equal(addToFrontEnd(FRONT_END, []), FRONT_END);
    assert.equal(addToClassicMenu(CLASSIC, []), CLASSIC);
});

test("Levels: the career .qb before preselect_random_parts, the goals dispatch before goals_script, the careers", () => {
    const text = addToLevels(LEVELS, [CAREER]);
    // (round RESUMELIVE) the clips every level loads let go of for the load in a network game only
    assert.match(text, /script load_level \{\n {4}if InNetGame \{\n {8}do_unload_unloadable\n {4}\}\n/);
    assert.ok(text.indexOf("ported_career_level_qb load_script") < text.indexOf("preselect_random_parts"));
    assert.ok(text.indexOf("ported_career_level_goals load_script") < text.indexOf("if gotparam goals_script"));
    // (round T3SHOP: the career's front end down at each load, up again in its front-end level - no timed run there)
    assert.ok(
        text.indexOf("change ported_career_front_end_up=0") < text.indexOf("ported_career_level_goals load_script"),
    );
    assert.match(text, /\n {12}if \(ported_career_front_end_up = 0\) \{\n {16}AddGoal_TimedScorerun\n {12}\}\n/);
    assert.ok(text.indexOf("ported_careers = [") < text.indexOf("__register_checksums__"));
    assert.match(text, /script ported_career_goal_won \{/);
    // (the career's level list is global: the pause menus open it in a level - C3FIX)
    assert.match(text, /script newfe_ported_career_menu \{/);
    assert.match(text, /script ported_career_change_level_menu \{/);
    // (round T3SEL: the skater select's Back global too - the select opens in the career's front-end level and in a
    // level's pause, where the front end's scripts aren't loaded)
    assert.match(text, /script ported_career_select_back \{/);
    assert.doesNotMatch(addToFrontEnd(FRONT_END, [CAREER]), /script ported_career_select_back \{/);
    const global = careersGlobal([CAREER]);
    // (round CAREERMOVES: no moves without addMoves - the game's own physics and trick set decide them, career_moves.ts)
    assert.match(
        global,
        /\{career=thps4 title="THPS4 CAREER" per_goal=1 mode=portedcareer pause_resumes_music=1 pictures="thps4" levels=\[/,
    );
    assert.ok(
        global.includes(
            'unlock=start goals=[sch_goal_highscore] career_qb="levels\\sch\\sch_career.qb" career_nodes=sch_career_nodes}',
        ),
    );
    assert.match(global, /flag=ported_career_open_sf2 unlock=points points=8 goals=\[\]/);
    // (round BATCH8: its game's movie name space - the engine plays only data\movies\bik\thps4_<name>.bik for it)
    assert.match(global, /\] pause_skater=0 movies="thps4" skin="thps4"\}/);
});

test("a career's skater profile defaults: its entry's skater_profile, the skater chosen and key bindings (CAREERPROFILE)", () => {
    const global = careersGlobal([
        {
            ...CAREER,
            skater_profile: {
                skater: "hawk",
                trick_mapping: { Air_SquareU: "Trick_Kickflip", Air_CircleD: "Trick_Indy" },
                specials: [{ trickslot: "SpAir_U_D_Circle", trickname: "Trick_McTwist" }],
                skaters: {
                    burnquist: { specials: [{ trickslot: "SpAir_R_D_Circle", trickname: "Trick_OneFootSmith" }] },
                },
            },
        },
    ]);
    assert.ok(
        global.includes(
            "skater_profile={skater=hawk trick_mapping={Air_SquareU=Trick_Kickflip Air_CircleD=Trick_Indy} " +
                "specials=[{trickslot=SpAir_U_D_Circle trickname=Trick_McTwist}] " +
                "skaters={burnquist={specials=[{trickslot=SpAir_R_D_Circle trickname=Trick_OneFootSmith}]}}}",
        ),
    );
    // (none: nothing written - the game's new skaters as they are)
    assert.ok(!careersGlobal([CAREER]).includes("skater_profile"));
});

test("a career's default bindings must all name its trick set's tricks (SPECIALS)", () => {
    const fields = new Map<number, unknown>(
        ["Trick_Kickflip", "Trick_McTwist", "Trick_BarrelRoll"].map((n) => [qb.checksum(n), {}]),
    );
    const profile = {
        trick_mapping: { Air_SquareL: "Trick_Kickflip", Air_CircleD: "Trick_DoubleFistin" },
        specials: [
            { trickslot: "SpAir_R_D_Circle", trickname: "Trick_McTwist" },
            { trickslot: "Unassigned", trickname: "Unassigned" },
        ],
        skaters: { hawk: { specials: [{ trickslot: "SpAir_D_L_Circle", trickname: "Trick_BeaverBlast" }] } },
    };
    assert.deepEqual(foreignBindings(profile, fields), [
        "skater_profile Air_CircleD -> Trick_DoubleFistin",
        "skater_profile.skaters.hawk SpAir_D_L_Circle -> Trick_BeaverBlast",
    ]);
    assert.deepEqual(
        foreignBindings({ specials: [{ trickslot: "SpAir_D_L_Square", trickname: "Trick_BarrelRoll" }] }, fields),
        [],
    );
});

test("goal tiers: the career's entry carries them in order, with what opens them; the won goal's points spendable or only counted (rounds PROGOALS, PERSKATER)", () => {
    const tiers = [
        {
            flag: "pro_specific_challenge",
            title: "PRO GOALS",
            spendable: true,
            open_flag: "PRO_CHALLENGES_UNLOCKED",
            skater_param: "pro_challenge_pro_name",
            skater_names: "thps4_goal_pro_last_name_checksums",
        },
        { flag: "pro_goal", title: "MASTER GOALS", spendable: false, open_flag: "TURNED_PRO" },
    ];
    const global = careersGlobal([{ ...CAREER, goal_tiers: tiers }]);
    assert.ok(
        global.includes(
            'goal_tiers=[{flag=pro_specific_challenge title="PRO GOALS" spendable=1 open_flag=PRO_CHALLENGES_UNLOCKED skater_param=pro_challenge_pro_name skater_names=thps4_goal_pro_last_name_checksums} {flag=pro_goal title="MASTER GOALS" spendable=0 open_flag=TURNED_PRO}]',
        ),
    );
    // (none: nothing written)
    assert.ok(!careersGlobal([CAREER]).includes("goal_tiers"));
    const text = addToLevels(LEVELS, [CAREER]);
    assert.match(text, /if \(<spendable> = 1\) \{\s+while \{\s+GoalManager_AddGoalPoint/);
    assert.match(text, /PortedCareer_CountWonGoal/);
    // (round PERSKATER: the source game's own scripts announce a tier opened - no message of the career's own)
    assert.doesNotMatch(text, /ported_career_goal_tier_opened/);
});

test("per_skater: what a career keeps per skater, in its entry (round PERSKATER)", () => {
    const per = {
        progress: true,
        stats: true,
        points_to_all: false,
        shared_flags: ["SKATER_UNLOCKED_WOLVERINE", "CHEAT_UNLOCKED_1"],
        start: { hawk: { air: 7, switch: 5, points_available: 0 } },
    };
    assert.equal(
        perSkaterNs(per),
        "per_skater={progress=1 stats=1 points_to_all=0 shared_flags=[SKATER_UNLOCKED_WOLVERINE CHEAT_UNLOCKED_1] start={hawk={air=7 `switch`=5 points_available=0}}}",
    );
    assert.ok(careersGlobal([{ ...CAREER, per_skater: per }]).includes("per_skater={progress=1"));
    assert.ok(!careersGlobal([CAREER]).includes("per_skater"));
    assert.equal(
        perSkaterNs({ progress: false, stats: true, points_to_all: true }),
        "per_skater={progress=0 stats=1 points_to_all=1}",
    );
});

test("unlock rules as the scripts read them (CAREER3's R1), points none and classic's flow", () => {
    assert.equal(
        unlockText({ kind: "goals", goals: 5, from: ["sub", "rio"] }),
        'unlock=goals goals_needed=5 from=["sub" "rio"]',
    );
    assert.equal(
        unlockText({
            kind: "all",
            of: [
                { kind: "goals", goals: 10, from: ["sub"] },
                { kind: "goals", goals: 1, from: ["rio"] },
            ],
        }),
        'unlock=all parts=[{unlock=goals goals_needed=10 from=["sub"]} {unlock=goals goals_needed=1 from=["rio"]}]',
    );
    const global = careersGlobal([{ ...CAREER, flow: "classic", points: { kind: "none" } }]);
    assert.match(global, /per_goal=0 mode=portedclassic /);
});

test("levels_open: THPS4's PreReq_flags as a part of an all rule with the points price (CAREER4c)", () => {
    // (THPS4 gamemenu.qb level_select_menu_level_info: Kona costs 8 points once SF and Alcatraz are open)
    assert.equal(
        unlockText({
            kind: "all",
            of: [
                { kind: "levels_open", levels: ["sf2", "alc"] },
                { kind: "points", points: 8 },
            ],
        }),
        'unlock=all parts=[{unlock=levels_open open_levels=["sf2" "alc"]} {unlock=points points=8}]',
    );
    // the menu prices an all rule by its points part once its other parts hold; a goal win never opens one with a price
    const levels = addToLevels(LEVELS, [CAREER]);
    assert.match(levels, /script ported_career_price \{/);
    assert.match(levels, /script ported_career_levels_open \{/);
    assert.match(levels, /ported_career_price <\.\.\.>\n {4}if \(<price> > 0\) \{/);
});

test("classic's advancement returns at once in a ported career (R3)", () => {
    const text = addToClassicMenu(CLASSIC, [CAREER]);
    assert.ok(
        text.includes(
            "script CheckClassicAdvancementStatus {\n    if GameModeEquals is_ported_career {\n        return\n    }\n",
        ),
    );
});

test("a level with its own run runs it in place of classic's intro and end-of-run cameras (REACH-T3GOALS, D-146)", () => {
    const text = addToClassicMenu(CLASSIC, [CAREER]);
    assert.ok(
        text.includes(
            "    change ParseNodeArrayIgnoreGaps=0 \n    if GameModeEquals is_ported_career {\n" +
                "        if ! (ported_career_level_run = none) {\n            change classic_mode_skip_intro=0\n" +
                "            ported_career_own_run_start\n            return\n        }\n    }\n" +
                "    if (classic_mode_skip_intro = 1) {",
        ),
    );
    assert.ok(
        text.includes(
            "script classic_mode_end_run {\n    if GameModeEquals is_ported_career {\n" +
                "        if ! (ported_career_level_end_run = none) {\n            SpawnScript ported_career_own_end_run\n" +
                "            return\n        }\n    }\n    change classic_mode_in_end_run_sequence=1 \n",
        ),
    );
    // (round REACH-T3GOALS2: the pause menu closed when the run was ended from it; after its end-of-run script, the run recorded and the end-of-run menus - not classic's goals
    // screen too: THPS3's EndGame lists the goals itself)
    const levels = addToLevels(LEVELS, [CAREER]);
    const own = levels.slice(levels.indexOf("script ported_career_own_end_run {"));
    assert.match(
        own,
        // (round T3CEND: then the run ends through the game flow - EndRun; THPS3's GameFlow_End runs the end-of-run
        // script, the records, statistics, stats, save and the end-of-run list)
        /^script ported_career_own_end_run \{\n {4}if ScreenElementExists id=current_menu_anchor \{\n {8}exit_pause_menu dont_restore_start_key_binding\n {4}\}\n[^}]*\n {4}EndRun\n\}/,
    );
    assert.ok(!own.slice(0, own.indexOf("\n}\n")).includes("classic_mode_do_high_scores"));
    assert.ok(!own.slice(0, own.indexOf("\n}\n")).includes("classic_mode_view_goals"));
    // (round T3INTRO3: the start-of-run script when THPS3's ShouldRunIntroScript says - once per level-changing load -,
    // not a global the load and every run's end set)
    // (round TWINTH23: spawned only then - else the run's own script and the clock in the run's first frame)
    assert.match(
        levels,
        /^script ported_career_own_run_start \{\n {4}GoalManager_PauseAllGoals\n {4}if ShouldRunIntroScript \{\n {8}SpawnScript ported_career_own_run_start_spawned\n {4}\} else \{\n {8}ported_career_own_run\n {4}\}\n\}/m,
    );
    assert.match(
        levels,
        /^script ported_career_own_run_start_spawned \{\n(?:(?!\n\}\n)[\s\S])*\n {4}ported_career_own_run\n\}/m,
    );
    assert.ok(!levels.includes("ported_career_start_run_due"));
    // (the level entry names its three scripts)
    const entry = levelEntryText(CAREER, {
        ...CAREER.levels[0]!,
        start_run_script: "StartRunScript",
        run_script: "thps3_career_run_start",
        end_run_script: "EndRunScript",
    });
    assert.match(
        entry,
        / start_run_script=StartRunScript run_script=thps3_career_run_start end_run_script=EndRunScript/,
    );
});

test("END RUN in a competition heat ends the heat, judged like the clock's end (C3ENDRUN)", () => {
    const text = addToClassicMenu(CLASSIC, [CAREER]);
    assert.ok(
        text.includes(
            "script classic_mode_choose_end_run {\n    if GameModeEquals is_ported_career {\n        if GoalManager_IsInCompetition {\n" +
                "            ported_career_comp_end_heat goal_id=<goal_id>\n            return\n        }\n    }\n",
        ),
    );
});

test("classic's retry activates a ported career's start goal again (R4b)", () => {
    // (classic_mode_menu.qb classic_mode_retry, as the game's file decompiles: statements end with a space)
    const text = addToClassicMenu(CLASSIC, [CAREER]);
    assert.ok(
        text.includes(
            "    if GameModeEquals is_ported_career {\n        ported_career_retry\n    }\n" +
                "    change ParseNodeArrayIgnoreGaps=1 \n    retry \n",
        ),
    );
    assert.ok(
        text.includes(
            "script classic_mode_do_high_scores {\n    if GameModeEquals is_ported_career {\n" +
                "        ported_career_end_run_stats\n        return\n    }\n    UpdateRecords \n",
        ),
    );
    const levels = addToLevels(LEVELS, [CAREER]);
    assert.match(levels, /\nported_career_level_start_goal = none\n/);
    assert.match(levels, /change ported_career_level_start_goal=\(<level_info>\.start_goal\)/);
    assert.match(levels, /script ported_career_retry \{/);
});

test("game modes: the entries, mode_portedcareer from mode_career, mode_portedclassic from mode_classic", () => {
    const text = addToGameModes(GAME_MODES, [CAREER]);
    assert.match(text, /mode_info = \[\n {4}\{name="Ported Career" \n {8}checksum=portedcareer /);
    assert.match(text, /\{name="Ported Classic" \n {8}checksum=portedclassic /);
    assert.match(
        text,
        /mode_portedcareer = \{\n {4}name=portedcareer \n {4}is_career=0 \n {4}is_ported_career=1 \n {4}is_classic=0 \n\} /,
    );
    assert.match(
        text,
        /mode_portedclassic = \{\n {4}name=portedclassic \n {4}default_time_limit=120 \n {4}is_career=0 \n {4}is_ported_career=1 \n {4}is_classic=1 \n\} /,
    );
    assert.match(text, /mode_career = \{\n {4}name=career \n {4}is_career=1 /);
});

test("front end: the careers after the EXTRAS divider, in the source games' release order", () => {
    const early = { ...CAREER, id: "thps3", title: "THPS3 CAREER", game: "THPS3" };
    const text = addToFrontEnd(FRONT_END, [CAREER, early]);
    const at = (s: string) => text.indexOf(s);
    assert.ok(at("menu_newfe_extras") < at("menu_newfe_career_thps3"));
    assert.ok(at("menu_newfe_career_thps3") < at("menu_newfe_career_thps4"));
    assert.ok(at("menu_newfe_career_thps4") < at("menu_newfe_thugstory"));
    assert.throws(() => addToFrontEnd(FRONT_END, [{ ...CAREER, game: "NOPE" }]));
    assert.doesNotMatch(text, /script newfe_ported_career_menu \{/);
});

// (round CAREERRESET) a career with progress saved: NEW CAREER (THUG2's warning first) / RESUME CAREER; none: it begins.
test("front end: a saved career offers RESUME CAREER and NEW CAREER, NEW after a warning", () => {
    const text = addToFrontEnd(FRONT_END, [CAREER]);
    assert.match(
        text,
        /script newfe_ported_career_open \{\n {4}if PortedCareer_HasSave career=<career> \{\n {8}newfe_ported_career_start_menu career=<career>\n {8}return\n {4}\}\n[\s\S]*\n {4}newfe_ported_career_begin career=<career>\n\}/,
    );
    assert.match(text, /script newfe_ported_career_begin \{\n(?: {4}.*\n)*? {4}PortedCareer_Begin career=<career>/);
    assert.match(
        text,
        /text="RESUME CAREER" [^\n]*pad_choose_script=newfe_ported_career_begin pad_choose_params=\{career=<career>\}/,
    );
    assert.match(
        text,
        /if PortedCareer_HasSave career=<career> \{\n {8}add_roundbar_menu_item text="RESUME CAREER" [^\n]*\n {8}add_roundbar_menu_item text="NEW CAREER" [^\n]*pad_choose_script=newfe_ported_career_new_warning /,
    );
    // (the user, 2026-12-17) RESUME CAREER listed first, with the focus
    assert.ok(text.indexOf('text="RESUME CAREER"') < text.indexOf('text="NEW CAREER"'));
    assert.match(text, /roundbar_menu_finish build_pause_parts=0 data=\{child_id=menu_newfe_resume_career\}/);
    const warning = text.slice(text.indexOf("script newfe_ported_career_new_warning {"));
    assert.match(warning, /"Warning !\\\\nAll progress in your current %m will be lost\.\\\\nContinue \?"/);
    assert.match(warning, /pad_choose_script=newfe_ported_career_new pad_choose_params=\{career=<career>\}/);
    const fresh = text.slice(text.indexOf("script newfe_ported_career_new {"));
    assert.ok(
        fresh.indexOf("PortedCareer_Reset career=<career>") <
            fresh.indexOf("newfe_ported_career_begin career=<career>"),
    );
});

test("the level list and unlock rules count goals ever won (CAREERRESET): a reset never closes a level", () => {
    const text = addToLevels(LEVELS, [CAREER]);
    assert.doesNotMatch(text, /GoalManager_HasWonGoal/);
    assert.equal(text.split("if PortedCareer_GoalEverWon name=(<goals> [<g>]) {").length - 1, 1); // (the level list's counts moved to the front end: round CAREERLAYOUT)
});

test("the classic intro shows a goal without a camera for its timer (R9)", () => {
    // (classic_mode_menu.qb PlayClassicIntroCameras' wait loop, as the game's file decompiles)
    const text = addToClassicMenu(CLASSIC, [CAREER]);
    assert.ok(
        text.includes(
            "                    if StructureContains structure=(<GoalList> [<index>]) view_goals_cameras {\n" +
                "                        if SkaterCamAnimFinished {\n                            break\n" +
                "                        }\n                    }\n                    wait 1 gameframes \n",
        ),
    );
    assert.equal(addToClassicMenu(CLASSIC, []), CLASSIC);
});

test("the classic intro shows a goal for its own view_goals_frames when it has them (SUBHOUSES)", () => {
    const text = addToClassicMenu(CLASSIC, [CAREER]);
    assert.ok(
        text.includes(
            "        RemoveParameter view_goals_frames\n        GoalManager_GetGoalParams name=((<GoalList> [<index>]).goalId) \n",
        ),
    );
    assert.ok(
        text.includes(
            "        timer = 180 \n        if GotParam view_goals_frames {\n            timer = <view_goals_frames>\n        }\n",
        ),
    );
});

test("the timed score run's expiry ends a ported classic run as classic's (C3RUN)", () => {
    // (goal_timed_score_run.qb goal_timed_score_run_expire, as the game's file decompiles: statements end with a space)
    const expire =
        "script goal_timed_score_run_expire {\n    GetGameMode \n    switch <GameMode>\n        case classic {\n" +
        "            classic_mode_end_run \n        }\n        case career {\n            UpdateRecords \n        }\n" +
        "    endswitch    \n    GoalManager_DeactivateGoal name=<goal_id> \n} \n";
    assert.equal(addToTimedScoreRun(expire, []), expire);
    const text = addToTimedScoreRun(expire, [CAREER]);
    assert.ok(
        text.includes(
            "    switch <GameMode>\n        case portedclassic {\n            classic_mode_end_run\n        }\n" +
                "        case classic {\n            classic_mode_end_run \n        }\n",
        ),
    );
});

const COMPETITION_TEXT =
    "script goal_comp_show_results {\n    if PlaceIs 1 {\n        GoalManager_WinGoal name=<goal_id> \n    } \n} \n" +
    "script goal_comp_show_run_scores {\n    PauseSkaters \n" +
    '    create_speech_box text="Press \\\\m0 to continue" pos=(320.0, 400.0) pad_choose_script=goal_comp_skip_scores pad_choose_params={scores=<scores>} \n' +
    "    WaitForEvent type=goal_comp_scores_done \n} \n" +
    "script goal_comp_animate_scores {\n    DoMorph time=0 scale=1.0 alpha=0 pos=(305.0, 0.0) \n} \n" +
    "script goal_comp_add_leader_board {\n    WaitForEvent type=goal_comp_scores_done \n" +
    "    SpawnScript TemporarilyDisableInput params={time=1500} \n    wait 20 frame \n} \n" +
    "script goal_comp_animate_leaderboard {\n    wait 20 frame \n    PlaySound BailSlap01 \n} \n" +
    // (goal_comp_activate / _expire2 / _deactivate, cut to the lines the competition's steps go by - round COMPS)
    "script goal_comp_activate {\n    StartCompetitionRun \n    Skater:RunStarted \n    wait 0.1 seconds \n} \n" +
    "script goal_comp_expire2 {\n    PauseSkaters \n    if RoundIs 3 {\n        EndCompetitionRun \n" +
    "        WaitForEvent type=comp_continue \n        goal_comp_show_results goal_id=<goal_id> \n" +
    "        WaitForEvent type=comp_continue \n    } else {\n        EndCompetitionRun \n        ResetScore \n" +
    "        WaitForEvent type=comp_continue \n        ResetSkaters node_name=<restart_node> \n" +
    "        StartCompetitionRun \n        GoalManager_UnPauseCompetition name=<goal_id> \n    } \n} \n" +
    "script goal_comp_deactivate {\n    EndCompetition \n    ResetSkaters node_name=<restart_node> \n" +
    "    MakeSkaterGoto HandBrake \n} \n";

test("a competition's end in a ported career is the career's final results, then the run's end (C3COMP)", () => {
    // (goal_competition.qb goal_comp_show_results, as the game's file decompiles)
    assert.equal(addToCompetition(COMPETITION_TEXT, []), COMPETITION_TEXT);
    const text = addToCompetition(COMPETITION_TEXT, [CAREER]);
    assert.ok(
        text.startsWith(
            "script goal_comp_show_results {\n    if GameModeEquals is_ported_career {\n" +
                "        ported_career_comp_results goal_id=<goal_id>\n        return\n    }\n    if PlaceIs 1 {\n",
        ),
    );
});

test("a heat's judges' screen continues on one press, THPS4's sounds (C4COMP)", () => {
    const text = addToCompetition(COMPETITION_TEXT, [CAREER]);
    // the box continues at once, the input locked for a second from the screen's appearance, and not again
    assert.ok(
        text.includes(
            "    SpawnScript TemporarilyDisableInput params={time=1000}\n" +
                '    create_speech_box text="Press \\\\m0 to continue" pos=(320.0, 400.0) pad_choose_script=goal_comp_continue\n',
        ),
    );
    assert.ok(!text.includes("goal_comp_skip_scores"));
    assert.ok(!text.includes("time=1500"));
    assert.ok(text.includes("    PlaySound hitbody03\n"));
    assert.ok(!text.includes("BailSlap01"));
    assert.ok(text.includes("script goal_comp_animate_scores {\n    PlaySound AnimateIn\n    DoMorph"));
});

test("a competition goal's own steps run where THUG2's competition reaches them (COMPS)", () => {
    const text = addToCompetition(COMPETITION_TEXT, [CAREER]);
    const script = (name: string): string => {
        const start = text.indexOf(`script ${name} {`);
        assert.ok(start >= 0, name);
        const next = text.indexOf("\nscript ", start + 1);
        return text.slice(start, next < 0 ? text.length : next);
    };
    // the first heat: a skater script after the activate's run start (the intro once a level load, the heat's start)
    assert.ok(
        script("goal_comp_activate").includes(
            "    Skater:RunStarted \n    if GotParam comp_steps {\n        SpawnSkaterScript ported_career_comp_first_heat params=<...>\n    }\n",
        ),
    );
    const first = script("ported_career_comp_first_heat");
    assert.ok(first.indexOf("intro") < first.indexOf("heat_start"));
    // (GameFlow_StartRun's camera stop and KillMessages before the heat's start)
    assert.ok(first.indexOf("KillSkaterCamAnim all\n    kill_panel_messages\n") < first.indexOf("heat_start"));
    assert.ok(
        first.includes("    if (ported_career_comp_intro_due = 1) {\n        change ported_career_comp_intro_due=0\n"),
    );
    assert.ok(
        first.indexOf("heat_start") < first.indexOf("ResetSkaters node_name=<restart_node>\n    EnablePlayerInput"),
    );
    // (round T3COMP: the run clock started after the heat's wait - GameFlow_StartRun's UnpauseClock)
    assert.ok(first.includes("    EnablePlayerInput\n    UnPauseClock\n"));
    // the judges before each EndCompetitionRun unless the competition was ended; the standings closed after each run's
    // comp_continue (not the results')
    const expire2 = script("goal_comp_expire2");
    assert.equal(expire2.split("if ! CompetitionEnded {").length, 3);
    assert.equal(expire2.split("structure=<comp_steps> judged").length, 3);
    assert.equal(expire2.split("structure=<comp_steps> leaders_done").length, 3);
    assert.ok(
        expire2.includes(
            "        goal_comp_show_results goal_id=<goal_id> \n        WaitForEvent type=comp_continue \n    } else {",
        ),
    );
    // the next heat's start after its StartCompetitionRun, the skater reset again
    assert.ok(
        /StartCompetitionRun \n {8}if GotParam comp_steps \{\n {12}kill_start_key_binding\n[\s\S]*structure=<comp_steps> heat_start[\s\S]*ResetSkaters node_name=<restart_node>\n {12}EnablePlayerInput\n {12}UnPauseClock\n/.test(
            expire2,
        ),
    );
    // the standings: the step kept in a global (the engine's script has no goal parameters)
    assert.ok(
        script("goal_comp_add_leader_board").includes(
            "    } else {\n        SpawnSkaterScript ported_career_comp_step params={step_script=ported_career_comp_leaders}\n",
        ),
    );
    assert.ok(
        script("ported_career_comp_first_heat").includes("change ported_career_comp_leaders=(<comp_steps>.leaders)"),
    );
    // left: the input back, the steps stopped
    assert.ok(script("goal_comp_deactivate").includes("        Skater:EnablePlayerInput\n        UnPauseClock\n"));
    // the final results: the goal's end_<place> step in place of the speech box
    const levels = addToLevels(LEVELS, [CAREER]);
    const results = levels.slice(levels.indexOf("script ported_career_comp_results {"));
    assert.ok(results.indexOf("end_step = (<comp_steps>.end_lose)") < results.indexOf("create_speech_box"));
    assert.ok(
        results.includes(
            "        ported_career_comp_step step_script=<end_step>\n        KillSkaterCamAnim all\n" +
                "        ported_career_comp_results_done goal_id=<goal_id> place=<place>\n        return\n",
        ),
    );
    // the intro due on each load of a competition level
    assert.ok(
        levels.includes(
            "        change ported_career_level_competition=1\n        change ported_career_comp_intro_due=1\n",
        ),
    );
});

test("a ported career's level loads the competition scripts THUG2 leaves out (C3COMP)", () => {
    const text = addToLevels(LEVELS, [CAREER]);
    assert.ok(text.includes('    LoadQB "scripts\\game\\goals\\goal_competition.qb" LevelSpecific\n'));
    assert.ok(text.includes("script ported_career_comp_results {"));
    assert.ok(text.includes("    classic_mode_choose_end_run\n"));
});

test("a ported career never opens THUG2's level select nor loads a level outside it (C3FIX)", () => {
    // (gamemenu_levelselect.qb as the game's file decompiles - level_select_change_level after editLevelSelect)
    const select =
        "script launch_level_select_menu {\n    hide_current_goal \n    create_level_select_menu <...> \n} \n" +
        "script level_select_change_level {\n    LevelEditor_PickLevel <...> \n    really_change_level <...> \n} \n";
    assert.equal(addToLevelSelect(select, []), select);
    const text = addToLevelSelect(select, [CAREER]);
    assert.ok(
        text.includes(
            "script launch_level_select_menu {\n    if GameModeEquals is_ported_career {\n" +
                "        ported_career_change_level_menu <...>\n        return\n    }\n    hide_current_goal \n",
        ),
    );
    const change = text.indexOf("script level_select_change_level {\n");
    const allowed = text.indexOf("ported_career_level_allowed level=<level>");
    assert.ok(change >= 0 && allowed > change && allowed < text.indexOf("LevelEditor_PickLevel"));
});

test("the career's stats (C3STATS): in its global entry, checked, spent at the run's end only with its own", () => {
    const start = {
        air: 5,
        run: 5,
        ollie: 5,
        speed: 5,
        spin: 5,
        switch: 5,
        flip_speed: 5,
        rail_balance: 5,
        lip_balance: 5,
        manual_balance: 5,
    };
    const global = careersGlobal([{ ...CAREER, stats: { start, points_available: 2 } }]);
    assert.match(
        global,
        / mode=portedcareer stats=\{air=5 run=5 ollie=5 speed=5 spin=5 `switch`=5 flip_speed=5 rail_balance=5 lip_balance=5 manual_balance=5 points_available=2\} pause_resumes_music=1 pictures="thps4" levels=\[/,
    );
    assert.doesNotMatch(careersGlobal([CAREER]), /stats=/);
    // (the run's end: the stats screen for a career with stats - else straight on -, the career saved as it closes)
    const classic = addToClassicMenu(CLASSIC, [CAREER]);
    assert.ok(
        classic.includes(
            "script gamemode_end_run_maybe_save {\n    if GameModeEquals is_ported_career {\n        PortedCareer_Save\n    }\n",
        ),
    );
    const levels = addToLevels(LEVELS, [CAREER]);
    assert.match(
        levels,
        /script ported_career_end_run_stats \{[^}]*StructureContains structure=\(ported_careers \[<index>\]\) stats \{\n {12}classic_mode_do_end_run_stats/,
    );
    // (the stat point pick-up: gone once its career flag is set; got: a stat point, the source game's sound if it gives
    // one - round GOALFLOW -, its flag, the level's count)
    assert.match(levels, /script ported_career_stat_point \{\n {4}if PortedCareer_GetFlag flag=<flag> \{\n {8}Die/);
    assert.match(
        levels,
        /script ported_career_stat_point_got \{\n {4}Obj_ClearExceptions\n {4}AwardStatPoint\n {4}if GotParam sound \{\n {8}PlaySound <sound> vol=100\n {4}\}\n {4}PortedCareer_SetFlag flag=<flag>/,
    );
    assert.match(levels, /params=\{flag=<flag> flags=<flags> sound=<sound>\}/);
});

test("the end-of-run menu's EDIT STATS (C3MENU): THPS3's Edit stats, for a career with stats, in classic's stats screen", () => {
    const classic = addToClassicMenu(CLASSIC, [CAREER]);
    assert.ok(
        classic.includes(
            '    add_roundbar_menu_item text="VIEW GOALS" id=menu_classic_goals_list pad_choose_script=classic_mode_view_goals \n' +
                "    if GameModeEquals is_ported_career {\n        ported_career_stats_item\n    }\n} \n",
        ),
    );
    const levels = addToLevels(LEVELS, [CAREER]);
    assert.ok(
        levels.includes(
            "script ported_career_stats_item {\n    if PortedCareer_StatsToSet {\n        return\n    }\n" +
                "    if root_window:GetSingleTag no_exit_pause_menu {\n" +
                "        ported_career_active_index\n        if GotParam index {\n" +
                "            if StructureContains structure=(ported_careers [<index>]) stats {\n" +
                '                add_roundbar_menu_item text="EDIT STATS" id=menu_ported_career_stats ' +
                "pad_choose_script=create_classic_stats_menu pad_choose_params={end_run}\n",
        ),
    );
});

test("the pause menu's career items (C4GOALS): the career's ported_career_pause_items before classic's options", () => {
    const pause =
        "script create_pause_menu {\n    if GameModeEquals is_classic {\n        classic_mode_menu_add_pause_options \n    } \n}\n";
    assert.equal(
        addCareerPauseItems(pause),
        "script create_pause_menu {\n    if GameModeEquals is_ported_career {\n" +
            "        if ScriptExists ported_career_pause_items {\n            ported_career_pause_items\n        }\n        ported_career_view_goals_item\n    }\n" +
            "    if GameModeEquals is_classic {\n        classic_mode_menu_add_pause_options \n    } \n}\n" +
            REPLAY_SCRIPTS,
    );
    // (a mod's menu without the call: left as it is when not required)
    assert.equal(addCareerPauseItems("script x {\n}\n", false), "script x {\n}\n");
});

// (round MUSICPAUSE) THPS3 and THPS4 resumed the music on every way out of the pause menu, whatever had paused it: their
// careers say so, and exit_pause_menu resumes it in them after THUG2's own (music_was_paused) resume
test("the pause menu's exit resumes the music as the career's game did (MUSICPAUSE)", () => {
    assert.match(careersGlobal([CAREER]), / pause_resumes_music=1 pictures="thps4" levels=\[/);
    assert.match(careersGlobal([{ ...CAREER, game: "THPS3" }]), / pause_resumes_music=1 (pictures="thps3" )?levels=\[/);
    assert.doesNotMatch(careersGlobal([{ ...CAREER, game: "THUG1" }]), /pause_resumes_music/);
    const exit =
        "script exit_pause_menu {\n    PauseStream 0 \n    if (music_was_paused = 0) {\n        PauseMusic 0 \n    } \n    unpause_rain \n}\n";
    assert.equal(
        addCareerPauseExitMusic(exit),
        "script exit_pause_menu {\n    PauseStream 0 \n    if (music_was_paused = 0) {\n        PauseMusic 0 \n    } \n" +
            "    if GameModeEquals is_ported_career {\n        ported_career_pause_exit_music\n    }\n    unpause_rain \n}\n" +
            PAUSE_EXIT_MUSIC_SCRIPT,
    );
    // (a mod's menu without THUG2's resume: left as it is when not required)
    assert.equal(addCareerPauseExitMusic("script x {\n}\n", false), "script x {\n}\n");
});

// (round C4CASH) THUG2's goal points bar (panelstuff.qb update_goal_points_display - as NeverScript writes it) shown in a
// career with money: its text "<goal points> GOAL PTS.   $<cash>"; THUG2's own mode keeps its text
const PANEL_STUFF = `script update_goal_points_display {
    if ! GameModeEquals is_career {
        return 
    } 
    pos = (0.0, 80.0) 
    GoalManager_GetActiveRewardPoints 
    if GotParam create {
        need_text = 1 
    } 
    if GotParam kill {
        DestroyScreenElement id=goal_points_display 
    } 
    if GotParam need_text {
        FormatText TextName=points "%a / %b GOAL PTS." a=<active_points> b=<total_points> 
        SetScreenElementProps id={goal_points_display child=points} text=<points> 
    } 
} 
__register_checksums__ a b
`;

test("script_prefix: the entry names the prefix of the career's goal scripts", () => {
    const named: Career = { ...CAREER, script_prefix: "thps4_" };
    assert.match(careersGlobal([named]), / script_prefix="thps4_" pause_resumes_music=1 pictures="thps4" levels=\[/);
    assert.doesNotMatch(careersGlobal([CAREER]), /script_prefix/);
});

test("cash: the career's goal_cash, the goal points bar shown for it", () => {
    const cash: Career = { ...CAREER, cash: { goals: { sch_goal_highscore: 250, sch_goal_gaps: 500 } } };
    assert.match(
        careersGlobal([cash]),
        / goal_cash=\{sch_goal_highscore=250 sch_goal_gaps=500\} pause_resumes_music=1 pictures="thps4" levels=\[/,
    );
    assert.doesNotMatch(careersGlobal([CAREER]), /goal_cash/);
    assert.equal(addToPanelStuff(PANEL_STUFF, [CAREER]), PANEL_STUFF); // (no money: the file as it is)
    const text = addToPanelStuff(PANEL_STUFF, [cash]);
    // (round C4POLISH: a career with money goes to THPS4's own panel, THUG2's bar is never made for it)
    assert.match(
        text,
        /if ! GameModeEquals is_career \{\n {8}if PortedCareer_GetCash \{\n {12}ported_career_goal_points_panel <\.\.\.>\n {8}\}\n {8}return\n {4}\}\n/,
    );
    assert.match(text, /pos = \(0\.0, 80\.0\)/); // (THUG2's story career: as it was)
    const panel = addToLevels(LEVELS, [cash]);
    // (round PHYS24, D-113: the panel's elements are the THPS4 HUD profile's, under THPS4's ids; the branch THUG2's
    // HUD-wide show / hide reach makes nothing - it loads the cash sound, puts the numbers in, and when the panel is made
    // shows it by THPS4's rule)
    const branch = /script ported_career_goal_points_panel \{\n([\s\S]*?)\n\}\n/.exec(panel)![1]!;
    assert.doesNotMatch(branch, /CreateScreenElement|DoScreenElementMorph/);
    assert.match(
        branch,
        /GotParam create \{\n {8}ported_career_load_cash_sound\n {8}if ! GoalManager_HasActiveGoals \{\n {12}GoalManager_ShowGoalPoints\n {8}\}\n {8}return/,
    );
    assert.match(
        panel,
        /SetScreenElementProps id=cash_text text=<cash_text>\n {4}SetScreenElementProps id=goal_points_text/,
    );
    assert.match(panel, /LoadSound "Shared\\\\Goals\\\\Cash" FLAG_PERM NOREVERB/);
    // (THPS4's GoalManager_AddCash: the panel shown when no goal is active)
    assert.match(
        panel,
        /script ported_career_show_cash \{\n {4}update_goal_points_display refresh\n {4}if ! GoalManager_HasActiveGoals \{\n {8}GoalManager_ShowGoalPoints\n/,
    );
    assert.match(panel, /font_face=small/);
    assert.throws(() => addToPanelStuff("script other {\n}\n", [cash]));
});

test("the framework's source names: each a script the overlay defines, with its source's name (round TWINTH22)", () => {
    const levels = addToLevels(LEVELS, [CAREER]);
    for (const [ours, source] of Object.entries(FRAMEWORK_SOURCE_SCRIPTS)) {
        assert.match(levels, new RegExp(`^script ${ours} \\{`, "m"));
        assert.match(sourceNamesText(), new RegExp(`^${ours} ${source}\r$`, "m"));
    }
    assert.equal(FRAMEWORK_SOURCE_SCRIPTS.ported_career_cash_icon, "init_cash_icon");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "srcnames-"));
    writeSourceNames(dir);
    assert.equal(fs.readFileSync(path.join(dir, SOURCE_NAMES_FILE), "utf8"), sourceNamesText());
    fs.rmSync(dir, { recursive: true });
});

test("cash icons and the new level dialog: the overlay's scripts (round C4PROPTS)", () => {
    const levels = addToLevels(LEVELS, [CAREER]);
    // (a cash icon: gone once its flag is set; got: its flag, the cash, the level's count - "All cash cleared")
    assert.match(levels, /script ported_career_cash_icon \{\n {4}if PortedCareer_GetFlag flag=<flag> \{\n {8}Die/);
    assert.match(
        levels,
        /script ported_career_cash_icon_got \{\n {4}Obj_ClearExceptions\n {4}PortedCareer_SetFlag flag=<flag>\n {4}PortedCareer_AddCash <amount>/,
    );
    assert.match(levels, /All cash cleared in this level!/);
    // (the dialog's Change Level: the career's level list, its Back giving the goal's flow back)
    assert.match(levels, /script ported_career_new_level_accept \{\n {4}dialog_box_exit/);
    assert.match(levels, /back=ported_career_new_level_back/);
    assert.match(
        levels,
        /script ported_career_new_level_back \{\n {4}SetScreenElementProps[^\n]*\n {4}FireEvent type=goal_new_level_unlocked_done/,
    );
});

test("cash unlock: a level bought with the career's cash (round C4CASHLVL)", () => {
    assert.equal(unlockText({ kind: "cash", price: 15000 }), "unlock=cash cash_price=15000");
    const cash: Career = {
        ...CAREER,
        cash: { goals: { sch_goal_highscore: 250 }, source: "test" },
        levels: [...CAREER.levels, { ...CAREER.levels[1]!, level: "cnv", unlock: { kind: "cash", price: 15000 } }],
    };
    const global = careersGlobal([cash]);
    assert.match(global, /flag=ported_career_open_cnv unlock=cash cash_price=15000 goals=\[\]/);
    const levels = addToLevels(LEVELS, [cash]);
    // the level list: the section's header, a locked cash level's price row, the yes / no, the spend with the flag
    assert.match(
        levels,
        /ported_career_cash_levels career=<career> back=<back> levels=<levels>\n[\s\S]*?\n {4}roundbar_menu_finish/,
    );
    // (round T3CAS4) in the front end, the career's own menu rows after the levels; (round CAREERSHOP) THUG2's front
    // end or the career's own front-end level - opened in THUG2's, the career's level is loaded for it
    assert.match(
        levels,
        /if \(<in_front_end> = 1\) \{\n {8}if StructureContains structure=\(ported_careers \[<index>\]\) menu \{\n {12}ported_career_menu_rows /,
    );
    assert.match(
        levels,
        /if LevelIs Load_MainMenu \{\n {8}in_front_end = 1\n {8}if StructureContains structure=\(ported_careers \[<index>\]\) front_end \{\n {12}if GotParam focus \{\n {16}ported_career_front_end_load /,
    );
    assert.match(levels, /script ported_career_front_end_menu \{[\s\S]*?\n {4}ported_career_menu_reopen\n\}/);
    // (round CAREERRUN) a level's load spawns nothing - a run's start may reset the level, which ends every spawned
    // script -: what it wants started is left for the run loop (ported_career_at_run_start); a retry's too
    for (const name of ["ported_career_level_goals", "ported_career_mode_level", "ported_career_retry"]) {
        const body = new RegExp(`\\nscript ${name} \\{[\\s\\S]*?\\n\\}`).exec(levels)?.[0] ?? "";
        assert.match(body, /ported_career_at_run_start run_script=/, name);
        assert.doesNotMatch(body, /SpawnScript/i, name);
    }
    // (round CAREERSHOP4) the front-end level's skater made the shop skater (ported_career_shop_skater_start - round T3SHOP2:
    // ss_initialization without BlendOK) before any screen opens
    assert.match(
        levels,
        /script ported_career_shop_skater_start \{\n {4}skater:add_skater_to_world\n {4}UnPauseSkaters\n {4}MakeSkaterGoto SkateshopAI\n/,
    );
    assert.doesNotMatch(levels, /script ported_career_[a-z_]* \{[^}]*\bss_initialization\b/);
    assert.match(
        levels,
        /script ported_career_front_end_menu \{[\s\S]*?\n {4}ported_career_shop_skater_start\n(?: {4}\/\/.*\n)* {4}front_end_place screen=start\n {4}to = \(ported_career_after_quit\)/,
    );
    assert.match(
        levels,
        /script ported_career_menu_row \{[\s\S]*?if ChecksumEquals a=<action> b=appearance \{\n {8}ported_career_cas_open/,
    );
    assert.match(levels, /script ported_career_cash_levels \{[\s\S]*?pad_choose_script=ported_career_cash_buy/);
    // (round CAREERLAYOUT: items carry the level's name alone - the totals, goals, locks and costs are drawn from the data)
    assert.doesNotMatch(levels, /PRO PTS TO SPEND|UNLOCK WITH CASH|LOCKED - /);
    // (round CAREERSHOP2: THPS4's buy dialog, secrets_menu.qb secret_buy_item - Yes above No)
    assert.match(levels, /title="Buy this item\?"\n[\s\S]*?Are you sure you want to spend \$%p\?/);
    assert.match(
        levels,
        /script ported_career_cash_buy \{[\s\S]*?buttons=\[\{font=small text="Yes" pad_choose_script=ported_career_cash_confirm[^\n]*\n {16}\{font=small text="No"/,
    );
    assert.match(levels, /if PortedCareer_SpendCash <price> flag=<flag> \{/);
    // a cash level's row stays out of the main list while it is locked (the section shows it)
    assert.match(levels, /if \(<unlock> = cash\) \{\n {8}return\n {4}\}\n {4}ported_career_price <\.\.\.>/);
});

test("music: the career's playlist in its entry, as THUG2's playlist_tracks (round C4MUSIC)", () => {
    const music: Career = {
        ...CAREER,
        music: [
            { path: "music\\thps4_acdc", band: "AC/DC", title: "TNT" },
            { path: "music\\thps4_delasoul", band: "De La Soul", title: "Oodles of O's" },
        ],
    };
    assert.match(
        careersGlobal([music]),
        / music=\[\{band="AC\/DC" track_title="TNT" genre=-1 path="music\\thps4_acdc"\} \{band="De La Soul" track_title="Oodles of O's" genre=-1 path="music\\thps4_delasoul"\}\] pause_resumes_music=1 pictures="thps4" levels=\[/,
    );
    assert.doesNotMatch(careersGlobal([CAREER]), / music=/);
    assert.doesNotMatch(careersGlobal([{ ...CAREER, music: [] }]), / music=/);
});

// (round T1MUSIC) a source game with genres keeps them (THUG1's are THUG2's three), and a song its loader locked waits
// for the career flag of that name
test("music: the source's genre and a song's lock in its entry (round T1MUSIC)", () => {
    const music: Career = {
        ...CAREER,
        game: "THUG1",
        music: [
            { path: "music\\thug1_aceyalone", band: "Aceyalone", title: "Rapps on Deck", genre: 1 },
            {
                path: "music\\thug1_kisslick",
                band: "Kiss",
                title: "Lick It Up",
                genre: 2,
                locked_by: "KISS_SONGS_UNLOCKED",
            },
        ],
    };
    assert.match(
        careersGlobal([music]),
        / music=\[\{band="Aceyalone" track_title="Rapps on Deck" genre=1 path="music\\thug1_aceyalone"\} \{band="Kiss" track_title="Lick It Up" genre=2 path="music\\thug1_kisslick" locked_by=KISS_SONGS_UNLOCKED\}\]/,
    );
});

test("the classic intro runs a goal's scripts around its camera (THPS3GOALS)", () => {
    const text = addToClassicMenu(CLASSIC, [CAREER]);
    assert.ok(text.includes("    classic_mode_process_intro_cameras no_goal_scripts\n"));
    assert.ok(
        text.includes(
            "        RemoveParameter view_goals_scripts\n        RemoveParameter view_goals_complete_scripts\n",
        ),
    );
    assert.ok(text.includes("            goal_scripts = <view_goals_complete_scripts>\n"));
    assert.ok(text.includes("            timer=<timer> \n            goal_scripts=<goal_scripts>\n"));
    const slot = (s: string, indent: string): string =>
        `${indent}ported_career_intro_script slot=${s} {((<GoalList> [<index>]).goal_scripts)}\n`;
    assert.ok(
        text.includes(slot("always_start", "            ") + "            if (((<GoalList> [<index>]).show) = 1) {"),
    );
    assert.ok(
        text.includes(
            slot("listed_start", "                ") + "                spawnscript display_classic_goal_intro_panel",
        ),
    );
    assert.ok(
        text.includes(
            "            if (<skip_me> = 0) {\n" +
                slot("listed_end", "                ") +
                "            }\n" +
                slot("always_end", "            ") +
                "            <index> = (<index> + 1) \n",
        ),
    );
    assert.ok(text.indexOf("script ported_career_intro_script {") < text.indexOf("script PlayClassicIntroCameras {"));
    assert.equal(addToClassicMenu(CLASSIC, []), CLASSIC);
});

test("careersGlobal: a career's own stats - its start, its stats screen's rows (stat_names, each with its index)", () => {
    const career: Career = {
        ...CAREER,
        stats: {
            start: { air: 5, hangtime: 4 },
            points_available: 0,
            names: [
                { name: "air", label: "Air", description: "Your jump height" },
                { name: "hangtime", label: "Hangtime" },
            ],
        },
    };
    const global = careersGlobal([career]);
    assert.match(global, / stats=\{air=5 hangtime=4 points_available=0\}/);
    // (no physics profile read: no index known - -1)
    assert.match(
        global,
        / stat_names=\[\{name=air string="Air" description="Your jump height" stat_index=-1\} \{name=hangtime string="Hangtime" description="" stat_index=-1\}\]/,
    );
    assert.ok(!careersGlobal([CAREER]).includes("stat_names"));
});

test("addHud: a career of a game with a HUD profile gets its hud entry, its scripts and its panelstuff heads", () => {
    const profile: HudProfile = {
        game: "THPS4",
        pictures: new Map(),
        fonts: new Map(),
        scripts: new Map([["create_panel_stuff", "    printf 'made'"]]),
        entry: "{game=THPS4 special_bar_interpolator_rate=0.1}",
    };
    const career: Career = { ...CAREER };
    const none: Career = { ...CAREER, id: "thps3", game: "THPS3" };
    const used = addHud([career, none], (game) => (game === "THPS4" ? profile : undefined));
    assert.equal(used.profiles.length, 1);
    assert.equal(used.report.length, 2);
    assert.match(
        careersGlobal([career]),
        / hud=\{game=THPS4 special_bar_interpolator_rate=0.1 scripts=\{create_panel_stuff=ported_career_hud_thps4_create_panel_stuff\}\} rules=\[\{rule=thug2_hud text="THUG2 HUD"\}\] levels=\[/,
    );
    assert.doesNotMatch(careersGlobal([none]), / hud=/);
    assert.match(
        addToLevels(LEVELS, [career]),
        /script ported_career_hud_thps4_create_panel_stuff \{\n {4}printf 'made'\n\}/,
    );
    const panel = "script create_panel_stuff {\n    CreateScreenElement {\n    }\n}\n";
    assert.equal(addToPanelStuff(panel, [none]), panel); // (no profile: THUG2's as it is)
    assert.equal(
        addToPanelStuff(panel, [career]),
        "script create_panel_stuff {\n    if PortedCareer_HudScript name=create_panel_stuff {\n        <hud_script> <...>\n        return\n    }\n    CreateScreenElement {\n    }\n}\n",
    );
    assert.throws(() => addToPanelStuff("script other {\n}\n", [career]));
});

test("addHud: THPS4's goal-points scripts go to goal_utilities.qb, the pause's has no head (PHYS24, D-113)", () => {
    const profile: HudProfile = {
        game: "THPS4",
        pictures: new Map(),
        fonts: new Map(),
        scripts: new Map([
            ["create_panel_stuff", "    printf 'made'"],
            ["GoalManager_ShowGoalPoints", "    printf 'show'"],
            ["GoalManager_HideGoalPoints", "    printf 'hide'"],
            [PAUSE_HUD, "    printf 'pause'"],
        ]),
        entry: "{game=THPS4}",
    };
    const career: Career = { ...CAREER, id: "thps4b", game: "THPS4" };
    addHud([career], () => profile);
    assert.equal(goalUtilitiesChanged([career]), true);
    assert.equal(goalUtilitiesChanged([{ ...CAREER }]), false);
    const utilities = "script GoalManager_HideGoalPoints {\n}\nscript GoalManager_ShowGoalPoints {\n}\n";
    const headed = addToGoalUtilities(utilities, [career]);
    assert.match(
        headed,
        /script GoalManager_HideGoalPoints \{\n {4}if PortedCareer_HudScript name=GoalManager_HideGoalPoints/,
    );
    assert.match(
        headed,
        /script GoalManager_ShowGoalPoints \{\n {4}if PortedCareer_HudScript name=GoalManager_ShowGoalPoints/,
    );
    // (panelstuff.qb: only create_panel_stuff - no head for the pause's script, which no THUG2 script is)
    const panel = addToPanelStuff("script create_panel_stuff {\n}\n", [career]);
    assert.doesNotMatch(panel, new RegExp(PAUSE_HUD));
    assert.match(careersGlobal([career]), new RegExp(`${PAUSE_HUD}=ported_career_hud_thps4_${PAUSE_HUD}`));
    assert.throws(() => addToGoalUtilities("script other {\n}\n", [career]));
});

test("addHud: a profile's first-gap message goes to gap_menu.qb, not panelstuff.qb (FONT2)", () => {
    const profile: HudProfile = {
        game: "THPS3",
        pictures: new Map(),
        fonts: new Map(),
        scripts: new Map([
            ["create_panel_stuff", "    printf 'made'"],
            ["got_gap_for_first_time", "    printf 'none'"],
        ]),
        entry: "{game=THPS3}",
    };
    const career: Career = { ...CAREER, id: "thps3", game: "THPS3" };
    addHud([career], () => profile);
    assert.equal(gapMenuChanged([career]), true);
    assert.equal(gapMenuChanged([{ ...CAREER }]), false);
    const panel = "script create_panel_stuff {\n}\n";
    assert.match(addToPanelStuff(panel, [career]), /PortedCareer_HudScript name=create_panel_stuff/);
    const gaps = "script got_gap_for_first_time {\n    SpawnSound found_gap_success_sound\n}\n";
    assert.equal(
        addToGapMenu(gaps, [career]),
        "script got_gap_for_first_time {\n    if PortedCareer_HudScript name=got_gap_for_first_time {\n        <hud_script> <...>\n        return\n    }\n    SpawnSound found_gap_success_sound\n}\n",
    );
    assert.throws(() => addToGapMenu("script other {\n}\n", [career]));
});

// (round T3COMP) The text of one NeverScript script of `text`.
const scriptText = (text: string, name: string): string => {
    const at = text.indexOf(`script ${name} {\n`);
    assert.ok(at >= 0, `script ${name}`);
    return text.slice(at, text.indexOf("\n}\n", at) + 2);
};

test("a competition's end: the medal, the messages gone, the levels it opened announced, the run over (T3COMP)", () => {
    const text = addToLevels(LEVELS, [CAREER]);
    // (the results' script runs in goal_comp_expire2, which the goal's deactivate kills - KillSpawnedScript: it wins
    // nothing itself, the spawned finish does; nothing in it follows the win)
    const done = scriptText(text, "ported_career_comp_results_done");
    assert.doesNotMatch(done, /GoalManager_(WinGoal|DeactivateGoal)/);
    assert.match(done, /SpawnScript ported_career_comp_finish params=\{goal_id=<goal_id> place=<place>\}\n\}/);
    const finish = scriptText(text, "ported_career_comp_finish");
    const order = [
        "GoalManager_WinGoal",
        "kill_panel_messages",
        "PauseSkaters clock",
        "ported_career_show_unlocks",
        "UnPauseSkaters clock",
        "ported_career_comp_end_run",
    ].map((s) => finish.indexOf(s));
    assert.ok(order.every((n) => n > 0));
    assert.deepEqual(
        order,
        [...order].sort((a, b) => a - b),
    );
});

test("a career's unlock script announces the levels its goals opened at the run's end, not mid-run (T3COMP)", () => {
    const career: Career = { ...CAREER, unlock_script: "UnlockNormalLvl" };
    const global = careersGlobal([career]);
    assert.match(global, / unlock_script=UnlockNormalLvl /);
    assert.match(global, /flag=ported_career_open_sf2 announce_flag=ported_career_announce_sf2 unlock=points/);
    // (without one: no announce flags - the level says "<title> UNLOCKED!" when it opens)
    assert.doesNotMatch(careersGlobal([CAREER]), /announce_flag|unlock_script/);
    const text = addToLevels(LEVELS, [career]);
    const open = scriptText(text, "ported_career_open_by_goals");
    assert.match(open, /if \(<announced> = 1\) \{\n {12}PortedCareer_SetFlag flag=<announce_flag>\n {8}\} else \{/);
    const show = scriptText(text, "ported_career_show_unlocks");
    assert.match(show, /PortedCareer_UnSetFlag flag=\(<level_info>\.announce_flag\)/);
    assert.match(show, /<unlock_script> S_Name=\(<level_info>\.title\)/);
    // (the run's end: classic's end-of-run goals screen runs it first)
    const classic = addToClassicMenu(CLASSIC, [career]);
    assert.match(
        classic,
        /script classic_mode_view_goals \{\n {4}if GotParam end_run \{\n {8}if GameModeEquals is_ported_career \{\n {12}PortedCareer_RecordRun\n {12}if \(ported_career_level_end_run = none\) \{\n {16}ported_career_show_unlocks\n/,
    );
});

// (round SAVEIMPORT) the source game's save: the entry's save_import as the engine reads it; the start menu's IMPORT
// <game> SAVE when the save is there (the start menu shown for it with no progress saved), a warning first only over
// progress, a failed import a dialog back to the menu.
test("save import: the entry's save_import, the start menu's IMPORT item", () => {
    const spec = {
        game: "THPS4",
        path: "C:\\Games\\THPS4\\Game\\Save",
        pattern: "*.CAR",
        container: "crc_header" as const,
        version: 24,
        names: ["air", "switch"],
        career: "top" as const,
        level_words: 8,
        global_flags: [{ bit: 101, flag: "ported_career_open_sch" }],
        goal_records: true,
        tier_goals: ["sch_goal_horse"],
        params: { goal_points: "goalPoints", cash: "cash" },
    };
    const text = saveImportText(spec);
    assert.equal(
        text,
        ' save_import={game="THPS4" path="C:/Games/THPS4/Game/Save" pattern="*.CAR" container=crc_header version=24 names=[air `switch`] career=top level_words=8 global_flags=[{bit=101 flag=ported_career_open_sch}] goal_records=1 tier_goals=[sch_goal_horse] params={goal_points=goalPoints cash=cash}} import_game="THPS4"',
    );
    assert.equal(
        saveImportText({
            ...spec,
            goal_bits: [{ level: 3, bit: 2, goal: "rio_classic_goal_Competition", medal: 1 }],
        }).match(/goal_bits=\[[^\]]*\]/)?.[0],
        "goal_bits=[{level=3 bit=2 goal=rio_classic_goal_Competition medal=1}]",
    );
    assert.equal(saveImportText(undefined), "");
    assert.ok(careersGlobal([{ ...CAREER, save_import: spec }]).includes(' import_game="THPS4"'));
    assert.ok(!careersGlobal([CAREER]).includes("save_import"));

    const fe = addToFrontEnd(FRONT_END, [CAREER]);
    assert.match(
        fe,
        /script newfe_ported_career_open \{\n {4}if PortedCareer_HasSave career=<career> \{\n {8}newfe_ported_career_start_menu career=<career>\n {8}return\n {4}\}\n {4}if PortedCareer_CanImportSave career=<career> \{\n {8}newfe_ported_career_start_menu/,
    );
    const menu = fe.slice(fe.indexOf("script newfe_ported_career_start_menu {"));
    assert.ok(menu.indexOf('text="NEW CAREER"') < menu.indexOf("IMPORT %g SAVE"));
    assert.ok(menu.indexOf('text="RESUME CAREER"') < menu.indexOf('text="NEW CAREER"'));
    assert.match(
        menu,
        /if PortedCareer_CanImportSave career=<career> \{\n {8}FormatText TextName=import_text "IMPORT %g SAVE" g=\(ported_careers \[<index>\]\.import_game\)/,
    );
    const warning = fe.slice(fe.indexOf("script newfe_ported_career_import_warning {"));
    assert.match(
        warning,
        /^script newfe_ported_career_import_warning \{\n {4}if ! PortedCareer_HasSave career=<career> \{\n {8}newfe_ported_career_import career=<career>/,
    );
    assert.match(warning, /will be replaced/);
    const run = fe.slice(fe.indexOf("script newfe_ported_career_import {"));
    assert.match(run, /if PortedCareer_ImportSave career=<career> \{[^}]*newfe_ported_career_begin career=<career>/);
    assert.match(run, /title="Import Failed"/);
});

test("the career list: a row's place comes back with the list, stats opens the career's stats screen, CAS's Stats page and back (T3CAS5)", () => {
    const text = addToLevels(LEVELS, [CAREER]);
    assert.match(
        text,
        /add_roundbar_menu_item text=\(<row>\.text\) id=<row_id> focus_script=ported_career_row_focus pad_choose_script=ported_career_menu_row pad_choose_params=\{career=<career> back=<back> action=<action> focus=<row_id>\}/,
    );
    assert.match(text, /change ported_career_menu_focus=<focus>/);
    assert.match(
        text,
        /focus_data = \{child_id=<focus>\}[\s\S]*roundbar_menu_finish build_pause_parts=0 data=<focus_data>/,
    );
    assert.match(text, /if ChecksumEquals a=<action> b=stats \{[\s\S]*?create_classic_stats_menu/);
    assert.match(
        text,
        /script ported_career_cas_stats \{\n\s+ported_career_cas_leave\n\s+change ported_career_cas_stats_open=1\n\s+create_classic_stats_menu/,
    );
    const exit = addCasStatsReturn("script stats_menu_exit {\n    UpdateSkaterStats\n}\n");
    assert.match(
        exit,
        /script stats_menu_exit \{\n {4}if \(ported_career_cas_stats_open = 1\) \{[\s\S]*ported_career_cas_open\n {8}return/,
    );
});

test("a career's secrets script runs at the run's end after the levels opened are announced (T3CAS5)", () => {
    const career: Career = { ...CAREER, unlock_script: "UnlockNormalLvl", secrets_script: "Goal_UnlockingSecrets" };
    assert.match(careersGlobal([career]), / secrets_script=Goal_UnlockingSecrets /);
    assert.match(addToLevels(LEVELS, [CAREER]), /script ported_career_give_secrets \{[\s\S]*<secrets_script>\n\}/);
});

test("CasAI's idle loop made cas_skater_idle (round T3CAS6): THUG2's loop as it was, a career's script in its place", () => {
    const casAi =
        "script CasAI {\n    if GotParam deck_top {\n        return \n    } \n    while {\n" +
        "        PlayAnim Blendperiod=0.2 Anim=Ped_M_Idle1 \n        Obj_WaitAnimFinished \n    } \n} \nscript next {\n}\n";
    const out = addCasSkaterIdle(casAi);
    assert.equal(
        out,
        "script CasAI {\n    if GotParam deck_top {\n        return \n    } \n    cas_skater_idle\n} \n" +
            "script cas_skater_idle {\n    while {\n        PlayAnim Blendperiod=0.2 Anim=Ped_M_Idle1 \n" +
            "        Obj_WaitAnimFinished \n    } \n} \nscript next {\n}\n",
    );
});

test("SkateshopAI's init and idle made scripts of their own (round T3CAS7): THUG2's as they were", () => {
    // (round T3LOOK: and the skater select's board-off after its goto)
    const focus =
        "script select_skater_hmenu_focus {\n    if LevelIs Load_MainMenu {\n        StopStream \n" +
        "        MakeSkaterGoto SkateshopAI Params={} \n        skater:SwitchOffBoard \n        get_name \n    } \n} \n";
    const shopAi =
        "script SkateshopAI {stopskateshopstreams = 1 \n    no_board = no_board \n" +
        "    SkaterInit NoEndRun ReturnControl NoAnims no_board=<no_board> \n    skater:unhide \n" +
        '    printf "skater" \n    stream_freq = 0 \n    PlayAnim Anim=FrontEnd_1 \n    while {\n        wait 1 frame \n    } \n} \n' +
        focus +
        "script start_internet_game {\n}\n";
    assert.equal(
        addShopSkaterScripts(shopAi),
        "script SkateshopAI {stopskateshopstreams = 1 \n    no_board = no_board \n" +
            "    front_end_skater_init NoEndRun ReturnControl NoAnims no_board=<no_board>\n    skater:unhide \n" +
            '    printf "skater" \n    shop_skater_idle <...>\n} \n' +
            "script shop_skater_idle {\n    stream_freq = 0 \n    PlayAnim Anim=FrontEnd_1 \n    while {\n        wait 1 frame \n    } \n} \n" +
            "script front_end_skater_init {\n    SkaterInit <...>\n}\n" +
            "script front_end_skater_board_off {\n    SwitchOffBoard\n}\n" +
            focus.replace("skater:SwitchOffBoard \n", "skater:front_end_skater_board_off\n") +
            "script start_internet_game {\n}\n",
    );
    // (the statement not there once: refused)
    assert.throws(() => addShopSkaterScripts(shopAi.replace(focus, "")));
});

test("career UI (round CAREERUI): the shop row runs, the main menu gives way to a quit's skater select / shop", () => {
    const menu = "script create_main_menu {\n    make_it\n}\nscript other {\n}\n";
    const out = mainMenuQuitReturn(menu, [CAREER]);
    assert.match(out, /make_it\n {4}ported_career_quit_return\n\}\nscript other/);
    assert.equal(mainMenuQuitReturn(menu, []), menu);
});

// (round T3LOAD) THPS3's saved created skaters: the career entry's cas_files, and Load Skater's screen
test("cas_files: the saved skaters' folder and format in the career's entry; Load Skater's scripts (T3LOAD)", () => {
    const spec = {
        path: "C:\\Games\\THPS3\\Data\\Settings\\Cas",
        pattern: "*.cas",
        skater: "custom",
        version: 1,
        goal_words: 32,
        level_flag_words: 32,
        global_words: 8,
    };
    assert.equal(
        casFilesText(spec),
        ' cas_files={path="C:/Games/THPS3/Data/Settings/Cas" pattern="*.cas" skater=custom version=1 goal_words=32 level_flag_words=32 global_words=8}',
    );
    assert.equal(casFilesText(undefined), "");
    // (round T3LOAD2) THPS3's DeckFlags facts; the skater select's load only where the source's select had one
    assert.match(
        casFilesText({ ...spec, deck_flags: { start: 1, level_flag: 9 }, select_load: false }),
        / global_words=8 deck_flags=\{start=1 level_flag=9\}\}$/,
    );
    assert.match(casFilesText({ ...spec, select_load: true }), / select_load\}$/);
    // (no Create-a-Skater set of its game: no cas_files - the engine maps the files' looks through the set's source_looks)
    assert.ok(!careersGlobal([{ ...CAREER, cas_files: spec }]).includes("cas_files"));
    const levels = addToLevels(LEVELS, [CAREER]);
    assert.match(
        levels,
        /if ChecksumEquals a=<action> b=load \{\n\s+ported_career_index career=<career>\n\s+if StructureContains structure=\(ported_careers \[<index>\]\) cas_files/,
    );
    assert.match(levels, /script ported_career_load_menu \{\n\s+if PortedCareer_CasFiles/);
    assert.match(levels, /title="Info" text="No Create a Skater\\\\nfiles found\."/);
    assert.match(
        levels,
        /if PortedCareer_LoadCas file=<file> \{\n\s+ported_career_load_message title="Successful !" text="Load successful !"/,
    );
});

// (round T3LOAD) the skater select's Load Skater in a ported career: its game's (the career's cas_files), never THUG2's
test("the skater select's Load Skater in a ported career is its game's Load Skater (T3LOAD)", () => {
    const shop =
        'script ss_overwrite_warning {title = "Load Skater" callback = cas_reset_skater_and_goto_menu\n    FireEvent Type=unfocus target=select_skater_hmenu\n}\n';
    const text = addSkaterSelectLoad(shop);
    assert.match(
        text,
        /script ss_overwrite_warning \{[^\n]*\n {4}if PortedCareer_Active \{\n {8}ported_career_skater_load\n {8}return\n {4}\}\n {4}FireEvent/,
    );
    const levels = addToLevels(LEVELS, [CAREER]);
    assert.match(
        levels,
        /script ported_career_skater_load \{[\s\S]*?if StructureContains structure=\(ported_careers \[<c>\]\) cas_files \{\n\s+if ! StructureContains structure=\(ported_careers \[<c>\]\.cas_files\) select_load \{\n\s+return[\s\S]*?ported_career_load_menu/,
    );
});

// (round T3LOAD3, B19FIX) THPS3's locked decks: an option with deck_bit is listed as THPS3 listed it - reachable, named
// Locked, choosing it refused - under the id its own name gives it (no two rows share one)
test("addDeckLock: a locked deck's row is reachable, refused, and keeps its own name's id (T3LOAD3, B19FIX)", () => {
    const text =
        "script edit_skater_possibly_add_cas_item {\n    cas_item_is_visible <...>\n" +
        "            GetUpperCaseString <frontend_desc> \n            add_roundbar_menu_item {\n" +
        "                text=<UpperCaseString> \n            }\n}\nscript other {\n}\n";
    const out = addDeckLock(text);
    assert.match(out, /if GotParam deck_bit \{\n {16}if ! PortedCareer_DeckUnlocked bit=<deck_bit> \{\n/);
    assert.match(out, /MangleChecksums a=cas_add_item b=<temp_id>\n/);
    assert.match(out, / {24}id=<mangled_id>\n/);
    assert.match(out, new RegExp(`GetUpperCaseString "${DECK_LOCKED_TEXT}"`));
    assert.match(out, new RegExp(`pad_choose_script=${DECK_REFUSED_SCRIPT}\\n`));
    assert.doesNotMatch(out, /not_focusable/);
    // the unlocked row's add is as it was, after the lock
    assert.match(out, /return cas_item_was_added=1\n {16}\}\n {12}\}\n {12}GetUpperCaseString <frontend_desc>/);
});

test("a shop row opening its game's screen, and the shop's global (round CAREERPLAY)", () => {
    const career: Career = {
        ...CAREER,
        shop: {
            title: "SECRETS",
            menu_global: "in_secrets_menu",
            lists: [
                { title: "Levels", items: [] },
                { title: "Decks", items: [], opens: { script: "launch_secret_decks", flags: ["from_secrets"] } },
            ],
        },
    };
    const global = careersGlobal([career]);
    assert.match(
        global,
        /\{title="Levels" items=\[\]\} \{title="Decks" opens=\{screen=launch_secret_decks params=\{from_secrets\}\} items=\[\]\}/,
    );
    const scripts = shopGlobalScripts([career]);
    assert.match(scripts, /^in_secrets_menu = 0\n/);
    assert.match(scripts, /if PortedCareer_Active career=thps4 \{\n {8}change in_secrets_menu=<value>/);
    assert.equal(shopGlobalScripts([CAREER]), "script ported_career_shop_open_global {\n}\n");
});

// (round CAREERSHOP) a career's front-end level loads THUG2's front end's menu files (level_Mainmenu's more_level_qbs)
test("front-end level loads the main menu's menu files", () => {
    const text =
        'level_Mainmenu = {\n    structure_name=level_Mainmenu \n    load_script=Load_MainMenu \n    more_level_qbs=[\n        "levels\\\\mainmenu\\\\mainmenu_cas.qb" \n        "levels\\\\mainmenu\\\\edit_graphics_sprites.qb" \n    ] \n} \n' +
        'Level_practice = {\n    structure_name=Level_practice \n    load_script=Load_practice \n    qb="levels\\\\thps4_skateshop\\\\thps4_skateshop.qb" \n} \n';
    const out = withFrontEndMenus(text, new Set(["Load_practice"]));
    const practice = out.slice(out.indexOf("Level_practice"));
    assert.match(
        practice,
        /more_level_qbs=\[\n {8}"levels\\\\mainmenu\\\\mainmenu_cas\.qb" \n {8}"levels\\\\mainmenu\\\\edit_graphics_sprites\.qb" \n {4}\]/,
    );
    // (round T1NJPEDS) and its own layer: THUG2's main-menu lights none there
    assert.match(practice, /\n {4}front_end_layer=ported_career_front_end_level_layer \n\}/);
    assert.equal((out.match(/front_end_layer=/g) ?? []).length, 1);
    const layered = text.replace(
        "load_script=Load_practice \n",
        "load_script=Load_practice \n    front_end_layer=own \n",
    );
    assert.doesNotMatch(withFrontEndMenus(layered, new Set(["Load_practice"])), /ported_career_front_end_level_layer/);
    assert.match(
        FRONT_END_LEVEL_SCRIPTS,
        /^ported_career_front_end_level_layer = \{\n {4}front_end_level_lights=ported_career_front_end_level_none\n {4}front_end_skater_lights=ported_career_front_end_level_none\n {4}front_end_select_lights=ported_career_front_end_level_none\n\}\nscript ported_career_front_end_level_none \{\n\}\n$/,
    );
    assert.equal(withFrontEndMenus(text, new Set()), text);
});

// (round T1SHOPAI) a career level marked as its front end (frontend_level - THUG1's CAS room, its new story's) is one too
test("a career's levels marked frontend_level are its front-end levels", () => {
    const level = (load: string, front?: number) => ({
        ...CAREER.levels[0]!,
        level: load.slice(5),
        load_script: load,
        ...(front === undefined ? {} : { frontend_level: front }),
    });
    const career: Career = {
        ...CAREER,
        levels: [level("Load_nj")],
        story: {
            chapters: [],
            tables: {},
            new_story: {
                start: "Load_bed",
                global: "g",
                cinematics: [],
                levels: [level("Load_bed", 1)],
            },
        },
    };
    assert.deepEqual(careerFrontEndLoads(career), ["Load_bed"]);
    assert.deepEqual(careerFrontEndLoads({ ...CAREER, levels: [level("Load_nj")] }), []);
});

// (round B19FIX) A screen's way back: before each `if LevelIs Load_MainMenu` whose block goes back to launch_ss_menu,
// the career's menu again when it opened the screen outside THUG2's front end; other tests left alone
test("addCareerScreenReturns: front-end exits go back to the career's menu outside Load_MainMenu (B19FIX)", () => {
    const text =
        "script stats_menu_exit {\n    UpdateSkaterStats player=0\n    if LevelIs Load_MainMenu {\n" +
        "        skater:add_skater_to_world\n        launch_ss_menu\n    } else {\n        create_your_options_menu\n    }\n}\n" +
        "script other {\n    if LevelIs load_mainmenu {\n        foo new_menu_script=launch_ss_menu\n    }\n}\n";
    const out = addCareerScreenReturns(text);
    assert.equal(out.count, 1);
    assert.match(
        out.text,
        /UpdateSkaterStats player=0\n {4}if \(ported_career_menu_open = 1\) \{\n {8}if ! LevelIs Load_MainMenu \{\n {12}ported_career_menu_reopen\n {12}return\n {8}\}\n {4}\}\n {4}if LevelIs Load_MainMenu \{/,
    );
    assert.doesNotMatch(out.text.slice(out.text.indexOf("script other")), /ported_career_menu_open/);
});

test("no HUD shown in a career's front end (round T3SHOP)", () => {
    const text = 'script show_panel_stuff {\n    printf "x" \n} \n';
    assert.equal(
        addFrontEndHudGate(text),
        'script show_panel_stuff {\n    if (ported_career_front_end_up = 1) {\n        hide_panel_stuff\n        return\n    }\n    printf "x" \n} \n',
    );
    assert.throws(() => addFrontEndHudGate("script other {\n}\n"));
});

test("story unlock: a story career's levels open by its chapters (round THUG1CAREER)", () => {
    assert.equal(unlockText({ kind: "story", chapter: 0, open: true }), "unlock=start");
    assert.equal(unlockText({ kind: "story", chapter: 3, open: false }), "unlock=story");
    const story: Career = {
        ...CAREER,
        id: "thug1",
        flow: "story",
        story: {
            tables: {
                CHAPTER_GOALS: "thug1_CHAPTER_GOALS",
                CHAPTER_NUM_GOALS_TO_COMPLETE: "thug1_CHAPTER_NUM_GOALS_TO_COMPLETE",
                CHAPTER_COMPLETION_SCRIPTS: "thug1_CHAPTER_COMPLETION_SCRIPTS",
                CHAPTER_STATUS: "thug1_CHAPTER_STATUS",
            },
            chapters: [
                {
                    title: "HOMETOWN HIJINKS",
                    description: "Clear your head.",
                    level: "nj",
                    level_title: "NEW JERSEY",
                    num: 1,
                    open: true,
                    stages: [
                        { needed: 1, completion_script: "s", goals: [{ text: "Help Eric", goal: "NJ_Goal_Collect5" }] },
                    ],
                },
                {
                    title: "JOIN A TEAM",
                    description: "",
                    level: null,
                    level_title: "SPONSOR PICK",
                    num: 10,
                    open: false,
                    stages: [{ needed: 1, completion_script: null, goals: [{ text: "Join Zero" }] }],
                },
            ],
        },
        difficulty: {
            rows: [
                { text: "Too Easy", dif: -1, description: "Easy physics" },
                { text: "Normal", dif: 1, description: "Challenging" },
            ],
            too_easy_flags: ["DIFFICULTY_MODE_TOO_EASY"],
        },
        levels: [
            { ...CAREER.levels[0]!, level: "nj", unlock: { kind: "story", chapter: 0, open: true } },
            { ...CAREER.levels[1]!, level: "ny", unlock: { kind: "story", chapter: 3, open: false } },
        ],
    };
    const global = careersGlobal([story]);
    // (played in the career's mode, as a career flow; a closed story level waits for its flag)
    assert.match(global, /flag=ported_career_open_nj unlock=start /);
    assert.match(global, /flag=ported_career_open_ny unlock=story /);
    assert.doesNotMatch(global, /portedclassic/);
    // (a level the story doesn't name: its source flag in place of a chapter)
    const hh = {
        ...CAREER.levels[1]!,
        level: "hh",
        unlock: { kind: "story" as const, flag: "LEVEL_UNLOCKED_SE", open: false },
    };
    assert.match(
        careersGlobal([{ ...story, levels: [...story.levels, hh] }]),
        /flag=ported_career_open_hh unlock=story /,
    );
});

test("story entry (round T1STORY): the story's tables, its chapters with their levels' load scripts, the difficulty", () => {
    const story: Career = {
        ...CAREER,
        id: "thug1",
        flow: "story",
        story: {
            tables: { CHAPTER_GOALS: "thug1_CHAPTER_GOALS" },
            menu: { script: "thug1_create_chapter_menu", chapter: "thug1_current_chapter" },
            chapters: [
                {
                    title: "ONE",
                    description: "d",
                    level: "nj",
                    level_title: "NEW JERSEY",
                    num: 1,
                    open: true,
                    stages: [{ needed: 2, completion_script: null, goals: [{ text: "A", goal: "g_a", final: true }] }],
                },
                { title: "TWO", description: "", level: null, level_title: "X", num: 2, open: false, stages: [] },
            ],
        },
        difficulty: { rows: [{ text: "Sick", dif: 2, description: "Hard" }], too_easy_flags: ["F"] },
        levels: [{ ...CAREER.levels[0]!, level: "nj", load_script: "Load_nj" }],
    };
    const text = storyEntryText(story);
    assert.match(
        text,
        /^ story=\{tables=\{CHAPTER_GOALS=thug1_CHAPTER_GOALS\} chapters=\[\{load=Load_nj open=1 title="ONE"/,
    );
    assert.match(text, /stages=\[\{needed=2 goals=\[\{text="A" goal=g_a final\}\]\}\]\}/);
    assert.match(text, /\{load=none open=0 title="TWO"/);
    assert.match(text, / difficulty=\{rows=\[\{text="Sick" dif=2 description="Hard"\}\] too_easy_flags=\[F\]\}$/);
    assert.match(text, / menu=\{create=thug1_create_chapter_menu chapter=thug1_current_chapter\}\} difficulty=/);
    assert.equal(storyEntryText(CAREER), "");
    // (its VIEW GOALS: the story's chapter menu)
    assert.match(
        REPLAY_SCRIPTS,
        /pad_choose_script=ported_career_story_menu pad_choose_params=\{menu_script=<menu_script>\}/,
    );
    assert.ok(careersGlobal([story]).includes(text));
});

test("withStoryGoalManager (round T1STORY): init_goal_manager places the goals first and plays the last stage after", () => {
    const levels = [
        "script init_goal_manager {",
        "    GoalManager_LevelLoad ",
        "    GoalManager_UpdateFamilyTrees ",
        "    GoalManager_InitializeAllGoals ",
        "    GoalManager_SetCanStartGoal 1 ",
        "}",
        "script other {",
        "    GoalManager_UpdateFamilyTrees ",
        "    GoalManager_InitializeAllGoals ",
        "}",
        "",
    ].join("\n");
    const out = withStoryGoalManager(levels);
    assert.match(
        out,
        /GoalManager_LevelLoad \n {4}ported_career_story_place_goals\n {4}GoalManager_UpdateFamilyTrees\n {4}GoalManager_InitializeAllGoals\n {4}ported_career_story_level_loaded\n {4}GoalManager_SetCanStartGoal/,
    );
    // (only init_goal_manager's)
    assert.equal(out.split("ported_career_story_place_goals").length, 2);
});

test("story Create-a-Skater (round T1CAS): a story with its game's Create-a-Skater makes its skater there - one entry, one hook", () => {
    const text = addToFrontEnd(FRONT_END, [CAREER]);
    const skater = /script newfe_ported_career_story_skater \{\n[\s\S]*?\n\}\n/.exec(text)?.[0] ?? "";
    // (the career's cas_set decides: its Create-a-Skater, else THUG2's skater select as before)
    assert.ok(skater.indexOf("cas_set {\n        ported_career_story_cas\n        return") > 0);
    assert.ok(skater.indexOf("ported_career_story_cas") < skater.indexOf("launch_select_skater_menu"));
    // (its Create-a-Skater in Levels.qb: any level may open it - round T1CUT2, THUG1's CAS room)
    const levels = addToLevels(LEVELS, [CAREER]);
    assert.ok(!text.includes("script ported_career_story_cas {"));
    assert.match(levels, /script ported_career_story_cas \{\n[\s\S]*?load_pro_skater profile=0 skater=0 name=custom\n/);
    // (its create options: EDIT CURRENT the career's CAS, DONE the hook point, the rows not ported yet not focusable)
    assert.match(levels, /text="EDIT CURRENT" id=menu_newfe_story_cas_edit pad_choose_script=ported_career_cas_open\n/);
    assert.match(levels, /text="DONE" id=menu_newfe_story_cas_done pad_choose_script=ported_career_story_cas_done\n/);
    assert.match(levels, /text="DESIGN DECK" id=menu_newfe_story_cas_deck not_focusable\n/);
    assert.match(
        levels,
        /script ported_career_story_cas_done \{\n[\s\S]*?PortedCareer_Save\n[\s\S]*?ported_career_story_play\n\}/,
    );
    // (the CAS's exit comes back to the create options while the story's CAS is open)
    assert.match(
        addToLevels(LEVELS, [CAREER]),
        /script ported_career_cas_close \{\n {4}ported_career_cas_leave\n[\s\S]*?if \(ported_career_story_cas_open = 1\) \{\n {8}ported_career_story_cas_menu\n {8}return\n/,
    );
});

test("new story (round T1CUT2): its start level, its cinematics by level, its Create-a-Skater going on with the source's script", () => {
    const story: Career = {
        ...CAREER,
        id: "thug1",
        flow: "story",
        story: {
            tables: {},
            chapters: [
                { title: "ONE", description: "", level: "nj", level_title: "NJ", num: 1, open: true, stages: [] },
            ],
            new_story: {
                start: "Load_bed",
                global: "in_cinematic_sequence",
                after_cas: "show_intro_2",
                cas_spawns: ["set_cas_cam"],
                cas_exit: "exit_cas",
                cinematics: [{ load_script: "Load_bed", script: "thug1_new_story_load_cas" }],
                levels: [{ ...CAREER.levels[0]!, level: "bed", load_script: "Load_bed", goals: [], frontend_level: 1 }],
            },
        },
        levels: [{ ...CAREER.levels[0]!, level: "nj", load_script: "Load_nj" }],
    };
    const text = storyEntryText(story);
    assert.match(
        text,
        / new_story=\{start=Load_bed after_cas=show_intro_2 cas_spawns=\[set_cas_cam\] cinematics=\[\{load=Load_bed cinematic=thug1_new_story_load_cas\}\] levels=\[\{level="bed" load_script=Load_bed /,
    );
    // (round T1BEDROOM: the start level is the career's front end, as its game's level structure says)
    assert.match(text, /levels=\[\{level="bed" load_script=Load_bed [^}]* frontend_level=1/);
    const front = addToFrontEnd(FRONT_END, [story]);
    // (a new story begins in its start level with the sequence's global set; without one, as before)
    assert.match(front, /if ChecksumEquals a=<career> b=thug1 \{\n {8}change in_cinematic_sequence=1\n {4}\}/);
    assert.match(front, /script ported_career_new_story \{[\s\S]*?ported_career_play level=\(<new_story>\.start\)\n\}/);
    assert.match(front, /new_story \{\n {12}ported_career_new_story career=<career>\n {12}return/);
    assert.match(
        addToLevels(LEVELS, [CAREER]),
        /script ported_career_story_cas_done \{[\s\S]*?ported_career_story_cas_next career=[\s\S]*?<next>\n[\s\S]*?ported_career_story_play\n\}/,
    );
    // (round T1PAUSE: in the sequence its Done goes on with after_cas, outside it - the CAS room loaded from the pause
    // menu - with cas_exit, by the sequence's global as THUG1's create_pre_cas_menu tests it)
    assert.match(
        storyCasNextScript([story]),
        /script ported_career_story_cas_next \{\n {4}if ChecksumEquals a=<career> b=thug1 \{\n {8}if \(in_cinematic_sequence = 1\) \{\n {12}return next=show_intro_2\n {8}\} else \{\n {12}return next=exit_cas\n/,
    );
    // (round T1BEDROOM: the create options spawn what the source's menu spawned - THUG1's set_cas_cam - each time they open)
    assert.match(
        addToLevels(LEVELS, [CAREER]),
        /script ported_career_story_cas_menu \{[\s\S]*?roundbar_menu_finish[^\n]*\n(?: {4}\/\/[^\n]*\n)* {4}ported_career_story_cas_spawns\n/,
    );
    assert.match(
        addToLevels(LEVELS, [CAREER]),
        /spawns = \(\(<story>\.new_story\)\.cas_spawns\)[\s\S]*?spawnscript <spawn>/,
    );
    assert.ok(!addToFrontEnd(FRONT_END, [CAREER]).includes("change in_cinematic_sequence"));
});

test("streamPacksBeside: the staging folder's stream packs (a folder with pcm.wad), not its music (round T1VOICE)", () => {
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), "packs-"));
    try {
        fs.mkdirSync(path.join(staging, "careers"));
        assert.deepEqual(streamPacksBeside(path.join(staging, "careers")), []);
        fs.mkdirSync(path.join(staging, "streams", "thug1"), { recursive: true });
        fs.mkdirSync(path.join(staging, "streams", "music"), { recursive: true });
        fs.writeFileSync(path.join(staging, "streams", "thug1", "pcm.wad"), "");
        fs.writeFileSync(path.join(staging, "streams", "music", "0badf00d.bik"), "");
        assert.deepEqual(streamPacksBeside(path.join(staging, "careers")), ["thug1"]);
    } finally {
        fs.rmSync(staging, { recursive: true, force: true });
    }
});

// (round TWINTH6) a source whose level load names no GameFlow keeps the change-level flow: the hand-over kept out
test("the level load's game-flow hand-over: the source's own rule (TWINTH6)", () => {
    const name = (n: string): number[] => {
        const b = Buffer.alloc(4);
        b.writeUInt32LE(qb.checksum(n));
        return [0x16, ...b];
    };
    const file = (script: string, ...body: number[][]): Uint8Array =>
        Uint8Array.from([0x01, 0x23, ...name(script), 0x01, ...body.flatMap((l) => [...l, 0x01]), 0x24, 0x01, 0x00]);
    const none = Uint8Array.from([0x00]);
    // load_level decides (THUG1's names GameFlow, THPS4's not)
    assert.equal(
        levelLoadHandsOverFlow(file("load_level", [...name("GameFlow"), ...name("StandardGameFlow")]), null, "thug1"),
        true,
    );
    assert.equal(levelLoadHandsOverFlow(file("load_level", name("UnPauseGame")), null, "thps4"), false);
    // no load_level (THPS3): the gameflow.qb scripts that call LoadRequestedLevel
    const flow = file("ChangeLevelGameFlow", name("LoadRequestedLevel"), name("ReinsertSkaters"));
    assert.equal(levelLoadHandsOverFlow(none, flow, "thps3"), false);
    assert.equal(levelLoadHandsOverFlow(none, file("x", name("GameFlow")), "thps3"), null);
    assert.equal(levelLoadHandsOverFlow(none, null, "thps3"), null);
    const levels =
        "script load_level {\n    if gotparam viewer_mode {\n        gameflow StandardGameFlowToggleView \n    } else {\n" +
        "        gameflow StandardGameFlow \n    }\n}\n";
    assert.equal(withLevelFlowKept(levels, []), levels);
    const kept = withLevelFlowKept(levels, ["thps3", "thps4"]);
    assert.match(
        kept,
        / {8}if ! PortedCareer_Active career=thps3 \{\n {12}if ! PortedCareer_Active career=thps4 \{\n {16}gameflow StandardGameFlow\n {12}\}\n {8}\}\n/,
    );
    assert.match(kept, /gameflow StandardGameFlowToggleView\n/);
});
