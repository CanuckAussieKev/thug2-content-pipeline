// NOT ORIGINAL - (round CAREERSHOP2) a ported career's screens in its game's front-end level placed as its game placed
// them: the skater at its game's nodes, its game's cameras - never THUG2's main menu's.
//
// A career whose game's front end ran in a level of its own (its careers entry's front_end: THPS4's skate shop) opens its
// menu, Create-a-Skater, skater select and shop there (ported_careers.ts ported_career_front_end_menu). Those screens are
// THUG2's front end's (the new front end draws them), and THUG2's front-end scripts address THUG2's main-menu level: the
// skater put at its nodes (SkateshopAI's and CasAI's Obj_MoveToNode trg_playerrestart, the skater select's Back), lit by
// its lights (FakeLights prefix=TRG_TR_Level_Light), its spinning menu's geometry shown and hidden (spin_menu_visible),
// and Create-a-Skater's camera made round THUG2's skater pose (cas_setup_rotating_camera's virtual camera). None of those
// is in the career's level - Obj_MoveToNode of a missing node ended the game in CasAI.
//
// The rule: a career's front-end screens use its game's own nodes and cameras in its game's front-end level. THUG2's
// statements that address its main-menu level are scripts of their own (FRONT_END_HOOKS - make_menu_level's copies of
// skateshop.qb / mainmenu_cas.qb, THUG2's statements as they were; ported_careers.ts addShopSkaterScripts /
// addCareerMenuReturnCas), and the career's front_end_layer lends its scripts in their names while it runs (the engine's
// install_skater_layer, as the skater layer's): each made from its game's screen script of that role - the statements
// that put the skater at a node (`skater:Obj_MoveToNode name=<node> ...`) and play a camera clip
// (`PlaySkaterCamAnim name=<clip> ...`), read from its game's scripts. A screen of its game with none has none (THPS4's
// screens never lit the skater with FakeLights and had no spinning menu). The career's menu and the screens its rows
// open take the screen's place first (front_end_place screen=<menu | the row's action>, ported_careers.ts).
//
// Create-a-Skater's camera: THUG2's names it gives its camera script (cam_anim) are its screens' - careerCam its career
// menu's (skateshop.qb create_ss_menu), selectSkater its skater select's (create_select_skater_menu's default) - the
// career's are its game's screens' clips (THPS4: create_ss_menu's and launch_select_skater_menu's SS_SkaterChoosing).
// A clip its game's scripts name (a page's cam_anim / cam_anim_sub - THPS4's SS_Appearance_Face...) is played as its game
// played it (held: skateshop.qb edit_skater_create_options_menu `PlaySkaterCamAnim name=<cam_anim> play_hold`); any other
// (none: the main page, the pull-back; THUG2's part names) is its game's Create-a-Skater main page's clip (THPS4's
// edit_skater_create_main_menu: SS_Appearance).

import * as fs from "node:fs";
import * as path from "node:path";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";

// (round SHOPCAM3, D-116) NOT ORIGINAL - the engine's command naming the screen's focus object (a node; none: the skater
// again - src/game/skate/front_end_models.h focus_side): the new front end's panels keep the side it stands on clear.
export const FOCUS_NODE = "FrontEnd_FocusNode";

// THUG2's front-end statements made scripts of their own (FRONT_END_HOOKS' names) and the role of each - the screen of
// the career's game whose statements the career's script of that name holds:
//   menu: its career menu's (the skater where its menu shows it); appearance: its Create-a-Skater's; none: nothing.
export const FRONT_END_HOOKS = {
    // skateshop.qb SkateshopAI: the shop skater placed for the menus (THUG2: trg_playerrestart, turned 190)
    shopPlace: "front_end_shop_place",
    // skateshop.qb select_skater_menu_back: the skater put back where the menu shows it (THUG2: trg_playerrestart)
    selectBackPlace: "front_end_select_back_place",
    // skateshop.qb FakeLights percent=<n> prefix=TRG_TR_Level_Light: THUG2's main-menu lights
    levelLights: "front_end_level_lights",
    // mainmenu_cas.qb CasAI: the Create-a-Skater skater placed (THUG2: trg_playerrestart, turned 190)
    casPlace: "front_end_cas_place",
    // the career's screens' place (ported_careers.ts: the menu, each row's screen) - THUG2's none
    place: "front_end_place",
    // (round CAREERFE2) the level selected in the career's level list shown on the front end's TV (ported_careers.ts) -
    // THUG2's none
    levelTv: "front_end_level_tv",
    // (round CAREERFE2) mainmenu_cas.qb edit_skater_exit_sub_menu: a part's menu left (its camera back) - THUG2's none
    casExit: "front_end_cas_exit",
    // (round COMBINEDFE, port decision D-97) skateshop.qb create_select_skater_menu: THUG2's own logo sprite on its skater
    // select (texture=thug_2) - a career's screens show only its game's pictures: the career's none
    selectLogo: "front_end_select_logo",
    // (round T3SHOP3) mainmenu_cas.qb CasAI, mainmenu_options.qb TauntAI: the skater's own lights set to THUG2's
    // main-menu colours (the model lights' ambient and two diffuse colours from mainmenu_scripts.qb's
    // skater_ambient_color / skater_diffuse_color1 / 2, and their directions) - THUG2's main-menu level's look, as its
    // FakeLights. Outside that level those globals don't exist (mainmenu_scripts.qb loads with it alone): every colour
    // read 0 and the skater was drawn black from Create-a-Skater on (a career's Change Appearance / Change Board) until
    // the next level change reset its lights. The careers' games never set their skater's lights in their front ends
    // (THPS3's scripts name no light command; THPS4's only set_level_lights and its objects' Mdl_NoDynLighting): their
    // front-end level's lights lit him. The career's none.
    skaterLights: "front_end_skater_lights",
    // (round T3SEL) skateshop.qb select_skater_hmenu_focus: the highlighted skater lit with THUG2's main-menu lights
    // (select_skater_relight_skater: the same main-menu colours as skaterLights, and FakeLights) - or, the ped picker's
    // row, put in the dark. The career's none: its front-end level's lights light him, as skaterLights.
    selectLights: "front_end_select_lights",
} as const;
// (port decision D-97) THUG2's logo picture its skater select draws
export const THUG2_SELECT_LOGO = "thug_2";

