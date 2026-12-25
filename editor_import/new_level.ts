// NOT ORIGINAL - the level editor's File > New Level: an empty lot to build on (the decomp's
// src/editor/level_editor_import.h new_level). Everything in it is made here - no file of any game is copied:
//   - the ground: a flat square (GROUND_SIZE across, its middle at the origin, the top at y = 0) in tiles of a grey
//     concrete texture with a grid drawn on it (made here: groundTexture), its collision the same square
//     (TERRAIN_CONCSMOOTH faces) and a LevelGeometry node naming it;
//   - the sky: a dome (SKY_RADIUS) coloured from a pale horizon to a blue top by its vertex colours on a white texture -
//     its own level folder <level>_sky, as a level's sky is (no collision);
//   - the restarts: Player1 at the middle facing +z, Player2 / MultiPlayer beside it, a Generic one;
//   - the level's .qb (its node array and LoadTerrain), compiled by NeverScript's ns;
//   - its entry in <THUG2>\thug2-decomp-new\levels.json (a staging folder as the converters' - core
//     level_port/staging.ts, ported_levels.ts): make_menu_level lists it in the level select's YOUR LEVELS section and
//     writes its level structure (Levels.qb), as for any converted level.
//
//   node editor_import/new_level.ts <title> --thug2 <THUG2 folder> [--ns <ns>]
//
// Prints "made\t<load script>\t<level>\t<title>" (the editor opens that load script once the overlay is made again:
// import_levels.ts overlay). The level's name is "ed_" and its title in lower case letters and digits ("ed_my_park";
// "_2", "_3"... when taken - by this folder or any other converter's).

