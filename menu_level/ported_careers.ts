// NOT ORIGINAL - the ported careers (round CAREER4): another game's career mode in its converted levels, as its own
// career beside THUG2's story and classic modes. The converters write each career as data - <staging>/careers/<id>.json
// (thug2-thps4-level-converter's careers.ts...); this puts them in the overlay:
//   Levels.qb          `ported_careers` (the careers as one array) and the scripts every mode can reach:
//                      ported_career_level_goals (load_level runs it in place of the level's goals_script in the game
//                      mode portedcareer - one dispatch in THUG2's load_level; any other mode runs goals_script as
//                      before) and ported_career_goal_won (the engine's hook when a career's goal is won: the career's
//                      reward - THPS4's goal point);
//   gamemode.qb        the game mode `portedcareer` (mode_info's entry, mode_portedcareer: career mode's rules with
//                      is_career=0 - THUG2's story never runs - and is_ported_career=1);
//   front end          the new front end's CAREER menu gets an item per career, opening its level list
//                      (newfe_ported_career_menu): open levels to play, locked ones with their price.
// The engine side is the decomp's src/game/skate/ported_career.h (PortedCareer_* commands, the career's own save).
// With no career converted nothing here changes the overlay: the files come out as before.

import * as fs from "node:fs";
import * as path from "node:path";
import { setDropScope } from "thug2-level-converter-core/level_port/drop_audit.ts";
import * as levelPause from "thug2-level-converter-core/level_port/level_pause.ts";
import * as portedLevels from "thug2-level-converter-core/level_port/ported_levels.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { isScriptGlobals } from "thug2-level-converter-core/level_port/qbts/game_files.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { exitWith } from "thug2-level-converter-core/lib/cli.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import * as thps3Messages from "thug2-thps3-level-converter/thps3_levels/thps3_career_scripts.ts";
import * as thps3Pause from "thug2-thps3-level-converter/thps3_levels/thps3_pause.ts";
import type { Retarget } from "../retarget/retarget.ts";
import {
    type BuiltAnims,
    buildAnims,
    engineParticleTextures,
    loadScript,
    ownAnimsMissing,
    SKATER_RIGS,
    writeAnims,
} from "./career_anims.ts";
import { buildCasSet, CAS_RIGS, type CasSet, type Decompile, thug2MenuScripts, writeCasFiles } from "./career_cas.ts";
import { buildThps3CasSet } from "./career_cas_thps3.ts";
import { type CareerCheats, CHEAT_SCRIPTS, careerCheats, careerStateNs, unlockGlobalsText } from "./career_cheats.ts";
import * as careerCutscenes from "./career_cutscenes.ts";
import * as careerDefinitions from "./career_definitions.ts";
import {
    type FlagBits,
    flagBits,
    flagNamesText,
    type NewCareerFlags,
    newCareerFlags,
    newCareerText,
    numbersItsFlags,
    type StartFlags,
    scopedFlagNames,
    startFlags,
    startFlagsText,
} from "./career_flags.ts";
import {
    addCasExitHook,
    addCasPlaceHook,
    addSelectLightsHook,
    addSelectLogoHook,
    addShopPlaceHooks,
    addSkaterLightsHook,
    calledPlace,
    casAnimScripts,
    dropStatsBlockMadeTwice,
    FRONT_END_HOOKS,
    type FrontEndExtras,
    type FrontEndLayer,
    frontEndGotos,
    frontEndLayer,
    frontEndRotationDrawn,
    frontEndStart,
    readSourceScripts,
    type SourceScripts,
} from "./career_front_end.ts";
import {
    appearanceScript,
    asksSkater,
    careerFrontEndLevel,
    careerMenuRows,
    FRONT_END_STARTS,
    frontEndScreens,
    type LevelSelectModels,
    type LevelSelectTv,
    levelSelectModels,
    levelSelectSigns,
    levelSelectTvs,
    RUNS as MENU_RUNS,
    type MenuRow,
    menuReport,
    menuRowsNs,
    menuScreenScripts,
    modeStarts,
    PLACED_AS,
    THPS3_TV_IDLE,
} from "./career_menu.ts";
import {
    auditStarts,
    careerMoves,
    careerRules,
    type MoveRecord,
    movesNs,
    namesSet,
    refusedCommands,
    rulesNs,
    thug2ScriptFiles,
} from "./career_moves.ts";
import { type CareerMovies, careerMovies, MOVIES_SCRIPTS } from "./career_movies.ts";
import {
    addCompetitionEnd,
    LEVEL_PAUSE_GAME_FLOW,
    LEVEL_STATISTICS_SCREEN,
    LEVEL_UNPAUSE_GAME_FLOW,
    LEVEL_UPDATE_RECORDS,
    pauseEntryText,
} from "./career_pause.ts";
import {
    careerPhysics,
    ENGINE_DIFFERENCES,
    type PhysicsProfile,
    statIndexOf,
    withEngineFacts,
} from "./career_physics.ts";
import { readHosts, readThug2, sourceWeights } from "./career_resolution.ts";
import { type CareerSkin, levelSelectPanelEntry, levelSelectSoundsEntry, skinEntry } from "./career_skin.ts";
import { soundFiles } from "./career_sounds.ts";
import { withCallAtEnd } from "./career_special_items.ts";
import {
    buildTrickSet,
    CAS_SKATER_IDLE,
    type CareerRig,
    FRONT_END_SKATER_BOARD_OFF,
    FRONT_END_SKATER_INIT,
    type LayerMessages,
    SHOP_SKATER_IDLE,
    type TrickSet,
} from "./career_tricks.ts";
import * as compSteps from "./comp_steps.ts";
import { countOf, replaceFirst } from "./level_select.ts";
import { type Place, writePlace } from "./overlay_build.ts";
import {
    FIRST_GAP_MESSAGE,
    type HudProfile,
    hudEntry,
    hudScripts,
    PAUSE_HUD,
    picturesFolder,
} from "./ported_career_hud.ts";

export const CAREERS_FOLDER = "careers";
export const GAME_MODES_QB = "scripts\\gamemodes\\gamemode.qb";
export const CLASSIC_MENU_QB = "scripts\\game\\menu\\classic_mode_menu.qb";
export const TIMED_SCORE_RUN_QB = "scripts\\game\\goals\\goal_timed_score_run.qb";
export const COMPETITION_QB = "scripts\\game\\goals\\goal_competition.qb";
export const PANEL_STUFF_QB = "scripts\\game\\menu\\panelstuff.qb";
export const GAP_MENU_QB = "scripts\\game\\menu\\gap_menu.qb";
export const GOAL_UTILITIES_QB = "scripts\\game\\goal_utilities.qb";
// (round FONT2) The file of each THUG2 HUD script a HUD profile has its own of that isn't in panelstuff.qb (round PHYS24:
// THPS4's GoalManager_ShowGoalPoints / HideGoalPoints - goal_utilities.qb; "" a profile script no THUG2 script hands
// over to - PAUSE_HUD, run by the career's pause list).
const HUD_SCRIPT_FILES: Readonly<Record<string, string>> = {
    [FIRST_GAP_MESSAGE]: GAP_MENU_QB,
    GoalManager_ShowGoalPoints: GOAL_UTILITIES_QB,
    GoalManager_HideGoalPoints: GOAL_UTILITIES_QB,
    [PAUSE_HUD]: "",
};
const hudScriptFile = (script: string): string => HUD_SCRIPT_FILES[script] ?? PANEL_STUFF_QB;
// The game modes a career runs in (career-framework.md): career mode's rules (THPS4: free roam, goals from the pros)
// or classic's (two-minute runs - THPS3, CAREER3's R3). Both have is_ported_career=1.
export const CAREER_MODE = "portedcareer";
export const CLASSIC_MODE = "portedclassic";

// An unlock rule's part: spend goal points, N goals won in the listed levels (CAREER3's R1), or the listed levels open
// (THPS4's PreReq_flags: Kona after San Francisco and Alcatraz - CAREER4c). In an `all` rule a points part makes the
// level buyable once every other part holds.
export type Part =
    | { kind: "points"; points: number }
    | { kind: "goals"; goals: number; from: string[] }
    | { kind: "levels_open"; levels: string[] };
// (round C4CASHLVL) a level bought with the career's cash: THPS4's Carnival and Chicago ($15000 each in its secrets
// shop's list) - in the level list's UNLOCK WITH CASH section until bought, the money and the level's flag set in one
// save (PortedCareer_SpendCash). Alone, never a part of an `all` rule.
export type CashUnlock = { kind: "cash"; price: number };
export type Unlock =
    | { kind: "start" }
    | Part
    | CashUnlock
    | { kind: "all"; of: Part[] }
    | { kind: "none"; reason: string }
    | StoryUnlock;
// (round THUG1CAREER) a story career's level (flow "story": THUG1's): opened by the story as it reaches the level's
// first chapter (`chapter`: its index in the story's chapters); `open`: that chapter is open at a new career (THUG1's
// CHAPTER_STATUS). A level the story doesn't name has `flag` in place of `chapter`: the source game's flag that opens
// it (THUG1's level select: Hotter Than Hell's LEVEL_UNLOCKED_SE, set at the story's end). Until the story engine
// (round T1STORY) opens the others, a level that isn't open stays closed (its flag only).
export type StoryUnlock = { kind: "story"; chapter?: number; flag?: string; open: boolean };

export interface CareerLevel {
    level: string;
    load_script: string;
    title: string;
    goals_script: string;
    goals: string[];
    unlock: Unlock;
    source?: string;
    // (CAREER4b) the career's own .qb of the level, loaded only in the career after the level's own: its data path,
    // the global array of career nodes it defines (appended to the level's node array: PortedCareer_AddNodes), and a
    // goal activated once the level has loaded (CAREER3's R4)
    career_qb?: string;
    career_nodes?: string;
    start_goal?: string;
    // (round REACH-T3GOALS) the level's run as its source game ran it (THPS3's - port decision D-146): start_run_script
    // at the level's first run and after each run that ended (THPS3's once_on_startup, StartRunScript), run_script at
    // every run's start (its game flow's career block), end_run_script at the run's end (once_on_exit, EndRunScript) -
    // in place of classic's goal cameras (addToClassicMenu: RUN_START_GATE, END_RUN_GATE). All three or none.
    start_run_script?: string;
    run_script?: string;
    end_run_script?: string;
    // (round THPS3PAUSE) the level is a competition level (THPS3's IsCompetition: its level byte): the pause menu's
    // Restart Comp / End Competition and the goal lists it leaves out are tests of it
    competition?: boolean;
    // (round T1BEDROOM) the level is the career's front end (its game's level structure's frontend_level - THUG1's CAS
    // room, where its create options and Create-a-Skater run): the engine draws no menu skater beside its menus there,
    // the level's own skater stands posed for them (src/game/skate/ported_career.h is_career_front_end)
    frontend_level?: number;
    // (round CAREERUI) what the source game's level screens showed of the level: the goals of each goal tier after the
    // main one (goal_tiers' order - THPS4's pro challenges and Master goals: its level select counted the main goals
    // until the skater turned pro, then the Master goals with them), its stat point pick-ups' and cash icons' career
    // flags (THPS3's five stat points, THPS4's cash icons - got / total), its deck icon's flag (THPS3's level screen
    // "Deck: Yes / No"), and the source game's own words for a level waiting for others (THPS4's PreReq_message)
    tier_goals?: string[][];
    stat_points?: string[];
    cash_icons?: string[];
    deck_flag?: string;
    locked_text?: string;
}

// (round CAREERUI) THPS4's secrets shop (secrets_menu.qb): its lists in order, each item's name, price, description and
// what buying it does - a level (its career flag: the level opens), a skater (made selectable - the roster's is_hidden
// cleared; name2 its name until total_cash has been earned), a cheat (its career flag), a movie (played at once, then in
// the shop's list to watch again) or nothing (an empty list's line). A bought item's flag is the career's own
// (shop_<list>_<n>), kept per career.
export interface ShopItem {
    name: string;
    price: number;
    description: string;
    kind: "level" | "skater" | "cheat" | "movie" | "none";
    level?: string; // kind level: the career level's name
    skater?: string; // kind skater: the roster's name
    name2?: string;
    total_cash?: number;
    cheat?: string; // kind cheat: the cheat flag it turns on (the source game's CHEAT_*)
    cheat_off?: string; // ... and the one it turns off
    movie?: string; // kind movie: the movie's path ("movies\\homiesp1")
}
export interface ShopList {
    title: string;
    items: ShopItem[];
    // (round CAREERPLAY) a row that opens a screen of its game's own instead of the list (THPS4's Clothes and Decks:
    // launch_secret_gear, launch_secret_decks from_secrets): the script - brought with the career's scripts - and the
    // bare names it is passed
    opens?: { script: string; flags: string[] };
}
export interface CareerShop {
    title: string;
    lists: ShopList[];
    source?: string;
    // (round CAREERPLAY) the global its game's shop held 1 while open (THPS4's in_secrets_menu): the screens it opens
    // read it to come back to the shop
    menu_global?: string;
}

export interface Career {
    format: 1;
    id: string;
    title: string;
    game: string;
    // The source game's release year when GAME_RELEASE_YEAR doesn't know the game.
    released?: number;
    points: { kind: "goal_points"; per_goal: number } | { kind: "none" };
    // (round THUG1CAREER) "story": THUG1's chapters and stages (`story`, the converter's data from the source game's own
    // tables; the story engine - round T1STORY - reads it). Played in the career's mode, as "career".
    flow?: "career" | "classic" | "story";
    story?: unknown;
    // (round T1STORY) a story career's difficulty menu at a new career (THUG1's skateshop.qb
    // create_career_difficulty_menu: each row's text, level - dif, -1 TOO EASY: level 0 and too_easy_flags set - and
    // description)
    difficulty?: unknown;
    // (round C3STATS) the career's own skater stats: put on the skater while it runs (THUG2's put aside), saved with
    // its progress; `start` each of THUG2's stats at a new career, `points_available` the stat points to spend then.
    // A career without them plays on THUG2's own stats (THPS4's, for now).
    stats?: CareerStats;
    // (round CAREERPHYSICS) the source game's physics: its physics.qb, staged by the converter beside the career's
    // json (`qb`: the file's name in the careers folder) - made the career's `physics` (career_physics.ts), the
    // source game's skater physics while the career runs. A career without it plays on THUG2's physics.
    physics?: CareerPhysics;
    // (round C4CASH) the career's money - THPS4's: what each goal pays (goal name -> cash, given with the goal's other
    // rewards on its first win) and, in the career's saved progress, the total; its HUD and progress screen show it.
    // A career without it has no cash (THPS3's).
    cash?: CareerCash;
    // (round C4RACE) the prefix the converter gave the source game's goal scripts (THPS4's "thps4_"): the engine starts
    // some goal scripts by name (the race's next waypoint, the horse's next spot, the ped arrow...) - while the career
    // runs it starts the prefixed one where the career has it.
    script_prefix?: string;
    // (round T4GOALS3) the meta button map the source game's PC executable read its text's \m tags through (THPS4 PC:
    // meta_button_map_xbox) - a script array THUG2 has with the same values for the tags the career uses; the engine
    // reads the career's text through it while the career runs, whatever map the glyph style picks for THUG2's own
    // (ported_career.cpp use_career_meta_buttons, port decision D-102). None: THUG2's.
    meta_button_map?: string;
    // (round T4GOALS4) false: the source game's VIEW GOALS listed the goals with no count of those won (THPS4's
    // GoalManager_AddViewGoalsList 0x004EC440 / create_view_goals_menu: each goal's text and record only) - the goals
    // screen shows none while the career runs (ported_career.cpp view_goals_counted). None: counted, as THUG2's.
    view_goals_count?: boolean;
    // (round T3COMP) the source game's script that announces a level opened - THPS3's UnlockNormalLvl, run with
    // S_Name=<the level's title> (the converter puts it in the career's .qb files): the levels a career's goals open
    // are announced by it where the source game did, at the run's end and after a competition's medal
    // (ported_career_show_unlocks), never mid-run. A career without one says "<title> UNLOCKED!" when the level opens.
    unlock_script?: string;
    // (round T3CAS5) the source game's script that gives its secrets (THPS3's Goal_UnlockingSecrets - its own test: every
    // competition's gold and the goals; in the career's .qb files), run at the run's end after the levels opened are
    // announced (ported_career_give_secrets), as THPS3's EndGame runs it.
    secrets_script?: string;
    // (round C4MUSIC) the career's soundtrack - the source game's songs, its playlist: played in place of THUG2's while
    // the career runs (shuffled or in order as the player's sound options say). `path` names the song as THUG2's
    // playlist_tracks does ("music\thps4_acdc": its file is Data\streams\music\<checksum of thps4_acdc>.bik - the
    // converter puts it in its staging folder's streams\music, installed into the data overlay with the levels). A
    // career without it plays THUG2's music.
    music?: CareerSong[];
    // (rounds PROGOALS, PERSKATER) the goal tiers after a level's main goals (THPS4's: its pro challenges -
    // pro_specific_challenge -, then its Master goals - pro_goal): a goal is of the first tier whose flag its registration
    // carries. A tier's goals start locked and open when the career's flag `open_flag` is set (the source game's own
    // scripts set it: PortedCareer_OpenGoalTier) - with `skater_param`, only the goals that are the skater's own (the
    // goal's parameter of that name, looked up in the global struct `skater_names`, is the skater chosen's name); a goal
    // won before stays open (the engine's ported_career::open_goal_tiers). A tier that isn't `spendable` gives its goals'
    // points to the won count only (the total goal points), not to the points that buy levels. A career without them has
    // only main goals.
    goal_tiers?: GoalTier[];
    // (round PERSKATER) what the career keeps per skater, as its source game did (the engine's ported_career.h): `progress`
    // each skater its own goals, points, rewards, cash and flags but `shared_flags`; `stats` each skater its own stats and
    // stat points, a new one starting from `start.<skater>` (else the career's `stats`); `points_to_all` a stat point given
    // to every skater. A career without it keeps one career for every skater.
    per_skater?: PerSkater;
    // (round T3CHEATS2) the script its game's Reset Level Goals ran, in each career level's copy (the converter's:
    // THPS3's ResetLevelGoals); none: the framework's reset (career_menus.ts RESET_GOALS_SCRIPTS)
    reset_goals_script?: string;
    // (round SKATERUI) how its game named a skater's voice streams (PlaySkaterStream): `rule` "first_name" - the skater's
    // first name, "m" / "f" by sex when not a pro (the converter's: THPS4's thps4_voice.ts SKATER_VOICE). The entry's
    // skater_voice, which the engine's PlaySkaterStream follows while the career runs; none: THUG2's own naming.
    skater_voice?: { rule: string; source?: string };
    // (round CAREERMOVES) the source game's tricks: the converter stages its scripts (careers/<scripts>/*.qb), and
    // career_tricks.ts makes the career's trick set from them - its tricks, trick lists, key maps and Edit Tricks list
    // (one global, `<id>_trick_set`, in Levels.qb with ported_careers). The engine puts the set's fields in THUG2's globals' place while the career runs
    // (src/game/skate/career_moves.h). The set closes the career's trick namespace: THUG2's move tables it lacks are empty,
    // THUG2's trick structures it lacks absent (round CAREERTRICKS).
    trick_set?: CareerTrickSet;
    // (round SRCDEFS) the source game's scripts staged for a career without a trick set (none since round T1SKATER),
    // for its source layer (career_definitions.ts); a career with a trick set uses that folder
    source_scripts?: CareerTrickSet;
    // (round CAREERPROFILE) the career's own skater profile's defaults: a career's skater profile is its own (the
    // engine's src/game/skate/career_profile.h - every skater's looks and info, the skater chosen, the custom graphic),
    // made at the career's first start from the game's new skaters with these over them, saved with its progress, put
    // back when it ends. A career without them starts from the game's new skaters as they are.
    skater_profile?: CareerSkaterProfile;
    // (round SAVEIMPORT) the source game's own career save, imported by the career's IMPORT <game> SAVE: where the save
    // is and how its fields map onto the career (the converter's - its career_save.ts; read by the engine's
    // src/game/skate/career_import.h, the format in the decomp's docs/careers/save-import.md). A career without it has
    // no import.
    save_import?: CareerSaveImport;
    // (round T3LOAD) the source game's saved created skaters (THPS3's Load Skater and Create-a-Skater's Save changes):
    // their folder in its install (read only), the skater a file holds, its version and its Career's word counts (the
    // converter's - thps3_save.ts casFiles; read by the engine's src/game/skate/career_cas_file.h). Needs save_import (its
    // short names) and the career's Create-a-Skater set (its source_looks).
    cas_files?: CareerCasFiles;
    // (round CAREERUI) the source game's shop where its cash is spent (THPS4's secrets shop)
    shop?: CareerShop;
    levels: CareerLevel[];
    left_out: { what: string; reason: string; source: string }[];
}

// (round CAREERPROFILE) What a new career's skater profile starts with, over the game's new skaters (each THUG2 skater
// template as the game makes it new - its master_skater_list entry). The converter fills it from the source game's data;
// every part is optional.
export interface CareerSkaterProfile {
    // the skater chosen at the career's start: a THUG2 skater template's name (master_skater_list `name`, e.g. "hawk")
    skater?: string;
    // every skater's key map, whole - the profile's trick_mapping: key combo -> trick (THUG2's form, as its
    // default_trick_mapping global CustomTricks: { "Air_SquareU": "Trick_Kickflip", ... })
    trick_mapping?: Record<string, string>;
    // every skater's special slots, in order (the slots past the list emptied) - the profile's specials
    specials?: CareerSpecialSlot[];
    // one skater's own (a template's name -> its key map / specials), over the two above: the source game's pros' own
    skaters?: Record<string, { trick_mapping?: Record<string, string>; specials?: CareerSpecialSlot[] }>;
    source?: string;
}

export interface CareerCasFiles {
    path: string;
    pattern: string;
    skater: string;
    version: number;
    goal_words: number;
    level_flag_words: number;
    global_words: number;
    // (round T3LOAD2) a skater's DeckFlags as the source writes them: `start` every skater's at first, the bit of each
    // level whose LevelFlags bit `level_flag` is set (THPS3's GOAL_DECK)
    deck_flags?: { start: number; level_flag: number };
    // (round T3LOAD2) the source's skater select has a Load Skater of its own (THPS3's hasn't - promenu.qb
    // pro_menu_create): only then the select's load key loads its saved skaters
    select_load?: boolean;
    source?: string;
}

export interface CareerSaveImport {
    game: string; // the menu item's IMPORT <game> SAVE
    path: string; // the save, or (with `pattern`) its folder: the newest file of the pattern
    pattern?: string;
    container: "name_header" | "crc_header";
    version?: number;
    names: string[]; // the save's short-name list
    career: "skater" | "top";
    level_words: number;
    shared_flags_from?: number;
    global_flags: { bit: number; flag: string }[];
    goal_bits?: { level: number; bit: number; goal: string; medal?: number }[];
    level_flag_bits?: { level: number; bit: number; flag: string }[];
    goal_records?: boolean;
    tier_goals?: string[];
    params?: Record<string, string>;
    source?: string;
}

export interface CareerSpecialSlot {
    trickslot: string; // the key combo (SpAir_U_D_Circle...)
    trickname: string; // the trick
}

export interface GoalTier {
    flag: string;
    title: string;
    spendable: boolean;
    open_flag: string;
    skater_param?: string;
    skater_names?: string;
    // (round CAREERUI) a skater_param tier's opening as the source game's level select told it: the goal points that open
    // it (THPS4's points_to_pro_challenge, 90) and where each skater's own goal is (level_select_pro_challenge_info:
    // skater name -> "In the College")
    points_to_open?: number;
    places?: Record<string, string>;
    source?: string;
}

export interface PerSkater {
    progress: boolean;
    stats: boolean;
    points_to_all: boolean;
    shared_flags?: string[];
    start?: Record<string, Record<string, number>>;
    source?: string;
}

export interface CareerSong {
    path: string;
    band: string;
    title: string;
    // (round T1MUSIC) the song's genre as THUG2's playlist_tracks numbers them (0 Punk, 1 Hip Hop, 2 Rock/Other - THUG1's
    // own are the same three); none: a source game without genres (THPS3, THPS4), -1
    genre?: number;
    // (round T1MUSIC) the career flag the source game's song loader waited for: the song is off until the career's flag
    // of that name is set (THUG1's LoadPermSongs: its KISS songs until KISS_SONGS_UNLOCKED - its level scripts that set
    // the flag switch them on)
    locked_by?: string;
}

export interface CareerCash {
    goals: Record<string, number>;
    source?: string;
}

export interface CareerStats {
    start: Record<string, number>;
    points_available: number;
    // (round CAREERPHYSICS) the career's own stats, in its game's stats screen's order (THPS3's nine, THPS4's ten):
    // their names (the source game's skater profile's fields), and the screen's label and description. `start` names
    // these. A career without them has THUG2's ten (STAT_NAMES).
    names?: CareerStatName[];
    // (round CAREERRULES) the lowest any of the career's stats is lowered to, under either physics (the converters'
    // STAT_FLOOR: 5, the user's choice - THPS3's and THPS4's own is 0, their converters cite the code). None: 0, THUG2's.
    floor?: number;
    source?: string;
}

export interface CareerStatName {
    name: string;
    label: string;
    description?: string;
}

export interface CareerPhysics {
    qb: string;
    source?: string;
    // (round PHYSDIFF) where the source game's engine code differed from THUG2's: career_physics.ts ENGINE_DIFFERENCES
    // names, made the profile's `engine` flags (the converter states each with its address)
    engine?: readonly string[];
    // (round PHYS17) the source game's skater exception list (its event names, in its order): the profile's
    // exception_order
    exceptions?: readonly string[];
}

export interface CareerTrickSet {
    scripts: string; // the careers folder's folder of the source game's scripts (its .qb files as the game has them)
    source?: string;
}

// THUG2's stats (stat_names) - a career's stats name each of them - and their range on classic's stats screen
// (stats_change_menu_right / _left: 0..10).
export const STAT_NAMES = [
    "air",
    "run",
    "ollie",
    "speed",
    "spin",
    "switch",
    "flip_speed",
    "rail_balance",
    "lip_balance",
    "manual_balance",
] as const;
const STAT_MAX = 10;
// A name as a NeverScript key: one of its keywords (the switch stat) in backquotes.
const nsKey = (name: string): string => (name === "switch" ? "`switch`" : name);

const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const DATA_PATH = /^[A-Za-z0-9_\\]+\.qb$/;
// (THUG2's music player: 80 tracks a playlist - the decomp's engine/audio/music_player.h kPlaylistTracks)
const MAX_SONGS = 80;
const SONG_PATH = /^music\\[A-Za-z0-9_]+$/;

// (round PERSKATER) A career's per_skater checked: its start's skaters' stats the career's stats, 0..STAT_MAX.
function checkPerSkater(per: PerSkater, career: Career, bad: (why: string) => void): void {
    const whole = (v: unknown, most: number): boolean =>
        Number.isInteger(v) && (v as number) >= 0 && (v as number) <= most;
    for (const key of ["progress", "stats", "points_to_all"] as const)
        if (typeof per[key] !== "boolean") bad(`per_skater.${key} isn't true or false`);
    for (const flag of per.shared_flags ?? [])
        if (!NAME.test(flag)) bad(`per_skater.shared_flags: "${flag}" isn't a flag`);
    const own = new Set([...(career.stats?.names?.map((n) => n.name) ?? STAT_NAMES), "points_available"]);
    for (const [skater, stats] of Object.entries(per.start ?? {})) {
        if (!NAME.test(skater)) bad(`per_skater.start: "${skater}" isn't a skater name`);
        for (const [stat, value] of Object.entries(stats)) {
            if (!own.has(stat)) bad(`per_skater.start.${skater}.${stat} isn't one of the career's stats`);
            if (!whole(value, stat === "points_available" ? 1000 : STAT_MAX))
                bad(`per_skater.start.${skater}.${stat} ${String(value)} is out of range`);
        }
    }
}

// The career entry's per_skater (the engine's ported_career.h).
export function perSkaterNs(per: PerSkater): string {
    const start = Object.entries(per.start ?? {})
        .map(
            ([skater, stats]) =>
                `${nsKey(skater)}={${Object.entries(stats)
                    .map(([k, v]) => `${nsKey(k)}=${v}`)
                    .join(" ")}}`,
        )
        .join(" ");
    return `per_skater={progress=${per.progress ? 1 : 0} stats=${per.stats ? 1 : 0} points_to_all=${per.points_to_all ? 1 : 0}${per.shared_flags?.length ? ` shared_flags=[${per.shared_flags.join(" ")}]` : ""}${start ? ` start={${start}}` : ""}}`;
}

// (round SAVEIMPORT) a save_import the engine can read: names that are names, numbers that are whole, a path without
// quotes.
function checkSaveImport(spec: CareerSaveImport, bad: (why: string) => never): void {
    const whole = (v: unknown): boolean => Number.isInteger(v) && (v as number) >= 0;
    if (!/^[A-Za-z0-9]+$/.test(spec.game)) bad(`save_import.game "${spec.game}" isn't a game's short name`);
    if (!spec.path || /["\r\n]/.test(spec.path)) bad(`save_import.path "${spec.path}" isn't a path`);
    if (spec.pattern !== undefined && !/^[A-Za-z0-9_*.?]+$/.test(spec.pattern))
        bad(`save_import.pattern "${spec.pattern}" isn't a file pattern`);
    if (spec.container !== "name_header" && spec.container !== "crc_header")
        bad(`save_import.container "${String(spec.container)}" isn't name_header or crc_header`);
    if (spec.career !== "skater" && spec.career !== "top")
        bad(`save_import.career "${String(spec.career)}" isn't skater or top`);
    if (!whole(spec.level_words)) bad("save_import.level_words isn't a whole number");
    if (spec.names.length > 256) bad(`save_import.names: ${spec.names.length} (a short name's index is a byte)`);
    const names = [
        ...spec.names,
        ...spec.global_flags.map((f) => f.flag),
        ...(spec.goal_bits ?? []).map((g) => g.goal),
        ...(spec.level_flag_bits ?? []).map((f) => f.flag),
        ...(spec.tier_goals ?? []),
        ...Object.keys(spec.params ?? {}),
        ...Object.values(spec.params ?? {}),
    ];
    for (const n of names) if (!NAME.test(n)) bad(`save_import: "${n}" isn't a name`);
    const numbers = [
        spec.version ?? 0,
        spec.shared_flags_from ?? 0,
        ...spec.global_flags.map((f) => f.bit),
        ...(spec.goal_bits ?? []).flatMap((g) => [g.level, g.bit, g.medal ?? 0]),
        ...(spec.level_flag_bits ?? []).flatMap((f) => [f.level, f.bit]),
    ];
    for (const n of numbers) if (!whole(n)) bad(`save_import: ${String(n)} isn't a whole number`);
}

// (round SAVEIMPORT) The career entry's save_import, as the engine's career_import.h reads it (the path with / - the
// QB string keeps no backslash escape; Windows takes either).
export function saveImportText(spec: CareerSaveImport | undefined): string {
    if (spec === undefined) return "";
    const rows = <T>(key: string, list: readonly T[] | undefined, row: (v: T) => string): string =>
        list?.length ? ` ${key}=[${list.map((v) => `{${row(v)}}`).join(" ")}]` : "";
    const parts = [
        `game=${quoted(spec.game)} path=${quoted(spec.path.replaceAll("\\", "/"))}`,
        spec.pattern !== undefined ? ` pattern=${quoted(spec.pattern)}` : "",
        ` container=${spec.container}`,
        spec.version !== undefined ? ` version=${spec.version}` : "",
        ` names=[${spec.names.map(nsKey).join(" ")}]`,
        ` career=${spec.career} level_words=${spec.level_words}`,
        spec.shared_flags_from !== undefined ? ` shared_flags_from=${spec.shared_flags_from}` : "",
        rows("global_flags", spec.global_flags, (f) => `bit=${f.bit} flag=${nsKey(f.flag)}`),
        rows(
            "goal_bits",
            spec.goal_bits,
            (g) => `level=${g.level} bit=${g.bit} goal=${g.goal}${g.medal ? ` medal=${g.medal}` : ""}`,
        ),
        rows("level_flag_bits", spec.level_flag_bits, (f) => `level=${f.level} bit=${f.bit} flag=${nsKey(f.flag)}`),
        spec.goal_records ? " goal_records=1" : "",
        spec.tier_goals?.length ? ` tier_goals=[${spec.tier_goals.join(" ")}]` : "",
        spec.params !== undefined
            ? ` params={${Object.entries(spec.params)
                  .map(([k, v]) => `${k}=${nsKey(v)}`)
                  .join(" ")}}`
            : "",
    ];
    return ` save_import={${parts.join("")}} import_game=${quoted(spec.game)}`;
}

// (round T3LOAD) a cas_files the engine can read, and its text in the career's entry.
function checkCasFiles(spec: CareerCasFiles, career: Career, bad: (why: string) => never): void {
    const whole = (v: unknown): boolean => Number.isInteger(v) && (v as number) > 0;
    if (career.save_import === undefined) bad("cas_files needs save_import (the save's short names)");
    if (!spec.path || /["\r\n]/.test(spec.path)) bad(`cas_files.path "${spec.path}" isn't a path`);
    if (!/^[A-Za-z0-9_*.?]+$/.test(spec.pattern)) bad(`cas_files.pattern "${spec.pattern}" isn't a file pattern`);
    if (!NAME.test(spec.skater)) bad(`cas_files.skater "${spec.skater}" isn't a name`);
    for (const n of [spec.version, spec.goal_words, spec.level_flag_words, spec.global_words])
        if (!whole(n)) bad(`cas_files: ${String(n)} isn't a whole number`);
    if (spec.deck_flags !== undefined) {
        const { start, level_flag } = spec.deck_flags;
        if (!Number.isInteger(start) || start < 0) bad(`cas_files.deck_flags.start ${String(start)} isn't a bit set`);
        if (!Number.isInteger(level_flag) || level_flag < 0 || level_flag >= spec.level_flag_words * 32)
            bad(`cas_files.deck_flags.level_flag ${String(level_flag)} isn't a level flag`);
    }
}
export function casFilesText(spec: CareerCasFiles | undefined): string {
    if (spec === undefined) return "";
    return (
        ` cas_files={path=${quoted(spec.path.replaceAll("\\", "/"))} pattern=${quoted(spec.pattern)} skater=${spec.skater}` +
        ` version=${spec.version} goal_words=${spec.goal_words} level_flag_words=${spec.level_flag_words}` +
        ` global_words=${spec.global_words}` +
        (spec.deck_flags !== undefined
            ? ` deck_flags={start=${spec.deck_flags.start} level_flag=${spec.deck_flags.level_flag}}`
            : "") +
        (spec.select_load === true ? " select_load" : "") +
        "}"
    );
}

function checkCareer(career: Career, file: string): void {
    const bad = (why: string): never => exitWith(`${file}: ${why}`);
    if (career.format !== 1) bad(`format ${String(career.format)}, not 1`);
    if (!/^[a-z0-9_]+$/.test(career.id)) bad(`id "${career.id}" isn't [a-z0-9_]+`);
    if (career.flow !== undefined && career.flow !== "career" && career.flow !== "classic" && career.flow !== "story")
        bad(`flow "${String(career.flow)}" isn't career, classic or story`);
    if (career.flow === "story" && (typeof career.story !== "object" || career.story === null))
        bad(`flow "story" without a story`);
    if (career.story !== undefined) checkStory(career, bad);
    if (career.stats !== undefined) {
        const whole = (v: unknown, most: number): boolean =>
            Number.isInteger(v) && (v as number) >= 0 && (v as number) <= most;
        const own = career.stats.names?.map((n) => n.name) ?? [...STAT_NAMES];
        for (const n of career.stats.names ?? []) {
            if (!NAME.test(n.name)) bad(`stats.names: "${n.name}" isn't a stat name`);
            if (typeof n.label !== "string" || !n.label) bad(`stats.names: ${n.name} has no label`);
        }
        const named = Object.keys(career.stats.start).sort();
        if (named.join(" ") !== [...own].sort().join(" "))
            bad(`stats.start names ${named.join(" ")}, not the career's stats ${own.join(" ")}`);
        for (const [stat, value] of Object.entries(career.stats.start))
            if (!whole(value, STAT_MAX)) bad(`stats.start.${stat} ${String(value)} isn't 0..${STAT_MAX}`);
        if (!whole(career.stats.points_available, 1000)) bad("stats.points_available isn't a whole number 0..1000");
        if (career.stats.floor !== undefined && !whole(career.stats.floor, STAT_MAX))
            bad(`stats.floor ${String(career.stats.floor)} isn't 0..${STAT_MAX}`);
    }
    if (career.physics !== undefined && !/^[A-Za-z0-9_]+\.qb$/.test(career.physics.qb))
        bad(`physics.qb "${career.physics.qb}" isn't a file name in the careers folder`);
    for (const flag of career.physics?.engine ?? [])
        if (!ENGINE_DIFFERENCES.includes(flag)) bad(`physics.engine: "${flag}" isn't one of the engine's differences`);
    if (career.cash !== undefined) {
        for (const [goal, amount] of Object.entries(career.cash.goals)) {
            if (!NAME.test(goal)) bad(`cash.goals: "${goal}" isn't a goal name`);
            if (!Number.isInteger(amount) || amount < 0 || amount > 1_000_000)
                bad(`cash.goals.${goal} ${String(amount)} isn't a whole number 0..1000000`);
        }
    }
    if (career.music !== undefined) {
        if (career.music.length > MAX_SONGS)
            bad(`music: ${career.music.length} songs (THUG2's playlist holds ${MAX_SONGS})`);
        for (const song of career.music) {
            if (!SONG_PATH.test(song.path)) bad(`music: "${song.path}" isn't a song name (music\\<name>)`);
            if (typeof song.band !== "string" || typeof song.title !== "string" || !song.title)
                bad(`music: ${song.path} has no title`);
            if (song.genre !== undefined && !(Number.isInteger(song.genre) && song.genre >= -1 && song.genre <= 2))
                bad(`music: ${song.path} genre ${String(song.genre)} isn't -1..2 (THUG2's three genres)`);
            if (song.locked_by !== undefined && !NAME.test(song.locked_by))
                bad(`music: ${song.path} locked_by "${song.locked_by}" isn't a flag name`);
        }
    }
    if (career.trick_set !== undefined) {
        const set = career.trick_set;
        if (!/^[A-Za-z0-9_]+$/.test(set.scripts))
            bad(`trick_set.scripts "${set.scripts}" isn't a folder in the careers folder`);
    }
    if (career.source_scripts !== undefined && !/^[A-Za-z0-9_]+$/.test(career.source_scripts.scripts))
        bad(`source_scripts.scripts "${career.source_scripts.scripts}" isn't a folder in the careers folder`);
    if (career.skater_profile !== undefined) checkSkaterProfile(career.skater_profile, bad);
    if (career.save_import !== undefined) checkSaveImport(career.save_import, bad);
    if (career.cas_files !== undefined) checkCasFiles(career.cas_files, career, bad);
    for (const tier of career.goal_tiers ?? []) {
        if (!NAME.test(tier.flag)) bad(`goal_tiers: "${tier.flag}" isn't a goal flag`);
        if (typeof tier.title !== "string" || !tier.title) bad(`goal_tiers: ${tier.flag} has no title`);
        if (typeof tier.spendable !== "boolean") bad(`goal_tiers: ${tier.flag}'s spendable isn't true or false`);
        if (!NAME.test(tier.open_flag))
            bad(`goal_tiers: ${tier.flag}'s open_flag "${tier.open_flag}" isn't a flag name`);
        if ((tier.skater_param === undefined) !== (tier.skater_names === undefined))
            bad(`goal_tiers: ${tier.flag} has one of skater_param / skater_names without the other`);
        for (const name of [tier.skater_param, tier.skater_names])
            if (name !== undefined && !NAME.test(name)) bad(`goal_tiers: ${tier.flag}'s "${name}" isn't a name`);
    }
    if (career.per_skater !== undefined) checkPerSkater(career.per_skater, career, bad);
    if (career.script_prefix !== undefined && !NAME.test(career.script_prefix))
        bad(`script_prefix "${career.script_prefix}" isn't a name prefix`);
    if (career.meta_button_map !== undefined && !/^meta_button_map_(ps2|xbox|gamecube)$/.test(career.meta_button_map))
        bad(`meta_button_map "${career.meta_button_map}" isn't one of THUG2's meta button maps`);
    for (const level of career.levels) {
        if (level.career_qb !== undefined && !DATA_PATH.test(level.career_qb))
            bad(`career_qb "${level.career_qb}" isn't a data path`);
        if (level.career_nodes !== undefined && level.career_qb === undefined) bad("career_nodes without career_qb");
        const named = [level.load_script, level.goals_script, ...level.goals];
        if (level.career_nodes !== undefined) named.push(level.career_nodes);
        if (level.start_goal !== undefined) named.push(level.start_goal);
        for (const name of named) {
            if (!NAME.test(name)) bad(`"${name}" isn't a script name`);
        }
        if (level.unlock.kind === "story") {
            if (career.flow !== "story") bad(`${level.level}: a story unlock in a career whose flow isn't story`);
            const { chapter, flag } = level.unlock;
            if ((chapter === undefined) === (flag === undefined))
                bad(`${level.level}: a story unlock has a chapter or a flag`);
            if (chapter !== undefined && (!Number.isInteger(chapter) || chapter < 0))
                bad(`${level.level}: the story unlock's chapter isn't a chapter index`);
            if (flag !== undefined && !NAME.test(flag))
                bad(`${level.level}: the story unlock's flag isn't a flag name`);
            if (typeof level.unlock.open !== "boolean") bad(`${level.level}: the story unlock has no open`);
        }
        if (level.unlock.kind === "cash") {
            if (career.cash === undefined) bad(`${level.level}: a cash price in a career without cash`);
            if (!(Number.isInteger(level.unlock.price) && level.unlock.price >= 1 && level.unlock.price <= 1_000_000))
                bad(`${level.level}: the cash price isn't a whole number 1..1000000`);
        }
        const parts = level.unlock.kind === "all" ? level.unlock.of : [level.unlock];
        for (const part of parts) {
            if (part.kind !== "levels_open") continue;
            for (const l of part.levels) {
                if (!career.levels.some((other) => other.level === l && other !== level))
                    bad(`${level.level}: levels_open names "${l}", not another level of the career`);
            }
        }
    }
}

// The careers folder each career was read from (its physics.qb is there).
const careerFolder = new WeakMap<Career, string>();

// (round CAREERSKATER) The scripts a game's converted levels (its staging folder's levels\<level>\*.qb) define.
function levelScriptNames(levels: string): Set<number> {
    const out = new Set<number>();
    if (!fs.existsSync(levels)) return out;
    for (const level of fs.readdirSync(levels, { withFileTypes: true }))
        if (level.isDirectory())
            for (const f of fs.readdirSync(path.join(levels, level.name)))
                if (f.toLowerCase().endsWith(".qb"))
                    // (THUG2's format: the converters write THUG2's .qb)
                    for (const k of scriptPort.scriptsDefinedIn(
                        fs.readFileSync(path.join(levels, level.name, f)),
                        "thug2",
                    ))
                        out.add(k);
    return out;
}
// (round CAREERPHYSICS) each career's physics profile and its stats' indexes (addPhysics).
const careerProfile = new WeakMap<Career, PhysicsProfile>();
const careerStatIndex = new WeakMap<Career, Map<string, number>>();
// (round CAREERMOVES) each career's trick set and moves (addMoves)
const careerTricks = new WeakMap<Career, TrickSet>();
// (round GLOBALSFX3) the .snd files of the start-up sounds a career's trick scripts play that its converter's staging
// folder hasn't (career_sounds.ts soundFiles)
const careerSoundFiles = new WeakMap<Career, { files: Map<string, Buffer>; report: string[] }>();
const careerMoveRecords = new WeakMap<Career, MoveRecord[]>();

// (round CAREERMOVES) The careers' trick sets (career_tricks.ts, from their staged source scripts) and moves
// (career_moves.ts, from their game's physics.qb and trick set) - `thug2Physics` THUG2's physics.qb, `game` the THUG2
// folder, `compileScripts` translated scripts as NeverScript. Returns report lines.
// (round CAREERANIMS) `installs`: the source games' install folders (resolved; loading_art_games.ts findInstalls) - a
// career whose game has a skater rig (career_anims.ts SKATER_RIGS) and is installed gets its tricks' own animations.
// (round CAREERSKATER2) The games whose converter writes their levels' on-screen messages anew, by the careers' game:
// the layer's are written the same way (career_tricks.ts LayerMessages) - THPS3's LaunchPanelMessage /
// LaunchLocalMessage in THPS3's own styles (the thps3 converter's messageRewrite). THPS4's levels keep THUG2's
// LaunchPanelMessage (thps4_scripts.ts KEPT_IN): its layer's are kept as they are too.
// (round T3INTRO2) A source game's commands its source layer runs with the source's state, by game: THPS3's CareerLevelIs
// (THPS3.exe 0x00420720 - the career module's level, which every load script sets, in every mode) as the engine's
// PortedCareer_CareerLevelIs, answered by the level structure's source_career_level (the THPS3 converter's
// freeSkateCareerStateRewrites: its free-skate level scripts are rewritten so too). The layer's GameFlow_Startup /
// GameFlow_StartRun (`if CareerLevelIs LevelNum_Tutorials {PauseMusic 1}`, the competition levels' Comp_Wait_RunStart_Setup)
// and placing_screen ran THUG2's, its story mode's level: never a THPS3 level.
// (round T3INTRO3) THPS4's and THUG1's CareerLevelIs the same way (THPS4.exe 0x0051AB20 / THUG.exe 0x00534A80: the career
// module's level, which their load_level's `CareerStartLevel level=<level_number>` sets in every mode - 0x0051AAF0 /
// 0x00534A50): their converters write source_career_level too. Before, their layers' GameFlow_StartRun asked THUG2's
// (LevelNum_Default, 11 - their LevelNum_Tutorials) and ran `PauseMusic 1` at every run's start, where the source ran
// SkipMusicTrack. And THPS3's gameflow.qb GameFlow_End's `SwitchToMenu menu=end_run_menu` (the end of a run - after its
// End Run, EndRun 0x004216F0) shows the level's end-of-run list, as the THPS3 converter's level scripts do (core
// switchToMenuRewrite with thps3_pause.ts SWITCHED_MENUS): before, it was left out and the run's end showed nothing.
const careerLevelRewrite = (): [number, Rewrite] => [
    qb.checksum("CareerLevelIs"),
    (toks) => [scriptPort.nameTok(qb.checksum(portedLevels.SOURCE_CAREER_LEVEL_IS), toks[0]!.i), ...toks.slice(1)],
];
// (round T3CEND) A source command run as a script or command of ours of the same arguments.
const renameRewrite = (from: string, to: string): [number, Rewrite] => [
    qb.checksum(from),
    (toks) => [scriptPort.nameTok(qb.checksum(to), toks[0]!.i), ...toks.slice(1)],
];
// (round T3CEND) THPS3's end of a run in its career (gameflow.qb GameFlow_End, now the THPS3 career's step - career_resolution.ts
// careerFlowHosts) with THPS3's state:
//   IsCareerMode (0x00421540: the game mode's is_career) - THPS3's career is the ported career mode
//     (GameModeEquals is_ported_career; THUG2's IsCareerMode is its story mode's is_career, 0 in the ported modes);
//   UpdateRecords (0x00420860 -> 0x0043A8A0: the run's records into the level's) - the career's level records
//     (career_pause.ts LEVEL_UPDATE_RECORDS: PortedCareer_UpdateRecords - round T3CEND2: THPS3's tables of five with
//     initials and its longest; THUG2's elsewhere);
//   statistics_screen (records.qb: the run's Statistics, the new-record initials, the Level Records - GetRecordText
//     0x004207B0) - the new front end's screens of them in the career (LEVEL_STATISTICS_SCREEN);
//   JustGotFlag flag=<bit> (0x00420DD0: the level's flag bit got) - the career flag of that bit
//     (PortedCareer_JustGotLevelFlagBit: GameFlow_End's GOAL_STAT_POINT<n>, the level's stat points; got since THPS3's
//     one note of the flags - CareerStartLevel and RestartLevel, 0x004BAEF0 - round T3CEND2);
//   PauseGameFlow / UnpauseGameFlow (0x00421CC0 / 0x00421D30 -> 0x00437BF0: the game flow script held until a screen
//     lets it go - stats_menu's, the statistics screens' X) -
//     LEVEL_PAUSE_GAME_FLOW / LEVEL_UNPAUSE_GAME_FLOW: held while a screen of ours that lets it go is up.
const LAYER_REWRITES: Readonly<Record<string, () => ReadonlyMap<number, Rewrite>>> = {
    THPS3: () =>
        new Map([
            careerLevelRewrite(),
            [qb.checksum("SwitchToMenu"), levelPause.switchToMenuRewrite(thps3Pause.SWITCHED_MENUS)],
            [
                qb.checksum("IsCareerMode"),
                (toks) => [
                    scriptPort.nameTok(qb.checksum("GameModeEquals"), toks[0]!.i),
                    scriptPort.nameTok(qb.checksum("is_ported_career"), toks[0]!.i),
                    ...toks.slice(1),
                ],
            ],
            renameRewrite("UpdateRecords", LEVEL_UPDATE_RECORDS),
            renameRewrite("statistics_screen", LEVEL_STATISTICS_SCREEN),
            renameRewrite("JustGotFlag", "PortedCareer_JustGotLevelFlagBit"),
            renameRewrite("PauseGameFlow", LEVEL_PAUSE_GAME_FLOW),
            renameRewrite("UnpauseGameFlow", LEVEL_UNPAUSE_GAME_FLOW),
        ]),
    // (round T1STATS) No SwitchToMenu rewrite for THPS4 / THUG1: neither engine shows a menu for it - THPS4's command only
    // answers true (its GameFlow_End's stats_menu / savegame_yesno_menu / end_run_menu statements are left out, the same),
    // THUG1 has no such command and its layer runs THUG1's own SwitchToMenu script (a printf) - core level_pause.ts
    // switchToMenuRewrite.
    THPS4: () => new Map([careerLevelRewrite()]),
    THUG1: () => new Map([careerLevelRewrite()]),
};
// (round T3INTRO3) The source commands THUG2 hasn't that a game's LAYER_REWRITES rewrite: taken as there, so the translator
// runs the rewrite (a statement it returns null for is left out and reported, as before)
const LAYER_PROVIDED: Readonly<Record<string, readonly string[]>> = {
    THPS3: ["SwitchToMenu", "PauseGameFlow", "UnpauseGameFlow"],
};

const LAYER_MESSAGES: Readonly<Record<string, LayerMessages>> = {
    THPS3: {
        commands: thps3Messages.MESSAGE_COMMANDS,
        make(globals, names, prefix) {
            const styles = new thps3Messages.MessageStyles(
                globals,
                (v) => names.get(v) ?? `#"${v.toString(16).padStart(8, "0")}"`,
                names,
                prefix,
            );
            return {
                rewrite: thps3Messages.messageRewrite(styles),
                ns: () => styles.stylesNs(),
                // (round REACH-T3GOALS2: and KillMessages' / ChangeLocalMessage's)
                scripts: [styles.panelMessage, styles.killMessages, styles.changeMessage],
            };
        },
    },
};
export function addMoves(
    careers: readonly Career[],
    thug2Physics: Uint8Array,
    game: string,
    compileScripts: (scripts: ReadonlyMap<number, Uint8Array>, names: ReadonlyMap<number, string>) => string,
    installs: Readonly<Partial<Record<string, string>>> = {},
): string[] {
    const report: string[] = [];
    const thug2 = namesSet(new qb.QbFile(thug2Physics, "physics.qb"));
    // every start point of a move in THUG2's skater scripts must be one of a move class's (career_moves.ts)
    const audit = auditStarts(thug2ScriptFiles(game));
    if (audit.unclaimed.length)
        exitWith(
            `THUG2's skater scripts start moves no move class claims (career_moves.ts MOVES / NOT_MOVES): ${audit.unclaimed
                .map((k) => `${k} (${audit.starts.get(k)?.join(" ") ?? ""})`)
                .join(", ")}`,
        );
    report.push(
        `THUG2's move start points: ${[...audit.starts.keys()].filter((k) => k.startsWith("ex:")).length} exceptions, ` +
            `${[...audit.starts.keys()].filter((k) => k.startsWith("script:")).length} pad-reading scripts - all claimed`,
    );
    for (const career of careers) {
        const folder = careerFolder.get(career) ?? "";
        let set: TrickSet | undefined;
        let scriptNames: Set<number> | undefined;
        if (career.trick_set !== undefined) {
            const scripts = path.join(folder, career.trick_set.scripts);
            if (!fs.existsSync(scripts)) exitWith(`career ${career.id}: ${scripts} not found`);
            scriptNames = sourceScriptNames(scripts, sourceWeights(career.game));
            const rigOf = SKATER_RIGS[career.game.toUpperCase()];
            const install = rigOf === undefined ? undefined : installs[rigOf.install];
            const rig: CareerRig | undefined =
                rigOf === undefined || install === undefined
                    ? undefined
                    : {
                          animSet: rigOf.animSet,
                          rig: rigOf.rig(install, game),
                          ...((shop) => (shop === undefined ? {} : { shopIdle: shop }))(
                              shopSkaterScript(career.game, scripts),
                          ),
                          ...(rigOf.memberScripts === undefined ? {} : { memberScripts: rigOf.memberScripts }),
                          ...(rigOf.engineParticles === undefined ? {} : { engineParticles: rigOf.engineParticles }),
                          ...(rigOf.particleTextureRenames === undefined
                              ? {}
                              : { particleTextureRenames: rigOf.particleTextureRenames }),
                          // (round T4SEL) its special items' converter
                          ...(rigOf.specialItems === undefined ? {} : { specialItems: rigOf.specialItems(install) }),
                      };
            // (round T3PARTICLES) its engine particles' textures, written with its animations (writeCareerAnims)
            if (rigOf?.engineParticles !== undefined && install !== undefined)
                careerParticleTextures.set(career, engineParticleTextures(career.id, install, rigOf.engineParticles));
            // (round BATCH9: the career's levels' converted scripts - each career level's folder's .qb: the level's
            // own and its career .qb - for the clips of the skater states they send the skater into; career_qb is a
            // data path, from the staging folder the careers folder is in)
            const careerCode: qb.QbFile[] = [];
            for (const dir of new Set(
                career.levels.flatMap((l) =>
                    l.career_qb === undefined
                        ? []
                        : [path.join(path.dirname(folder), path.dirname(l.career_qb.replaceAll("\\", "/")))],
                ),
            ))
                for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [])
                    if (f.toLowerCase().endsWith(".qb"))
                        careerCode.push(new qb.QbFile(fs.readFileSync(path.join(dir, f)), f, true));
            if (career.levels.some((l) => l.career_qb !== undefined) && careerCode.length === 0)
                exitWith(`career ${career.id}: no converted .qb beside its levels' career_qb`);
            const modes = modeStarts(careerMenuRows(career.game, scripts) ?? []);
            set = buildTrickSet(
                career.id,
                scripts,
                game,
                compileScripts,
                refusedCommands(scriptNames),
                rig,
                careerCode,
                levelScriptNames(path.join(path.dirname(folder), "levels")),
                LAYER_MESSAGES[career.game.toUpperCase()],
                // (round CAREERPLAY: its menu's mode rows' own start scripts - career_menu.ts modeStarts)
                modes,
                // (round CAREERFE2: the scripts its front end's screens send the skater to - career_front_end.ts)
                frontEndSkaterScripts(career.game, scripts),
                // (round GLOBALSFX3: the game's start-up sounds its scripts play - career_sounds.ts)
                career.game,
            );
            careerTricks.set(career, set);
            if (set.sounds !== undefined && set.soundLoader !== undefined) {
                const made = soundFiles(
                    set.sounds,
                    installs[career.game.toLowerCase()],
                    path.dirname(folder),
                    career.game,
                );
                careerSoundFiles.set(career, made);
                report.push(
                    `career ${career.id}: ${set.sounds.refs} sound names of its scripts are its game's own (${set.sounds.renamed.size} of THUG2's start-up names: ${[...set.sounds.renamed.values()].join(" ")}); ` +
                        `${set.sounds.played.size} start-up sounds loaded by ${set.soundLoader}, ${made.files.size} files${made.report.length ? `; ${made.report.join("; ")}` : ""}`,
                );
            }
            if (career.skater_profile !== undefined) {
                const foreign = foreignBindings(career.skater_profile, set.fields);
                if (foreign.length)
                    exitWith(
                        `career ${career.id}: its skater_profile binds tricks its game's trick set hasn't: ${foreign.join(", ")}`,
                    );
            }
            const c = set.counts;
            // (round CAREERFE2: its front end's skater scripts not brought - THUG2's own of the name runs; career_front_end.ts
            // reports them)
            const modesNotBrought = c.modeStarts.notBrought.filter((n) => modes.includes(n));
            report.push(
                `career ${career.id}: its game's tricks - ${c.tricks} tricks, ${c.lists} trick lists, ${c.keyMaps} key maps, ` +
                    `${c.data} other trick data, ${c.scripts} scripts THUG2 hasn't; ` +
                    `data only its scripts name (round T4SKIN): ${c.scriptData.join(" ") || "none"}; ` +
                    `THUG2's move tables emptied (${c.thug2TableEntries} entries): ${c.emptied.join(" ") || "none"}; ` +
                    `THUG2's trick structures absent: ${c.lacks}; ` +
                    `its skater layer (round CAREERSKATER): ${c.layer.scripts} scripts, ${c.layer.installed} installed by name while it runs, ` +
                    `${c.layer.ownOnly} only its game has, ${c.layer.ownNamed} of the set's under their own names` +
                    (c.layer.notBrought.length
                        ? `, not brought (THUG2's still answers): ${c.layer.notBrought.join(" ")}`
                        : "") +
                    (c.ownScripts.length
                        ? `; its own of THUG2's ${c.ownScripts.length} scripts ${c.ownScripts.join(" ")} (a trick's own, or they start a lacked move)`
                        : "") +
                    (c.unknownTriggers.length ? `; triggers THUG2 doesn't know: ${c.unknownTriggers.join(" ")}` : "") +
                    (c.shortTriggers.length
                        ? `; ERROR - triggers shorter than their kind reads (the game refuses them): ${c.shortTriggers.join("; ")}`
                        : "") +
                    (c.anims === undefined
                        ? `; its tricks' animations: THUG2's (no ${career.game} install / skater rig)`
                        : `; its tricks' animations: ${c.anims.own} of ${career.game}'s own (${c.anims.thug2Had} of them ` +
                          `played THUG2's clip of the name before, the rest none)` +
                          (c.anims.unreadable.length ? `, not readable: ${c.anims.unreadable.join("; ")}` : "") +
                          (c.anims.missing.length
                              ? `, named but not in ${career.game}'s skater set: ${c.anims.missing.join(" ")}`
                              : "") +
                          `; THUG2's skater states' clips its scripts reach: ${c.anims.states.length}` +
                          (c.anims.states.length ? ` (${c.anims.states.join(" ")})` : "")) +
                    (c.scriptsLeftOut.length
                        ? `; left out of its scripts: ${c.scriptsLeftOut.map(([r, n]) => `${r} x${n}`).join(", ")}`
                        : "") +
                    (c.engineParticles.length
                        ? `; its game's engine particles (round T3PARTICLES), the engine's commands for its members: ${c.engineParticles
                              .map((e) => `${e.member} x${e.calls} -> ${e.command}`)
                              .join(", ")}`
                        : "") +
                    (c.modeStarts.brought.length || modesNotBrought.length
                        ? `; its menu's mode starts (round CAREERPLAY) and front end's skater scripts (round CAREERFE2): ${c.modeStarts.brought.join(" ") || "none"} brought` +
                          (modesNotBrought.length ? `, ERROR - not brought: ${modesNotBrought.join(" ")}` : "")
                        : ""),
            );
            if (modesNotBrought.length)
                exitWith(
                    `career ${career.id}: its menu's mode starts couldn't be brought: ${modesNotBrought.join(" ")}`,
                );
        }
        const physicsFile = career.physics === undefined ? undefined : path.join(folder, career.physics.qb);
        const physics =
            physicsFile !== undefined && fs.existsSync(physicsFile)
                ? namesSet(new qb.QbFile(fs.readFileSync(physicsFile), "physics.qb"))
                : undefined;
        const moves = careerMoves(physics, scriptNames, thug2, career.game);
        careerMoveRecords.set(career, moves);
        const lacked = moves.filter((m) => !m.had).map((m) => `${m.move} (${m.refusal})`);
        report.push(
            `career ${career.id}: its game lacked ${lacked.length} of THUG2's ${moves.length} move classes: ${lacked.join(" ") || "none"}`,
        );
    }
    return report;
}
// (round CAREERCAS) each career's Create-a-Skater set (addCas)
const careerCas = new WeakMap<Career, CasSet>();
// (round PORTGAP 3) the name a script of its game's goes by in a career's code: its CAS set's for one the set brought
const casName =
    (career: Career) =>
    (name: string): string =>
        careerCas.get(career)?.scriptName?.(name) ?? name;
export const casSetOf = (career: Career): CasSet | undefined => careerCas.get(career);
// (round T3CAS4) each career's own menu rows (addCas)
const careerMenu = new WeakMap<Career, MenuRow[]>();
// (round T3CHEATS) each career's cheats (addCas; career_cheats.ts)
const careerCheatsOf = new WeakMap<Career, CareerCheats>();
// (round T3CHEATS3) each career's movies screen (addCas; career_movies.ts)
const careerMoviesOf = new WeakMap<Career, CareerMovies>();
// (round T1FLAGS2) each career's start flags (addCas; career_flags.ts startFlags)
const careerStartFlags = new WeakMap<Career, StartFlags>();
type Rewrite = (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null;
const careerFlagBits = new WeakMap<Career, { bits: FlagBits; kept: NewCareerFlags; scoped: Map<string, string> }>(); // (round T1FLAGS3)
// (round T3CAS8) each career's practice level - the load script of the converted level its menu's Practice skates
// (career_menu.ts careerPracticeLevel: THPS4's front-end level, the skate shop; THPS4's own load script of a level is
// Load_<its folder> - the thps4 converter's levels.json `folder`)
const careerPractice = new WeakMap<Career, string>();
// (round CAREERFE) each career's front-end level - the load script of the converted level its game's front end ran in
// (career_menu.ts careerFrontEndLevel)
const careerFrontEndOf = new WeakMap<Career, string>();
// (round CAREERSHOP2) each career's front-end layer - its screens placed in its front-end level as its game placed them
// (career_front_end.ts)
const careerFrontEnd = new WeakMap<Career, FrontEndLayer>();
// (round CAREERFE2) A level's pictures on its career's front-end TV (its game's level select's): ` tv=<..> tv_locked=<..>`
// (round CASSETTE: and ` model=<..>` - its level select's 3D model, a career with level_models)
const levelTvText = (tv: LevelSelectTv | undefined, models: boolean): string =>
    tv === undefined
        ? ""
        : ` tv=${tv.tv} tv_locked=${tv.tvLocked}${models && tv.model !== undefined ? ` model=${tv.model}` : ""}`;
// (round CASSETTE) each career's level select of 3D models (career_menu.ts levelSelectModels): the career entry's
// ` level_models={...}` - its source menu's look, the front-end level's near plane, the sounds its exe played (round
// CASSETTE2: and its panel's look - career_skin.ts levelSelectPanelEntry)
const careerLevelModels = new WeakMap<Career, LevelSelectModels>();
function levelModelsText(career: Career): string {
    const models = careerLevelModels.get(career);
    if (models === undefined) return "";
    const look = models.look.map(([k, v]) => ` ${k}=${typeof v === "number" ? String(v) : v}`).join("");
    const near = models.near === undefined ? "" : ` near=${models.near}`;
    const skin = careerSkins.get(career);
    return ` level_models={${look}${near}${levelSelectSoundsEntry(skin)}${levelSelectPanelEntry(skin)}}`;
}
// (round CAREERFE2) each career's levels' pictures on its front end's TV (career_menu.ts levelSelectTvs), by level
const careerLevelTv = new WeakMap<Career, Map<string, LevelSelectTv>>();

// (round SHOPCAM) Its game's shop skater script - what stood its skater in its front-end level: the script its career
// menu's screen sends the first player's skater to (THPS4's create_ss_menu: MakeSkaterGoto SkateshopAI - each pro's own
// idles), else the one its front end's start does (FRONT_END_STARTS; THPS3's start_main_menu > reset_skateshop_skater:
// MakeSkaterGoto skater=0 SkateShopDummyAI). Undefined for a game with neither. It runs as THUG2's shop and
// Create-a-Skater skater idles (career_tricks.ts SHOP_SKATER_IDLE). Was a hand entry for THPS3 alone (SKATER_RIGS
// shopIdle): THPS4's skater stood in THUG2's idle, Ped_M_Idle1.
export function shopSkaterScript(game: string, scripts: string): string | undefined {
    const screens = frontEndScreens(game, careerMenuRows(game, scripts) ?? [], scripts);
    if (screens === undefined) return undefined;
    const source = readSourceScripts(scripts, sourceWeights(game));
    const menu = screens.screens.get("menu");
    const start = FRONT_END_STARTS[game.toUpperCase()]?.script;
    const gotoOf = (s: string | undefined): string | undefined =>
        s === undefined ? undefined : calledPlace(source, qb.checksum(s), new Set()).goto;
    return gotoOf(menu) ?? gotoOf(start);
}

// (round CAREERFE2) The scripts of its game its front end's screens send the skater to (career_front_end.ts
// frontEndGotos: THPS3's MoveToCounter, Player1MoveBack) and its shop skater script (shopSkaterScript: THPS3's
// SkateShopDummyAI, THPS4's SkateshopAI) - brought with the career's skater scripts, as its menu's mode starts are.
function frontEndSkaterScripts(game: string, scripts: string): string[] {
    const screens = frontEndScreens(game, careerMenuRows(game, scripts) ?? [], scripts);
    if (screens === undefined) return [];
    const source = readSourceScripts(scripts, sourceWeights(game));
    const shop = shopSkaterScript(game, scripts);
    return [
        ...new Set([
            ...frontEndGotos(source, [...screens.screens.values(), ...screens.backs.values()]),
            ...(shop === undefined ? [] : [shop]),
        ]),
    ];
}

// (round CAREERFE2) What the career's front-end layer takes of its game's front end besides its screens' places
// (career_front_end.ts FrontEndExtras): its screens' ways back, its level's start, the skater scripts brought, its shop
// skater script, its level select's TV (each of its levels' pictures, by the converted level its load script is) and its
// Create-a-Skater part cameras.
function frontEndExtras(
    career: Career,
    scripts: string,
    source: SourceScripts,
    backs: ReadonlyMap<string, string>,
    manifest: NonNullable<ReturnType<typeof portedLevels.loadManifest>>["levels"],
): FrontEndExtras {
    const brought = new Set((careerTricks.get(career)?.counts.modeStarts.brought ?? []).map((n) => n.toLowerCase()));
    // (its shop skater script - THPS3's SkateShopDummyAI - is not sent to in place of THUG2's SkateshopAI:
    // run whole in place of THUG2's SkateshopAI, which pauses the skater's physics, the skater rolled round the shop
    // (round CAREERFE2's game run; SetRollingFriction 10000 doesn't hold it). It runs as the shop skater's idle
    // (career_tricks.ts shop_skater_idle) - a question for the user.)
    const tvs = levelSelectTvs(career.game, scripts);
    const signs = levelSelectSigns(scripts);
    const byLevel = new Map<string, LevelSelectTv>();
    for (const tv of tvs) {
        const entry = manifest.find(
            (e) =>
                e.game?.toUpperCase() === career.game.toUpperCase() &&
                `load_${e.folder ?? e.level}`.toLowerCase() === tv.level.toLowerCase(),
        );
        if (entry === undefined) continue;
        const load = `Load_${portedLevels.loadOf(entry)}`.toLowerCase();
        const level = career.levels.find((l) => l.load_script.toLowerCase() === load);
        if (level !== undefined) byLevel.set(level.level, tv);
    }
    if (byLevel.size) careerLevelTv.set(career, byLevel);
    const models = levelSelectModels(career.game, scripts);
    if (models !== undefined && [...byLevel.values()].some((t) => t.model !== undefined))
        careerLevelModels.set(career, models);
    const anims = casAnimScripts(scripts, sourceWeights(career.game));
    const start = frontEndStart(source);
    const placedAs = PLACED_AS[career.game.toUpperCase()];
    return {
        backs,
        brought,
        // (round T4SEL, D-126: screens standing at others' places)
        ...(placedAs === undefined ? {} : { placedAs }),
        ...((shop) => (shop === undefined ? {} : { shop }))(shopSkaterScript(career.game, scripts)),
        ...(start.length ? { start } : {}),
        // (round SHOPCAM: a level select showing its levels' pictures as objects its scripts make and remove -
        // career_menu.ts levelSelectSigns, THPS4's taxi signs - with its own commands; THPS3's TV with its idle picture)
        ...(tvs.length
            ? {
                  tvs: {
                      shown: [...new Set(tvs.flatMap((t) => [t.tv, t.tvLocked]))],
                      ...(signs.tvs.length ? { hide: signs.hide, show: signs.show } : { idle: THPS3_TV_IDLE }),
                  },
              }
            : {}),
        ...(anims.length ? { casAnims: anims } : {}),
    };
}

// (round CAREERCAS) The careers' Create-a-Skater sets (career_cas.ts): a career whose game has a CAS rig (CAS_RIGS), is
// installed and has its tricks' clips (the rig they're retargeted with re-skins its parts) gets its game's parts, pros
// and looks - after addMoves (the trick set's globals stay its own).
// Returns report lines.
export function addCas(
    careers: readonly Career[],
    game: string,
    decompile: Decompile,
    compileScripts: (scripts: ReadonlyMap<number, Uint8Array>, names: ReadonlyMap<number, string>) => string,
    installs: Readonly<Partial<Record<string, string>>> = {},
): string[] {
    const report: string[] = [];
    const menus = thug2MenuScripts(game);
    for (const career of careers) {
        // (round T1CAS: a career without a trick set gets its game's Create-a-Skater from its staged scripts - THUG1's)
        const staged = career.trick_set ?? career.source_scripts;
        if (staged === undefined) continue;
        // (round T1FLAGS2) the flags its game sets for every new game (startup.qb, the new career's script) - set as a new
        // career begins (newfe_ported_career_begin)
        const stagedFolder = path.join(careerFolder.get(career) ?? "", staged.scripts);
        // (round T1FLAGS3: one flag per bit - a numbered game's names of a bit are its one flag, career_flags.ts
        // flagBits; what its new career keeps - newCareerFlags)
        const bits = flagBits(stagedFolder, sourceWeights(career.game), career.game);
        const start = startFlags(stagedFolder, sourceWeights(career.game), undefined, bits);
        careerStartFlags.set(career, start);
        const kept = newCareerFlags(stagedFolder, sourceWeights(career.game), bits);
        // (round PORTGAP 5: its scripts' own copies of the flag constants - scopedFlagNames)
        const scoped = scopedFlagNames(stagedFolder, sourceWeights(career.game), career.id, bits);
        careerFlagBits.set(career, { bits, kept, scoped });
        if (numbersItsFlags(career.game))
            report.push(
                `career ${career.id}: one flag per bit - ${bits.names.size} other names read as their bit's flag` +
                    (bits.names.size ? ` (${[...bits.names].map(([a, b]) => `${a}=${b}`).join(" ")})` : "") +
                    (bits.apart.length
                        ? `; bits shared with THUG2's options, not merged: ${bits.apart.join("; ")}`
                        : ""),
            );
        report.push(
            kept.source === "" || kept.all
                ? `career ${career.id}: a new career keeps no flag (${kept.all ? `its game's ${kept.source} clears every one` : "its game has no new-career script"})`
                : `career ${career.id}: a new career (${kept.source}) keeps ${kept.keep.length} flags but ${kept.listed.length} its list clears (${kept.listed.join(" ")}) unless ${kept.unless.join(" / ")}; always cleared: ${kept.always.join(" ")}` +
                      (kept.notFlags.length
                          ? `; the list's bits only THUG2's options have: ${kept.notFlags.join(", ")}`
                          : ""),
        );
        if (start.sources.length)
            report.push(
                `career ${career.id}: its start flags (${start.sources.join(", ")}) - ${start.flags.length} its own` +
                    (start.aliases.length ? ` (${start.aliases.length} the same bit's other names)` : "") +
                    (start.flags.length ? `: ${start.flags.join(" ")}` : "") +
                    (start.options.length ? `; THUG2's options, left the player's: ${start.options.join(" ")}` : "") +
                    (start.cheats.length ? `; cheats: ${start.cheats.join(" ")}` : ""),
            );
        if (career.trick_set === undefined) {
            report.push(...addCasOf(career, staged.scripts, game, decompile, compileScripts, installs, menus));
            continue;
        }
        // (round T3CAS4) its game's own career menu rows (career_menu.ts)
        const rows = careerMenuRows(career.game, path.join(careerFolder.get(career) ?? "", career.trick_set.scripts));
        if (rows !== undefined) {
            careerMenu.set(career, rows);
            report.push(`career ${career.id}: its menu's rows - ${menuReport(rows)}`);
        }
        // (round T3CHEATS) its game's cheats
        const cheats = careerCheats(
            career.id,
            career.game,
            path.join(careerFolder.get(career) ?? "", career.trick_set.scripts),
            career.save_import?.global_flags ?? [],
            careerTricks.get(career)?.sounds?.renamed,
            installs[career.game.toLowerCase()],
        );
        if (cheats !== undefined) {
            careerCheatsOf.set(career, cheats);
            report.push(...cheats.report);
        }
        // (round T3CHEATS3) its game's movies screen
        const movies = careerMovies(
            career.game,
            path.join(careerFolder.get(career) ?? "", career.trick_set.scripts),
            decompile,
            career.save_import?.global_flags ?? [],
        );
        if (movies !== undefined) {
            if (movies.entry !== "") careerMoviesOf.set(career, movies);
            report.push(...movies.report.map((r) => `career ${career.id}: ${r}`));
        }
        // (round CAREERFE: its game's front-end level - THPS4's skate shop, THPS3's - for every career whose game's front
        // end ran in a level of its own, Practice row or not; its Practice skates the same level)
        if (rows !== undefined) {
            const scriptsFolder = path.join(careerFolder.get(career) ?? "", career.trick_set.scripts);
            const source = careerFrontEndLevel(career.game, scriptsFolder);
            const entry =
                source === undefined
                    ? undefined
                    : portedLevels
                          .loadManifest(game)
                          ?.levels.find(
                              (e) =>
                                  e.game?.toUpperCase() === career.game.toUpperCase() &&
                                  `load_${e.folder ?? e.level}`.toLowerCase() === source.toLowerCase(),
                          );
            if (entry !== undefined) {
                careerFrontEndOf.set(career, `Load_${portedLevels.loadOf(entry)}`);
                if (rows.some((r) => r.action === "practice"))
                    careerPractice.set(career, `Load_${portedLevels.loadOf(entry)}`);
            }
            // (round CAREERSHOP2: its screens in that level - its game's nodes and cameras, never THUG2's main menu's)
            const screens = frontEndScreens(career.game, rows, scriptsFolder);
            if (entry !== undefined && screens !== undefined) {
                const sourceScripts = readSourceScripts(scriptsFolder, sourceWeights(career.game));
                const layer = frontEndLayer(
                    career.id,
                    sourceScripts,
                    screens.screens,
                    screens.casMain,
                    frontEndExtras(
                        career,
                        scriptsFolder,
                        sourceScripts,
                        screens.backs,
                        portedLevels.loadManifest(game)?.levels ?? [],
                    ),
                );
                careerFrontEnd.set(career, layer);
                report.push(...layer.report);
            }
            if (source !== undefined)
                report.push(
                    `career ${career.id}: its front end${rows.some((r) => r.action === "practice") ? " and Practice" : ""} - ${entry === undefined ? `no converted level of ${source}: not run` : `${source}, the converted level Load_${portedLevels.loadOf(entry)}`}`,
                );
        }
        report.push(...addCasOf(career, career.trick_set.scripts, game, decompile, compileScripts, installs, menus));
    }
    return report;
}
// (round CAREERCAS) A career's Create-a-Skater set (career_cas.ts) from its staged scripts (`scriptsFolder`, under the
// career's folder): its game's CAS rig, its install and the rig its parts are re-skinned by - its clips' (the trick set's
// anims), or (round T1CAS) the rig's own when the career brings no clips (THUG1's: CasRig.retarget). Returns report lines.
function addCasOf(
    career: Career,
    scriptsFolder: string,
    game: string,
    decompile: Decompile,
    compileScripts: (scripts: ReadonlyMap<number, Uint8Array>, names: ReadonlyMap<number, string>) => string,
    installs: Readonly<Partial<Record<string, string>>>,
    menus: ReadonlySet<number>,
): string[] {
    const report: string[] = [];
    const rigOf = CAS_RIGS[career.game.toUpperCase()];
    const install = rigOf === undefined ? undefined : installs[rigOf.install];
    const tricks = careerTricks.get(career);
    const built = builtAnims(career);
    // (round T4CAS3: the skater on its game's own skeleton - the parts as they are - or re-skinned onto THUG2's by
    // the clips' rig; round T1CAS: a career without clips of its game by its rig's own)
    const skin =
        built?.own !== undefined
            ? { own: built.own }
            : built?.retarget !== undefined
              ? { retarget: built.retarget }
              : rigOf?.retarget !== undefined && install !== undefined
                ? { retarget: rigOf.retarget(install, game) }
                : undefined;
    if (rigOf === undefined || install === undefined || skin === undefined) {
        report.push(
            `career ${career.id}: its Create-a-Skater: THUG2's (${rigOf === undefined ? `no CAS rig for ${career.game}` : `no ${career.game} install`})`,
        );
        return report;
    }
    const scripts = path.join(careerFolder.get(career) ?? "", scriptsFolder);
    // (round T3CAS2: THPS3's CAS translated - career_cas_thps3.ts; round T3CAS8: its parts on THPS3's own skeleton)
    if (rigOf.translate && !("own" in skin)) {
        report.push(
            `career ${career.id}: its Create-a-Skater: THUG2's (THPS3's translated CAS needs its own skeleton)`,
        );
        return report;
    }
    const set =
        rigOf.translate && "own" in skin
            ? buildThps3CasSet(career.id, scripts, install, skin.own, decompile)
            : buildCasSet(
                  career.id,
                  scripts,
                  game,
                  install,
                  skin,
                  decompile,
                  compileScripts,
                  new Set(tricks?.fields.keys() ?? []),
                  rigOf,
                  menus,
                  // (round CAREERPLAY: the shop rows' screens of its game, and the port's screens of its menu)
                  (career.shop?.lists ?? []).flatMap((l) => (l.opens === undefined ? [] : [l.opens.script])),
                  menuScreenScripts(career.game),
                  // (round CAREERPLAY2: its menu's Create-a-Skater row's script - a brought call of it enters the CAS in
                  // its game's screen)
                  appearanceScript(career.game),
                  // (round SHOPCAM3: the textures its trick set's scripts name - the shop skater's blink - its own too)
                  tricks === undefined ? [] : [tricks.ns],
              );
    if (tricks !== undefined && set.owned?.length) tricks.ns = set.owned[0]!;
    careerCas.set(career, set);
    if ("retarget" in skin) careerRig.set(career, skin.retarget);
    report.push(`career ${career.id}: its Create-a-Skater - ${set.report.join("; ")}`);
    return report;
}

// (round T1CUT2) the rig a career's skater parts were re-skinned by (addCasOf), for its cutscenes' stand-ins
const careerRig = new WeakMap<Career, Retarget>();

// (round T1CUT2) The careers' cutscenes (their staging's cutscenes folder, installed by core's installFiles) with their
// stand-ins on the career skater's rig (career_cutscenes.ts) - after the install. Returns report lines.
export function writeCareerCutscenes(careers: readonly Career[], overlay: string): string[] {
    const report: string[] = [];
    for (const career of careers) {
        const rig = careerRig.get(career);
        const folder = careerFolder.get(career);
        if (rig === undefined || folder === undefined) continue;
        report.push(
            ...careerCutscenes.writeStandIns(
                path.join(path.dirname(folder), "cutscenes"),
                overlay,
                rig,
                `career ${career.id}`,
            ),
        );
    }
    return report;
}

// The careers' CAS models and textures into the overlay. Returns report lines.
export function writeCareerCas(careers: readonly Career[], overlay: string): string[] {
    const report: string[] = [];
    for (const career of careers) {
        const set = careerCas.get(career);
        if (set !== undefined) report.push(`career ${career.id}: ${writeCasFiles(set, overlay)} Create-a-Skater files`);
    }
    return report;
}

// (round SRCDEFS) each career's source layer and globals (career_definitions.ts), by addSourceDefinitions
const careerSourceDefs = new WeakMap<Career, careerDefinitions.SourceDefinitions>();
export const sourceDefinitionsOf = (career: Career): careerDefinitions.SourceDefinitions | undefined =>
    careerSourceDefs.get(career);

// (round FSPAUSE2) The career's own NeverScript the pipeline injects into levels.qb (addToLevels) besides its source
// layer: its trick set's, its Create-a-Skater set's, its cheats' and its front-end layer's - one list, which addToLevels
// writes and addSourceDefinitions takes as the career's code (careerInjected).
// (round CAREERMOVES; round UNDEFHEADS: with its messages' scripts as every layer has used them by now - messagesNs)
const injectedTricks = (c: Career): string | undefined => {
    const tricks = careerTricks.get(c);
    return tricks === undefined ? undefined : tricks.ns + tricks.messagesNs();
};
const injectedCas = (c: Career): string | undefined => careerCas.get(c)?.ns; // (round CAREERCAS)
const injectedCheats = (c: Career): string | undefined => careerCheatsOf.get(c)?.ns; // (round T3CHEATS)
const injectedFrontEnd = (c: Career): string | undefined => careerFrontEnd.get(c)?.ns; // (round CAREERSHOP2)
const INJECTED_PARTS = [injectedTricks, injectedCas, injectedCheats, injectedFrontEnd];
export const careerInjectedNs = (career: Career): string => INJECTED_PARTS.map((f) => f(career) ?? "").join("");

// (round FSPAUSE2) The career's injected scripts (careerInjectedNs, compiled: `compileNs` NeverScript -> .qb bytes) as
// career_resolution's careerOwn reads them back from the overlay - the scripts of the career's prefix (`<id>_*`) -, their
// bodies and names.
export function careerInjected(
    career: Career,
    compileNs: (text: string) => Uint8Array,
): { bodies: Map<number, readonly scriptPort.Tok[]>; names: Map<number, string> } {
    const bodies = new Map<number, readonly scriptPort.Tok[]>();
    const names = new Map<number, string>();
    const text = careerInjectedNs(career);
    if (text.trim() === "") return { bodies, names };
    const source = new scriptPort.Source(Buffer.from(compileNs(text)), `${career.id}_injected.qb`, true);
    const prefix = `${career.id}_`.toLowerCase();
    for (const [k, body] of source.scripts) {
        const name = source.names.get(k) ?? "";
        if (!name.toLowerCase().startsWith(prefix)) continue;
        bodies.set(k, body);
        names.set(k, name);
    }
    return { bodies, names };
}

// (round SRCDEFS) Every career with its game's scripts staged gets its game's own definition of every script and global
// its code reaches that THUG2 defines otherwise (career_definitions.ts) - after its trick set (addMoves) and its
// Create-a-Skater set (addCas): what they install is theirs. (round FSPAUSE2) `compileNs`: NeverScript text as .qb
// bytes - the career's injected scripts (careerInjected) are its code too. Returns report lines.
export function addSourceDefinitions(
    careers: readonly Career[],
    game: string,
    decompile: Decompile,
    compileScripts: (scripts: ReadonlyMap<number, Uint8Array>, names: ReadonlyMap<number, string>) => string,
    compileNs?: (text: string) => Uint8Array,
): string[] {
    const report: string[] = [];
    const todo = careers.filter((c) => (c.source_scripts ?? c.trick_set) !== undefined);
    // (round T1FLAGS3) the source layer's statement rewrites: the trick set's, then its cheats' (a command both rewrite:
    // the trick set's first, the cheats' on its result) and the scripts they take as there
    const sourceRewrites = (
        tricks: { rewrites: ReadonlyMap<number, Rewrite>; provided: readonly number[] } | undefined,
        cheats: CareerCheats | undefined,
        game: string,
    ): { rewrites?: ReadonlyMap<number, Rewrite>; provided?: readonly number[] } => {
        const own = LAYER_REWRITES[game.toUpperCase()]?.() ?? new Map<number, Rewrite>();
        const ownProvided = (LAYER_PROVIDED[game.toUpperCase()] ?? []).map((n) => qb.checksum(n));
        if (tricks === undefined && cheats?.rewrites === undefined && !own.size) return {};
        const rewrites = new Map<number, Rewrite>([...own, ...(tricks?.rewrites ?? [])]);
        for (const [k, own] of cheats?.rewrites ?? []) {
            const before = rewrites.get(k);
            rewrites.set(
                k,
                before === undefined
                    ? own
                    : (toks) => {
                          const t = before(toks);
                          return t === null ? null : own(t);
                      },
            );
        }
        return { rewrites, provided: [...(tricks?.provided ?? []), ...(cheats?.provided ?? []), ...ownProvided] };
    };
    if (!todo.length) return report;
    const thug2 = readThug2(game);
    const t2 = new scriptPort.Thug2(game);
    const hosts = readHosts();
    for (const career of todo) {
        const folder = careerFolder.get(career) ?? "";
        const scripts = path.join(folder, (career.source_scripts ?? career.trick_set)!.scripts);
        if (!fs.existsSync(scripts)) exitWith(`career ${career.id}: ${scripts} not found`);
        const tricks = careerTricks.get(career);
        const cas = careerCas.get(career);
        const takenScripts = new Set<number>();
        const takenGlobals = new Set<number>();
        // (what its other parts install: the trick set's fields and lacks, its skater layer's names, its CAS set's)
        for (const k of tricks?.fields.keys() ?? []) takenGlobals.add(k);
        for (const n of tricks?.lacks ?? []) takenGlobals.add(qb.checksum(n));
        for (const n of cas?.names ?? []) takenGlobals.add(qb.checksum(n));
        for (const k of tricks?.layerNames ?? []) takenScripts.add(k);
        // (its front-end layer's: `<global> = {<THUG2's name>=<the career's> ...}` - career_front_end.ts)
        const frontEnd = careerFrontEnd.get(career);
        const layerText =
            frontEnd === undefined
                ? undefined
                : new RegExp(`^${frontEnd.global} = \\{\\n([^]*?)^\\}`, "m").exec(frontEnd.ns);
        for (const m of layerText?.[1]?.matchAll(/^\s+([A-Za-z0-9_]+)=/gm) ?? []) takenScripts.add(qb.checksum(m[1]!));
        // (and its HUD profile's scripts, run in THUG2's names' place - ported_career_hud.ts)
        for (const s of careerHud.get(career)?.scripts.keys() ?? []) takenScripts.add(qb.checksum(s));
        const injected = compileNs === undefined ? undefined : careerInjected(career, compileNs).bodies;
        // (round DROPROWS: its translations' drops and left-out tests counted under the career - left_out_tests_gate.ts)
        setDropScope(`${career.id}/overlay`);
        const defs = careerDefinitions.buildSourceDefinitions({
            id: career.id,
            ...(injected === undefined ? {} : { injected }),
            game: career.game,
            ...(career.flow === undefined ? {} : { flow: career.flow }),
            scripts,
            staging: path.dirname(folder),
            thug2,
            t2,
            hosts,
            taken: { scripts: takenScripts, globals: takenGlobals },
            // (round TWIN7: the engine reads its physics profile's names through the profile)
            physicsKeys: careerProfile.get(career)?.keys ?? [],
            ...(tricks === undefined
                ? {}
                : {
                      layerBodies: careerDefinitions.bodiesOf(tricks.translated),
                      renames: tricks.renames,
                  }),
            // (the trick set's statement rewrites, and - round T1FLAGS3 - its cheats': THUG1's pause Options' codes row)
            ...sourceRewrites(tricks, careerCheatsOf.get(career), career.game),
            compileScripts,
            decompile,
            ...(tricks?.specialItems === undefined
                ? {}
                : { specialItems: tricks.specialItems.port, madeItems: tricks.specialItems.ns }),
        });
        setDropScope("");
        careerSourceDefs.set(career, defs);
        report.push(careerDefinitions.report(career.id, defs));
    }
    return report;
}
// (round SRCDEFS) The source layers' special items' files into the overlay. Returns report lines.
export function writeSourceDefinitions(careers: readonly Career[], overlay: string): string[] {
    const report: string[] = [];
    for (const career of careers) {
        const items = careerSourceDefs.get(career)?.specialItems;
        if (items?.load)
            report.push(
                `career ${career.id}: its source layer's special items (${items.items.length}: ${items.items.join(" ")}) - ${items.port.write(overlay)}`,
            );
        if (items?.unconverted.length)
            report.push(
                `career ${career.id}: source layer special items not converted: ${items.unconverted.join(" ")}`,
            );
    }
    return report;
}

// Every name the source game's scripts (a staged folder of .qb files) use: their checksum name tables' checksums.
function sourceScriptNames(folder: string, weights: boolean): Set<number> {
    const out = new Set<number>();
    for (const f of fs.readdirSync(folder)) {
        if (!f.toLowerCase().endsWith(".qb")) continue;
        // (the name table's tokens - not QbFile, which refuses a file with a value it can't read; round T1SKATER: in the
        // game's format - THUG1's randoms carry weights, read without them its tokens run off after the first)
        for (const [, t, p] of qb.tokens(fs.readFileSync(path.join(folder, f)), weights))
            if (t === 0x2b) out.add(p.readUInt32LE(0));
    }
    return out;
}
// (round CAREERMOVES) a career's moves (addMoves; the record's table)
export const movesOf = (career: Career): readonly MoveRecord[] | undefined => careerMoveRecords.get(career);
export const trickSetOf = (career: Career): TrickSet | undefined => careerTricks.get(career);

// (round CAREERHUD) each career's HUD profile - its source game's HUD (ported_career_hud.ts) - set by addHud.
const careerHud = new WeakMap<Career, HudProfile>();

// (round CAREERHUD) Gives each career its game's HUD profile (`profileOf(game)`: built once per game from its install,
// undefined when the game has none or isn't installed - the career then keeps THUG2's HUD). Returns the profiles used
// (one per game) and a line per career for the report.
export function addHud(
    careers: readonly Career[],
    profileOf: (game: string) => HudProfile | undefined,
): { profiles: HudProfile[]; report: string[] } {
    const profiles = new Map<string, HudProfile | undefined>();
    const report: string[] = [];
    for (const career of careers) {
        const game = career.game.toUpperCase();
        if (!profiles.has(game)) profiles.set(game, profileOf(game));
        const profile = profiles.get(game);
        if (profile === undefined) {
            report.push(`career ${career.id}: THUG2's HUD (no HUD of ${career.game}'s found)`);
            continue;
        }
        careerHud.set(career, profile);
        report.push(
            `career ${career.id}: ${game}'s HUD (${profile.scripts.size} scripts, ${profile.pictures.size} pictures, ${profile.fonts.size} fonts)`,
        );
    }
    return { profiles: [...profiles.values()].filter((p) => p !== undefined), report };
}

// (round T1GAP5) each career's own fonts' entry text (` fonts=[...]`, ported_career_hud.ts writeCareerFonts), set by
// addFonts: `write(game)` writes a game's fonts once and gives the entry text and the count. A line per career.
const careerFonts = new WeakMap<Career, string>();
export function addFonts(
    careers: readonly Career[],
    write: (game: string) => { entry: string; written: number },
): string[] {
    const games = new Map<string, { entry: string; written: number }>();
    const report: string[] = [];
    for (const career of careers) {
        const game = career.game.toUpperCase();
        if (!games.has(game)) games.set(game, write(game));
        const fonts = games.get(game)!;
        if (fonts.written === 0) continue;
        careerFonts.set(career, fonts.entry);
        report.push(`career ${career.id}: ${fonts.written} font(s) of ${career.game}'s under its HUD's names`);
    }
    return report;
}

// (round UISKATER) Each career's menu skin from its game (career_skin.ts - `skinOf(game)`: once per game, undefined
// when the game has none or isn't installed: the career's menus keep the house's fonts and sounds). Returns the skins
// used (one per game) and a line per career for the report.
const careerSkins = new WeakMap<Career, CareerSkin>();
export function addSkin(
    careers: readonly Career[],
    skinOf: (game: string) => CareerSkin | undefined,
): { skins: CareerSkin[]; report: string[] } {
    const skins = new Map<string, CareerSkin | undefined>();
    const report: string[] = [];
    for (const career of careers) {
        const game = career.game.toUpperCase();
        if (!skins.has(game)) skins.set(game, skinOf(game));
        const skin = skins.get(game);
        if (skin === undefined) {
            report.push(
                `career ${career.id}: the house's menu fonts and sounds (no menu skin of ${career.game}'s found)`,
            );
            continue;
        }
        careerSkins.set(career, skin);
        report.push(
            `career ${career.id}: ${game}'s menu fonts (${Object.values(skin.fonts).join(", ") || "none"}) and sounds (${Object.keys(skin.sounds).join(", ") || "none"})`,
        );
    }
    return { skins: [...skins.values()].filter((s) => s !== undefined), report };
}

// (round CAREERPHYSICS) The careers' physics (career_physics.ts) from their staged physics.qb and THUG2's
// (scripts\game\skater\physics.qb), and each one's stats' indexes - its game's STATS_<x>, or THUG2's for a career
// without its game's physics. Returns a line per career for the report.
export function addPhysics(careers: readonly Career[], thug2Physics: Uint8Array): string[] {
    const report: string[] = [];
    const thug2Stats = new Map<string, number>();
    for (const [name, value] of new qb.QbFile(thug2Physics, "physics.qb").globals) {
        const text = THUG2_STAT_CONSTANTS.get(name.value);
        if (text !== undefined && typeof value === "number") thug2Stats.set(text, value);
    }
    for (const career of careers) {
        const names = career.stats?.names?.map((n) => n.name) ?? [];
        if (career.physics !== undefined) {
            const folder = careerFolder.get(career);
            const file = path.join(folder ?? "", career.physics.qb);
            if (folder === undefined || !fs.existsSync(file)) exitWith(`career ${career.id}: ${file} not found`);
            const profile = careerPhysics(
                fs.readFileSync(file),
                thug2Physics,
                names,
                `${career.id} physics.qb`,
                withEngineFacts(career.game, career.physics.engine), // (round T3SHOP2, D-121)
                career.physics.exceptions,
            );
            careerProfile.set(career, profile);
            careerStatIndex.set(career, profile.statIndex);
            report.push(
                `career ${career.id}: its game's physics (${profile.values} values; THUG2's ${profile.fixed.join(", ") || "none"} fixed)`,
            );
        } else if (names.length) {
            const index = new Map<string, number>();
            for (const n of names) {
                const i = statIndexOf(n, thug2Stats);
                if (i !== undefined) index.set(n, i);
            }
            careerStatIndex.set(career, index);
        }
        const missing = names.filter((n) => !careerStatIndex.get(career)?.has(n));
        if (missing.length) exitWith(`career ${career.id}: no stat index for ${missing.join(", ")}`);
    }
    return report;
}
// THUG2's STATS_<x> constants (physics.qb), by checksum: the stat (lower case, STATS_ dropped).
const THUG2_STAT_CONSTANTS = new Map(
    ["air", "run", "ollie", "speed", "spin", "flipspeed", "switch", "railbalance", "lipbalance", "manual"].map((n) => [
        qb.checksum(`STATS_${n}`),
        n,
    ]),
);

// Every staging folder's careers, in the staging folders' order and by file name.
export function loadCareers(game: string): Career[] {
    const careers: Career[] = [];
    const ids = new Set<string>();
    for (const staging of portedLevels.stagingFolders(game)) {
        const folder = path.join(game, staging, CAREERS_FOLDER);
        if (!fs.existsSync(folder)) continue;
        for (const name of fs
            .readdirSync(folder)
            .filter((n) => n.toLowerCase().endsWith(".json") && !isScriptGlobals(path.join(folder, n)))
            .sort()) {
            const file = path.join(folder, name);
            const career = JSON.parse(fs.readFileSync(file, "utf8")) as Career;
            checkCareer(career, file);
            careerFolder.set(career, folder);
            if (ids.has(career.id)) exitWith(`${file}: career ${career.id} twice`);
            ids.add(career.id);
            careers.push(career);
        }
    }
    return careers;
}

// (round T1VOICE) A career's own stream packs: the folders of its converter's staging folder's streams that hold a pack
// (<staging>\streams\<folder>\pcm.wad - core level_port/stream_pack.ts; installed into the overlay's streams\<folder>
// as they are, core ported_levels.installFiles). The staging folder is the career json's (careers\..).
export function careerStreamPacks(career: Career): string[] {
    const folder = careerFolder.get(career);
    return folder === undefined ? [] : streamPacksBeside(folder);
}
// The pack folders of the staging folder whose careers folder is `careersFolder`.
export function streamPacksBeside(careersFolder: string): string[] {
    const streams = findCaseless(path.dirname(careersFolder), "streams");
    if (streams === null || !fs.statSync(streams).isDirectory()) return [];
    return fs
        .readdirSync(streams, { withFileTypes: true })
        .filter((e) => e.isDirectory() && findCaseless(streams, e.name, "pcm.wad") !== null)
        .map((e) => e.name)
        .sort();
}

function quoted(text: string): string {
    return `"${text.replaceAll('"', "")}"`;
}

// (round T1STORY) a story career's story and difficulty as the engine reads them (src/game/skate/ported_career_story.h)
export interface StoryGoalData {
    text: string;
    goal?: string;
    final?: boolean;
}
export interface StoryChapterData {
    title: string;
    description: string;
    level: string | null;
    level_title: string;
    num: number;
    open: boolean;
    stages: { needed: number; completion_script: string | null; goals: StoryGoalData[] }[];
}
export interface StoryData {
    chapters: StoryChapterData[];
    tables: Record<string, string>;
    // (the source game's chapter menu - its pause menu's VIEW GOALS - and the global of the chapter it shows)
    menu?: { script: string; chapter: string };
    // (round T1CUT2) the new story's start (the converter's, from THUG1's scripts - its thug1_new_story.ts): a new story
    // begins with the sequence's global set (`global`: THUG1's story_options_change_level) in its start level (`start`,
    // a load script; `levels`: its career entry - a level of no goals, outside the career's level list); each level of
    // the sequence runs its script once loaded (`cinematics`: THUG1's StandardGameFlow branches); the career's
    // Create-a-Skater's DONE goes on with `after_cas` (THUG1's show_intro_2); (round T1BEDROOM) its create options spawn
    // `cas_spawns` each time they open (what THUG1's create_pre_cas_menu spawned: set_cas_cam - the room's camera, the
    // skater posed for the menu); (round T1PAUSE) outside the sequence (its global not 1 - the CAS room loaded by the pause
    // menu's Edit Appearance, whose startup script opens the create options) the DONE goes on with `cas_exit` instead
    // (THUG1's create_pre_cas_menu's other Done: exit_cas - back to the level it came from)
    new_story?: NewStoryData;
}
export interface NewStoryData {
    start: string;
    global: string;
    cinematics: { load_script: string; script: string }[];
    after_cas?: string;
    cas_spawns?: string[];
    cas_exit?: string;
    levels: CareerLevel[];
}
export interface DifficultyData {
    rows: { text: string; dif: number; description: string }[];
    too_easy_flags: string[];
}
// The engine's tables: THUG1's names (the keys) of the story's globals it reads
export const STORY_ENGINE_TABLES = [
    "CHAPTER_GOALS",
    "CHAPTER_NUM_GOALS_TO_COMPLETE",
    "CHAPTER_COMPLETION_SCRIPTS",
    "CHAPTER_STATUS",
];
const STORY_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

function checkStory(career: Career, bad: (why: string) => never): void {
    const story = career.story as StoryData;
    if (!Array.isArray(story.chapters) || !story.chapters.length) bad("the story has no chapters");
    if (typeof story.tables !== "object" || story.tables === null) bad("the story has no tables");
    if (story.menu !== undefined && (!STORY_NAME.test(story.menu.script) || !STORY_NAME.test(story.menu.chapter)))
        bad("the story's menu isn't a script and a global");
    const start = story.new_story;
    if (start !== undefined) {
        const names = [
            start.start,
            start.global,
            ...(start.after_cas === undefined ? [] : [start.after_cas]),
            ...(start.cas_spawns ?? []),
            ...(start.cas_exit === undefined ? [] : [start.cas_exit]),
            ...start.cinematics.flatMap((c) => [c.load_script, c.script]),
        ];
        if (!names.every((n) => typeof n === "string" && STORY_NAME.test(n)))
            bad("the new story's start, global, scripts or levels aren't names");
        if (!Array.isArray(start.levels) || !start.levels.some((l) => l.load_script === start.start))
            bad("the new story's start level has no career entry");
    }
    for (const t of STORY_ENGINE_TABLES)
        if (typeof story.tables[t] !== "string" || !STORY_NAME.test(story.tables[t]!))
            bad(`the story's table ${t} is missing`);
    const levels = new Set(career.levels.map((l) => l.level));
    story.chapters.forEach((c, i) => {
        if (typeof c.title !== "string" || typeof c.open !== "boolean" || !Array.isArray(c.stages))
            bad(`story chapter ${i}: no title, open or stages`);
        if (c.level !== null && !levels.has(c.level))
            bad(`story chapter ${i}: level ${String(c.level)} isn't the career's`);
        for (const st of c.stages) {
            if (!Number.isInteger(st.needed) || !Array.isArray(st.goals))
                bad(`story chapter ${i}: a stage without needed / goals`);
            for (const g of st.goals)
                if (typeof g.text !== "string" || (g.goal !== undefined && !STORY_NAME.test(g.goal)))
                    bad(`story chapter ${i}: a goal without text or with a bad id`);
        }
    });
    if (career.difficulty !== undefined) {
        const d = career.difficulty as DifficultyData;
        if (!Array.isArray(d.rows) || !d.rows.length || !Array.isArray(d.too_easy_flags))
            bad("the difficulty has no rows / too_easy_flags");
        for (const r of d.rows)
            if (typeof r.text !== "string" || !Number.isInteger(r.dif) || typeof r.description !== "string")
                bad("a difficulty row without text, dif or description");
        for (const f of d.too_easy_flags) if (!STORY_NAME.test(f)) bad(`difficulty flag ${f} isn't a name`);
    }
}

// A career level's entry in ported_careers (its levels, its new story's start level).
export function levelEntryText(career: Career, level: CareerLevel): string {
    const extra = [
        level.career_qb !== undefined ? ` career_qb=${quoted(level.career_qb)}` : "",
        level.career_nodes !== undefined ? ` career_nodes=${level.career_nodes}` : "",
        level.start_goal !== undefined ? ` start_goal=${level.start_goal}` : "",
        level.run_script !== undefined
            ? ` start_run_script=${level.start_run_script} run_script=${level.run_script} end_run_script=${level.end_run_script}`
            : "",
        level.competition ? " competition=1" : "",
        level.frontend_level === 1 ? " frontend_level=1" : "",
        levelScreenText(level),
        levelTvText(careerLevelTv.get(career)?.get(level.level), careerLevelModels.has(career)),
    ].join("");
    return (
        `{level=${quoted(level.level)} load_script=${level.load_script} title=${quoted(level.title)} ` +
        `goals_script=${level.goals_script} flag=ported_career_open_${level.level.toLowerCase()} ` +
        // (round T3COMP: a career whose unlock script announces its levels - the flag of one opened, not yet announced:
        // ported_career_open_by_goals / ported_career_show_unlocks)
        (career.unlock_script === undefined
            ? ""
            : `announce_flag=ported_career_announce_${level.level.toLowerCase()} `) +
        `${unlockText(level.unlock)} goals=[${level.goals.join(" ")}]${extra}}`
    );
}

// story={tables={CHAPTER_GOALS=<global> ..} chapters=[{load=<load script>|none open=0|1 title=".." description=".."
// level_title=".." num=N stages=[{needed=N goals=[{text=".." [goal=<id>] [final]}]}]}]} difficulty={rows=[{text=".."
// dif=N description=".."}] too_easy_flags=[..]}
export function storyEntryText(career: Career): string {
    if (career.story === undefined) return "";
    const story = career.story as StoryData;
    const loadOf = new Map(career.levels.map((l) => [l.level, l.load_script]));
    const tables = Object.entries(story.tables)
        .map(([k, v]) => `${nsKey(k)}=${v}`)
        .join(" ");
    const chapters = story.chapters
        .map((c) => {
            const stages = c.stages
                .map(
                    (st) =>
                        `{needed=${st.needed} goals=[${st.goals
                            .map(
                                (g) =>
                                    `{text=${quoted(g.text)}${g.goal === undefined ? "" : ` goal=${g.goal}`}${g.final ? " final" : ""}}`,
                            )
                            .join(" ")}]}`,
                )
                .join(" ");
            const load = c.level === null ? "none" : loadOf.get(c.level)!;
            return (
                `{load=${load} open=${c.open ? 1 : 0} title=${quoted(c.title)} description=${quoted(c.description)} ` +
                `level_title=${quoted(c.level_title)} num=${c.num} stages=[${stages}]}`
            );
        })
        .join(" ");
    // (`create`, not `script`: a word of the script language)
    const menu = story.menu === undefined ? "" : ` menu={create=${story.menu.script} chapter=${story.menu.chapter}}`;
    const start = story.new_story;
    const newStory =
        start === undefined
            ? ""
            : ` new_story={start=${start.start}${start.after_cas === undefined ? "" : ` after_cas=${start.after_cas}`} ` +
              (start.cas_spawns?.length ? `cas_spawns=[${start.cas_spawns.join(" ")}] ` : "") +
              `cinematics=[${start.cinematics.map((c) => `{load=${c.load_script} cinematic=${c.script}}`).join(" ")}] ` +
              `levels=[${start.levels.map((l) => levelEntryText(career, l)).join(" ")}]}`;
    let text = ` story={tables={${tables}} chapters=[${chapters}]${menu}${newStory}}`;
    if (career.difficulty !== undefined) {
        const d = career.difficulty as DifficultyData;
        text += ` difficulty={rows=[${d.rows
            .map((r) => `{text=${quoted(r.text)} dif=${r.dif} description=${quoted(r.description)}}`)
            .join(" ")}] too_easy_flags=[${d.too_easy_flags.join(" ")}]}`;
    }
    return text;
}

function partText(part: Part): string {
    if (part.kind === "points") return `unlock=points points=${part.points}`;
    if (part.kind === "levels_open") return `unlock=levels_open open_levels=[${part.levels.map(quoted).join(" ")}]`;
    return `unlock=goals goals_needed=${part.goals} from=[${part.from.map(quoted).join(" ")}]`;
}

// A level's unlock rule as the overlay's scripts read it (ported_career_level_open).
export function unlockText(unlock: Unlock): string {
    if (unlock.kind === "start") return "unlock=start";
    if (unlock.kind === "none") return "unlock=none";
    if (unlock.kind === "cash") return `unlock=cash cash_price=${unlock.price}`;
    // (a story level: open from the start when its first chapter is; else closed until the story opens it - its flag)
    if (unlock.kind === "story") return unlock.open ? "unlock=start" : "unlock=story";
    if (unlock.kind === "all") return `unlock=all parts=[${unlock.of.map((p) => `{${partText(p)}}`).join(" ")}]`;
    return partText(unlock);
}

const MAX_SPECIAL_SLOTS = 10; // (a profile's specials: master_skater_list's ten slots)
function checkBindings(
    where: string,
    bindings: { trick_mapping?: Record<string, string>; specials?: CareerSpecialSlot[] },
    bad: (why: string) => never,
): void {
    for (const [combo, trick] of Object.entries(bindings.trick_mapping ?? {}))
        if (!NAME.test(combo) || !NAME.test(trick))
            bad(`${where}.trick_mapping: "${combo}" -> "${trick}" isn't a key combo and trick`);
    const specials = bindings.specials ?? [];
    if (specials.length > MAX_SPECIAL_SLOTS)
        bad(`${where}.specials: ${specials.length} slots (a profile has ${MAX_SPECIAL_SLOTS})`);
    for (const slot of specials)
        if (!NAME.test(slot.trickslot) || !NAME.test(slot.trickname))
            bad(`${where}.specials: "${slot.trickslot}" -> "${slot.trickname}" isn't a key combo and trick`);
}
// (round SPECIALS) Every binding of a career's skater_profile whose trick isn't in its trick set (`fields`, by checksum):
// "<where> <key combo> -> <trick>". The engine keeps a career's bindings to its set's tricks (career_profile.h
// keep_to_career_tricks gives such a binding the default of its key / slot - these defaults), so they must all be in it.
export function foreignBindings(profile: CareerSkaterProfile, fields: ReadonlyMap<number, unknown>): string[] {
    const out: string[] = [];
    const check = (
        where: string,
        bindings: { trick_mapping?: Record<string, string>; specials?: CareerSpecialSlot[] },
    ) => {
        for (const [combo, trick] of Object.entries(bindings.trick_mapping ?? {}))
            if (!fields.has(qb.checksum(trick))) out.push(`${where} ${combo} -> ${trick}`);
        for (const slot of bindings.specials ?? [])
            if (slot.trickname !== "Unassigned" && !fields.has(qb.checksum(slot.trickname)))
                out.push(`${where} ${slot.trickslot} -> ${slot.trickname}`);
    };
    check("skater_profile", profile);
    for (const [skater, own] of Object.entries(profile.skaters ?? {})) check(`skater_profile.skaters.${skater}`, own);
    return out;
}
function checkSkaterProfile(profile: CareerSkaterProfile, bad: (why: string) => never): void {
    if (profile.skater !== undefined && !NAME.test(profile.skater))
        bad(`skater_profile.skater "${profile.skater}" isn't a name`);
    checkBindings("skater_profile", profile, bad);
    for (const [skater, own] of Object.entries(profile.skaters ?? {})) {
        if (!NAME.test(skater)) bad(`skater_profile.skaters: "${skater}" isn't a skater's name`);
        checkBindings(`skater_profile.skaters.${skater}`, own, bad);
    }
}

// (round CAREERPROFILE) The career entry's `skater_profile={...}` (the engine's career_profile.h apply_defaults reads it).
function bindingsText(bindings: { trick_mapping?: Record<string, string>; specials?: CareerSpecialSlot[] }): string {
    const parts: string[] = [];
    if (bindings.trick_mapping !== undefined)
        parts.push(
            `trick_mapping={${Object.entries(bindings.trick_mapping)
                .map(([combo, trick]) => `${combo}=${trick}`)
                .join(" ")}}`,
        );
    if (bindings.specials !== undefined)
        parts.push(
            `specials=[${bindings.specials.map((s) => `{trickslot=${s.trickslot} trickname=${s.trickname}}`).join(" ")}]`,
        );
    return parts.join(" ");
}
export function skaterProfileText(profile: CareerSkaterProfile | undefined): string {
    if (profile === undefined) return "";
    const parts: string[] = [];
    if (profile.skater !== undefined) parts.push(`skater=${profile.skater}`);
    const shared = bindingsText(profile);
    if (shared) parts.push(shared);
    const own = Object.entries(profile.skaters ?? {});
    if (own.length) parts.push(`skaters={${own.map(([skater, b]) => `${skater}={${bindingsText(b)}}`).join(" ")}}`);
    return ` skater_profile={${parts.join(" ")}}`;
}

// (round MUSICPAUSE) The source games whose pause menu let the music play on as it was left, whatever had paused it
// before: THPS3's ways out of the pause menu (scripts/game.qb do_backend_continue, Paused_menu_backevent,
// front_end_set_inactive) all run UnPauseMusicAndStreams; THPS4's exit_pause_menu (scripts/gamemenu.qb) runs PauseMusic 0
// with a goal active, and otherwise when ALWAYSPLAYMUSIC is set - its default (gamemenu.qb: ALWAYSPLAYMUSIC = 1; only
// THPS4's own sound menu's music mode cleared it, and that menu isn't ported). Their career scripts lean on it: a goal
// that paused the music (THPS4's College parade, Sch_ParadeMusic) leaves it paused when it ends or fails, and the next
// way out of the pause menu brings it back. THUG1 and THUG2 resume only music that was playing when the menu opened
// (exit_pause_menu's music_was_paused) - so a career of these games says so in its entry (`pause_resumes_music=1`) and
// the pause menu's exit (addCareerPauseExitMusic) resumes the music as its game did. (THPS2 had no such scripts: not
// known, left out.)
export const GAMES_PAUSE_RESUMES_MUSIC: ReadonlySet<string> = new Set(["THPS3", "THPS4"]);
export const pauseResumesMusic = (career: Career): boolean => GAMES_PAUSE_RESUMES_MUSIC.has(career.game.toUpperCase());

// (round T1GAP5) The source games whose HUD clock showed the time left of every goal with a time limit: THUG1's goals
// carry no show_goal_timer (none of its scripts gives one, its exe never reads the name - THUG2's goal clock asks for it,
// Objective::shows_clock) and its HUD's the_time (panelstuff.qb create_panel_stuff) showed any timed goal's clock. A
// career of these games says so in its entry (`goal_clock=time_limit`; the engine's ported_career.h
// goal_clock_shows_time_limit). (THPS4's converter gives each of its goals show_goal_timer instead - thps4_career.ts.)
export const GAMES_GOAL_CLOCK_TIME_LIMIT: ReadonlySet<string> = new Set(["THUG1"]);
export const goalClockText = (career: Career): string =>
    GAMES_GOAL_CLOCK_TIME_LIMIT.has(career.game.toUpperCase()) ? " goal_clock=time_limit" : "";

// (round CAREERUI) A tier's points_to_open / places (CareerTier), a level's level-screen data (CareerLevel), the shop.
function tierOpening(tier: GoalTier): string {
    const places = Object.entries(tier.places ?? {});
    return (
        (tier.points_to_open !== undefined ? ` points_to_open=${tier.points_to_open}` : "") +
        (places.length ? ` places={${places.map(([s, where]) => `${nsKey(s)}=${quoted(where)}`).join(" ")}}` : "")
    );
}
export function levelScreenText(level: CareerLevel): string {
    const list = (key: string, names: readonly string[] | undefined): string =>
        names?.length ? ` ${key}=[${names.map(nsKey).join(" ")}]` : "";
    return [
        level.tier_goals?.length
            ? ` tier_goals=[${level.tier_goals.map((ids) => `{goals=[${ids.join(" ")}]}`).join(" ")}]`
            : "",
        list("stat_points", level.stat_points),
        list("cash_icons", level.cash_icons),
        level.deck_flag !== undefined ? ` deck_flag=${nsKey(level.deck_flag)}` : "",
        level.locked_text !== undefined ? ` locked_text=${quoted(level.locked_text)}` : "",
    ].join("");
}
// The shop's items, each with its career flag (shop_<list>_<n>) and what buying it does, as the overlay's shop scripts
// read them (ported_career_shop_*).
// (`scriptName`: the name a screen it opens goes by - its Create-a-Skater set's for a script the set brought,
// CasSet.scriptName)
export function shopText(shop: CareerShop | undefined, scriptName: (name: string) => string = (n) => n): string {
    if (shop === undefined) return "";
    const item = (it: ShopItem, list: number, n: number): string => {
        const parts = [
            `name=${quoted(it.name)} price=${it.price} description=${quoted(it.description)} kind=${it.kind}`,
            it.kind === "none" ? "" : ` flag=shop_${list}_${n}`,
            it.level !== undefined ? ` level_flag=ported_career_open_${it.level.toLowerCase()}` : "",
            it.skater !== undefined ? ` skater=${nsKey(it.skater)}` : "",
            it.name2 !== undefined ? ` name2=${quoted(it.name2)}` : "",
            it.total_cash !== undefined ? ` total_cash=${it.total_cash}` : "",
            it.cheat !== undefined ? ` cheat=${nsKey(it.cheat)}` : "",
            it.cheat_off !== undefined ? ` cheat_off=${nsKey(it.cheat_off)}` : "",
            it.movie !== undefined ? ` movie=${quoted(it.movie.replaceAll("\\", "/"))}` : "",
        ];
        return `{${parts.join("")}}`;
    };
    // (round CAREERPLAY: a row opening a screen of the game's own - `opens`)
    const opens = (l: ShopList): string =>
        l.opens === undefined
            ? ""
            : ` opens={screen=${nsKey(scriptName(l.opens.script))} params={${l.opens.flags.map(nsKey).join(" ")}}}`;
    return ` shop={title=${quoted(shop.title)} lists=[${shop.lists
        .map(
            (l, k) =>
                `{title=${quoted(l.title)}${opens(l)} items=[${l.items.map((it, n) => item(it, k, n)).join(" ")}]}`,
        )
        .join(" ")}]}`;
}

// The careers as NeverScript: `ported_careers = [ {career=<id> title=".." per_goal=N levels=[ {..} ] } ]`.
export function careersGlobal(careers: readonly Career[]): string {
    const lines = ["ported_careers = ["];
    for (const career of careers) {
        const perGoal = career.points.kind === "goal_points" ? career.points.per_goal : 0;
        const mode = career.flow === "classic" ? CLASSIC_MODE : CAREER_MODE;
        const statList = career.stats?.names?.map((n) => n.name) ?? [...STAT_NAMES];
        const stats =
            career.stats === undefined
                ? ""
                : ` stats={${statList.map((n) => `${nsKey(n)}=${career.stats!.start[n]!}`).join(" ")} points_available=${career.stats.points_available}}${career.stats.floor !== undefined ? ` stat_floor=${career.stats.floor}` : ""}`;
        // (round CAREERPHYSICS: stat_names - the career's stats screen's rows, THUG2's stat_names' form, each with its
        // stat index; physics - its game's physics.qb as the engine's game/rider/career_physics.h reads it)
        const statIndex = careerStatIndex.get(career);
        const statNames =
            career.stats?.names === undefined
                ? ""
                : ` stat_names=[${career.stats.names
                      .map(
                          (n) =>
                              `{name=${nsKey(n.name)} string=${quoted(n.label)} description=${quoted(n.description ?? "")}` +
                              ` stat_index=${statIndex?.get(n.name) ?? -1}}`,
                      )
                      .join(" ")}]`;
        const profile = careerProfile.get(career);
        const physics = profile === undefined ? "" : ` physics=${profile.ns}`;
        // (round C4CASH: goal_cash - what each goal pays; its presence says the career has money)
        const cash =
            career.cash === undefined
                ? ""
                : ` goal_cash={${Object.entries(career.cash.goals)
                      .map(([goal, amount]) => `${goal}=${amount}`)
                      .join(" ")}}`;
        const prefix =
            (career.script_prefix === undefined ? "" : ` script_prefix=${quoted(career.script_prefix)}`) +
            (career.meta_button_map === undefined ? "" : ` meta_button_map=${quoted(career.meta_button_map)}`) +
            (career.view_goals_count === undefined ? "" : ` view_goals_count=${career.view_goals_count ? 1 : 0}`);
        const unlockScript =
            (career.unlock_script === undefined ? "" : ` unlock_script=${career.unlock_script}`) +
            (career.secrets_script === undefined ? "" : ` secrets_script=${career.secrets_script}`);
        // (round C4MUSIC: music - the career's playlist, as THUG2's playlist_tracks; genre -1: none of THUG2's three,
        // the source game had none; round T1MUSIC: the source's own genre, and locked_by - the career flag the song waits
        // for, the engine's ported_career.cpp use_career_soundtrack)
        const music = career.music?.length
            ? ` music=[${career.music
                  .map(
                      (song) =>
                          `{band=${quoted(song.band)} track_title=${quoted(song.title)} genre=${song.genre ?? -1} ` +
                          `path=${quoted(song.path)}${song.locked_by === undefined ? "" : ` locked_by=${song.locked_by}`}}`,
                  )
                  .join(" ")}]`
            : "";
        // (round PROGOALS: goal_tiers - the engine reads each goal's tier from its flags, the tier's points and title)
        const tiers = career.goal_tiers?.length
            ? ` goal_tiers=[${career.goal_tiers
                  .map(
                      (t) =>
                          `{flag=${t.flag} title=${quoted(t.title)} spendable=${t.spendable ? 1 : 0} open_flag=${t.open_flag}${t.skater_param !== undefined ? ` skater_param=${t.skater_param} skater_names=${t.skater_names!}` : ""}${tierOpening(t)}}`,
                  )
                  .join(" ")}]`
            : "";
        // (round PERSKATER: per_skater - the engine's ported_career.h)
        const perSkater = career.per_skater === undefined ? "" : ` ${perSkaterNs(career.per_skater)}`;
        // (round CAREERMOVES: moves - which of THUG2's moves its game had, career_moves.ts; trick_set - the global of
        // its game's tricks, career_tricks.ts)
        const moveRecords = careerMoveRecords.get(career);
        const moves = moveRecords === undefined ? "" : ` ${movesNs(moveRecords)}`;
        const set = careerTricks.get(career);
        const tricks =
            set === undefined
                ? ""
                : ` trick_set=${set.global} trick_set_lacks=${set.lacksGlobal} skater_layer=${set.layerGlobal}${set.anims?.rows.length && set.anims.rig.own === undefined ? ` trick_anims=${loadScript(career.id)}` : ""}`;
        // (round CAREERCAS: cas_set - the global of its game's Create-a-Skater, career_cas.ts)
        const casSet = careerCas.get(career);
        const cas = casSet === undefined ? "" : ` cas_set=${casSet.global}`;
        // (round SRCDEFS: its source layer and globals - its game's own definitions, career_definitions.ts)
        const sourceDefs = careerSourceDefs.get(career);
        const ownDefs =
            sourceDefs === undefined
                ? ""
                : ` source_layer=${sourceDefs.layerGlobal} source_globals=${sourceDefs.globalsGlobal}` +
                  // (round TWIN7: its level layer, lent in its game's levels outside a career - the level
                  // structure's source_game, core ported_levels.ts - career_moves.h place_level_layer)
                  ` level_layer=${sourceDefs.levelLayerGlobal} level_globals=${sourceDefs.levelGlobalsGlobal}` +
                  ` source_game=${quoted(career.game.toLowerCase())}`;
        // (round T3CAS4: menu - its game's own career menu rows, career_menu.ts; newfe_ported_career_menu adds them)
        const menuRows = careerMenu.get(career);
        // (round CAREERUI2: choose_skater - with its game's career menu, the skater asked for at every start,
        // career_menu.ts ASKS_SKATER)
        const menu = menuRows?.length
            ? ` ${menuRowsNs(menuRows)}${asksSkater(career.game) ? " choose_skater=1" : ""}`
            : "";
        const practiceLevel = careerPractice.get(career);
        // (round CAREERPLAY) and its game's start of the mode there - the Practice row's own script, brought with the
        // career's trick set (career_menu.ts modeStarts), run once the level has loaded (ported_career_mode_start)
        const practiceRow = careerMenu.get(career)?.find((r) => r.action === "practice");
        const practiceStart =
            practiceRow !== undefined &&
            careerTricks.get(career)?.counts.modeStarts.brought.includes(practiceRow.source)
                ? ` practice_start=${practiceRow.source}`
                : "";
        // (round CAREERSHOP: front_end - the level its game's front end ran in, the same fact as the practice level:
        // career_menu.ts careerPracticeLevel, THPS4's startup_main_menu. THPS4 had no menu, CAS or shop outside its
        // skate shop: the career's menu opened in THUG2's front end moves there - newfe_ported_career_menu)
        // (round CAREERFE: front_end its own fact - careerFrontEndLevel: THPS3's skate shop too, which has no Practice)
        const frontEndLevel = careerFrontEndOf.get(career);
        const practice =
            (practiceLevel === undefined ? "" : ` practice=${practiceLevel}${practiceStart}`) +
            (frontEndLevel === undefined ? "" : ` front_end=${frontEndLevel}`);
        // (round CAREERSHOP2: front_end_layer - its screens' places in that level, career_front_end.ts)
        const frontEndLayerGlobal = careerFrontEnd.get(career)?.global;
        // (round SHOPCAM4: front_end_rotation - its game drew EnableSkaterRotation's facing, career_front_end.ts
        // FRONT_END_ROTATION_DRAWN)
        const frontEndLayerText =
            (frontEndLayerGlobal === undefined ? "" : ` front_end_layer=${frontEndLayerGlobal}`) +
            (frontEndLevel !== undefined && frontEndRotationDrawn(career.game) ? " front_end_rotation=1" : "");
        const skaterProfile = skaterProfileText(career.skater_profile);
        const saveImport = saveImportText(career.save_import); // (round SAVEIMPORT)
        const casFiles = casSet === undefined ? "" : casFilesText(career.cas_files); // (round T3LOAD)
        // (round T3CHEATS) its game's cheats and the globals its code read to lift its locks
        const cheats =
            (careerCheatsOf.get(career)?.entry ?? "") +
            startFlagsText(
                careerStartFlags.get(career) ?? { flags: [], options: [], cheats: [], aliases: [], sources: [] },
            ) +
            // (round T1FLAGS3: its bits' names and what a new career keeps - career_flags.ts)
            (careerFlagBits.has(career)
                ? flagNamesText(careerFlagBits.get(career)!.bits, careerFlagBits.get(career)!.scoped)
                : "") +
            (careerFlagBits.has(career) ? newCareerText(careerFlagBits.get(career)!.kept) : "") +
            unlockGlobalsText(career.game) +
            (careerMoviesOf.get(career)?.entry ?? ""); // (round T3CHEATS3: its movies screen)
        // (round THPS3PAUSE: the pause menu's lists - the source game's items, career_pause.ts)
        const pauseLists = pauseEntryText(career.game);
        const pauseMusic = pauseResumesMusic(career) ? " pause_resumes_music=1" : "";
        const goalClock = goalClockText(career); // (round T1GAP5)
        const ownFonts = careerFonts.get(career) ?? ""; // (round T1GAP5)
        // (round T3CHEATS2: reset_goals_script - its game's own Reset Level Goals, career_menus.ts RESET_GOALS_SCRIPTS)
        const resetGoals =
            career.reset_goals_script === undefined ? "" : ` reset_goals_script=${career.reset_goals_script}`;
        // (round SKATERUI: skater_voice - its game's voice naming, the engine's PlaySkaterStream)
        const skaterVoice = career.skater_voice === undefined ? "" : ` skater_voice=${career.skater_voice.rule}`;
        // (round GOALTRICKS 2: pictures - the career's own screen pictures' folder under images\, ported_career_hud.ts)
        const pictureFolder = picturesFolder(career.game);
        const pictures = pictureFolder === undefined ? "" : ` pictures=${quoted(pictureFolder)}`;
        // (round BATCH8: movies - its game's own movies' name space: the engine's PlayMovie resolves a career's movie to
        // data\movies\bik\<movies>_<base name>.bik only, never THUG2's movie of the same base name - THPS4's "movies\hawk"
        // was THUG2's hawk.bik. No such file: not played, logged - engine/media/movie.h movie_source)
        const movies = ` movies=${quoted(career.game.toLowerCase())}`;
        // (round T1VOICE: stream_packs - its game's stream packs, looked up first while it runs - the engine's
        // ported_career.cpp use_career_streams, src/engine/audio/stream.h prefer_stream_packs)
        const packs = careerStreamPacks(career);
        const streamPacks = packs.length ? ` stream_packs=[${packs.map(quoted).join(" ")}]` : "";
        // (round GAMEUI: skin - the front end's look while the career runs, its game's: the engine's style system,
        // src/frontend/new_frontend_style.h, has a skin per source game; one it doesn't know is drawn in THUG2's)
        // (round UISKATER: skin_fonts / menu_sounds - its game's menu fonts and sounds, career_skin.ts)
        const skinOfCareer = careerSkins.get(career);
        const skin = ` skin=${quoted(career.game.toLowerCase())}${skinOfCareer === undefined ? "" : skinEntry(skinOfCareer)}`;
        // (round CAREERHUD: hud - its game's HUD profile, ported_career_hud.ts / the engine's game/skate/career_hud.h)
        const hudProfile = careerHud.get(career);
        const hud = hudProfile === undefined ? "" : ` hud=${hudEntry(hudProfile)}`;
        // (round CAREERRULES: rules - its CAREER RULES screen's switches, career_moves.ts careerRules)
        const ruleText = rulesNs(
            careerRules(moveRecords, {
                hud: hudProfile !== undefined,
                physics: profile !== undefined || career.stats?.names !== undefined,
            }),
        );
        const rules = ruleText ? ` ${ruleText}` : "";
        lines.push(
            `    {career=${career.id} title=${quoted(career.title)} per_goal=${perGoal} mode=${mode}${stats}${statNames}${physics}${cash}${prefix}${unlockScript}${music}${tiers}${perSkater}${cheats}${moves}${pauseMusic}${goalClock}${ownFonts}${pictures}${tricks}${cas}${ownDefs}${menu}${practice}${frontEndLayerText}${skaterProfile}${saveImport}${casFiles}${hud}${rules}${storyEntryText(career)} levels=[`,
        );
        for (const level of career.levels) lines.push(`        ${levelEntryText(career, level)}`);
        lines.push(
            `    ]${pauseLists}${resetGoals}${skaterVoice}${movies}${streamPacks}${skin}${levelModelsText(career)}${shopText(career.shop, casName(career))}}`,
        );
    }
    lines.push("]");
    // (the level's start goal while its level is up: activated again by classic's retry - ported_career_retry)
    lines.push("ported_career_level_start_goal = none");
    // (round REACH-T3GOALS: the level's own run scripts while its level is up - none: classic's intro and end. (round
    // T3INTRO3) Whether its start_run_script is due is THPS3's ShouldRunIntroScript, the engine's - ported_career_own_run_start)
    lines.push("ported_career_level_start_run = none");
    lines.push("ported_career_level_run = none");
    lines.push("ported_career_level_end_run = none");
    // (round T1CUT2: the new story's cinematic of the level being loaded - ported_career_new_story_level)
    lines.push("ported_career_new_story_next = none");
    lines.push("ported_career_level_competition = 0");
    lines.push("ported_career_comp_ending = 0");
    // (round COMPS: a competition's own intro due - the level loaded since it last ran - and its standings' step,
    // comp_steps.ts)
    lines.push(`${compSteps.INTRO_DUE_GLOBAL} = 0`);
    lines.push(`${compSteps.LEADERS_GLOBAL} = none`);
    return `${lines.join("\n")}\n`;
}

// (round TWINTH22) The career framework's scripts that run in a source game's script's place - the source's name of
// each: `<ours> <source>` lines in the overlay's SOURCE_NAMES_FILE (writeSourceNames), as the converters' InNetGame
// dispatches are named for the twin (tools/game/twin.ts sourceNamesText): it keys their random draws by the source's
// name - THPS4's cash icon hovers in cash_icons.qb init_cash_icon (each icon's trigger script calls it), ours in
// ported_career_cash_icon, which the THPS4 converter calls in its place (thps4_cash.ts iconInitCalls).
export const SOURCE_NAMES_FILE = "source_names.txt";
export const FRAMEWORK_SOURCE_SCRIPTS: Readonly<Record<string, string>> = {
    ported_career_cash_icon: "init_cash_icon",
};
export function sourceNamesText(): string {
    return Object.entries(FRAMEWORK_SOURCE_SCRIPTS)
        .map(([ours, source]) => `${ours} ${source}\r\n`)
        .join("");
}
export function writeSourceNames(overlay: string): string {
    const file = path.join(overlay, SOURCE_NAMES_FILE);
    fs.writeFileSync(file, sourceNamesText());
    return `the framework's source names: ${file} (${Object.keys(FRAMEWORK_SOURCE_SCRIPTS).length})`;
}

// The scripts every game mode can reach (Levels.qb). ported_career_level: the active career's entry of a level (by its
// load script) - `career` (its index), `level_info`. ported_career_level_open: whether a level of a career is open (its
// flag, or a rule that holds now - start; goals / all, CAREER3's R1: the goals won over the listed levels'
// goals - PortedCareer_GoalEverWon, round CAREERRESET: beaten now or won before, so a level's goals reset never close
// a level or lower a count; the career's level list counts them the same). ported_career_level_qb (load_level, after the level's own .qb files): the competition scripts (round C3COMP:
// goal_competition.qb is in THUG2's data but not in its qdir.txt - THUG2 has no competitions; a career's competition
// goals, THPS3's Rio, Skater Island and Tokyo, need them), the level's career .qb and its nodes - the .qb loaded with
// KeepNames (round C4CAR, the engine's LoadQB flag): its checksum names kept for PortedCareer_AddNodes, which makes the
// career nodes' prefixes from them as a level's node array does; without them every Create / Kill prefix= naming only
// career nodes found nothing (College's "Skitch the Professor's car": no car, no thieves).
// ported_career_level_goals (load_level, in place of goals_script): the career's goals script, then its start goal
// (CAREER3's R4). ported_career_goal_won (the engine, a career's goal won): the career's points - per_goal of them (THPS4:
// one, as its CGoal::Win 0x004E6470 -> 0x004E9A10; THPS3: none) - spendable ones unless the goal's tier pays none
// (`spendable` 0, round PROGOALS: PortedCareer_CountWonGoal - only the won count, THPS4's TOTAL GOALS).
// THUG2's own point for every won goal
// (Objective::get_prize_struct 0x00555DF0 -> GoalManager::show_goal_points 0x00557E40) is not given in a ported career
// (the engine, round CAREER3e), so these are all it gets - then the levels it opens.
// (round T3COMP) A level opened by goals in a career with an unlock script (Career.unlock_script - THPS3's
// UnlockNormalLvl) is not announced then: its announce flag is set and ported_career_show_unlocks runs the career's
// script for it at the run's end (classic_mode_view_goals end_run) or after a competition's medal
// (ported_career_comp_finish) - THPS3 checked its unlocks there only (EndRun_CheckForLevelsOpen, from EndGame and
// CompEndSequence_*). Without one, the red "<title> UNLOCKED!" at once, as before.
// The career's level list (newfe_ported_career_menu career=<id> [back=<script>]: open levels to play, locked ones with
// their price; Back runs `back`, the front end's CAREER menu unless given) is here too, not with the front end's
// scripts: the pause menus open it in a level (ported_career_change_level_menu - addToLevelSelect).
// ported_career_level_allowed: whether a level may be loaded in the active career (one of its levels, its practice
// level - round T3CAS8 - or the main menu).
// (round CAREERPLAY) ported_career_mode_level (load_level, a level that is none of the career's levels): the career's
// practice level runs its game's own start of the mode once the skater is in (ported_career_mode_start - THPS4's
// start_practice_run, brought with the trick set: career_menu.ts modeStarts), as THPS4 ran it in its skate shop -
// loaded alone, the level kept what it sets up for its game's front end (its restart's menu camera, held - and a held
// camera refuses the pause: handle_start_pressed's GetSkaterCamAnimParams allow_pause).
// ported_career_comp_results (round C3COMP; goal_competition.qb's goal_comp_show_results in a ported career -
// a goal with its own final results - comp_steps' end_<place>, round COMPS - runs them in place of all this, then the
// same actions -
// addToCompetition): a competition's end as THPS3's CompEndSequence - the final results (the place and its medal,
// comp_final_anchor up: the new front end draws them; its speech box - the X that goes on - made once the standings'
// one is gone: goal_comp_continue takes speech_box_anchor away after firing the event that brings this; and not in
// goal_comp_speech_box_style, which kills its box after a while), then on X the goal won for a medal (first to third) or let go,
// and in a classic career (THPS3) the run ended as classic's END RUN does (classic_mode_choose_end_run: the timed run's
// expiry, then the run's end screens) - the competition is the run: the timed run waits while it is under way (the
// engine - TimedScoreRunGoal). In a career-rules career (THPS4's London, College, Zoo comps) the skater skates on.
// (round T3COMP) ported_career_comp_results_done hands all that to a script of its own, ported_career_comp_finish: with
// comp_steps the results run inside goal_comp_expire2, and the goal's win deactivates it - goal_comp_deactivate's
// KillSpawnedScript name=goal_comp_expire2 kills every script running it, the caller too -, so nothing after the win
// ran: the run's end never came, the skater was given back with the clock at 2:00 and the messages up. The finish
// runs THPS3's order (comp_scripts.qb CompEndSequence_*, after its X: SetGoal, EndRun_CheckForLevelsOpen - KillMessages,
// then the levels opened -, then gameflow.qb's end of the run): the medal, the messages gone, the levels the medal
// opened announced (ported_career_show_unlocks), the run over. The announcements come with the skater and the run
// clock paused (PauseSkaters clock), as after THPS3's run had ended: the goal's end gives the skater back
// (goal_comp_deactivate's ResetSkaters) and the run's clock restarts - he skated and its time ran under them.
// (round C4PROPTS) ported_career_cash_icon: THPS4's cash icons (cash_icons.qb init_cash_icon / got_cash_icon), a career node of
// the level with its flag, the level's flags and its amount in its params - it turns and hovers; the skater touching it
// takes it once, the career's money raised (PortedCareer_AddCash: the HUD's CASH follows) and its flag kept in the career
// file; the last icon of the level says "All cash cleared in this level!" as THPS4's does. ported_career_new_level_accept:
// the Change Level of THPS4's "You have enough goal points to go to a new level." dialog (goal_new_level_unlocked): the
// career's level list, its Back handing the goal's flow back (the goal waits for goal_new_level_unlocked_done).
// (round C4POLISH; round PHYS24, port decisions D-113 / D-113b) ported_career_goal_points_panel: the career-with-money
// branch of update_goal_points_display (addToPanelStuff), which THUG2's HUD-wide GoalManager_ShowPoints / HidePoints
// call - it no longer shows or hides anything itself: THPS4's goal-points panel (cash_goal_sprite, cash_text,
// goal_points_text) is its HUD profile's (ported_career_hud.ts: made by its create_panel_stuff, shown and hidden only by
// THPS4's own GoalManager_ShowGoalPoints / HideGoalPoints - THPS4's ShowPoints / HidePoints never touched it). `create`
// (the end of create_panel_stuff, where THUG2's bar is made shown) loads the cash sound and shows THPS4's panel by its
// own rule (GoalManager_ShowGoalPoints when no goal is active): THUG2 makes the panel after the level's load script has
// run GoalManager_ShowGoalPoints (levels.qb), where THPS4's panel was there already and so shown at the level's start.
// `refresh` / need_text put the career's cash and goal points in the panel's numbers (whether shown or not).
// ported_career_show_cash (the engine's, after PortedCareer_AddCash) is THPS4's GoalManager_AddCash's (THPS4.exe
// 0x004EF880: GoalManager_ShowGoalPoints run when no goal is active).
// THPS4's picture is the overlay's images\PanelSprites\thps4_cash_goal (ported_career_hud.ts). The cash sound
// (Shared\Goals\Cash, which THUG2 has but loads nowhere) is loaded with it. The icons' messages are THPS4's: its small
// font (THUG2's create_panel_message defaults to its testtitle) and its goal_message_got_money / _money2 styles.
// (round T3CAS4) newfe_ported_career_menu's career rows (career_menu.ts): in the front end, after the levels, its game's own
// career menu rows (the careers entry's menu) - a row the port runs (MENU_RUNS) opens THUG2's screen of its job over the
// career's own data (ported_career_menu_row: appearance - Create-a-Skater's pages on the career's skater; tricks - Edit
// Tricks; skater - the skater select over the career's roster; progress - its GAME PROGRESS), the others shown, not
// focusable (round T3CAS8: an action is tested by ChecksumEquals - in an expression a bare name that is also a global
// - board - stands for the global's value, so (<action> = board) was never true). The screen opened comes back to the career's list (ported_career_menu_reopen, saving the career - its
// profile holds the skater chosen, its looks and bindings): each screen's way back to THUG2's skate shop menu goes to
// the career's while ported_career_menu_open is set (skateshop.qb launch_ss_menu, mainmenu_cas.qb edit_skater_menu_exit,
// the progress screen's exit - addCareerMenuReturns), as the career's list is its game's skate shop menu.
const MENU_RUN_TESTS = [...MENU_RUNS]
    .filter((a) => a !== "divider")
    .map((a) =>
        // (round T3CAS8: practice - a career with a practice level, careerPractice; round T3LOAD: load - a career with
        // its game's saved skaters, cas_files)
        // (round T3CHEATS: cheats - a career with its game's cheats, career_cheats.ts)
        // (round T3CHEATS3: movies - a career with its game's movies screen, career_movies.ts)
        // (round CASSETTE: levels - a career whose level select is its game's 3D models, level_models)
        a === "practice" || a === "load" || a === "cheats" || a === "movies" || a === "levels"
            ? `            if ChecksumEquals a=<action> b=${a} {\n                ported_career_index career=<career>\n` +
              `                if StructureContains structure=(ported_careers [<index>]) ${a === "load" ? "cas_files" : a === "movies" ? "movies_menu" : a === "levels" ? "level_models" : a} {\n` +
              `                    runs = 1\n                }\n            }\n`
            : `            if ChecksumEquals a=<action> b=${a} {\n                runs = 1\n            }\n`,
    )
    .join("");
const LEVEL_SCRIPTS = `script ported_career_index {
    GetArraySize ported_careers
    num_careers = <array_size>
    index = 0
    while {
        if ((ported_careers [<index>].career) = <career>) {
            return index=<index>
        }
        index = (<index> + 1)
    } repeat <num_careers>
}
script ported_career_level {
    if ! PortedCareer_Active {
        return
    }
    GetArraySize ported_careers
    num_careers = <array_size>
    c = 0
    while {
        if PortedCareer_Active career=(ported_careers [<c>].career) {
            levels = (ported_careers [<c>].levels)
            GetArraySize <levels>
            num_levels = <array_size>
            l = 0
            while {
                if ((<levels> [<l>].load_script) = <load_script>) {
                    return career=<c> level_info=(<levels> [<l>])
                }
                l = (<l> + 1)
            } repeat <num_levels>
            // (round T1CUT2: its new story's start level - outside its level list)
            if StructureContains structure=(ported_careers [<c>]) story {
                story = (ported_careers [<c>].story)
                if StructureContains structure=<story> new_story {
                    new_story = (<story>.new_story)
                    levels = (<new_story>.levels)
                    GetArraySize <levels>
                    num_levels = <array_size>
                    l = 0
                    while {
                        if ((<levels> [<l>].load_script) = <load_script>) {
                            return career=<c> level_info=(<levels> [<l>])
                        }
                        l = (<l> + 1)
                    } repeat <num_levels>
                }
            }
        }
        c = (<c> + 1)
    } repeat <num_careers>
}
script ported_career_level_qb {
    ported_career_level load_script=<load_script>
    if ! GotParam level_info {
        return
    }
    ported_career_load_sounds
    LoadQB "${COMPETITION_QB}" LevelSpecific
    if StructureContains structure=<level_info> career_qb {
        printf "ported career: the level's career qb"
        LoadQB (<level_info>.career_qb) LevelSpecific KeepNames
        PortedCareer_StoryTables
        if StructureContains structure=<level_info> career_nodes {
            PortedCareer_AddNodes nodes=(<level_info>.career_nodes)
            CleanUpAndRemoveSymbol (<level_info>.career_nodes)
        }
    }
}
script ported_career_story_place_goals {
    if InNetGame {
        return
    }
    if PortedCareer_HasStory {
        PortedCareer_SetGoalChaptersAndStages
    }
}
script ported_career_story_level_loaded {
    if InNetGame {
        return
    }
    if ! PortedCareer_HasStory {
        return
    }
    if ! GameModeEquals is_ported_career {
        return
    }
    ported_career_new_story_level
    if ! PortedCareer_StoryLevel own {
        return
    }
    chapter_level = <level>
    GetCurrentLevel
    if (<level> = <chapter_level>) {
        PortedCareer_RunLastStageScript
    }
}
// (round T1CUT2) A level of the new story's sequence loading: its cinematic (THUG1's StandardGameFlow branch - it tests
// the sequence's global itself) runs where THUG1's ran it, in the game flow once the level is loaded: THUG2's
// StandardGameFlowBody spawns next_level_script there (a cutscene played during the load had its scripts unloaded with
// the load's end and stayed black).
script ported_career_new_story_level {
    ported_career_active_index
    if ! GotParam index {
        return
    }
    if ! StructureContains structure=(ported_careers [<index>]) story {
        return
    }
    story = (ported_careers [<index>].story)
    if ! StructureContains structure=<story> new_story {
        return
    }
    new_story = (<story>.new_story)
    cinematics = (<new_story>.cinematics)
    GetCurrentLevel
    GetArraySize <cinematics>
    num_cinematics = <array_size>
    i = 0
    while {
        if ((<cinematics> [<i>].load) = <level>) {
            change ported_career_new_story_next=(<cinematics> [<i>].cinematic)
            change next_level_script=ported_career_new_story_cinematic
        }
        i = (<i> + 1)
    } repeat <num_cinematics>
}
script ported_career_new_story_cinematic {
    cinematic = (ported_career_new_story_next)
    change ported_career_new_story_next=none
    if ScriptExists <cinematic> {
        printf "ported career story: the new story's cinematic"
        <cinematic>
    }
}
script ported_career_story_play {
    if PortedCareer_StoryLevel {
        printf "ported career story: the story's level"
        ported_career_play level=<level>
    }
}
script ported_career_level_goals {
    // (round CAREERRUN) what this level's load wants started is started by the run loop once its run has (career_menus.ts
    // addRunHost's ported_career_run_began), never spawned here: a run's start may reset the level (THPS3's ResetLevel),
    // which ends every spawned script
    change ported_career_run_script=none
    change ported_career_run_params={}
    change ported_career_level_competition=0
    change ported_career_comp_ending=0
    ported_career_level load_script=<load_script>
    if ! GotParam level_info {
        ported_career_mode_level load_script=<load_script>
        return
    }
    goals_script = (<level_info>.goals_script)
    if ScriptExists <goals_script> {
        printf "ported career: the level's goals"
        <goals_script>
    }
    change ported_career_level_start_goal=none
    change ported_career_level_start_run=none
    change ported_career_level_run=none
    change ported_career_level_end_run=none
    if StructureContains structure=<level_info> run_script {
        change ported_career_level_start_run=(<level_info>.start_run_script)
        change ported_career_level_run=(<level_info>.run_script)
        change ported_career_level_end_run=(<level_info>.end_run_script)
    }
    if StructureContains structure=<level_info> start_goal {
        change ported_career_level_start_goal=(<level_info>.start_goal)
        ported_career_at_run_start run_script=ported_career_start_goal run_params={goal=(<level_info>.start_goal)}
    }
    if StructureContains structure=<level_info> competition {
        change ported_career_level_competition=1
        change ${compSteps.INTRO_DUE_GLOBAL}=1
    }
}
script ported_career_own_run_start {
    GoalManager_PauseAllGoals
    if ShouldRunIntroScript {
        SpawnScript ported_career_own_run_start_spawned
    } else {
        ported_career_own_run
    }
}
script ported_career_own_run_start_spawned {
    start_run = (ported_career_level_start_run)
    if ScriptExists <start_run> {
        printf "ported career: the level's start-of-run script"
        <start_run>
    }
    ported_career_own_run
}
script ported_career_own_run {
    run = (ported_career_level_run)
    if ScriptExists <run> {
        printf "ported career: the level's run script"
        <run>
    }
    classic_mode_done_with_intro
}
script ported_career_own_end_run {
    if ScreenElementExists id=current_menu_anchor {
        exit_pause_menu dont_restore_start_key_binding
    }
    printf "ported career: the run ends through the game flow (EndRun)"
    EndRun
}
script ported_career_retry {
    if (ported_career_level_start_goal = none) {
        return
    }
    ported_career_at_run_start run_script=ported_career_start_goal run_params={goal=ported_career_level_start_goal after_retry}
}
script ported_career_comp_results {
    place = 0
    if PlaceIs 1 {
        place = 1
        text = "Congratulations! You won the gold medal!"
    } else {
        if PlaceIs 2 {
            place = 2
            text = "Congratulations! You won the silver medal!"
        } else {
            if PlaceIs 3 {
                place = 3
                text = "Congratulations! You won the bronze medal!"
            } else {
                text = "You did not place. Maybe next time."
            }
        }
    }
${compSteps.RESULTS_STEP}    printf "ported career: the competition's final results"
    if ObjectExists id=comp_final_anchor {
        DestroyScreenElement id=comp_final_anchor
    }
    CreateScreenElement type=ContainerElement parent=root_window id=comp_final_anchor pos=(0.0, 0.0) not_focusable
    while {
        if ! ObjectExists id=speech_box_anchor {
            break
        }
        wait 1 gameframe
    } repeat 300
    create_speech_box text=<text> no_pad_start pad_choose_script=ported_career_comp_results_done pad_choose_params={goal_id=<goal_id> place=<place>}
}
script ported_career_comp_results_done {
    speech_box_exit
    if ObjectExists id=comp_final_anchor {
        DestroyScreenElement id=comp_final_anchor
    }
    restore_start_key_binding
    unpause_trick_text
    SpawnScript ported_career_comp_finish params={goal_id=<goal_id> place=<place>}
}
script ported_career_comp_finish {
    if (<place> > 0) {
        GoalManager_WinGoal name=<goal_id>
    } else {
        GoalManager_DeactivateGoal name=<goal_id>
    }
    if GameModeEquals is_classic {
        kill_panel_messages
        PauseSkaters clock
        ported_career_show_unlocks
        UnPauseSkaters clock
        ported_career_comp_end_run
    } else {
        UnPauseSkaters
    }
}
script ported_career_comp_end_heat {
    if ObjectExists id=current_menu_anchor {
        exit_pause_menu
    }
    skater:BailSkaterTricks
    printf "ported career: END RUN in a competition - the heat ends"
    GoalManager_ExpireGoal name=<goal_id>
}
script ported_career_comp_end_run {
    wait 2 gameframes
    printf "ported career: the competition is over - the run ends"
    classic_mode_choose_end_run
}
script ported_career_start_goal {
    if GotParam after_retry {
        wait 2 gameframes
    }
    while {
        if SkaterExists skater=0 {
            break
        }
        wait 1 gameframe
    } repeat
    wait 1 gameframe
    if GoalManager_GoalExists name=<goal> {
        if ! GoalManager_GoalIsActive name=<goal> {
            GoalManager_ActivateGoal name=<goal>
        }
    }
}
script ported_career_mode_level {
    ported_career_active_index
    if ! GotParam index {
        return
    }
    // (round CAREERSHOP: its front-end level loaded for the career's menu - ported_career_front_end_load / quit_to)
    if (ported_career_front_end_pending = 1) {
        if StructureContains structure=(ported_careers [<index>]) front_end {
            if ((ported_careers [<index>].front_end) = <load_script>) {
                change ported_career_front_end_pending=0
                // (round T3SHOP) the level is the career's front end, no level played: no run starts in it (its timed
                // run, the classic intro, the stats reminder) and no HUD shows - as its game's front end, which ran in
                // the game mode SkateShop (THPS3's and THPS4's gamemode.qb mode_skateshop: is_frontend=1,
                // default_time_limit=0, no score)
                change ported_career_front_end_up=1
                ported_career_at_run_start run_script=ported_career_front_end_menu run_params={}
                return
            }
        }
    }
    if ! StructureContains structure=(ported_careers [<index>]) practice_start {
        return
    }
    if ((ported_careers [<index>].practice) = <load_script>) {
        ported_career_at_run_start run_script=ported_career_mode_start run_params={start_script=(ported_careers [<index>].practice_start)}
    }
}
script ported_career_mode_start {
    while {
        if SkaterExists skater=0 {
            break
        }
        wait 1 gameframe
    } repeat
    wait 1 gameframe
    printf "ported career: the mode's own start"
    <start_script>
}
script ported_career_won_in {
    won = 0
    GetArraySize <levels>
    num_levels = <array_size>
    l = 0
    while {
        GetArraySize <from>
        num_from = <array_size>
        f = 0
        while {
            if ((<levels> [<l>].level) = (<from> [<f>])) {
                goals = (<levels> [<l>].goals)
                GetArraySize <goals>
                num_goals = <array_size>
                if (<num_goals> > 0) {
                    g = 0
                    while {
                        if PortedCareer_GoalEverWon name=(<goals> [<g>]) {
                            won = (<won> + 1)
                        }
                        g = (<g> + 1)
                    } repeat <num_goals>
                }
            }
            f = (<f> + 1)
        } repeat <num_from>
        l = (<l> + 1)
    } repeat <num_levels>
    return won=<won>
}
script ported_career_rule_holds {
    if (<unlock> = start) {
        return holds=1
    }
    if (<unlock> = goals) {
        ported_career_won_in levels=<levels> from=<from>
        if (<won> > (<goals_needed> - 1)) {
            return holds=1
        }
        return holds=0
    }
    if (<unlock> = levels_open) {
        ported_career_levels_open levels=<levels> open_levels=<open_levels>
        return holds=<holds>
    }
    if (<unlock> = all) {
        GetArraySize <parts>
        num_parts = <array_size>
        p = 0
        while {
            ported_career_rule_holds levels=<levels> (<parts> [<p>])
            if (<holds> = 0) {
                return holds=0
            }
            p = (<p> + 1)
        } repeat <num_parts>
        return holds=1
    }
    return holds=0
}
script ported_career_levels_open {
    GetArraySize <open_levels>
    num_open = <array_size>
    GetArraySize <levels>
    num_levels = <array_size>
    o = 0
    while {
        l = 0
        while {
            if ((<levels> [<l>].level) = (<open_levels> [<o>])) {
                ported_career_level_open levels=<levels> (<levels> [<l>])
                if (<open> = 0) {
                    return holds=0
                }
            }
            l = (<l> + 1)
        } repeat <num_levels>
        o = (<o> + 1)
    } repeat <num_open>
    return holds=1
}
script ported_career_price {
    if (<unlock> = points) {
        return price=<points>
    }
    if (<unlock> = all) {
        price = 0
        GetArraySize <parts>
        num_parts = <array_size>
        p = 0
        while {
            part = (<parts> [<p>])
            if ((<part>.unlock) = points) {
                price = (<part>.points)
            } else {
                ported_career_rule_holds levels=<levels> <part>
                if (<holds> = 0) {
                    return price=0
                }
            }
            p = (<p> + 1)
        } repeat <num_parts>
        return price=<price>
    }
    return price=0
}
script ported_career_level_open {
    if PortedCareer_GetFlag flag=<flag> {
        return open=1
    }
    ported_career_rule_holds levels=<levels> <...>
    return open=<holds>
}
script ported_career_goal_won {
    ported_career_index career=<career>
    if ! GotParam index {
        return
    }
    per_goal = (ported_careers [<index>].per_goal)
    if (<per_goal> > 0) {
        if (<spendable> = 1) {
            while {
                GoalManager_AddGoalPoint
            } repeat <per_goal>
        } else {
            while {
                PortedCareer_CountWonGoal
            } repeat <per_goal>
        }
        update_goal_points_display refresh
    }
    levels = (ported_careers [<index>].levels)
    GetArraySize <levels>
    num_levels = <array_size>
    announced = 0
    if StructureContains structure=(ported_careers [<index>]) unlock_script {
        announced = 1
    }
    l = 0
    while {
        level_info = (<levels> [<l>])
        if ((<level_info>.unlock) = goals) {
            ported_career_open_by_goals levels=<levels> announced=<announced> <level_info>
        }
        if ((<level_info>.unlock) = all) {
            ported_career_open_by_goals levels=<levels> announced=<announced> <level_info>
        }
        l = (<l> + 1)
    } repeat <num_levels>
}
script ported_career_show_cash {
    update_goal_points_display refresh
    if ! GoalManager_HasActiveGoals {
        GoalManager_ShowGoalPoints
    }
}
script ported_career_open_by_goals {
    if PortedCareer_GetFlag flag=<flag> {
        return
    }
    ported_career_rule_holds levels=<levels> <...>
    if (<holds> = 1) {
        PortedCareer_SetFlag flag=<flag>
        if (<announced> = 1) {
            PortedCareer_SetFlag flag=<announce_flag>
        } else {
            FormatText TextName=unlocked_text "%t UNLOCKED!" t=<title>
            create_panel_message id=ported_career_unlocked text=<unlocked_text> time=3000
        }
    }
}
script ported_career_show_unlocks {
    ported_career_active_index
    if ! GotParam index {
        return
    }
    if ! StructureContains structure=(ported_careers [<index>]) unlock_script {
        return
    }
    unlock_script = (ported_careers [<index>].unlock_script)
    if ! ScriptExists <unlock_script> {
        printf "ported career: the career's unlock script isn't loaded - the levels opened stay unannounced"
        return
    }
    levels = (ported_careers [<index>].levels)
    GetArraySize <levels>
    num_levels = <array_size>
    l = 0
    while {
        level_info = (<levels> [<l>])
        if PortedCareer_GetFlag flag=(<level_info>.announce_flag) {
            PortedCareer_UnSetFlag flag=(<level_info>.announce_flag)
            printf "ported career: a level opened - announced"
            <unlock_script> S_Name=(<level_info>.title)
        }
        l = (<l> + 1)
    } repeat <num_levels>
}
script ported_career_give_secrets {
    ported_career_active_index
    if ! GotParam index {
        return
    }
    if ! StructureContains structure=(ported_careers [<index>]) secrets_script {
        return
    }
    secrets_script = (ported_careers [<index>].secrets_script)
    if ! ScriptExists <secrets_script> {
        printf "ported career: the career's secrets script isn't loaded - no secrets given"
        return
    }
    <secrets_script>
}
script newfe_ported_career_menu {
    change ported_career_menu_open=0
    if ! GotParam back {
        back = newfe_career_menu
    }
    ported_career_index career=<career>
    if ! GotParam index {
        <back>
        return
    }
    // (round CAREERSHOP: a career whose game's front end ran in a level of its own - front_end, THPS4's skate shop -
    // has its menu there: opened in THUG2's front end, that level is loaded first and the menu opens over it; its Back
    // to THUG2's CAREER menu goes back to THUG2's front end)
    in_front_end = 0
    if LevelIs Load_MainMenu {
        in_front_end = 1
        if StructureContains structure=(ported_careers [<index>]) front_end {
            if GotParam focus {
                ported_career_front_end_load career=<career> back=<back> focus=<focus>
            } else {
                ported_career_front_end_load career=<career> back=<back>
            }
            return
        }
    }
    if StructureContains structure=(ported_careers [<index>]) front_end {
        front_end = (ported_careers [<index>].front_end)
        if LevelIs <front_end> {
            in_front_end = 1
            if ChecksumEquals a=<back> b=newfe_career_menu {
                back = ported_career_front_end_leave
            }
        }
    }
    title = (ported_careers [<index>].title)
    levels = (ported_careers [<index>].levels)
    make_new_roundbar_menu title=<title> pos=(130.0, 100.0) spacing=6 pad_back_script=generic_menu_pad_back pad_back_params={callback=<back>} vmenu_id=newfe_ported_career_vmenu
    // (round CASSETTE: in its front end, a career whose level select is its game's 3D models - level_models, THPS3's
    // cassettes - has its Play Level row open them instead: ported_career_models_menu)
    list_levels = 1
    if (<in_front_end> = 1) {
        if StructureContains structure=(ported_careers [<index>]) level_models {
            list_levels = 0
        }
    }
    if (<list_levels> = 1) {
        GetArraySize <levels>
        num_levels = <array_size>
        l = 0
        while {
            level_info = (<levels> [<l>])
            ported_career_level_item career=<career> back=<back> levels=<levels> <level_info>
            l = (<l> + 1)
        } repeat <num_levels>
        ported_career_cash_levels career=<career> back=<back> levels=<levels>
    }
    if (<in_front_end> = 1) {
        if StructureContains structure=(ported_careers [<index>]) menu {
            ported_career_menu_rows career=<career> back=<back> rows=(ported_careers [<index>].menu)
        }
    }
    // (round T3CAS5: back from a row's screen, that row selected - roundbar_menu_finish's focus with its data: the
    // row's id, the menu's child_id)
    focus_data = {}
    if GotParam focus {
        if ObjectExists id=<focus> {
            focus_data = {child_id=<focus>}
        }
    }
    roundbar_menu_finish build_pause_parts=0 data=<focus_data>
}
script ported_career_menu_rows {
    GetArraySize <rows>
    num_rows = <array_size>
    r = 0
    while {
        row = (<rows> [<r>])
        action = (<row>.action)
        if ChecksumEquals a=<action> b=divider {
            add_roundbar_menu_item text="" not_focusable
        } else {
            runs = 0
${MENU_RUN_TESTS}            if (<runs> = 1) {
                FormatText ChecksumName=row_id "ported_career_menu_row_%r" r=<r>
                add_roundbar_menu_item text=(<row>.text) id=<row_id> focus_script=ported_career_row_focus pad_choose_script=ported_career_menu_row pad_choose_params={career=<career> back=<back> action=<action> focus=<row_id>}
            } else {
                add_roundbar_menu_item text=(<row>.text) not_focusable
            }
        }
        r = (<r> + 1)
    } repeat <num_rows>
}
script ported_career_menu_row {
    change ported_career_menu_open=1
    change ported_career_front_end_from={from=<action>} // (round CAREERFE2: its way back - ported_career_menu_reopen)
    change ported_career_menu_career=<career>
    change ported_career_menu_back=<back>
    change ported_career_menu_focus=<focus>
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    // (round CAREERFE: a screen that puts no skater of its own - every one but Create-a-Skater's pages, which make it
    // their CasAI, and Practice, which skates - keeps the shop skater: ported_career_front_end_skater)
    if ! ChecksumEquals a=<action> b=appearance {
        if ! ChecksumEquals a=<action> b=board {
            if ! ChecksumEquals a=<action> b=practice {
                ported_career_front_end_skater
            }
        }
    }
    // (round CAREERSHOP2: the screen's place in the career's front-end level - its game's node and camera for it;
    // THUG2's front_end_place does nothing, a career's front_end_layer lends its own: career_front_end.ts; round
    // CAREERFE2: Change Board's once its Create-a-Skater skater is made - ported_career_board_open)
    if ! ChecksumEquals a=<action> b=board {
        front_end_place screen=<action>
    }
    if ChecksumEquals a=<action> b=appearance {
        ported_career_cas_open
        return
    }
    if ChecksumEquals a=<action> b=tricks {
        create_edit_tricks_menu from_ss_menu
        return
    }
    if ChecksumEquals a=<action> b=skater {
        launch_select_skater_menu callback=ported_career_menu_reopen
        return
    }
    if ChecksumEquals a=<action> b=progress {
        ported_career_progress_menu_create
        return
    }
    if ChecksumEquals a=<action> b=cash {
        ported_career_shop
        return
    }
    if ChecksumEquals a=<action> b=stats {
        ported_career_index career=<career>
        if StructureContains structure=(ported_careers [<index>]) stats {
            create_classic_stats_menu
        } else {
            create_stats_menu
        }
        return
    }
    // (round T3CAS8: Change Board - Create-a-Skater's Deck page, its rows the set's - THPS3's boardshop, career_cas_thps3.ts
    // BOARDSHOP - back to the career's list; THPS3's boardshop is a screen of its own, no page tabs: the tabs' anchor made
    // (Create-a-Skater's skater and camera seen through the menus) and the tabs put away)
    if ChecksumEquals a=<action> b=board {
        ported_career_board_open
        return
    }
    // (round T3CAS8: Practice - its game's practice level skated, as THPS4's start_practice_run did in its skate shop)
    if ChecksumEquals a=<action> b=practice {
        change ported_career_menu_open=0
        ported_career_index career=<career>
        practice = (ported_careers [<index>].practice)
        // (round CAREERSHOP: the menu is up in the practice level already - its front end: the mode starts there, as
        // THPS4's start_practice_run did, the level not loaded again)
        if LevelIs <practice> {
            if StructureContains structure=(ported_careers [<index>]) practice_start {
                SpawnScript ported_career_mode_start params={start_script=(ported_careers [<index>].practice_start)}
                return
            }
        }
        ported_career_play level=<practice>
        return
    }
    // (round CASSETTE: Play Level - its game's level select of 3D models, the camera gone to its place first)
    if ChecksumEquals a=<action> b=levels {
        ported_career_models_menu career=<career>
        return
    }
    // (round T3LOAD: Load Skater - its game's saved skaters, as THPS3's CareerMenuLoadCAS listed them)
    if ChecksumEquals a=<action> b=load {
        ported_career_load_menu
        return
    }
    // (round T3CHEATS: Cheats - THPS3's Options > Cheats, its code keyboard: career_cheats.ts)
    if ChecksumEquals a=<action> b=cheats {
        ported_career_cheat_code_entry
        return
    }
    // (round T3CHEATS3: movies - THPS3's Options > movies, its movies screen: career_movies.ts)
    if ChecksumEquals a=<action> b=movies {
        ported_career_movies_menu
        return
    }
    ported_career_menu_reopen
}
// (round T3LOAD) THPS3's Load Skater (memcard.qb CareerMenuLoadCAS -> LoadCAS): its game's saved created skaters listed by
// the name each was saved under (the engine's PortedCareer_CasFiles - src/game/skate/career_cas_file.h), none: THPS3's
// Message_NoCASFiles; one chosen: Message_LoadingData, PortedCareer_LoadCas (the custom skater given the file's looks,
// info and career, and chosen), Message_LoadSuccessful / Message_LoadFailed, back to the career's list.
script ported_career_load_menu {
    if PortedCareer_CasFiles {
        make_new_roundbar_menu title="Load Skater" pos=(130.0, 100.0) spacing=6 pad_back_script=generic_menu_pad_back pad_back_params={callback=ported_career_menu_reopen} vmenu_id=newfe_ported_career_vmenu
        GetArraySize <files>
        num_files = <array_size>
        i = 0
        while {
            file_row = (<files> [<i>])
            add_roundbar_menu_item text=(<file_row>.title) pad_choose_script=ported_career_load_file pad_choose_params={file=(<file_row>.file)}
            i = (<i> + 1)
        } repeat <num_files>
        roundbar_menu_finish build_pause_parts=0
    } else {
        ported_career_load_message title="Info" text="No Create a Skater\\\\nfiles found."
    }
}
// (the skater select's Load Skater in a ported career - SS_LOAD_CAREER: the career in play's, none without its game's
// saved skaters)
script ported_career_skater_load {
    GetArraySize ported_careers
    num_careers = <array_size>
    c = 0
    while {
        if PortedCareer_Active career=(ported_careers [<c>].career) {
            if StructureContains structure=(ported_careers [<c>]) cas_files {
                if ! StructureContains structure=(ported_careers [<c>].cas_files) select_load {
                    return
                }
                FireEvent type=unfocus target=select_skater_hmenu
                if ObjectExists id=current_menu_anchor {
                    DestroyScreenElement id=current_menu_anchor
                }
                ported_career_load_menu
            }
            return
        }
        c = (<c> + 1)
    } repeat <num_careers>
}
script ported_career_load_file {
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    ported_career_load_message title="Loading..." text="Loading data.\\\\nPlease wait." busy
    wait 2 gameframes
    if PortedCareer_LoadCas file=<file> {
        ported_career_load_message title="Successful !" text="Load successful !"
    } else {
        ported_career_load_message title="Error !" text="Load failed !"
    }
}
script ported_career_load_message {
    dialog_box_exit
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    if GotParam busy {
        create_snazzy_dialog_box {title=<title> text=<text> text_dims=(400.0, 0.0) no_bg}
    } else {
        create_snazzy_dialog_box {title=<title> text=<text> text_dims=(400.0, 0.0) no_bg pad_back_script=ported_career_load_done buttons=[{font=small text="OK" pad_choose_script=ported_career_load_done}]}
    }
}
script ported_career_load_done {
    dialog_box_exit
    ported_career_menu_reopen
}
// (round CAREERSHOP) The career's front-end level (its entry's front_end - THPS4's skate shop) loaded for its menu: the
// menu's career, Back and focus kept, the menu opened once the level is in (ported_career_mode_level ->
// ported_career_front_end_menu). ported_career_front_end_leave: its menu's Back to THUG2's CAREER menu - THUG2's front
// end loaded again (ported_career_quit_return opens the CAREER menu there).
script ported_career_front_end_load {
    change ported_career_menu_career=<career>
    change ported_career_menu_back=<back>
    change ported_career_menu_focus=none
    if GotParam focus {
        change ported_career_menu_focus=<focus>
    }
    change ported_career_front_end_pending=1
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    ported_career_index career=<career>
    printf "ported career: its menu in its game's front-end level - loading it"
    ported_career_play level=(ported_careers [<index>].front_end)
}
script ported_career_front_end_menu {
    while {
        if SkaterExists skater=0 {
            break
        }
        wait 1 gameframe
    } repeat
    wait 1 gameframe
    // (round CAREERSHOP4; round CAREERRUN: started by the run loop itself - ported_career_run_began - not by waiting for
    // a flag) The menu opens once the game flow has started the level's run (gameflow.qb GameFlow_StartRun:
    // its ResetSkaters, after GameFlow_Startup's InitializeSkaters - each starting the skater skating), as THUG2's own
    // front end waits for its run's start (mainmenu_scripts.qb main_menu_wait_until_all_clear, the main_menu_ok_to_go
    // GameFlow_StartRun signals) - its menus' skater scripts are the last the skater is given. Before it, the skater the
    // menu made the shop skater was started skating again in the same frame.
    printf "ported career: its menu over its game's front-end level"
    hide_panel_stuff // (round T3SHOP: no HUD in the career's front end - addToPanelStuff)
    // (round CAREERSHOP4) The skater made the front end's shop skater before any screen opens: the level's start leaves
    // it skating (its physics running), and every screen of the career's front end keeps the skater where its own
    // scripts put it - none pauses its physics. Both games did this on reaching their shop's menus: THPS4's skate shop
    // start (SkateShop_Startup > maybe_auto_load_from_memory_card) opened its main menu, secrets shop or skater select,
    // each MakeSkaterGoto SkateshopAI; THUG2's career menu (skateshop.qb create_ss_menu) runs ss_initialization, whose
    // SkateshopAI pauses the shop skater's physics. Without it the first Create-a-Skater after the shop loaded (career
    // start, QUIT, Quit Practice) had the skater riding round the shop.
    ported_career_shop_skater_start
    // (round CAREERFE2: what its game did as its front-end level started - THPS3's InitTVScreensVisibility)
    front_end_place screen=start
    to = (ported_career_after_quit)
    change ported_career_after_quit=none
    if (<to> = skater) {
        change ported_career_menu_open=1
        // (round CAREERFE: the skater select's place in its game's front-end level - THPS4's SS_SkaterChoosing)
        front_end_place screen=skater
        launch_select_skater_menu callback=ported_career_menu_reopen
        return
    }
    if (<to> = cash) {
        change ported_career_menu_open=1
        ported_career_shop
        return
    }
    ported_career_menu_reopen
}
script ported_career_front_end_leave {
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    change ported_career_after_quit=careers
    change ported_career_after_quit_career=none
    // (round CAREERFE: to=start - the skater select asked at the career's start, Back: the menu the career was opened
    // from, ported_career_quit_return)
    if GotParam to {
        change ported_career_after_quit=<to>
        change ported_career_after_quit_career=(ported_career_menu_career)
    }
    level_select_change_level_quit level=Load_MainMenu
}
// (round CAREERUI2) Back from the skater select a career row or its start opened (skateshop.qb select_skater_menu_back's
// callback while ported_career_menu_open is set - addCareerMenuReturnSkateshop): the career's list, or - asked at the
// career's start - the menu the career was opened from (its own menu with progress saved or a save to import, else the
// CAREER menu), as THPS4's skater select went back to its career options. (round T3SEL: with the level scripts - loaded
// in every level -, not the CAREER menu's in THUG2's front end: since round CAREERFE the select it goes back from opens
// in the career's front-end level, and a career row's in a level's pause, where the front end's mainmenu_scripts.qb
// isn't loaded - the callback named no script, Back left no menu)
script ported_career_select_back {
    change ported_career_menu_story=0
    if (ported_career_menu_start = 1) {
        change ported_career_menu_start=0
        change ported_career_menu_open=0
        career = (ported_career_menu_career)
        // (round CAREERFE: asked in its game's front-end level - THUG2's front end loaded again, the menu the career
        // was opened from there: ported_career_quit_return to=start)
        if ! LevelIs Load_MainMenu {
            ported_career_front_end_leave to=start
            return
        }
        if PortedCareer_HasSave career=<career> {
            newfe_ported_career_start_menu career=<career>
            return
        }
        if PortedCareer_CanImportSave career=<career> {
            newfe_ported_career_start_menu career=<career>
            return
        }
        newfe_career_menu
        return
    }
    ported_career_menu_reopen
}
// (round CAREERSHOP2) A screen's place - THUG2's: none (its own scripts place its skater); a career with a front-end
// level of its game's lends its (career_front_end.ts front_end_layer)
script front_end_place {
}
// (round CAREERFE) In the career's front-end level every screen of its menu has the skater as its game's shop skater:
// standing where the screen shows it, no player input, its physics paused - THPS4's menus each MakeSkaterGoto
// SkateshopAI (no input), THPS3's front end its SkateShopDummyAI (DisablePlayerInput); THUG2's ss_initialization
// (skateshop.qb: SkateshopAI - DisablePlayerInput, PausePhysics). The level's start leaves the skater skating, and a
// screen's way back (Edit Stats, Game Progress, the shop, Create-a-Skater's exit) put none back: the skater behind the
// menu moved under the player's keys. Nothing outside that level (the career's menu in a level's pause).
script ported_career_front_end_skater {
    ported_career_active_index
    if ! GotParam index {
        return
    }
    if ! StructureContains structure=(ported_careers [<index>]) front_end {
        return
    }
    front_end = (ported_careers [<index>].front_end)
    if ! LevelIs <front_end> {
        return
    }
    if ! SkaterExists skater=0 {
        return
    }
    ported_career_shop_skater_start
}
// (round T3SHOP2) THUG2's ss_initialization as the careers' games sent their shop skater: SkateshopAI without THUG2's
// BlendOK - which waits for the playing animation to finish before the idle starts (Obj_WaitAnimFinished). The level's
// start leaves the skater in its SkaterInit's riding idle, a cycle that never finishes (THPS3's SkaterInit ends in Idle,
// OnGroundAI's cycle): the shop skater script never started and the skater stood on its board in the riding pose until
// a screen played an animation that ends (Change Board). Both games sent the skater to its shop script at once:
// THPS3's start_main_menu > reset_skateshop_skater (MakeSkaterGoto skater=0 SkateShopDummyAI), THPS4's menus
// (MakeSkaterGoto SkateshopAI) - each script's own BlendperiodOut 0, no wait.
script ported_career_shop_skater_start {
    skater:add_skater_to_world
    UnPauseSkaters
    MakeSkaterGoto SkateshopAI
    change cas_cam_angle=154
}
script ported_career_menu_reopen {
    change ported_career_menu_open=0
    change ported_career_menu_start=0
    ported_career_shop_open_global value=0
    PortedCareer_Save
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    ported_career_front_end_skater // (round CAREERFE)
    // (round CAREERFE2: the way back from the screen the menu was left for - its game's, front_end_place from=; kept
    // in a structure the call is given whole: an expression's name resolves through every global it names -
    // (ported_career_front_end_from) gave the value of the global named board, not board)
    front_end_place screen=menu ported_career_front_end_from
    change ported_career_front_end_from={}
    change ported_career_front_end_lane=0
    // (round T1STORY: a new story's skater chosen - the skater select's choice comes here, launch_ss_menu - loads the
    // story's first level, as THUG1's new story went on into the game; no career list in a story)
    if (ported_career_menu_story = 1) {
        change ported_career_menu_story=0
        change ported_career_menu_focus=none
        ported_career_story_play
        return
    }
    newfe_ported_career_menu career=(ported_career_menu_career) back=(ported_career_menu_back) focus=(ported_career_menu_focus)
    change ported_career_menu_focus=none
}
script ported_career_cas_open {
    ported_career_cas_prepare
    create_edit_skater_menu came_from_main_menu
}
// (round CAREERPLAY2) THUG2's Create-a-Skater category bar (mainmenu_cas.qb build_cas_category_menu: cas_category_menu,
// focused with the screen) unfocused while a page of the career's game runs in its game's screen (career_cas.ts
// casScreenNames' open), which had no such bar: focused, it took the page's buttons (Back on Secret Gear opened THUG2's
// head options). It stays up - the CAS skater and camera are its (the new front end reads it so) - and the main page
// focuses it again (update_cas_category_menu).
script ported_career_cas_bar_unfocus {
    if ScreenElementExists id=cas_category_menu {
        FireEvent type=unfocus target=cas_category_menu
    }
}
script ported_career_cas_prepare {
    GoalManager_HidePoints
    GoalManager_HideGoalPoints
    select_skater_get_current_skater_name
    load_pro_skater profile=0 skater=0 name=<current_skater>
    load_skater_stickers_to_main_memory
    skater:add_skater_to_world
    init_cas_skater_and_cam
    build_cas_category_menu
    change main_menu_jump_to_cas=1
    change current_cas_category=0
}
script ported_career_board_open {
    GoalManager_HidePoints
    GoalManager_HideGoalPoints
    select_skater_get_current_skater_name
    load_pro_skater profile=0 skater=0 name=<current_skater>
    load_skater_stickers_to_main_memory
    skater:add_skater_to_world
    init_cas_skater_and_cam
    build_cas_category_menu
    hide_cas_category_menu
    change main_menu_jump_to_cas=1
    edit_skater_create_options_menu options_array=edit_skater_deck_options cam_anim=Deck show_deck pad_back_script=ported_career_cas_close
    // (round CAREERFE2: the board screen's place - its game's skater script, THPS3's MoveToCounter - after the Create-a-
    // Skater skater's, which would take its place)
    front_end_place screen=board
}
script ported_career_cas_close {
    ported_career_cas_leave
    // (round T1CAS: a new story's Create-a-Skater - back to its create options)
    if (ported_career_story_cas_open = 1) {
        ported_career_story_cas_menu
        return
    }
    ported_career_menu_reopen
}
script ported_career_cas_stats {
    ported_career_cas_leave
    change ported_career_cas_stats_open=1
    create_classic_stats_menu
}
script ported_career_cas_leave {
    KillSpawnedScript name=cas_rotate_skater
    kill_cas_pull_back_camera
    killskatercamanim all
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    if ScreenElementExists id=cas_category_anchor {
        DestroyScreenElement id=cas_category_anchor
    }
    load_skater_stickers_to_main_memory unload
    change main_menu_jump_to_cas=0
    UnPauseSkaters
    MakeSkaterGoto SkateshopAI params={BlendOk}
    cas_setup_rotating_camera cam_anim=careerCam
}
// (round CAREERLAYOUT: the list is one item per level, its words the level's name alone - the new front end draws the
// goals won, the lock and its cost, the group and the career's totals from the career's data, src/frontend
// career_list_view; the items keep the keys. The levels still to be bought with cash come last.)
script ported_career_cash_levels {
    // (round CAREERUI: a career with its game's shop sells its levels there - THPS4's level select showed them closed,
    // "Buy this level in the secrets shop.")
    ported_career_index career=<career>
    in_shop = 0
    if GotParam index {
        if StructureContains structure=(ported_careers [<index>]) shop {
            in_shop = 1
        }
    }
    GetArraySize <levels>
    num_levels = <array_size>
    l = 0
    while {
        level_info = (<levels> [<l>])
        if ((<level_info>.unlock) = cash) {
            ported_career_level_open levels=<levels> <level_info>
            if (<open> = 0) {
                if (<in_shop> = 1) {
                    add_roundbar_menu_item text=(<level_info>.title) pad_choose_script=nullscript
                } else {
                    add_roundbar_menu_item text=(<level_info>.title) pad_choose_script=ported_career_cash_buy pad_choose_params={career=<career> back=<back> flag=(<level_info>.flag) price=(<level_info>.cash_price) title=(<level_info>.title)}
                }
            }
        }
        l = (<l> + 1)
    } repeat <num_levels>
}
script ported_career_cash_buy {
    PortedCareer_GetCash
    FireEvent type=unfocus target=current_menu_anchor
    DoScreenElementMorph id=newfe_ported_career_vmenu alpha=0 time=0.1
    if (<cash> > (<price> - 1)) {
        // (round CAREERSHOP2: THPS4's dialog for buying with cash, secrets_menu.qb secret_buy_item - its title, its
        // text, Yes above No; THUG2's create_snazzy_dialog_box focuses No, as THPS4's dialogbox.qb did)
        FormatText TextName=dialog_text "Are you sure you want to spend $%p?" p=<price>
        create_snazzy_dialog_box {
            title="Buy this item?"
            text=<dialog_text>
            text_dims=(400.0, 0.0)
            no_bg
            pad_back_script=ported_career_cash_cancel
            buttons=[{font=small text="Yes" pad_choose_script=ported_career_cash_confirm pad_choose_params={career=<career> back=<back> flag=<flag> price=<price> title=<title>}}
                {font=small text="No" pad_choose_script=ported_career_cash_cancel}
            ]
        }
    } else {
        // (THPS4's: secrets_menu.qb secret_buy_item's create_error_box, as the shop's)
        create_snazzy_dialog_box {
            title="Sorry"
            text="You don't have enough Cash!"
            text_dims=(400.0, 0.0)
            no_bg
            pad_back_script=ported_career_cash_cancel
            buttons=[{font=small text="Ok" pad_choose_script=ported_career_cash_cancel}]
        }
    }
}
script ported_career_cash_cancel {
    dialog_box_exit
    DoScreenElementMorph id=newfe_ported_career_vmenu alpha=1 time=0.1
    FireEvent type=focus target=current_menu_anchor
    SetScreenElementLock id=current_menu_anchor off
    create_helper_text generic_helper_text
}
script ported_career_cash_confirm {
    dialog_box_exit
    if PortedCareer_SpendCash <price> flag=<flag> {
        printf "ported career: level bought with cash"
    }
    newfe_ported_career_menu career=<career> back=<back>
}
script ported_career_level_item {
    // (round CAREERFE2: each level's item its own id, focused - ported_career_level_focus - its front-end place and TV;
    // its pictures and whether it is open its tags)
    MangleChecksums a=ported_career_level_item b=<load_script>
    ported_career_level_item_add <...> item_id=<mangled_id>
    if ObjectExists id=<mangled_id> {
        ported_career_level_open <...>
        if GotParam tv {
            <mangled_id>:SetTags tv=<tv> tv_locked=<tv_locked> open=<open>
        }
    }
}
script ported_career_level_item_add {
    ported_career_level_open <...>
    if (<open> = 1) {
        add_roundbar_menu_item text=<title> id=<item_id> focus_script=ported_career_level_focus pad_choose_script=ported_career_play pad_choose_params={level=<load_script>}
        return
    }
    if (<unlock> = cash) {
        return
    }
    ported_career_price <...>
    if (<price> > 0) {
        if GoalManager_HasGoalPoints <price> {
            add_roundbar_menu_item text=<title> id=<item_id> focus_script=ported_career_level_focus pad_choose_script=ported_career_unlock pad_choose_params={career=<career> back=<back> flag=<flag> points=<price>}
        } else {
            add_roundbar_menu_item text=<title> id=<item_id> focus_script=ported_career_level_focus pad_choose_script=nullscript
        }
        return
    }
    // (round CAREERUI: a closed level is highlighted as THPS3's / THPS4's level select did, its reasons on the right -
    // choosing it does nothing)
    add_roundbar_menu_item text=<title> id=<item_id> focus_script=ported_career_level_focus pad_choose_script=nullscript
}
// (round CAREERFE2) The career's list is its game's level select and its menu side by side (the new front end's lanes):
// focusing a level from the menu's rows is its game's going to its level select - the levels screen's place (THPS3's
// Player1ToLevelSelectCamAnim: Cam_LevelSelect01_Anim to the shop's TV) -, focusing a row from the levels its way back
// (front_end_place screen=menu from=levels - LevelSelectBackOut); each level focused shows its pictures on the TV
// (front_end_level_tv - THPS3.exe's cassette menu, 0x00443B20). THUG2's front_end_place / front_end_level_tv do nothing:
// only a career's front-end layer lends them.
script ported_career_level_focus {
    roundbar_menu_item_focus <...>
    if (ported_career_front_end_lane = 1) {
    } else {
        change ported_career_front_end_lane=1
        front_end_place screen=levels
    }
    <id>:GetTags
    front_end_level_tv <...>
}
script ported_career_row_focus {
    roundbar_menu_item_focus <...>
    if (ported_career_front_end_lane = 1) {
        change ported_career_front_end_lane=2
        front_end_place screen=menu from=levels
        FrontEnd_FocusNode
    }
    change ported_career_front_end_lane=2
}
script front_end_level_tv {
}
script ported_career_unlock {
    if GoalManager_HasGoalPoints <points> {
        GoalManager_SpendGoalPoints <points>
        PortedCareer_SetFlag flag=<flag>
    }
    newfe_ported_career_menu career=<career> back=<back>
}
// (round CASSETTE) A career's level select of 3D models (its entry's level_models - THPS3's cassette menu): the models
// made at their node (FrontEndModels_Open - the engine's game/skate/front_end_models.h), the screen's pad handlers on a
// container of its own (the new front end draws the source screen's panel over it, reading the engine's models), the
// models flown out once the camera holds at its place (THPS3's WaitThenEnableCassettes: SkaterCamAnimHeld, then
// MAKECASSETTESFANOUT); Left / Right the selection, Choose the level (a locked one refused), Back flown in and the
// career's menu again (LevelSelectBackOut - front_end_place screen=menu from=levels).
script ported_career_models_menu {
    if ! FrontEndModels_Open career=<career> {
        ported_career_menu_reopen
        return
    }
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    SetScreenElementLock id=root_window off
    CreateScreenElement {
        type=ContainerElement
        parent=root_window
        id=ported_career_models_screen
        just=[top left]
        event_handlers=[
            {pad_left ported_career_models_step params={dir=-1}}
            {pad_right ported_career_models_step params={dir=1}}
            {pad_choose ported_career_models_choose}
            {pad_back ported_career_models_back}
        ]
    }
    AssignAlias id=ported_career_models_screen alias=current_menu_anchor
    FireEvent type=focus target=ported_career_models_screen
    ported_career_models_tv
    KillSpawnedScript name=ported_career_models_fan_out
    SpawnScript ported_career_models_fan_out
}
script ported_career_models_fan_out {
    while {
        if SkaterCamAnimHeld {
            break
        }
        if SkaterCamAnimFinished {
            break
        }
        wait 1 gameframe
    } repeat
    if ObjectExists id=ported_career_models_screen {
        FrontEndModels_FanOut
    }
}
script ported_career_models_tv {
    if FrontEndModels_Selected {
        front_end_level_tv <...>
    }
}
script ported_career_models_step {
    if FrontEndModels_Step dir=<dir> {
        ported_career_models_tv
    }
}
script ported_career_models_choose {
    if ! FrontEndModels_Ready {
        return
    }
    FrontEndModels_Selected
    if (<open> = 1) {
        FrontEndModels_Sound choose_sound
        FrontEndModels_Close
        if ObjectExists id=ported_career_models_screen {
            DestroyScreenElement id=ported_career_models_screen
        }
        change ported_career_menu_open=0
        ported_career_play level=<level>
    } else {
        FrontEndModels_Sound refuse_sound
    }
}
script ported_career_models_back {
    if ! FrontEndModels_Ready {
        return
    }
    FrontEndModels_Sound back_sound
    FrontEndModels_FanIn
    if ObjectExists id=ported_career_models_screen {
        DestroyScreenElement id=ported_career_models_screen
    }
    SpawnScript ported_career_models_gone
}
script ported_career_models_gone {
    while {
        if ! FrontEndModels_Moving {
            break
        }
        wait 1 gameframe
    } repeat
    FrontEndModels_Close
    ported_career_menu_reopen
}
script ported_career_play {
    SpawnScript level_select_change_level params={level=<level>}
}
script ported_career_active_index {
    GetArraySize ported_careers
    num_careers = <array_size>
    c = 0
    while {
        if PortedCareer_Active career=(ported_careers [<c>].career) {
            return index=<c>
        }
        c = (<c> + 1)
    } repeat <num_careers>
}
script ported_career_change_level_menu {
    ported_career_active_index
    if GotParam end_run {
        back = create_end_run_menu
    } else {
        back = create_pause_menu
    }
    if ! GotParam index {
        <back>
        return
    }
    newfe_ported_career_menu career=(ported_careers [<index>].career) back=<back>
}
script ported_career_stat_point {
    if PortedCareer_GetFlag flag=<flag> {
        Die
    }
    Obj_RotX angle=90 speed=20000
    Obj_RotZ speed=250
    Obj_SetInnerRadius 8
    if GotParam sound {
        Obj_SetException ex=ObjectInRadius scr=ported_career_stat_point_got params={flag=<flag> flags=<flags> sound=<sound>}
    } else {
        Obj_SetException ex=ObjectInRadius scr=ported_career_stat_point_got params={flag=<flag> flags=<flags>}
    }
}
script ported_career_stat_point_got {
    Obj_ClearExceptions
    AwardStatPoint
    if GotParam sound {
        PlaySound <sound> vol=100
    }
    PortedCareer_SetFlag flag=<flag>
    got = 0
    GetArraySize <flags>
    num_flags = <array_size>
    f = 0
    while {
        if PortedCareer_GetFlag flag=(<flags> [<f>]) {
            got = (<got> + 1)
        }
        f = (<f> + 1)
    } repeat <num_flags>
    FormatText TextName=stat_text "%g of %n Stat Points" g=<got> n=<num_flags>
    create_panel_message id=ported_career_stat_point text=<stat_text> time=2000
    Die
}
script ported_career_deck_icon {
    if PortedCareer_GetFlag flag=<flag> {
        Die
    }
    Obj_RotY speed=200
    Obj_SetInnerRadius 8
    Obj_SetException ex=ObjectInRadius scr=ported_career_deck_icon_got params={flag=<flag>}
}
script ported_career_deck_icon_got {
    Obj_ClearExceptions
    PortedCareer_SetFlag flag=<flag>
    PlaySound gapsound vol=100
    create_panel_message id=ported_career_deck_icon text="New Deck" time=2000
    Die
}
script ported_career_shop {
    ported_career_active_index
    if ! GotParam index {
        ported_career_menu_reopen
        return
    }
    if ! StructureContains structure=(ported_careers [<index>]) shop {
        ported_career_menu_reopen
        return
    }
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    shop = (ported_careers [<index>].shop)
    lists = (<shop>.lists)
    ported_career_shop_open_global value=1
    make_new_roundbar_menu title=(<shop>.title) pos=(130.0, 100.0) spacing=6 pad_back_script=generic_menu_pad_back pad_back_params={callback=ported_career_menu_reopen} vmenu_id=newfe_ported_shop_vmenu
    GetArraySize <lists>
    num_lists = <array_size>
    k = 0
    while {
        if StructureContains structure=(<lists> [<k>]) opens {
            add_roundbar_menu_item text=((<lists> [<k>]).title) pad_choose_script=ported_career_shop_open pad_choose_params={list=<k>}
        } else {
            add_roundbar_menu_item text=((<lists> [<k>]).title) pad_choose_script=ported_career_shop_list pad_choose_params={list=<k>}
        }
        k = (<k> + 1)
    } repeat <num_lists>
    add_roundbar_menu_item text="Done" pad_choose_script=ported_career_menu_reopen
    roundbar_menu_finish build_pause_parts=0
}
script ported_career_shop_open {
    ported_career_active_index
    if ! GotParam index {
        return
    }
    opens = (((ported_careers [<index>].shop).lists [<list>]).opens)
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    screen_script = (<opens>.screen)
    screen_params = (<opens>.params)
    if ! ScriptExists <screen_script> {
        printf "ported career: the shop row's screen isn't there"
        ported_career_shop
        return
    }
    <screen_script> <screen_params>
}
script ported_career_shop_list {
    if ! GotParam list {
        if GotParam index {
            list = <index>
        }
    }
    ported_career_active_index
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    the_list = ((ported_careers [<index>].shop).lists [<list>])
    items = (<the_list>.items)
    make_new_roundbar_menu title=(<the_list>.title) pos=(130.0, 100.0) spacing=6 pad_back_script=generic_menu_pad_back pad_back_params={callback=ported_career_shop} vmenu_id=newfe_ported_shop_list_vmenu
    PortedCareer_GetCash total
    earned = <cash>
    GetArraySize <items>
    num_items = <array_size>
    n = 0
    while {
        item = (<items> [<n>])
        if ((<item>.kind) = none) {
            add_roundbar_menu_item text=(<item>.name) not_focusable
        } else {
            if PortedCareer_GetFlag flag=(<item>.flag) {
                add_roundbar_menu_item text=(<item>.name) not_focusable
            } else {
                available = 1
                if StructureContains structure=<item> total_cash {
                    if ((<item>.total_cash) > <earned>) {
                        available = 0
                    }
                }
                if (<available> = 1) {
                    add_roundbar_menu_item text=(<item>.name) pad_choose_script=ported_career_shop_buy pad_choose_params={list=<list> item=<n>}
                } else {
                    add_roundbar_menu_item text=(<item>.name2) pad_choose_script=ported_career_shop_unavailable
                }
            }
        }
        n = (<n> + 1)
    } repeat <num_items>
    roundbar_menu_finish build_pause_parts=0
}
script ported_career_shop_unavailable {
    PlaySound CheatBad vol=100
}
script ported_career_shop_buy {
    ported_career_active_index
    item_info = (((ported_careers [<index>].shop).lists [<list>]).items [<item>])
    price = (<item_info>.price)
    PortedCareer_GetCash
    FireEvent type=unfocus target=current_menu_anchor
    DoScreenElementMorph id=newfe_ported_shop_list_vmenu alpha=0 time=0.1
    if (<cash> > (<price> - 1)) {
        FormatText TextName=dialog_text "Are you sure you want to spend $%p?" p=<price>
        create_snazzy_dialog_box {
            title="Buy this item?"
            text=<dialog_text>
            text_dims=(400.0, 0.0)
            no_bg
            pad_back_script=ported_career_shop_back
            pad_back_params={list=<list>}
            buttons=[{font=small text="Yes" pad_choose_script=ported_career_shop_bought pad_choose_params={list=<list> item=<item>}}
                {font=small text="No" pad_choose_script=ported_career_shop_back pad_choose_params={list=<list>}}
            ]
        }
    } else {
        create_snazzy_dialog_box {
            title="Sorry"
            text="You don't have enough Cash!"
            text_dims=(400.0, 0.0)
            no_bg
            pad_back_script=ported_career_shop_back
            pad_back_params={list=<list>}
            buttons=[{font=small text="Ok" pad_choose_script=ported_career_shop_back pad_choose_params={list=<list>}}]
        }
    }
}
script ported_career_shop_back {
    dialog_box_exit
    ported_career_shop_list list=<list>
}
script ported_career_shop_bought {
    dialog_box_exit
    ported_career_active_index
    item_info = (((ported_careers [<index>].shop).lists [<list>]).items [<item>])
    if ! PortedCareer_SpendCash (<item_info>.price) flag=(<item_info>.flag) {
        ported_career_shop_list list=<list>
        return
    }
    kind = (<item_info>.kind)
    if (<kind> = level) {
        PortedCareer_SetFlag flag=(<item_info>.level_flag)
    }
    if (<kind> = skater) {
        SetSkaterProfileInfoByName name=(<item_info>.skater) params={is_hidden=0}
    }
    if (<kind> = cheat) {
        if GlobalExists name=(<item_info>.cheat) {
            SetGlobalFlag flag=(<item_info>.cheat)
        } else {
            printf "ported career: the shop's cheat isn't one THUG2 has - bought, nothing turned on"
        }
        if StructureContains structure=<item_info> cheat_off {
            if GlobalExists name=(<item_info>.cheat_off) {
                UnSetGlobalFlag flag=(<item_info>.cheat_off)
            }
        }
    }
    if (<kind> = movie) {
        PlayMovie (<item_info>.movie)
    }
    ported_career_shop_list list=<list>
}
// (round CAREERUI) THPS4's Options menu's Change Skater and Spend Cash (gamemenu.qb): "QUIT?" - "Are you sure you want
// to quit to change skaters?" / "...to go spend cash?" -, yes quits to the front end, where the career's skater select /
// shop opens (ported_career_quit_return, after the main menu is made) - THPS4 went to its skate shop's.
script ported_career_quit_to_menu {
    if (<to> = skater) {
        text = "Are you sure you want to quit to change skaters?"
    } else {
        text = "Are you sure you want to quit to go spend cash?"
    }
    menu_confirm_quit title="QUIT?" text=<text> text_dims=(400.0, 0.0) yes_script=ported_career_quit_to params={to=<to>}
}
// (round B19FIX) A ported career's Quit (career_pause.ts quit) leaves its level for the career's own front end, the
// career kept - THPS4's Quit went to its skate shop's menus (ported_career_quit_to). (round CAREERSHOP4, D-93) THPS3's
// went to its main menu - its own item, career_pause.ts leave_game.
script ported_career_quit_confirm {
    ported_career_active_index
    if GotParam index {
        menu_confirm_quit yes_script=ported_career_quit_to params={to=menu}
        return
    }
    menu_confirm_quit
}
script ported_career_quit_to {
    // (round CAREERPLAY: the front end's level when no question came first - THPS4's Quit Practice runs it straight from
    // the pause; menu_confirm_quit's Yes passes level=Load_MainMenu itself. Without it the quit changed to no level, its
    // server stopped and joined again: "The host decided to start the game without you")
    if ! GotParam level {
        level = Load_MainMenu
    }
    ported_career_active_index
    if GotParam index {
        change ported_career_after_quit=<to>
        change ported_career_after_quit_career=(ported_careers [<index>].career)
        // (round CAREERSHOP: a career with its game's front-end level quits there - THPS4's quits went to its skate
        // shop (gamemenu.qb level_select_change_level_quit level=load_skateshop): its menu, skater select or shop opens
        // over it, the career kept going - ported_career_front_end_menu)
        // (round B19FIX: by the career's own level change, as its menu's levels load - its game mode kept.
        // level_select_change_level_quit makes the game THUG2's career mode (SetGameType career), which ends the ported
        // career with the level, so its front-end level came up in THUG2's free skate with no menu. Its front-end level
        // already loaded - THPS4's Quit Practice in the skate shop - is loaded again: the menu opens as it loads)
        if StructureContains structure=(ported_careers [<index>]) front_end {
            change ported_career_menu_career=(ported_careers [<index>].career)
            change ported_career_menu_back=newfe_career_menu
            change ported_career_menu_focus=none
            change ported_career_front_end_pending=1
            dialog_box_exit
            SpawnScript level_select_change_level params={level=(ported_careers [<index>].front_end) chose_same_level_script=ported_career_front_end_reload}
            return
        }
    }
    level_select_change_level_quit level=<level>
}
script ported_career_front_end_reload {
    ported_career_active_index
    if GotParam index {
        really_change_level level=(ported_careers [<index>].front_end)
    }
}
script ported_career_quit_return {
    to = (ported_career_after_quit)
    if (<to> = none) {
        return
    }
    change ported_career_after_quit=none
    // (round CAREERSHOP: back from a career's menu in its front-end level - ported_career_front_end_leave: THUG2's
    // CAREER menu, the career ended by the main menu)
    if (<to> = careers) {
        if ObjectExists id=current_menu_anchor {
            DestroyScreenElement id=current_menu_anchor
        }
        newfe_career_menu
        return
    }
    // (round CAREERFE: Back from the skater select asked at the career's start in its game's front-end level - the
    // menu the career was opened from: its own with progress saved or a save to import, else the CAREER menu -
    // ported_career_select_back's, in THUG2's front end)
    if (<to> = start) {
        if ObjectExists id=current_menu_anchor {
            DestroyScreenElement id=current_menu_anchor
        }
        career = (ported_career_after_quit_career)
        if PortedCareer_HasSave career=<career> {
            newfe_ported_career_start_menu career=<career>
            return
        }
        if PortedCareer_CanImportSave career=<career> {
            newfe_ported_career_start_menu career=<career>
            return
        }
        newfe_career_menu
        return
    }
    // (the main menu ended the career - newfe_main_menu_items: begun again, as its CAREER row does)
    career = (ported_career_after_quit_career)
    ported_career_index career=<career>
    if ! GotParam index {
        return
    }
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    PortedCareer_Begin career=<career>
    ported_career_shop_skaters
    change_gamemode_portedcareer mode=(ported_careers [<index>].mode)
    change ported_career_menu_open=1
    change ported_career_menu_career=<career>
    change ported_career_menu_back=newfe_career_menu
    change ported_career_menu_focus=none
    if (<to> = skater) {
        launch_select_skater_menu callback=ported_career_menu_reopen
    } else {
        if (<to> = cash) {
            ported_career_shop
        } else {
            // (round CAREERFIX: to=menu - THPS4's Quit Practice, back to its skate shop's menu: the career's)
            ported_career_menu_reopen
        }
    }
}
// (round CAREERUI) the skaters bought in the career's shop made selectable again when it begins (its roster is made
// new from its game's list, the skaters it hides hidden)
script ported_career_shop_skaters {
    ported_career_active_index
    if ! GotParam index {
        return
    }
    if ! StructureContains structure=(ported_careers [<index>]) shop {
        return
    }
    lists = ((ported_careers [<index>].shop).lists)
    GetArraySize <lists>
    num_lists = <array_size>
    k = 0
    while {
        items = ((<lists> [<k>]).items)
        GetArraySize <items>
        num_items = <array_size>
        n = 0
        while {
            item = (<items> [<n>])
            if ((<item>.kind) = skater) {
                if PortedCareer_GetFlag flag=(<item>.flag) {
                    SetSkaterProfileInfoByName name=(<item>.skater) params={is_hidden=0}
                }
            }
            n = (<n> + 1)
        } repeat <num_items>
        k = (<k> + 1)
    } repeat <num_lists>
}
script ported_career_goal_points_panel {
    if GotParam kill {
        return
    }
    if GotParam create {
        ported_career_load_cash_sound
        if ! GoalManager_HasActiveGoals {
            GoalManager_ShowGoalPoints
        }
        return
    }
    if GotParam need_text {
        ported_career_goal_points_texts
    }
    if GotParam refresh {
        ported_career_goal_points_texts
    }
}
script ported_career_goal_points_texts {
    if ! ScreenElementExists id=cash_text {
        return
    }
    PortedCareer_GetCash
    GoalManager_GetNumberOfGoalPoints total
    FormatText TextName=cash_text "%i" i=<cash>
    FormatText TextName=points_text "%i" i=<goal_points>
    SetScreenElementProps id=cash_text text=<cash_text>
    SetScreenElementProps id=goal_points_text text=<points_text>
}
script ported_career_cash_icon {
    if PortedCareer_GetFlag flag=<flag> {
        Die
    }
    Obj_RotY speed=250
    Obj_Hover Amp=10 Freq=1
    Obj_SetInnerRadius 5
    Obj_SetException ex=ObjectInRadius scr=ported_career_cash_icon_got params={flag=<flag> flags=<flags> amount=<amount>}
}
script ported_career_cash_icon_got {
    Obj_ClearExceptions
    PortedCareer_SetFlag flag=<flag>
    PortedCareer_AddCash <amount>
    got = 0
    GetArraySize <flags>
    num_flags = <array_size>
    f = 0
    while {
        if PortedCareer_GetFlag flag=(<flags> [<f>]) {
            got = (<got> + 1)
        }
        f = (<f> + 1)
    } repeat <num_flags>
    if (<got> = <num_flags>) {
        create_panel_message id=ported_career_cash text="All cash cleared in this level!" style=ported_career_message_got_money2 font_face=small
    } else {
        PlaySound cash
        FormatText TextName=cash_text "You got $%i" i=<amount>
        create_panel_message id=ported_career_cash text=<cash_text> style=ported_career_message_got_money font_face=small
    }
    Die
}
script ported_career_load_cash_sound {
    LoadSound "Shared\\\\Goals\\\\Cash" FLAG_PERM NOREVERB
}
script ported_career_message_got_money {
    SetProps rgba=[36 125 24 128]
    DoMorph time=0 pos=(320.0, 114.0) scale=0 alpha=0
    DoMorph time=0.1 alpha=1
    DoMorph time=0.1 scale=1.7
    DoMorph time=0.1 scale=0.9
    DoMorph time=0.1 scale=1.0
    ported_career_message_flicker
    DoMorph time=0.1 scale=1.4
    DoMorph time=0.1 scale=0 alpha=0
    Die
}
script ported_career_message_got_money2 {
    SetProps rgba=[36 125 24 128]
    DoMorph time=0 pos=(320.0, 114.0) scale=0 alpha=0
    DoMorph time=0.1 alpha=1
    DoMorph time=0.1 scale=1.7
    DoMorph time=0.1 scale=0.9
    DoMorph time=0.1 scale=1.0
    ported_career_message_flicker
    ported_career_message_flicker
    DoMorph time=0.1 scale=1.4
    DoMorph time=0.1 scale=0 alpha=0
    Die
}
script ported_career_message_flicker {
    DoMorph alpha=0.4 time=0.07
    DoMorph alpha=1 time=0.07
    DoMorph alpha=0.6 time=0.07
    DoMorph alpha=1 time=0.07
    DoMorph alpha=0.3 time=0.07
    DoMorph alpha=1 time=0.07
    DoMorph alpha=0.6 time=0.07
    DoMorph alpha=1 time=0.07
}
script ported_career_new_level_accept {
    dialog_box_exit
    ported_career_active_index
    if GotParam index {
        newfe_ported_career_menu career=(ported_careers [<index>].career) back=ported_career_new_level_back
    } else {
        ported_career_new_level_back
    }
}
script ported_career_new_level_back {
    SetScreenElementProps id=root_window tags={menu_state=off}
    FireEvent type=goal_new_level_unlocked_done
}
script ported_career_end_run_stats {
    ported_career_active_index
    if GotParam index {
        if StructureContains structure=(ported_careers [<index>]) stats {
            classic_mode_do_end_run_stats
            return
        }
    }
    gamemode_end_run_maybe_save
}
script ported_career_stats_item {
    if PortedCareer_StatsToSet {
        return
    }
    if root_window:GetSingleTag no_exit_pause_menu {
        ported_career_active_index
        if GotParam index {
            if StructureContains structure=(ported_careers [<index>]) stats {
                add_roundbar_menu_item text="EDIT STATS" id=menu_ported_career_stats pad_choose_script=create_classic_stats_menu pad_choose_params={end_run}
            }
        }
    }
}
script ported_career_level_allowed {
    if (<level> = Load_MainMenu) {
        return allowed=1
    }
    // (round T3CAS8: the career's practice level - its menu's Practice)
    ported_career_active_index
    if GotParam index {
        if StructureContains structure=(ported_careers [<index>]) practice {
            if ((ported_careers [<index>].practice) = <level>) {
                return allowed=1
            }
        }
        // (round CAREERFE: its front-end level - THPS3's skate shop, which no Practice names)
        if StructureContains structure=(ported_careers [<index>]) front_end {
            if ((ported_careers [<index>].front_end) = <level>) {
                return allowed=1
            }
        }
    }
    ported_career_level load_script=<level>
    if GotParam level_info {
        return allowed=1
    }
    return allowed=0
}
`;

// (round RESUMELIVE) load_level lets go of the clips every level but a front-end one loads (load_unloadable_anims, 1,000
// of them) before it loads the level, and do_load_unloadable loads the same ones again at its end: the console's memory
// for the load between the two. A network game's are others (do_load_unloadable: its players' only) - there as it was;
// any other level change keeps them, and they are loaded once.
const UNLOAD_ANCHOR = /^ {4}do_unload_unloadable *\n/gm;
const UNLOAD_IN_NET = `    if InNetGame {
        do_unload_unloadable
    }
`;

// load_level's dispatches: in a ported career, the career's .qb of the level after the level's own .qb files (before
// ParseNodeArray: its nodes are the level's then), and the career's goals script in place of the level's goals_script.
// (round TWIN18) The career's .qb goes with the levels' source form, which the engine answers for
// (`PortedCareer_Active source_levels` - game/skate/ported_career.h plays_source_levels): a ported career's game mode, or
// the THUG1 twin's free skate (devtools/twin.cpp), which plays the source game's levels as the source game does - the
// same rule as the levels' `_career` collision and scene files. The goals stay the career mode's alone.
const QB_ANCHOR = /^ {4}if gotparam qb \{ *\n {8}preselect_random_parts <\.\.\.> *\n/gm;
const QB_DISPATCH = `    if PortedCareer_Active source_levels {
        ported_career_level_qb load_script=<load_script>
    }
`;
const GOALS_ANCHOR = "    if gotparam goals_script {\n";
const TIMED_RUN = /^( *)AddGoal_TimedScorerun *\n/gm;
// (round T3SHOP) Every level's load first takes down the career's front end (ported_career_front_end_up); a career's
// front-end level loaded for its menus puts it back up (ported_career_mode_level).
const GOALS_DISPATCH = `    change ported_career_front_end_up=0
    if GameModeEquals is_ported_career {
        ported_career_level_goals load_script=<load_script>
        goals_script = nullscript
    }
`;

// (round TWINTH6) THUG2's load_level ends by handing the game flow over: `gameflow StandardGameFlow` (the viewer's
// StandardGameFlowToggleView) - the skate module's game flow binds a new StandardGameFlow at its next frame, and the
// ChangeLevelGameFlow / InitializeGameFlow that ran the load stops there. THUG1's load_level does the same. THPS4's
// load_level has no GameFlow command: its ChangeLevelGameFlow goes on from the load in the same frame - waits for the
// skaters, then calls StandardGameFlow itself. THPS3 has no load_level: its InitializeGameFlow / ChangeLevelGameFlow
// load the level themselves (LoadRequestedLevel) and go on the same way (InitializeGameFlow calls StandardGameFlow;
// THPS3 has no GameFlow command anywhere). So a THPS4 run began one frame after ours' (THPS4 0x0050DAA0
// SkatersAreReady true in the load's frame, GameFlow_Startup's one-frame wait, GameFlow_StartRun's ResetSkaters in the
// level's first frame; ours a frame later, from the new StandardGameFlow - the twin's start offset). The rule is the
// source game's own scripts (the career's staged Levels.qb, else its gameflow.qb): a career whose source's level load
// names no GameFlow keeps the change-level flow running while it is active - THUG2's own levels and modes, and THUG1's
// career, as before.
const GAME_FLOW = qb.checksum("GameFlow");
const LOAD_LEVEL = qb.checksum("load_level");
const LOAD_REQUESTED_LEVEL = qb.checksum("LoadRequestedLevel");
const FLOW_HANDOVER = /^( *)gameflow (StandardGameFlow(?:ToggleView)?) *\n/gim;

type ScriptBody = qb.QbFile["scripts"] extends Map<number, infer B> ? B : never;
function names(body: ScriptBody, name: number): boolean {
    return body.some((line) => line.some(([t, p]) => t === 0x16 && p.length >= 4 && p.readUInt32LE(0) === name));
}

// Whether a source game's level load hands the game flow over at its end: its Levels.qb's load_level names the GameFlow
// command; a game without load_level (THPS3) - the gameflow.qb scripts that load the level (LoadRequestedLevel) name it.
// null: neither file has a level load.
export function levelLoadHandsOverFlow(
    levels: Uint8Array,
    gameflow: Uint8Array | null,
    game: qb.QbGame,
): boolean | null {
    const body = new qb.QbFile(levels, "Levels.qb", qb.RANDOM_WEIGHTS[game]).scripts.get(LOAD_LEVEL);
    if (body !== undefined) return names(body, GAME_FLOW);
    if (gameflow === null) return null;
    const loads = [...new qb.QbFile(gameflow, "gameflow.qb", qb.RANDOM_WEIGHTS[game]).scripts.values()].filter((b) =>
        names(b, LOAD_REQUESTED_LEVEL),
    );
    return loads.length ? loads.some((b) => names(b, GAME_FLOW)) : null;
}

// The careers whose source game's level load keeps the change-level game flow (no GameFlow command in it), read from
// their staged source scripts (trick_set / source_scripts: the game's Levels.qb and gameflow.qb as it has them).
function careersKeepingLevelFlow(careers: readonly Career[]): Career[] {
    return careers.filter((c) => {
        const staged = c.trick_set ?? c.source_scripts;
        const folder = careerFolder.get(c);
        if (staged === undefined || folder === undefined) return false;
        const levels = findCaseless(folder, staged.scripts, "levels.qb");
        if (levels === null) return false;
        const flow = findCaseless(folder, staged.scripts, "gameflow.qb");
        const game = c.game.toLowerCase();
        if (!(game in qb.RANDOM_WEIGHTS)) return false;
        const read = (f: string | null): Uint8Array | null => (f === null ? null : fs.readFileSync(f));
        return levelLoadHandsOverFlow(fs.readFileSync(levels), read(flow), game as qb.QbGame) === false;
    });
}

// load_level's hand-over kept out while one of `ids`' careers is active (each a nested `if ! PortedCareer_Active`).
export function withLevelFlowKept(text: string, ids: readonly string[]): string {
    if (!ids.length) return text;
    const found = [...text.matchAll(FLOW_HANDOVER)];
    if (found.length !== 2)
        exitWith(`Levels.qb: load_level's two \`gameflow StandardGameFlow\` lines not found (${found.length})`);
    return text.replace(FLOW_HANDOVER, (_m, indent: string, flow: string) => {
        let inner = `gameflow ${flow}\n`;
        for (const id of [...ids].reverse()) {
            const body = inner
                .split("\n")
                .filter((l) => l.length)
                .map((l) => `    ${l}\n`)
                .join("");
            inner = `if ! PortedCareer_Active career=${nsKey(id)} {\n${body}}\n`;
        }
        return inner
            .split("\n")
            .filter((l) => l.length)
            .map((l) => `${indent}${l}\n`)
            .join("");
    });
}

function beforeRegister(text: string, added: string): string {
    const register = text.indexOf("\n__register_checksums__");
    const end = register >= 0 ? register + 1 : text.length;
    return text.slice(0, end) + added + text.slice(end);
}

// (round CAREERPLAY) The global each career's shop holds 1 while open (its game's: CareerShop.menu_global - THPS4's
// in_secrets_menu, which its pages opened from the shop read to come back to it), set by the shop's scripts
// (ported_career_shop_open_global value=1 / 0) for the active career.
export function shopGlobalScripts(careers: readonly Career[]): string {
    const withGlobal = careers.filter((c) => c.shop?.menu_global !== undefined);
    const globals = [...new Set(withGlobal.map((c) => c.shop!.menu_global!))].map((g) => `${nsKey(g)} = 0\n`).join("");
    const sets = withGlobal
        .map(
            (c) =>
                `    if PortedCareer_Active career=${nsKey(c.id)} {\n        change ${nsKey(c.shop!.menu_global!)}=<value>\n    }\n`,
        )
        .join("");
    return `${globals}script ported_career_shop_open_global {\n${sets}}\n`;
}

export function addToLevels(text: string, careers: readonly Career[]): string {
    if (!careers.length) return text;
    if (countOf(text, GOALS_ANCHOR) !== 1)
        exitWith("Levels.qb: load_level's `if gotparam goals_script` not found once");
    const qbAt = [...text.matchAll(QB_ANCHOR)];
    if (qbAt.length !== 1) exitWith("Levels.qb: load_level's `preselect_random_parts` not found once");
    text = text.slice(0, qbAt[0]!.index) + QB_DISPATCH + text.slice(qbAt[0]!.index);
    if ([...text.matchAll(UNLOAD_ANCHOR)].length !== 1)
        exitWith("Levels.qb: load_level's `do_unload_unloadable` not found once");
    text = text.replace(UNLOAD_ANCHOR, UNLOAD_IN_NET);
    text = replaceFirst(text, GOALS_ANCHOR, GOALS_DISPATCH + GOALS_ANCHOR);
    if (careers.some((c) => c.story !== undefined)) text = withStoryGoalManager(text);
    // (round T3SHOP) classic's timed run (load_level's AddGoal_TimedScorerun, skipped in THUG2's front end -
    // Load_Mainmenu) not added in a career's front end either: no run there, as its game's front end
    const timed = [...text.matchAll(TIMED_RUN)];
    if (timed.length !== 1) exitWith("Levels.qb: load_level's AddGoal_TimedScorerun not found once");
    text = text.replace(
        TIMED_RUN,
        (_m, i: string) => `${i}if (ported_career_front_end_up = 0) {\n${i}    AddGoal_TimedScorerun\n${i}}\n`,
    );
    // (round CAREERFE: every career's front-end level - THPS3's skate shop too, which is no practice level)
    text = withFrontEndMenus(text, new Set(careers.flatMap(careerFrontEndLoads)));
    // (round TWINTH6: the source's level load keeps the change-level game flow - THPS3's, THPS4's)
    text = withLevelFlowKept(
        text,
        careersKeepingLevelFlow(careers).map((c) => c.id),
    );
    // (round CAREERMOVES: each career's trick set and its scripts)
    const sets =
        // (round FSPAUSE2: the injected parts - INJECTED_PARTS, the career's code for its source definitions too)
        careers.map((c) => injectedTricks(c) ?? "").join("\n") +
        careerAnimsScripts(careers) +
        careers.map((c) => injectedCas(c) ?? "").join("") + // (round CAREERCAS)
        careers.map((c) => careerSourceDefs.get(c)?.ns ?? "").join("") + // (round SRCDEFS)
        careers.map((c) => injectedCheats(c) ?? "").join("") + // (round T3CHEATS)
        careers.map((c) => injectedFrontEnd(c) ?? "").join("") + // (round CAREERSHOP2)
        (careers.some((c) => careerCheatsOf.has(c)) ? CHEAT_SCRIPTS : "") +
        (careers.some((c) => careerMoviesOf.has(c)) ? MOVIES_SCRIPTS : ""); // (round T3CHEATS3)
    const code =
        careersGlobal(careers) +
        sets +
        careerSoundsScript(careers) +
        LEVEL_SCRIPTS +
        // (round T1CUT2: the story's Create-a-Skater in any level - THUG1's new story opens it in its CAS room, from
        // Intro_01's exitScript; the front end's scripts aren't loaded there)
        STORY_CAS_SCRIPTS +
        storyCasNextScript(careers) +
        FRONT_END_LEVEL_SCRIPTS + // (round T1NJPEDS: the front-end levels' own layer - withFrontEndMenus)
        shopGlobalScripts(careers) +
        careersHudScripts(careers);
    // (round PORTGAP 3: each career's state its code here names - careerStateNs)
    const state = careers
        .map((c) => careerStateNs(careerCheatsOf.get(c)?.state ?? new Map<string, string>(), code, text))
        .join("");
    return beforeRegister(text, state + code);
}

// (round T1PAUSE) The script a story career's create options' DONE goes on with (ported_career_story_cas_done, in any
// level - the scripts of the levels): in the new story's sequence (its global 1) `after_cas`, else `cas_exit` - THUG1's
// create_pre_cas_menu's two Done items, by its own test (show_intro_2 in the sequence; exit_cas - back to the level
// the pause menu's Edit Appearance left - outside it). Returns next=<script>; none for a career without either.
export function storyCasNextScript(careers: readonly Career[]): string {
    const nexts = careers.flatMap((c) => {
        const start = (c.story as StoryData | undefined)?.new_story;
        if (start === undefined || (start.after_cas === undefined && start.cas_exit === undefined)) return [];
        const step = (s: string | undefined): string => (s === undefined ? "" : `            return next=${s}\n`);
        return [
            `    if ChecksumEquals a=<career> b=${c.id} {\n` +
                `        if (${start.global} = 1) {\n${step(start.after_cas)}        } else {\n${step(start.cas_exit)}        }\n` +
                "    }\n",
        ];
    });
    return `script ported_career_story_cas_next {\n${nexts.join("")}}\n`;
}

// (round T1STORY) init_goal_manager as THUG1's, in a story career: before the family trees, outside a network game,
// each goal given its chapter and stage (THUG1's GoalManager_SetGoalChaptersAndStages, which THUG2's own else-branch
// lost); after the goals' initialization, the story's level loaded again plays the last stage's script
// (GoalManager_RunLastStageScript when CHAPTER_LEVELS [currentChapter] is the level) - ported_career_story_*.
const GOAL_MANAGER_INIT =
    /^([ \t]*)GoalManager_UpdateFamilyTrees[ \t]*\r?\n([ \t]*)GoalManager_InitializeAllGoals[ \t]*\r?\n/m;
export function withStoryGoalManager(text: string): string {
    const start = text.search(/^script init_goal_manager \{/m);
    if (start < 0) exitWith("Levels.qb: init_goal_manager not found");
    const end = text.indexOf("\n}", start);
    const body = text.slice(start, end);
    if ([...body.matchAll(new RegExp(GOAL_MANAGER_INIT, "gm"))].length !== 1)
        exitWith("Levels.qb: init_goal_manager's UpdateFamilyTrees / InitializeAllGoals not found once");
    const edited = body.replace(
        GOAL_MANAGER_INIT,
        (_m, a: string, b: string) =>
            `${a}ported_career_story_place_goals\n${a}GoalManager_UpdateFamilyTrees\n${b}GoalManager_InitializeAllGoals\n${b}ported_career_story_level_loaded\n`,
    );
    return text.slice(0, start) + edited + text.slice(end);
}

// (round T1SHOPAI) A career's levels that are its front end: its front-end level (front_end - THPS3's / THPS4's skate
// shop) and every career level marked so (frontend_level - THUG1's CAS room, where its create options and
// Create-a-Skater run), its new story's too. Their load scripts.
export function careerFrontEndLoads(career: Career): string[] {
    const story = (career.story as StoryData | undefined)?.new_story;
    const marked = [...career.levels, ...(story?.levels ?? [])].filter((l) => l.frontend_level === 1);
    return [
        ...new Set([
            ...(careerFrontEndOf.has(career) ? [careerFrontEndOf.get(career)!] : []),
            ...marked.map((l) => l.load_script),
        ]),
    ];
}

// (round CAREERSHOP) A career's front-end level (front_end - its game's skate shop) loads THUG2's front end's menu
// files too: the level structure's more_level_qbs gets level_Mainmenu's (mainmenu_cas.qb, edit_graphics_sprites.qb...).
// The career's menus, Create-a-Skater and shop there are THUG2's screens, whose scripts and globals live in those files -
// loaded only with the main menu's level, Clothes' CAS (ported_career_cas_prepare's load_skater_stickers_to_main_memory:
// edit_graphics_graphics) found none of them in the skate shop and GetArraySize ended the game. (round T1SHOPAI: THUG1's
// CAS room the same - its EDIT CURRENT ended the game so - careerFrontEndLoads.)
// (round T1NJPEDS) The files bring THUG2's front-end statements that light the skater with THUG2's main-menu level's
// look (FRONT_END_HOOKS levelLights / skaterLights / selectLights: CasAI's and TauntAI's front_end_skater_lights reads
// mainmenu_scripts.qb's skater_ambient_color / skater_diffuse_color1 / 2 - the main-menu level's own file, not one of
// its more_level_qbs, so not brought). A front-end level whose career lends no layer there (THUG1's CAS room: the
// story's front end, no front_end of the career's) read them as 0: the skater's own lights black from its create options
// on, and the cutscene stand-in lent his model (Intro_02) black too. So each front-end level names a layer of its own
// (FRONT_END_LEVEL_LAYER, the engine's level front_end_layer - career_moves.cpp place_front_end_layer; a career's
// front_end_layer still wins in its own front-end level) lending those statements none: its level's lights light him,
// as its game's did (none of the careers' games set its skater's lights in its front end - career_front_end.ts
// skaterLights).
export const FRONT_END_LEVEL_LAYER = "ported_career_front_end_level_layer";
const FRONT_END_LEVEL_NONE = "ported_career_front_end_level_none";
export const FRONT_END_LEVEL_SCRIPTS =
    `${FRONT_END_LEVEL_LAYER} = {\n` +
    [FRONT_END_HOOKS.levelLights, FRONT_END_HOOKS.skaterLights, FRONT_END_HOOKS.selectLights]
        .map((hook) => `    ${hook}=${FRONT_END_LEVEL_NONE}\n`)
        .join("") +
    `}\nscript ${FRONT_END_LEVEL_NONE} {\n}\n`;
export function withFrontEndMenus(text: string, loads: ReadonlySet<string>): string {
    if (!loads.size) return text;
    const block = (at: number): [number, number] => [at, text.indexOf("\n}", at)];
    const menuAt = text.search(/^level_Mainmenu = \{/im);
    if (menuAt < 0) exitWith("Levels.qb: level_Mainmenu not found");
    const [, menuEnd] = block(menuAt);
    const menuList = /\bmore_level_qbs=\[([^\]]*)\]/.exec(text.slice(menuAt, menuEnd));
    if (menuList === null) exitWith("Levels.qb: level_Mainmenu has no more_level_qbs");
    const files = [...menuList[1]!.matchAll(/"[^"]*"/g)].map((m) => m[0]);
    for (const load of [...loads].sort()) {
        const at = text.search(new RegExp(`^\\w+ = \\{\\n(?:    .*\\n)*?    load_script=${load}\\b`, "im"));
        if (at < 0) exitWith(`Levels.qb: no level structure with load_script=${load}`);
        const [start, end] = block(at);
        const struct = text.slice(start, end);
        const own = /\bmore_level_qbs=\[([^\]]*)\]/.exec(struct);
        const have = own === null ? [] : [...own[1]!.matchAll(/"[^"]*"/g)].map((m) => m[0]);
        const list = `more_level_qbs=[\n${[...have, ...files.filter((f) => !have.includes(f))].map((f) => `        ${f} `).join("\n")}\n    ]`;
        const edited =
            own === null
                ? `${struct}\n    ${list} `
                : struct.slice(0, own.index) + list + struct.slice(own.index + own[0].length);
        // (round T1NJPEDS) its own layer, unless it names one (FRONT_END_LEVEL_LAYER)
        const layered = /\bfront_end_layer=/.test(edited)
            ? edited
            : `${edited}\n    front_end_layer=${FRONT_END_LEVEL_LAYER} `;
        text = text.slice(0, start) + layered + text.slice(end);
    }
    return text;
}

// (round GLOBALSFX3) ported_career_level_qb's call: each career's loader of its game's start-up sounds its scripts play.
function careerSoundsScript(careers: readonly Career[]): string {
    const loads = careers.flatMap((c) => {
        const loader = careerTricks.get(c)?.soundLoader;
        return loader === undefined ? [] : [`    if PortedCareer_Active career=${c.id} {\n        ${loader}\n    }\n`];
    });
    return `script ported_career_load_sounds {\n${loads.join("")}}\n`;
}

// (round CAREERANIMS) Each career's tricks' clips (career_anims.ts) - built once, by writeCareerAnims or for Levels.qb.
const careerAnims = new WeakMap<Career, BuiltAnims>();
function builtAnims(career: Career): BuiltAnims | undefined {
    const set = careerTricks.get(career);
    if (set?.anims === undefined || !set.anims.rows.length) return undefined;
    let built = careerAnims.get(career);
    if (built === undefined) {
        built = buildAnims(career.id, set.anims.rows, set.anims.rig);
        careerAnims.set(career, built);
    }
    return built;
}
// (round T4SEL) The career's load script ends by loading its special items' sets (career_special_items.ts) - once, at
// the career's start, as its game loaded them at its own.
function careerAnimsScripts(careers: readonly Career[]): string {
    return careers
        .map((c) => {
            const built = builtAnims(c);
            // (round SRCDEFS: and its source layer's special items - career_definitions.ts)
            const items = [careerTricks.get(c)?.specialItems?.load, careerSourceDefs.get(c)?.specialItems?.load].filter(
                (x): x is string => !!x,
            );
            if (!items.length) return built?.script ?? "";
            if (built === undefined) exitWith(`career ${c.id}: special items, but no load script to load them from`);
            return items.reduce(
                (text, call) => withCallAtEnd(text, built.own?.script ?? loadScript(c.id), call),
                built.script,
            );
        })
        .join("");
}
// (round T3PARTICLES) Each career's engine particle textures (career_anims.ts engineParticleTextures), by addMoves.
const careerParticleTextures = new WeakMap<Career, Map<string, Buffer>>();
// The careers' tricks' clips into the overlay (anims\<ID>_Tricks\...) - and their engine particles' textures (images\
// <id>_particles\...). Returns report lines.
// (`place`: how each file made in memory is put there - overlay_build.ts, round OVERLAYADD)
export function writeCareerAnims(careers: readonly Career[], overlay: string, place: Place = writePlace): string[] {
    const report: string[] = [];
    for (const career of careers) {
        const textures = careerParticleTextures.get(career);
        if (textures !== undefined) {
            for (const [rel, bytes] of textures) place(path.join(overlay, ...rel.split("/")), bytes);
            report.push(
                `career ${career.id}: ${textures.size} engine particle textures (${[...textures.keys()].map((k) => path.basename(k, ".img.xbx")).join(" ")})`,
            );
        }
        // (round GLOBALSFX3) the start-up sounds its trick scripts play, as the game's own
        const soundsMade = careerSoundFiles.get(career);
        if (soundsMade !== undefined) {
            for (const [rel, bytes] of soundsMade.files) place(path.join(overlay, ...rel.split(/[\\/]/)), bytes);
            report.push(`career ${career.id}: ${soundsMade.files.size} sound files (its trick scripts' own)`);
        }
        // (round T4SEL) its special items' skeletons, models and animations
        const items = careerTricks.get(career)?.specialItems;
        if (items?.load)
            report.push(
                `career ${career.id}: its special items (${items.items.length}: ${items.items.join(" ")}) - ${items.port.write(overlay)}`,
            );
        if (items?.unconverted.length)
            report.push(`career ${career.id}: special items not converted: ${items.unconverted.join(" ")}`);
        const built = builtAnims(career);
        if (built === undefined) continue;
        report.push(
            `career ${career.id}: ${writeAnims(built, overlay, place)} trick animation files - ${built.report.join("; ")}`,
        );
        // (round T1ANIMS) on its own skeleton every name its set's animation keys reach has a clip (ownAnimsMissing)
        const named = careerTricks.get(career)?.counts.anims?.named;
        if (built.own !== undefined && named !== undefined) {
            // (a name neither its game's skater set nor THUG2's has: its game played nothing for it either -
            // career_anims.ts trickAnims `missing`)
            const missing = ownAnimsMissing(named, built.own);
            report.push(
                `career ${career.id}: the animations its skater layer names: ${named.length}, ` +
                    (missing.length
                        ? `${missing.length} in neither its game's skater set nor THUG2's: ${missing.join(" ")}`
                        : `all in its skater's set (${built.own.loaded.size} clips)`),
            );
        }
    }
    return report;
}

// (round CAREERHUD) The HUD profiles' scripts, once per profile.
function careersHudScripts(careers: readonly Career[]): string {
    const profiles = new Set(careers.map((c) => careerHud.get(c)).filter((p) => p !== undefined));
    return [...profiles].map(hudScripts).join("");
}

// One mode's rules (gamemode.qb's mode_<from>, the body as NeverScript writes it) as a ported career's: its name the
// ported mode's, is_career=0 (THUG2's story never runs), is_ported_career=1.
function portedRules(text: string, from: string, to: string): string {
    const found = new RegExp(`^mode_${from} = \\{ *\\n([\\s\\S]*?)\\n\\} *$`, "m").exec(text);
    if (!found) exitWith(`gamemode.qb: mode_${from} not found`);
    const body = found[1]!;
    const name = new RegExp(`^ *name=${from} *$`, "gm");
    const isCareer = /^( *)is_career=[01]( *)$/gm;
    if ((body.match(name) ?? []).length !== 1 || (body.match(isCareer) ?? []).length !== 1) {
        exitWith(`gamemode.qb: mode_${from}'s name / is_career not found once`);
    }
    const rules = body.replace(name, `    name=${to} `).replace(isCareer, "$1is_career=0$2\n$1is_ported_career=1$2");
    return `mode_${to} = {\n${rules}\n} \n`;
}

// The game modes (gamemode.qb): mode_info's entries and their rules - portedcareer (career mode's rules) and
// portedclassic (classic's: is_classic=1, the two-minute run - CAREER3's R3).
export function addToGameModes(text: string, careers: readonly Career[]): string {
    if (!careers.length) return text;
    // (lines as NeverScript writes them: a space after the last token, or none)
    const info = /^mode_info = \[ *\n/gm;
    const infos = [...text.matchAll(info)];
    if (infos.length !== 1) exitWith("gamemode.qb: mode_info not found once");
    const at = infos[0]!.index + infos[0]![0].length;
    const entry = (title: string, mode: string): string =>
        `    {name="${title}" \n        checksum=${mode} \n        definition="mode_${mode}" \n    } \n`;
    text =
        text.slice(0, at) +
        entry("Ported Career", CAREER_MODE) +
        entry("Ported Classic", CLASSIC_MODE) +
        text.slice(at);
    return beforeRegister(text, portedRules(text, "career", CAREER_MODE) + portedRules(text, "classic", CLASSIC_MODE));
}

// The pause menu's career items of a ported career (gamemenu_pause.qb, round C4GOALS): the ported career's mode has
// is_career=0 (THUG2's story never runs), so THUG2's own career items - its is_career block: retry, end the goal's run -
// never show there. A career whose source game has its own career items in its pause menu (THPS4's create_pause_menu:
// END CURRENT RUN in a competition, RETRY LAST GOAL, END CURRENT GOAL) makes them in its levels' career .qb as
// `ported_career_pause_items` (the THPS4 converter's thps4_pause.ts), called here before classic's pause options; a
// career with none (THPS3's: classic's rules, classic's items) defines no such script.
const PAUSE_CLASSIC_OPTIONS = /^( {4})if GameModeEquals is_classic \{ *\n {8}classic_mode_menu_add_pause_options *\n/gm;
export const PAUSE_ITEMS_SCRIPT = "ported_career_pause_items";
// (`required` false: a menu of a mod's - Anteara Mod's - without that call is left as it is)
export function addCareerPauseItems(text: string, required = true): string {
    const at = [...text.matchAll(PAUSE_CLASSIC_OPTIONS)];
    if (at.length !== 1 && !required) return text;
    if (at.length !== 1) exitWith("gamemenu_pause.qb: classic_mode_menu_add_pause_options' call not found once");
    const i = at[0]!.index;
    const hook =
        `    if GameModeEquals is_ported_career {\n        if ScriptExists ${PAUSE_ITEMS_SCRIPT} {\n` +
        `            ${PAUSE_ITEMS_SCRIPT}\n        }\n        ported_career_view_goals_item\n    }\n`;
    return beforeRegister(text.slice(0, i) + hook + text.slice(i), REPLAY_SCRIPTS);
}

// (round MUSICPAUSE) The pause menu's exit in a ported career resumes the music as the career's source game's did
// (GAMES_PAUSE_RESUMES_MUSIC: its entry's pause_resumes_music): after THUG2's own resume (exit_pause_menu: the music
// that was playing when the menu opened), ported_career_pause_exit_music resumes it whatever paused it before.
const EXIT_MUSIC_RESUME = /^( {4})if \(music_was_paused = 0\) \{ *\n {8}PauseMusic 0 *\n {4}\} *\n/gm;
export const PAUSE_EXIT_MUSIC_SCRIPT = `script ported_career_pause_exit_music {
    ported_career_active_index
    if ! GotParam index {
        return
    }
    if StructureContains structure=(ported_careers [<index>]) pause_resumes_music {
        PauseMusic 0
    }
}
`;
// (`required` false: a menu of a mod's - Anteara Mod's - without THUG2's resume is left as it is)
export function addCareerPauseExitMusic(text: string, required = true): string {
    const at = [...text.matchAll(EXIT_MUSIC_RESUME)];
    if (at.length !== 1 && !required) return text;
    if (at.length !== 1) exitWith("gamemenu_pause.qb: exit_pause_menu's music_was_paused resume not found once");
    const end = at[0]!.index + at[0]![0].length;
    const hook = "    if GameModeEquals is_ported_career {\n        ported_career_pause_exit_music\n    }\n";
    return beforeRegister(text.slice(0, end) + hook + text.slice(end), PAUSE_EXIT_MUSIC_SCRIPT);
}

// (round C4SPINE) The pause menu's VIEW GOALS in a career whose goal scripts carry a prefix (THPS4's create_pause_menu:
// VIEW GOALS after END CURRENT GOAL, in every career game - create_view_goals_menu, the level's goals with their
// states, "Jump to Goal (if unlocked)"): the list of the level's goals - the new front end draws it as the goals screen
// (the menu's id is view_goals_vmenu, its items' ids the goals': src/frontend story_goals_view). It is the one place to
// replay a goal (round C4REPLAY's REPLAY GOAL, a separate item, read as "replay the last goal" beside RETRY LAST GOAL:
// gone): the goal chosen becomes the career's last goal (PortedCareer_PickReplayGoal) and the career's own retry
// (THPS4's RetryCurrentGoal, as RETRY LAST GOAL) starts it, ending any active goal first. A locked or not found goal is
// not focusable, nor any in a competition or a network game (PortedCareer_CanReplayGoals) - the list still shows. A
// beaten goal replayed gives no reward again (the career's reward record). (round T1STORY) A story career's VIEW GOALS
// is its game's own chapter menu (THUG1's pause menu View Goals: create_chapter_menu - the entry's story.menu), the
// chapter's goals by stage; the new front end draws it (src/frontend story_chapter_view).
export const REPLAY_SCRIPTS = String.raw`script ported_career_view_goals_item {
    ported_career_active_index
    if ! GotParam index {
        return
    }
    if StructureContains structure=(ported_careers [<index>]) story {
        story = (ported_careers [<index>].story)
        if StructureContains structure=<story> menu {
            menu = (<story>.menu)
            menu_script = (<menu>.create)
            if ScriptExists <menu_script> {
                add_roundbar_menu_item text="VIEW GOALS" id=menu_view_goals pad_choose_script=ported_career_story_menu pad_choose_params={menu_script=<menu_script>}
            }
        }
        return
    }
    if ! StructureContains structure=(ported_careers [<index>]) script_prefix {
        return
    }
    prefix = (ported_careers [<index>].script_prefix)
    FormatText ChecksumName=retry_script "%pRetryCurrentGoal" p=<prefix>
    if ScriptExists <retry_script> {
        add_roundbar_menu_item text="VIEW GOALS" id=menu_view_goals pad_choose_script=ported_career_view_goals_menu pad_choose_params={retry_script=<retry_script>}
    }
}
// (round T4GOALS2) One goal's item, its params read in a script of its own: GoalManager_GetGoalParams adds every
// parameter of the goal to the script's, and a goal's params can hold a name twice (THPS4's pro challenges: the
// generic view_goals_text "Gaps5 goal" under their own) - read in the list's loop, what one goal left (RemoveParameter
// takes one) became the next goals' text (Alcatraz's three minigames, which have none, listed as "Gaps5 goal").
// (round T4GOALS3) and only the goals THPS4's list had (PortedCareer_ViewGoalsLists: open tiers, the skater's own
// pro challenge, no net goals) - the goals screen counts what is listed.
script ported_career_view_goals_add {
    GoalManager_GetGoalParams Name=<replay_goal>
    if ! GotParam view_goals_text {
        return
    }
    if ! PortedCareer_ViewGoalsLists Name=<replay_goal> {
        return
    }
    if PortedCareer_CanReplayGoal Name=<replay_goal> {
        add_roundbar_menu_item text=<view_goals_text> id=<replay_goal> pad_choose_script=ported_career_view_goals_choose pad_choose_params={replay_goal=<replay_goal> retry_script=<retry_script>}
    } else {
        add_roundbar_menu_item text=<view_goals_text> id=<replay_goal> not_focusable
    }
    return replay_added=1
}
script ported_career_view_goals_menu {
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    make_new_roundbar_menu title="View Goals" pos=(130.0, 100.0) spacing=6 pad_back_script=generic_menu_pad_back pad_back_params={callback=create_pause_menu} vmenu_id=view_goals_vmenu
    pause_menu_gradient
    GoalManager_HideGoalPoints
    GoalManager_HidePoints
    unhide_root_window
    GoalManager_GetGoalList
    GetArraySize <GoalList>
    replay_count = <array_size>
    replay_at = 0
    replay_shown = 0
    if (<replay_count> > 0) {
        while {
            ported_career_view_goals_add replay_goal=((<GoalList> [<replay_at>]).goalId) retry_script=<retry_script>
            if GotParam replay_added {
                replay_shown = (<replay_shown> + 1)
                RemoveParameter replay_added
            }
            replay_at = (<replay_at> + 1)
        } repeat <replay_count>
    }
    if (<replay_shown> = 0) {
        add_roundbar_menu_item text="NO GOALS" not_focusable
    }
    roundbar_menu_finish
}
script ported_career_story_menu {
    printf "ported career story: the chapter menu"
    <menu_script>
}
script ported_career_view_goals_choose {
    if PortedCareer_PickReplayGoal Name=<replay_goal> {
        menu_select menu_select_script=<retry_script> stop_streams
    }
}
`;

// Classic's end of run (classic_mode_menu.qb): CheckClassicAdvancementStatus writes THUG2's classic progress (its global
// flags GAME_CLASSIC_UNLOCKED_* / GAME_COMPLETED_CLASSIC_*, UnlockOldTHPSLevel) - nothing of a ported career goes
// there: it returns at once in a ported career (portedclassic has is_classic too).
const CLASSIC_ANCHOR = "script CheckClassicAdvancementStatus {\n";
const HIGH_SCORES_ANCHOR = "script classic_mode_do_high_scores {\n";
const HIGH_SCORES_GATE =
    "    if GameModeEquals is_ported_career {\n        ported_career_end_run_stats\n        return\n    }\n";
// (the career saved as the run's end closes: its stats just spent on the stats screen)
const END_RUN_SAVE_ANCHOR = "script gamemode_end_run_maybe_save {\n";
const END_RUN_SAVE = "    if GameModeEquals is_ported_career {\n        PortedCareer_Save\n    }\n";
// The end-of-run menu's EDIT STATS (round C3MENU): THPS3's end-of-run menu has "Edit stats" (game.qb
// Refresh_EndofRunMenu: the stats menu, every run's end), where a stat is raised with a point and lowered for one back
// (ApplyStatChange, THPS3.exe 0x004BCF10) - points are moved between runs. Classic's end of run is the pause menu with
// no exit (no_exit_pause_menu), whose pause options get it: ported_career_stats_item adds it there for a career with
// stats of its own, opening classic's stats screen (create_classic_stats_menu: raise with a point, lower for one back)
// with end_run - its Done / Back go on as the run's end does (gamemode_end_run_maybe_save: the career saved, this menu
// again). Mid-run THPS3's pause menu (RefreshGameMenu) has no stats; classic's YOUR OPTIONS > VIEW STATS stays as
// THUG2 has it.
const PAUSE_OPTIONS_END =
    /^( *)add_roundbar_menu_item text="VIEW GOALS" id=menu_classic_goals_list pad_choose_script=classic_mode_view_goals *\n/gm;
const PAUSE_STATS_ITEM = (indent: string): string =>
    `${indent}if GameModeEquals is_ported_career {\n${indent}    ported_career_stats_item\n${indent}}\n`;
// END RUN in a competition heat (round C3ENDRUN): classic's END RUN expires the timed run, which ends the whole run at
// once - the heat unjudged. THPS3's (game.qb do_backend_end_run -> EndRun; its game flow, after the run: "if
// IsCompetition ... EndCompetitionRun, the judges, the standings, the next heat") ends the heat and judges it on the score
// so far. So in a competition the pause menu's END RUN expires the competition goal - what the clock's end does
// (goal_comp_expire: the judging, the standings, the next heat or the final results) - and the timed run is left alone.
const CHOOSE_END_RUN_ANCHOR = "script classic_mode_choose_end_run {\n";
// (round T3COMP) The run's end announces the levels the run opened (ported_career_show_unlocks - THPS3's EndGame runs
// EndRun_CheckForLevelsOpen after the goals' cameras, before its end-of-run menu): classic's end-of-run goals screen
// (classic_mode_view_goals end_run, after the goals' cameras) runs it first. (round CAREERUI: after the run's records are
// kept in the level's - PortedCareer_RecordRun, as THPS3's EndGame's UpdateRecords - its level screen's records)
const VIEW_GOALS_ANCHOR = "script classic_mode_view_goals {\n";
// (round REACH-T3GOALS: a level with its own end-of-run script - THPS3's EndRunScript, whose EndGame runs
// EndRun_CheckForLevelsOpen and Goal_UnlockingSecrets itself - announces and gives nothing more here)
const VIEW_GOALS_UNLOCKS =
    "    if GotParam end_run {\n        if GameModeEquals is_ported_career {\n            PortedCareer_RecordRun\n" +
    "            if (ported_career_level_end_run = none) {\n                ported_career_show_unlocks\n" +
    "                ported_career_give_secrets\n            }\n        }\n    }\n";
const CHOOSE_END_RUN_GATE =
    "    if GameModeEquals is_ported_career {\n        if GoalManager_IsInCompetition {\n" +
    "            ported_career_comp_end_heat goal_id=<goal_id>\n            return\n        }\n    }\n";
const RETRY_ANCHOR = /^ {4}change ParseNodeArrayIgnoreGaps=1 *\n {4}retry *\n/gm;
const RETRY_HOOK = "    if GameModeEquals is_ported_career {\n        ported_career_retry\n    }\n";
// The classic intro (PlayClassicIntroCameras - the run's start, its end, the pause menu's goal cameras) shows each goal
// for its timer or until its camera ends. A goal's panel is made by a spawned script (display_classic_goal_intro_panel)
// in classic_intro_root on a later frame, and the container goes when the list ends. For a goal with no intro camera
// (THPS3's: no view_goals_cameras - CAREER3d's R9) the "camera" had ended at once, so the whole list went by in one
// frame, the container died before its panels were made, and their parentless panels' Die faulted
// (UiWidget::invoke_method_by_name 0x004A89B0 reads the parent). THUG2's own classic goals all have a camera (each
// level's first classic goal has one and the rest inherit it - classic_mode_process_intro_cameras), so for them the
// rule below changes nothing: a camera's end counts only for a goal that has one; one without shows for its timer.
const INTRO_CAMERA_END = /^( {20})if SkaterCamAnimFinished \{ *\n {24}break *\n {20}\} *\n/gm;
const introCameraEnd = (indent: string): string =>
    `${indent}if StructureContains structure=(<GoalList> [<index>]) view_goals_cameras {\n` +
    `${indent}    if SkaterCamAnimFinished {\n${indent}        break\n${indent}    }\n${indent}}\n`;
// How long the intro shows a goal (classic_mode_process_intro_cameras: every goal's `timer` 180 frames): a goal's own
// `view_goals_frames` when it has one - a ported career's converter gives THPS3's (its GameStart shows the score goals
// and S-K-A-T-E 120 frames each, under one fly-over camera that runs on across them; with THUG2's 180 the camera ended
// in the third and the fourth started it again - round SUBHOUSES). THUG2's own goals have none: theirs as before.
const INTRO_GOAL_PARAMS = /^( +)GoalManager_GetGoalParams name=\(\(<GoalList> \[<index>\]\)\.goalId\) *\n/gm;
const INTRO_TIMER = /^( +)timer = 180 *\n/gm;
const PROCESS_INTRO_ANCHOR = "script classic_mode_process_intro_cameras ";
// (round REACH-T3GOALS, port decision D-146) A ported career's level with its own run (its entry's run_script - THPS3's)
// runs it in place of classic's intro and end-of-run goal cameras: at the run's start (classic_mode_play_intro_cams, after
// the goals are activated) ported_career_own_run_start - the goals paused, its start_run_script when due, its
// run_script, then classic's done-with-intro (the goals unpaused: the clock runs) - spawned only when the start_run_script
// is due (it waits on its cameras), else at once (round TWINTH23: THPS3's GameFlow_StartRun runs its career block and
// ResetClock / UnpauseClock in the run's first frame; spawned, they ran a frame late, the clock with them); (round T3INTRO3) "due" is THPS3's
// ShouldRunIntroScript (THPS3.exe 0x00422AD0, the engine's - level_intro_script.h): its flag is set only by a level load
// that changes level (0x00438BA0) and ReinsertSkaters (0x00422880), so StartRunScript (its goal intro, GameStart's
// cameras, the score goals) runs once per level load - THPS3's career asked it in GameFlow_Startup, which a retry runs
// again with the flag spent. Before, a global set at every load and after every run's end reran it each run. At the run's end
// (classic_mode_end_run: END RUN - classic_mode_choose_end_run expires the run's timed goal - and the clock running out
// alike) ported_career_own_end_run - the pause menu closed first when the run was ended from it, then (round T3CEND) the
// run ends through the game flow, as THPS3's End Run (do_backend_end_run: EndRun 0x004216F0) and its clock
// (ShouldEndRun 0x00422040 -> 0x00433D40: the time limit reached) ended it: EndRun, so the career's GameFlow_PlayRun /
// GameFlow_WaitEnd / GameFlow_End - THPS3's (career_resolution.ts careerFlowHosts) - run its end: the level's
// once_on_exit (EndRunScript - EndGame's goals got), the credits, the run's records, its statistics, the stats screen for
// a stat point got, the save for a goal got, then the end-of-run list (career_pause.ts flowEndScripts). Before, the
// career ran its end_run_script itself, recorded the run and went to classic's high scores / stats / save path, and
// THUG2's GameFlow_End (the career's step then) did none of THPS3's.
const RUN_START_ANCHOR = /^( {4})change ParseNodeArrayIgnoreGaps=0 *\n/gm;
const RUN_START_GATE = (indent: string): string =>
    `${indent}if GameModeEquals is_ported_career {\n${indent}    if ! (ported_career_level_run = none) {\n` +
    `${indent}        change classic_mode_skip_intro=0\n${indent}        ported_career_own_run_start\n` +
    `${indent}        return\n${indent}    }\n${indent}}\n`;
const END_RUN_ANCHOR = "script classic_mode_end_run {\n";
const END_RUN_GATE =
    "    if GameModeEquals is_ported_career {\n        if ! (ported_career_level_end_run = none) {\n" +
    "            SpawnScript ported_career_own_end_run\n            return\n        }\n    }\n";
export function addToClassicMenu(text: string, careers: readonly Career[]): string {
    if (!careers.length) return text;
    if (countOf(text, CLASSIC_ANCHOR) !== 1)
        exitWith("classic_mode_menu.qb: CheckClassicAdvancementStatus not found once");
    const gate = "    if GameModeEquals is_ported_career {\n        return\n    }\n";
    text = replaceFirst(text, CLASSIC_ANCHOR, CLASSIC_ANCHOR + gate);
    // (CAREER3's R4b: THPS3 starts a competition level's competition again on every run - StartRunScript ->
    // CompIntroSequence -; classic's retry deactivates every goal and restarts the run without reloading the level, so
    // a ported career's start goal is activated again after it)
    // (and the end of a run writes nothing of THUG2's: classic_mode_do_high_scores' UpdateRecords puts the run's scores
    // into THUG2's records - highscores::game_records, saved with THUG2's options (save_contents.cpp
    // write_global_info); a ported career's run skips them. Its stats screen (classic_mode_do_end_run_stats: when
    // there are stat points to spend) runs for a career with its own stats - the engine has put them on the skater in
    // place of THUG2's classic stats (round C3STATS); a career without them goes straight to the end-run menu, so
    // THUG2's stat points are never spent in it)
    if (countOf(text, HIGH_SCORES_ANCHOR) !== 1)
        exitWith("classic_mode_menu.qb: classic_mode_do_high_scores not found once");
    text = replaceFirst(text, HIGH_SCORES_ANCHOR, HIGH_SCORES_ANCHOR + HIGH_SCORES_GATE);
    if (countOf(text, END_RUN_SAVE_ANCHOR) !== 1)
        exitWith("classic_mode_menu.qb: gamemode_end_run_maybe_save not found once");
    text = replaceFirst(text, END_RUN_SAVE_ANCHOR, END_RUN_SAVE_ANCHOR + END_RUN_SAVE);
    if (countOf(text, CHOOSE_END_RUN_ANCHOR) !== 1)
        exitWith("classic_mode_menu.qb: classic_mode_choose_end_run not found once");
    text = replaceFirst(text, CHOOSE_END_RUN_ANCHOR, CHOOSE_END_RUN_ANCHOR + CHOOSE_END_RUN_GATE);
    if (countOf(text, VIEW_GOALS_ANCHOR) !== 1)
        exitWith("classic_mode_menu.qb: classic_mode_view_goals not found once");
    text = replaceFirst(text, VIEW_GOALS_ANCHOR, VIEW_GOALS_ANCHOR + VIEW_GOALS_UNLOCKS);
    const retryAt = [...text.matchAll(RETRY_ANCHOR)];
    if (retryAt.length !== 1) exitWith("classic_mode_menu.qb: classic_mode_retry's retry not found once");
    text = text.slice(0, retryAt[0]!.index) + RETRY_HOOK + text.slice(retryAt[0]!.index);
    const goalsAt = [...text.matchAll(PAUSE_OPTIONS_END)];
    if (goalsAt.length !== 1)
        exitWith("classic_mode_menu.qb: classic_mode_menu_add_pause_options' VIEW GOALS not found once");
    const goalsEnd = goalsAt[0]!.index + goalsAt[0]![0].length;
    text = text.slice(0, goalsEnd) + PAUSE_STATS_ITEM(goalsAt[0]![1]!) + text.slice(goalsEnd);
    const cameraAt = [...text.matchAll(INTRO_CAMERA_END)];
    if (cameraAt.length !== 1)
        exitWith("classic_mode_menu.qb: PlayClassicIntroCameras' SkaterCamAnimFinished not found once");
    const at = cameraAt[0]!;
    text = text.slice(0, at.index) + introCameraEnd(at[1]!) + text.slice(at.index + at[0].length);
    const runAt = [...text.matchAll(RUN_START_ANCHOR)];
    if (runAt.length !== 1)
        exitWith("classic_mode_menu.qb: classic_mode_play_intro_cams' ParseNodeArrayIgnoreGaps=0 not found once");
    const runEnd = runAt[0]!.index + runAt[0]![0].length;
    text = text.slice(0, runEnd) + RUN_START_GATE(runAt[0]![1]!) + text.slice(runEnd);
    if (countOf(text, END_RUN_ANCHOR) !== 1) exitWith("classic_mode_menu.qb: classic_mode_end_run not found once");
    text = replaceFirst(text, END_RUN_ANCHOR, END_RUN_ANCHOR + END_RUN_GATE);
    return addIntroFrames(addIntroScripts(text));
}

// The scripts a ported career's goals run around their intro / end-of-run cameras (round THPS3GOALS: THPS3's GameStart
// and EndGame run its goal parameters' Goal_Start_Script, Goal_Scripted<n>_Start_Script... there - they set the level up
// for the camera; the converter puts them on the goals, thps3_career.ts GOAL_SCRIPTS): a goal's `view_goals_scripts`
// (the run's start) or `view_goals_complete_scripts` (its end - classic_mode_end_run's show_beaten=1), each
// {listed_start listed_end always_start always_end}. classic_mode_process_intro_cameras puts the phase's on the goal's
// entry (goal_scripts); PlayClassicIntroCameras runs always_start as it comes to the goal, listed_start once the goal's
// camera has started, listed_end when the goal has been shown, always_end after it - the listed ones only for a goal it
// shows. The pause menu's VIEW GOAL CAMERAS (classic_mode_view_goal_cameras, mid-run) runs none. A goal without them -
// THUG2's own classic goals - runs nothing.
const INTRO_SCRIPT_HELPER = `script ported_career_intro_script {
    if (<slot> = listed_start) {
        if GotParam listed_start {
            <listed_start>
        }
    }
    if (<slot> = listed_end) {
        if GotParam listed_end {
            <listed_end>
        }
    }
    if (<slot> = always_start) {
        if GotParam always_start {
            <always_start>
        }
    }
    if (<slot> = always_end) {
        if GotParam always_end {
            <always_end>
        }
    }
}
`;
const VIEW_CAMERAS_HEAD = "script classic_mode_view_goal_cameras {\n";
const VIEW_CAMERAS_PROCESS = /^( +)classic_mode_process_intro_cameras *\n/gm;
const INTRO_STYLE = /^( +)style = classic_goal_intro_style *\n/gm;
const INTRO_ELEMENT_TIMER = /^( +)timer=<timer> *\n/gm;
const INTRO_SHOW = /^( +)if \(\(\(<GoalList> \[<index>\]\)\.show\) = 1\) \{ *\n/gm;
const INTRO_PANEL = /^( +)spawnscript display_classic_goal_intro_panel /gm;
const INTRO_NEXT = /^( +)<index> = \(<index> \+ 1\) *\n/gm;
const PLAY_INTRO_HEAD = "script PlayClassicIntroCameras {\n";
const introScript = (indent: string, slot: string): string =>
    `${indent}ported_career_intro_script slot=${slot} {((<GoalList> [<index>]).goal_scripts)}\n`;

// `script <name> ...` up to the next script: [start, end] in text (exactly one).
function scriptSpan(text: string, head: string, what: string): [number, number] {
    const start = text.indexOf(head);
    if (start < 0 || text.indexOf(head, start + 1) >= 0) exitWith(`classic_mode_menu.qb: ${what} not found once`);
    const end = text.indexOf("\nscript ", start + 1);
    return [start, end < 0 ? text.length : end + 1];
}

// Each match of `rx` in text[span] (exactly one): the edit's result.
function editOnce(
    text: string,
    [start, end]: [number, number],
    rx: RegExp,
    what: string,
    edit: (m: RegExpExecArray) => string,
): string {
    const body = text.slice(start, end);
    const at = [...body.matchAll(rx)];
    if (at.length !== 1) exitWith(`classic_mode_menu.qb: ${what} not found once`);
    const m = at[0]! as RegExpExecArray;
    return (
        text.slice(0, start) + body.slice(0, m.index) + edit(m) + body.slice(m.index + m[0].length) + text.slice(end)
    );
}

function addIntroScripts(text: string): string {
    // (the pause menu's goal cameras: none)
    text = editOnce(
        text,
        scriptSpan(text, VIEW_CAMERAS_HEAD, "classic_mode_view_goal_cameras"),
        VIEW_CAMERAS_PROCESS,
        "classic_mode_view_goal_cameras' classic_mode_process_intro_cameras",
        (m) => `${m[1]!}classic_mode_process_intro_cameras no_goal_scripts\n`,
    );
    // (each goal's entry: its scripts of the phase)
    text = editOnce(
        text,
        scriptSpan(text, PROCESS_INTRO_ANCHOR, "classic_mode_process_intro_cameras"),
        INTRO_GOAL_PARAMS,
        "classic_mode_process_intro_cameras' goal parameters",
        (m) =>
            `${m[1]!}RemoveParameter view_goals_scripts\n${m[1]!}RemoveParameter view_goals_complete_scripts\n${m[0]}`,
    );
    text = editOnce(
        text,
        scriptSpan(text, PROCESS_INTRO_ANCHOR, "classic_mode_process_intro_cameras"),
        INTRO_STYLE,
        "classic_mode_process_intro_cameras' style",
        (m) => {
            const i = m[1]!;
            return (
                `${i}goal_scripts = {}\n${i}if ! GotParam no_goal_scripts {\n${i}    if (<show_beaten> = 1) {\n` +
                `${i}        if GotParam view_goals_complete_scripts {\n${i}            goal_scripts = <view_goals_complete_scripts>\n${i}        }\n` +
                `${i}    } else {\n${i}        if GotParam view_goals_scripts {\n${i}            goal_scripts = <view_goals_scripts>\n${i}        }\n` +
                `${i}    }\n${i}}\n${m[0]}`
            );
        },
    );
    text = editOnce(
        text,
        scriptSpan(text, PROCESS_INTRO_ANCHOR, "classic_mode_process_intro_cameras"),
        INTRO_ELEMENT_TIMER,
        "classic_mode_process_intro_cameras' timer=<timer>",
        (m) => `${m[0]}${m[1]!}goal_scripts=<goal_scripts>\n`,
    );
    // (the intro: run them)
    const play = (): [number, number] => scriptSpan(text, PLAY_INTRO_HEAD, "PlayClassicIntroCameras");
    text = editOnce(
        text,
        play(),
        INTRO_SHOW,
        "PlayClassicIntroCameras' show",
        (m) => introScript(m[1]!, "always_start") + m[0],
    );
    text = editOnce(
        text,
        play(),
        INTRO_PANEL,
        "PlayClassicIntroCameras' display_classic_goal_intro_panel",
        (m) => introScript(m[1]!, "listed_start") + m[0],
    );
    text = editOnce(text, play(), INTRO_NEXT, "PlayClassicIntroCameras' next goal", (m) => {
        const i = m[1]!;
        return `${i}if (<skip_me> = 0) {\n${introScript(`${i}    `, "listed_end")}${i}}\n${introScript(i, "always_end")}${m[0]}`;
    });
    const [start] = play();
    return text.slice(0, start) + INTRO_SCRIPT_HELPER + text.slice(start);
}

// INTRO_GOAL_PARAMS / INTRO_TIMER in classic_mode_process_intro_cameras: the parameter cleared before each goal's are
// read (the loop's goals share the script's parameters), the timer the goal's own when it has one.
function addIntroFrames(text: string): string {
    const start = text.indexOf(PROCESS_INTRO_ANCHOR);
    if (start < 0 || text.indexOf(PROCESS_INTRO_ANCHOR, start + 1) >= 0)
        exitWith("classic_mode_menu.qb: classic_mode_process_intro_cameras not found once");
    const end = text.indexOf("\nscript ", start + 1);
    let body = text.slice(start, end < 0 ? text.length : end);
    const params = [...body.matchAll(INTRO_GOAL_PARAMS)];
    const timer = [...body.matchAll(INTRO_TIMER)];
    if (params.length !== 1 || timer.length !== 1)
        exitWith("classic_mode_menu.qb: classic_mode_process_intro_cameras' goal parameters / timer not found once");
    const t = timer[0]!;
    const ti = t[1]!;
    body =
        body.slice(0, t.index + t[0].length) +
        `${ti}if GotParam view_goals_frames {\n${ti}    timer = <view_goals_frames>\n${ti}}\n` +
        body.slice(t.index + t[0].length);
    const g = params[0]!;
    body = `${body.slice(0, g.index)}${g[1]!}RemoveParameter view_goals_frames\n${body.slice(g.index)}`;
    return text.slice(0, start) + body + (end < 0 ? "" : text.slice(end));
}

// Classic's run ends in the timed score run goal's expiry (goal_timed_score_run.qb goal_timed_score_run_expire - the
// two-minute clock's end, or the pause menu's END RUN: classic_mode_choose_end_run expires that goal), which picks what
// follows by the game mode's NAME: `GetGameMode` then `switch <GameMode> case classic { classic_mode_end_run }`. A ported
// classic career's mode is named portedclassic (classic's rules plus is_ported_career - addToGameModes), so the switch
// matched nothing: the goal was only deactivated - the clock gone or stopped, END RUN doing nothing, the run never
// ending (round C3RUN). The ported classic mode ends its run as classic does.
const TIMED_RUN_CLASSIC_CASE = /^( +)case classic \{ *\n +classic_mode_end_run *\n +\} *\n/gm;
export function addToTimedScoreRun(text: string, careers: readonly Career[]): string {
    if (!careers.length) return text;
    const at = [...text.matchAll(TIMED_RUN_CLASSIC_CASE)];
    if (at.length !== 1) exitWith("goal_timed_score_run.qb: goal_timed_score_run_expire's case classic not found once");
    const indent = at[0]![1]!;
    const ported = `${indent}case ${CLASSIC_MODE} {\n${indent}    classic_mode_end_run\n${indent}}\n`;
    return text.slice(0, at[0]!.index) + ported + text.slice(at[0]!.index);
}

// A competition's end (goal_competition.qb goal_comp_show_results - after the third heat's standings): THUG2's own is a
// speech box per medal with nothing to go on from (its pad_choose_script nullscript - goal_comp_expire2 then waits for an
// event nothing fires), the goal lost without a medal; in a ported career the final results and the run's end are the
// career's (ported_career_comp_results - round C3COMP).
const COMP_RESULTS_HEAD = /^script goal_comp_show_results \{ *\n/gm;
const COMP_RESULTS_GATE = `    if GameModeEquals is_ported_career {
        ported_career_comp_results goal_id=<goal_id>
        return
    }
`;
// A heat's judges' screen (round C4COMP): THUG2's script keeps two stages - the speech box's first press skips the scores'
// animation (goal_comp_skip_scores), then the standings' script locks the input for 1.5 s and only then does the box
// continue (goal_comp_continue) - while the new front end draws the judges and the standings at once with "A CONTINUE":
// a press in the first ~2 s did nothing, one in the second stage started the lock, and a heat took a few presses. Now the
// box continues on its first press, the input locked for one second from the screen's appearance (the skater's last
// trick may still be on the button) and not again. The standings' sound is the one THPS4 plays there (hitbody03, not the
// bail slap that sounds like a punch) and the judges' scores get THPS4's AnimateIn.
const COMP_SCORES_BOX =
    /^( *)(create_speech_box text="[^"\n]*" pos=\(320\.0, 400\.0\)) pad_choose_script=goal_comp_skip_scores pad_choose_params=\{scores=<scores>\} *\n/gm;
const COMP_STANDINGS_LOCK = /^ *SpawnScript TemporarilyDisableInput params=\{time=1500\} *\n/gm;
const COMP_STANDINGS_SOUND = /^( *)PlaySound BailSlap01 *\n/gm;
const COMP_SCORES_ANIMATE = /^(script goal_comp_animate_scores \{ *\n)/gm;
function replaceOnceOf(text: string, pattern: RegExp, replacement: string, what: string): string {
    const at = [...text.matchAll(pattern)];
    if (at.length !== 1) exitWith(`goal_competition.qb: ${what} not found once`);
    return text.replace(pattern, replacement);
}
export function addToCompetition(text: string, careers: readonly Career[]): string {
    if (!careers.length) return text;
    const at = [...text.matchAll(COMP_RESULTS_HEAD)];
    if (at.length !== 1) exitWith("goal_competition.qb: goal_comp_show_results not found once");
    const end = at[0]!.index + at[0]![0].length;
    text = addCompetitionEnd(text.slice(0, end) + COMP_RESULTS_GATE + text.slice(end));
    text = replaceOnceOf(
        text,
        COMP_SCORES_BOX,
        "$1SpawnScript TemporarilyDisableInput params={time=1000}\n$1$2 pad_choose_script=goal_comp_continue\n",
        "the judges' speech box",
    );
    text = replaceOnceOf(text, COMP_STANDINGS_LOCK, "", "the standings' input lock");
    // (round COMPS: a competition's own sequences, where its goal has them - comp_steps.ts)
    text = compSteps.addCompSteps(text);
    text = replaceOnceOf(text, COMP_STANDINGS_SOUND, "$1PlaySound hitbody03\n", "the standings' sound");
    return replaceOnceOf(text, COMP_SCORES_ANIMATE, "$1    PlaySound AnimateIn\n", "goal_comp_animate_scores");
}

// The HUD's goal points (panelstuff.qb update_goal_points_display - THUG2's roundbar under the score, made for its story
// career: "<active> / <total> GOAL PTS.", every Show / Hide / Kill of the HUD already calls it) for a career with money
// (rounds C4CASH, C4PROPTS, C4POLISH - THPS4's HUD shows its goal points and its cash): the call goes to
// ported_career_goal_points_panel, THPS4's own panel (below), and returns - THUG2's bar is never made for it.
// PortedCareer_GetCash is true only for such a career; THUG2's own modes and the careers without money return as before.
const GOAL_POINTS_HEAD =
    /^script update_goal_points_display \{ *\n( {4})if ! GameModeEquals is_career \{ *\n {8}return *\n {4}\} *\n/gm;
const GOAL_POINTS_HEAD_PORTED = `script update_goal_points_display {
    if ! GameModeEquals is_career {
        if PortedCareer_GetCash {
            ported_career_goal_points_panel <...>
        }
        return
    }
`;
// (round CAREERHUD) Each THUG2 HUD script a career's HUD profile has its own of starts by handing over to it while that
// career runs: PortedCareer_HudScript gives the active career's script for it (its entry's hud.scripts), if any.
// THUG2's own modes and the careers without a profile run THUG2's as before.
const hudHead = (script: string): string => `script ${script} {
    if PortedCareer_HudScript name=${script} {
        <hud_script> <...>
        return
    }
`;
export function panelStuffChanged(careers: readonly Career[]): boolean {
    return careers.some((c) => c.cash !== undefined || careerHud.has(c));
}
// The HUD scripts of the careers' profiles that live in `file` (PANEL_STUFF_QB, GAP_MENU_QB).
const hudScriptsIn = (careers: readonly Career[], file: string): string[] =>
    [...new Set(careers.flatMap((c) => [...(careerHud.get(c)?.scripts.keys() ?? [])]))]
        .filter((s) => hudScriptFile(s) === file)
        .sort();
// Each of those scripts in the file's text with the head that hands it over (hudHead).
function addHudHeads(text: string, careers: readonly Career[], file: string): string {
    const name = file.split("\\").pop()!;
    for (const script of hudScriptsIn(careers, file)) {
        const head = new RegExp(`^script ${script} \\{ *\\n`, "gm");
        if ([...text.matchAll(head)].length !== 1) exitWith(`${name}: script ${script} not found once`);
        text = text.replace(head, () => hudHead(script));
    }
    return text;
}
// (round T3SHOP) The HUD stays hidden in a career's front end (ported_career_front_end_up): its game's front end showed
// none. THUG2 shows it as a skater is made (the engine's show_panel_stuff) and after a screen (show_all_hud_items' score
// and goal points - under the panel's container, which hides them with it).
const SHOW_PANEL_HEAD = /^script show_panel_stuff \{ *\n/gm;
const SHOW_PANEL_GATE = "    if (ported_career_front_end_up = 1) {\n        hide_panel_stuff\n        return\n    }\n";
export function addFrontEndHudGate(text: string): string {
    const show = [...text.matchAll(SHOW_PANEL_HEAD)];
    if (show.length !== 1) exitWith("panelstuff.qb: show_panel_stuff not found once");
    return text.replace(SHOW_PANEL_HEAD, (m) => m + SHOW_PANEL_GATE);
}
export function addToPanelStuff(text: string, careers: readonly Career[]): string {
    if (careers.some((c) => careerFrontEndOf.has(c))) text = addFrontEndHudGate(text);
    if (careers.some((c) => c.cash !== undefined)) {
        const head = [...text.matchAll(GOAL_POINTS_HEAD)];
        if (head.length !== 1) exitWith("panelstuff.qb: update_goal_points_display's head not found once");
        text = text.replace(GOAL_POINTS_HEAD, () => GOAL_POINTS_HEAD_PORTED);
    }
    return addHudHeads(text, careers, PANEL_STUFF_QB);
}
// (round FONT2) gap_menu.qb with the heads of the profiles' scripts in it (the first-gap message).
export const gapMenuChanged = (careers: readonly Career[]): boolean => hudScriptsIn(careers, GAP_MENU_QB).length > 0;
export const addToGapMenu = (text: string, careers: readonly Career[]): string =>
    addHudHeads(text, careers, GAP_MENU_QB);
// (round PHYS24) goal_utilities.qb with the heads of the profiles' scripts in it (THPS4's goal-points panel).
export const goalUtilitiesChanged = (careers: readonly Career[]): boolean =>
    hudScriptsIn(careers, GOAL_UTILITIES_QB).length > 0;
export const addToGoalUtilities = (text: string, careers: readonly Career[]): string =>
    addHudHeads(text, careers, GOAL_UTILITIES_QB);

// A ported career's level changes (gamemenu_levelselect.qb). THUG2's level select is never opened in a ported career:
// launch_level_select_menu - every way to it in a level, the pause menu's CHANGE LEVEL (the end of a classic run's
// too: classic's pause menu shows it then) and the end-run menu's CHANGE LEVELS - opens the career's own level list
// instead, its Back the menu it came from (as level_select_menu_exit: the end-run menu with end_run, else the pause
// menu). Before, a THPS3 run's end offered THUG2's classic level select, and its Barcelona loaded in the ported career
// (round C3FIX). level_select_change_level - every menu's level change, the career list's too (ported_career_play) -
// refuses a level outside the active career (ported_career_level_allowed): nothing in a ported career loads one.
const LEVEL_SELECT_ANCHOR = /^script launch_level_select_menu \{ *\n/gm;
const LEVEL_SELECT_GATE =
    "    if GameModeEquals is_ported_career {\n        ported_career_change_level_menu <...>\n        return\n    }\n";
const CHANGE_LEVEL_ANCHOR = /^script level_select_change_level \{ *\n/gm;
const CHANGE_LEVEL_GATE = `    if GameModeEquals is_ported_career {
        ported_career_level_allowed level=<level>
        if (<allowed> = 0) {
            printf "ported career: a level outside the career refused"
            return
        }
        RemoveParameter allowed
    }
`;
function afterHead(text: string, anchor: RegExp, added: string, what: string): string {
    const at = [...text.matchAll(anchor)];
    if (at.length !== 1) exitWith(`gamemenu_levelselect.qb: ${what} not found once`);
    const end = at[0]!.index + at[0]![0].length;
    return text.slice(0, end) + added + text.slice(end);
}
export function addToLevelSelect(text: string, careers: readonly Career[]): string {
    if (!careers.length) return text;
    text = afterHead(text, LEVEL_SELECT_ANCHOR, LEVEL_SELECT_GATE, "launch_level_select_menu");
    return afterHead(text, CHANGE_LEVEL_ANCHOR, CHANGE_LEVEL_GATE, "level_select_change_level");
}

// (round T1CAS) A new story's skater, made in the career's own Create-a-Skater (its cas_set - career_cas.ts): THUG1's new
// story had no skater select - its intro (edit_skater.qb play_first_cutscene: Intro_01.cut, exitScript
// launch_pre_cas_menu) opened its Create-a-Skater level with the custom skater (launch_cas: load_pro_skater name=custom)
// and its create options (CAS_BEDROOM_scripts.qb create_pre_cas_menu, in_cinematic_sequence 1: no Create New / Load
// Skater; Face Mapping only on the Xbox, Debug CAS only off the disc), whose Done went on into the story (show_intro_2:
// Intro_02.cut, then end_intro_2 - load_nj).
//   ported_career_story_cas       the entry - THUG1's launch_pre_cas_menu: the custom skater, its create options. The
//                                 story's start calls it (round T1CUT: as Intro_01's exitScript);
//   ported_career_story_cas_menu  the create options (THUG1's rows in the new front end's menu): EDIT CURRENT - the
//                                 career's Create-a-Skater (ported_career_cas_open: THUG2's screens with its game's
//                                 categories, parts and options), back here on its exit (ported_career_cas_close);
//                                 SAVE SKATER (its game's skater file - round T1SAVE) and DESIGN DECK (Create-A-Deck,
//                                 locked until its game's CAD_UNLOCKED: a new story never has it) shown, not chosen yet;
//                                 DONE;
//   ported_career_story_cas_done  the one hook point after it - THUG1's show_intro_2: the skater kept with the career
//                                 (PortedCareer_Save: its profile is the career's), then the story's first level
//                                 (round T1CUT replaces the level with Intro_02 -> load_nj).
const STORY_CAS_SCRIPTS = `script ported_career_story_cas {
    change ported_career_story_cas_open=1
    change ported_career_menu_open=1
    select_skater_get_current_skater_name
    if ! (<current_skater> = custom) {
        load_pro_skater profile=0 skater=0 name=custom
    }
    printf "ported career story: its Create-a-Skater"
    ported_career_story_cas_menu
}
script ported_career_story_cas_menu {
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    make_new_roundbar_menu title="CREATE OPTIONS" pos=(130.0, 100.0) spacing=6 pad_back_script=nullscript vmenu_id=newfe_ported_story_cas_vmenu
    add_roundbar_menu_item text="EDIT CURRENT" id=menu_newfe_story_cas_edit pad_choose_script=ported_career_cas_open
    add_roundbar_menu_item text="SAVE SKATER" id=menu_newfe_story_cas_save not_focusable
    add_roundbar_menu_item text="DESIGN DECK" id=menu_newfe_story_cas_deck not_focusable
    add_roundbar_menu_item text="DONE" id=menu_newfe_story_cas_done pad_choose_script=ported_career_story_cas_done
    roundbar_menu_finish build_pause_parts=0 data={child_id=menu_newfe_story_cas_edit}
    // (round T1BEDROOM: what the source's create options spawned - THUG1's set_cas_cam: its room's camera, the skater
    // posed beside the menu - each time they open, back from EDIT CURRENT too)
    ported_career_story_cas_spawns
}
script ported_career_story_cas_spawns {
    ported_career_active_index
    if ! GotParam index {
        return
    }
    if ! StructureContains structure=(ported_careers [<index>]) story {
        return
    }
    story = (ported_careers [<index>].story)
    if ! StructureContains structure=<story> new_story {
        return
    }
    if ! StructureContains structure=(<story>.new_story) cas_spawns {
        return
    }
    spawns = ((<story>.new_story).cas_spawns)
    GetArraySize <spawns>
    if (<array_size> = 0) {
        return
    }
    i = 0
    while {
        spawn = (<spawns> [<i>])
        if ScriptExists <spawn> {
            spawnscript <spawn>
        }
        i = (<i> + 1)
    } repeat <array_size>
}
script ported_career_story_cas_done {
    change ported_career_story_cas_open=0
    change ported_career_menu_open=0
    change ported_career_menu_start=0
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    PortedCareer_Save
    printf "ported career story: its skater made"
    // (round T1CUT2: a new story's sequence goes on after its Create-a-Skater - THUG1's show_intro_2; round T1PAUSE:
    // outside the sequence its other Done - THUG1's exit_cas, back to the level the pause menu left)
    ported_career_active_index
    if GotParam index {
        ported_career_story_cas_next career=(ported_careers [<index>].career)
        if GotParam next {
            if ScriptExists <next> {
                <next>
                return
            }
        }
    }
    ported_career_story_play
}
`;

// (round T1STORY) A story career's start (THUG1's: skateshop.qb's CONTINUE STORY - memcard.qb
// career_autoload_launch_current_level, the current chapter's level - and NEW STORY - create_career_difficulty_menu,
// set_career_difficulty, then the skater): the difficulty menu's rows the career's (its `difficulty`), TOO EASY's flags
// set by the career's flags, the level GoalManager_SetDifficultyLevel keeps by the game mode. The focus starts on the
// row of the goal manager's default level (1 - GoalManager_GetDifficultyLevel's without one set). The new front end draws
// the menu (newfe_ported_difficulty_vmenu) with each row's description.
const STORY_START_SCRIPTS = String.raw`script newfe_ported_career_story_start {
    if (<saved> = 1) {
        ported_career_story_play
        return
    }
    if StructureContains structure=(ported_careers [<index>]) difficulty {
        newfe_ported_career_difficulty_menu career=<career>
        return
    }
    newfe_ported_career_story_skater career=<career>
}
script newfe_ported_career_difficulty_menu {
    ported_career_index career=<career>
    difficulty = (ported_careers [<index>].difficulty)
    rows = (<difficulty>.rows)
    make_new_roundbar_menu title="DIFFICULTY" pos=(130.0, 100.0) spacing=6 pad_back_script=generic_menu_pad_back pad_back_params={callback=newfe_career_menu} vmenu_id=newfe_ported_difficulty_vmenu
    GetArraySize <rows>
    num_rows = <array_size>
    focus_id = none
    i = 0
    while {
        FormatText ChecksumName=item_id "menu_newfe_difficulty_%i" i=<i>
        row_text = (<rows> [<i>].text)
        row_dif = (<rows> [<i>].dif)
        add_roundbar_menu_item text=<row_text> id=<item_id> pad_choose_script=newfe_ported_career_set_difficulty pad_choose_params={career=<career> dif=<row_dif>}
        if (<row_dif> = 1) {
            focus_id = <item_id>
        }
        i = (<i> + 1)
    } repeat <num_rows>
    if (<focus_id> = none) {
        roundbar_menu_finish build_pause_parts=0
    } else {
        roundbar_menu_finish build_pause_parts=0 data={child_id=<focus_id>}
    }
}
script newfe_ported_career_set_difficulty {
    ported_career_index career=<career>
    difficulty = (ported_careers [<index>].difficulty)
    flags = (<difficulty>.too_easy_flags)
    GetArraySize <flags>
    num_flags = <array_size>
    if (<dif> = -1) {
        if (<num_flags> > 0) {
            i = 0
            while {
                flag = (<flags> [<i>])
                PortedCareer_SetFlag flag=<flag>
                i = (<i> + 1)
            } repeat <num_flags>
        }
        dif = 0
    } else {
        if (<num_flags> > 0) {
            i = 0
            while {
                flag = (<flags> [<i>])
                PortedCareer_UnSetFlag flag=<flag>
                i = (<i> + 1)
            } repeat <num_flags>
        }
    }
    printf "ported career story: difficulty %d" d=<dif>
    GoalManager_SetDifficultyLevel <dif>
    newfe_ported_career_story_skater career=<career>
}
script newfe_ported_career_story_skater {
    change ported_career_menu_open=1
    change ported_career_menu_start=1
    change ported_career_menu_career=<career>
    change ported_career_menu_back=newfe_career_menu
    change ported_career_menu_focus=none
    // (round T1CAS: a story whose game's Create-a-Skater is the career's - THUG1's - makes its skater there)
    ported_career_index career=<career>
    // (round T1CUT2: a story with its game's new-story start begins there - THUG1's cinematic sequence, whose
    // Create-a-Skater is the career's)
    if StructureContains structure=(ported_careers [<index>]) story {
        if StructureContains structure=(ported_careers [<index>].story) new_story {
            ported_career_new_story career=<career>
            return
        }
    }
    if StructureContains structure=(ported_careers [<index>]) cas_set {
        ported_career_story_cas
        return
    }
    change ported_career_menu_story=1
    launch_select_skater_menu
}
`;

const CAREER_START_SCRIPTS = String.raw`script newfe_ported_career_start_menu {
    ported_career_index career=<career>
    if ! GotParam index {
        newfe_career_menu
        return
    }
    PortedCareer_ShowMenu career=<career>
    make_new_roundbar_menu title=(ported_careers [<index>].title) pos=(130.0, 100.0) spacing=6 pad_back_script=generic_menu_pad_back pad_back_params={callback=newfe_career_menu} vmenu_id=newfe_ported_career_start_vmenu
    if PortedCareer_HasSave career=<career> {
        add_roundbar_menu_item text="RESUME CAREER" id=menu_newfe_resume_career pad_choose_script=newfe_ported_career_begin pad_choose_params={career=<career>}
        add_roundbar_menu_item text="NEW CAREER" id=menu_newfe_new_career pad_choose_script=newfe_ported_career_new_warning pad_choose_params={career=<career>}
    } else {
        add_roundbar_menu_item text="NEW CAREER" id=menu_newfe_new_career pad_choose_script=newfe_ported_career_begin pad_choose_params={career=<career>}
    }
    if PortedCareer_CanImportSave career=<career> {
        FormatText TextName=import_text "IMPORT %g SAVE" g=(ported_careers [<index>].import_game)
        add_roundbar_menu_item text=<import_text> id=menu_newfe_import_save pad_choose_script=newfe_ported_career_import_warning pad_choose_params={career=<career>}
    }
    if PortedCareer_HasSave career=<career> {
        roundbar_menu_finish build_pause_parts=0 data={child_id=menu_newfe_resume_career}
    } else {
        roundbar_menu_finish build_pause_parts=0 data={child_id=menu_newfe_new_career}
    }
}
script newfe_ported_career_new_warning {
    ported_career_index career=<career>
    FormatText TextName=dialog_title "Start New %m" m=(ported_careers [<index>].title)
    FormatText TextName=dialog_text "Warning !\\nAll progress in your current %m will be lost.\\nContinue ?" m=(ported_careers [<index>].title)
    FireEvent type=unfocus target=current_menu_anchor
    DoScreenElementMorph id=newfe_ported_career_start_vmenu alpha=0 time=0.1
    create_snazzy_dialog_box {
        title=<dialog_title>
        text=<dialog_text>
        text_dims=(400.0, 0.0)
        no_bg
        pad_back_script=newfe_ported_career_new_cancel
        buttons=[{font=small text="No" pad_choose_script=newfe_ported_career_new_cancel}
            {font=small text="Yes" pad_choose_script=newfe_ported_career_new pad_choose_params={career=<career>}}
        ]
    }
}
script newfe_ported_career_new_cancel {
    dialog_box_exit
    DoScreenElementMorph id=newfe_ported_career_start_vmenu alpha=1 time=0.1
    FireEvent type=focus target=current_menu_anchor
    SetScreenElementLock id=current_menu_anchor off
    create_helper_text generic_helper_text
}
script newfe_ported_career_new {
    dialog_box_exit
    printf "ported career: NEW CAREER - its progress removed"
    PortedCareer_Reset career=<career>
    newfe_ported_career_begin career=<career>
}
script newfe_ported_career_import_warning {
    if ! PortedCareer_HasSave career=<career> {
        newfe_ported_career_import career=<career>
        return
    }
    ported_career_index career=<career>
    FormatText TextName=dialog_title "Import %g Save" g=(ported_careers [<index>].import_game)
    FormatText TextName=dialog_text "Warning !\\nAll progress in your current %m will be replaced.\\nContinue ?" m=(ported_careers [<index>].title)
    FireEvent type=unfocus target=current_menu_anchor
    DoScreenElementMorph id=newfe_ported_career_start_vmenu alpha=0 time=0.1
    create_snazzy_dialog_box {
        title=<dialog_title>
        text=<dialog_text>
        text_dims=(400.0, 0.0)
        no_bg
        pad_back_script=newfe_ported_career_new_cancel
        buttons=[{font=small text="No" pad_choose_script=newfe_ported_career_new_cancel}
            {font=small text="Yes" pad_choose_script=newfe_ported_career_import pad_choose_params={career=<career> dialog}}
        ]
    }
}
script newfe_ported_career_import {
    if GotParam dialog {
        dialog_box_exit
    }
    if PortedCareer_ImportSave career=<career> {
        printf "ported career: its game's save imported"
        newfe_ported_career_begin career=<career>
        return
    }
    ported_career_index career=<career>
    FormatText TextName=dialog_text "Your %g save couldn't be loaded." g=(ported_careers [<index>].import_game)
    FireEvent type=unfocus target=current_menu_anchor
    DoScreenElementMorph id=newfe_ported_career_start_vmenu alpha=0 time=0.1
    create_snazzy_dialog_box {
        title="Import Failed"
        text=<dialog_text>
        text_dims=(400.0, 0.0)
        no_bg
        pad_back_script=newfe_ported_career_new_cancel
        buttons=[{font=small text="OK" pad_choose_script=newfe_ported_career_new_cancel}]
    }
}
`;

// The front end (the new front end's main menu scripts): the CAREER menu's items and opening a career (its level list
// is in Levels.qb - LEVEL_SCRIPTS). Opening a career (round CAREERRESET): with progress saved (PortedCareer_HasSave)
// its own menu first - RESUME CAREER (the career begun from its file) with the focus, above NEW CAREER (after THUG2's
// own warning before a new game, gamemode_overwrite_warning's dialog: "Start New <mode>"; its words say the career's
// progress, saved as it goes, is lost: the career's file removed - PortedCareer_Reset - and the career begun new) - the
// order the user asked for, 2026-12-17 (round VERTLAND): the saved career is one press away, and the item that removes
// it is never the one already chosen (roundbar_menu_finish's focus event with its child_id); none saved: the
// career begins. Back from that menu: the CAREER menu. (round SAVEIMPORT) A career whose source game's save is there
// (its save_import - PortedCareer_CanImportSave) gets the same menu, saved progress or not: NEW CAREER (a warning only
// over saved progress), IMPORT <game> SAVE (the save read into the career, made new for it - PortedCareer_ImportSave;
// a warning first over saved progress, a dialog back to the menu when the save can't be read), RESUME CAREER
// first with progress saved.
const MENU_SCRIPTS =
    `script change_gamemode_portedcareer {
    printf "********** CHANGING GAME MODE TO PORTED CAREER"
    EnableSun
    if GotParam mode {
        SetGameType <mode>
    } else {
        SetGameType portedcareer
    }
    SetCurrentGameType
}
script newfe_ported_career_open {
    if PortedCareer_HasSave career=<career> {
        newfe_ported_career_start_menu career=<career>
        return
    }
    if PortedCareer_CanImportSave career=<career> {
        newfe_ported_career_start_menu career=<career>
        return
    }
    newfe_ported_career_begin career=<career>
}
script newfe_ported_career_begin {
    saved = 0
    if PortedCareer_HasSave career=<career> {
        saved = 1
    }
    PortedCareer_Begin career=<career>
    ported_career_shop_skaters
    ported_career_index career=<career>
    // (round T1FLAGS2: a new career - nothing saved - starts with the flags its game set for every new game, its
    // start_flags: career_flags.ts startFlags)
    if GotParam index {
        if (<saved> = 0) {
            if StructureContains structure=(ported_careers [<index>]) start_flags {
                start_flags = (ported_careers [<index>].start_flags)
                GetArraySize <start_flags>
                i = 0
                while {
                    PortedCareer_SetFlag flag=(<start_flags> [<i>])
                    i = (<i> + 1)
                } repeat <array_size>
                printf "ported career: a new career - its game's start flags set (%d)" d=<array_size>
            }
        }
    }
    if GotParam index {
        change_gamemode_portedcareer mode=(ported_careers [<index>].mode)
        // (round T1STORY: a story career - THUG1's: CONTINUE STORY loads the story's level; a new story asks its
        // difficulty, then its skater, then loads the first chapter's level)
        if StructureContains structure=(ported_careers [<index>]) story {
            newfe_ported_career_story_start career=<career> index=<index> saved=<saved>
            return
        }
        if StructureContains structure=(ported_careers [<index>]) choose_skater {
            // (round CAREERUI2: the skater asked for at every start - choose_skater, career_menu.ts ASKS_SKATER - its
            // choice opens the career's list, its Back the menu the career was opened from)
            change ported_career_menu_open=1
            change ported_career_menu_start=1
            change ported_career_menu_career=<career>
            change ported_career_menu_back=newfe_career_menu
            change ported_career_menu_focus=none
            // (round CAREERFE: a career whose game's front end ran in a level of its own - front_end, THPS4's skate
            // shop, THPS3's - asks there, as its game did: THPS4's career options opened launch_select_skater_menu in
            // its skate shop (skateshop.qb create_career_options_menu), the skater standing at SS_SkaterChoosing.
            // Opened in THUG2's front end, that level is loaded first and the skater select opens over it -
            // ported_career_front_end_menu)
            if StructureContains structure=(ported_careers [<index>]) front_end {
                if LevelIs Load_MainMenu {
                    change ported_career_menu_open=0
                    change ported_career_after_quit=skater
                    ported_career_front_end_load career=<career> back=newfe_career_menu
                    return
                }
            }
            launch_select_skater_menu callback=ported_career_menu_reopen
            return
        }
    }
    newfe_ported_career_menu career=<career>
}
` +
    CAREER_START_SCRIPTS +
    STORY_START_SCRIPTS;

// The year each source game came out - a fact of the game: the CAREER menu lists the ported careers by it (after
// THUG2's own modes and the EXTRAS divider). A career may carry its own `released`.
export const GAME_RELEASE_YEAR: Readonly<Record<string, number>> = {
    THPS1: 1999,
    THPS2: 2000,
    THPS3: 2001,
    THPS4: 2002,
    THUG1: 2003,
    THUG2: 2004,
    THAW: 2006,
    THP8: 2007,
    THPG: 2008,
};

// (round T3CAS4) The ways back to THUG2's skate shop menu, sent to the career's list while a career row's screen is up
// (ported_career_menu_open - MENU_SCRIPTS' ported_career_menu_row): skateshop.qb's launch_ss_menu (the skater select's
// choice, Edit Tricks' exit in the front end) and mainmenu_cas.qb's edit_skater_menu_exit (Create-a-Skater's DONE / Back
// from its pages - the career's Create-a-Skater closed: ported_career_cas_close). The globals with skateshop.qb's.
export const SKATESHOP_QB = "scripts\\game\\menu\\skateshop.qb";
const LAUNCH_SS_ANCHOR = "script launch_ss_menu {\n";
const LAUNCH_SS_RETURN =
    "    if (ported_career_menu_open = 1) {\n        ported_career_menu_reopen\n        return\n    }\n";
// (round CAREERUI2) The skater select's Back while a career's screen opened it: the career's (ported_career_select_back)
// in place of the callback THUG2's skater select names by game mode (create_main_menu in a ported career's - which ended
// the career).
const SELECT_BACK_ANCHOR = "script select_skater_menu_back {\n";
const SELECT_BACK_RETURN =
    "    if (ported_career_menu_open = 1) {\n        callback = ported_career_select_back\n    }\n";
const MENU_GLOBALS =
    "ported_career_menu_open = 0\nported_career_menu_career = none\nported_career_menu_back = none\n" +
    "ported_career_menu_story = 0\nported_career_story_cas_open = 0\n" +
    "ported_career_after_quit = none\nported_career_after_quit_career = none\n" +
    "ported_career_menu_focus = none\nported_career_cas_stats_open = 0\nported_career_menu_start = 0\n" +
    "ported_career_front_end_pending = 0\nported_career_run_script = none\nported_career_run_params = {}\nported_career_front_end_up = 0\n" +
    // (round CAREERFE2) the screen the career's menu was left for (its way back: front_end_place from=) and the lane of
    // the career's list focused (0 none yet, 1 its levels, 2 its rows - ported_career_level_focus)
    "ported_career_front_end_from = {}\nported_career_front_end_lane = 0\n";
const CAS_EXIT_ANCHOR = "script edit_skater_menu_exit {\n";
// (round CAREERPLAY: to_secrets - a page the career's shop opened, its way back to the shop: THUG2's edit_skater_menu_exit
// went to its create_secrets_menu, THPS4's to its own - the career's is its shop)
const CAS_EXIT_RETURN =
    "    if (ported_career_menu_open = 1) {\n        if ! GotParam just_exit {\n            if GotParam to_secrets {\n" +
    "                ported_career_cas_leave\n                ported_career_shop\n            } else {\n" +
    "                ported_career_cas_close\n            }\n        }\n        return\n    }\n";

function insertAfterOnce(text: string, anchor: string, insert: string, file: string): string {
    const at = text.indexOf(anchor);
    if (at < 0 || text.indexOf(anchor, at + 1) >= 0) exitWith(`${file}: "${anchor.trim()}" not found once`);
    return text.slice(0, at + anchor.length) + insert + text.slice(at + anchor.length);
}
// (round T3CAS4) A ported career's locks are its own progress's: a roster skater's or a Create-a-Skater option's
// unlock_flag (THPS3's SKATER_UNLOCKED_MAUL...: its game's flag, by name - the career's flags keep its game's flags by
// their names, as its save import does) is the career's flag of that name while a career runs (PortedCareer_GetFlag),
// THUG2's global flag otherwise - the skater select's lock (select_skater_menu_add_hmenu_items) and an option's
// (mainmenu_cas.qb cas_item_is_visible). (round T3LOAD3) Neither is asked while THPS3's AllSkatersUnlocked global is set
// (THPS3.exe 0x0041FE30, 0x004B6720 - PortedCareer_AllSkatersUnlocked; nothing in THPS3 sets it, so it never is).
const SKATER_LOCK = "        if ! GetGlobalFlag flag=(<unlock_flag> + 0) {\n";
const SKATER_LOCK_CAREER =
    "        <locked> = 0\n        if PortedCareer_Active {\n            if ! PortedCareer_GetFlag flag=<unlock_flag> {\n" +
    "                if ! PortedCareer_AllSkatersUnlocked {\n                    <locked> = 1\n                }\n" +
    "            }\n        } else {\n            if ! GetGlobalFlag flag=(<unlock_flag> + 0) {\n" +
    "                <locked> = 1\n            }\n        }\n        if (<locked> = 1) {\n";
const OPTION_LOCK = "        if GetGlobalFlag flag=<unlock_flag> {\n";
const OPTION_LOCK_CAREER =
    "        <unlocked> = 0\n        if PortedCareer_Active {\n            if PortedCareer_GetFlag flag=<unlock_flag> {\n" +
    "                <unlocked> = 1\n            }\n            if PortedCareer_AllSkatersUnlocked {\n" +
    "                <unlocked> = 1\n            }\n        } else {\n            if GetGlobalFlag flag=<unlock_flag> {\n" +
    "                <unlocked> = 1\n            }\n        }\n        if (<unlocked> = 1) {\n";
function replaceOnce(text: string, from: string, to: string, file: string): string {
    const at = text.indexOf(from);
    if (at < 0 || text.indexOf(from, at + 1) >= 0) exitWith(`${file}: "${from.trim()}" not found once`);
    return text.slice(0, at) + to + text.slice(at + from.length);
}
// (round T3LOAD) The skater select's Load Skater (its pad_option: ss_overwrite_warning, THUG2's load of its own saved
// skater) in a ported career is its game's Load Skater - THPS3's Load Skater, the career menu's (ported_career_load_menu)
// - or nothing for a career without its game's saved skaters (the screen's hint not shown then - the engine's
// new_frontend_widgets.cpp): THUG2's saved skaters never come into a ported career.
const SS_LOAD_ANCHOR = "script ss_overwrite_warning {";
const SS_LOAD_CAREER = "    if PortedCareer_Active {\n        ported_career_skater_load\n        return\n    }\n";
function insertAfterLineOnce(text: string, anchor: string, insert: string, file: string): string {
    const at = text.indexOf(anchor);
    if (at < 0 || text.indexOf(anchor, at + 1) >= 0) exitWith(`${file}: "${anchor.trim()}" not found once`);
    const end = text.indexOf("\n", at) + 1;
    return text.slice(0, end) + insert + text.slice(end);
}
export function addSkaterSelectLoad(text: string): string {
    return insertAfterLineOnce(text, SS_LOAD_ANCHOR, SS_LOAD_CAREER, "skateshop.qb");
}
// (round T3SEL) The skater select's front-end test (select_skater_hmenu_focus `if LevelIs Load_MainMenu`): in THUG2's
// front end the highlighted skater is loaded and made the shop skater as the row is focused (load_pro_skater, its
// lights, MakeSkaterGoto SkateshopAI, its name); in a level (the pause menu's select) only the stats change and the
// choice loads him. A career's front-end level (ported_career_front_end_up: THPS3's and THPS4's skate shops) is a front
// end - and both games loaded the highlighted pro there: THPS4's select_skater_hmenu_focus under `if LevelIs
// load_skateshop` (its front-end level) runs load_pro_skater and MakeSkaterGoto SkateshopAI, THPS3's promenu.qb
// do_prev_pro_skater / do_next_pro_skater run LoadNextUnlockedPro (THPS3.exe 0x0041FE30: the next unlocked pro's
// profile, then the script load_pro_skater - casmenu.qb: SetPlayerAppearance, reload_cas: ReloadCurrentSkater,
// reset_skateshop_skater). So the test is true there too; the lights inside it are a front-end hook
// (career_front_end.ts addSelectLightsHook - THUG2's main-menu lights, the career's none).
const SELECT_FRONT_END_TEST = /^( *)if LevelIs Load_MainMenu \{ ?\n/m;
const selectFrontEndTest = (i: string): string =>
    `${i}<select_front_end> = 0\n${i}if LevelIs Load_MainMenu {\n${i}    <select_front_end> = 1\n${i}}\n` +
    `${i}if (ported_career_front_end_up = 1) {\n${i}    <select_front_end> = 1\n${i}}\n` +
    `${i}if (<select_front_end> = 1) {\n`;
export function addSelectFrontEnd(text: string): string {
    const head = "script select_skater_hmenu_focus {";
    const start = text.indexOf(head);
    if (start < 0 || text.indexOf(head, start + 1) >= 0) exitWith(`skateshop.qb: "${head}" not found once`);
    const next = text.indexOf("\nscript ", start + 1);
    const end = next < 0 ? text.length : next + 1;
    const body = text.slice(start, end);
    const m = SELECT_FRONT_END_TEST.exec(body);
    if (m === null || SELECT_FRONT_END_TEST.exec(body.slice(m.index + m[0].length)) !== null)
        exitWith("skateshop.qb: select_skater_hmenu_focus's `if LevelIs Load_MainMenu` not found once");
    const edited = body.slice(0, m.index) + selectFrontEndTest(m[1]!) + body.slice(m.index + m[0].length);
    return text.slice(0, start) + edited + text.slice(end);
}
export function addCareerMenuReturnSkateshop(text: string): string {
    text = addSelectLightsHook(text); // (round T3SEL: career_front_end.ts)
    text = addSelectFrontEnd(text); // (round T3SEL)
    text = addShopSkaterScripts(text);
    text = addShopPlaceHooks(text); // (round CAREERSHOP2: career_front_end.ts)
    text = addSelectLogoHook(text); // (round COMBINEDFE, port decision D-97: career_front_end.ts)
    text = dropStatsBlockMadeTwice(text); // (round RESUMELIVE: career_front_end.ts)
    text = insertAfterOnce(text, LAUNCH_SS_ANCHOR, LAUNCH_SS_RETURN, "skateshop.qb");
    text = addSkaterSelectLoad(text);
    text = insertAfterOnce(text, SELECT_BACK_ANCHOR, SELECT_BACK_RETURN, "skateshop.qb");
    // (round CAREERFE: the skater select's choice in a career's front-end level back to its menu - addCareerScreenExits)
    const exits = addCareerScreenExits(text);
    if (exits.count === 0) exitWith("skateshop.qb: no exit_pause_menu after a LevelIs Load_MainMenu test found");
    text = exits.text;
    text = replaceOnce(text, SKATER_LOCK, SKATER_LOCK_CAREER, "skateshop.qb");
    const register = text.indexOf("\n__register_checksums__");
    const at = register >= 0 ? register + 1 : text.length;
    return text.slice(0, at) + MENU_GLOBALS + text.slice(at);
}
// (round B19FIX) A screen's way back to the front end: THUG2's screens decide where they go back to by
// `if LevelIs Load_MainMenu` - in THUG2's front end its menu (launch_ss_menu), else the pause menu or YOUR OPTIONS. A
// career's menu in its game's front-end level (THPS4's skate shop) is no Load_MainMenu, so a screen its row opened
// (Edit Stats, Edit Tricks) went back to the level's pause menu. By rule: every such test whose front-end branch goes
// back to the front end's menu gets, before it, the career's way back while the career's menu opened the screen
// (ported_career_menu_open) outside THUG2's front end - its menu again. In THUG2's front end (THPS3's career menu)
// the front-end branch runs as it did (launch_ss_menu returns to the career's menu: LAUNCH_SS_RETURN).
const FRONT_END_TEST = /^( *)if LevelIs load_mainmenu ?\{ ?\n/gim;
const careerMenuReturn = (i: string): string =>
    `${i}if (ported_career_menu_open = 1) {\n${i}    if ! LevelIs Load_MainMenu {\n` +
    `${i}        ported_career_menu_reopen\n${i}        return\n${i}    }\n${i}}\n`;
// The text with the career's way back before each front-end test that goes back to the front end's menu (a statement
// launch_ss_menu in its block), and how many.
export function addCareerScreenReturns(text: string): { text: string; count: number } {
    const at: { start: number; indent: string }[] = [];
    for (const m of text.matchAll(FRONT_END_TEST)) {
        const open = m.index + m[0].lastIndexOf("{");
        let depth = 0;
        let end = open;
        for (; end < text.length; end++) {
            if (text[end] === "{") depth++;
            else if (text[end] === "}" && --depth === 0) break;
        }
        if (/^ *launch_ss_menu\b/m.test(text.slice(open, end))) at.push({ start: m.index, indent: m[1]! });
    }
    for (const { start, indent } of at.reverse())
        text = text.slice(0, start) + careerMenuReturn(indent) + text.slice(start);
    return { text, count: at.length };
}
// (round CAREERFE) A screen whose way out of THUG2's front end applies the choice first - the skater select's (skateshop.qb
// select_skater_hmenu_choose: outside Load_MainMenu the pause menu's skater select, its else branch loads the skater
// chosen, then exit_pause_menu) - goes back to the game at its end. A career's menu in its game's front-end level (no
// Load_MainMenu) opened it: the choice applied, then the career's menu again, as THPS4's skater select in its skate shop
// went back to its menu. By rule: in each front-end test going back to the front end's menu (launch_ss_menu), its else
// branch's exit_pause_menu goes back to the career's menu while a career's menu opened the screen.
const careerMenuExit = (i: string): string =>
    `${i}if (ported_career_menu_open = 1) {\n${i}    ported_career_menu_reopen\n${i}} else {\n` +
    `${i}    exit_pause_menu\n${i}}\n`;
export function addCareerScreenExits(text: string): { text: string; count: number } {
    const edits: { start: number; end: number; indent: string }[] = [];
    const closeOf = (open: number): number => {
        let depth = 0;
        let end = open;
        for (; end < text.length; end++) {
            if (text[end] === "{") depth++;
            else if (text[end] === "}" && --depth === 0) break;
        }
        return end;
    };
    for (const m of text.matchAll(FRONT_END_TEST)) {
        const open = m.index + m[0].lastIndexOf("{");
        const end = closeOf(open);
        if (!/^ *launch_ss_menu\b/m.test(text.slice(open, end))) continue;
        const after = /^\} else \{ ?\n/.exec(text.slice(end));
        if (after === null) continue;
        const elseOpen = end + after[0].lastIndexOf("{");
        const elseEnd = closeOf(elseOpen);
        const exitLine = /^( *)exit_pause_menu ?\n/gm;
        const body = text.slice(elseOpen, elseEnd);
        for (const x of body.matchAll(exitLine))
            edits.push({ start: elseOpen + x.index, end: elseOpen + x.index + x[0].length, indent: x[1]! });
    }
    for (const { start, end, indent } of edits.reverse())
        text = text.slice(0, start) + careerMenuExit(indent) + text.slice(end);
    return { text, count: edits.length };
}
// The same, where the file must have at least one (a screen a career's menu opens).
export function addCareerScreenReturnsIn(text: string, file: string): string {
    const out = addCareerScreenReturns(text);
    if (out.count === 0) exitWith(`${file}: no LevelIs Load_MainMenu test going back to launch_ss_menu found`);
    return out.text;
}
// (round T3CAS5) A career Create-a-Skater's Stats page (THPS3's - career_cas_thps3.ts STATS_SCRIPT) opens the career's
// stats screen (create_classic_stats_menu, as its pause menu's EDIT STATS) with Create-a-Skater's screen put away
// (ported_career_cas_stats); the screen's way out (gamemenu_stats.qb stats_menu_exit) brings Create-a-Skater's pages back
// (ported_career_cas_open), as THPS3's Stats page was one of its pages.
const STATS_EXIT_ANCHOR = "script stats_menu_exit {\n";
const STATS_EXIT_RETURN =
    "    if (ported_career_cas_stats_open = 1) {\n        change ported_career_cas_stats_open=0\n" +
    "        UpdateSkaterStats player=0\n        ported_career_cas_open\n        return\n    }\n";
export function addCasStatsReturn(text: string): string {
    return insertAfterOnce(text, STATS_EXIT_ANCHOR, STATS_EXIT_RETURN, "gamemenu_stats.qb");
}
// (round T3CAS6) CasAI's idle loop - THUG2's Create-a-Skater skater standing - made a script of its own, cas_skater_idle
// (THUG2's loop as it was), so a career whose game had a skate-shop skater script runs that in its place
// (career_tricks.ts CAS_SKATER_IDLE, installed with the career's skater layer).
const CAS_AI_IDLE =
    /(script CasAI \{[\s\S]*?\n)( *)(while \{\n *PlayAnim Blendperiod=0\.2 Anim=Ped_M_Idle1 ?\n *Obj_WaitAnimFinished ?\n *\} ?\n)(\} ?\n)/;
export function addCasSkaterIdle(text: string): string {
    const m = CAS_AI_IDLE.exec(text);
    if (m === null) exitWith("mainmenu_cas.qb: CasAI's idle loop not found");
    const [all, head, indent, loop, end] = m;
    const own = `script ${CAS_SKATER_IDLE} {\n${indent}${loop!.trimStart()}${end}`;
    return text.replace(all, `${head}${indent}${CAS_SKATER_IDLE}\n${end}${own}`);
}
// (round T3CAS7) THUG2's front end's skater init - `SkaterInit ... ReturnControl` in SkateshopAI and CasAI - made a call
// of front_end_skater_init (skateshop.qb's, THUG2's statement as it was: addShopSkaterScripts), and SkateshopAI's idle
// after its placement a script of its own, shop_skater_idle - a career whose game had a skate-shop skater script runs
// none / that in their places (career_tricks.ts SHOP_SKATER_IDLE, FRONT_END_SKATER_INIT).
const FRONT_END_INIT = (script: string): RegExp =>
    new RegExp(
        `(script ${script} \\{[^\\n]*\\n(?: [^\\n]*\\n)*?)( *)SkaterInit ([^\\n]*\\bReturnControl\\b[^\\n]*?) ?\\n`,
    );
function addFrontEndInit(text: string, script: string, file: string): string {
    const m = FRONT_END_INIT(script).exec(text);
    if (m === null) exitWith(`${file}: ${script}'s SkaterInit ... ReturnControl not found`);
    const [all, head, indent, args] = m;
    return text.replace(all, `${head}${indent}${FRONT_END_SKATER_INIT} ${args}\n`);
}
const SHOP_AI_IDLE = /(script SkateshopAI \{[\s\S]*?\n)( *)(stream_freq = 0 ?\n[\s\S]*?\n)(\} ?\n)/;
// (round T3LOOK) the skater select's board-off after its goto (select_skater_hmenu_focus) - a call of
// front_end_skater_board_off (THUG2's statement as it was), none while a career whose game had a skate-shop skater
// script runs (career_tricks.ts FRONT_END_SKATER_BOARD_OFF)
const SELECT_BOARD_OFF = /(\n( *)MakeSkaterGoto SkateshopAI Params=\{\} ?\n\2)skater:SwitchOffBoard ?\n/g;
export function addShopSkaterScripts(text: string): string {
    text = addFrontEndInit(text, "SkateshopAI", "skateshop.qb");
    const boardOffs = countOf(text, "skater:SwitchOffBoard");
    const replaced = text.replace(SELECT_BOARD_OFF, `$1skater:${FRONT_END_SKATER_BOARD_OFF}\n`);
    if (boardOffs !== 1 || countOf(replaced, "skater:SwitchOffBoard") !== 0)
        exitWith(
            "skateshop.qb: the skater select's skater:SwitchOffBoard after MakeSkaterGoto SkateshopAI not found once",
        );
    text = replaced;
    const m = SHOP_AI_IDLE.exec(text);
    if (m === null) exitWith("skateshop.qb: SkateshopAI's idle (from stream_freq = 0) not found");
    const [all, head, indent, idle, end] = m;
    const own = `script ${SHOP_SKATER_IDLE} {\n${indent}${idle}${end}`;
    const init = `script ${FRONT_END_SKATER_INIT} {\n    SkaterInit <...>\n}\n`;
    const boardOff = `script ${FRONT_END_SKATER_BOARD_OFF} {\n    SwitchOffBoard\n}\n`;
    return text.replace(all, `${head}${indent}${SHOP_SKATER_IDLE} <...>\n${end}${own}${init}${boardOff}`);
}
// (round T3LOAD3, B19FIX) A deck its game's deck menu shows locked is listed as its game listed it (THPS3.exe
// 0x004469B0: the row there and reachable, LockedDeckTexture in place of the deck's own picture - here "Locked" in place
// of its name; choosing it refused - 0x00447970: the refusal sound, nothing put on - here THUG2's refusal,
// generic_menu_buzzer_sound, which the career's skin voices with its game's sound, career_skin.ts "refuse"). The row
// keeps the id its own name gives it (add_roundbar_menu_item's: the choose script mangled with the row's text), so
// locked rows don't share one - two elements under one id left the tracker pointing at a freed one when the page went
// (round B19FIX's crash). An option's deck_bit (career_cas_thps3.ts deckBitsOf) is tested by PortedCareer_DeckUnlocked -
// the skater's DeckFlags, or the game's AllDecksUnlocked global (0x004474F0); true outside a career whose decks lock.
const CAS_ITEM_ADD =
    /(script edit_skater_possibly_add_cas_item \{\n(?:(?!\nscript )[\s\S])*?\n)( *)(GetUpperCaseString <frontend_desc> ?\n *add_roundbar_menu_item \{\n)/;
export const DECK_LOCKED_TEXT = "Locked";
export const DECK_REFUSED_SCRIPT = "generic_menu_buzzer_sound";
export function addDeckLock(text: string): string {
    const m = CAS_ITEM_ADD.exec(text);
    if (m === null) exitWith("mainmenu_cas.qb: edit_skater_possibly_add_cas_item's add_roundbar_menu_item not found");
    const [all, head, i, add] = m;
    const j = `${i}        `;
    const lock =
        `${i}if GotParam deck_bit {\n${i}    if ! PortedCareer_DeckUnlocked bit=<deck_bit> {\n` +
        `${j}GetUpperCaseString <frontend_desc>\n` +
        `${j}FormatText checksumName=temp_id "%s" s=<UpperCaseString>\n` +
        `${j}MangleChecksums a=cas_add_item b=<temp_id>\n` +
        `${j}GetUpperCaseString "${DECK_LOCKED_TEXT}"\n` +
        `${j}add_roundbar_menu_item {\n` +
        `${j}    text=<UpperCaseString>\n${j}    id=<mangled_id>\n` +
        `${j}    pad_choose_script=${DECK_REFUSED_SCRIPT}\n${j}    pad_choose_sound=nullscript\n` +
        `${j}    rgba=<rgba>\n${j}    scale_highlight_text=0\n${j}    scale=0.85\n` +
        `${j}}\n${j}return cas_item_was_added=1\n` +
        `${i}    }\n${i}}\n`;
    return text.replace(all, `${head}${lock}${i}${add}`);
}
export function addCareerMenuReturnCas(text: string): string {
    text = addCasSkaterIdle(text);
    text = addFrontEndInit(text, "CasAI", "mainmenu_cas.qb");
    text = addCasPlaceHook(text); // (round CAREERSHOP2: career_front_end.ts)
    text = addCasExitHook(text); // (round CAREERFE2: career_front_end.ts)
    text = addSkaterLightsHook(text, "CasAI", "mainmenu_cas.qb", true); // (round T3SHOP3: career_front_end.ts)
    text = replaceOnce(text, OPTION_LOCK, OPTION_LOCK_CAREER, "mainmenu_cas.qb");
    text = addDeckLock(text);
    return insertAfterOnce(text, CAS_EXIT_ANCHOR, CAS_EXIT_RETURN, "mainmenu_cas.qb");
}

export function releaseYear(career: Career): number {
    const year = career.released ?? GAME_RELEASE_YEAR[career.game.toUpperCase()];
    if (year === undefined) exitWith(`career ${career.id}: no release year for the game "${career.game}"`);
    return year;
}

// (round CAREERUI) The main menu, made after a quit from a career's Change Skater / Spend Cash, gives way to the career's
// skater select / shop (ported_career_quit_return - LEVEL_SCRIPTS): the call at the end of create_main_menu.
export function mainMenuQuitReturn(text: string, careers: readonly Career[]): string {
    if (!careers.length) return text;
    const start = text.indexOf("script create_main_menu {\n");
    if (start < 0 || text.indexOf("script create_main_menu {\n", start + 1) >= 0)
        exitWith("front end: create_main_menu not found once");
    const next = text.indexOf("\nscript ", start + 1);
    const close = text.lastIndexOf("\n}\n", next < 0 ? text.length : next);
    if (close < start) exitWith("front end: create_main_menu's end not found");
    return text.slice(0, close + 1) + "    ported_career_quit_return\n" + text.slice(close + 1);
}
export function addToFrontEnd(text: string, careers: readonly Career[]): string {
    if (!careers.length) return text;
    const divider = '    add_roundbar_menu_item text="EXTRAS" id=menu_newfe_extras not_focusable\n';
    const story = '    add_roundbar_menu_item text="THUG STORY" id=menu_newfe_thugstory not_focusable\n';
    if (countOf(text, divider + story) !== 1)
        exitWith("front end: newfe_career_menu's EXTRAS and THUG STORY not found once");
    // (THUG1's own story, "coming soon", stands in THUG1's place until a THUG1 career is ported)
    const entries = careers.map((c) => ({
        year: releaseYear(c),
        line:
            `    add_roundbar_menu_item text=${quoted(c.title)} id=menu_newfe_career_${c.id} ` +
            `pad_choose_script=newfe_ported_career_open pad_choose_params={career=${c.id}}\n`,
    }));
    if (!careers.some((c) => c.game.toUpperCase() === "THUG1")) {
        entries.push({ year: GAME_RELEASE_YEAR.THUG1!, line: story });
    }
    // (stable: the same year keeps the staging folders' order; the placeholder goes after the careers of its year)
    entries.sort((a, b) => a.year - b.year);
    text = replaceFirst(text, divider + story, divider + entries.map((e) => e.line).join(""));
    return beforeRegister(text, MENU_SCRIPTS + newStoryScripts(careers));
}

// (round T1CUT2) A new story's start, as its game began one (THUG1's skateshop.qb story_options_change_level for the
// start level: its custom skater, the sequence's global set, the level - the career's StoryData new_story): the
// career's front-end menus closed, the start level loaded. The global is the career's own name (`change` takes a name):
// one branch per career with a new story.
export function newStoryScripts(careers: readonly Career[]): string {
    const begins = careers.flatMap((c) => {
        const start = (c.story as StoryData | undefined)?.new_story;
        return start === undefined
            ? []
            : [`    if ChecksumEquals a=<career> b=${c.id} {\n        change ${start.global}=1\n    }\n`];
    });
    return `script ported_career_new_story {
    change ported_career_menu_open=0
    change ported_career_menu_start=0
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    select_skater_get_current_skater_name
    if ! (<current_skater> = custom) {
        load_pro_skater profile=0 skater=0 name=custom
    }
    ported_career_new_story_begin career=<career>
    ported_career_index career=<career>
    story = (ported_careers [<index>].story)
    new_story = (<story>.new_story)
    printf "ported career story: the new story's start"
    ported_career_play level=(<new_story>.start)
}
script ported_career_new_story_begin {
${begins.join("")}}
`;
}
