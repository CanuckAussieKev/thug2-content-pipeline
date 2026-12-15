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
} as const;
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
// (its skater select).
export const THUG2_SCREEN_CAMERAS: Readonly<Record<string, "menu" | "skater">> = {
    careerCam: "menu",
    selectSkater: "skater",
};

// A screen's place in its game: the node its skater is put at and the camera clip played (undefined: none).
export interface ScreenPlace {
    node?: string;
    nodeFlags: string[];
    clip?: string;
    clipFlags: string[];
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
export function screenPlace(lines: readonly Tok[][] | undefined, names: ReadonlyMap<number, string>): ScreenPlace {
    const out: ScreenPlace = { nodeFlags: [], clipFlags: [] };
    const move = qb.checksum("Obj_MoveToNode");
    const play = qb.checksum("PlaySkaterCamAnim");
    const nameKey = qb.checksum("name");
    const text = (k: number): string => names.get(k) ?? `#"0x${k.toString(16)}"`;
    for (const line of lines ?? []) {
        const at = line.findIndex(([t, p]) => t === 0x16 && (u32(p) === move || u32(p) === play));
        if (at < 0) continue;
        const command = u32(line[at]![1]);
        let target: string | undefined;
        const flags: string[] = [];
        for (let i = at + 1; i < line.length; i++) {
            const [t, p] = line[i]!;
            if (t === 0x16 && line[i + 1]?.[0] === 0x07) {
                const value = line[i + 2];
                if (u32(p) === nameKey && value?.[0] === 0x16) target = text(u32(value[1]));
                // (round CAREERFE: a clip named by a string - THPS3's `PlaySkaterCamAnim skater=0 name="Cam_MainMenu01"`)
                else if (u32(p) === nameKey && (value?.[0] === 0x1b || value?.[0] === 0x1c))
                    target = qb.rstripNul(value[1]).toString("latin1");
                i += 2;
            } else if (t === 0x16) flags.push(text(u32(p)));
        }
        if (target === undefined) continue; // (a name from a parameter: no place of its own)
        if (command === move && out.node === undefined) {
            out.node = target;
            out.nodeFlags = flags;
        } else if (command === play && out.clip === undefined) {
            out.clip = target;
            out.clipFlags = flags;
        }
    }
    return out;
}

// (round CAREERFE) A screen script's place, or - when it has none of its own - the first place of the scripts it calls, in
// order (THPS3's screens run a script of their game's that plays the camera: SetCareerMode > MainMenuToPlayer1CamAnim >
// `PlaySkaterCamAnim skater=0 name="Cam_MainMenu01_Anim" play_hold`; Player1ToBoardshop > Player1ToBoardShopCamAnim).
export function calledPlace(source: SourceScripts, script: number, seen: Set<number>): ScreenPlace {
    seen.add(script);
    const lines = source.lines.get(script);
    const own = screenPlace(lines, source.names);
    if (own.node !== undefined || own.clip !== undefined) return own;
    for (const line of lines ?? []) {
        const [t, p] = line[0] ?? [0, Buffer.alloc(0)];
        if (t !== 0x16 || line[1]?.[0] === 0x07 || line[1]?.[0] === 0x42) continue; // (an assignment, an object's call)
        const callee = u32(p);
        if (seen.has(callee) || !source.lines.has(callee)) continue;
        const called = calledPlace(source, callee, seen);
        if (called.node !== undefined || called.clip !== undefined) return called;
    }
    return own;
}

// The career's front-end layer: its scripts (NeverScript) and the global naming them in THUG2's names.
export interface FrontEndLayer {
    global: string;
    ns: string;
    report: string[];
}

// `screens`: the career's screens (the menu's - `menu` - and each row's action) with its game's script for each; `casMain`
// its game's Create-a-Skater main page's script.
export function frontEndLayer(
    id: string,
    source: SourceScripts,
    screens: ReadonlyMap<string, string>,
    casMain: string,
): FrontEndLayer {
    const placeOf = (script: string): ScreenPlace => calledPlace(source, qb.checksum(script), new Set());
    const places = new Map([...screens].map(([screen, script]) => [screen, placeOf(script)] as const));
    const report: string[] = [];
    const moveLine = (p: ScreenPlace, on: string): string =>
        p.node === undefined
            ? ""
            : `    ${on}Obj_MoveToNode name=${p.node}${p.nodeFlags.map((f) => ` ${f}`).join("")}\n`;
    const clipLines = (p: ScreenPlace): string =>
        p.clip === undefined
            ? ""
            : `    KillSkaterCamAnim all\n    PlaySkaterCamAnim name=${p.clip}${p.clipFlags.map((f) => ` ${f}`).join("")}\n`;
    const name = (what: string): string => `${id}_front_end_${what}`;
    let ns = "";
    // the screens' places
    let body = "";
    for (const [screen, p] of places) {
        const lines = clipLines(p) + moveLine(p, "skater:");
        report.push(
            `career ${id}: its ${screen} screen (${screens.get(screen)}): skater at ${p.node ?? "- (its game's put it nowhere)"}, camera ${p.clip ?? "- (none of its own)"}`,
        );
        if (lines)
            body += `    if ChecksumEquals a=<screen> b=${screen} {\n${lines.replaceAll(/^ {4}/gm, "        ")}    }\n`;
    }
    ns += `script ${name("place")} {\n${body}}\n`;
    const menu = places.get("menu") ?? { nodeFlags: [], clipFlags: [] };
    const appearance = places.get("appearance") ?? { nodeFlags: [], clipFlags: [] };
    ns += `script ${name("menu_skater")} {\n${moveLine(menu, "")}}\n`;
    ns += `script ${name("cas_skater")} {\n${moveLine(appearance, "")}}\n`;
    ns += `script ${name("none")} {\n}\n`;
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
    camera += "    }\n";
    camera += main.clip === undefined ? "" : "    KillSkaterCamAnim all\n    PlaySkaterCamAnim name=<clip> play_hold\n";
    ns += `script ${name("camera")} {\n${camera}}\n`;
    report.push(
        `career ${id}: its Create-a-Skater camera - its main page's (${casMain}) ${main.clip ?? "none"}, its ${ownClips.length} clips as named, THUG2's ${Object.keys(THUG2_SCREEN_CAMERAS).join(" / ")} its screens'`,
    );
    const global = `${id}_front_end_layer`;
    const lend: [string, string][] = [
        [FRONT_END_HOOKS.place, name("place")],
        [FRONT_END_HOOKS.shopPlace, name("menu_skater")],
        [FRONT_END_HOOKS.selectBackPlace, name("menu_skater")],
        [FRONT_END_HOOKS.casPlace, name("cas_skater")],
        [FRONT_END_HOOKS.levelLights, name("none")],
        [SPIN_MENU_VISIBLE, name("none")],
        [CAS_CAMERA, name("camera")],
        [SELECT_SHORTCUT, selectHandler(source) ?? name("none")],
    ];
    report.push(`career ${id}: its Select shortcut - ${selectHandler(source) ?? "none (its game had none)"}`);
    ns += `${global} = {\n${lend.map(([k, v]) => `    ${k}=${v}\n`).join("")}}\n`;
    return { global, ns, report };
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
