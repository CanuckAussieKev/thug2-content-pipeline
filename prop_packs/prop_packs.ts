// NOT ORIGINAL - prop packs (pack.ts): the level editor's Content Browser runs these with the Node runtime it ships
// (the decomp's src/editor/level_editor_content.h):
//
//   node prop_packs/prop_packs.ts catalogue --game <THUG2> [--out <folder>] [--levels A,B]
//   node prop_packs/prop_packs.ts thumbs --game <THUG2> --level <L> | --all [--out <folder>] [--size N]
//   node prop_packs/prop_packs.ts extract --game <THUG2> --level <L> --piece <name> [--out <folder>]
//   node prop_packs/prop_packs.ts sync [--out <folder>]
//   node prop_packs/prop_packs.ts prefab-thumb --game <THUG2> --prefab <file> [--out <folder>] [--size N]
//   node prop_packs/prop_packs.ts prefab-thumbs --game <THUG2> --prefabs <folder> [--out <folder>] [--size N]
//
// <THUG2>: the game folder whose Data\levels are read (only read). <out> (default: the game folder): where the packs
// go - <out>\thug2-decomp-props (catalogue.txt, levels\<pack>\, images\props\<level>\) - and, when <out> has the data
// overlay (thug2-decomp-data), copied into it too, where the game reads them (make_menu_level.ts makes the overlay
// again with them: `sync`).
//
//   catalogue  every level's pieces into catalogue.txt (a level kept from the last run while its scene file's size
//              and time are the same). Lines (tab-separated):
//                prop-catalogue 1
//                level <L> <pieces> <scene bytes> <scene time>
//                piece <L> <name> <checksum> <triangles> <textures> <rails> <min x y z> <max x y z>
//              It prints "level <L> <pieces>" as it goes.
//   thumbs     a small picture of each of the level's pieces (thumbnail.ts), images\props\<l>\<checksum>.img.xbx
//              (those there kept while the folder's stamp, thumbs.txt, names this renderer's version and the size);
//              prints "thumb <L> <checksum>" for each one made, then "thumbs <L> <count>". --all: every level's.
//   extract    the piece cut out into a pack (pack.ts makePack); prints "pack <id>" (made again only when its level
//              changed since).
//   sync       the packs and pictures copied into the overlay.
//   prefab-thumb  a level editor prefab's picture (prefabThumb below).
//   prefab-thumbs every prefab's picture drawn again when drawn by another version or size, or missing (prefabThumbs).
//   extract-objects  (round EDCONTENT3) --level <L> --name <name> --objects <node>,<node>...: the sectors of things the
//              game draws with their sectors (LevelObjects - a bouncy set's members) cut out into an object pack
//              (pack.ts makeObjectPack); prints "pack <id>" (made again only when its level changed since).
//   objects    (round EDCONTENT3) [--levels A,B]: each level's things drawn by their sectors counted - "objects <L>
//              <LevelObjects> <bouncy> <sets> <placeable>", a "refused <L> <name> <why>" line for each bouncy one that
//              can't be placed -, then "objects all ..." the totals.