// (round SHOPCAM4) Whether the source game drew the facing EnableSkaterRotation gives its front-end skater - the engine
// faces him only in such a career's front end (the career entry's front_end_rotation=1; src/game/skate/
// front_end_rotation.h). Both games' scripts call it (THPS3 its career menu, THPS4 tricks.qb SkaterInit) and both
// exes face the skater to his Player restart's heading plus the angle each frame. A game not listed: not drawn.
export const FRONT_END_ROTATION_DRAWN: Readonly<Record<string, string>> = {
    // the facing written into the skater's own matrix (THPS3.exe 0x00436DE0: +0x354), the one drawn
    THPS3: "THPS3.exe 0x00436DE0 faces the skater's drawn matrix (+0x354), each frame in its front end (0x00436920)",
    // (THPS4: not drawn - 0x004F7BB0 writes the skater object's matrix +0x554, which the skater's physics update sets
    // from its own every frame, 0x004C9F71: its shop skater faces the way Obj_MoveToNode ... Orient puts him, turned
    // by L1 / R1 - the skater's Rotate, 0x004C5970)
};
export const frontEndRotationDrawn = (game: string): boolean =>
    FRONT_END_ROTATION_DRAWN[game.toUpperCase()] !== undefined;
// THUG2's scripts the career's lends in whole: its Create-a-Skater camera and its spinning main menu's geometry.
export const CAS_CAMERA = "cas_setup_rotating_camera";
export const SPIN_MENU_VISIBLE = "spin_menu_visible";
// (round CAREERSHOP3) THUG2's Select shortcut (skutils.qb restore_start_key_binding: root_window's
// `{pad_select create_view_goals_shortcut}`, its view-goals screen): the career's front-end level has its game's - the
// script its game's scripts hand pad_select as an event handler (`{pad_select <script>}`), or none when its game had
// none (THPS4: pad_select only in MenuButtonRemap.qb's button mappings - its skate shop had no Select screen).
export const SELECT_SHORTCUT = "create_view_goals_shortcut";

// The script a game's scripts hand pad_select as an event handler (`{pad_select <script>}`), undefined when none does.
export function selectHandler(source: SourceScripts): string | undefined {
    const padSelect = qb.checksum("pad_select");
    for (const lines of source.lines.values())
        for (const line of lines)
            for (let i = 1; i + 1 < line.length; i++) {
                const [t, p] = line[i]!;
                if (t !== 0x16 || u32(p) !== padSelect || line[i - 1]![0] !== 0x03 || line[i + 1]![0] !== 0x16)
                    continue;
                const handler = source.names.get(u32(line[i + 1]![1]));
                if (handler !== undefined) return handler;
            }
    return undefined;
}
// THUG2's names for its screens' cameras (cas_setup_rotating_camera's cam_anim): skateshop.qb create_ss_menu
// `cas_setup_rotating_camera cam_anim=careerCam` (its career menu), create_select_skater_menu `cam_anim = selectSkater`
// (its skater select). (round CAREERFE2) And `cam_anim=Deck`, its Deck page's - the board screen's (a career's Change
// Board is its Create-a-Skater's Deck page: ported_careers.ts ported_career_board_open).
export const THUG2_SCREEN_CAMERAS: Readonly<Record<string, "menu" | "skater" | "board">> = {
    careerCam: "menu",
    selectSkater: "skater",
    Deck: "board",
};
// (round SHOPCAM) The screen of the career's front end each of THUG2's screens opens over, its place kept when the
// career's game gave that screen none of its own: the skater select opens from the career menu (THPS3's Choose Skater -
// a row of its career menu with no target, its camera the menu's Cam_MainMenu01_Anim), the Deck page from
// Create-a-Skater's main page (its clip: the camera script's default). Without it a skater select with no place of
// its game's played no camera at all - the career's start (ported_careers.ts: front_end_place screen=skater) left the
// skater's own camera behind his back.
export const OPENED_FROM: Readonly<Record<string, string>> = {
    skater: "menu",
};

// A screen's place in its game: the node its skater is put at and the camera clip played (undefined: none).
export interface ScreenPlace {
    node?: string;
    nodeFlags: string[];
    clip?: string;
    clipFlags: string[];
    goto?: string; // (round CAREERFE2) the script the screen sends the skater to (MakeSkaterGoto)
    shows?: string[]; // (round CAREERFE2) its Visible / Invisible statements, NeverScript text
}

type Tok = [number, Buffer];

export interface SourceScripts {
    lines: Map<number, Tok[][]>; // each script's statements (their tokens), by name
    names: Map<number, string>;
    clips: Set<string>; // the camera clips its pages name (cam_anim / cam_anim_sub values)
}
const u32 = (b: Buffer): number => b.readUInt32LE(0);

function statementsOf(data: Buffer, weights: boolean, names: Map<number, string>): Map<number, Tok[][]> {
    const out = new Map<number, Tok[][]>();
    const toks = [...qb.tokens(data, weights)];
    for (const [, t, p] of toks) if (t === 0x2b) names.set(u32(p), p.subarray(4, p.length - 1).toString("latin1"));
    let depth = 0;
    for (let i = 0; i < toks.length; i++) {
        const t = toks[i]![1];
        if (t === 0x03 || t === 0x05) depth++;
        else if (t === 0x04 || t === 0x06) depth--;
        if (t !== 0x23 || depth !== 0 || toks[i + 1]?.[1] !== 0x16) continue;
        const name = u32(toks[i + 1]![2]);
        const lines: Tok[][] = [];
        let line: Tok[] = [];
        for (i += 2; i < toks.length && toks[i]![1] !== 0x24; i++) {
            const [, tt, pp] = toks[i]!;
            if (tt === 0x01 || tt === 0x02) {
                if (line.length) lines.push(line);
                line = [];
            } else line.push([tt, pp]);
        }
        if (line.length) lines.push(line);
        out.set(name, lines);
    }
    return out;
}

// The scripts of a game's scripts folder (its .qb files; `weights`: the game's random format - qb.RANDOM_WEIGHTS).
export function readSourceScripts(folder: string, weights: boolean): SourceScripts {
    const names = new Map<number, string>();
    const lines = new Map<number, Tok[][]>();
    // the clips its pages name: the values of cam_anim / cam_anim_sub anywhere in its files (a page's params, an option
    // list's entries - THPS4's edit_skater_head_options' cam_anim_sub=SS_Appearance_Face)
    const clips = new Set<string>();
    const keys = new Set(["cam_anim", "cam_anim_sub"].map(qb.checksum));
    const values: number[] = [];
    for (const file of fs.readdirSync(folder).sort()) {
        if (!file.toLowerCase().endsWith(".qb")) continue;
        const data = fs.readFileSync(path.join(folder, file));
        for (const [k, v] of statementsOf(data, weights, names)) lines.set(k, v);
        const toks = [...qb.tokens(data, weights)].filter(([, t]) => t !== 0x01 && t !== 0x02);
        for (let i = 0; i + 2 < toks.length; i++)
            if (
                toks[i]![1] === 0x16 &&
                keys.has(u32(toks[i]![2])) &&
                toks[i + 1]![1] === 0x07 &&
                toks[i + 2]![1] === 0x16
            )
                values.push(u32(toks[i + 2]![2]));
    }
    for (const v of values) clips.add(names.get(v) ?? "");
    clips.delete("");
    return { names, clips, lines };
}

