// NOT ORIGINAL - the data overlay's table of the script values only we have, net_values.txt: what the game's outbound
// network check (the decomp's src/wire/outbound_rules.h, src/game/online/net_outbound.h) must never send to a player of
// THUG2 or THUGPRO, whose game hasn't them.
//
// THUG2's receivers look a name up without checking it: a special item whose details structure isn't defined (message
// 0x77), a skater part that isn't in its slot's list (the appearance in 0x22 / 0x50) is a crash on their side. The
// overlay defines names THUG2 hasn't - THAW's BMX (thaw_bmx_details...), Anteara Mod's items and parts, the ported
// levels' scripts - next to THUG2's own (often in the same files: the overlay's specialitems.qb is THUG2's plus the
// bike). So the table lists, per value, only what the game's own scripts don't define:
//
//   <checksum> <kind>
//
//   kind  name   a top-level structure or script an overlay .qb defines and no .qb of the game's own (its archives in
//                Data\pre, its loose Data\scripts) does - what the messages name (a special item's details, a script
//                run on the other players' games);
//         part   a skater part (a `desc_id = <name>` in an overlay .qb) no .qb of the game's own names.
//
// Lines starting with # are comments. Written by make_menu_level.ts last, from every .qb in the overlay (all its
// folders: the top, front_end, anteara - any of them can be the one the game reads).

import * as fs from "node:fs";
import * as path from "node:path";
import { tokens } from "thug2-level-converter-core/level_port/qb.ts";

export const NET_VALUES = "net_values.txt";

export type ValueKind = "name" | "part";

const T_END = 0x00;
const T_EQUALS = 0x07;
const T_NAME = 0x16;
const T_OPEN_STRUCT = 0x03;
const T_CLOSE_STRUCT = 0x04;
const T_OPEN_ARRAY = 0x05;
const T_CLOSE_ARRAY = 0x06;
const T_SCRIPT = 0x23;
const T_END_SCRIPT = 0x24;
const DESC_ID = 0x4bb2084e; // checksum("desc_id")

export interface QbValues {
    names: Set<number>; // the top-level structures and scripts
    parts: Set<number>; // every `desc_id = <name>`
}

// The structures and scripts a .qb file defines at its top level and the parts it names. A file it can't read past is read as far as it can.
export function qbValues(qb: Uint8Array, into: QbValues = { names: new Set(), parts: new Set() }): QbValues {
    const list: Array<[number, number]> = [];
    try {
        for (const [, token, payload] of tokens(qb, true)) {
            const value = token === T_NAME && payload.length === 4 ? payload.readUInt32LE(0) : 0;
            list.push([token, value]);
            if (token === T_END) break;
        }
    } catch {
        // (a token it can't move past: what came before it stands)
    }
    let depth = 0;
    let inScript = false;
    for (let i = 0; i < list.length; i++) {
        const [token, value] = list[i]!;
        if (token === T_SCRIPT && !inScript) {
            const next = list[i + 1];
            if (next && next[0] === T_NAME) into.names.add(next[1]);
            inScript = true;
            continue;
        }
        if (token === T_END_SCRIPT) {
            inScript = false;
            continue;
        }
        if (token === T_OPEN_STRUCT || token === T_OPEN_ARRAY) depth += 1;
        else if (token === T_CLOSE_STRUCT || token === T_CLOSE_ARRAY) depth = Math.max(0, depth - 1);
        else if (token === T_NAME) {
            const next = list[i + 1];
            const after = list[i + 2];
            if (next && next[0] === T_EQUALS) {
                if (depth === 0 && !inScript && after && after[0] === T_OPEN_STRUCT) into.names.add(value);
                if (value === DESC_ID && after && after[0] === T_NAME) into.parts.add(after[1]);
            }
        }
    }
    return into;
}

// Every .qb (or .qb.xbx) under `folder`.
function qbFilesUnder(folder: string): string[] {
    if (!fs.existsSync(folder)) return [];
    const out: string[] = [];
    const walk = (dir: string): void => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(full);
            else if (/\.qb(\.xbx)?$/i.test(entry.name)) out.push(full);
        }
    };
    walk(folder);
    return out.sort();
}

