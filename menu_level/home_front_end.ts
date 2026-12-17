// NOT ORIGINAL - (round FEHOME) THUG2's own front end at home in THPS4's skate shop: the game starts straight into its
// menus over the shop's yard - its camera down the half pipe, THPS4's pros skating it - with no splash picture.
//
// THUG2's front end runs in its main-menu level (Levels.qb level_Mainmenu, load script Load_MainMenu: the spinning menu's
// room, mainmenuscn.pre). With THPS4's skate shop converted (thps4_levels: the level of folder thps4_skateshop - its
// career's front-end level and Practice, Level_practice), level_Mainmenu loads that level instead: its scene, sky, node
// array and setup script, and its lights (the shop level's structure's), keeping everything that makes it THUG2's
// front end (load_script Load_MainMenu, the main menu's scripts - pre, level_qb, more_level_qbs, startup_script -,
// frontend_level, level_number). Both front-end levels then hold the same scene: the resident front end keeps it, and
// a change between them is a soft switch (src/game/skate/resident_front_end.h).
//
// THUG2's front-end scripts address THUG2's main-menu level by name; in the shop they are given THPS4's own:
//   - its nodes (the level structure's node_names, the engine's node name aliases - level_nodes::set_node_name_aliases):
//     trg_playerrestart (GameFlow's ResetSkaters, TauntAI, ShadowSkaterFreestyleAI, netoptions) and SS_player_restart
//     (SkaterSelectAI) are THPS4's Edit Skater spot, TRG_SS_Appearance - the user's decision D-126: Create-a-Skater and
//     THUG2's skater screens stand where THPS4's Edit Skater stood;
//   - its camera clips (THUG2's LoadCameras was in the main-menu level's node file, mainmenu.qb, not loaded here): each
//     of THUG2's clip names is loaded from the shop's clip of that role (HOME_CLIPS) - the menus' THPS4's main-menu
//     camera, the skater screens' its Edit Skater camera, the level select's its level select camera;
//   - its statements the careers' front-end layers lend (career_front_end.ts FRONT_END_HOOKS): the level's own
//     front_end_layer, home_front_end_layer, lent by the engine while this level is loaded (src/game/skate/
//     career_moves.cpp place_front_end_layer) - the skater put at the Edit Skater spot, Create-a-Skater's camera THPS4's
//     Edit Skater clips, the spinning menu's camera THPS4's main-menu camera, THUG2's main-menu lights and geometry none.
// front_end_backdrop=1 has the new front end draw its screens over the level (lightly dimmed) instead of its art.
// (round FEHOME3, D-129) first_view="<the main-menu camera's clip>": the shop is the very first thing the game draws -
// the engine loads its scenes at start-up as resident scenes and draws them from that clip's first frame, then keeps
// that frame up while the rest of the start-up loads behind it (src/game/skate/resident_front_end.h show_first_view).
//
// No splash: the game's start-up screen (THUG2's start-up picture, loading_screens.qb startup_loading_screen's
// "loadscrn") is the frame kept (DisplayLoadingScreen freeze - nothing drawn: the shop's first view comes up over it,
// no picture and no loading console before it); the main menu's first load is then a soft switch onto the first view's
// scenes. Without a first view (the game started into a level) that first load shows a blank loading screen, the
// loading console over black. Later loads of the front end (quitting a level) keep the frame up before them until the
// shop's first frame - no loading picture, no console (round FEHOME2, D-130; FEHOME3).
//
// The cameras and nodes are THPS4's own, named in its scripts:
//   SS_MenuCam - its main menu's camera: the Player1 restart's trigger script (thps4_skateshop.qb TRG_SS_Skater01Script
//     `PlaySkaterCamAnim Skater=0 name=SS_MenuCam play_hold`); it stands past the half pipe's end, looking down its
//     length at the ramp the pros skate (Skateshop_PlayerWatcher's TellToSkateIfAlive).
//   SS_Appearance (+ _Face / _Torso / _Legs / _Feet) and TRG_SS_Appearance - its Edit Skater screen's camera and spot
//     (skateshop.qb's Create-a-Skater: `Obj_MoveToNode name=TRG_SS_Appearance`, its pages' cam_anim clips).
//   SS_LevelSelect - its level select's camera.

import * as fs from "node:fs";
import * as path from "node:path";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { field, structureBlocks } from "./frontend_levels.ts";