// A screen script's place: its first statement putting the skater at a named node (`[skater:]Obj_MoveToNode
// name=<node> <flags>`) and its first playing a named camera clip (`PlaySkaterCamAnim name=<clip> <flags>`).
// (round CAREERFE2) And its first sending the skater to a script (`MakeSkaterGoto <script>` - the first player's skater:
// skater=0 or none named; THPS3's Player1ToBoardshop `MakeSkaterGoto MoveToCounter skater=0`) and every statement
// showing or hiding objects of the level (`Visible` / `Invisible name= | prefix=` - THPS3's InitTVScreensVisibility),
// in order. A statement in a branch of `if CurrentSkaterProfileIs <n>` counts only in the branch the first player's
// profile takes (n = 0: the if, else the else) - the port's career has one skater, its game's player 1 (THPS3's
// screens played Cam_..._02 clips for player 2's profile).
export function screenPlace(lines: readonly Tok[][] | undefined, names: ReadonlyMap<number, string>): ScreenPlace {
    const out: ScreenPlace = { nodeFlags: [], clipFlags: [] };
    walkPlace(lines, names, out, () => undefined);
    return out;
}

const MOVE_TO = qb.checksum("Obj_MoveToNode");
const PLAY = qb.checksum("PlaySkaterCamAnim");
const GOTO = qb.checksum("MakeSkaterGoto");
// (round CAREERFE2) its statements showing or hiding the level's objects; (round COMBINEDFE, port decision D-96) and
// THPS3's skater rotation switches - its career menu's camera script turns it on (MainMenuToPlayer1CamAnim), its level
// select's and board shop's off (the engine's front_end_rotation.cpp) - kept in order with them
// (round SHOPCAM) and its statements making and removing the level's objects by name - `Kill` / `Create name= | prefix=`:
// THPS4's career menu (skateshop.qb create_ss_menu) took the fence piece SSO_Fence05 away and put SSO_Fence02 up, which
// its practice run turned back (start_practice_run_skater) - kept in order with the rest
const SHOW = new Map(
    [
        "Visible",
        "Invisible",
        "Kill",
        "Create",
        "EnableSkaterRotation",
        "DisableSkaterRotation",
        "ResetSkaterRotation",
    ].map((n) => [qb.checksum(n), n] as const),
);
const PROFILE_IS = qb.checksum("CurrentSkaterProfileIs");
const NAME_KEY = qb.checksum("name");
const SKATER_KEY = qb.checksum("skater");
// (the first player's profile - the port's one skater)
const FIRST_PROFILE = 0;

// A value token as NeverScript text (a name, a string, a number); undefined for anything else.
function valueText(tok: Tok | undefined, names: ReadonlyMap<number, string>): string | undefined {
    if (tok === undefined) return undefined;
    const [t, p] = tok;
    if (t === 0x16) return names.get(u32(p)) ?? `#"0x${u32(p).toString(16)}"`;
    if (t === 0x1b || t === 0x1c) return JSON.stringify(qb.rstripNul(p).toString("latin1"));
    if (t === 0x17) return String(p.readInt32LE(0));
    return undefined;
}

// The place of a script's statements, in order, into `out` (its first node, clip and goto; every show); `call` is
// given each statement that is a call of a script by its name (round CAREERFE2: the called script's place, merged).
function walkPlace(
    lines: readonly Tok[][] | undefined,
    names: ReadonlyMap<number, string>,
    out: ScreenPlace,
    call: (script: number) => void,
): void {
    const text = (k: number): string => names.get(k) ?? `#"0x${k.toString(16)}"`;
    // the open ifs: whether each skips its if branch / its else branch (the first player's profile)
    // (round SHOPCAM: and whether each is a test the port can't answer - anything but the profile's, or a switch's
    // case: a statement showing, hiding, making or removing objects under one is not the screen's place - THPS4's
    // practice start removed only the chosen pro's double, `switch <name> case Hawk kill name=TRG_SS_PedProTony`, its
    // secret shop closed its van's doors only if they were open)
    const ifs: { skipIf: boolean; skipElse: boolean; inElse: boolean; unknown: boolean }[] = [];
    const skipped = (): boolean => ifs.some((f) => (f.inElse ? f.skipElse : f.skipIf));
    let switches = 0;
    const undecided = (): boolean => switches > 0 || ifs.some((f) => f.unknown);
    for (const line of lines ?? []) {
        const head = line[0]?.[0];
        if (head === 0x3c) switches++;
        else if (head === 0x3d) switches = Math.max(0, switches - 1);
        if (head === 0x25) {
            // if [CurrentSkaterProfileIs <n>]
            const profile =
                line[1]?.[0] === 0x16 && u32(line[1][1]) === PROFILE_IS && line[2]?.[0] === 0x17
                    ? line[2][1].readInt32LE(0)
                    : undefined;
            ifs.push({
                skipIf: profile !== undefined && profile !== FIRST_PROFILE,
                skipElse: profile !== undefined && profile === FIRST_PROFILE,
                inElse: false,
                unknown: profile === undefined,
            });
            continue;
        }
        if (head === 0x26) {
            const f = ifs.at(-1);
            if (f !== undefined) f.inElse = true;
            continue;
        }
        if (head === 0x28) {
            ifs.pop();
            continue;
        }
        if (skipped()) continue;
        const at = line.findIndex(([t, p]) => t === 0x16 && (u32(p) === MOVE_TO || u32(p) === PLAY || u32(p) === GOTO));
        const showAt = line.findIndex(([t, p]) => t === 0x16 && SHOW.has(u32(p)));
        if (showAt === 0) {
            const args: string[] = [];
            // (round SHOPCAM) a value not written out - a parameter's (<taxi_id>), an expression - leaves the statement
            // no object of its own: not the screen's place (THPS4's level select's `create name=<taxi_id>` is its TV's)
            let literal = true;
            for (let i = 1; i < line.length; i++) {
                const [t, p] = line[i]!;
                if (t === 0x16 && line[i + 1]?.[0] === 0x07) {
                    const v = valueText(line[i + 2], names);
                    if (v !== undefined) args.push(`${text(u32(p))}=${v}`);
                    else literal = false;
                    i += 2;
                } else if (t === 0x16) args.push(text(u32(p)));
            }
            if (literal && !undecided())
                out.shows = [...(out.shows ?? []), `${SHOW.get(u32(line[0]![1]))} ${args.join(" ")}`.trim()];
            continue;
        }
        if (at < 0) {
            // a call of a script by its name (not an assignment, not an object's command)
            const [t, p] = line[0] ?? [0, Buffer.alloc(0)];
            if (t === 0x16 && line[1]?.[0] !== 0x07 && line[1]?.[0] !== 0x42) call(u32(p));
            continue;
        }
        const command = u32(line[at]![1]);
        let target: string | undefined;
        let bare: string | undefined;
        let skater = FIRST_PROFILE;
        const flags: string[] = [];
        for (let i = at + 1; i < line.length; i++) {
            const [t, p] = line[i]!;
            if (t === 0x16 && line[i + 1]?.[0] === 0x07) {
                const value = line[i + 2];
                if (u32(p) === NAME_KEY && value?.[0] === 0x16) target = text(u32(value[1]));
                // (round CAREERFE: a clip named by a string - THPS3's `PlaySkaterCamAnim skater=0 name="Cam_MainMenu01"`)
                else if (u32(p) === NAME_KEY && (value?.[0] === 0x1b || value?.[0] === 0x1c))
                    target = qb.rstripNul(value[1]).toString("latin1");
                else if (u32(p) === SKATER_KEY && value?.[0] === 0x17) skater = value[1].readInt32LE(0);
                i += 2;
            } else if (t === 0x16) {
                flags.push(text(u32(p)));
                bare ??= text(u32(p));
            }
        }
        if (command === GOTO) {
            // MakeSkaterGoto <script> [skater=<n>] - the first player's skater's
            if (skater === FIRST_PROFILE && bare !== undefined && out.goto === undefined) out.goto = bare;
            continue;
        }
        if (target === undefined) continue; // (a name from a parameter: no place of its own)
        if (command === MOVE_TO && out.node === undefined) {
            out.node = target;
            out.nodeFlags = flags;
        } else if (command === PLAY && out.clip === undefined) {
            out.clip = target;
            out.clipFlags = flags;
        }
    }
}

