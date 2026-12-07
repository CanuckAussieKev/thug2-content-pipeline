// NOT ORIGINAL - THUGPRO's host flags and host scripts in the data overlay (THUGPRO compat register TP-R17; the game's
// side: the decomp's src/game/online/remote_flags.h and thugpro_peer.h).
//
// A THUGPRO host tells its players about its game with two kinds of message THUG2's scripts can't follow:
//   - toggle cheat (0x7F) with flag NAMES THUG2 hasn't: its host rules (SERVER_NO_WHORE, SERVER_CHEAT_*), its
//     auto-server state (FLAG_AUTO_*), its level options and pro sets (SERVER_LEVEL_CHANGE_0n_ON, SERVER_PROSETn_GEO_ON,
//     SERVER_G_COMP_GEO_ON - the game applies those itself) and its tag scoring (FLAG_TOGGLE_GRAFF_MODE);
//   - run script (0x48) naming scripts of its own: its server messages, its auto-server's break timer and games
//     counter, the firefight's projectile and the scavenger hunt's pickup.
// This module defines those names here (the flags as session flags - the game keeps flags from 512 apart from the
// save, career.h) and our own scripts for what each does, written from what THUGPRO's do:
//   - client_toggle_cheat as THUGPRO's (a flag already on isn't set again) plus the host rules' effects;
//   - tag scoring: a client takes the host's flag when a score challenge or elimiskate round starts, a host its own
//     choice (the host options' new Scoring item, Points / Tags); either scores tags (the mode's should_modulate_color);
//   - the host rules: no manual friction tricks (SERVER_NO_WHORE), no revert speed loss, the old school special
//     meter. THUGPRO's air shuffle, boost plant and butt slap are its own tricks - THUG2 has none to turn off;
//   - the 0x48 scripts (the game admits only these, with their parameters checked: remote_scripts.cpp).
// Each edit is anchored on the game's own script text and throws when the text isn't there (strict) - the Anteara
// Mod's files go through tolerant() instead (skipped, with a line in the output, when the mod changed the place).

export type Edit = (text: string) => string;

// THUGPRO's flag numbers (its thugpro_globals.q). Only names travel; the numbers are this overlay's own (all past
// the save's 512 flags: session flags, cleared when a network game is left).
export const FLAG_NUMBERS: ReadonlyArray<readonly [string, number]> = [
    ["SERVER_LEVEL_CHANGE_01_ON", 550],
    ["SERVER_LEVEL_CHANGE_02_ON", 551],
    ["SERVER_LEVEL_CHANGE_03_ON", 552],
    ["SERVER_LEVEL_CHANGE_04_ON", 553],
    ["SERVER_LEVEL_CHANGE_05_ON", 554],
    ["SERVER_LEVEL_CHANGE_06_ON", 555],
    ["SERVER_NO_WHORE", 561],
    ["SERVER_CHEAT_NO_REVERT_SPEED_LOSS", 562],
    ["SERVER_CHEAT_DISABLE_AIRSHUFFLE", 581],
    ["SERVER_CHEAT_DISABLE_BOOSTPLANT", 582],
    ["SERVER_CHEAT_OLDSCHOOL_SPECIAL", 583],
    ["SERVER_CHEAT_DISABLE_BUTTSLAP", 584],
    ["SERVER_G_COMP_GEO_ON", 585],
    ["SERVER_PROSET1_GEO_ON", 586],
    ["SERVER_PROSET2_GEO_ON", 587],
    ["SERVER_PROSET3_GEO_ON", 588],
    ["SERVER_PROSET4_GEO_ON", 589],
    ["SERVER_PROSET5_GEO_ON", 590],
    ["SERVER_PROSET6_GEO_ON", 591],
    ["SERVER_PROSET7_GEO_ON", 592],
    ["SERVER_LEVEL_CHANGE_07_ON", 593],
    ["SERVER_LEVEL_CHANGE_08_ON", 594],
    ["FLAG_AUTO_SERVER_MODE", 601],
    ["FLAG_AUTO_LEVEL_MODE", 603],
    ["FLAG_AUTO_GAME_MODE", 604],
    ["FLAG_TOGGLE_GRAFF_MODE", 16024],
];

const CHEATS = "scripts\\game\\misc\\cheats.qb";
const SCORE_CHALLENGE = "scripts\\game\\net\\scorechallenge.qb";
const ELIMISKATE = "scripts\\game\\net\\elimiskate.qb";
const NET = "scripts\\game\\net\\net.qb";
const GROUND_TRICKS = "scripts\\game\\skater\\groundtricks.qb";
const MANUAL_TRICKS = "scripts\\game\\skater\\manualtricks.qb";