// The converted level THUG2's front end moves into: THPS4's skate shop (thps4_levels' folder name).
export const HOME_LEVEL = "thps4_skateshop";
// THPS4's main-menu camera, its Edit Skater spot and camera, its level select camera (see above).
export const HOME_MENU_CLIP = "SS_MenuCam";
export const HOME_SKATER_NODE = "TRG_SS_Appearance";
export const HOME_SKATER_CLIP = "SS_Appearance";
export const HOME_LEVELS_CLIP = "SS_LevelSelect";
// THPS4's Edit Skater page clips, by the part of the skater each shows - THUG2's Create-a-Skater part names (its
// cas_setup_rotating_camera's cam_anim cases, mainmenu_cas.qb) go to the clip of the same part; any other name - the
// main page, THUG2's screens' careerCam / selectSkater / create_modes_camera / story_mode_menu, the Deck - to the Edit
// Skater main page's SS_Appearance. A THPS4 clip name itself plays as it is.
export const HOME_PART_CLIPS: Readonly<Record<string, readonly string[]>> = {
    SS_Appearance_Face: ["head", "HeadTop"],
    SS_Appearance_Torso: ["Torso", "adjtorso", "Accessory"],
    SS_Appearance_Legs: ["waist", "legs", "pants", "LegTattoo", "AdjLegTattoo"],
    SS_Appearance_Feet: ["Feet"],
};
// THUG2's main-menu camera clips (mainmenu.qb LoadCameras) and the shop clip each is loaded from: the menus' (the
// spinning menu, the no-skater camera of the park / net / memory card screens, the test camera) THPS4's main-menu
// camera; the skater screens' (the skater select, the stationary skater, Create-a-Graphic) its Edit Skater camera (D-126);
// the level select's its level select camera.
export const HOME_CLIPS: Readonly<Record<string, string>> = {
    mainmenu_camera: HOME_MENU_CLIP,
    mainmenu_camera02: HOME_MENU_CLIP,
    mainmenu_camera03: HOME_MENU_CLIP,
    test_cam: HOME_MENU_CLIP,
    skater_select_cam: HOME_SKATER_CLIP,
    skater_select_cam01: HOME_SKATER_CLIP,
    skater_select_cam02: HOME_SKATER_CLIP,
    stationary_skater_cam: HOME_SKATER_CLIP,
    CAGR_cam1: HOME_SKATER_CLIP,
    level_select_cam: HOME_LEVELS_CLIP,
};
// (round FEHOME2) The animation sets THUG2's main-menu node file loaded (mainmenu.qb load_level_anims - the level
// loader runs the node file's load_level_anims, the shop's here): THUG2's front-end clips (the spinning menu's skater
// idles, Create-a-Skater's looks), loaded by the home setup as THUG2's camera clips are. Without them the skater's
// front-end scripts ask for clips its set hasn't, and the engine holds its pose.
export const HOME_LEVEL_ANIMS: readonly string[] = ["animload_THPS6_FrontEnd"];
// THUG2's main-menu nodes its front-end scripts name, and the shop's node each answers for (D-126).
export const HOME_NODES: Readonly<Record<string, string>> = {
    trg_playerrestart: HOME_SKATER_NODE,
    SS_player_restart: HOME_SKATER_NODE,
};
// The level structure fields that are the level's lights (Levels.qb): taken from the shop level's structure.
const LIGHT_FIELD = /^(ambient_|heading_|pitch_|red_|green_|blue_|mod_factor_)/i;
// The level structure fields that are the level's own place: the shop's replace THUG2's main-menu level's (its scene's
// and collision's pre files go - the shop's are loaded by name, as its own structure does).
const PLACE_FIELDS = ["level_name", "level", "sky", "qb", "scnpre", "colpre", "source_load_script"];

export const HOME_LAYER = "home_front_end_layer";
// The game's loading-screen scripts (qb_scripts.prx).
export const LOADING_SCREENS_QB = "scripts\\game\\misc\\loading_screens.qb";
const SETUP = "home_front_end_setup";

export interface HomeFrontEnd {
    text: string; // Levels.qb
    lines: string[];
}

const block = (text: string, name: string): { start: number; end: number; body: string } | undefined =>
    structureBlocks(text).find((b) => new RegExp(`^\\s*${name} = \\{`, "i").test(b.body));