import * as fs from "node:fs";
import * as path from "node:path";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { readTex, type TexFile } from "thug2-level-converter-core/level_port/tex.ts";
import {
    type Material,
    readScene,
    type Scene,
    type Sector,
} from "thug2-level-converter-core/level_port/thug2_scene.ts";
import { exitWith, isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { findCaseless, resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { hex8 } from "thug2-level-converter-core/lib/text.ts";
import { nativeImg } from "../menu_level/loading_art.ts";
import {
    cloneSector,
    countObjects,
    gameLevelDirs,
    gameLevels,
    levelDir,
    levelsOf,
    MANIFEST_VERSION,
    makeObjectPack,
    makePack,
    objectPackId,
    packId,
    piecesOf,
    placeSector,
    readLevel,
    readLevelFrom,
    type Sources,
    writePack,
} from "./pack.ts";
import { readLayoutProps } from "./retail_props.ts";
import { TextureSet, THUMB_VERSION, thumbnail } from "./thumbnail.ts";

const USAGE =
    "usage: prop_packs.ts catalogue|thumbs|extract|extract-objects|objects|prefab-thumb|prefab-thumbs|sync --game THUG2 [--out FOLDER] [--level L | --all] [--levels A,B] [--piece NAME] [--name NAME --objects A,B] [--prefab FILE] [--prefabs FOLDER] [--size N]";

export const PROPS_FOLDER = "thug2-decomp-props";
export const OVERLAY = "thug2-decomp-data";
export const CATALOGUE = "catalogue.txt";
// (round EDIMPORT) The models the level editor imported as pieces (editor_import/mesh_import.ts --as props): a source
// beside the game's, <out>\thug2-decomp-props\models\Data\levels\<name> - each catalogued, pictured and cut into
// packs as a level of the game's is.
export const MODELS = "models";
export const modelsRoot = (out: string): string => path.join(out, PROPS_FOLDER, MODELS);
const THUMB_SIZE = 64;
// (a level's pictures folder: the renderer's version and the size its pictures were drawn with - not copied into the
// overlay)
const THUMB_STAMP = "thumbs.txt";

function sceneStamp(game: Sources, level: string): { bytes: number; time: number } {
    const dir = levelDir(game, level);
    const file = findCaseless(dir, `${path.basename(dir)}.scn.xbx`);
    const stat = file ? fs.statSync(file) : null;
    return { bytes: stat?.size ?? 0, time: Math.floor(stat?.mtimeMs ?? 0) };
}

const f = (v: number) => String(Math.round(v * 10) / 10);

export function catalogue(game: Sources, out: string, only: readonly string[] | null): void {
    const folder = path.join(out, PROPS_FOLDER);
    fs.mkdirSync(folder, { recursive: true });
    const file = path.join(folder, CATALOGUE);
    const old = new Map<string, { head: string; pieces: string[] }>();
    if (fs.existsSync(file)) {
        for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
            const w = line.split("\t");
            if (w[0] === "level") old.set(w[1]!.toLowerCase(), { head: line, pieces: [] });
            else if (w[0] === "piece") old.get(w[1]!.toLowerCase())?.pieces.push(line);
        }
    }
    const lines = ["prop-catalogue\t1"];
    for (const level of levelsOf(game)) {
        const stamp = sceneStamp(game, level);
        const kept = old.get(level.toLowerCase());
        const wanted = !only || only.some((l) => l.toLowerCase() === level.toLowerCase());
        const same = kept?.head.split("\t").slice(3, 5).join("\t") === `${stamp.bytes}\t${stamp.time}`;
        if (kept && (same || !wanted)) {
            lines.push(kept.head, ...kept.pieces);
            print(`level ${level} ${kept.pieces.length}`);
            continue;
        }
        if (!wanted) continue;
        let data: ReturnType<typeof readLevel>;
        try {
            data = readLevel(game, level, false);
        } catch (err) {
            print(`skipped ${level}: ${(err as Error).message}`);
            continue;
        }
        const pieces = piecesOf(data);
        lines.push(["level", level, pieces.length, stamp.bytes, stamp.time].join("\t"));
        for (const p of pieces)
            lines.push(
                [
                    "piece",
                    level,
                    p.name,
                    hex8(p.checksum).toLowerCase(),
                    p.triangles,
                    p.textures.length,
                    p.rails.length,
                    f(p.box.min.x),
                    f(p.box.min.y),
                    f(p.box.min.z),
                    f(p.box.max.x),
                    f(p.box.max.y),
                    f(p.box.max.z),
                ].join("\t"),
            );
        print(`level ${level} ${pieces.length}`);
    }
    fs.writeFileSync(file, `${lines.join("\n")}\n`);
    print(`catalogue ${file}`);
}

// A file written under the props folder and, when the overlay is there, the same into it. (round PROPLINK) The
// overlay's copy may be a link of the props folder's (sync): written there already, it is left; another file there is
// replaced, never written through (it may be linked from elsewhere).
function writeBoth(out: string, relative: string, data: Buffer): void {
    const own = path.join(out, PROPS_FOLDER, ...relative.split("/"));
    fs.mkdirSync(path.dirname(own), { recursive: true });
    fs.writeFileSync(own, data);
    for (const root of overlayRoot(out)) {
        const target = path.join(root, ...relative.split("/"));
        if (sameFileOnDisk(own, target)) continue;
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.rmSync(target, { force: true });
        fs.writeFileSync(target, data);
    }
}

// Whether two paths are one file on disk (hard links of it): its volume and file id.
export function sameFileOnDisk(a: string, b: string): boolean {
    try {
        const x = fs.statSync(a, { bigint: true });
        const y = fs.statSync(b, { bigint: true });
        return x.dev === y.dev && x.ino === y.ino;
    } catch {
        return false;
    }
}

function overlayRoot(out: string): string[] {
    const overlay = path.join(out, OVERLAY);
    return fs.existsSync(overlay) ? [overlay] : [];
}

export function thumbs(game: Sources, out: string, level: string, size: number): number {
    const data = readLevel(game, level, true);
    const materials = new Map(data.scene.materials.map((m) => [m.checksum, m]));
    const textures = new TextureSet(data.tex);
    const sectors = new Map(data.scene.sectors.map((s) => [s.checksum, s]));
    const folder = path.join(out, PROPS_FOLDER, "images", "props", data.level.toLowerCase());
    const stampFile = path.join(folder, THUMB_STAMP);
    const stamp = `prop-thumbs ${THUMB_VERSION} ${size}
`;
    // (pictures of another renderer or size: all drawn again)
    const current = fs.existsSync(stampFile) && fs.readFileSync(stampFile, "utf8") === stamp;
    let made = 0;
    for (const piece of piecesOf(data)) {
        const name = hex8(piece.checksum).toLowerCase();
        const relative = `images/props/${data.level.toLowerCase()}/${name}.img.xbx`;
        const here = path.join(out, PROPS_FOLDER, ...relative.split("/"));
        if (!current || !fs.existsSync(here)) {
            const parts = piece.members.map((m) => sectors.get(m)!);
            writeBoth(out, relative, nativeImg(thumbnail(parts, materials, textures, size)));
            made += 1;
        } else {
            for (const root of overlayRoot(out)) {
                const target = path.join(root, ...relative.split("/"));
                if (!fs.existsSync(target)) {
                    fs.mkdirSync(path.dirname(target), { recursive: true });
                    fs.copyFileSync(here, target);
                }
            }
        }
        print(`thumb ${data.level} ${name}`);
    }
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(stampFile, stamp);
    print(`thumbs ${data.level} ${made}`);
    return made;
}

export function extract(game: Sources, out: string, level: string, pieceName: string): string {
    const id = packId(path.basename(levelDir(game, level)), pieceName);
    const folder = path.join(out, PROPS_FOLDER, "levels", id);
    const stampFile = path.join(folder, "source.txt");
    const stamp = sceneStamp(game, level);
    // (the level's scene and the way packs are cut: a pack cut by an older rule is cut again)
    const stampText = `${stamp.bytes} ${stamp.time} ${MANIFEST_VERSION}\n`;
    if (fs.existsSync(stampFile) && fs.readFileSync(stampFile, "utf8") === stampText) {
        syncPack(out, id);
        print(`pack ${id}`);
        return id;
    }
    const data = readLevel(game, level, true);
    const piece = piecesOf(data).find((p) => p.name.toLowerCase() === pieceName.toLowerCase());
    if (!piece) exitWith(`${level} has no piece named ${pieceName}`);
    const pack = makePack(data, piece);
    writePack(pack, path.join(out, PROPS_FOLDER));
    fs.writeFileSync(stampFile, stampText);
    syncPack(out, id);
    print(`pack ${id}`);
    return id;
}

// The game's data overlay (null: none) - the ported levels, and THUG2's levels' edited node arrays.
function overlayOf(install: string): string | null {
    return findCaseless(install, OVERLAY) ?? null;
}

// A node's name as the command line spells it: a name, or 0x<hex>.
function nodeName(text: string): number {
    return /^0x[0-9a-f]{1,8}$/i.test(text) ? Number.parseInt(text.slice(2), 16) >>> 0 : checksum(text);
}

// (the level read as the game reads it: the overlay's files first - gameLevelDirs)
export function extractObjects(
    game: Sources,
    overlay: string | null,
    out: string,
    level: string,
    name: string,
    objects: readonly string[],
): string {
    const dirs = gameLevelDirs(overlay, game, level);
    if (!dirs.length) exitWith(`no level ${level}`);
    const id = objectPackId(path.basename(dirs[0]!), name);
    const folder = path.join(out, PROPS_FOLDER, "levels", id);
    const stampFile = path.join(folder, "source.txt");
    const scene = dirs.map((d) => findCaseless(d, `${path.basename(dirs[0]!)}.scn.xbx`)).find((f) => f);
    const stat = scene ? fs.statSync(scene) : null;
    const stamp = { bytes: stat?.size ?? 0, time: Math.floor(stat?.mtimeMs ?? 0) };
    // (the level's scene, the way packs are cut and the members: a pack cut by an older rule, or of others, cut again)
    const stampText = `${stamp.bytes} ${stamp.time} ${MANIFEST_VERSION} ${objects.join(",")}\n`;
    if (fs.existsSync(stampFile) && fs.readFileSync(stampFile, "utf8") === stampText) {
        syncPack(out, id);
        print(`pack ${id}`);
        return id;
    }
    const data = readLevelFrom(dirs, true);
    let pack: ReturnType<typeof makeObjectPack>;
    try {
        pack = makeObjectPack(data, name, objects.map(nodeName));
    } catch (err) {
        exitWith((err as Error).message);
    }
    writePack(pack, path.join(out, PROPS_FOLDER));
    fs.writeFileSync(stampFile, stampText);
    syncPack(out, id);
    print(`pack ${id}`);
    return id;
}

// Every level's things drawn by their sectors counted (countObjects); the totals.
export function objectsCensus(game: Sources, overlay: string | null, only: readonly string[] | null): number[] {
    const total = [0, 0, 0, 0];
    for (const level of gameLevels(overlay, game)) {
        if (only && !only.some((l) => l.toLowerCase() === level.toLowerCase())) continue;
        let data: ReturnType<typeof readLevel>;
        try {
            data = readLevelFrom(gameLevelDirs(overlay, game, level), false);
        } catch (err) {
            print(`skipped ${level}: ${(err as Error).message}`);
            continue;
        }
        const c = countObjects(data);
        print(`objects ${level} ${c.levelObjects} ${c.bouncy} ${c.sets} ${c.placeable}`);
        for (const r of c.refused) print(`refused ${level} ${r.name} ${r.why}`);
        [c.levelObjects, c.bouncy, c.sets, c.placeable].forEach((n, i) => {
            total[i]! += n;
        });
    }
    print(`objects all ${total.join(" ")}`);
    return total;
}

// Links `from` to `to` (a new file); false when it can't - then the file is copied (round PROPLINK: make_menu_level's
// LinkGuard, overlay_build.ts).
export type Link = (from: string, to: string) => boolean;

// The props folder's files under `from` into `to`: each linked when `link` can, else copied. A file there already is
// left when it is the same file on disk, else replaced - never written through: it may be a link of another folder's.
function copyTree(from: string, to: string, link: Link | null = null): number {
    if (!fs.existsSync(from)) return 0;
    let n = 0;
    for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
        const a = path.join(from, entry.name);
        const b = path.join(to, entry.name);
        if (entry.isDirectory()) n += copyTree(a, b, link);
        else if (entry.isFile() && entry.name !== "source.txt" && entry.name !== THUMB_STAMP) {
            n += 1;
            if (sameFileOnDisk(a, b)) continue;
            fs.mkdirSync(to, { recursive: true });
            fs.rmSync(b, { force: true });
            if (link?.(a, b)) continue;
            fs.copyFileSync(a, b);
        }
    }
    return n;
}