// (round CAREERFE) A screen script's place, or - when it has none of its own - the first place of the scripts it calls, in
// order (THPS3's screens run a script of their game's that plays the camera: SetCareerMode > MainMenuToPlayer1CamAnim >
// `PlaySkaterCamAnim skater=0 name="Cam_MainMenu01_Anim" play_hold`; Player1ToBoardshop > Player1ToBoardShopCamAnim).
// (round CAREERFE2) The statements of the script and of the scripts it calls, in the order they run: the first node,
// clip and goto of them all, every show (THPS3's LevelSelectBackOut: LevelSelectToPlayer1CamAnim's clip, then
// InitTVScreensVisibility's shows).
export function calledPlace(source: SourceScripts, script: number, seen: Set<number>): ScreenPlace {
    const out: ScreenPlace = { nodeFlags: [], clipFlags: [] };
    const walk = (s: number): void => {
        seen.add(s);
        walkPlace(source.lines.get(s), source.names, out, (callee) => {
            if (!seen.has(callee) && source.lines.has(callee)) walk(callee);
        });
    };
    walk(script);
    return out;
}

// (round T3SHOP2, port decision D-122 - the user's) The front end's TV pictures held still: every picture its level
// select's TV shows (the idle one and each level's - FrontEndExtras.tvs, its game's data) gets no uv wibble, whatever
// its material's - `SetUVWibbleParams sector=<picture>` with every velocity, amplitude, frequency and phase 0 (THUG2's
// command: the sector's materials' uv wibbles set so - render_pc/geom.cpp PcGeom::set_uv_wibble_params). THPS3's idle
// picture's material (ss_go_TV_THPScreen, cw_ss_tvscreen2.png: uv flags 1, velocity -0.4 / -0.4) scrolled in THPS3 only
// with its setup's custom "animated textures"; the user chose it still (it read as a glitch). Run as the front-end
// level starts (its materials are the level's: loaded again with it).
export function tvStillLines(tvs: FrontEndExtras["tvs"]): string {
    // (a TV whose pictures are sectors of the level, shown and hidden as such - THPS3's Visible / Invisible; THPS4's taxi
    // signs are objects its scripts make and remove, Kill / Create: tvs.hide)
    if (tvs === undefined || tvs.hide !== undefined) return "";
    const pictures = [...new Set([...(tvs.idle === undefined ? [] : [tvs.idle]), ...tvs.shown])];
    return pictures.map((n) => `    SetUVWibbleParams sector=${n}\n`).join("");
}

// The career's front-end layer: its scripts (NeverScript) and the global naming them in THUG2's names.
export interface FrontEndLayer {
    global: string;
    ns: string;
    report: string[];
}

// (round CAREERFE2) What else of its game's front end the layer takes:
//   backs: per screen, its game's way back from it (THPS3: the screen's menu's back event handler - BoardshopBackOut,
//     LevelSelectBackOut): the career's menu, opened again from that screen (`front_end_place screen=menu from=<it>`),
//     takes that script's place instead of its own (THPS3's camera flew back - Cam_BoardSelect01_BackAnim -, its skater
//     walked back from the counter - Player1MoveBack);
//   start: the scripts its game ran as its front-end level started (THPS3 gameflow.qb: after LoadRequestedLevel,
//     `if InFrontEnd {... InitTVScreensVisibility ...}`), their place the screen `start`'s;
//   brought: the scripts of its game the career brings (career_tricks.ts) - a screen's MakeSkaterGoto is kept only for
//     those (its skater script run as its game ran it); any other is reported and left to THUG2's skater script;
//   tvs: its level select's TV pictures (career_menu.ts levelSelectTvs): the one of the level selected shown, every other
//     and the TV's idle picture hidden (front_end_level_tv - THPS3.exe 0x00443B20);
//   casAnims: its Create-a-Skater part menus' camera scripts (THPS3 casmenu.qb cas_heads_anims...: show_anim /
//     back_anim) - a part's row names its show script (cam_anim_sub), the camera plays its clip and, as the part's menu
//     is left (front_end_cas_exit), its back script's clip.
export interface FrontEndExtras {
    backs?: ReadonlyMap<string, string>;
    shop?: string; // (round SHOPCAM) its shop skater script (ported_careers.ts shopSkaterScript)
    start?: readonly string[];
    brought?: ReadonlySet<string>;
    // (round SHOPCAM: its game's own commands hiding and showing them - THPS4's Kill / Create, THPS3's Invisible / Visible
    // (the default) -, and the TV's idle picture when it had one)
    tvs?: { shown: readonly string[]; idle?: string; hide?: string; show?: string };
    casAnims?: readonly { show: string; back: string; reload?: string }[];
    // (round T4SEL, D-126) screens standing at other screens' places (career_menu.ts PLACED_AS): the screen -> the
    // screens (`casMain`: the Create-a-Skater main page) whose node and camera it takes, the first of each in order;
    // its skater script and shows stay its own
    placedAs?: Readonly<Record<string, readonly string[]>>;
}

