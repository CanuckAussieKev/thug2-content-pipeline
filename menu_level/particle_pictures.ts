// NOT ORIGINAL (round SPLATGUARD) - the overlay's scripts' own particle pictures against the converted levels.
//
// A ported game's own particle pictures are written and loaded as `<game>_<name>` (core level_port/
// particle_textures.ts: each level of the game gets its picture files beside it and loads them; a career's engine
// particles are under images\<game>_particles), and every reference to one is renamed so - in the levels' scripts, made
// by the converter, and in the scripts this tool writes (the careers' tricks, bails, definitions in Levels.qb...),
// made by the pipeline. The two are made at different times: a level folder converted before the pipeline learnt to
// name a picture `<game>_<name>` (an older convert) has none of it, and the game then looks for a picture that isn't
// loaded - a TextureSplat with it crashed the original's code (the engine now logs it and draws nothing:
// src/engine/gfx/texture_dict.h report_missing_particle_texture). So the overlay is checked before it ships: every
// `<game>_<name>` particle picture its scripts name (picturesNamed: a `texture=` name or string, TextureSplat's name=
// string) is there for each level it may be drawn in - a level's own script's in that level's folder,
// any other script's in every level of that game (each level loads its own) - or among the overlay's images (a
// career's engine particles). A missing one fails make_menu_level: reconvert that game.

import * as fs from "node:fs";
import * as path from "node:path";
import { loadName, textureName } from "thug2-level-converter-core/level_port/particle_textures.ts";
import * as portedLevels from "thug2-level-converter-core/level_port/ported_levels.ts";
import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { reconvertCommand } from "./stale_levels.ts";

// A picture the overlay's scripts name that a level of its game hasn't.
export interface MissingPicture {
    game: string; // the ported game's id (thug1)
    name: string; // the picture's name (thug1_blood_01)
    levels: string[]; // the level folders without it
    scripts: string[]; // the overlay's scripts naming it (paths under the overlay, with /)
}

// Every file under `dir` (paths relative to it, with /), or none.
function filesUnder(dir: string): string[] {
    if (!fs.existsSync(dir)) return [];
    return (fs.readdirSync(dir, { recursive: true, withFileTypes: true }) as fs.Dirent[])
        .filter((e) => e.isFile())
        .map((e) => path.relative(dir, path.join(e.parentPath, e.name)).replaceAll("\\", "/"));
}

const PICTURE = /\.img\.xbx$/i;

// What names a particle picture (facts of THUG2's engine): a `texture` value - a particle system's (CreateParticleSystem
// texture=, a particle structure's or a ParticleObject node's Texture: the particle dictionary's texture of that name),
// a texture projection's -, as a name or a string; and the string TextureSplat takes as name= (THUG2.exe 0x00432860
// BoneRigModule::texture_splat reads name= or texture= as the texture's name). Any other `name=` string is no picture.
const TEXTURE = checksum("texture");
const NAME_KEY = checksum("name");
const TEXTURE_SPLAT = checksum("TextureSplat");
const NAME_TOKEN = 0x16;
const EQUALS = 0x07;
const STRINGS = new Set([0x1b, 0x1c]);
const EOL = new Set([0x01, 0x02]);
const u32 = (p: Uint8Array): number => (p[0]! | (p[1]! << 8) | (p[2]! << 16) | (p[3]! << 24)) >>> 0;
const stringOf = (p: Uint8Array): string => Buffer.from(p).toString("latin1").replace(/\0.*$/s, "");

// The particle pictures a .qb file names (see above), as it spells them: a string's text (its last path part), a name's
// text from the file's checksum names (a name it hasn't the text of is left out: nothing to compare with a file).
export function picturesNamed(data: Uint8Array): Set<string> {
    const source = new scriptPort.Source(data, "qb", true);
    const out = new Set<string>();
    const add = (text: string): void => {
        if (textureName(text)) out.add(loadName(text));
    };
    const walk = (v: QbValue, key: number | null): void => {
        if (v instanceof Name) {
            if (key === TEXTURE) {
                const text = source.names.get(v.value);
                if (text !== undefined) add(text);
            }
        } else if (typeof v === "string") {
            if (key === TEXTURE) add(v);
        } else if (v instanceof Struct) for (const [k, x] of v.entries) walk(x, k?.value ?? null);
        else if (Array.isArray(v)) for (const x of v) walk(x, key);
    };
    for (const v of source.globals.values()) walk(v, null);
    for (const body of source.scripts.values()) {
        // statement by statement: whether it is a TextureSplat (its command, or an object's: `obj:TextureSplat`)
        let begin = 0;
        for (let k = 0; k <= body.length; k++) {
            if (k < body.length && !EOL.has(body[k]!.t)) continue;
            const line = body.slice(begin, k);
            begin = k + 1;
            const splat = line.some(({ t, p }) => t === NAME_TOKEN && p.length >= 4 && u32(p) === TEXTURE_SPLAT);
            line.forEach(({ t, p }, j) => {
                const key = line[j - 2];
                if (line[j - 1]?.t !== EQUALS || key?.t !== NAME_TOKEN) return;
                const given = u32(key.p);
                if (STRINGS.has(t)) {
                    if (given === TEXTURE || (splat && given === NAME_KEY)) add(stringOf(p));
                } else if (t === NAME_TOKEN && p.length >= 4 && given === TEXTURE) {
                    const text = source.names.get(u32(p));
                    if (text !== undefined) add(text);
                }
            });
        }
    }
    return out;
}