function syncPack(out: string, id: string): void {
    for (const overlayDir of overlayRoot(out))
        copyTree(path.join(out, PROPS_FOLDER, "levels", id), path.join(overlayDir, "levels", id));
}

// The packs and the pictures into an overlay folder (make_menu_level calls this after making it again): linked from
// the props folder by `link` when it can (round PROPLINK: 6,203 files were copied on every level-editor add), else
// copied. The count of files.
export function sync(out: string, overlay = path.join(out, OVERLAY), link: Link | null = null): number {
    const props = path.join(out, PROPS_FOLDER);
    if (!fs.existsSync(props) || !fs.existsSync(overlay)) return 0;
    return (
        copyTree(path.join(props, "levels"), path.join(overlay, "levels"), link) +
        copyTree(path.join(props, "images"), path.join(overlay, "images"), link)
    );
}

// A prefab's picture (the level editor's prefabs - src/editor/level_editor_prefabs.h: a layout fragment, its pieces
// as `clone` records of the level's own sectors or of prop packs' - `source <scene> <level>`, `prop <pack>`): its
// pieces placed as the records say and drawn as the pieces' pictures are, images\prefabs\<id>.img.xbx. Prints
// "thumb prefab <id>" (the picture is the background alone when none of its pieces is found).
export function prefabThumb(game: Sources, out: string, file: string, size: number): string {
    const id = path.basename(file).replace(/\.txt$/i, "");
    const text = fs.readFileSync(file, "utf8");
    const records = readLayoutProps(text);
    const level = /^source\s+\S+\s+(\S+)/m.exec(text)?.[1];
    const sources = new Map<number, Sector>();
    const materials = new Map<number, Material>();
    const textures = new TextureSet();
    const add = (scene: Scene, tex: TexFile | null): void => {
        for (const s of scene.sectors) if (!sources.has(s.checksum)) sources.set(s.checksum, s);
        for (const m of scene.materials) if (!materials.has(m.checksum)) materials.set(m.checksum, m);
        if (tex) textures.add(tex);
    };
    for (const pack of records.packs) {
        const dir = path.join(out, PROPS_FOLDER, "levels", pack);
        const scn = path.join(dir, `${pack}.scn.xbx`);
        const tex = path.join(dir, `${pack}.tex.xbx`);
        if (!fs.existsSync(scn)) continue;
        add(readScene(fs.readFileSync(scn), scn), fs.existsSync(tex) ? readTex(fs.readFileSync(tex), tex) : null);
    }
    const wanted = records.clones.some((c) => !sources.has(c.source));
    if (wanted && level && level !== "-" && levelsOf(game).some((l) => l.toLowerCase() === level.toLowerCase())) {
        const data = readLevel(game, level, true);
        add(data.scene, data.tex);
    }
    const parts: Sector[] = [];
    records.clones.forEach((c, k) => {
        const source = sources.get(c.source);
        if (!source) return;
        const copy = cloneSector(source, k + 1);
        placeSector(copy, c.placement);
        parts.push(copy);
    });
    writeBoth(out, `images/prefabs/${id}.img.xbx`, nativeImg(thumbnail(parts, materials, textures, size)));
    print(`thumb prefab ${id}`);
    return id;
}