// `screens`: the career's screens (the menu's - `menu` - and each row's action) with its game's script for each; `casMain`
// its game's Create-a-Skater main page's script.
export function frontEndLayer(
    id: string,
    source: SourceScripts,
    screens: ReadonlyMap<string, string>,
    casMain: string,
    extras: FrontEndExtras = {},
): FrontEndLayer {
    const placeOf = (script: string): ScreenPlace => calledPlace(source, qb.checksum(script), new Set());
    const places = new Map([...screens].map(([screen, script]) => [screen, placeOf(script)] as const));
    const report: string[] = [];
    // (round SHOPCAM) THUG2's screens its game gave no place of their own: the place of the screen they open over
    // (OPENED_FROM), a copy - the menu's own way back (backs) stays the menu's
    for (const [screen, from] of Object.entries(OPENED_FROM)) {
        const p = places.get(from);
        if (places.has(screen) || p === undefined) continue;
        places.set(screen, { ...p, nodeFlags: [...p.nodeFlags], clipFlags: [...p.clipFlags] });
        report.push(`career ${id}: its ${screen} screen - none of its game's, its ${from} screen's place kept`);
    }
    // (round T4SEL, D-126) the screens standing at others' places
    for (const [screen, from] of Object.entries(extras.placedAs ?? {})) {
        const own = places.get(screen);
        if (own === undefined) continue;
        const at = from.map((s) =>
            s === "casMain" ? placeOf(casMain) : (places.get(s) ?? { nodeFlags: [], clipFlags: [] }),
        );
        const node = at.find((p) => p.node !== undefined);
        const clip = at.find((p) => p.clip !== undefined);
        places.set(screen, {
            ...own,
            ...(node === undefined ? {} : { node: node.node, nodeFlags: [...node.nodeFlags] }),
            ...(clip === undefined ? {} : { clip: clip.clip, clipFlags: [...clip.clipFlags] }),
        });
        report.push(`career ${id}: its ${screen} screen at the place of its ${from.join(" + ")} (D-126)`);
    }
    const notBrought = new Set<string>();
    const moveLine = (p: ScreenPlace, on: string): string =>
        p.node === undefined
            ? ""
            : `    ${on}Obj_MoveToNode name=${p.node}${p.nodeFlags.map((f) => ` ${f}`).join("")}\n`;
    const clipLines = (p: ScreenPlace): string =>
        p.clip === undefined
            ? ""
            : `    KillSkaterCamAnim all\n    PlaySkaterCamAnim name=${p.clip}${p.clipFlags.map((f) => ` ${f}`).join("")}\n`;
    const gotoLine = (p: ScreenPlace): string => {
        if (p.goto === undefined) return "";
        // (round SHOPCAM: its shop skater script - the career's shop skater idle, run as each screen opens
        // (ported_careers.ts ported_career_front_end_skater) - already the skater's)
        if (extras.shop !== undefined && p.goto.toLowerCase() === extras.shop.toLowerCase()) return "";
        if (!extras.brought?.has(p.goto.toLowerCase())) {
            notBrought.add(p.goto);
            return "";
        }
        return `    MakeSkaterGoto ${p.goto}\n`;
    };
    const showLines = (p: ScreenPlace): string => (p.shows ?? []).map((l) => `    ${l}\n`).join("");
    const placeLines = (p: ScreenPlace): string => clipLines(p) + moveLine(p, "skater:") + gotoLine(p) + showLines(p);
    const indent = (lines: string, by: number): string =>
        lines.replaceAll(/^/gm, " ".repeat(by)).replaceAll(/ +$/gm, "");
    const name = (what: string): string => `${id}_front_end_${what}`;
    const describe = (p: ScreenPlace): string =>
        `skater at ${p.node ?? "- (its game's put it nowhere)"}, camera ${p.clip ?? "- (none of its own)"}` +
        (p.goto === undefined ? "" : `, skater script ${p.goto}`) +
        (p.shows?.length ? `, ${p.shows.length} shows / hides` : "");
    let ns = "";
    // the screens' places
    let body = "";
    for (const [screen, p] of places) {
        const own = placeLines(p);
        report.push(`career ${id}: its ${screen} screen (${screens.get(screen) ?? "-"}): ${describe(p)}`);
        // (round CAREERFE2) the menu opened again from a screen with a way back of its game's: that way back's place
        let backs = "";
        if (screen === "menu")
            for (const [from, script] of extras.backs ?? []) {
                const back = placeOf(script);
                const lines = placeLines(back);
                report.push(`career ${id}: back from its ${from} screen (${script}): ${describe(back)}`);
                if (lines)
                    backs += `    if ChecksumEquals a=<from> b=${from} {\n${indent(lines, 4)}        placed = 1\n    }\n`;
            }
        if (backs) {
            body +=
                `    if ChecksumEquals a=<screen> b=${screen} {\n        placed = 0\n        if GotParam from {\n` +
                `${indent(backs, 8)}        }\n` +
                (own ? `        if (<placed> = 0) {\n${indent(own, 8)}        }\n` : "") +
                "    }\n";
        } else if (own) body += `    if ChecksumEquals a=<screen> b=${screen} {\n${indent(own, 4)}    }\n`;
    }
    // (round CAREERFE2) its front-end level's start; (round T3SHOP2) its TV's pictures held still there
    const still = tvStillLines(extras.tvs);
    if (extras.start?.length || still) {
        const start: ScreenPlace = { nodeFlags: [], clipFlags: [] };
        const seen = new Set<number>();
        for (const s of extras.start ?? []) {
            const p = calledPlace(source, qb.checksum(s), seen);
            start.shows = [...(start.shows ?? []), ...(p.shows ?? [])];
        }
        const lines = showLines(start) + still;
        report.push(
            `career ${id}: its front-end level's start (${(extras.start ?? []).join(" ")}): ${describe(start)}`,
        );
        if (still) report.push(`career ${id}: its TV's pictures held still (D-122): ${still.split("\n").length - 1}`);
        if (lines) body += `    if ChecksumEquals a=<screen> b=start {\n${indent(lines, 4)}    }\n`;
    }
    // (round T4SEL) the screen open last: its shop skater script (THUG2's SkateshopAI, run again on each skater the
    // select shows - front_end_shop_place) keeps the skater where that screen stands it, not at the menu's place
    const shown = name("screen");
    ns += `${shown} = none\n`;
    ns += `script ${name("place")} {\n    change ${shown}=<screen>\n${body}}\n`;
    const menu = places.get("menu") ?? { nodeFlags: [], clipFlags: [] };
    const appearance = places.get("appearance") ?? { nodeFlags: [], clipFlags: [] };
    ns += `script ${name("menu_skater")} {\n${moveLine(menu, "")}}\n`;
    let standing = "";
    for (const [screen, p] of places)
        if (screen !== "menu" && p.node !== undefined)
            standing += `    if ChecksumEquals a=(${shown}) b=${screen} {\n${indent(moveLine(p, ""), 4)}        return\n    }\n`;
    ns += `script ${name("screen_skater")} {\n${standing}${moveLine(menu, "")}}\n`;
    ns += `script ${name("cas_skater")} {\n${moveLine(appearance, "")}}\n`;
    ns += `script ${name("none")} {\n}\n`;
    // (round CAREERFE2) its level select's TV; (round SHOPCAM3, D-116) the picture shown the screen's focus - the new
    // front end keeps its side clear (FOCUS_NODE)
    if (extras.tvs !== undefined) {
        const { idle, hide = "Invisible", show = "Visible" } = extras.tvs;
        const hidden = [...(idle === undefined ? [] : [idle]), ...extras.tvs.shown]
            .map((n) => `    ${hide} name=${n}\n`)
            .join("");
        ns +=
            `script ${name("level_tv")} {\n${hidden}    if GotParam tv {\n        if (<open> = 1) {\n` +
            `            ${show} name=<tv>\n            ${FOCUS_NODE} name=<tv>\n        } else {\n` +
            `            ${show} name=<tv_locked>\n            ${FOCUS_NODE} name=<tv_locked>\n        }\n    }\n}\n`;
        report.push(
            `career ${id}: its level select's TV - ${extras.tvs.shown.length} pictures, idle ${idle ?? "none"}, ${hide} / ${show}`,
        );
    }
    // its Create-a-Skater camera
    const main = placeOf(casMain);
    const ownClips = [...source.clips].sort((a, b) => a.localeCompare(b));
    let camera = `    clip = ${main.clip ?? "none"}\n    if GotParam cam_anim {\n`;
    for (const c of ownClips)
        camera += `        if ChecksumEquals a=<cam_anim> b=${c} {\n            clip = ${c}\n        }\n`;
    for (const [thug2, screen] of Object.entries(THUG2_SCREEN_CAMERAS)) {
        const clip = places.get(screen)?.clip;
        if (clip !== undefined)
            camera += `        if ChecksumEquals a=<cam_anim> b=${thug2} {\n            clip = ${clip}\n        }\n`;
    }
    // (round CAREERFE2) a part's show script: its clip - or, its part's camera already there, its reload script's
    // (THPS3 casmenu.qb reload_anim: the camera held where the show clip ended - THUG2's statements before each camera
    // kill the clip playing) -, its back script's clip kept for the part's leaving (front_end_cas_exit)
    const casShow = name("cas_show");
    const casBack = name("cas_back");
    let anims = 0;
    for (const a of extras.casAnims ?? []) {
        const show = placeOf(a.show).clip;
        if (show === undefined) continue;
        const back = placeOf(a.back).clip;
        const reload = a.reload === undefined ? undefined : placeOf(a.reload).clip;
        anims++;
        camera +=
            `        if ChecksumEquals a=<cam_anim> b=${a.show} {\n            clip = ${show}\n` +
            (reload === undefined
                ? ""
                : `            if ChecksumEquals a=(${casShow}) b=${a.show} {\n                clip = ${reload}\n            }\n`) +
            `            change ${casShow}=${a.show}\n            change ${casBack}=${back ?? "none"}\n        }\n`;
    }
    camera += "    }\n";
    camera +=
        "    if ! ChecksumEquals a=<clip> b=none {\n        KillSkaterCamAnim all\n        PlaySkaterCamAnim name=<clip> play_hold\n    }\n";
    ns += `script ${name("camera")} {\n${camera}}\n`;
    if (extras.casAnims !== undefined) {
        ns += `${casShow} = none\n${casBack} = none\n`;
        ns +=
            `script ${name("cas_exit")} {\n    clip = (${casBack})\n    change ${casBack}=none\n    change ${casShow}=none\n` +
            "    if ! ChecksumEquals a=<clip> b=none {\n        KillSkaterCamAnim all\n        PlaySkaterCamAnim name=<clip> play_hold\n    }\n}\n";
    }
    report.push(
        `career ${id}: its Create-a-Skater camera - its main page's (${casMain}) ${main.clip ?? "none"}, its ${ownClips.length} clips as named, ` +
            `${anims} part camera scripts (show / back), THUG2's ${Object.keys(THUG2_SCREEN_CAMERAS).join(" / ")} its screens'`,
    );
    if (notBrought.size)
        report.push(
            `career ${id}: its screens' skater scripts not brought - THUG2's script of the name, or its own skater script, runs: ${[...notBrought].join(" ")}`,
        );
    const global = `${id}_front_end_layer`;
    const lend: [string, string][] = [
        [FRONT_END_HOOKS.place, name("place")],
        [FRONT_END_HOOKS.shopPlace, name("screen_skater")],
        [FRONT_END_HOOKS.selectBackPlace, name("menu_skater")],
        [FRONT_END_HOOKS.casPlace, name("cas_skater")],
        [FRONT_END_HOOKS.levelLights, name("none")],
        [SPIN_MENU_VISIBLE, name("none")],
        [CAS_CAMERA, name("camera")],
        [SELECT_SHORTCUT, selectHandler(source) ?? name("none")],
        [FRONT_END_HOOKS.levelTv, extras.tvs === undefined ? name("none") : name("level_tv")],
        [FRONT_END_HOOKS.casExit, extras.casAnims === undefined ? name("none") : name("cas_exit")],
        [FRONT_END_HOOKS.selectLogo, name("none")], // (port decision D-97)
        [FRONT_END_HOOKS.skaterLights, name("none")], // (round T3SHOP3: its front-end level's lights light him)
        [FRONT_END_HOOKS.selectLights, name("none")], // (round T3SEL: the same, on the skater select)
    ];
    report.push(`career ${id}: its Select shortcut - ${selectHandler(source) ?? "none (its game had none)"}`);
    ns += `${global} = {\n${lend.map(([k, v]) => `    ${k}=${v}\n`).join("")}}\n`;
    return { global, ns, report };
}