function insertAt(text: string, at: number, insert: string): string {
    return text.slice(0, at) + insert + text.slice(at);
}
function indexOrThrow(text: string, anchor: string, file: string, from = 0): number {
    const at = text.indexOf(anchor, from);
    if (at < 0) throw new Error(`thugpro_net: ${file} has no ${JSON.stringify(anchor.trim().slice(0, 60))}`);
    return at;
}
function replaceOnce(text: string, anchor: string, by: string, file: string): string {
    const at = indexOrThrow(text, anchor, file);
    return text.slice(0, at) + by + text.slice(at + anchor.length);
}
// The body's first line of `script <name> {` - where a call goes first.
function scriptStart(text: string, name: string, file: string): number {
    const head = `script ${name} {`;
    const at = indexOrThrow(text, `${head}\n`, file);
    return at + head.length + 1;
}

const FLAG_GLOBALS = FLAG_NUMBERS.map(([name, n]) => `${name} = ${n}`).join("\n");

// cheats.qb: the flags, client_toggle_cheat, the rules' effects, the 0x48 scripts.
const CHEATS_ADDED = `
${FLAG_GLOBALS}
GraffMode = 0
thugpro_tag_scoring = 0
AutoServer_CurrentTime = 0
AutoLevel_GamesPlayed = 0
AutoLevel_TotalGamesToPlay = 5
firefight_projectile_type = fireball
TP_Scavenger_Hunt_Model = TP_Scavenger_Hunt_Model_Coin
script thugpro_host_flag_changed {
    if GetGlobalFlag flag=SERVER_CHEAT_OLDSCHOOL_SPECIAL {
        change NewSpecial=0
    } else {
        change NewSpecial=1
    }
    if ! GetGlobalFlag flag=FLAG_AUTO_SERVER_MODE {
        thugpro_break_timer_hide
    }
}
script _Server_ShowMessage {
    create_net_panel_message text=<msg>
}
script _Server_ShowMessage_ClientOnly {
    if ! IsHost {
        create_net_panel_message text=<msg>
    }
}
script BroadcastBreakTime_Update {
    if IsHost {
        return
    }
    change AutoServer_CurrentTime=<time>
    if GetGlobalFlag flag=FLAG_AUTO_SERVER_MODE {
        thugpro_break_timer_show time=<time>
    } else {
        thugpro_break_timer_hide
    }
}
script BroadcastSetGamesPlayed {
    if ! IsHost {
        change AutoLevel_GamesPlayed=<games>
    }
}
script BroadcastSetGamesToPlay {
    if ! IsHost {
        change AutoLevel_TotalGamesToPlay=<games>
    }
}
script thugpro_break_timer_show {
    if (<time> < 1) {
        thugpro_break_timer_hide
        return
    }
    if GetGlobalFlag flag=FLAG_AUTO_LEVEL_MODE {
        FormatText TextName=timer_text "NEXT GAME IN %t  -  GAME %a OF %b" t=<time> a=(AutoLevel_GamesPlayed + 1) b=(AutoLevel_TotalGamesToPlay)
    } else {
        FormatText TextName=timer_text "NEXT GAME IN %t" t=<time>
    }
    if ScreenElementExists id=thugpro_break_timer {
        SetScreenElementProps id=thugpro_break_timer text=<timer_text>
    } else {
        SetScreenElementLock id=root_window off
        CreateScreenElement {
            type=TextElement
            parent=root_window
            id=thugpro_break_timer
            font=dialog
            text=<timer_text>
            pos=(320.0, 34.0)
            just=[center center]
            scale=0.75
            rgba=[204 51 0 120]
            z_priority=1000
        }
    }
}
script thugpro_break_timer_hide {
    if ScreenElementExists id=thugpro_break_timer {
        DestroyScreenElement id=thugpro_break_timer
    }
}
script firefight_set_projectile_type {
    if GotParam value {
        change firefight_projectile_type=<value>
    }
}
script ScavengerHunt_set_pickup_model {
    if GotParam value {
        change TP_Scavenger_Hunt_Model=<value>
    }
}
script thugpro_tag_scoring_begin {
    if ! IsHost {
        if GetGlobalFlag flag=FLAG_TOGGLE_GRAFF_MODE {
            change GraffMode=1
        } else {
            change GraffMode=0
        }
    }
    if IsTrue GraffMode {
        OverrideGameModeOptions should_modulate_color=1
    } else {
        thugpro_tag_scoring_pause
    }
}
script thugpro_tag_scoring_pause {
    if GameModeEquals should_modulate_color {
        OverrideGameModeOptions should_modulate_color=0
    }
}
script thugpro_host_tag_scoring {
    change GraffMode=0
    if InNetGame {
        if IsTrue thugpro_tag_scoring {
            GetPreferenceChecksum pref_type=network game_type
            if (<checksum> = netscorechallenge) {
                change GraffMode=1
            }
            if (<checksum> = netelimiskate) {
                change GraffMode=1
            }
        }
    }
}
script thugpro_toggle_tag_scoring {
    if IsTrue thugpro_tag_scoring {
        change thugpro_tag_scoring=0
    } else {
        change thugpro_tag_scoring=1
    }
    create_network_game_options_menu <...>
}
script thugpro_tag_scoring_menu_item {
    if IsTrue thugpro_tag_scoring {
        scoring_text = "Tags"
    } else {
        scoring_text = "Points"
    }
    if GotParam end_run {
        theme_menu_add_item text="Scoring:" extra_text=<scoring_text> id=menu_network_host_options_tag_scoring pad_choose_script=thugpro_toggle_tag_scoring pad_choose_params={end_run}
    } else {
        theme_menu_add_item text="Scoring:" extra_text=<scoring_text> id=menu_network_host_options_tag_scoring pad_choose_script=thugpro_toggle_tag_scoring
    }
}
`;

