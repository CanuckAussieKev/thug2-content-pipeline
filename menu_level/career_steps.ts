// NOT ORIGINAL - (round CAREERRUN) the port's steps for a career written into THUG2's scripts, checked against the layers
// that put a career's source scripts in their place (career_resolution.ts lostCareerSteps). THPS4's and THUG1's own
// GameFlow_StartRun and skater select had taken the place of THUG2's, and the steps in them - the career's menu opening,
// the way back to it - never ran: nothing said so until the career was played.
//
//   node tools/pipeline/menu_level/career_steps.ts <overlay folder>...

import * as fs from "node:fs";
import * as path from "node:path";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { exitWith, isMain, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import {
    type AllowedStep,
    addFile,
    emptyDefinitions,
    INSTALLED_SCRIPTS,
    lostCareerSteps,
} from "./career_resolution.ts";

// (a level's own files are its level's: only the start-up scripts and the front end's stand under a career's layers)
const START_FOLDERS = ["scripts", "front_end"];
const LEVELS_QB = path.join("scripts", "game", "levels.qb");

export function allowedSteps(): (AllowedStep & { reason: string })[] {
    return JSON.parse(fs.readFileSync(new URL("./career_steps_allow.json", import.meta.url), "utf-8"));
}

export function lostStepsOfOverlay(overlay: string): string[] {
    const levels = path.join(overlay, LEVELS_QB);
    if (!fs.existsSync(levels)) return [];
    const scripts = emptyDefinitions();
    for (const folder of START_FOLDERS) {
        const dir = path.join(overlay, folder);
        if (!fs.existsSync(dir)) continue;
        for (const f of fs.readdirSync(dir, { recursive: true, encoding: "utf-8" }))
            if (/\.qb$/i.test(f)) addFile(scripts, fs.readFileSync(path.join(dir, f)), path.join(folder, f), true);
    }
    const layers = new Map<string, Set<number>>();
    const careers = scripts.values.get(checksum("ported_careers"));
    for (const entry of Array.isArray(careers) ? careers : []) {
        if (!(entry instanceof Struct)) continue;
        const id = entry.get("career");
        const names = new Set<number>();
        for (const field of INSTALLED_SCRIPTS) {
            const global = entry.get(field);
            const layer = global instanceof Name ? scripts.values.get(global.value) : undefined;
            if (layer instanceof Struct) for (const [k] of layer.entries) if (k !== null) names.add(k.value);
        }
        layers.set(id instanceof Name ? (scripts.names.get(id.value) ?? "?").toLowerCase() : "?", names);
    }
    return lostCareerSteps(layers, scripts, allowedSteps());
}

export function main(argv: string[] = process.argv.slice(2)): number {
    if (!argv.length) exitWith("career_steps.ts <overlay folder>...");
    let count = 0;
    for (const overlay of argv) {
        const lost = lostStepsOfOverlay(overlay);
        for (const l of lost) print(l);
        print(`${overlay}: career steps lost: ${lost.length}`);
        count += lost.length;
    }
    return count ? 1 : 0;
}
if (isMain(import.meta.url)) await runMain(() => main());
