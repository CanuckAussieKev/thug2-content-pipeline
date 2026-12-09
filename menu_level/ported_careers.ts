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
import * as portedLevels from "thug2-level-converter-core/level_port/ported_levels.ts";
import { exitWith } from "thug2-level-converter-core/lib/cli.ts";
import { countOf, replaceFirst } from "./level_select.ts";

export const CAREERS_FOLDER = "careers";
export const GAME_MODES_QB = "scripts\\gamemodes\\gamemode.qb";

export type Unlock =
    | { kind: "start" }
    | { kind: "points"; points: number }
    | { kind: "goals"; goals: number; from: string[] }
    | { kind: "none"; reason: string };

export interface CareerLevel {
    level: string;
    load_script: string;
    title: string;
    goals_script: string;
    goals: string[];
    unlock: Unlock;
    source?: string;
}

export interface Career {
    format: 1;
    id: string;
    title: string;
    game: string;
    points: { kind: "goal_points"; per_goal: number } | { kind: "none" };
    levels: CareerLevel[];
    left_out: { what: string; reason: string; source: string }[];
}

const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

function checkCareer(career: Career, file: string): void {
    const bad = (why: string): never => exitWith(`${file}: ${why}`);
    if (career.format !== 1) bad(`format ${String(career.format)}, not 1`);
    if (!/^[a-z0-9_]+$/.test(career.id)) bad(`id "${career.id}" isn't [a-z0-9_]+`);
    for (const level of career.levels) {
        for (const name of [level.load_script, level.goals_script, ...level.goals]) {
            if (!NAME.test(name)) bad(`"${name}" isn't a script name`);
        }
    }
}

// Every staging folder's careers, in the staging folders' order and by file name.
export function loadCareers(game: string): Career[] {
    const careers: Career[] = [];
    const ids = new Set<string>();
    for (const staging of portedLevels.stagingFolders(game)) {
        const folder = path.join(game, staging, CAREERS_FOLDER);
        if (!fs.existsSync(folder)) continue;
        for (const name of fs
            .readdirSync(folder)
            .filter((n) => n.toLowerCase().endsWith(".json"))
            .sort()) {
            const file = path.join(folder, name);
            const career = JSON.parse(fs.readFileSync(file, "utf8")) as Career;
            checkCareer(career, file);
            if (ids.has(career.id)) exitWith(`${file}: career ${career.id} twice`);
            ids.add(career.id);
            careers.push(career);
        }
    }
    return careers;
}

function quoted(text: string): string {
    return `"${text.replaceAll('"', "")}"`;
}

// The careers as NeverScript: `ported_careers = [ {career=<id> title=".." per_goal=N levels=[ {..} ] } ]`.
export function careersGlobal(careers: readonly Career[]): string {
    const lines = ["ported_careers = ["];
    for (const career of careers) {
        const perGoal = career.points.kind === "goal_points" ? career.points.per_goal : 0;
        lines.push(`    {career=${career.id} title=${quoted(career.title)} per_goal=${perGoal} levels=[`);
        for (const level of career.levels) {
            const unlock = level.unlock;
            let rule: string;
            if (unlock.kind === "start") rule = "unlock=start";
            else if (unlock.kind === "points") rule = `unlock=points points=${unlock.points}`;
            else if (unlock.kind === "goals") rule = `unlock=goals goals_needed=${unlock.goals}`;
            else rule = "unlock=none";
            lines.push(
                `        {level=${quoted(level.level)} load_script=${level.load_script} title=${quoted(level.title)} ` +
                    `goals_script=${level.goals_script} flag=ported_career_open_${level.level.toLowerCase()} ${rule} ` +
                    `goals=[${level.goals.join(" ")}]}`,
            );
        }
        lines.push("    ]}");
    }
    lines.push("]");
    return `${lines.join("\n")}\n`;
}

// The scripts every game mode can reach (Levels.qb).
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
script ported_career_level_goals {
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
                    goals_script = (<levels> [<l>].goals_script)
                    if ScriptExists <goals_script> {
                        printf "ported career: the level's goals"
                        <goals_script>
                    }
                    return
                }
                l = (<l> + 1)
            } repeat <num_levels>
        }
        c = (<c> + 1)
    } repeat <num_careers>
}
script ported_career_goal_won {
    ported_career_index career=<career>
    if GotParam index {
        per_goal = (ported_careers [<index>].per_goal)
        if (<per_goal> > 0) {
            while {
                GoalManager_AddGoalPoint
            } repeat <per_goal>
        }
    }
}
`;

// load_level's dispatch: in portedcareer the career's goals script, and the level's own goals_script not.
const GOALS_ANCHOR = "    if gotparam goals_script {\n";
const GOALS_DISPATCH = `    if GameModeEquals is_ported_career {
        ported_career_level_goals load_script=<load_script>
        goals_script = nullscript
    }