// (the decompiler ends each statement line with a space)
const OLD_TOGGLE = [
    "script client_toggle_cheat {",
    "    if GotParam on {",
    "        SetGlobalFlag flag=<cheat_flag> ",
    "    } else {",
    "        UnSetGlobalFlag flag=<cheat_flag> ",
    "    } ",
    "} ",
].join("\n");
const NEW_TOGGLE = `script client_toggle_cheat {
    if GotParam on {
        if GetGlobalFlag flag=<cheat_flag> {
            return
        }
        SetGlobalFlag flag=<cheat_flag>
    } else {
        UnSetGlobalFlag flag=<cheat_flag>
    }
    thugpro_host_flag_changed
} `;

export function cheatsEdit(text: string): string {
    return `${replaceOnce(text, OLD_TOGGLE, NEW_TOGGLE, CHEATS)}\n${CHEATS_ADDED}`;
}

// Score challenge: tags or points as the round starts.
export function scoreChallengeEdit(text: string): string {
    return insertAt(
        text,
        scriptStart(text, "goal_scorechallenge_activate", SCORE_CHALLENGE),
        "    thugpro_tag_scoring_begin\n",
    );
}

// Elimiskate: each round as it starts; not between rounds (THUGPRO's expire / break / interval).
export function elimiskateEdit(text: string): string {
    let out = insertAt(
        text,
        scriptStart(text, "goal_elimiskate_activate", ELIMISKATE),
        "    thugpro_tag_scoring_begin\n",
    );
    for (const name of [
        "goal_elimiskate_expire",
        "goal_elimiskate_break_period_activate",
        "goal_elimiskate_interval_activate",
    ])
        out = insertAt(out, scriptStart(out, name, ELIMISKATE), "    thugpro_tag_scoring_pause\n");
    return out;
}

// net.qb: the host's tag scoring decided as the game starts (before the start info: the game sends the flag with
// it), and the host options' Scoring item for score challenge and elimiskate.
export function netEdit(text: string): string {
    let out = insertAt(text, scriptStart(text, "chosen_start_game", NET), "    thugpro_host_tag_scoring\n");
    const ready = `            theme_menu_add_item text="Ready" id=menu_network_host_options_ready`;
    const options = scriptStart(out, "create_network_game_options_menu", NET);
    for (const mode of ["netscorechallenge", "netelimiskate"]) {
        const at = indexOrThrow(out, `        case ${mode} {\n`, NET, options);
        const before = indexOrThrow(out, ready, NET, at);
        out = insertAt(out, before, "            thugpro_tag_scoring_menu_item <...>\n");
    }
    return out;
}

// The host rules (the flags are clear unless a host set them: the game's own behaviour).
const REVERT_FRICTION = "    SetSpecialFriction [0, 0, 5, 10, 15, 25] duration=0.667 \n";
export function groundTricksEdit(text: string): string {
    return replaceOnce(
        text,
        REVERT_FRICTION,
        `    if ! GetGlobalFlag flag=SERVER_CHEAT_NO_REVERT_SPEED_LOSS {\n    ${REVERT_FRICTION}    }\n`,
        GROUND_TRICKS,
    );
}
const MANUAL_FRICTION = "        SetRollingFriction <Friction> \n";
export function manualTricksEdit(text: string): string {
    // (SERVER_NO_WHORE: the manuals that speed the skater up - friction -5 / -50 - roll with the default friction)
    return replaceOnce(
        text,
        MANUAL_FRICTION,
        `        if GetGlobalFlag flag=SERVER_NO_WHORE {
            if (<Friction> = -5) {
                Friction = \`default\`
            }
            if (<Friction> = -50) {
                Friction = \`default\`
            }
        }
${MANUAL_FRICTION}`,
        MANUAL_TRICKS,
    );
}

export const EDITS: ReadonlyMap<string, Edit> = new Map<string, Edit>([
    [CHEATS, cheatsEdit],
    [SCORE_CHALLENGE, scoreChallengeEdit],
    [ELIMISKATE, elimiskateEdit],
    [NET, netEdit],
    [GROUND_TRICKS, groundTricksEdit],
    [MANUAL_TRICKS, manualTricksEdit],
]);

// The same edits for files another script set (Anteara Mod) changed: a place it moved is left as the mod has it,
// reported through `report`.
export function tolerant(report: (line: string) => void): Map<string, Edit> {
    return new Map(
        [...EDITS].map(([file, edit]) => [
            file,
            (text: string) => {
                try {
                    return edit(text);
                } catch (e) {
                    report(`THUGPRO host flags: ${file} left as it is (${(e as Error).message})`);
                    return text;
                }
            },
        ]),
    );
}