// (round CAREERFE2) The scripts its game's screens (and their ways back) send the skater to (MakeSkaterGoto: THPS3's
// MoveToCounter, Player1MoveBack) - brought with the career's skater scripts (career_tricks.ts modeStarts) so the layer
// can run them.
export function frontEndGotos(source: SourceScripts, scripts: Iterable<string>): string[] {
    const out = new Set<string>();
    for (const s of scripts) {
        const g = calledPlace(source, qb.checksum(s), new Set()).goto;
        if (g !== undefined) out.add(g);
    }
    return [...out];
}

// (round CAREERFE2) The scripts a game ran as its front-end level started: in its game flow, the calls of scripts of its
// game in the first `if InFrontEnd {...}` after the statement loading the level (THPS3 gameflow.qb: LoadRequestedLevel,
// then InitializeFrontEndSprites - a command -, InitTVScreensVisibility...).
export const FRONT_END_LOADED = "LoadRequestedLevel";
export function frontEndStart(source: SourceScripts): string[] {
    const load = qb.checksum(FRONT_END_LOADED);
    const inFrontEnd = qb.checksum("InFrontEnd");
    for (const lines of source.lines.values()) {
        const at = lines.findIndex((l) => l.length === 1 && l[0]![0] === 0x16 && u32(l[0]![1]) === load);
        if (at < 0) continue;
        const out: string[] = [];
        for (let i = at + 1; i < lines.length; i++) {
            const l = lines[i]!;
            if (l[0]?.[0] !== 0x25 || l[1]?.[0] !== 0x16 || u32(l[1][1]) !== inFrontEnd || l.length !== 2) continue;
            let depth = 0;
            for (let j = i + 1; j < lines.length; j++) {
                const h = lines[j]![0]?.[0];
                if (h === 0x25) depth++;
                else if (h === 0x28 || (h === 0x26 && depth === 0)) {
                    if (depth === 0) return out;
                    depth--;
                } else if (depth === 0 && h === 0x16 && lines[j]!.length === 1) {
                    const callee = u32(lines[j]![0]![1]);
                    if (source.lines.has(callee)) out.push(source.names.get(callee) ?? `0x${callee.toString(16)}`);
                }
            }
            return out;
        }
    }
    return [];
}