import * as fs from "node:fs";
import * as path from "node:path";
import { nsCompile, writeLevel } from "thug2-level-converter-core/level_port/common.ts";
import { MESH_THUG2, pixelShader } from "thug2-level-converter-core/level_port/geometry.ts";
import { loadTerrainNs } from "thug2-level-converter-core/level_port/nodes.ts";
import {
    type LevelEntry,
    loadManifest,
    MANIFEST,
    writeManifest,
} from "thug2-level-converter-core/level_port/ported_levels.ts";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { freshLevelFolder, prepareStaging } from "thug2-level-converter-core/level_port/staging.ts";
import type { TexFile, Texture } from "thug2-level-converter-core/level_port/tex.ts";
import { buildTree, type ColFile, type Face, setReaches } from "thug2-level-converter-core/level_port/thug2_col.ts";
import { THUG2_TERRAIN_TABLE } from "thug2-level-converter-core/level_port/thug2_material.ts";
import type { Material, Mesh, Scene, Sector } from "thug2-level-converter-core/level_port/thug2_scene.ts";
import { exitWith, isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { findNs, nsMissing } from "thug2-level-converter-core/lib/neverscript.ts";
import { pack } from "thug2-level-converter-core/lib/struct.ts";

export const STAGING = "thug2-decomp-new";
export const SECTION_TITLE = "Your Levels";
export const PREFIX = "ed_";
export const MOST_NAME = 24; // (the level's name: its folder, its files, Load_<name>)
export const GROUND_SIZE = 4096;
export const GROUND_TILES = 16; // (per side: a texture repeat and a vertex each - the vertex colours stay smooth)
export const SKY_RADIUS = 6000; // (as the converted levels' skies)
export const SKY_RINGS = 8;
export const SKY_SEGMENTS = 24;
export const FIRST_LEVEL_NUMBER = 900; // (the level select's number: above the converters' ranges)
export const TERRAIN = "CONCSMOOTH";

// (the shipped levels' material and mesh settings for a plain textured surface: one pass, textured + smooth + the
// vertex alpha ignored, bilinear with mips - read from the converted levels' files)
const PASS_FLAGS = 0x1024;
const PASS_FILTERING = 0x10004;
const PASS_MIP = [1, 4, -8, -8];
const SECTOR_FLAGS = 0x80002003; // (uvs, colours, the shipped levels' 0x2000 and top bit)
const FVF = 0x142; // (xyz, diffuse, one uv set)
const STRIDE = 24;

export interface Made {
    level: string;
    load: string;
    title: string;
    folder: string;
}

// --- names --------------------------------------------------------------------------------------------------------

export function slug(title: string): string {
    const words = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
    return (words || "level").slice(0, MOST_NAME - PREFIX.length - 3).replace(/_+$/, "");
}

// The level's name: PREFIX + slug(title), with a number added while `taken` has it (lower case).
export function levelName(title: string, taken: ReadonlySet<string>): string {
    const base = PREFIX + slug(title);
    if (!taken.has(base)) return base;
    for (let n = 2; ; n++) {
        const name = `${base}_${n}`;
        if (!taken.has(name)) return name;
    }
}

// The title as the level select shows it: letters, digits, spaces and a few marks, at most 32 characters.
export function cleanTitle(title: string): string {
    const clean = title
        .replace(/[^A-Za-z0-9 '&!.-]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 32)
        .trim();
    return clean || "New Level";
}

// --- the pictures -------------------------------------------------------------------------------------------------

// A square BGRA picture and its mips (each the average of four texels of the one above), as a 32-bit texture of
// THUG2's (rows, not swizzled).
export function texture(
    name: string,
    size: number,
    texel: (x: number, y: number) => [number, number, number, number],
): Texture {
    let level = Buffer.alloc(size * size * 4);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) level.set(texel(x, y), (y * size + x) * 4);
    }
    const levels = [level];
    for (let s = size >> 1; s >= 4; s >>= 1) {
        const above = level;
        const next = Buffer.alloc(s * s * 4);
        for (let y = 0; y < s; y++) {
            for (let x = 0; x < s; x++) {
                for (let c = 0; c < 4; c++) {
                    const at = (yy: number, xx: number): number => above[(yy * s * 2 + xx) * 4 + c]!;
                    next[(y * s + x) * 4 + c] =
                        (at(2 * y, 2 * x) +
                            at(2 * y, 2 * x + 1) +
                            at(2 * y + 1, 2 * x) +
                            at(2 * y + 1, 2 * x + 1) +
                            2) >>
                        2;
                }
            }
        }
        levels.push(next);
        level = next;
    }
    return {
        checksum: checksum(name),
        width: size,
        height: size,
        texelDepth: 32,
        paletteDepth: 32,
        dxt: 0,
        palette: Buffer.alloc(0),
        levels,
    };
}

// Concrete: a grey with a little fixed grain (no randomness: the same file every time), a darker line at its edges -
// the grid one tile apart.
export function groundTexture(name: string): Texture {
    const size = 64;
    return texture(name, size, (x, y) => {
        const grain = (((x * 73856093) ^ (y * 19349663)) >>> 0) % 13;
        const edge = x === 0 || y === 0 || x === size - 1 || y === size - 1;
        const grey = (edge ? 96 : 150) + grain - 6;
        return [grey, grey, grey, 255];
    });
}

export const skyTexture = (name: string): Texture => texture(name, 8, () => [255, 255, 255, 255]);

// --- the geometry -------------------------------------------------------------------------------------------------

function material(name: string, textureName: string): Material {
    const id = checksum(name);
    return {
        checksum: id,
        nameChecksum: id,
        alphaCutoff: 1,
        sorted: 0,
        drawOrder: 0,
        singleSided: 0,
        noBackfaceCulling: 1, // (seen from either side: the sky from inside, the ground's edge from below)
        zBias: 0,
        grassify: 0,
        specularPower: 0,
        passes: [
            {
                texture: checksum(textureName),
                flags: PASS_FLAGS,
                hasColor: 0,
                color: [0.5, 0.5, 0.5],
                blendMode: 0,
                fixedAlpha: 0,
                uAddress: 0,
                vAddress: 0,
                envmapTiling: [3, 3],
                filtering: PASS_FILTERING,
                mip: PASS_MIP,
            },
        ],
    };
}

interface Vertex {
    p: [number, number, number];
    bgra: [number, number, number, number];
    uv: [number, number];
}

function boxOf(points: readonly (readonly number[])[]): { bbox: number[]; sphere: number[] } {
    const lo = [0, 1, 2].map((k) => Math.min(...points.map((p) => p[k]!)));
    const hi = [0, 1, 2].map((k) => Math.max(...points.map((p) => p[k]!)));
    const centre = [0, 1, 2].map((k) => (lo[k]! + hi[k]!) / 2);
    const radius = Math.max(
        ...points.map((p) => Math.hypot(p[0]! - centre[0]!, p[1]! - centre[1]!, p[2]! - centre[2]!)),
    );
    return { bbox: [...lo, ...hi], sphere: [...centre, radius] };
}

// A triangle list as one strip: each triangle its own three indices, joined to the next by repeating its last index
// and the next one's first (degenerate triangles), the joins kept even so every triangle keeps its winding.
export function stripOf(triangles: readonly (readonly [number, number, number])[]): number[] {
    const strip: number[] = [];
    for (const [a, b, c] of triangles) {
        if (strip.length) {
            strip.push(strip[strip.length - 1]!, a);
            if (strip.length % 2 === 1) strip.push(a);
        }
        strip.push(a, b, c);
    }
    return strip;
}

function mesh(
    vertices: readonly Vertex[],
    triangles: readonly (readonly [number, number, number])[],
    mat: Material,
): Mesh {
    const strip = stripOf(triangles);
    const { bbox, sphere } = boxOf(vertices.map((v) => v.p));
    return {
        sphere,
        bbox,
        flags: MESH_THUG2,
        material: mat.checksum,
        lods: [strip],
        strips: [strip],
        stride: STRIDE,
        vertexCount: vertices.length,
        buffers: [[0, Buffer.concat(vertices.map((v) => pack("<3f4B2f", ...v.p, ...v.bgra, ...v.uv)))]],
        vertexShader: [FVF, 0],
        offsets: [0, 12, 16],
        hasWibble: 0,
        indexSets: 1,
        pixelShader: pixelShader(mat), // (the shipped levels' for this pass: the vertex alpha ignored)
    };
}

function sector(name: string, meshes: Mesh[]): Sector {
    const points = meshes.flatMap((m) => [m.bbox.slice(0, 3), m.bbox.slice(3, 6)]);
    return { checksum: checksum(name), bone: -1, flags: SECTOR_FLAGS, ...boxOf(points), meshes };
}

// The ground's grid: (tiles + 1)^2 vertices, row by row along z; each tile two triangles wound so that
// cross(b - a, c - a) points up (+y) - the winding the converted levels' floors have.
export function groundGrid(
    size: number,
    tiles: number,
): { points: [number, number, number][]; triangles: [number, number, number][] } {
    const points: [number, number, number][] = [];
    const step = size / tiles;
    for (let row = 0; row <= tiles; row++) {
        for (let col = 0; col <= tiles; col++) points.push([-size / 2 + col * step, 0, -size / 2 + row * step]);
    }
    const triangles: [number, number, number][] = [];
    const at = (row: number, col: number): number => row * (tiles + 1) + col;
    for (let row = 0; row < tiles; row++) {
        for (let col = 0; col < tiles; col++) {
            triangles.push([at(row, col), at(row + 1, col), at(row, col + 1)]);
            triangles.push([at(row, col + 1), at(row + 1, col), at(row + 1, col + 1)]);
        }
    }
    return { points, triangles };
}

export function upward(points: readonly (readonly number[])[], [a, b, c]: readonly [number, number, number]): boolean {
    const [pa, pb, pc] = [points[a]!, points[b]!, points[c]!];
    const u = [pb[0]! - pa[0]!, pb[2]! - pa[2]!];
    const v = [pc[0]! - pa[0]!, pc[2]! - pa[2]!];
    return u[1]! * v[0]! - u[0]! * v[1]! > 0; // (the y of cross(u, v))
}

export function groundScene(level: string): { scene: Scene; textures: TexFile; col: ColFile } {
    const name = `${level}_ground`;
    const textureName = `${level}_concrete`;
    const { points, triangles } = groundGrid(GROUND_SIZE, GROUND_TILES);
    const vertices: Vertex[] = points.map((p) => ({
        p,
        bgra: [128, 128, 128, 128], // (128: full light)
        uv: [
            (p[0] + GROUND_SIZE / 2) / (GROUND_SIZE / GROUND_TILES),
            (p[2] + GROUND_SIZE / 2) / (GROUND_SIZE / GROUND_TILES),
        ],
    }));
    const mat = material(`${level}_ground_material`, textureName);
    const scene: Scene = {
        versions: [1, 1, 1],
        materials: [mat],
        sectors: [sector(name, [mesh(vertices, triangles, mat)])],
        hierarchyCount: 0,
        tail: Buffer.alloc(0),
    };
    const terrain = THUG2_TERRAIN_TABLE.indexOf(TERRAIN);
    const faces: Face[] = triangles.map(([a, b, c]) => [0, terrain, a, b, c]);
    const lo = [-GROUND_SIZE / 2, 0, -GROUND_SIZE / 2];
    const hi = [GROUND_SIZE / 2, 0, GROUND_SIZE / 2];
    const object = {
        checksum: checksum(name),
        flags: 0,
        smallFaces: points.length <= 256 ? 1 : 0,
        fixedVerts: 0, // (floats: the sixteenth grid reaches 4096 units from the box minimum, the ground is that wide)
        bbox: [lo[0]!, lo[1]!, lo[2]!, 1.0, hi[0]!, hi[1]!, hi[2]!, 1.0],
        verts: points.map((p) => [...p]),
        intensities: Buffer.alloc(points.length, 128),
        faces,
        reach: Buffer.alloc(0),
        bsp: buildTree(points, faces),
    };
    setReaches(object);
    return {
        scene,
        textures: { version: 1, textures: [groundTexture(textureName)] },
        col: { objects: [object], pad: 0 },
    };
}

// The sky dome: rings from the horizon (a little below it) to the top, coloured from a pale haze to a blue.
export function skyScene(sky: string): { scene: Scene; textures: TexFile } {
    const textureName = `${sky}_white`;
    const vertices: Vertex[] = [];
    // (BGR as a picture's 0..255, halved: the vertex colours' 128 is full light - x2 in the shader; alpha 128, opaque)
    const horizon = [235, 225, 210];
    const top = [200, 120, 60];
    const shade = (t: number): [number, number, number, number] => {
        const [b, g, r] = [0, 1, 2].map((k) => Math.round((horizon[k]! + (top[k]! - horizon[k]!) * t) / 2));
        return [b!, g!, r!, 128];
    };
    for (let ring = 0; ring <= SKY_RINGS; ring++) {
        const t = ring / SKY_RINGS;
        const elevation = -0.1 + t * (Math.PI / 2 + 0.1);
        for (let seg = 0; seg <= SKY_SEGMENTS; seg++) {
            const heading = (seg / SKY_SEGMENTS) * Math.PI * 2;
            vertices.push({
                p: [
                    SKY_RADIUS * Math.cos(elevation) * Math.sin(heading),
                    SKY_RADIUS * Math.sin(elevation),
                    SKY_RADIUS * Math.cos(elevation) * Math.cos(heading),
                ],
                bgra: shade(t),
                uv: [seg / SKY_SEGMENTS, t],
            });
        }
    }
    const triangles: [number, number, number][] = [];
    const at = (ring: number, seg: number): number => ring * (SKY_SEGMENTS + 1) + seg;
    for (let ring = 0; ring < SKY_RINGS; ring++) {
        for (let seg = 0; seg < SKY_SEGMENTS; seg++) {
            triangles.push([at(ring, seg), at(ring + 1, seg), at(ring, seg + 1)]);
            triangles.push([at(ring, seg + 1), at(ring + 1, seg), at(ring + 1, seg + 1)]);
        }
    }
    const mat = material(`${sky}_material`, textureName);
    return {
        scene: {
            versions: [1, 1, 1],
            materials: [mat],
            sectors: [sector(`${sky}_dome`, [mesh(vertices, triangles, mat)])],
            hierarchyCount: 0,
            tail: Buffer.alloc(0),
        },
        textures: { version: 1, textures: [skyTexture(textureName)] },
    };
}

// --- the level's script -------------------------------------------------------------------------------------------

const restart = (n: number, type: string, x: number, name: string, types: readonly string[]): string =>
    [
        "    {",
        `        Position=(${x.toFixed(1)}, 0.0, 0.0) `,
        "        Angles=(0.0, 0.0, 0.0) ",
        `        Name=TRG_Restart_${String(n).padStart(2, "0")} `,
        "        Class=Restart ",
        `        Type=${type} `,
        "        CreatedAtStart ",
        `        RestartName="${name}" `,
        `        restart_types=[${types.join(", ")}] `,
        "    } ",
    ].join("\n");

export function levelNs(level: string): string {
    const nodes = [
        restart(1, "Player1", 0, "Start", ["Player1", "MultiPlayer", "Horse"]),
        restart(2, "Player2", 120, "2P", ["Player2", "MultiPlayer"]),
        restart(3, "MultiPlayer", -120, "2P", ["MultiPlayer"]),
        restart(4, "Generic", 0, "Middle", ["Generic"]),
        [
            "    {",
            "        Position=(0.0, 0.0, 0.0) ",
            "        Angles=(0.0, 0.0, 0.0) ",
            `        Name=${level}_ground `,
            "        Class=LevelGeometry ",
            "        CreatedAtStart ",
            "    } ",
        ].join("\n"),
    ];
    return `${level}_NodeArray = [\n${nodes.join("\n")}\n]\n${loadTerrainNs([TERRAIN])}\n`;
}

// --- making it ----------------------------------------------------------------------------------------------------

// Every level name the game folder's converted levels use (lower case), and the level select numbers.
export function taken(thug2: string): { names: Set<string>; numbers: number[] } {
    const names = new Set<string>();
    const numbers: number[] = [];
    for (const entry of loadManifest(thug2)?.levels ?? []) {
        for (const n of [entry.level, entry.load, entry.sky]) if (typeof n === "string") names.add(n.toLowerCase());
        numbers.push(entry.level_num);
    }
    try {
        for (const n of fs.readdirSync(path.join(thug2, STAGING, "levels"))) names.add(n.toLowerCase());
    } catch {
        // (none yet)
    }
    return { names, numbers };
}

// A name for a new level of `title` in the game folder: its level (levelName, with the names its sky would take
// counted too - "<level>_sky"), the next level select number.
export function newLevelName(thug2: string, title: string): { level: string; levelNum: number } {
    const { names, numbers } = taken(thug2);
    const withSkies = new Set([...names, ...[...names].map((n) => n.replace(/_sky$/, ""))]);
    return { level: levelName(title, withSkies), levelNum: Math.max(FIRST_LEVEL_NUMBER - 1, ...numbers) + 1 };
}

export function makeLevel(thug2: string, title: string, ns: string): Made {
    const clean = cleanTitle(title);
    const { level, levelNum } = newLevelName(thug2, clean);
    const sky = `${level}_sky`;
    const out = path.join(thug2, STAGING);
    prepareStaging(out, false);
    const levelDir = freshLevelFolder(out, level);
    const skyDir = freshLevelFolder(out, sky);
    const ground = groundScene(level);
    writeLevel(levelDir, level, ground.scene, ground.textures, ground.col);
    const dome = skyScene(sky);
    writeLevel(skyDir, sky, dome.scene, dome.textures, null);
    nsCompile(ns, levelNs(level), path.join(levelDir, `${level}.qb`));
    const entry: LevelEntry = {
        folder: level,
        level,
        sky,
        display: clean.toUpperCase(),
        name: clean,
        location: "",
        icon: "sign_training",
        level_num: levelNum,
        default_stats: 6,
        lighting: {},
    };
    // (merged: the folder's other levels kept - ported_levels.ts mergeManifest)
    writeManifest(path.join(out, MANIFEST), { title: SECTION_TITLE, levels: [entry] });
    return { level, load: `Load_${level}`, title: clean, folder: levelDir };
}

const USAGE = "usage: new_level.ts <title> --thug2 <THUG2 folder> [--ns <ns>]";

function main(): number {
    const { values, positionals } = parseCli(USAGE, {
        allowPositionals: true,
        options: { thug2: { type: "string" }, ns: { type: "string" } },
    });
    const title = positionals.join(" ");
    if (!values.thug2 || !title.trim()) exitWith(USAGE);
    const ns = findNs(values.ns);
    if (ns === null) exitWith(nsMissing(values.ns));
    const made = makeLevel(values.thug2, title, ns);
    print(["made", made.load, made.level, made.title].join("\t"));
    return 0;
}

if (isMain(import.meta.url)) await runMain(() => main());