// The `<game>_<name>` particle pictures a .qb file names, by game (`games`: the ported games' ids, lower case).
export function namedPictures(data: Uint8Array, games: readonly string[]): Map<string, Set<string>> {
    return namesByGame(picturesNamed(data), games);
}

// Picture names by the game whose prefix they have (the others left out).
function namesByGame(pictures: Iterable<string>, games: readonly string[]): Map<string, Set<string>> {
    const out = new Map<string, Set<string>>();
    for (const name of pictures) {
        const game = games.find((g) => name.toLowerCase().startsWith(`${g}_`));
        if (game === undefined) continue;
        if (!out.has(game)) out.set(game, new Set());
        out.get(game)!.add(name);
    }
    return out;
}

// The pictures the overlay's scripts name that aren't there. `levelsOf`: each ported game's level folders (under the
// overlay's levels\), by its id.
// (kept: a file's pictures as picturesNamed finds them - round OVERLAYADD: make_menu_level's memo)
export function missingParticlePictures(
    overlay: string,
    levelsOf: ReadonlyMap<string, readonly string[]>,
    kept: (full: string, find: () => string[]) => string[] = (_full, find) => find(),
): MissingPicture[] {
    const games = [...levelsOf.keys()].map((g) => g.toLowerCase());
    // the pictures there: each level folder's, and the overlay's images (anywhere under images\)
    const files = filesUnder(overlay);
    const inLevel = new Map<string, Set<string>>();
    const images = new Set<string>();
    for (const f of files) {
        if (!PICTURE.test(f)) continue;
        const parts = f.toLowerCase().split("/");
        const name = parts.at(-1)!.replace(PICTURE, "");
        if (parts[0] === "levels" && parts.length === 3) {
            if (!inLevel.has(parts[1]!)) inLevel.set(parts[1]!, new Set());
            inLevel.get(parts[1]!)!.add(name);
        } else if (parts[0] === "images") images.add(name);
    }
    const missing = new Map<string, MissingPicture>();
    for (const f of files) {
        if (!/\.qb$/i.test(f)) continue;
        const parts = f.toLowerCase().split("/");
        // (a level's own script: drawn in that level only; any other: in every level of the game)
        const ownLevel = parts[0] === "levels" && parts.length === 3 ? parts[1]! : null;
        const full = path.join(overlay, f);
        const named = kept(full, () => [...picturesNamed(fs.readFileSync(full))]);
        for (const [game, names] of namesByGame(named, games))
            for (const name of names) {
                if (images.has(name.toLowerCase())) continue;
                const levels = ownLevel !== null ? [ownLevel] : (levelsOf.get(game) ?? []).map((l) => l.toLowerCase());
                const lacking = levels.filter((l) => !inLevel.get(l)?.has(name.toLowerCase()));
                if (lacking.length === 0) continue;
                const key = `${game}\n${name.toLowerCase()}`;
                const entry = missing.get(key) ?? { game, name, levels: [], scripts: [] };
                for (const l of lacking) if (!entry.levels.includes(l)) entry.levels.push(l);
                if (!entry.scripts.includes(f)) entry.scripts.push(f);
                missing.set(key, entry);
            }
    }
    return [...missing.values()].sort((a, b) => (a.game + a.name).localeCompare(b.game + b.name));
}

// The failure's text: the pictures by game, and what to do.
export function missingPicturesText(missing: readonly MissingPicture[], gameFolder = "<game folder>"): string {
    const lines = ["the overlay's scripts name particle pictures its converted levels haven't (a stale convert):"];
    for (const m of missing)
        lines.push(
            `  ${m.name}: not in ${m.levels.length} ${m.game} level(s) (${m.levels.slice(0, 8).join(", ")}${m.levels.length > 8 ? ", ..." : ""}) - named in ${m.scripts.slice(0, 3).join(", ")}`,
        );
    for (const game of [...new Set(missing.map((m) => m.game))])
        lines.push(`reconvert ${game} (${reconvertCommand(game, gameFolder)}), then run make_menu_level again`);
    return lines.join("\n");
}

// Each ported game's level folders, by its id (its staging folder's: thug2-decomp-<id>), from the converted levels'
// entries (ported_levels.ts loadManifest; null: none) - every staging's game listed, with or without levels.
export function portedLevelFolders(
    entries: readonly { level: string; staging?: string }[] | null | undefined,
): Map<string, string[]> {
    const out = new Map<string, string[]>(portedLevels.STAGINGS.map((s) => [s.replace(/^thug2-decomp-/, ""), []]));
    for (const e of entries ?? []) {
        const game = (e.staging ?? "").replace(/^thug2-decomp-/, "").toLowerCase();
        if (!out.has(game)) out.set(game, []);
        out.get(game)!.push(e.level);
    }
    return out;
}

const USAGE = "usage: particle_pictures.ts [--game <game folder>] [--out <overlay folder>]";

// The check alone, on an overlay made already (make_menu_level runs it on each overlay it makes).
function main(): number {
    const { values } = parseCli(USAGE, {
        options: { game: { type: "string", default: "C:\\Games\\THUG2\\Game" }, out: { type: "string" } },
    });
    const game = resolveInstall(values.game, "thug2");
    const overlay = values.out || path.join(game, "thug2-decomp-data");
    const missing = missingParticlePictures(overlay, portedLevelFolders(portedLevels.loadManifest(game)?.levels));
    if (missing.length > 0) {
        print(`ERROR - ${missingPicturesText(missing)}`);
        return 1;
    }
    print("particle pictures: every one the overlay's scripts name is there");
    return 0;
}

if (isMain(import.meta.url)) await runMain(() => main());
