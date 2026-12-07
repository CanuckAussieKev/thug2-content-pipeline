// NOT ORIGINAL - unit tests of thugpro_net.ts (THUGPRO's host flags and host scripts in the overlay), on script text
// shaped as the decompiler writes the game's (each statement line ends with a space).

import * as assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import {
    cheatsEdit,
    EDITS,
    elimiskateEdit,
    FLAG_NUMBERS,
    groundTricksEdit,
    manualTricksEdit,
    netEdit,
    scoreChallengeEdit,
    tolerant,
} from "./thugpro_net.ts";

const lines = (...l: string[]): string => `${l.join("\n")}\n`;

const CHEATS = lines(
    "CHEAT_MOON = CHEAT_ON_9 ",
    "script client_toggle_cheat {",
    "    if GotParam on {",
    "        SetGlobalFlag flag=<cheat_flag> ",
    "    } else {",
    "        UnSetGlobalFlag flag=<cheat_flag> ",
    "    } ",
    "} ",
    "script toggle_cheat {",
    "} ",
);

test("the flags: past the save's 512, one number each, the names the game's table has", () => {
    const numbers = FLAG_NUMBERS.map(([, n]) => n);
    assert.ok(numbers.every((n) => n >= 512 && n <= 0xffff));
    assert.equal(new Set(numbers).size, numbers.length);
    // (the game's remote_flags.cpp lists these by checksum)
    assert.equal(checksum("FLAG_TOGGLE_GRAFF_MODE") >>> 0, 0xaebbae47);
    assert.equal(checksum("SERVER_NO_WHORE") >>> 0, 0xcb057400);
});

test("cheats: client_toggle_cheat as THUGPRO's, the flags and the host scripts added", () => {
    const out = cheatsEdit(CHEATS);
    assert.match(out, /if GetGlobalFlag flag=<cheat_flag> \{\n\s+return/);
    assert.match(out, /thugpro_host_flag_changed\n\} /);
    for (const [name, n] of FLAG_NUMBERS) assert.ok(out.includes(`${name} = ${n}\n`), name);
    for (const script of [
        "_Server_ShowMessage",
        "_Server_ShowMessage_ClientOnly",
        "BroadcastBreakTime_Update",
        "BroadcastSetGamesPlayed",
        "BroadcastSetGamesToPlay",
        "firefight_set_projectile_type",
        "ScavengerHunt_set_pickup_model",
    ])
        assert.ok(out.includes(`script ${script} {`), script);
    assert.ok(out.includes("script toggle_cheat {"), "the rest kept");
    assert.throws(() => cheatsEdit("script client_toggle_cheat {\n}\n"), /client_toggle_cheat/);
});

test("score challenge and elimiskate: tag scoring at each round's start, not between rounds", () => {
    const sc = scoreChallengeEdit(lines("script goal_scorechallenge_activate {", "    ResetScore ", "} "));
    assert.match(sc, /activate \{\n {4}thugpro_tag_scoring_begin\n {4}ResetScore/);
    const names = [
        "goal_elimiskate_activate",
        "goal_elimiskate_expire",
        "goal_elimiskate_break_period_activate",
        "goal_elimiskate_interval_activate",
    ];
    const el = elimiskateEdit(lines(...names.flatMap((n) => [`script ${n} {`, '    printf "x" ', "} "])));
    assert.match(el, /goal_elimiskate_activate \{\n {4}thugpro_tag_scoring_begin\n/);
    assert.equal(el.split("thugpro_tag_scoring_pause").length - 1, 3);
});

test("net: the host's choice as the game starts, the Scoring item in score challenge's and elimiskate's options", () => {
    const ready =
        '            theme_menu_add_item text="Ready" id=menu_network_host_options_ready pad_choose_script=chosen_host_game ';
    const text = lines(
        "script chosen_start_game {",
        "    LoadPendingPlayers ",
        "} ",
        "script create_network_game_options_menu {",
        "    switch <checksum>",
        "        case netscorechallenge {",
        "            GetPreferenceString pref_type=<prefs> target_score ",
        ready,
        "        }",
        "        case netctf {",
        ready,
        "        }",
        "        case netelimiskate {",
        ready,
        "        }",
        "    endswitch",
        "} ",
    );
    const out = netEdit(text);
    assert.match(out, /chosen_start_game \{\n {4}thugpro_host_tag_scoring\n/);
    assert.equal(out.split("thugpro_tag_scoring_menu_item <...>").length - 1, 2);
    assert.match(out, /case netctf \{\n {12}theme_menu_add_item text="Ready"/, "other modes unchanged");
});

test("the host rules: the game's friction unchanged while the flags are clear", () => {
    const g = groundTricksEdit(
        lines(
            "    ClearException Ollied ",
            "    SetSpecialFriction [0, 0, 5, 10, 15, 25] duration=0.667 ",
            "    CanKickOff ",
        ),
    );
    assert.match(g, /if ! GetGlobalFlag flag=SERVER_CHEAT_NO_REVERT_SPEED_LOSS \{\n {8}SetSpecialFriction/);
    const m = manualTricksEdit(lines("    if GotParam Friction {", "        SetRollingFriction <Friction> ", "    } "));
    assert.match(m, /if GetGlobalFlag flag=SERVER_NO_WHORE \{[\s\S]*\n {8}SetRollingFriction <Friction> \n/);
});

test("Anteara Mod's files: a place the mod moved is reported, the file left as it is", () => {
    const reported: string[] = [];
    const edits = tolerant((line) => reported.push(line));
    assert.equal(edits.size, EDITS.size);
    const odd = "script something_else {\n} \n";
    for (const [, edit] of edits) assert.equal(edit(odd), odd);
    assert.equal(reported.length, EDITS.size);
});