`;

function beforeRegister(text: string, added: string): string {
    const register = text.indexOf("\n__register_checksums__");
    const end = register >= 0 ? register + 1 : text.length;
    return text.slice(0, end) + added + text.slice(end);
}

export function addToLevels(text: string, careers: readonly Career[]): string {
    if (!careers.length) return text;
    if (countOf(text, GOALS_ANCHOR) !== 1)
        exitWith("Levels.qb: load_level's `if gotparam goals_script` not found once");
    text = replaceFirst(text, GOALS_ANCHOR, GOALS_DISPATCH + GOALS_ANCHOR);
    return beforeRegister(text, careersGlobal(careers) + LEVEL_SCRIPTS);
}

// The game mode (gamemode.qb): mode_info's entry and mode_portedcareer, career mode's rules with is_career=0 and
// is_ported_career=1.
export function addToGameModes(text: string, careers: readonly Career[]): string {
    if (!careers.length) return text;
    // (lines as NeverScript writes them: a space after the last token, or none)
    const info = /^mode_info = \[ *\n/gm;
    const infos = [...text.matchAll(info)];
    if (infos.length !== 1) exitWith("gamemode.qb: mode_info not found once");
    const at = infos[0]!.index + infos[0]![0].length;
    text =
        text.slice(0, at) +
        '    {name="Ported Career" \n        checksum=portedcareer \n        definition="mode_portedcareer" \n    } \n' +
        text.slice(at);
    const career = /^mode_career = \{ *\n([\s\S]*?)\n\} *$/m.exec(text);
    if (!career) exitWith("gamemode.qb: mode_career not found");
    const body = career[1]!;
    const name = /^ *name=career *$/gm;
    const isCareer = /^( *)is_career=1( *)$/gm;
    if ((body.match(name) ?? []).length !== 1 || (body.match(isCareer) ?? []).length !== 1) {
        exitWith("gamemode.qb: mode_career's name / is_career not found once");
    }
    const rules = body
        .replace(name, "    name=portedcareer ")
        .replace(isCareer, "$1is_career=0$2\n$1is_ported_career=1$2");
    return beforeRegister(text, `mode_portedcareer = {\n${rules}\n} \n`);
}

// The front end (the new front end's main menu scripts): the CAREER menu's items and each career's level list.
const MENU_SCRIPTS = `script change_gamemode_portedcareer {
    printf "********** CHANGING GAME MODE TO PORTED CAREER"
    EnableSun
    SetGameType portedcareer
    SetCurrentGameType
}
script newfe_ported_career_open {
    PortedCareer_Begin career=<career>
    change_gamemode_portedcareer
    newfe_ported_career_menu career=<career>
}
script newfe_ported_career_menu {
    ported_career_index career=<career>
    if ! GotParam index {
        newfe_career_menu
        return
    }
    title = (ported_careers [<index>].title)
    levels = (ported_careers [<index>].levels)
    make_new_roundbar_menu title=<title> pos=(130.0, 100.0) spacing=6 pad_back_script=generic_menu_pad_back pad_back_params={callback=newfe_career_menu} vmenu_id=newfe_ported_career_vmenu
    GoalManager_GetNumberOfGoalPoints
    FormatText TextName=points_text "GOAL POINTS: %p" p=<goal_points>
    add_roundbar_menu_item text=<points_text> id=menu_newfe_ported_points not_focusable
    GetArraySize <levels>
    num_levels = <array_size>
    l = 0
    while {
        level_info = (<levels> [<l>])
        ported_career_level_item career=<career> <level_info>
        l = (<l> + 1)
    } repeat <num_levels>
    roundbar_menu_finish build_pause_parts=0
}
script ported_career_level_item {
    GetArraySize <goals>
    num_goals = <array_size>
    won = 0
    g = 0
    if (<num_goals> > 0) {
        while {
            if GoalManager_HasWonGoal name=(<goals> [<g>]) {
                won = (<won> + 1)
            }
            g = (<g> + 1)
        } repeat <num_goals>
    }
    open = 0
    if (<unlock> = start) {
        open = 1
    }
    if PortedCareer_GetFlag flag=<flag> {
        open = 1
    }
    if (<open> = 1) {
        FormatText TextName=item_text "%t  %w/%n" t=<title> w=<won> n=<num_goals>
        add_roundbar_menu_item text=<item_text> pad_choose_script=ported_career_play pad_choose_params={level=<load_script>}
        return
    }
    if (<unlock> = points) {
        FormatText TextName=item_text "%t  LOCKED - %p POINTS" t=<title> p=<points>
        if GoalManager_HasGoalPoints <points> {
            add_roundbar_menu_item text=<item_text> pad_choose_script=ported_career_unlock pad_choose_params={career=<career> flag=<flag> points=<points>}
        } else {
            add_roundbar_menu_item text=<item_text> not_focusable
        }
        return
    }
    FormatText TextName=item_text "%t  LOCKED" t=<title>
    add_roundbar_menu_item text=<item_text> not_focusable
}
script ported_career_unlock {
    if GoalManager_HasGoalPoints <points> {
        GoalManager_SpendGoalPoints <points>
        PortedCareer_SetFlag flag=<flag>
    }
    newfe_ported_career_menu career=<career>
}
script ported_career_play {
    SpawnScript level_select_change_level params={level=<level>}
}
`;

export function addToFrontEnd(text: string, careers: readonly Career[]): string {
    if (!careers.length) return text;
    const story = '    add_roundbar_menu_item text="THUG STORY" id=menu_newfe_thugstory not_focusable\n';
    if (countOf(text, story) !== 1) exitWith("front end: newfe_career_menu's THUG STORY not found once");
    const items = careers
        .map(
            (c) =>
                `    add_roundbar_menu_item text=${quoted(c.title)} id=menu_newfe_career_${c.id} ` +
                `pad_choose_script=newfe_ported_career_open pad_choose_params={career=${c.id}}\n`,
        )
        .join("");
    text = replaceFirst(text, story, story + items);
    return beforeRegister(text, MENU_SCRIPTS);
}
