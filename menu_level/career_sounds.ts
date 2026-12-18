// NOT ORIGINAL - the sounds a ported career's trick scripts play (round GLOBALSFX3).
//
// The career's tricks are its game's own scripts (careers\<game>_scripts, career_tricks.ts): they play the sounds of
// the game's start-up script (skater_sfx.qb: foleymove01, boneless09, HUD_specialtrickAA...). THUG2's sound table is flat
// by the name without folders, and THUG2 loads some of those names itself at start-up, so a play of the name played
// THUG2's file. The rule is the converters' (core level_port/sound_clash.ts, GLOBALSFX2): a start-up sound of the game
// whose name THUG2 loads at start-up is loaded under a name of its own, `<game>_<name>` in a folder of its own - the
// same path the game's converter gives it (sounds\<game>\<dirs>\<game>_<name>) - and every play of the name in the
// scripts built from the game's is of that name.
//
// What this makes, from the built scripts:
//   - renameBuilt: the plays (a name argument of a sound command, a value given to a sound parameter - core
//     soundParams / soundRefs over the built scripts and THUG2's) rewritten in place, and the sounds the scripts play;
//   - the loader: a script `<id>_career_sounds` with a LoadSound of each start-up sound of the game the scripts play, run
//     by ported_career_level_qb whenever one of the career's levels loads (LoadSound loads once: a name already in the
//     table is left, sfx.cpp ingest_sound);
//   - the files: the sounds' .snd, from the game's install, where the converter's staging folder hasn't written them.

import * as fs from "node:fs";
import * as path from "node:path";
import { baseName, type PermSound } from "thug2-level-converter-core/level_port/perm_sounds.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import type { Thug2 } from "thug2-level-converter-core/level_port/script_port.ts";
import { readWav, writeSnd } from "thug2-level-converter-core/level_port/snd.ts";
import {
    renameCode,
    scriptList,
    soundParams,
    startupNames,
    type Word,
} from "thug2-level-converter-core/level_port/sound_clash.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";

// The game's start-up scripts: THUG2's and each source game's (the converters' PERM_ENTRY).
export const THUG2_ENTRY = "LoadPermSounds";
export const PERM_ENTRY: Readonly<Record<string, string>> = {
    THPS3: "LoadPermSFX",
    THPS4: "LoadPermSounds",
};
// The sounds folder under the game's install (career_skin.ts SOUND_ROOT).
const SOUND_ROOT: Readonly<Record<string, readonly string[]>> = {
    THPS3: ["data", "sounds"],
    THPS4: ["data", "sounds", "Wav"],
};

export interface CareerSounds {
    game: string; // "thps4": the folder under sounds\ and the new names' prefix
    perm: PermSound[]; // the game's start-up sounds
    renamed: Map<number, string>; // those of THUG2's names: the checksum of the name -> `<game>_<name>`
    refs: number; // the names rewritten in the built scripts
    played: Set<number>; // the start-up sounds the built scripts play, as the scripts now name them
    soundsPlayed: number; // all the sound names the built scripts name
}

const wordsOf = (code: Uint8Array): Word[] =>
    [...qb.tokens(Buffer.concat([Buffer.from(code), Buffer.from([0])]), true)].map(([, t, p]) => ({ t, p }));

// Rewrites the sound names of the built scripts (`scripts`, in place) that are of the game's start-up sounds with THUG2's
// names; `names` gets the new names' text. `perm`: the game's start-up sounds (core perm_sounds.permSounds).
export function renameBuilt(
    game: string,
    perm: readonly PermSound[],
    scripts: Map<number, Buffer>,
    names: Map<number, string>,
    t2: Thug2,
): CareerSounds {
    const prefix = game.toLowerCase();
    const startup = startupNames((n) => t2.scriptBody(n), THUG2_ENTRY);
    const renamed = new Map<number, string>();
    for (const p of perm) if (startup.has(p.name)) renamed.set(p.name, `${prefix}_${baseName(p.path)}`);
    const all = scriptList(
        [...scripts.values()].map(wordsOf),
        [...t2.bodies.keys()].map((k): [number, readonly Word[]] => [k, t2.scriptBody(k) ?? []]),
    );
    const params = soundParams(all);
    const known = new Set(all.map(([k]) => k));
    let refs = 0;
    const played = new Set<number>();
    const permNames = new Set(perm.map((p) => p.name));
    const everyName = new Set<number>();
    for (const [key, code] of scripts) {
        const got = renameCode(code, renamed, params, known);
        scripts.set(key, got.code);
        refs += got.refs;
        for (const n of got.played) {
            everyName.add(n);
            const now = renamed.has(n) ? qb.checksum(renamed.get(n)!) : n;
            if (permNames.has(n)) played.add(now);
        }
    }
    for (const [, to] of renamed) names.set(qb.checksum(to), to);
    return {
        game: prefix,
        perm: [...perm],
        renamed,
        refs,
        played,
        soundsPlayed: everyName.size,
    };
}

