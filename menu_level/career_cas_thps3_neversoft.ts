// NOT ORIGINAL - (round T3CHEATS3, D-92) THPS3's Neversoft names in a ported THPS3 career's Create-a-Skater: once the
// weeatdirt code has set give_neversoft_skaters (cheats.qb cheat_give_neversoft_skaters), a name typed on the General
// page's name keyboard that one of teamcheat.qb's master_neversoft_skater_list entries is unlocked with (unlock_with, or
// one of unlock_with_multiple) gives the skater that entry's look and info and starts its career again.
//
// Read from THPS3's own data:
//   - the list: master_neversoft_skater_list, each entry's appearance made the set's (as the roster's appearances are -
//     appearanceText), its unlock_with / unlock_with_multiple and info kept as THPS3 has them;
//   - the scripts: the name keyboard's ContentsChangedEventHandler (casmenu.qb check_for_neversoft_skaters) and every
//     script it reaches (check_for_neversoft_skater, set_neversoft_skater), statement by statement: THUG2's own commands
//     of the same name and arguments kept (ForEachIn, IsTrue, GotParam, ArrayContains, StringEquals), THPS3's scripts
//     renamed as the set's, and the two THPS3 commands the port has made:
//       SetNeversoftSkater (THPS3.exe 0x0041B5F0) - the engine's PortedCareer_SetNeversoftSkater (career_cas_file.h);
//       reload_cas - THUG2's RefreshSkaterModel (as the Done page's - career_cas_thps3_done.ts TARGET_COMMANDS).
// A statement of none of these: the scripts aren't made (reported), the name check isn't run.

import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { TARGET_COMMANDS } from "./career_cas_thps3_done.ts";

export const NEVERSOFT_LIST = "master_neversoft_skater_list";

// THUG2's commands the scripts use as THPS3 did (the same names and arguments).
const KEPT = new Set(["foreachin", "istrue", "gotparam", "arraycontains", "stringequals"]);
// THPS3's commands made by the port.
const MADE: Readonly<Record<string, string>> = {
    setneversoftskater:
        "GetCurrentSkaterProfileIndex\nPortedCareer_SetNeversoftSkater player=<CurrentSkaterProfileIndex> <...>",
    // (the profile asked for here: the scripts it runs in are given only the name typed)
    reload_cas: `GetCurrentSkaterProfileIndex\n${TARGET_COMMANDS.reload_cas!}`,
};

export const portScript = (id: string, name: string): string => `${id}_${name.toLowerCase()}`;

export interface NeversoftScripts {
    ns: string; // the scripts (NeverScript), "" when not made
    made: Map<string, string>; // THPS3's script -> the port's (lower case)
    missing: string[]; // statements the port has no command for
}

// The scripts `start` reaches, translated (`scripts`: THPS3's script bodies by name; `global`: a word's name in the
// career's scripts - the career's own for a global THPS3's scripts change, career_cheats.ts careerGlobal - or undefined).
export function neversoftScripts(
    id: string,
    start: string,
    scripts: (name: string) => readonly string[] | undefined,
    global: (word: string) => string | undefined = () => undefined,
): NeversoftScripts {
    const made = new Map<string, string>();
    const missing: string[] = [];
    const bodies: string[] = [];
    const todo = [start.toLowerCase()];
    while (todo.length) {
        const name = todo.shift()!;
        if (made.has(name)) continue;
        const body = scripts(name);
        if (body === undefined) {
            missing.push(`${name}: not found`);
            continue;
        }
        made.set(name, portScript(id, name));
        const out: string[] = [];
        for (const line of body) {
            if (line === "") continue;
            // (a line's command: after `if` / `else` / `not`; a brace alone is a block's end)
            const words = line.split(/\s+/);
            let at = 0;
            while (["if", "else", "not", "}"].includes(words[at]?.toLowerCase() ?? "")) at++;
            const command = words[at];
            if (command === undefined || command === "{") {
                out.push(line);
                continue;
            }
            const lower = command.toLowerCase();
            const port = MADE[lower];
            if (port !== undefined) {
                out.push(...port.split("\n"));
                continue;
            }
            let text = line;
            // (a THPS3 script called, or given as ForEachIn's do=: the port's of it)
            const called = (n: string): boolean => !KEPT.has(n.toLowerCase()) && scripts(n) !== undefined;
            if (called(command)) {
                todo.push(lower);
                words[at] = portScript(id, command);
                text = words.join(" ");
            } else if (!KEPT.has(lower)) {
                missing.push(`${name}: ${command}`);
                continue;
            }
            text = text.replace(/\bdo=([A-Za-z0-9_]+)/g, (m, n: string) => {
                if (!called(n)) return m;
                todo.push(n.toLowerCase());
                return `do=${portScript(id, n)}`;
            });
            // (round T3CHEATS4: THPS3's state the career keeps - IsTrue give_neversoft_skaters reads the career's)
            text = text.replace(/(?<![<\w"])([A-Za-z_][A-Za-z0-9_]*)\b(?!\s*=|>)/g, (m, n: string) => global(n) ?? m);
            out.push(text);
        }
        bodies.push(`script ${portScript(id, name)} {\n${out.map((l) => `    ${l}`).join("\n")}\n}\n`);
    }
    return { ns: missing.length ? "" : bodies.join(""), made, missing };
}

// The list's entries with their appearances as the set's (`appearance`: appearanceText's, undefined when the body
// type isn't one of the set's - the entry left out, reported).
export function neversoftListText(
    list: qb.QbValue | undefined,
    names: ReadonlyMap<number, string>,
    appearance: (a: qb.Struct) => string | undefined,
    leftOut: string[],
): { text: string; count: number } | undefined {
    if (!Array.isArray(list)) return undefined;
    const entries: string[] = [];
    for (const e of list) {
        if (!(e instanceof qb.Struct)) continue;
        const parts: string[] = [];
        let look: string | undefined;
        for (const [k, v] of e.entries) {
            if (k === null) continue;
            const field = qb.nameText(k.value, names);
            if (field.toLowerCase() === "appearance" && v instanceof qb.Struct) look = appearance(v);
            else parts.push(`${field}=${qb.toNs(v, names).trim()}`);
        }
        if (look === undefined) {
            leftOut.push(`${NEVERSOFT_LIST}: an entry whose appearance has no body of the set (${parts[0] ?? "?"})`);
            continue;
        }
        entries.push(`{\n            ${parts.join("\n            ")}\n            appearance=${look}\n        }`);
    }
    return { text: `[\n        ${entries.join("\n        ")}\n    ]`, count: entries.length };
}
