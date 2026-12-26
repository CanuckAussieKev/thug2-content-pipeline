import assert from "node:assert/strict";
import { test } from "node:test";
import * as levelPause from "thug2-level-converter-core/level_port/level_pause.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import {
    addCareerPauseMenu,
    addCompetitionEnd,
    addEditTricksMidRun,
    PAUSE_LISTS,
    PAUSE_MISSING,
    pauseArray,
    pauseEntryText,
    pauseScreens,
    pauseScripts,
} from "./career_pause.ts";
import {
    emptyDefinitions,
    LEVEL_MENU_HOST,
    levelMenuHosts,
    pauseMenuScreens,
    pauseMenuScripts,
    readHosts,
} from "./career_resolution.ts";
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

// (round FSMENUS, D-189) Outside a ported career the pause menu is THUG2's, unchanged: the hook builds only a career's
// list, the tools stay in THUG2's menu where they were, and no level list, End Run or tools script is made.
test("outside a career the pause menu is THUG2's: no level list, End Run or tools script (round FSMENUS)", () => {
    const frame = `script create_pause_menu {\n    add_music_track_text pos=(575.0, 320.0) \n${TOOLS}    add_roundbar_menu_item text="GAME OPTIONS" \n}\n`;
    const text = addCareerPauseMenu(frame);
    const menu = text.slice(0, text.indexOf("\n}\n") + 3);
    assert.match(menu, /if GameModeEquals is_ported_career \{\n {8}ported_career_pause_menu\n {8}if GotParam made \{/);
    assert.doesNotMatch(menu, /\} else \{/);
    assert.ok(menu.endsWith(`${TOOLS}    add_roundbar_menu_item text="GAME OPTIONS" \n}\n`));
    assert.equal(text.match(/if Tools_Allowed/g)?.length, 1);
    for (const gone of [
        "ported_level_pause_menu",
        "ported_level_pause_item",
        "ported_level_pause_list",
        "ported_level_pause_choose",
        "ported_pause_tools",
        "ported_level_end_run",
        "ported_pause_level_end_run",
    ])
        assert.ok(!text.includes(gone), gone);
    // (a source script's SwitchToMenu shows the career's list in a career - round FSMENUS3: nothing elsewhere)
    const switched = new RegExp(`^script ${levelPause.LEVEL_SWITCH_TO_MENU} \\{[\\s\\S]*?\\n\\}`, "m").exec(text)?.[0];
    assert.ok(switched);
    assert.match(switched, /^script \S+ \{\n {4}if ! GameModeEquals is_ported_career \{\n {8}return\n {4}\}\n/);
    assert.match(switched, /\n {4}create_pause_menu\n\}$/);
});

test("(round FSPAUSE) the pause menu and its items' screens stay THUG2's", () => {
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

// (round FSMENUS, D-189) The level layer keeps THUG2's pause menu and the screens it opens: create_pause_menu's closure
// over the scripts THUG2's menu files define - not past a script of another file.
test("THUG2's pause menu's scripts: its closure over THUG2's menu files; hosts of the level layer (round FSMENUS)", () => {
    const thug2 = emptyDefinitions();
    const define = (name: string, file: string, calls: string[]): void => {
        const k = qb.checksum(name);
        thug2.scripts.set(k, name);
        thug2.files.set(k, file);
        thug2.names.set(k, name);
        thug2.bodies.set(
            k,
            calls.map((c, i) => scriptPort.nameTok(qb.checksum(c), i)),
        );
    };
    define("create_pause_menu", "scripts\\game\\menu\\gamemenu_pause.qb", ["create_options_menu", "helper"]);
    define("create_options_menu", "scripts\\game\\menu\\optionsmenu.qb", ["create_sound_options_menu"]);
    define("create_sound_options_menu", "scripts\\engine\\menu\\sound.qb", []);
    define("helper", "scripts\\game\\goals\\goal_utils.qb", ["deep"]);
    define("deep", "scripts\\game\\menu\\deep.qb", []);
    define("unrelated", "scripts\\game\\menu\\other.qb", []);
    const menus = pauseMenuScripts(thug2);
    assert.deepEqual([...menus].map((k) => thug2.names.get(k)).sort(), [
        "create_options_menu",
        "create_pause_menu",
        "create_sound_options_menu",
    ]);
    const lookup = levelMenuHosts({ get: (n) => (n === "hosted" ? "a host" : undefined), follows: () => true }, menus);
    assert.equal(lookup.get("create_options_menu"), LEVEL_MENU_HOST);
    assert.equal(lookup.get("hosted"), "a host");
    assert.equal(lookup.get("helper"), undefined);
    assert.equal(lookup.follows?.("create_options_menu"), false);
    assert.equal(lookup.follows?.("hosted"), true);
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

test("(round FSMENUS2, D-189) outside a career a run's end shows no source statistics / records screen", () => {
    const screen = /^script ported_level_statistics_screen \{[\s\S]*?\n\}/m.exec(pauseScripts())?.[0];
    assert.ok(screen);
    assert.match(screen, /if ! GameModeEquals is_ported_career \{\n {8}return\n {4}\}/);
    assert.doesNotMatch(screen, /^ +statistics_screen$/m);
});

test("(round FSMENUS2) the pause menu's screens: what makes a menu, runs one or works on what only screens make", () => {
    const thug2 = emptyDefinitions();
    const define = (name: string, body: scriptPort.Tok[]): void => {
        const k = qb.checksum(name);
        thug2.scripts.set(k, name);
        thug2.files.set(k, "scripts\\game\\menu\\gamemenu_pause.qb");
        thug2.names.set(k, name);
        thug2.bodies.set(k, body);
    };
    const n = (w: string, i: number): scriptPort.Tok => {
        thug2.names.set(qb.checksum(w), w);
        return scriptPort.nameTok(qb.checksum(w), i);
    };
    const t = (k: number, i: number): scriptPort.Tok => new scriptPort.Tok(k, Buffer.alloc(0), i);
    define("create_pause_menu", [n("make_menu", 0), t(0x01, 1), n("create_panel_block", 2)]);
    define("make_menu", [n("CreateScreenElement", 0), n("type", 1), t(0x07, 2), n("VMenu", 3)]);
    define("create_panel_block", [n("CreateScreenElement", 0), n("type", 1), t(0x07, 2), n("TextBlockElement", 3)]);
    const menus = pauseMenuScripts(thug2);
    assert.equal(menus.size, 3);
    assert.deepEqual([...pauseMenuScreens(thug2, menus)].map((k) => thug2.names.get(k)).sort(), [
        "create_pause_menu",
        "make_menu",
    ]);
});