// The values of the overlay's .qb files that the game's own (`base`: the game's .qb files' contents) don't have.
export function oursOnly(
    overlay: Iterable<Uint8Array>,
    base: Iterable<Uint8Array>,
): { names: number[]; parts: number[] } {
    const theirs: QbValues = { names: new Set(), parts: new Set() };
    for (const qb of base) qbValues(qb, theirs);
    const ours: QbValues = { names: new Set(), parts: new Set() };
    for (const qb of overlay) qbValues(qb, ours);
    const order = (a: number, b: number): number => a - b;
    return {
        names: [...ours.names].filter((n) => !theirs.names.has(n)).sort(order),
        parts: [...ours.parts].filter((n) => !theirs.parts.has(n)).sort(order),
    };
}

const hex = (value: number): string => `0x${(value >>> 0).toString(16).toUpperCase().padStart(8, "0")}`;

export function netValuesText(values: { names: readonly number[]; parts: readonly number[] }): string {
    const lines = [
        "# Script values only this overlay has (make_menu_level.ts - menu_level/net_values.ts): checksum, kind.",
        "# name: a top-level definition no .qb of the game's own makes; part: a skater part (desc_id) the game's own never names.",
        ...values.names.map((n) => `${hex(n)} name`),
        ...values.parts.map((n) => `${hex(n)} part`),
    ];
    return `${lines.join("\n")}\n`;
}

// The table for `overlay`, the game's own .qb files read from `prxQbs` (each archive's .qb files) and the loose
// `dataScripts` folder (if there is one).
export function writeNetValues(overlay: string, prxQbs: Iterable<Uint8Array>, dataScripts: string): string {
    return writeNetValuesOver(overlay, gameValues(prxQbs, dataScripts));
}

/** The values the game's own .qb files have (writeNetValues' base), with how many files they came from. */
export interface GameValues {
    names: number[];
    parts: number[];
    files: number;
}

export function gameValues(prxQbs: Iterable<Uint8Array>, dataScripts: string): GameValues {
    const theirs: QbValues = { names: new Set(), parts: new Set() };
    let files = 0;
    for (const qb of prxQbs) {
        qbValues(qb, theirs);
        files += 1;
    }
    for (const file of qbFilesUnder(dataScripts)) {
        qbValues(fs.readFileSync(file), theirs);
        files += 1;
    }
    return { names: [...theirs.names], parts: [...theirs.parts], files };
}

/**
 * writeNetValues with the game's values given (gameValues - round OVERLAYADD: kept by make_menu_level), each overlay
 * file's values through `kept` (by its path: the values qbValues finds in it).
 */
export function writeNetValuesOver(
    overlay: string,
    game: GameValues,
    kept: (file: string, read: () => { names: number[]; parts: number[] }) => { names: number[]; parts: number[] } = (
        _file,
        read,
    ) => read(),
): string {
    const theirs = { names: new Set(game.names), parts: new Set(game.parts) };
    const ours = { names: new Set<number>(), parts: new Set<number>() };
    const overlayQbs = qbFilesUnder(overlay);
    for (const file of overlayQbs) {
        const v = kept(file, () => {
            const one = qbValues(fs.readFileSync(file));
            return { names: [...one.names], parts: [...one.parts] };
        });
        for (const n of v.names) ours.names.add(n);
        for (const n of v.parts) ours.parts.add(n);
    }
    const order = (a: number, b: number): number => a - b;
    const values = {
        names: [...ours.names].filter((n) => !theirs.names.has(n)).sort(order),
        parts: [...ours.parts].filter((n) => !theirs.parts.has(n)).sort(order),
    };
    const file = path.join(overlay, NET_VALUES);
    fs.writeFileSync(file, netValuesText(values));
    return `online value table: ${file} (${values.names.length} names, ${values.parts.length} parts only ours; ${overlayQbs.length} overlay .qb, ${game.files} of the game's)`;
}