// (round CAREERFE2) Its Create-a-Skater part menus' camera scripts: every structure of its files naming a show_anim and a
// back_anim script (THPS3 casmenu.qb cas_heads_anims = {show_anim="CASHeadCamAnim" back_anim="CASHeadCamBackAnim" ...}).
export function casAnimScripts(folder: string, weights: boolean): { show: string; back: string; reload?: string }[] {
    const out: { show: string; back: string; reload?: string }[] = [];
    const show = qb.checksum("show_anim");
    const back = qb.checksum("back_anim");
    const reloadKey = qb.checksum("reload_anim");
    for (const file of fs.readdirSync(folder).sort()) {
        if (!file.toLowerCase().endsWith(".qb")) continue;
        const toks = [...qb.tokens(fs.readFileSync(path.join(folder, file)), weights)].filter(
            ([, t]) => t !== 0x01 && t !== 0x02,
        );
        const str = (i: number): string | undefined =>
            toks[i]?.[1] === 0x16 &&
            toks[i + 1]?.[1] === 0x07 &&
            (toks[i + 2]?.[1] === 0x1b || toks[i + 2]?.[1] === 0x1c)
                ? qb.rstripNul(toks[i + 2]![2]).toString("latin1")
                : undefined;
        for (let i = 0; i < toks.length; i++) {
            if (toks[i]![1] !== 0x16 || u32(toks[i]![2]) !== show) continue;
            const s = str(i);
            if (s === undefined) continue;
            // (its back_anim and reload_anim in the same structure: before its closing brace)
            let b: string | undefined;
            let reload: string | undefined;
            for (let j = i + 3; j < toks.length && toks[j]![1] !== 0x04; j++) {
                if (toks[j]![1] !== 0x16) continue;
                if (u32(toks[j]![2]) === back) b = str(j);
                else if (u32(toks[j]![2]) === reloadKey) reload = str(j);
            }
            if (b !== undefined && !out.some((x) => x.show === s))
                out.push({ show: s, back: b, ...(reload === undefined ? {} : { reload }) });
        }
    }
    return out;
}

// --- THUG2's front-end statements made scripts of their own (make_menu_level's copies of its files) ----------------------

// A script's body in NeverScript text: [start of its first line, end] (up to the next script).
function scriptBody(text: string, script: string, file: string): [number, number] {
    const head = new RegExp(`^script ${script} \\{[^\\n]*\\n`, "m");
    const m = head.exec(text);
    if (m === null || head.exec(text.slice(m.index + m[0].length)) !== null)
        throw new Error(`${file}: script ${script} not found once`);
    const start = m.index + m[0].length;
    const next = text.indexOf("\nscript ", start);
    return [start, next < 0 ? text.length : next + 1];
}

// One statement replaced in a script's body: `re` (with the statement's indent as group 1) must match once.
function inScript(
    text: string,
    script: string,
    file: string,
    re: RegExp,
    to: (m: RegExpExecArray) => string,
): { text: string; m: RegExpExecArray } {
    const [start, end] = scriptBody(text, script, file);
    const body = text.slice(start, end);
    const m = re.exec(body);
    if (m === null || new RegExp(re.source, re.flags.replace("g", "")).exec(body.slice(m.index + m[0].length)))
        throw new Error(`${file}: ${script}'s ${re.source} not found once`);
    const edited = body.slice(0, m.index) + to(m) + body.slice(m.index + m[0].length);
    return { text: text.slice(0, start) + edited + text.slice(end), m };
}

const MOVE_ON_SKATER = /^( *)skater:Obj_MoveToNode (name=[^\n]*?) ?\n/m;
const TURN_ON_SKATER = /^( *)skater:Rotate (y=[^\n]*?) ?\n/m;
const FAKE_LIGHTS = /^( *)FakeLights percent=(\S+) prefix=(\w+) ?\n/gm;

// (round COMBINEDFE, port decision D-97) skateshop.qb create_select_skater_menu: its sprite of THUG2's logo a statement
// of its own (FRONT_END_HOOKS.selectLogo, THUG2's statement as it was; a career's front-end layer lends none).
export function addSelectLogoHook(text: string): string {
    const file = "skateshop.qb";
    const logo = new RegExp(
        `^( *)CreateScreenElement \\{\\n((?:\\1 +[^\\n]*\\n)*?\\1 +texture=${THUG2_SELECT_LOGO} ?\\n(?:\\1 +[^\\n]*\\n)*?)\\1\\} ?\\n`,
        "m",
    );
    const hook = FRONT_END_HOOKS.selectLogo;
    const edit = inScript(text, "create_select_skater_menu", file, logo, (m) => `${m[1]}${hook}\n`);
    const body = edit.m[2]!.replaceAll(new RegExp(`^${edit.m[1]}`, "gm"), "    ");
    const def = `script ${hook} {\n    CreateScreenElement {\n${body}    }\n}\n`;
    const register = edit.text.indexOf("\n__register_checksums__");
    const at = register >= 0 ? register + 1 : edit.text.length;
    return edit.text.slice(0, at) + def + edit.text.slice(at);
}