// Every prefab's picture in `folder` (the editor's prefab files, <id>.txt) drawn again when the pictures there were drawn
// by another version or at another size - as a level's (thumbs) -, or is missing. The editor asks once a run. The number
// drawn.
export function prefabThumbs(game: Sources, out: string, folder: string, size: number): number {
    const pictures = path.join(out, PROPS_FOLDER, "images", "prefabs");
    const stampFile = path.join(pictures, THUMB_STAMP);
    const stamp = `prefab-thumbs ${THUMB_VERSION} ${size}
`;
    const current = fs.existsSync(stampFile) && fs.readFileSync(stampFile, "utf8") === stamp;
    const files = fs.existsSync(folder)
        ? fs
              .readdirSync(folder)
              .filter((name) => /\.txt$/i.test(name))
              .sort()
        : [];
    let made = 0;
    for (const name of files) {
        const id = name.replace(/\.txt$/i, "");
        if (current && fs.existsSync(path.join(pictures, `${id}.img.xbx`))) continue;
        prefabThumb(game, out, path.join(folder, name), size);
        made += 1;
    }
    fs.mkdirSync(pictures, { recursive: true });
    fs.writeFileSync(stampFile, stamp);
    print(`prefab-thumbs ${made}`);
    return made;
}

async function main(): Promise<number> {
    const { values, positionals } = parseCli(USAGE, {
        allowPositionals: true,
        options: {
            game: { type: "string" },
            out: { type: "string" },
            level: { type: "string" },
            levels: { type: "string" },
            piece: { type: "string" },
            size: { type: "string" },
            prefab: { type: "string" },
            prefabs: { type: "string" },
            name: { type: "string" },
            objects: { type: "string" },
            all: { type: "boolean" },
        },
    });
    const command = positionals[0] ?? "";
    if (command === "sync") {
        if (!values.out && !values.game) exitWith(USAGE);
        print(`synced ${sync(values.out ?? values.game!)} file(s)`);
        return 0;
    }
    if (
        !values.game ||
        !["catalogue", "thumbs", "extract", "extract-objects", "objects", "prefab-thumb", "prefab-thumbs"].includes(
            command,
        )
    )
        exitWith(USAGE);
    const install = resolveInstall(values.game, "thug2");
    const out = values.out ?? install;
    // (the game's levels and the models imported as pieces)
    const game: Sources = [install, modelsRoot(out)];
    if (command === "prefab-thumb") {
        if (!values.prefab) exitWith(USAGE);
        prefabThumb(game, out, values.prefab, values.size ? Number.parseInt(values.size, 10) : THUMB_SIZE);
    } else if (command === "prefab-thumbs") {
        if (!values.prefabs) exitWith(USAGE);
        prefabThumbs(game, out, values.prefabs, values.size ? Number.parseInt(values.size, 10) : THUMB_SIZE);
    } else if (command === "extract-objects") {
        if (!values.level || !values.name || !values.objects) exitWith(USAGE);
        extractObjects(game, overlayOf(install), out, values.level, values.name, values.objects.split(","));
    } else if (command === "objects") {
        objectsCensus(game, overlayOf(install), values.levels ? values.levels.split(",") : null);
    } else if (command === "catalogue") {
        catalogue(game, out, values.levels ? values.levels.split(",") : null);
    } else if (command === "thumbs") {
        if (!values.level === !values.all) exitWith(USAGE);
        const size = values.size ? Number.parseInt(values.size, 10) : THUMB_SIZE;
        for (const level of values.all ? levelsOf(game) : [values.level!]) thumbs(game, out, level, size);
    } else {
        if (!values.level || !values.piece) exitWith(USAGE);
        extract(game, out, values.level, values.piece);
    }
    return 0;
}

if (isMain(import.meta.url)) await runMain(() => main());
