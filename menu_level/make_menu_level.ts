// Note: the front-end scripts written out below (create_main_menu, main_menu_* ...) are modified versions of THUG2's own
// scripts, adapted here; the original scripts belong to their rights holders (see the notice in README.md), not to this project.
// NOT ORIGINAL - the data overlay (see src/game/front/data_overlay.h): generates, from the game's own files, a
// folder the game reads before the game's archives and data folder:
//   - always used: the skate shop as a playable level (Level_SkateShopLevel, in the level select as "SKATE SHOP"),
//     TestLevel in the level select, the level editor's pause menu scripts, the THPS4 levels;
//   - front_end\, used first while the new front end is on (thug2-decomp.ini [features] new_frontend): the standard
//     main menu.
//
//   node tools/pipeline/menu_level/make_menu_level.ts [--game C:\Games\THUG2] [--out <folder>] [--ns <ns.exe>]
//                                                     [--keep <part>]... [--add] [--no-cache]
//
// The overlay (default: <game>\thug2-decomp-data) is made again from nothing each run - in a staging folder beside it
// (.<name>.new, which the game never reads), put in its place by a rename only when the whole run worked, so a run
// stopped part way leaves the overlay in use whole; --keep <part> (a folder of it: frontend/fonts) carries that part of
// the overlay in use into the new one.
// (round OVERLAYADD) What earlier runs made is kept by what it was made from (overlay_build.ts: .<name>.cache beside
// the overlay - ns's scripts, the pictures, the maps, the checks' findings, Anteara Mod's install...) and the files the
// overlay in use has the same copy of are linked from it (read-only while the run goes on), so a run makes only what
// its inputs changed - the same overlay, byte for byte, as a run from nothing (--no-cache: nothing kept or linked).
// --add, the level editor's (after New Level / Import - editor_import/import_levels.ts overlay): the checks fail only
// on the problems this run brings in, not on those the overlay in use has already (overlay_checks.ts). It gets:
//   scripts\game\Levels.qb     the game's + Load_SkateShopLevel / Level_SkateShopLevel (the shop's scene, collision and its own
//                              node array; level number LevelNum_Default, as the game's test levels).
//   levels\skateshop\skateshop.qb  the shop's node array (skateshop_NodeArray) without the front end's parts: the
//                              shadow skater's trigger script and the menus' 3D backgrounds.
//   levels\TestLevel\TestLevel.qb  the developers' test level's nodes (path followers kept out of net games).
//   scripts\game\menu\gamemenu_levelselect.qb  the level select with SKATE SHOP and TEST LEVEL signs, in sections per
//                              game (THUG2, THUG1, THPS4) with stars and signs for our levels (level_select.ts);
//                              scripts\game\menu\sprites.qb and images\LevelSelectSprites\sign_*.img.xbx for those signs.
//   scripts\game\menu\gamemenu_pause.qb  the pause menu with DEBUG OPTIONS, and the level editor's (the game's editor mode runs them)
//                              scripts level_editor_enter / level_editor_exit.
//   levels\thps4_*\, thug1_*\  the THPS4 / THUG1 levels converted by thug2-thps4-level-converter/thps4_levels / thug2-thug1-level-converter/thug1_levels, when
//                              they have made <game>\thug2-decomp-thps4 / -thug1: copied in, their level structures
//                              added to both Levels.qb and their signs to the level select's THUG1 / THPS4 sections
//                              (thug2-level-converter-core/level_port/ported_levels.ts).
//   front_end\levels\mainmenu\mainmenu_scripts.qb  the front end's scripts with create_main_menu building a standard
//                              vertical menu (a roundbar menu, as Game Options and Create-A-Modes) instead of the
//                              spinning wheel - the same items doing the same things - and the new front end's items.
//   images\loadscrn_<game>_<level>.img.xbx  the ported levels' own games' loading pictures (loading_art.ts; read from
//                              the installs C:\Games\THPS2 ... THP8 or --thps2 ... --thp8 <folder>), 640 x 448: named in
//                              the levels' loading_screen (Levels.qb) and levels.json's art.
//   images\frontend_art_<game>_<level>.img.xbx  the same pictures cut down to the part without text, for the new level
//                              select only (frontend_art.ts): named in levels.json's art, not in Levels.qb.
//                              For the games with scenic art (scenic_art.ts: THPS3 so far) the levels with a chosen capture
//                              in the cache get a filtered picture of the level itself instead (640 x 360, made from
//                              the capture at 2560 x 1440); --scenic-style a|b|c picks the filter, off the crops.
//   images\loadscrn_sel_<load>__<original>.img.xbx  every level's loading screen: its level select picture (640 x 360,
//                              loading_select.ts), named in the level's loading_screen; no loading bar over it
//                              ([features] level_select_loading_screens=0 loads the original picture named after the "__").
//   anteara\                  Anteara Mod's script set (tools/anteara/README.md; the game reads it first while
//                              [features] anteara_mod=1), with the edits above re-applied to the files it changes.
//   frontend\levels.json      the game's new front end's level select data (frontend_levels.ts; read while [features]
//                              new_frontend=1 - src/game/front/new_frontend.h); frontend\fonts\*.ttf its fonts, copied
//                              from --frontend-fonts <folder> when given (the design's OFL fonts; else the game uses
//                              Windows' own at run time).
// Nothing of the game is stored in the repo: the files are made from the game folder each time.
// Needs NeverScript (tools/build_neverscript.ps1 -> out/neverscript/ns.exe).

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import * as zlib from "node:zlib";
import { textOutput } from "thug2-level-converter-core/level_port/common.ts";
import * as pedModels from "thug2-level-converter-core/level_port/ped_models.ts"; // (the ported levels' own people: their profiles and CAS parts)
import * as portedLevels from "thug2-level-converter-core/level_port/ported_levels.ts"; // (the converted levels: added when <game>\thug2-decomp-<game> exist)
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts"; // (round CAREERMOVES: a career trick set's scripts)
import { exitWith, isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { DECOMP } from "thug2-level-converter-core/lib/decomp.ts";
import type { UnitLookup } from "thug2-level-converter-core/lib/edits.ts";
import { resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { requireNs } from "thug2-level-converter-core/lib/neverscript.ts";
import { findall, search } from "thug2-level-converter-core/lib/re.ts";
import { decodeLatin1, encodeLatin1, writeText } from "thug2-level-converter-core/lib/text.ts";
import { applyTextEdits, CAR_SCRIPTS, DRIVING_EDITS } from "thug2-thug1-level-converter/thug1_levels/driving.ts"; // (PC-THUG1-22, Anteara Mod's copy)
import { thugproLevelLoads } from "thug2-thugpro-compat/thugpro/online_levels.ts"; // (TP-R14: the levels THUGPRO plays online)
import { installPath } from "../install_path.ts";
import { PIPELINE } from "../pipeline.ts";
import * as propPacks from "../prop_packs/prop_packs.ts"; // (the level editor's prop packs, copied back in)
import * as thawBmxInstall from "../thaw_bmx/install.ts"; // (THAW's BMX: bike, skeleton, animations - phase 1)
import * as thps4SkaterInstall from "../thps4_skater/install.ts"; // (THPS4's luge / slalom / cart clips)
import * as thug2NoHide from "../thug2_levels/nohide.ts"; // (no proximity hiding in THUG2's levels: round NOHIDE)
import * as thug2Levels from "../thug2_levels/thugpro_apply.ts"; // (THUGPRO's changes to THUG2's levels: TP-42)
import * as artPicksFile from "./art_picks.ts"; // (the user's decided pictures and the shared placeholder)
import * as careerCasMenu from "./career_cas.ts"; // (round CAREERCAS2: Edit Skater's categories as a list)
import * as careerComplete from "./career_complete.ts"; // (GAME OPTIONS' CREATE 100% CAS)
import { reEscape } from "./career_complete.ts";
import { addSkaterLightsHook } from "./career_front_end.ts"; // (round T3SHOP3: THUG2's main-menu skater lights a hook)
import * as careerMenus from "./career_menus.ts"; // (YOUR OPTIONS scoped to the active career)
import { addCareerPauseMenu, addEditTricksMidRun, EDIT_TRICKS_QB } from "./career_pause.ts";
import * as careerSkin from "./career_skin.ts";
import { addDemoMenu } from "./demo_menu.ts"; // (the pause menu's DEMOS: the game's src/devtools/demo.h)
import * as frontendArt from "./frontend_art.ts"; // (the new front end's text-free versions of them)
import * as frontendLevels from "./frontend_levels.ts"; // (the game's new front end: frontend\levels.json)
import * as homeFrontEnd from "./home_front_end.ts"; // (round FEHOME: THUG2's front end in THPS4's skate shop)
import { contentsChangedKeyboard, partyModKeyboard, partyModScripts, qwertyKeyboard } from "./keyboard_qwerty.ts"; // (the on-screen keyboard's QWERTY layout)
import * as leftOutTestsGate from "./left_out_tests_gate.ts"; // (round DROPROWS: negated tests of something left out)
import * as levelMap from "./level_map.ts"; // (maps of the levels with no place, in place of the globe)
import * as levelSelect from "./level_select.ts"; // (the level select's sections, stars and signs)
import { countOf, replaceFirst } from "./level_select.ts";
import * as levelTrickClips from "./level_trick_clips.ts"; // (round T3TUT3: the ported levels' tricks' source clips)
import * as loadingArtGames from "./loading_art_games.ts"; // (the ported levels' own loading pictures)
import * as loadingSelect from "./loading_select.ts"; // (every level's loading screen = its level select picture)
import { mainMenuScripts, PrxScripts } from "./main_menu.ts"; // (the standard main menu's scripts, made from the game's)
import { countNegations } from "./negation_audit.ts"; // (no script calls a name NOT: NeverScript negates with !)
import * as netLevels from "./net_levels.ts"; // (the online level table: net_levels.txt)
import * as netValues from "./net_values.ts"; // (the script values only the overlay has: net_values.txt)
import * as overlayBuild from "./overlay_build.ts"; // (round OVERLAYADD: kept results, linked level files, the add's checks)
import * as overlayChecks from "./overlay_checks.ts"; // (the checks on the overlay made - the add's: what it brings in)
import * as overlayKept from "./overlay_kept.ts"; // (round OVERLAYADD: Anteara Mod's install and THUG2's no-hiding pass kept)
import * as particlePictures from "./particle_pictures.ts"; // (round SPLATGUARD: the scripts' particle pictures against the converts)
import { addPhotoMenu } from "./photo_menu.ts"; // (the pause menu's PHOTO MODE: the game's src/devtools/photo_mode.h)
import * as portedCareerHud from "./ported_career_hud.ts";
import * as portedCareers from "./ported_careers.ts"; // (the ported careers: <staging>/careers/*.json)
import * as scenicArt from "./scenic_art.ts"; // (pictures of the levels themselves, filtered, in place of the crops)
import * as sourceNames from "./source_names.ts";
import * as staleLevels from "./stale_levels.ts"; // (round STALEMSG: the game to reconvert for a level a check fails)
import * as thugproNet from "./thugpro_net.ts"; // (THUGPRO's host flags and host scripts: TP-R17)

const USAGE =
    "usage: make_menu_level.ts [--game GAME] [--out OUT] [--ns NS] [--frontend-fonts DIR] [--scenic-style a|b|c|off] [--art-choices FILE] [--compat thugpro|none]";

import { archiveExists, archivesIn } from "thug2-level-converter-core/level_port/archive_files.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import { reportLines as syncReportLines, syncWritten } from "thug2-level-converter-core/level_port/qbts/sync.ts";

// Anteara Mod (the anteara-mod repository, the decomp's submodule tools/anteara) is optional: without it the
// overlay is made without its anteara\ folder. (AntearaMod: the part of its anteara.ts this uses.)
type AntearaEdit = (text: string) => string;
interface AntearaMod {
    install(
        game: string,
        out: string,
        tool: string,
        edits?: ReadonlyMap<string, AntearaEdit>,
        thug1?: string,
    ): string | null;
    // (round OVERLAYADD: what keeping its install from the run before needs - overlay_kept.ts)
    compileTo?(tool: string, text: string, target: string, work: string): void;
    thug1QbPre?(folder: string): string | null;
    THUG1_DEFAULT?: string;
}
export const ANTEARA_CANDIDATES: readonly string[] = [
    ...(DECOMP ? [path.join(DECOMP, "tools", "anteara", "anteara.ts")] : []),
    path.join(path.dirname(PIPELINE), "anteara", "anteara.ts"), // (beside this repository: tools/pipeline, tools/anteara)
];
export async function loadAnteara(): Promise<AntearaMod | null> {
    const file = ANTEARA_CANDIDATES.find((f) => fs.existsSync(f));
    return file ? ((await import(pathToFileURL(file).href)) as AntearaMod) : null;
}

export function checksum(name: string): number {
    return (zlib.crc32(Buffer.from(name.toLowerCase(), "utf-8")) ^ 0xffffffff) >>> 0;
}

// THUG2's physics.qb (a ported career's physics fill in from it: career_physics.ts).
const PHYSICS_QB = "scripts\\game\\skater\\physics.qb";

export function prxFile(file: string, name: string): Buffer {
    // (core's prx.entries: the archive either way it is there - its file, or an unpacked game's loose files by its list)
    const wanted = checksum(name);
    const key = name.toLowerCase().replaceAll("/", "\\");
    for (const [, data] of prx.entries(
        file,
        (entry) => checksum(entry) === wanted || entry.toLowerCase().replaceAll("/", "\\") === key,
    ))
        return data;
    exitWith(`${file}: ${name} not found`);
}

// {name as stored: data} of an archive's files with `extension` (as prxFile reads one).
export function prxFiles(file: string, extension = ".qb"): Map<string, Buffer> {
    return new Map(prx.entries(file, (entry) => entry.toLowerCase().endsWith(extension)));
}

export const MARKER = "made-by-make_menu_level.txt";
// The level numbers of the SKATE SHOP and TEST LEVEL signs (unused / the test level's slot: their records, unlock and
// dot lookups take them; each sign needs its own - the level select tells signs apart by it).
export const SKATESHOP_SIGN_LEVEL = 18;
export const TESTLEVEL_SIGN_LEVEL = 21;

// --- the playable skate shop ------------------------------------------------------------------------------------

function indexOrThrow(text: string, sub: string, from = 0): number {
    const at = text.indexOf(sub, from);
    if (at < 0) throw new Error("substring not found");
    return at;
}

function lastIndexOrThrow(text: string, sub: string): number {
    const at = text.lastIndexOf(sub);
    if (at < 0) throw new Error("substring not found");
    return at;
}

// The text of a top-level `name = { ... }` structure.
export function block(text: string, name: string): string {
    const start = indexOrThrow(text, `\n${name} = {`) + 1;
    return text.slice(start, indexOrThrow(text, "\n}", start) + 2);
}

export function addSkateshopLevel(text: string): string {
    // (Not Load_SkateShop: CheckForInvalidLevels turns the obsolete load_skateshop into the main menu.)
    // A gameplay level made of the front end's skate shop: its scene, collision and archives, its own node array
    // (skateshop.qb), the front end's lighting; LevelNum_Default as the game's test levels (not a career level).
    const mainmenu = block(text, "level_Mainmenu");
    const lighting = mainmenu.slice(indexOrThrow(mainmenu, "    ambient_red="), lastIndexOrThrow(mainmenu, "}"));
    const level =
        "script Load_SkateShopLevel {\n    load_level Level_SkateShopLevel \n} \n" +
        "Level_SkateShopLevel = {\n" +
        "    structure_name=Level_SkateShopLevel \n" +
        "    load_script=Load_SkateShopLevel \n" +
        '    name="Skate Shop" \n' +
        '    loading_screen="loadscrn_generic" \n' +
        "    loading_time=6.75 \n" +
        "    COIM_size=614400 \n" +
        '    level_name="skateshop" \n' +
        '    pre="mainmenu_scripts.pre" \n' +
        '    scnpre="mainmenuscn.pre" \n' +
        '    level="mainmenu" \n' +
        '    qb="levels\\\\skateshop\\\\skateshop.qb" \n' +
        '    colpre="mainmenucol.pre" \n' +
        "    default_stats=5 \n" +
        "    default_stats_classic=7 \n" +
        "    level_number=LevelNum_Default \n" +
        "    skip_teammate_pro \n" +
        lighting +
        "} \n";
    const anchor = "\nscript Load_TestLevel {";
    if (countOf(text, anchor) !== 1) exitWith("Levels.qb: Load_TestLevel not found once");
    return replaceFirst(text, anchor, `\n${level}${anchor.slice(1)}`);
}

// Front-end-only parts of the shop's nodes: the shadow skater's trigger (its script runs the options menu's skater)
// and the menus' 3D backgrounds.
export const SHOP_FRONT_END_TRIGGERS = ["TriggerScript=TRGP_shadowtriggerScript"];
export const SHOP_FRONT_END_OBJECTS = ["options_clousd_trigger", "ui_bg_trigger"];

// The shop's node array as skateshop.qb's (its array is named after the file).
export function skateshopNodes(text: string): string {
    text = replaceFirst(text, "mainmenu_NodeArray =", "skateshop_NodeArray =");
    for (const trigger of SHOP_FRONT_END_TRIGGERS) {
        const n = countOf(text, trigger);
        if (n !== 1) exitWith(`mainmenu.qb: ${trigger} found ${n} times`);
        text = replaceFirst(text, trigger, "");
    }
    let [elements] = arrayElements(text, "skateshop_NodeArray");
    for (const element of elements) {
        const name = search(/\bName=(\w+)/, element);
        if (name && SHOP_FRONT_END_OBJECTS.includes(name.str(1)) && element.includes("CreatedAtStart")) {
            text = replaceFirst(text, element, replaceFirst(element, "CreatedAtStart", ""));
        }
    }
    // The skater starts at the first player restart: the shop's SS_player_restart (y -375, below the shop - the front
    // end always moves the skater to TRG_Playerrestart by script) comes first. The two swap places (nothing links to
    // nodes by index).
    [elements] = arrayElements(text, "skateshop_NodeArray");
    const named = new Map<string, string>();
    for (const e of elements) {
        const m = search(/\bName=(\w+)/, e);
        if (m) named.set(m.str(1), e);
    }
    const first = named.get("SS_player_restart");
    const wanted = named.get("TRG_Playerrestart");
    if (!first || !wanted || indexOrThrow(text, first) > indexOrThrow(text, wanted)) {
        exitWith("mainmenu.qb: the shop's restarts not as expected");
    }
    return replaceFirst(replaceFirst(replaceFirst(text, wanted, "\0"), first, wanted), "\0", first);
}

export function addSkateshopSign(text: string, thps4: portedLevels.Manifest | null = null): string {
    // The level select's SKATE SHOP sign, after TRAINING (its unlock flag and sign; level 21's records, the test
    // level's slot - LevelNum_Default is shared); the converted THPS4 levels' signs after it (thug2-thps4-level-converter/thps4_levels).
    const training = search(/\n( *)\{text="TRAINING" level_num=LevelNum_TR level_prefix="TR"[^\n]*\n/, text);
    if (!training) exitWith("gamemenu_levelselect.qb: the TRAINING entry not found");
    let sign =
        `${training.str(1)}{text="SKATE SHOP" level_num=${SKATESHOP_SIGN_LEVEL} num_goals=0 flag=LEVEL_UNLOCKED_TR level=Load_SkateShopLevel ` +
        "sign_texture=sign_training dot_pos=(89.0, 82.0)} \n";
    let extraNumbers: number[] = [];
    if (thps4) {
        sign += portedLevels.signsText(thps4, training.str(1));
        extraNumbers = portedLevels.signNumbers(thps4);
    }
    text = text.slice(0, training.end()) + sign + text.slice(training.end());
    // The developers' TestLevel (all its data ships: scene, collision, peds, scripts) in the list too: its entry was
    // DEVKIT_ONLY (dropped: CD is always true) and had no sign.
    const test = search(/\{text="TestLevel" level_num=21 [^\n]*DEVKIT_ONLY[^\n]*\}/, text);
    if (!test) exitWith("gamemenu_levelselect.qb: the TestLevel entry not found");
    text = replaceFirst(
        text,
        test.str(0),
        '{text="TEST LEVEL" level_num=21 num_goals=0 flag=LEVEL_UNLOCKED_TR ' +
            "level=load_TestLevel sign_texture=sign_training dot_pos=(89.0, 82.0)}",
    );
    // The info panel's gaps and high score: levels 18 and 21 have no records (GetLevelGapTotals reads through a null
    // for them): skipped, as the created park's are.
    for (const script of ["level_select_info_add_gaps", "level_select_info_add_highscore"]) {
        const head = `script ${script} {\n    if (<level_num> = <created_park_number>) {\n        return \n    } \n`;
        if (countOf(text, head) !== 1) exitWith(`gamemenu_levelselect.qb: ${script}'s start not as expected`);
        const skips = [SKATESHOP_SIGN_LEVEL, TESTLEVEL_SIGN_LEVEL, ...extraNumbers]
            .map((n) => `    if (<level_num> = ${n}) {\n        return \n    } \n`)
            .join("");
        text = replaceFirst(text, head, head + skips);
    }
    return text;
}

function isDir(p: string): boolean {
    try {
        return fs.statSync(p).isDirectory();
    } catch {
        return false;
    }
}

export function dropUninstalledDefault(text: string, game: string): string {
    // The developers' level Default (level_num=30, DEVKIT_ONLY: shown when CD is false - thug2-decomp.ini
    // [features] debug_mode=1): the PC release ships only its scripts and sky (Data\levels\default\default_Scripts.qb,
    // default_sky\) - not its scene or node array (levels\Default\Default.scn.xbx / Default.qb, no pre has them).
    // Choosing it crashed: LoadScene's load returns no scene and the game writes through it (0x0048C5AA). Its entry
    // is dropped unless the scene is installed.
    const entry = search(/\n *\{text="Default" level_num=30 [^\n]*level=load_Default[^\n]*\} *(?=\n)/, text);
    if (!entry) exitWith("gamemenu_levelselect.qb: the Default entry not found");
    const level = installPath(game, "Data", "levels", "Default");
    if (fs.existsSync(path.join(level, "Default.scn.xbx")) && fs.existsSync(path.join(level, "Default.qb"))) {
        return text;
    }
    print("level select: Default dropped (its scene isn't installed)");
    return text.slice(0, entry.start()) + text.slice(entry.end());
}

export function testlevelNodes(text: string): string {
    // TestLevel in network games: load_level makes no path memory there (AllocatePathManMemory only outside them), and
    // an object following a path crashes (0x00469620 reads through the missing path manager). The shipped levels keep
    // such objects out of network games (AbsentInNetGames); the developers' test level didn't for Obj_BeachBall07
    // (Obj_FollowPathLinked). Every node whose trigger script follows a path gets AbsentInNetGames.
    const followers = new Set(findall(/\nscript (\w+) \{[^}]*Obj_FollowPath/, text));
    const [elements] = arrayElements(text, "TestLevel_NodeArray");
    let marked = 0;
    for (const element of elements) {
        const script = search(/\bTriggerScript=(\w+)/, element);
        if (script && followers.has(script.str(1)) && !element.includes("AbsentInNetGames")) {
            text = replaceFirst(
                text,
                element,
                replaceFirst(element, "CreatedAtStart", "CreatedAtStart AbsentInNetGames"),
            );
            marked += 1;
        }
    }
    print(`TestLevel: ${marked} path-following node(s) kept out of network games`);
    return text;
}

// --- the level editor (src/game/front/level_editor.h) -------------------------------------------------------------

export const LEVEL_EDITOR_SCRIPTS = `script level_editor_enter {
    if ! LevelEditor_Start {
        return
    }
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    if ObjectExists id=helper_text_anchor {
        DestroyScreenElement id=helper_text_anchor
    }
    pause_menu_gradient off
    menu3d_hide
    hide_all_hud_items
    PauseSkaters
    HideSkaterAndMiscSkaterEffects
    SetScreenElementProps {
        id=root_window
        replace_handlers
        event_handlers=[{pad_start level_editor_exit}]
    }
    SetScreenElementProps {
        id=root_window
        replace_handlers
        event_handlers=[{pad_select null_script}]
    }
}
script level_editor_exit {
    LevelEditor_Stop
    Skater:AddSkaterToWorld
    create_pause_menu
}
`;

export function addLevelEditor(text: string): string {
    // The level editor's two scripts, which the game's editor mode runs from the pause menu it opens (the level editor's
    // own window, thug2-editor.exe - the pause menu has no LEVEL EDITOR item: the game no longer offers the editor).
    // level_editor_enter takes the pause menu down as the goal editor's my_exit_pause_menu does (the game stays
    // paused: no UnpauseGame), the HUD hidden as create_pause_menu hides it (hide_all_hud_items: the editor is also
    // entered without the pause menu - Esc while playing from here, Simulate's stop - and gameplay's speech boxes,
    // goal dialogs and messages stayed over it), the skater out of the world as its edit_goal does (PauseSkaters,
    // HideSkaterAndMiscSkaterEffects), and Start / Select over to the editor (Start leaves it). level_editor_exit
    // brings the skater back and the pause menu again (its CONTINUE unpauses as ever: exit_pause_menu's
    // show_all_hud_items shows the HUD again).
    // (Id= in Anteara Mod's pause menu: tools/anteara)
    const options = search(
        /\n( *)add_roundbar_menu_item text="YOUR OPTIONS" [Ii]d=menu_your_options pad_choose_script=create_your_options_menu \n/,
        text,
    );
    if (!options || countOf(text, 'text="YOUR OPTIONS"') !== 1)
        exitWith("gamemenu_pause.qb: the YOUR OPTIONS item not found once");
    const indent = options.str(1);
    // DEBUG OPTIONS (after YOUR OPTIONS: single player only - net games don't get that item, the park editor's own
    // pause menu returns earlier): Neversoft's own hub of debug menus (gamemenu.qb create_debug_options_menu), which the
    // retail pause menu never offers; shown while CD is false - the game's [features] debug_mode
    // (src/engine/sys/debug_mode.h).
    // The block is the pause menu's one gate for the tools of ours and Neversoft's (DEBUG OPTIONS here; DEMOS / STOP
    // RECORDING, PHOTO MODE and RIDE BMX, which demo_menu / photo_menu / thaw_bmx put before DEBUG OPTIONS, inside it):
    // none of them in any career mode - THUG2's story and classic, every ported career (round C3MENU: the ported ones;
    // round CAREERMENU: all of them). Tools_Allowed is the game's one career test (src/engine/sys/tool_gate.h - the same
    // that refuses the tools' keys): by the game mode's flags, not by game, so a career ported later (THUG1's) gets it
    // too. A career's pause menu offers what the source game's retail career pause menu offers - THPS3's (game.qb
    // RefreshGameMenu / Refresh_EndofRunMenu) and THPS4's (gamemenu.qb create_pause_menu) have no tools: their debug
    // items (debug menu, Skip to Restart, Reset Level Goals) only `if ! CD`. Classic's end of run is this menu too.
    const item =
        `${indent}if Tools_Allowed {\n${indent}    if ! CD {\n${indent}        add_roundbar_menu_item ` +
        `text="DEBUG OPTIONS" id=menu_debug_options pad_choose_script=create_debug_options_menu \n${indent}    } \n` +
        `${indent}} \n`;
    text = text.slice(0, options.end()) + item + text.slice(options.end());
    const register = text.indexOf("\n__register_checksums__");
    const at = register >= 0 ? register + 1 : text.length;
    return text.slice(0, at) + LEVEL_EDITOR_SCRIPTS + text.slice(at);
}

// --- the level editor's application window (the game's src/engine/sys/editor_mode.h) ------------------------------

// The pause menu's items that leave the level or reach the front end - CHANGE LEVEL (the game's and the new front end's),
// QUIT, BACK TO CAS, CHANGE PRO, END CURRENT RUN - each made only while LevelEditor_EditorMode is false: in the editor
// mode (the level editor's own window, thug2-editor.exe) the game plays in the level being edited, and the front end
// is never shown. LevelEditor_EditorMode is false without the editor mode (the menu as it was).
export function addEditorModePause(text: string): string {
    const items = "QUIT|CHANGE LEVEL|BACK TO CAS|CHANGE PRO|END CURRENT RUN";
    const guard = (indent: string, item: string) =>
        `\n${indent}if ! LevelEditor_EditorMode {\n${indent}    ${item}${indent}} \n`;
    text = text.replace(
        new RegExp(String.raw`\n( *)(add_roundbar_menu_item text="(?:${items})" [^\n]*\n)`, "g"),
        (_line: string, indent: string, item: string) => guard(indent, item),
    );
    return text.replace(
        new RegExp(String.raw`\n( *)(add_roundbar_menu_item \{text="(?:${items})" \n[\s\S]*?\n\1\} \n)`, "g"),
        (_block: string, indent: string, item: string) => guard(indent, item),
    );
}

// --- the new front end's pause menu items (the game's src/game/front/new_frontend.h) ----------------------------------

const NEW_FRONTEND_PAUSE_SCRIPTS = `script newfe_open {
    NewFrontend_Open <...>
}
script newfe_pause_restart {
    handle_pause_continue <...>
    SpawnScript newfe_pause_restart_after
}
script newfe_pause_restart_after {
    wait 1 gameframe
    ResetSkaters
}
`;

export function addNewFrontendPause(text: string): string {
    // With [features] new_frontend=1 the pause menu is the game's, restyled by the game - so the new front end's own
    // items are made here, each only while NewFrontend_Item says so (false with the new front end off: the menu as
    // it was): RESTART after CONTINUE (free skate: CONTINUE, then ResetSkaters), CHANGE LEVEL opening our level select
    // (NewFrontend_Open screen=levels) in place of the game's, and OPTIONS (ours; its Game options row opens the game's)
    // in place of GAME OPTIONS. A part not found (Anteara Mod's pause menu) is left as it is.
    const continueItem = /\n( *)add_roundbar_menu_item \{text="CONTINUE" \n[\s\S]*?\n\1\} \n/g;
    text = text.replace(
        continueItem,
        (block: string, indent: string) =>
            `${block}${indent}if NewFrontend_Item item=restart {\n${indent}    add_roundbar_menu_item text="RESTART" ` +
            `id=menu_newfe_restart pad_choose_script=newfe_pause_restart \n${indent}} \n`,
    );
    const changeLevel = search(/\n( *)(add_roundbar_menu_item \{text="CHANGE LEVEL" \n[\s\S]*?\n\1\} \n)/, text);
    if (changeLevel) {
        const indent = changeLevel.str(1);
        const wrapped =
            `\n${indent}if NewFrontend_Item item=levels {\n${indent}    add_roundbar_menu_item text="CHANGE LEVEL" ` +
            `id=menu_level_select pad_choose_script=newfe_open pad_choose_params={screen=levels} \n` +
            `${indent}} else {\n${indent}${changeLevel.str(2)}${indent}} \n`;
        text = text.slice(0, changeLevel.start()) + wrapped + text.slice(changeLevel.end());
    }
    const gameOptions = search(
        /\n( *)(add_roundbar_menu_item text="GAME OPTIONS" id=menu_game_options pad_choose_script=create_options_menu \n)/,
        text,
    );
    if (gameOptions) {
        const indent = gameOptions.str(1);
        const wrapped =
            `\n${indent}if NewFrontend_Item item=options {\n${indent}    add_roundbar_menu_item text="OPTIONS" ` +
            `id=menu_newfe_options pad_choose_script=newfe_open pad_choose_params={screen=options} \n` +
            `${indent}} else {\n${indent}    ${gameOptions.str(2)}${indent}} \n`;
        text = text.slice(0, gameOptions.start()) + wrapped + text.slice(gameOptions.end());
    }
    const register = text.indexOf("\n__register_checksums__");
    const at = register >= 0 ? register + 1 : text.length;
    return text.slice(0, at) + NEW_FRONTEND_PAUSE_SCRIPTS + text.slice(at);
}

// The new front end's main menu (with [features] new_frontend=1 the game restyles the game's menus - these say what
// they hold): Career (our menu of THUG2 Story, Classic and THUG Story - not yet), Free Skate, Online, Create, Options
// (ours) and Quit; back from STORY / CLASSIC MODE OPTIONS to Career. (round FONT2) The main menu and the CAREER menu are
// THUG2's own, outside every career: each ends the ported career in play (PortedCareer_End - its progress saved,
// THUG2's back), so its skin, fonts, sounds and skater never stay on THUG2's screens; choosing the career again begins
// it (newfe_ported_career_begin).
const NEW_FRONTEND_MAIN_SCRIPTS = `script newfe_main_menu_items {
    PortedCareer_End
    main_menu_list_item {
        text="CAREER"
        id=menu_newfe_career
        pad_choose_params={new_menu_script=newfe_career_menu hold_camera}
        mark_first_input
        icon=mainicon_story
    }
    main_menu_list_item {
        text="FREE SKATE"
        id=menu_singlesess
        pad_choose_params={new_menu_script=launch_select_skater_menu change_gamemode=change_gamemode_singlesession hold_camera do_loading_logo}
        mark_first_input
        icon=mainicon_score
    }
    main_menu_list_item {
        text="ONLINE"
        id=menu_net
        pad_choose_params={new_menu_script=select_network_play_multi change_gamemode=change_gamemode_net hold_camera do_loading_logo}
        mark_first_input
        icon=mainicon_online
    }
    main_menu_list_item {
        text="CREATE"
        id=menu_createamodes
        pad_choose_params={new_menu_script=create_createamodes_menu change_gamemode=change_gamemode_singlesession hold_camera}
        mark_first_input
        icon=mainicon_mode
    }
    main_menu_list_item {
        text="OPTIONS"
        id=menu_newfe_options
        pad_choose_script=newfe_open
        pad_choose_params={screen=options}
        mark_first_input
        icon=mainicon_options
    }
    main_menu_list_item {
        text="QUIT"
        id=menu_quit
        pad_choose_params={new_menu_script=main_menu_exit_game hold_camera}
        icon=mainicon_mode
    }
}
script newfe_career_menu {
    PortedCareer_End
    make_new_roundbar_menu title="CAREER" pos=(130.0, 100.0) spacing=6 pad_back_script=generic_menu_pad_back pad_back_params={callback=create_main_menu} vmenu_id=newfe_career_vmenu
    add_roundbar_menu_item {
        text="CLASSIC MODE"
        id=menu_classic
        pad_choose_script=gamemode_options_menu_exit
        pad_choose_params={new_menu_script=create_gamemode_options_menu change_gamemode=change_gamemode_classic}
    }
    add_roundbar_menu_item {
        text="STORY MODE"
        id=menu_career
        pad_choose_script=gamemode_options_menu_exit
        pad_choose_params={new_menu_script=create_gamemode_options_menu change_gamemode=change_gamemode_career}
    }
    add_roundbar_menu_item text="EXTRAS" id=menu_newfe_extras not_focusable
    add_roundbar_menu_item text="THUG STORY" id=menu_newfe_thugstory not_focusable
    roundbar_menu_finish build_pause_parts=0
}
script newfe_back_to_career {
    if NewFrontend_Item item=on {
        newfe_career_menu
    } else {
        create_main_menu
    }
}
`;

// (round T3TUT2) A ported level its source game's main menu started straight in free skate (its levels.json entry's
// `main_menu`: {text, later - the texts of the source menu's items after it}): an item of our main menu that starts it
// so - no skater or level select, as THPS3's Tutorials (TutorialLaunch: SetGameType FreeSkate, SetCurrentGameType,
// LevelSelectStartGame level=Load_Tut) - put before the first of the `later` items our menu has (SOURCE_MAIN_ITEMS),
// else before QUIT. The start is the front end's own free-skate start (the engine's start_level.cpp start_free_skate).
export interface MainMenuLevel {
    text: string;
    load: string;
    later: readonly string[];
}
// A source game's main menu item and ours of the same place (lower-case text -> our item's text).
const SOURCE_MAIN_ITEMS: Readonly<Record<string, string>> = {
    career: "CAREER",
    "single session": "FREE SKATE",
    "free skate": "FREE SKATE",
    "network play": "ONLINE",
    "create-a-skater": "CREATE",
    "park editor": "CREATE",
    options: "OPTIONS",
    quit: "QUIT",
};
export const MAIN_MENU_START_LEVEL = "newfe_main_menu_start_level";
const MAIN_MENU_START_LEVEL_SCRIPT = `script ${MAIN_MENU_START_LEVEL} {
    EnableSun
    SetGameType freeskate
    SetCurrentGameType
    level_select_change_level level=<level>
}
`;
export function mainMenuLevels(levels: readonly portedLevels.LevelEntry[]): MainMenuLevel[] {
    const out: MainMenuLevel[] = [];
    for (const entry of levels) {
        const menu = entry.main_menu as { text?: unknown; later?: unknown } | undefined;
        if (menu === undefined || typeof menu.text !== "string") continue;
        const later = Array.isArray(menu.later) ? menu.later.filter((t): t is string => typeof t === "string") : [];
        out.push({ text: menu.text, load: `Load_${portedLevels.loadOf(entry)}`, later });
    }
    return out;
}
function withMainMenuLevels(scripts: string, levels: readonly MainMenuLevel[]): string {
    if (!levels.length) return scripts;
    let text = scripts;
    for (const level of levels) {
        const before =
            level.later.map((t) => SOURCE_MAIN_ITEMS[t.toLowerCase()]).find((t) => t !== undefined) ?? "QUIT";
        const anchor = `    main_menu_list_item {\n        text="${before}"\n`;
        if (text.split(anchor).length !== 2) exitWith(`the new front end's main menu: item ${before} not found once`);
        const item =
            `    main_menu_list_item {\n        text="${level.text.toUpperCase().replaceAll('"', "")}"\n` +
            `        id=menu_newfe_${level.load.toLowerCase()}\n` +
            `        pad_choose_params={new_menu_script=${MAIN_MENU_START_LEVEL} level=${level.load} hold_camera do_loading_logo}\n` +
            "        mark_first_input\n        icon=mainicon_score\n    }\n";
        text = text.replace(anchor, () => item + anchor);
    }
    return text + MAIN_MENU_START_LEVEL_SCRIPT;
}

export function addNewFrontendMain(text: string, levels: readonly MainMenuLevel[] = []): string {
    // The front end's scripts (the standard main menu's): while NewFrontend_Item item=on, add_main_menu_list_items makes
    // our items (newfe_main_menu_items) instead of the game's; STORY / CLASSIC MODE OPTIONS go back to our Career
    // menu; CREATE-A-MODES gets LEVEL EDITOR (NewFrontend_Open screen=editlevels) while NewFrontend_Item item=editor.
    // (round T3TUT2: and the ported levels their game's main menu started - mainMenuLevels)
    const items = "script add_main_menu_list_items {\n";
    if (countOf(text, items) !== 1) exitWith("mainmenu_scripts.qb: add_main_menu_list_items not found once");
    text = replaceFirst(
        text,
        items,
        `${items}    if NewFrontend_Item item=on {\n        newfe_main_menu_items \n        return \n    } \n`,
    );
    const back = "pad_back_params={callback=create_main_menu} vmenu_id=career_options_vmenu";
    if (countOf(text, back) !== 1) exitWith("mainmenu_scripts.qb: create_gamemode_options_menu's back not found once");
    text = replaceFirst(text, back, "pad_back_params={callback=newfe_back_to_career} vmenu_id=career_options_vmenu");
    const create = search(
        /script create_createamodes_menu \{\n[\s\S]*?\n( *)draw_menu_background create_mode \n/,
        text,
    );
    if (!create) exitWith("mainmenu_scripts.qb: create_createamodes_menu's draw_menu_background not found");
    const indent = create.str(1);
    const at = create.end() - `${indent}draw_menu_background create_mode \n`.length;
    const editor =
        `${indent}if NewFrontend_Item item=editor {\n${indent}    add_roundbar_menu_item text="LEVEL EDITOR" ` +
        `id=menu_newfe_editor pad_choose_script=newfe_open pad_choose_params={screen=editlevels} icon=mainicon_cap \n` +
        `${indent}} \n`;
    text = text.slice(0, at) + editor + text.slice(at);
    const register = text.indexOf("\n__register_checksums__");
    const end = register >= 0 ? register + 1 : text.length;
    return text.slice(0, end) + withMainMenuLevels(NEW_FRONTEND_MAIN_SCRIPTS, levels) + text.slice(end);
}

export function addNewFrontendSkateshop(text: string): string {
    // The skate shop's menu (after the skater select): in free skate its Play Level opens our level select while
    // NewFrontend_Item item=levels (Back from it makes the shop's menu again: create_ss_menu). A part not found
    // (Anteara Mod's) is left as it is.
    const play = search(/\n( *)(add_roundbar_menu_item \{text=%"Play Level" \n[\s\S]*?\n\1\} \n)/, text);
    if (!play) return text;
    const indent = play.str(1);
    const wrapped =
        `\n${indent}if NewFrontend_Item item=levels {\n${indent}    add_roundbar_menu_item {text=%"Play Level" ` +
        `id=ss_play_level pad_choose_script=ss_menu_exit pad_choose_params={new_menu_script=newfe_open screen=levels ` +
        `back=create_ss_menu}} \n${indent}} else {\n${indent}${play.str(2)}${indent}} \n`;
    return text.slice(0, play.start()) + wrapped + text.slice(play.end());
}

// --- GAME OPTIONS' CREATE 100% CAS (career_complete.ts; the game's src/game/front/career_complete.h) --------------

export const OPTIONS_MENU_QB = "levels\\mainmenu\\mainmenu_options.qb";

type NsRun = (args: readonly string[]) => overlayBuild.NsResult;
type Decompile = (data: Buffer, name: string) => string;
type Write = (text: string, name: string) => void;

// ntpath.basename / splitext's root
function ntBasename(p: string): string {
    const at = Math.max(p.lastIndexOf("\\"), p.lastIndexOf("/"));
    return at < 0 ? p : p.slice(at + 1);
}

function splitextRoot(p: string): string {
    const sep = Math.max(p.lastIndexOf("\\"), p.lastIndexOf("/"));
    const dot = p.lastIndexOf(".");
    if (dot <= sep) return p;
    // (leading dots of the file name don't start an extension)
    let first = sep + 1;
    while (first < dot && p[first] === ".") first++;
    return first === dot ? p : p.slice(0, dot);
}

const KEYBOARD_QB = "scripts\\engine\\menu\\keyboard.qb";

export function addCreate100Cas(decompile: Decompile, write: Write, pre: string, levels: string): void {
    // The front end's GAME OPTIONS scripts with CREATE 100% CAS: the story's chapters, goals and rewards, the classic
    // goals and every level's gaps read from the game's scripts (Levels.qb's text `levels`, chapter_info,
    // goal_utilities, stats, the level select, and the levels' compiled scripts and node arrays).
    const qbScripts = path.join(pre, "qb_scripts.prx");
    const scriptFile = (name: string): string => decompile(prxFile(qbScripts, name), ntBasename(name));
    const levelScripts = (prefix: string, qb: string, preName: string): string =>
        decompile(prxFile(path.join(pre, `${splitextRoot(preName)}.prx`), qb), `${prefix}_scripts.qb`);
    const levelQbs = (preName: string): Map<string, Buffer> => prxFiles(path.join(pre, `${splitextRoot(preName)}.prx`));
    const data = careerComplete.careerData(
        levels,
        scriptFile("scripts\\game\\menu\\chapter_info.qb"),
        scriptFile("scripts\\game\\goal_utilities.qb"),
        scriptFile("scripts\\game\\menu\\stats.qb"),
        levelScripts,
        scriptFile("scripts\\game\\menu\\gamemenu_levelselect.qb"),
        prxFiles(qbScripts),
        levelQbs,
    );
    const options = decompile(prxFile(path.join(pre, "mainmenu_scripts.prx"), OPTIONS_MENU_QB), "mainmenu_options.qb");
    // (round T3SHOP3: TauntAI's main-menu skater lights the hook front_end_skater_lights - mainmenu_cas.qb defines it)
    const lit = addSkaterLightsHook(options, "TauntAI", "mainmenu_options.qb", false);
    write(careerComplete.optionsMenu(lit, data), OPTIONS_MENU_QB);
    print(`CREATE 100% CAS (GAME OPTIONS):\n${careerComplete.describe(data)}`);
}

// --- the standard main menu (the front_end folder, used while the new front end is on) ---------------------------

// create_main_menu as the game's (mainmenu_scripts.qb), but a roundbar menu (make_new_roundbar_menu /
// add_roundbar_menu_item, as Game Options and Create-A-Modes) where it made the spinning wheel (make_spin_menu: a
// turned VMenu with filler items, a copy of the items, the highlight bar and icon, the wheel's level objects turned
// with it). The menu's ids stay main_menu / main_vmenu (scripts find main_vmenu). The skater, its camera
// (mainmenu_camera02), the wheel's objects, the attract mode timer, the second controller check and the rest are as the
// game's. The items are add_main_menu_items' (the same conditions, ids, scripts and parameters), each chosen through
// main_menu_choose: main_menu_exit without the wheel's spin - a short fade instead, then the item's script. The item
// chosen is focused when the menu comes back (as the game's spin_menu_selected_index). Items the game makes inactive
// (active=0) are shown but not focusable; main_menu_choose doesn't run an inactive item.
// (the scripts: main_menu.ts - made each run from the user's game scripts, our changes stored as edits)

export function standardMainMenu(text: string, look: UnitLookup): string {
    // The front end's scripts with create_main_menu replaced by the standard main menu's (main_menu.ts; the wheel's
    // scripts stay: other scripts call them).
    const start = indexOrThrow(text, "script create_main_menu {");
    const end = indexOrThrow(text, "script spin_menu_init {", start);
    return text.slice(0, start) + mainMenuScripts(look) + text.slice(end);
}

// The top-level { ... } elements of the array `name = [ ... ]` and where the array's [ ... ] is in `text`:
// [elements, offset of '[', offset of ']'].
export function arrayElements(text: string, name: string): [string[], number, number] {
    const found = search(new RegExp(`${reEscape(name)} =`, "i"), text); // (names are checksums: any case)
    if (!found) throw new Error(`${name} not found`);
    const openAt = indexOrThrow(text, "[", found.start());
    const elements: string[] = [];
    let depth = 0;
    let elementStart = 0;
    let i = openAt + 1;
    for (;;) {
        const c = text[i];
        if (c === undefined) throw new RangeError("string index out of range");
        if (c === '"') {
            i = indexOrThrow(text, '"', i + 1);
        } else if (c === "{" || c === "[" || c === "(") {
            if (depth === 0 && c === "{") elementStart = i;
            depth += 1;
        } else if (c === "}" || c === "]" || c === ")") {
            if (depth === 0) return [elements, openAt, i];
            depth -= 1;
            if (depth === 0 && c === "}") elements.push(text.slice(elementStart, i + 1));
        }
        i += 1;
    }
}

export function ns(tool: string | NsRun, ...args: string[]): void {
    // (round OVERLAYADD: a runner - overlay_build.ts nsRunner - keeps its outputs by what they were made from)
    const result = typeof tool === "string" ? spawnSync(tool, args, { maxBuffer: 1 << 30 }) : tool(args);
    if (result.error) throw result.error;
    if (result.status !== 0) {
        exitWith(`ns ${args.join(" ")} failed:\n${textOutput(result.stdout)}${textOutput(result.stderr)}`);
    }
}

async function main(): Promise<number> {
    const { values } = parseCli(USAGE, {
        options: {
            game: { type: "string", default: "C:\\Games\\THUG2\\Game" },
            out: { type: "string" }, // the overlay folder (default: <game>\thug2-decomp-data)
            keep: { type: "string", multiple: true }, // parts of the overlay in use carried into the new one (frontend/fonts)
            ns: { type: "string" }, // NeverScript's ns (default: found - npx thug2-neverscript where / fetch)
            compat: { type: "string", default: "thugpro" }, // none: THUG2's own levels without THUGPRO's edits (TP-42)
            "art-choices": { type: "string" }, // the level select's picture choices (thug2-decomp-art.txt: Q / E), baked in as the art
            "scenic-style": { type: "string", default: "a" }, // the scenic art's filter (scenic_art.ts STYLES), off: the crops
            "frontend-fonts": { type: "string" }, // a folder of .ttf files for the new front end (frontend\fonts)
            // where the ported games are, for their loading pictures (default C:\Games\<GAME>; loading_art.ts)
            thps2: { type: "string" },
            thps3: { type: "string" },
            thps4: { type: "string" },
            thug1: { type: "string" },
            thaw: { type: "string" },
            thp8: { type: "string" },
            // (round OVERLAYADD) the level editor's add (New Level / Import): the overlay made as ever, its checks
            // failing only on what this run brings in - a problem the overlay in use has already is listed, not fatal
            add: { type: "boolean", default: false },
            // nothing kept from earlier runs (overlay_build.ts Memo) and no level file linked: everything made again
            "no-cache": { type: "boolean", default: false },
        },
    });
    const loadingArtOverrides: Partial<Record<loadingArtGames.Game, string>> = {};
    for (const g of loadingArtGames.GAMES) if (values[g]) loadingArtOverrides[g] = values[g];
    const scenicStyle = values["scenic-style"];
    if (!["a", "b", "c", "off"].includes(scenicStyle)) exitWith("--scenic-style is a, b, c or off");
    let game = values.game;
    const tool = requireNs(values.ns);
    // (the install root or the game folder itself: C:\Games\THUG2 -> C:\Games\THUG2\Game - thug2-level-converter-core/lib/install.ts)
    game = resolveInstall(game, "thug2");
    // (round EDSAFE) The overlay is made beside the one in use - in a staging folder the game never reads - and put in its
    // place by one rename only when the whole run has worked (swapOverlay). A run stopped part way (the level editor's
    // Import cancelled, the game closed, a check failing) leaves the overlay in use as it was.
    const live = path.resolve(values.out || path.join(game, "thug2-decomp-data"));
    // (round OVERLAYADD: the files a stopped run had linked - read-only while it went on - writable again first)
    overlayBuild.LinkGuard.recover(overlayBuild.journalOf(live));
    recoverOverlay(live);
    const out = stagingOf(live);
    // (round OVERLAYADD) What earlier runs made, kept by what it was made from (overlay_build.ts): the same output, made
    // only where its inputs are new. The tools' version (the pipeline, its packages, Anteara Mod) is part of each key.
    const useCache = !values["no-cache"];
    const antearaFile = ANTEARA_CANDIDATES.find((f) => fs.existsSync(f));
    const memo = new overlayBuild.Memo(
        useCache ? overlayBuild.cacheOf(live) : null,
        useCache ? overlayBuild.toolsVersion(antearaFile ? [path.dirname(antearaFile)] : []) : "",
    );
    const nsRun = overlayBuild.nsRunner(memo, tool);
    const guard = useCache && isDir(live) ? new overlayBuild.LinkGuard(overlayBuild.journalOf(live)) : null;
    // (the game's Data folder as an input: every file's stamp - the steps kept by what they read of it; not Data\lang,
    // the unpacked game's text tables, which only the .ts twins are made with - in madeWith - and which a converter's
    // sync writes again)
    let dataStampText: string | null = null;
    const dataStamp = (): string => {
        dataStampText ??= overlayBuild.folderStamp(installPath(game, "Data"), new Set(["lang"]));
        return dataStampText;
    };
    // (what an overlay is made with: these tools, this game's files)
    const madeWith = (): string =>
        `${memo.version}\n${dataStamp()}\n${overlayBuild.folderStamp(installPath(game, "Data", "lang"))}\n`;
    // Anteara Mod's install, kept (overlay_kept.ts) when its module has what that needs.
    // (the mod's vehicle scripts are made from THUG1's: values.thug1, default C:\Games\THUG1)
    const installAnteara = (anteara: AntearaMod, edits: ReadonlyMap<string, AntearaEdit>): string | null => {
        const args = { game, out, tool, edits, ...(values.thug1 !== undefined ? { thug1: values.thug1 } : {}) };
        if (!useCache || !anteara.compileTo || !anteara.thug1QbPre || anteara.THUG1_DEFAULT === undefined)
            return anteara.install(game, out, tool, edits, values.thug1);
        const thug1Folder = values.thug1 ?? anteara.THUG1_DEFAULT;
        const inputs = {
            data: dataStamp(),
            thug1: overlayKept.stampOrPlace(anteara.thug1QbPre(thug1Folder), thug1Folder),
            tool: overlayBuild.fileStamp(tool),
        };
        return overlayKept.installAntearaKept(anteara, memo, inputs, args);
    };

    const pre = installPath(game, "Data", "pre");
    const qbScripts = path.join(pre, "qb_scripts.prx");
    const menuScripts = path.join(pre, "mainmenu_scripts.prx");

    // (what the overlay is made from checked before anything is emptied - either way each archive is there: its file,
    // or on an unpacked game the list in its place, whose files are loose in Data - core archive_files)
    const missing = [qbScripts, menuScripts].filter((file) => !archiveExists(file));
    if (missing.length > 0) exitWith(`${missing.join(", ")} not found - nothing was changed`);

    // The folder is ours: made again from nothing (a file left from an earlier layout would still be read).
    if (isDir(live)) {
        const ours = new Set([
            "scripts",
            "levels",
            "front_end",
            "models",
            "anims",
            "skeletons",
            "images",
            "fonts",
            "hd_ui", // (an earlier version's upscaled menu files: emptied with the rest)
            "frontend",
        ]);
        if (!fs.existsSync(path.join(live, MARKER)) && !fs.readdirSync(live).every((name) => ours.has(name))) {
            exitWith(`${live} has files this tool didn't make: not replacing it`);
        }
    }
    fs.rmSync(out, { recursive: true, force: true }); // (a staging folder an earlier run left when it was stopped)
    fs.mkdirSync(out, { recursive: true });
    const marker = path.join(out, MARKER);
    // (what this run doesn't make but the overlay in use has, carried over - the editor's Import: frontend/fonts)
    for (const part of values.keep ?? []) {
        const from = path.join(live, ...part.split(/[\\/]/));
        if (!isDir(from)) continue;
        fs.cpSync(from, path.join(out, ...part.split(/[\\/]/)), { recursive: true });
        print(`kept ${part} from ${live}`);
    }
    writeText(
        marker,
        "Made by tools/pipeline/menu_level/make_menu_level.ts from the game's files; emptied and made again on each run.\n",
    );

    const work = fs.mkdtempSync(path.join(os.tmpdir(), "tmp"));
    let placed = false; // (the staging folder is the overlay now: nothing to clear away)
    // A few of the game's scripts hold single-byte (code page) characters that aren't UTF-8 - net.qb's keyboard has "¦"
    // (0xA6): those are read and written back byte for byte (latin1), so the game gets its own bytes again.
    const singleByte = new Set<string>();
    try {
        const decompile: Decompile = (data, name) => {
            const file = path.join(work, name);
            fs.writeFileSync(file, data);
            ns(nsRun, "-d", file, "-o", `${file}.ns`);
            const bytes = fs.readFileSync(`${file}.ns`);
            try {
                return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/\r\n?/g, "\n");
            } catch {
                singleByte.add(name.toLowerCase());
                return decodeLatin1(bytes).replace(/\r\n?/g, "\n");
            }
        };
        const write: Write = (text, name) => {
            const file = path.join(work, `new_${name.replaceAll(/[\\/]/g, "_")}.ns`);
            if (singleByte.has(path.win32.basename(name).toLowerCase())) {
                fs.writeFileSync(file, encodeLatin1(text.replaceAll("\n", "\r\n")));
            } else {
                writeText(file, text);
            }
            const target = path.join(out, ...name.split(/[\\/]/));
            fs.mkdirSync(path.dirname(target), { recursive: true });
            ns(nsRun, "-c", file, "-o", target, "-targetGame", "thug2");
            // (`NOT` is no keyword of NeverScript: `if NOT X` would compile to a call of a script NOT, which never
            // negates - every script this tool writes passes here, so none may hold one; round T3LOAD3)
            const nots = countNegations(fs.readFileSync(target)).notNames;
            if (nots) exitWith(`${target}: ${nots} name(s) NOT - NeverScript negates with !, not NOT`);
            print("wrote", target);
        };

        const levels = decompile(prxFile(qbScripts, "scripts\\game\\levels.qb"), "Levels.qb");
        const shop = decompile(prxFile(menuScripts, "levels\\mainmenu\\mainmenu.qb"), "mainmenu.qb");
        const frontEnd = decompile(
            prxFile(menuScripts, "levels\\mainmenu\\mainmenu_scripts.qb"),
            "mainmenu_scripts.qb",
        );
        const select = decompile(prxFile(qbScripts, "scripts\\game\\menu\\gamemenu_levelselect.qb"), "levelselect.qb");
        const pause = decompile(prxFile(qbScripts, "scripts\\game\\menu\\gamemenu_pause.qb"), "pause.qb");

        // Always: the playable skate shop; and the converted levels when the converters have made them.
        const ported = portedLevels.loadManifest(game);
        // The ported careers (ported_careers.ts): none converted - the files below as before.
        const careers = portedCareers.loadCareers(game);
        // (round CAREERPHYSICS) each career's game's physics and its stats' indexes (career_physics.ts)
        for (const line of portedCareers.addPhysics(careers, prxFile(qbScripts, PHYSICS_QB))) print(line);
        // (round CAREERMOVES) each career's game's tricks and moves (career_tricks.ts, career_moves.ts); the scripts its
        // tricks need that THUG2 hasn't, as NeverScript (the file's checksum names dropped: the text names them)
        const scriptsAsNs = (scripts: ReadonlyMap<number, Uint8Array>, names: ReadonlyMap<number, string>): string => {
            const text = decompile(scriptPort.appendScripts(Buffer.from([0]), scripts, names), "career_tricks.qb");
            const register = text.indexOf("\n__register_checksums__");
            return `${register >= 0 ? text.slice(0, register) : text}\n`;
        };
        for (const line of portedCareers.addMoves(
            careers,
            prxFile(qbScripts, PHYSICS_QB),
            game,
            scriptsAsNs,
            loadingArtGames.findInstalls(loadingArtOverrides),
        ))
            print(line);
        // (round CAREERANIMS) the careers' tricks' own animations, retargeted onto THUG2's skater (career_anims.ts)
        // (round OVERLAYADD: the files the overlay in use has with the same bytes linked from it - overlay_build.ts)
        const place = guard ? overlayBuild.linkedPlace(out, live, guard) : overlayBuild.writePlace;
        for (const line of portedCareers.writeCareerAnims(careers, out, place)) print(line);
        // (round T3TUT3) the ported levels' brought tricks' clips - their game's skater clips retargeted onto THUG2's
        // skater, loaded by the levels' load_level_anims (level_trick_clips.ts); the load scripts go into Levels.qb
        let levelClipScripts = "";
        if (ported) {
            const made = levelTrickClips.buildLevelClips(
                ported.levels,
                loadingArtGames.findInstalls(loadingArtOverrides),
                game,
            );
            for (const built of made.built) {
                print(`ported levels' tricks: ${levelTrickClips.writeLevelClips(built, out)} animation files`);
                levelClipScripts += built.script;
            }
            for (const line of made.report) print(line);
        }
        // (round CAREERCAS) the careers' own Create-a-Skater: their game's parts, pros and options (career_cas.ts)
        for (const line of portedCareers.addCas(
            careers,
            game,
            decompile,
            scriptsAsNs,
            loadingArtGames.findInstalls(loadingArtOverrides),
        ))
            print(line);
        for (const line of portedCareers.writeCareerCas(careers, out)) print(line);

        // The ported levels' own games' loading pictures (loading_art.ts): images\loadscrn_<game>_<level>.img.xbx, named
        // in their loading_screen (so also in levels.json's art).
        const loadingArt = ported
            ? loadingArtGames.buildArt(
                  loadingArtGames.findInstalls(loadingArtOverrides),
                  new Set(ported.levels.map((e) => `load_${portedLevels.loadOf(e)}`.toLowerCase())),
                  memo.keep(),
              )
            : null;
        if (loadingArt) {
            loadingArtGames.writeArt(out, loadingArt);
            for (const line of loadingArt.lines) print(`loading screens: ${line}`);
        }
        // THPS4's career HUD sprite (ported_career_hud.ts), for a career with money: its goal points and cash panel.
        if (careers.some((c) => c.cash !== undefined)) {
            const hud = portedCareerHud.writeCashPanel(out, loadingArtGames.findInstalls(loadingArtOverrides).thps4);
            if (hud.length) print(`career HUD: ${hud.join(", ")} (THPS4's cash_goal picture)`);
        }
        // (round CAREERHUD) Each career's HUD in its source game's look (ported_career_hud.ts): the profile of each game
        // from its install, its pictures and fonts into the overlay, its scripts and data with the careers.
        {
            const installs = loadingArtGames.findInstalls(loadingArtOverrides);
            const huds = portedCareers.addHud(careers, (g) =>
                portedCareerHud.hudProfile(g, installs[g.toLowerCase() as loadingArtGames.Game]),
            );
            for (const line of huds.report) print(line);
            for (const profile of huds.profiles) {
                const files = portedCareerHud.writeHud(out, profile);
                print(`career HUD: ${profile.game}'s - ${files} pictures and fonts`);
            }
        }
        // (round T1GAP5) Each career's own fonts under its HUD scripts' names (ported_career_hud.ts writeCareerFonts):
        // into the overlay, named in the career's entry.
        {
            const installs = loadingArtGames.findInstalls(loadingArtOverrides);
            for (const line of portedCareers.addFonts(careers, (g) =>
                portedCareerHud.writeCareerFonts(out, g, installs[g.toLowerCase() as loadingArtGames.Game]),
            ))
                print(line);
        }
        // (round UISKATER) Each career's menu skin (career_skin.ts): its game's menu fonts and sounds into the overlay,
        // named in the career's entry.
        {
            const installs = loadingArtGames.findInstalls(loadingArtOverrides);
            const skins = portedCareers.addSkin(careers, (g) =>
                careerSkin.careerSkin(g, installs[g.toLowerCase() as loadingArtGames.Game]),
            );
            for (const line of skins.report) print(line);
            for (const skin of skins.skins) {
                for (const line of skin.report) print(line);
                print(`career menu skin: ${skin.game}'s - ${careerSkin.writeSkin(out, skin)} fonts and sounds`);
            }
        }
        // (round SRCDEFS) every career's own game's definitions of the names its code reaches (career_definitions.ts) -
        // after its other parts (trick set, Create-a-Skater, HUD): what they install is theirs
        // (round FSPAUSE2) and of the names the scripts the overlay injects into the career reach (its cheats, its
        // Create-a-Skater screens, its front-end layer): compiled as levels.qb is, for their bodies
        const compileNs = (text: string): Uint8Array => {
            const file = path.join(work, "career_injected.ns");
            writeText(file, text);
            ns(nsRun, "-c", file, "-o", `${file}.qb`, "-targetGame", "thug2");
            return fs.readFileSync(`${file}.qb`);
        };
        for (const line of portedCareers.addSourceDefinitions(careers, game, decompile, scriptsAsNs, compileNs))
            print(line);
        for (const line of portedCareers.writeSourceDefinitions(careers, out)) print(line);
        // (round T3COMP) THPS3's fonts for its messages (ported_career_hud.ts writeMessageFonts): wherever THPS3's levels
        // are - career or free skate - their messages load them; without them a message would have no font.
        {
            const thps3Levels =
                ported?.levels.filter((e) => e.staging?.toLowerCase() === "thug2-decomp-thps3").length ?? 0;
            const written = portedCareerHud.writeMessageFonts(
                out,
                loadingArtGames.findInstalls(loadingArtOverrides).thps3,
            );
            if (written) print(`message fonts: ${written} of THPS3's (fonts\\${portedCareerHud.MESSAGE_FONT_PREFIX}*)`);
            else if (thps3Levels)
                exitWith(
                    `${thps3Levels} THPS3 level(s) staged but no THPS3 install found: their messages' fonts can't be written (--thps3)`,
                );
        }
        // (round GOALTRICKS 2) Each career's own screen pictures (ported_career_hud.ts writeCareerPictures): the source
        // game's, for the career's PortedCareer_LoadTexture.
        for (const game of new Set(careers.map((c) => c.game.toUpperCase()))) {
            const install =
                loadingArtGames.findInstalls(loadingArtOverrides)[game.toLowerCase() as loadingArtGames.Game];
            const written = portedCareerHud.writeCareerPictures(out, game, install);
            if (written)
                print(`career pictures: ${written} of ${game}'s (images\\${portedCareerHud.picturesFolder(game)})`);
        }
        // The same pictures without their text for the new level select (frontend_art.ts): images\frontend_art_<game>_<level>
        // .img.xbx, named in levels.json's art only - Levels.qb's loading_screen keeps the original picture.
        const frontArt = ported
            ? frontendArt.buildFrontArt(
                  loadingArtGames.findInstalls(loadingArtOverrides),
                  new Set(ported.levels.map((e) => `load_${portedLevels.loadOf(e)}`.toLowerCase())),
                  memo.keep(),
              )
            : null;
        if (frontArt) {
            frontendArt.writeFrontArt(out, frontArt);
            for (const line of frontArt.lines) print(`front end art: ${line}`);
        }
        // The scenic art (scenic_art.ts): a filtered picture of the level itself, in place of the crop, for the levels
        // with a chosen capture in the cache.
        const frontArtMap = new Map(frontArt?.art ?? []);
        const artVariants = new Map<string, string[]>();
        const artLabels = new Map<string, string[]>();
        // The decided pictures (art_picks.json: a scenic picture or the shared placeholder per level) ...
        const artPicks = artPicksFile.readPicks();
        // ... and the level select's saved choices (Q / E) from --art-choices, which override them per level.
        const choicesFile = values["art-choices"];
        const artChoices = choicesFile
            ? scenicArt.parseArtChoices(fs.readFileSync(choicesFile, "utf-8"))
            : new Map<string, number>();
        if (artChoices.size) print(`scenic art: ${artChoices.size} picture choices from ${choicesFile}`);
        if (ported && scenicStyle !== "off") {
            const loads = new Set(ported.levels.map((e) => `load_${portedLevels.loadOf(e)}`.toLowerCase()));
            for (const g of loadingArtGames.GAMES) {
                if (!fs.existsSync(scenicArt.spotsFile(g))) continue;
                const scenic = scenicArt.buildScenicArt(
                    g,
                    loads,
                    scenicStyle as scenicArt.Style,
                    (load) => frontendArt.frontArtName(g, load),
                    artChoices,
                    artPicks,
                    memo.keep(),
                );
                fs.mkdirSync(path.join(out, "images"), { recursive: true });
                for (const [name, data] of scenic.images)
                    fs.writeFileSync(path.join(out, "images", `${name}.img.xbx`), data);
                for (const [load, name] of scenic.art) frontArtMap.set(load, name);
                for (const [load, names] of scenic.variants) artVariants.set(load, names);
                for (const [load, labels] of scenic.labels) artLabels.set(load, labels);
                for (const line of scenic.lines) print(`scenic art: ${line}`);
            }
            // THUG2's own levels too (the front end's art only; the real loading screens stay THUG2's)
            if (fs.existsSync(scenicArt.spotsFile("thug2"))) {
                const scenic = scenicArt.buildScenicArt(
                    "thug2",
                    null,
                    scenicStyle as scenicArt.Style,
                    (load) => `frontend_art_thug2_${load.replace(/^load_/, "")}`,
                    artChoices,
                    artPicks,
                    memo.keep(),
                );
                fs.mkdirSync(path.join(out, "images"), { recursive: true });
                for (const [name, data] of scenic.images)
                    fs.writeFileSync(path.join(out, "images", `${name}.img.xbx`), data);
                for (const [load, name] of scenic.art) frontArtMap.set(load, name);
                for (const [load, names] of scenic.variants) artVariants.set(load, names);
                for (const [load, labels] of scenic.labels) artLabels.set(load, labels);
                for (const line of scenic.lines) print(`scenic art: ${line}`);
            }
        }
        // The levels decided "not happy": one shared placeholder picture (art_picks.ts), as the level's picture and loading screen.
        const placeholderLoads = [...artPicks]
            .filter(([load, p]) => p.placeholder && !artChoices.has(load))
            .map(([l]) => l);
        if (placeholderLoads.length) {
            const placeholder = artPicksFile.placeholderArt();
            fs.mkdirSync(path.join(out, "images"), { recursive: true });
            fs.writeFileSync(
                path.join(out, "images", `${artPicksFile.PLACEHOLDER_ART}.img.xbx`),
                placeholder.nativeFile,
            );
            for (const load of placeholderLoads) {
                frontArtMap.set(load, artPicksFile.PLACEHOLDER_ART);
                artVariants.delete(load);
                artLabels.delete(load);
            }
            print(`scenic art: ${placeholderLoads.length} levels on the placeholder picture`);
        }
        // (round FEHOME) THUG2's front end at home in THPS4's skate shop when it's converted (home_front_end.ts)
        const homeEntry = portedLevels
            .loadManifest(game)
            ?.levels.find((e) => e.level.toLowerCase() === homeFrontEnd.HOME_LEVEL);
        const homeMissing =
            homeEntry === undefined
                ? [`no converted ${homeFrontEnd.HOME_LEVEL}`]
                : homeFrontEnd.missingFromLevel(
                      path.join(game, homeEntry.staging ?? "", "levels", homeFrontEnd.HOME_LEVEL),
                  );
        const home = homeMissing.length === 0;
        // (round SHOPNAME) the converted levels by their source games' names
        const renamed = (ported?.levels ?? []).flatMap((e) =>
            e.folder === undefined ? [] : [{ load: `Load_${portedLevels.loadOf(e)}`, folder: e.folder }],
        );
        const overlayLevels = (text: string): string => {
            text = addSkateshopLevel(text);
            text = ported ? portedLevels.addToLevels(text, ported) : text;
            text = sourceNames.addSourceNames(text, renamed); // (round SHOPNAME; before the home front end copies it)
            text = portedCareers.addToLevels(text, careers);
            if (levelClipScripts) text = levelTrickClips.withScripts(text, levelClipScripts); // (round T3TUT3)
            if (home) text = homeFrontEnd.addHomeFrontEnd(text).text;
            return loadingArt ? loadingArtGames.applyLoadingScreens(text, loadingArt.art) : text;
        };
        const overlayLoadingScreens = (text: string): string =>
            home ? homeFrontEnd.addHomeLoadingScreens(text).text : text;
        if (home) {
            const levelsNow = portedCareers.addToLevels(
                ported ? portedLevels.addToLevels(addSkateshopLevel(levels), ported) : addSkateshopLevel(levels),
                careers,
            );
            for (const line of homeFrontEnd.addHomeFrontEnd(levelsNow).lines) print(`home front end: ${line}`);
            const loading = homeFrontEnd.addHomeLoadingScreens(
                decompile(prxFile(qbScripts, homeFrontEnd.LOADING_SCREENS_QB), "loading_screens.qb"),
            );
            for (const line of loading.lines) print(`home front end: ${line}`);
            write(loading.text, homeFrontEnd.LOADING_SCREENS_QB);
        } else print(`home front end: not made (${homeMissing.join(", ")}) - THUG2's main-menu level kept`);
        let levelsWithShop = overlayLevels(levels);
        // Every level's loading screen is its level select picture (loading_select.ts): images\loadscrn_sel_<load>__<original>
        // .img.xbx, named in its loading_screen ([features] level_select_loading_screens=0: the game loads the original).
        const selectScreens = loadingSelect.buildSelectScreens(out, levelsWithShop, frontArtMap);
        loadingSelect.writeSelectScreens(out, selectScreens);
        for (const line of selectScreens.lines) print(`loading screens: ${line}`);
        levelsWithShop = loadingSelect.applySelectScreens(levelsWithShop, selectScreens.screens);
        if (ported) {
            // (round OVERLAYADD: as core's installFiles, each level's files linked from the overlay in use where it
            // holds the same copy - overlay_build.ts installLevelFiles)
            const installed = overlayBuild.installLevelFiles(game, out, isDir(live) ? live : null, guard);
            print(
                `Converted levels (THPS4 / THUG1): ${ported.levels.length} added to the level select; copied ${installed.join(", ")}`,
            );
            // (round T1CUT2) the careers' cutscenes' stand-ins on the career skater's rig (career_cutscenes.ts)
            for (const line of portedCareers.writeCareerCutscenes(careers, out)) print(line);
        }
        write(levelsWithShop, "scripts/game/Levels.qb");
        const overlayGameModes = (text: string): string => portedCareers.addToGameModes(text, careers);
        const overlayClassicMenu = (text: string): string => portedCareers.addToClassicMenu(text, careers);
        const overlayTimedScoreRun = (text: string): string => portedCareers.addToTimedScoreRun(text, careers);
        const overlayCompetition = (text: string): string => portedCareers.addToCompetition(text, careers);
        const overlayPanelStuff = (text: string): string => portedCareers.addToPanelStuff(text, careers);
        if (careers.length) {
            write(
                overlayGameModes(decompile(prxFile(qbScripts, portedCareers.GAME_MODES_QB), "gamemode.qb")),
                portedCareers.GAME_MODES_QB,
            );
            write(
                overlayClassicMenu(
                    decompile(prxFile(qbScripts, portedCareers.CLASSIC_MENU_QB), "classic_mode_menu.qb"),
                ),
                portedCareers.CLASSIC_MENU_QB,
            );
            write(
                overlayTimedScoreRun(
                    decompile(prxFile(qbScripts, portedCareers.TIMED_SCORE_RUN_QB), "goal_timed_score_run.qb"),
                ),
                portedCareers.TIMED_SCORE_RUN_QB,
            );
            write(
                // (a loose file of the game's - not in qb_scripts.prx, not in qdir.txt)
                overlayCompetition(
                    decompile(
                        fs.readFileSync(installPath(game, "Data", ...portedCareers.COMPETITION_QB.split("\\"))),
                        "goal_competition.qb",
                    ),
                ),
                portedCareers.COMPETITION_QB,
            );
            if (portedCareers.panelStuffChanged(careers)) {
                // (round C4CASH: the HUD's goal points with the career's cash; round CAREERHUD: the HUD scripts a
                // career's HUD profile has its own of)
                write(
                    overlayPanelStuff(decompile(prxFile(qbScripts, portedCareers.PANEL_STUFF_QB), "panelstuff.qb")),
                    portedCareers.PANEL_STUFF_QB,
                );
            }
            if (portedCareers.gapMenuChanged(careers)) {
                // (round FONT2: THUG2's first-gap message - a career whose game had none runs its profile's)
                write(
                    portedCareers.addToGapMenu(
                        decompile(prxFile(qbScripts, portedCareers.GAP_MENU_QB), "gap_menu.qb"),
                        careers,
                    ),
                    portedCareers.GAP_MENU_QB,
                );
            }
            if (portedCareers.goalUtilitiesChanged(careers)) {
                // (round PHYS24: THUG2's GoalManager_ShowGoalPoints / HideGoalPoints - a career whose game had its own
                // goal-points panel runs its profile's)
                write(
                    portedCareers.addToGoalUtilities(
                        decompile(prxFile(qbScripts, portedCareers.GOAL_UTILITIES_QB), "goal_utilities.qb"),
                        careers,
                    ),
                    portedCareers.GOAL_UTILITIES_QB,
                );
            }
            print(`Ported careers: ${careers.map((c) => `${c.id} (${c.levels.length} levels)`).join(", ")}`);
        }
        write(skateshopNodes(shop), "levels/skateshop/skateshop.qb");
        // The level select in sections, one per game, with stars and signs for our levels (level_select.ts).
        const byGame = new Map<string, portedLevels.Manifest>();
        for (const entry of ported?.levels ?? []) {
            const staging = String(entry.staging);
            let manifest = byGame.get(staging);
            if (manifest === undefined) {
                manifest = { levels: [] };
                byGame.set(staging, manifest);
            }
            manifest.levels.push(entry);
        }
        // (another converter's staging folder - not one of this project's: a section of its own, titled by its
        // levels.json's `title`)
        const known = new Set<string>(portedLevels.STAGINGS);
        const others = [...byGame]
            .filter(([staging]) => !known.has(staging))
            .map(([staging, manifest]) =>
                levelSelect.otherGame(
                    staging,
                    manifest,
                    portedLevels.readManifest(path.join(game, staging, portedLevels.MANIFEST))?.title,
                ),
            );
        const sectionList = levelSelect.sections(
            {
                thps4: byGame.get("thug2-decomp-thps4"),
                thug1: byGame.get("thug2-decomp-thug1"),
                thps3: byGame.get("thug2-decomp-thps3"),
                thps2: byGame.get("thug2-decomp-thps2"),
                thaw: byGame.get("thug2-decomp-thaw"),
                thp8: byGame.get("thug2-decomp-thp8"),
                thpg: byGame.get("thug2-decomp-thpg"),
            },
            others,
        );
        // Levels with no place get a map of themselves in place of the globe (a level not converted keeps the globe).
        const maps = levelMap.attachMaps(game, sectionList, print, memo.keep());
        const mapNames = levelMap.mapTextures(sectionList);

        const overlaySelect = (text: string): string =>
            portedCareers.addToLevelSelect(
                levelSelect.editLevelSelect(dropUninstalledDefault(addSkateshopSign(text), game), sectionList),
                careers,
            );
        const overlaySprites = (text: string): string => levelSelect.editSprites(text, sectionList);
        const selectText = overlaySelect(select);
        write(selectText, "scripts/game/menu/gamemenu_levelselect.qb");
        // The game's new front end ([features] new_frontend - src/game/front/new_frontend.h): the same sections as data.
        const feSections = frontendLevels.frontendSections(
            sectionList,
            selectText,
            levelsWithShop,
            frontArtMap,
            artVariants,
            artLabels,
        );
        for (const sec of feSections)
            for (const lv of sec.levels)
                if (!artPicks.has(lv.load.toLowerCase())) print(`scenic art: no pick for ${sec.id}/${lv.name}`);
        const feFile = path.join(out, frontendLevels.FRONTEND_LEVELS);
        fs.mkdirSync(path.dirname(feFile), { recursive: true });
        fs.writeFileSync(feFile, frontendLevels.frontendJson(feSections));
        print(`new front end: ${feFile} (${feSections.map((sec) => `${sec.tab} ${sec.levels.length}`).join(", ")})`);
        // (default: the design's OFL fonts in fonts/ - Anton, IBM Plex Mono / Sans; THIRD_PARTY_NOTICES.md)
        const defaultFonts = path.join(PIPELINE, "fonts");
        const fontSource = values["frontend-fonts"] ?? (fs.existsSync(defaultFonts) ? defaultFonts : undefined);
        if (fontSource) {
            const fontDir = path.join(out, "frontend", "fonts");
            fs.mkdirSync(fontDir, { recursive: true });
            const fonts = fs.readdirSync(fontSource).filter((name) => name.toLowerCase().endsWith(".ttf"));
            for (const name of fonts) fs.copyFileSync(path.join(fontSource, name), path.join(fontDir, name));
            print(`new front end fonts: ${fonts.join(", ") || "none"} into ${fontDir}`);
        }
        const sprites = decompile(prxFile(qbScripts, "scripts\\game\\menu\\sprites.qb"), "sprites.qb");
        write(overlaySprites(sprites), "scripts/game/menu/sprites.qb");
        const frame = prxFile(path.join(pre, "Levelselect.prx"), levelSelect.levelSelectIcons.FRAME_SOURCE);
        print(`level select signs: ${levelSelect.writeSigns(frame, sectionList, out, memo.keep()).join(", ")}`);
        print(`level select maps: ${levelMap.writeMaps(out, maps, mapNames, memo.keep()).join(", ")}`);
        print(levelSelect.describe(sectionList));
        const testlevel = decompile(
            prxFile(path.join(pre, "TestLevel_scripts.prx"), "levels\\testlevel\\testlevel.qb"),
            "TestLevel.qb",
        );
        write(testlevelNodes(testlevel), "levels/TestLevel/TestLevel.qb");
        // Always: the level editor's scripts (the game's editor mode runs them), DEBUG OPTIONS and the
        // new front end's items (its [features] new_frontend), the DEMOS menu (demo_menu.ts), PHOTO MODE (photo_menu.ts).
        // (and THAW's BMX's RIDE BMX when its staging folder is there - tools/pipeline/thaw_bmx/install.ts)
        const pauseMenu = thawBmxInstall.addPauseItem(
            addEditorModePause(
                addNewFrontendPause(
                    addPhotoMenu(
                        addDemoMenu(
                            addLevelEditor(
                                portedCareers.addCareerPauseExitMusic(portedCareers.addCareerPauseItems(pause)),
                            ),
                        ),
                    ),
                ),
            ),
            game,
        );
        // (a ported career's pause menu: its source game's list - last, so the passes above leave its items alone)
        write(careers.length ? addCareerPauseMenu(pauseMenu) : pauseMenu, "scripts/game/menu/gamemenu_pause.qb");
        if (careers.length) {
            // (EDIT TRICKS mid-run in a career whose source menu edits there)
            // (round B19FIX: and its way back to the career's menu that opened it - ported_careers.ts
            // addCareerScreenReturns)
            write(
                portedCareers.addCareerScreenReturnsIn(
                    addEditTricksMidRun(decompile(prxFile(qbScripts, EDIT_TRICKS_QB), "edit_tricks_menu.qb")),
                    EDIT_TRICKS_QB,
                ),
                EDIT_TRICKS_QB,
            );
        }

        // Always: YOUR OPTIONS one menu for every career, its GAME PROGRESS and VIEW STATS the active career's own
        // (career_menus.ts - a ported career's progress on the new front end's progress screen), and RESET LEVEL GOALS
        // where the career keeps a record of its rewards (round CAREERRESET).
        write(
            careerMenus.addCareerRules(
                careerMenus.addResetLevelGoals(
                    careerMenus.scopeYourOptions(
                        // (round B19FIX: its screens' ways back to a career's menu - set_pro_skater)
                        portedCareers.addCareerScreenReturnsIn(
                            decompile(prxFile(qbScripts, careerMenus.YOUR_OPTIONS_QB), "gamemenu.qb"),
                            careerMenus.YOUR_OPTIONS_QB,
                        ),
                    ),
                ),
            ),
            careerMenus.YOUR_OPTIONS_QB,
        );
        // Always: the stats screen's tests of where the stats are - the game's StatsInCareer (career_menus.ts, round
        // C4GOALS: a ported career that owns its stats on career rules, THPS4's, gets classic's screen).
        write(
            // (round T3CAS5: and its way back to a career Create-a-Skater's pages - ported_careers.ts addCasStatsReturn)
            // (round B19FIX: and back to the career's menu that opened it - ported_careers.ts addCareerScreenReturns)
            portedCareers.addCareerScreenReturnsIn(
                portedCareers.addCasStatsReturn(
                    careerMenus.scopeStatsMenu(
                        careerMenus.addStatFloor(
                            decompile(prxFile(qbScripts, careerMenus.STATS_QB), "gamemenu_stats.qb"),
                        ),
                    ),
                ),
                careerMenus.STATS_QB,
            ),
            careerMenus.STATS_QB,
        );
        // (round CAREERRULES: a reminder at a run's start while stat points the career's rules gave back are unspent)
        write(
            careerMenus.addStatsReminder(decompile(prxFile(qbScripts, careerMenus.GAMEFLOW_QB), "gameflow.qb")),
            careerMenus.GAMEFLOW_QB,
        );
        write(
            careerMenus.addCareerProgress(
                decompile(prxFile(qbScripts, careerMenus.GAME_PROGRESS_QB), "game_progress_menu.qb"),
            ),
            careerMenus.GAME_PROGRESS_QB,
        );
        // Always: the skate shop's menu with the new front end's Play Level (its [features] new_frontend).
        write(
            // (round T3CAS4: and its way back to a ported career's list - ported_careers.ts addCareerMenuReturnSkateshop)
            portedCareers.addCareerMenuReturnSkateshop(
                addNewFrontendSkateshop(decompile(prxFile(qbScripts, portedCareers.SKATESHOP_QB), "skateshop.qb")),
            ),
            "scripts\\game\\menu\\skateshop.qb",
        );
        // Always: the on-screen keyboard as a QWERTY keyboard (keyboard_qwerty.ts; both front ends use the game's script),
        // made from the game's script with PartyMod's patch applied - the game doesn't patch an overlay's copy, and
        // without the patch the PC keyboard is a text box with no keys. Not the file the patch is for: the game's own
        // left (patched by the game as it loads it - A to Z).
        // (its foreign letters are not UTF-8: read and written as Latin-1, byte for byte)
        let keyboardEdit: ((text: string) => string) | null = null;
        {
            const original = prxFile(qbScripts, KEYBOARD_QB);
            const patched = partyModKeyboard(original);
            if (!patched) {
                print(
                    `${KEYBOARD_QB}: not the file PartyMod's keyboard patch is for - the game's own left (no QWERTY)`,
                );
            } else {
                const textOf = (data: Uint8Array, name: string): string => {
                    const file = path.join(work, name);
                    fs.writeFileSync(file, data);
                    ns(nsRun, "-d", file, "-o", `${file}.ns`);
                    return decodeLatin1(fs.readFileSync(`${file}.ns`)).replace(/\r\n?/g, "\n");
                };
                const gameText = textOf(original, "keyboard.qb");
                const patchedText = textOf(patched, "keyboard_partymod.qb");
                const edited = path.join(work, "new_keyboard.ns");
                fs.writeFileSync(edited, encodeLatin1(contentsChangedKeyboard(qwertyKeyboard(patchedText))));
                const target = path.join(out, ...KEYBOARD_QB.split("\\"));
                fs.mkdirSync(path.dirname(target), { recursive: true });
                ns(nsRun, "-c", edited, "-o", target, "-targetGame", "thug2");
                print("wrote", target);
                // (Anteara Mod's, made from the loose script: PartyMod's changed scripts put in, then the QWERTY rows;
                // left as the mod has it where the mod changed one of those scripts)
                keyboardEdit = (text: string): string => {
                    const keys = partyModScripts(text, gameText, patchedText);
                    if (keys === null) {
                        print(`Anteara Mod: ${KEYBOARD_QB} changes a script PartyMod's patch changes - left as it is`);
                        return text;
                    }
                    return contentsChangedKeyboard(qwertyKeyboard(keys));
                };
            }
        }
        // Always: GAME OPTIONS' CREATE 100% CAS (the game's [features] create_100_cas decides whether it shows).
        addCreate100Cas(decompile, write, pre, levels);
        // Always (round CAREERCAS2): Edit Skater's categories read from the list edit_skater_categories - THUG2's own,
        // made from its menu script; a ported career's Create-a-Skater set puts its game's list there (career_cas.ts).
        {
            const cas = careerCasMenu.categoriesMenu(
                decompile(
                    prxFile(path.join(pre, "mainmenu_scripts.prx"), careerCasMenu.CAS_MENU_QB),
                    "mainmenu_cas.qb",
                ),
            );
            // (round BATCH20: and the category bar's icons the list cas_category_icons - a career's set has its game's)
            const bar = careerCasMenu.categoryBar(cas.text);
            // (round T3CAS4: and Create-a-Skater's exit back to a ported career's list when its row opened it)
            write(portedCareers.addCareerMenuReturnCas(bar.text), careerCasMenu.CAS_MENU_QB);
            print(`Edit Skater: THUG2's ${cas.categories} categories made the list ${careerCasMenu.CATEGORIES}`);
            print(`Edit Skater: the category bar's ${bar.icons} icons made the list ${careerCasMenu.CATEGORY_ICONS}`);
        }
        // Always: THUGPRO's host flags and the scripts its hosts run on their players' games (thugpro_net.ts, TP-R17) -
        // its tag scoring, host rules, auto-server messages - and our host's Scoring option.
        for (const [file, edit] of thugproNet.EDITS)
            write(edit(decompile(prxFile(qbScripts, file), path.win32.basename(file))), file);
        // The ports' own people (thug2-level-converter-core/level_port/ped_models.ts): their CAS parts and profiles added to THUG2's lists.
        const peds = pedModels.readAdditions(game);
        const pedEdits = new Map<string, (text: string) => string>();
        if (!pedModels.empty(peds)) {
            pedEdits.set("scripts\\cas_ped_m.qb", pedModels.casEdit(peds, "cas_ped_m"));
            pedEdits.set("scripts\\cas_ped_f.qb", pedModels.casEdit(peds, "cas_ped_f"));
            pedEdits.set("scripts\\profile_ped.qb", pedModels.profileEdit(peds));
            // (and ped.qb's network branch skipped for a ported ped whose own sets its level loads there - NET_OWN_RIG)
            pedEdits.set("scripts\\game\\ped.qb", pedModels.netRigEdit);
            for (const [file, edit] of pedEdits) {
                write(edit(decompile(prxFile(qbScripts, file), path.win32.basename(file))), file);
            }
            const parts = Object.values(peds.cas).reduce((n, e) => n + e.length, 0);
            print(`ported levels' own people: ${peds.profiles.length} profiles, ${parts} CAS parts added`);
        }

        // THAW's BMX (tools/pipeline/thaw_bmx/convert.ts): its bike, skeleton, animations and scripts, when the game has the
        // converter's staging folder.
        const specialItemsAdded: string[] = [];
        const bmx = thawBmxInstall.installFiles(game, out);
        if (bmx.length) {
            print(`THAW's BMX: copied ${bmx.join(", ")}`);
            // (its scripts after the game's special items: the details structure, the animation load scripts)
            specialItemsAdded.push(thawBmxInstall.specialItemsAddition(game) ?? "");
        }
        // THPS4's skater ride animations (tools/pipeline/thps4_skater: the ported THPS4 career's luge, slalom and cart
        // races), when the game has the converted THPS4 levels: the clips, and their load script after the special items.
        const thps4Skater = thps4SkaterInstall.installInto(
            game,
            out,
            loadingArtOverrides.thps4 ?? loadingArtGames.DEFAULT_INSTALLS.thps4,
        );
        if (thps4Skater !== null) {
            print(`THPS4's skater rides: ${thps4Skater.files} files (${thps4Skater.report.join("; ")})`);
            specialItemsAdded.push(thps4Skater.script);
        }
        if (specialItemsAdded.length) {
            const items = decompile(prxFile(qbScripts, thawBmxInstall.SPECIAL_ITEMS), "specialitems.qb");
            write([items, ...specialItemsAdded].join("\n"), thawBmxInstall.SPECIAL_ITEMS);
        }

        // The standard main menu with the new front end's items (the game uses front_end\ while [features]
        // new_frontend is on).
        const archived = new PrxScripts([prxFiles(qbScripts), prxFiles(menuScripts)], nsRun, work);
        write(
            portedCareers.addToFrontEnd(
                portedCareers.mainMenuQuitReturn(
                    addNewFrontendMain(standardMainMenu(frontEnd, archived), mainMenuLevels(ported?.levels ?? [])),
                    careers,
                ),
                careers,
            ),
            "front_end/levels/mainmenu/mainmenu_scripts.qb",
        );

        // Anteara Mod (tools/anteara; the game reads anteara\ first while [features] anteara_mod=1): its script
        // set, with the edits above re-applied to the files it also changes or this overlay changes. (With THUG1's
        // drivable cars installed - PC-THUG1-22, thug2-thug1-level-converter/thug1_levels/driving.ts - the mod's car_scripts.qb, THUG1's
        // unchanged, gets their THUG2 edits too: unchanged it hangs THUG1 Vancouver loading. Its own
        // player_controlled_vehicle.qb already has the Motion component.)
        const thug1Driving = fs.existsSync(path.join(game, "thug2-decomp-thug1", ...CAR_SCRIPTS.split(/[\\/]/)));
        const anteara = await loadAnteara();
        if (!anteara) {
            fs.rmSync(path.join(out, "anteara"), { recursive: true, force: true });
            print(`Anteara Mod: not found (${ANTEARA_CANDIDATES.join(" / ")}) - skipped, no anteara\\ in the overlay`);
        } else
            print(
                installAnteara(
                    anteara,
                    new Map([
                        ["scripts\\game\\levels.qb", overlayLevels],
                        [homeFrontEnd.LOADING_SCREENS_QB, overlayLoadingScreens],
                        [portedCareers.GAME_MODES_QB, overlayGameModes],
                        [portedCareers.CLASSIC_MENU_QB, overlayClassicMenu],
                        [portedCareers.TIMED_SCORE_RUN_QB, overlayTimedScoreRun],
                        [portedCareers.PANEL_STUFF_QB, overlayPanelStuff],
                        ["scripts\\game\\menu\\gamemenu_levelselect.qb", overlaySelect],
                        ["scripts\\game\\menu\\sprites.qb", overlaySprites],
                        [
                            "scripts\\game\\menu\\gamemenu_pause.qb",
                            (text: string) =>
                                addEditorModePause(
                                    addNewFrontendPause(
                                        addDemoMenu(
                                            addLevelEditor(
                                                portedCareers.addCareerPauseExitMusic(
                                                    portedCareers.addCareerPauseItems(text, false),
                                                    false,
                                                ),
                                            ),
                                        ),
                                    ),
                                ),
                        ],
                        ["scripts\\game\\menu\\skateshop.qb", addNewFrontendSkateshop],
                        [
                            careerMenus.YOUR_OPTIONS_QB,
                            (text: string) =>
                                careerMenus.addCareerRules(
                                    careerMenus.addResetLevelGoals(careerMenus.scopeYourOptions(text), false),
                                    false,
                                ),
                        ],
                        [
                            careerMenus.STATS_QB,
                            (text: string) => careerMenus.scopeStatsMenu(careerMenus.addStatFloor(text, false), false),
                        ],
                        [careerMenus.GAMEFLOW_QB, (text: string) => careerMenus.addStatsReminder(text, false)],
                        [careerMenus.GAME_PROGRESS_QB, careerMenus.addCareerProgress],
                        ...(keyboardEdit ? [[KEYBOARD_QB, keyboardEdit] as const] : []),
                        ...pedEdits,
                        ...thugproNet.tolerant((line) => print(line)),
                        ...(thug1Driving
                            ? [
                                  [
                                      CAR_SCRIPTS,
                                      (text: string) => applyTextEdits(text, DRIVING_EDITS[CAR_SCRIPTS]!, CAR_SCRIPTS),
                                  ] as const,
                              ]
                            : []),
                    ]),
                ) ?? "Anteara Mod: the game has no Data\\scripts\\qdir.txt - not installed",
            );

        // THUGPRO's changes to THUG2's own levels that the user switched on (tools/pipeline/thug2_levels, register TP-42 -
        // thug2-thugpro-compat/thugpro/thug2_levels.json; none by default): their changed level files into this overlay.
        for (const line of thug2Levels.installEnabled(
            game,
            out,
            undefined,
            values.compat === "none" ? "none" : "thugpro",
        ))
            print(line);
        // No proximity hiding in THUG2's own levels (thug2_levels/nohide.ts - the converters' rule, core proxim_hide.ts):
        // after TP-42, whose level files it starts from when there are any.
        // (round OVERLAYADD: kept from the run before by what it reads - overlay_kept.ts)
        for (const line of overlayKept.noHideKept(memo, dataStamp(), out, thug2NoHide.installNoHide, game)) print(line);

        // The level editor's prop packs and their pictures (prop_packs/prop_packs.ts: <game>\thug2-decomp-props), back
        // in the overlay made again.
        const props = propPacks.sync(game, out);
        if (props) print(`prop packs: ${props} file(s) copied from ${propPacks.PROPS_FOLDER}`);
        // Last: the online level table (net_levels.ts) - every level's files are in the overlay now (the fingerprints).
        print(
            netLevels.writeNetLevels(
                out,
                netLevels.netLevels(
                    sectionList,
                    selectText,
                    levelsWithShop,
                    out,
                    thugproLevelLoads("thugpro"),
                    (parts, make) => memo.value("net_levels", parts, make),
                ),
            ),
        );
        // And the script values only the overlay has (net_values.ts): what the game never sends to THUG2's and
        // THUGPRO's players.
        // (round OVERLAYADD: the game's own values kept by its Data folder's stamp, each overlay file's by its stamp)
        const gameValues = memo.value("net_values_game", [dataStamp()], () => {
            const gamePre = installPath(game, "Data", "pre");
            const gameQbs = archivesIn(gamePre, ".prx").flatMap((name) => [
                ...prxFiles(path.join(gamePre, name)).values(),
            ]);
            return netValues.gameValues(gameQbs, installPath(game, "Data", "scripts"));
        });
        print(
            netValues.writeNetValuesOver(out, gameValues, (file, read) =>
                memo.value("net_values_file", [overlayBuild.contentKey(file)], read),
            ),
        );
        // (round DROPROWS) And the negated tests of something left out (left_out_tests_gate.ts): the converters' and this
        // run's own translations', each listed with its reason - a full run fails on a new one or a stale entry; the level
        // editor's add (--add) brings none of them (they come from the converts), so it reports them only.
        const leftOutTests = leftOutTestsGate.collect(game);
        const testProblems = leftOutTestsGate.gate(leftOutTests, leftOutTestsGate.readAllow());
        for (const p of testProblems) print(`${values.add ? "WARNING" : "ERROR"} - negated left-out test: ${p}`);
        print(`negated left-out tests: ${leftOutTests.length}, ${testProblems.length} problem(s)`);
        if (testProblems.length > 0 && !values.add) return 1;
        // The checks on the overlay made (overlay_checks.ts): the level files' global names against the start files',
        // the waits the port made endless, the particle pictures the scripts name, the proximity nodes that kill each
        // other. A full run fails on any problem; the level editor's add (--add) on those the overlay in use hasn't.
        const checked = {
            game,
            live,
            out,
            levelsOf: particlePictures.portedLevelFolders(ported?.levels),
            gameOf: staleLevels.portedLevelGames(ported?.levels),
        };
        if (!(values.add ? overlayChecks.checkAdd(checked, memo, isDir(live)) : overlayChecks.checkFull(checked, memo)))
            return 1;
        // Every check passed: the new overlay in place of the one in use (its linked files writable again first:
        // nothing writes them any more).
        guard?.release();
        // (round OVERLAYADD) On an unpacked game: the scripts' .ts / .json twins the sync below would make again from a
        // .qb the overlay in use has byte for byte, linked from it - when the overlay in use was made by these tools
        // from this game's files (overlay_build.ts linkScriptTwins).
        if (useCache && isDir(live) && memo.lastMadeWith() === madeWith())
            print(`overlay scripts: ${overlayBuild.linkScriptTwins(out, live)} TypeScript twin(s) linked from ${live}`);
        const swap = swapOverlay(live, out);
        if (swap) {
            print(`ERROR - ${swap}`);
            return 1;
        }
        placed = true;
        print(`overlay: ${live} made again`);
        // Last, on an unpacked game: the overlay's .qb / .ts pairs brought into step (core qbts/sync.ts syncWritten) -
        // the TypeScript of every script written now made from it, so both script engines run the same overlay.
        // Nothing on a packed game. (On the overlay in place: the sync knows the game's folders by name.)
        const synced = syncWritten(live);
        if (synced) {
            for (const line of syncReportLines(synced)) print(`overlay scripts (unpacked game): ${line}`);
            if (synced.errors.length || synced.failed.length) return 1;
        }
    } finally {
        guard?.release();
        fs.rmSync(work, { recursive: true, force: true });
        if (!placed) fs.rmSync(out, { recursive: true, force: true });
        // (what was kept: a run that worked keeps only what it used; one that didn't keeps everything - its new
        // results are as good)
        memo.save(placed, placed ? madeWith() : undefined);
        if (useCache)
            print(
                `kept results: ${memo.hits} used again, ${memo.misses} made` +
                    (guard ? `; ${guard.total} file(s) linked from the overlay in use` : "") +
                    (memo.made.size
                        ? ` (made: ${[...memo.made]
                              .sort((a, b) => b[1] - a[1])
                              .map(([k, n]) => `${k} ${n}`)
                              .join(", ")})`
                        : ""),
            );
    }
    return 0;
}

// (round EDSAFE) The staging folder beside an overlay: a name the game never reads (no thug2-decomp- prefix).
export function stagingOf(live: string): string {
    return path.join(path.dirname(live), `.${path.basename(live)}.new`);
}
// The overlay a swap moved aside, until the new one is in place.
export function asideOf(live: string): string {
    return path.join(path.dirname(live), `.${path.basename(live)}.old`);
}

/** A swap stopped between its two renames (the process ended there): the overlay that was in use put back. */
export function recoverOverlay(live: string): void {
    const aside = asideOf(live);
    if (!isDir(aside)) return;
    if (isDir(live)) fs.rmSync(aside, { recursive: true, force: true });
    else fs.renameSync(aside, live);
}

/**
 * `staged` put in place of `live` (the old one moved aside, the new one renamed in, the old one removed). An error's
 * text when it couldn't be (the overlay in use is then left as it was), else null.
 */
export function swapOverlay(live: string, staged: string): string | null {
    const aside = asideOf(live);
    fs.rmSync(aside, { recursive: true, force: true });
    if (isDir(live)) {
        try {
            fs.renameSync(live, aside);
        } catch (e) {
            return `${live} couldn't be replaced (${(e as Error).message}) - left as it was`;
        }
    }
    try {
        fs.renameSync(staged, live);
    } catch (e) {
        if (isDir(aside)) fs.renameSync(aside, live);
        return `the new overlay couldn't be put in place (${(e as Error).message}) - ${live} left as it was`;
    }
    fs.rmSync(aside, { recursive: true, force: true });
    return null;
}

if (isMain(import.meta.url)) await runMain(() => main());