// (round RESUMELIVE) skateshop.qb create_select_skater_menu: it makes the highlighted skater's stats block, then gives its
// row of skaters the focus - whose handler (select_skater_hmenu_focus) destroys that block before anything of it is seen
// and makes the block again. The first one isn't made: half the time the screen's making took was its two blocks.
export function dropStatsBlockMadeTwice(text: string): string {
    const file = "skateshop.qb";
    const [start, end] = scriptBody(text, "select_skater_hmenu_focus", file);
    if (
        !/^ {4}if ObjectExists id=stats_block_anchor \{ *\n {8}DestroyScreenElement id=stats_block_anchor *\n {4}\} *\n/m.test(
            text.slice(start, end),
        )
    ) {
        throw new Error(`${file}: select_skater_hmenu_focus doesn't take the stats block down`);
    }
    const block =
        /^ {4}stats_menu_create_stats_block [^\n{]*\n(?=[\s\S]*^ {4}FireEvent type=focus target=select_skater_hmenu )/im;
    return inScript(text, "create_select_skater_menu", file, block, () => "").text;
}

// skateshop.qb: SkateshopAI's placement of the shop skater (its node, then its turn), the skater select's Back putting it
// there again (select_skater_menu_back), and every FakeLights of THUG2's main-menu lights - each a call of a script of its
// own holding THUG2's statement as it was (FRONT_END_HOOKS).
export function addShopPlaceHooks(text: string): string {
    const file = "skateshop.qb";
    const move = inScript(
        text,
        "SkateshopAI",
        file,
        MOVE_ON_SKATER,
        (m) => `${m[1]}skater:${FRONT_END_HOOKS.shopPlace}\n`,
    );
    const turn = inScript(move.text, "SkateshopAI", file, TURN_ON_SKATER, () => "");
    const back = inScript(
        turn.text,
        "select_skater_menu_back",
        file,
        MOVE_ON_SKATER,
        (m) => `${m[1]}skater:${FRONT_END_HOOKS.selectBackPlace}\n`,
    );
    const prefixes = new Set([...back.text.matchAll(FAKE_LIGHTS)].map((m) => m[3]!));
    if (prefixes.size !== 1) throw new Error(`${file}: FakeLights' prefix not one (${[...prefixes].join(" ")})`);
    const lights = back.text.replaceAll(FAKE_LIGHTS, (_all, indent: string, percent: string) => {
        return `${indent}${FRONT_END_HOOKS.levelLights} percent=${percent}\n`;
    });
    const defs =
        `script ${FRONT_END_HOOKS.shopPlace} {\n    Obj_MoveToNode ${move.m[2]}\n    Rotate ${turn.m[2]}\n}\n` +
        `script ${FRONT_END_HOOKS.selectBackPlace} {\n    Obj_MoveToNode ${back.m[2]}\n}\n` +
        `script ${FRONT_END_HOOKS.levelLights} {\n    FakeLights percent=<percent> prefix=${[...prefixes][0]}\n}\n`;
    const register = lights.indexOf("\n__register_checksums__");
    const at = register >= 0 ? register + 1 : lights.length;
    return lights.slice(0, at) + defs + lights.slice(at);
}

const MOVE = /^( *)Obj_MoveToNode (name=[^\n]*?) ?\n/m;
const TURN = /^( *)Rotate (y=[^\n]*?) ?\n/m;

// mainmenu_cas.qb: CasAI's placement of the Create-a-Skater skater (its node, then its turn - the statements between
// them touch its lights and input, not where it stands or faces) - a call of front_end_cas_place, THUG2's statements as
// they were.
export function addCasPlaceHook(text: string): string {
    const file = "mainmenu_cas.qb";
    const move = inScript(text, "CasAI", file, MOVE, (m) => `${m[1]}${FRONT_END_HOOKS.casPlace}\n`);
    const turn = inScript(move.text, "CasAI", file, TURN, () => "");
    const def = `script ${FRONT_END_HOOKS.casPlace} {\n    Obj_MoveToNode ${move.m[2]}\n    Rotate ${turn.m[2]}\n}\n`;
    const register = turn.text.indexOf("\n__register_checksums__");
    const at = register >= 0 ? register + 1 : turn.text.length;
    return turn.text.slice(0, at) + def + turn.text.slice(at);
}

// (round T3SHOP3) A front-end skater script's lights (FRONT_END_HOOKS.skaterLights: CasAI's, TauntAI's - from its
// model-lights check through its second light's direction) a call of front_end_skater_lights. `define`: the script
// written into this file, THUG2's statements as they were (once - mainmenu_cas.qb's; the files load together).
const SKATER_LIGHTS = /^( *)if ! Obj_HasModelLights \{ ?\n(?:\1[^\n]*\n)*?\1Obj_SetLightDirection index=1 [^\n]*\n/m;
export function addSkaterLightsHook(text: string, script: string, file: string, define: boolean): string {
    const hook = FRONT_END_HOOKS.skaterLights;
    const edit = inScript(text, script, file, SKATER_LIGHTS, (m) => `${m[1]}${hook}\n`);
    const lines = edit.m[0].replaceAll(new RegExp(`^${edit.m[1]}`, "gm"), "    ");
    if (!/skater_ambient_color/.test(lines)) throw new Error(`${file}: ${script}'s lights aren't the main menu's`);
    if (!define) return edit.text;
    const def = `script ${hook} {\n${lines}}\n`;
    const register = edit.text.indexOf("\n__register_checksums__");
    const at = register >= 0 ? register + 1 : edit.text.length;
    return edit.text.slice(0, at) + def + edit.text.slice(at);
}

// (round T3SEL) skateshop.qb select_skater_hmenu_focus: the highlighted skater's lights - its `if (<name> = ped)` block,
// the ped picker's row in the dark, else select_skater_relight_skater (THUG2's main-menu colours) - a call of
// front_end_select_lights (FRONT_END_HOOKS.selectLights), THUG2's statements as they were.
const SELECT_LIGHTS =
    /^( *)if \(<name> = ped\) \{ ?\n(?:\1 [^\n]*\n)*?\1\} else \{ ?\n\1 +select_skater_relight_skater ?\n\1\} ?\n/m;
export function addSelectLightsHook(text: string): string {
    const file = "skateshop.qb";
    const hook = FRONT_END_HOOKS.selectLights;
    const edit = inScript(
        text,
        "select_skater_hmenu_focus",
        file,
        SELECT_LIGHTS,
        (m) => `${m[1]}${hook} name=<name>\n`,
    );
    const lines = edit.m[0].replaceAll(new RegExp(`^${edit.m[1]}`, "gm"), "    ");
    const def = `script ${hook} {\n${lines}}\n`;
    const register = edit.text.indexOf("\n__register_checksums__");
    const at = register >= 0 ? register + 1 : edit.text.length;
    return edit.text.slice(0, at) + def + edit.text.slice(at);
}

// (round CAREERFE2) mainmenu_cas.qb edit_skater_exit_sub_menu: a part's menu left runs front_end_cas_exit
// (FRONT_END_HOOKS.casExit; THUG2's: none) - a career's plays its part camera's way back, if one is held (the back's
// params carry no cam_anim_sub when the row's sub-list was opened through its options array).
const SUB_EXIT = /^( *)if GotParam use_cam_anim_for_back \{ ?\n/m;
export function addCasExitHook(text: string): string {
    const file = "mainmenu_cas.qb";
    const hook = FRONT_END_HOOKS.casExit;
    const exit = inScript(text, "edit_skater_exit_sub_menu", file, SUB_EXIT, (m) => `${m[1]}${hook}\n${m[0]}`);
    const def = `script ${hook} {\n}\n`;
    const register = exit.text.indexOf("\n__register_checksums__");
    const at = register >= 0 ? register + 1 : exit.text.length;
    return exit.text.slice(0, at) + def + exit.text.slice(at);
}