// The path a start-up sound is loaded under (below the data folder's sounds\): THUG2's names get the new last part.
export function loadPath(sounds: CareerSounds, sound: PermSound): string {
    const parts = sound.path.split(/[\\/]/).filter(Boolean);
    const last = parts.pop() ?? sound.path;
    const to = sounds.renamed.get(sound.name);
    return [sounds.game, ...parts, to ?? last].join("\\");
}

// Whether the built scripts play a start-up sound (under its new name when it has one).
const isPlayed = (sounds: CareerSounds, s: PermSound): boolean =>
    sounds.played.has(sounds.renamed.has(s.name) ? qb.checksum(sounds.renamed.get(s.name)!) : s.name);

// The loads of the start-up sounds the built scripts play, as the script `<id>_career_sounds` (NeverScript); "" when none.
export function loaderNs(id: string, sounds: CareerSounds, names: ReadonlyMap<number, string>): string {
    const word = (t: PermSound["params"][number]): string => {
        switch (t.t) {
            case 0x16:
                return names.get(t.p.readUInt32LE(0)) ?? `#"${t.p.readUInt32LE(0).toString(16).padStart(8, "0")}"`;
            case 0x07:
                return "=";
            case 0x17:
                return String(t.p.readInt32LE(0));
            case 0x1a:
                return String(t.p.readFloatLE(0));
            default:
                throw new TypeError(`LoadSound: a parameter token ${t.t.toString(16)} this writer doesn't know`);
        }
    };
    const seen = new Set<string>();
    let body = "";
    for (const s of sounds.perm) {
        if (!isPlayed(sounds, s)) continue;
        const to = loadPath(sounds, s);
        if (seen.has(to.toLowerCase())) continue;
        seen.add(to.toLowerCase());
        body += `    LoadSound "${to.replaceAll("\\", "\\\\")}" ${s.params.map(word).join(" ")}\n`;
    }
    return body === "" ? "" : `script ${loaderName(id)} {\n${body}}\n`;
}

export const loaderName = (id: string): string => `${id}_career_sounds`;

// The .snd files of the loaded sounds, by their path under the overlay (`sounds\<game>\...`): from `install` (the game's
// install folder), except those `staged` (the converter's staging folder, which holds sounds\<game>\... too) has.
export function soundFiles(
    sounds: CareerSounds,
    install: string | undefined,
    staged: string | undefined,
    gameKey: string,
): { files: Map<string, Buffer>; report: string[] } {
    const files = new Map<string, Buffer>();
    const report: string[] = [];
    const root = install === undefined ? undefined : SOUND_ROOT[gameKey.toUpperCase()];
    for (const s of sounds.perm) {
        const to = loadPath(sounds, s);
        if (!isPlayed(sounds, s)) continue;
        const rel = path.join("sounds", ...to.split("\\"));
        if (staged !== undefined && fs.existsSync(path.join(staged, `${rel}.snd`))) continue;
        const parts = s.path.split(/[\\/]/).filter(Boolean);
        const wav =
            install === undefined || root === undefined
                ? null
                : findCaseless(install, ...root, ...parts.map((p, i) => (i === parts.length - 1 ? `${p}.wav` : p)));
        if (wav === null) {
            report.push(`${s.path}: no file`);
            continue;
        }
        try {
            const decoded = readWav(fs.readFileSync(wav), wav);
            files.set(`${rel}.snd`, writeSnd(decoded.samples, decoded.rate, decoded.looping));
        } catch (e) {
            report.push(`${s.path}: unreadable (${(e as Error).message})`);
        }
    }
    return { files, report };
}