// The structure's `key=value` lines (one per line, as NeverScript writes them), its array fields kept whole.
function fieldLines(body: string): { key: string; text: string }[] {
    const lines = body.split("\n").slice(1, -1);
    const out: { key: string; text: string }[] = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        const key = /^\s*(\w+)/.exec(line)?.[1] ?? "";
        let text = line;
        if (/=\[\s*$/.test(line)) {
            while (i + 1 < lines.length && !/^\s*\]/.test(lines[i]!)) text += `\n${lines[++i]!}`;
        }
        out.push({ key, text });
    }
    return out;
}

// Whether the converted level holds what the home front end names: its clips and its Edit Skater node (the level's
// files under its staging folder, `levelFolder`).
export function missingFromLevel(levelFolder: string): string[] {
    const missing: string[] = [];
    const clips = new Set([...Object.values(HOME_CLIPS), HOME_SKATER_CLIP, ...Object.keys(HOME_PART_CLIPS)]);
    for (const clip of clips)
        if (!fs.existsSync(path.join(levelFolder, `${clip}.ska.xbx`))) missing.push(`${clip}.ska.xbx`);
    const nodes = path.join(levelFolder, `${HOME_LEVEL}.qb`);
    if (!fs.existsSync(nodes)) missing.push(`${HOME_LEVEL}.qb`);
    else {
        const data = fs.readFileSync(nodes);
        const sum = Buffer.alloc(4);
        sum.writeUInt32LE(qb.checksum(HOME_SKATER_NODE));
        if (data.indexOf(sum) < 0) missing.push(`${HOME_LEVEL}.qb's node ${HOME_SKATER_NODE}`);
    }
    return missing;
}

// The home layer's scripts (NeverScript): its skater spot, its Create-a-Skater camera, the menus' camera, none.
export function homeScripts(setupScript: string | null): string {
    const parts = Object.entries(HOME_PART_CLIPS)
        .flatMap(([clip, names]) =>
            [clip, ...names].map(
                (n) => `        if ChecksumEquals a=<cam_anim> b=${n} {\n            clip = ${clip} \n        } \n`,
            ),
        )
        .join("");
    const loads = Object.entries(HOME_CLIPS)
        .map(([thug2, clip]) => `    LoadAsset "levels\\\\${HOME_LEVEL}\\\\${clip}.ska" desc=${thug2} \n`)
        .join("");
    const anims = HOME_LEVEL_ANIMS.map((a) => `    ${a} \n`).join("");
    const layer = {
        front_end_shop_place: "home_front_end_skater",
        front_end_select_back_place: "home_front_end_skater",
        front_end_cas_place: "home_front_end_skater",
        front_end_level_lights: "home_front_end_none",
        spin_menu_visible: "home_front_end_none",
        front_end_skater_lights: "home_front_end_none",
        front_end_select_lights: "home_front_end_none",
        cas_setup_rotating_camera: "home_front_end_camera",
        spin_menu_camera_init: "home_front_end_menu_camera",
    };
    return (
        `${HOME_LAYER} = {\n${Object.entries(layer)
            .map(([k, v]) => `    ${k}=${v} \n`)
            .join("")}} \n` +
        `script home_front_end_skater {\n    Obj_MoveToNode name=${HOME_SKATER_NODE} Orient \n} \n` +
        `script home_front_end_none {\n} \n` +
        `script home_front_end_camera {\n    clip = ${HOME_SKATER_CLIP} \n    if GotParam cam_anim {\n${parts}    } \n` +
        `    killskatercamanim all \n    PlaySkaterCamAnim name=<clip> play_hold \n} \n` +
        `script home_front_end_menu_camera {\n    SetActiveCamera id=skatercam0 \n    skater:unhide \n` +
        `    KillSkaterCamAnim all \n    PlaySkaterCamAnim skater=0 name=${HOME_MENU_CLIP} play_hold \n} \n` +
        `script ${SETUP} {\n${setupScript === null ? "" : `    ${setupScript} \n`}${loads}${anims}} \n`
    );
}

// level_Mainmenu moved into the shop level (`levelsText` - Levels.qb with the converted levels added) and the home
// layer's scripts added before `__register_checksums__`. Unchanged (and a line saying why) when the shop level isn't
// in Levels.qb.
export function addHomeFrontEnd(levelsText: string): HomeFrontEnd {
    const lines: string[] = [];
    const shop = structureBlocks(levelsText).find(
        (b) => field(b.body, "level")?.toLowerCase() === HOME_LEVEL && !/^\s*level_Mainmenu = \{/i.test(b.body),
    );
    const menu = block(levelsText, "level_Mainmenu");
    if (shop === undefined || menu === undefined) {
        lines.push(
            `not made - ${menu === undefined ? "no level_Mainmenu" : `no converted ${HOME_LEVEL} (thps4_levels convert)`}: THUG2's main-menu level kept`,
        );
        return { text: levelsText, lines };
    }
    const shopFields = fieldLines(shop.body);
    const shopName = /^\s*(\w+) = \{/.exec(shop.body)![1]!;
    const setup = field(shop.body, "setup_script");
    const kept = fieldLines(menu.body).filter(
        (f) => !PLACE_FIELDS.includes(f.key) && !LIGHT_FIELD.test(f.key) && f.key !== "setup_script",
    );
    const taken = shopFields.filter((f) => PLACE_FIELDS.includes(f.key) || LIGHT_FIELD.test(f.key));
    const nodes = Object.entries(HOME_NODES)
        .map(([thug2, own]) => `${thug2}=${own}`)
        .join(" ");
    const added = [
        `    setup_script=${SETUP} `,
        `    first_view="levels\\\\${HOME_LEVEL}\\\\${HOME_MENU_CLIP}.ska" `,
        `    front_end_layer=${HOME_LAYER} `,
        `    node_names={${nodes}} `,
        `    front_end_backdrop=1 `,
    ];
    const head = menu.body.split("\n")[0]!;
    const body = [head, ...kept.map((f) => f.text), ...taken.map((f) => f.text), ...added, "}"].join("\n");
    let text = levelsText.slice(0, menu.start) + levelsText.slice(menu.start).replace(menu.body, body);
    const register = text.indexOf("\n__register_checksums__");
    const at = register >= 0 ? register + 1 : text.length;
    text = text.slice(0, at) + homeScripts(setup) + text.slice(at);
    lines.push(
        `level_Mainmenu in ${HOME_LEVEL} (${shopName}'s scene, nodes, sky, lights, setup ${setup ?? "none"}); menus ${HOME_MENU_CLIP}, skater screens ${HOME_SKATER_NODE} / ${HOME_SKATER_CLIP}, level select ${HOME_LEVELS_CLIP}`,
    );
    return { text, lines };
}

// loading_screens.qb (NeverScript): the start-up and a front_end_backdrop level load with no picture - the start-up's
// picture (startup_loading_screen's "loadscrn") the frame kept (round FEHOME3: the first view comes up over it), the
// level's first load a blank loading screen (a soft switch onto the first view's scenes shows none; without one, black
// with the loading console); every later load of it (round FEHOME2, D-130: quitting a level to the main menu) the frame
// up before the change kept (DisplayLoadingScreen freeze, the original's own) until the shop's first frame - no
// loading picture (the park editor's parked screen as before). Unchanged when its statements aren't found once each.
export function addHomeLoadingScreens(text: string): { text: string; lines: string[] } {
    const startup = /(^ *)Displayloadingscreen "loadscrn" *$/gim;
    const found = [...text.matchAll(startup)];
    const handle = /^script load_level_handle_loading_screen \{ *\n/im.exec(text);
    if (found.length !== 1 || handle === null)
        return {
            text,
            lines: [
                `loading_screens.qb: ${found.length !== 1 ? `startup_loading_screen's "loadscrn" found ${found.length} times` : "no load_level_handle_loading_screen"} - the splash kept`,
            ],
        };
    text = text.replace(startup, "$1Displayloadingscreen freeze ");
    const at = text.search(/^script load_level_handle_loading_screen \{ *\n/im) + handle[0].length;
    const first =
        "    if GotParam front_end_backdrop {\n" +
        "        if (ANY_LEVEL_LOADED_YET = 0) {\n" +
        "            Displayloadingscreen blank \n" +
        "            change ANY_LEVEL_LOADED_YET=1 \n" +
        "            return \n" +
        "        } \n" +
        "        if IsTrue parked_loading_screen_in_use { \n" +
        "            parked_loading_screen_clear \n" +
        "            return \n" +
        "        } \n" +
        "        Displayloadingscreen freeze \n" +
        "        return \n" +
        "    } \n";
    text = text.slice(0, at) + first + text.slice(at);
    return {
        text,
        lines: [
            "loading_screens.qb: the start-up and the front end's loads show no picture (the start-up's screen and the later loads the frame kept, a first load without the first view blank)",
        ],
    };
}
