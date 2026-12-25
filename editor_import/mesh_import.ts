// NOT ORIGINAL - the level editor's Import Model: a model of the player's own (glTF 2.0 .gltf / .glb, or Wavefront .obj
// with its .mtl - editor_import/mesh_formats.ts) made into THUG2's level files by the converter core's writers, as
//   - a level of its own ("level": New Level's - new_level.ts -, in <THUG2>\thug2-decomp-new: the model, its
//     collision, a sky, the restarts on top of it; the level select's YOUR LEVELS), or
//   - scenery pieces to place ("props": a source the Content Browser lists as a level of its own, its pieces cut out
//     into prop packs as any level's are - prop_packs/pack.ts - in <out>\thug2-decomp-props\models\Data\levels\<name>).
//
//   node editor_import/mesh_import.ts <model> --as level|props --thug2 <THUG2 folder> [--title <title>] [--scale <s>]
//                                     [--ns <ns>]
//
// What is made of the model:
//   - a piece (a sector, its LevelGeometry node) for each of the model's top-level parts - glTF's root nodes, OBJ's
//     objects (or groups) -, its meshes one per material (split where one passes 65535 vertices);
//   - the materials: one pass each, the base colour's picture (PNG, JPEG, TGA or BMP - mesh_images.ts) as a 32-bit
//     texture with its mips, or white; the base colour and the vertex colours as the vertices' colours (128 full);
//     glTF's alpha modes: OPAQUE opaque, MASK cut out at its alphaCutoff, BLEND blended by the alpha (and OBJ's d < 1
//     blended); double-sided ones drawn from both sides;
//   - the collision: every triangle of a material that isn't blended, its terrain from the material's name - the
//     longest of THUG2's terrain names (CONCSMOOTH, WOOD, GRASS, METALSMOOTH...) that is a word of it, else
//     CONCSMOOTH -; a material whose name has the word "nocollide" gets none;
//   - the size: glTF's metres (and OBJ's, taken as metres) in the game's inches (39.37 a metre; --scale another
//     factor); the coordinates turned into the game's as the engine turns its exporter's (a node's position= becomes
//     Pos with z the other way round - engine/script/nodes.cpp fetch_place), the faces wound back so their fronts stay
//     in front.
//
// Prints "warning\t<text>" lines (pictures not found or not read...), then "made\t<load>\t<level>\t<title>" (level) or
// "models\t<name>\t<pieces>\t<title>" (props).

import * as fs from "node:fs";
import * as path from "node:path";
import { nsCompile, writeLevel } from "thug2-level-converter-core/level_port/common.ts";
import { MESH_THUG2, pixelShader } from "thug2-level-converter-core/level_port/geometry.ts";
import { loadTerrainNs } from "thug2-level-converter-core/level_port/nodes.ts";
import { type LevelEntry, MANIFEST, writeManifest } from "thug2-level-converter-core/level_port/ported_levels.ts";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { freshLevelFolder, prepareStaging } from "thug2-level-converter-core/level_port/staging.ts";
import { type TexFile, type Texture, writeTex } from "thug2-level-converter-core/level_port/tex.ts";
import {
    buildTree,
    type ColFile,
    type ColObject,
    type Face,
    setReaches,
    writeCol,
} from "thug2-level-converter-core/level_port/thug2_col.ts";
import { makeMaterial, THUG2_TERRAIN_TABLE } from "thug2-level-converter-core/level_port/thug2_material.ts";
import {
    type Material,
    type Mesh,
    type Scene,
    type Sector,
    writeScene,
} from "thug2-level-converter-core/level_port/thug2_scene.ts";
import { exitWith, isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { findNs, nsMissing } from "thug2-level-converter-core/lib/neverscript.ts";
import { pack } from "thug2-level-converter-core/lib/struct.ts";
import { modelsRoot } from "../prop_packs/prop_packs.ts";
import { type Model, type ModelMaterial, readModel } from "./mesh_formats.ts";
import { decodePicture, PictureError, textureOf } from "./mesh_images.ts";
import { cleanTitle, newLevelName, SECTION_TITLE, STAGING, skyScene, slug, taken } from "./new_level.ts";
import { groundAt } from "./park_import.ts";

export const INCHES_PER_METRE = 39.37;
export const MODEL_PREFIX = "md_";
const MOST_VERTICES = 65535;
const FVF = 0x142; // (xyz, diffuse, one uv set - new_level.ts's)
const STRIDE = 24;
const SECTOR_FLAGS = 0x80002003;
const DEFAULT_TERRAIN = "CONCSMOOTH";
const FULL = 128; // (a vertex colour's full light)

// --- materials ----------------------------------------------------------------------------------------------------

// A material's terrain: the longest THUG2 terrain name that is a word of its name ("Wood_Planks" WOOD,
// "terrain_grass_01" GRASS), else the first (in THUG2's terrain table) that begins with one of its words ("Metal"
// METALSMOOTH), else CONCSMOOTH; null: no collision (the word "nocollide").
export function terrainOf(name: string): string | null {
    const words = name
        .toUpperCase()
        .split(/[^A-Z0-9]+/)
        .filter(Boolean);
    if (words.includes("NOCOLLIDE")) return null;
    let best = "";
    for (const terrain of THUG2_TERRAIN_TABLE) {
        if (terrain.length > best.length && words.includes(terrain)) best = terrain;
    }
    if (best) return best;
    for (const word of words) {
        const begun = THUG2_TERRAIN_TABLE.find((terrain) => word.length >= 3 && terrain.startsWith(word));
        if (begun) return begun;
    }
    return DEFAULT_TERRAIN;
}

interface Made {
    material: Material;
    terrain: number | null;
}

function materials(
    model: Model,
    prefix: string,
    warnings: string[],
): { made: Made[]; plain: Made; textures: Texture[] } {
    const textures: Texture[] = [];
    let white: Texture | null = null;
    const whiteTexture = (): number => {
        if (!white) {
            const level = Buffer.alloc(8 * 8 * 4, 255);
            white = {
                checksum: checksum(`${prefix}_white`),
                width: 8,
                height: 8,
                texelDepth: 32,
                paletteDepth: 32,
                dxt: 0,
                palette: Buffer.alloc(0),
                levels: [level, Buffer.alloc(4 * 4 * 4, 255)],
            };
            textures.push(white);
        }
        return white.checksum;
    };
    const pictures = new Map<string, number>();
    const one = (m: ModelMaterial, index: number): Made => {
        let texture = 0;
        if (m.picture) {
            const known = pictures.get(m.picture.name);
            if (known !== undefined) texture = known;
            else {
                try {
                    const t = textureOf(`${prefix}_t${pictures.size}`, decodePicture(m.picture.data, m.picture.name));
                    textures.push(t);
                    texture = t.checksum;
                    pictures.set(m.picture.name, texture);
                } catch (err) {
                    if (!(err instanceof PictureError)) throw err;
                    warnings.push(err.message);
                }
            }
        }
        if (!texture) texture = whiteTexture();
        const material = makeMaterial(
            checksum(`${prefix}_m${index}`),
            texture,
            m.blend === "blend" ? "half" : "opaque",
            true,
        );
        if (m.blend === "mask") material.alphaCutoff = Math.max(1, Math.min(255, Math.round(m.cutoff * 255)));
        if (m.doubleSided) material.noBackfaceCulling = 1;
        const terrain = m.blend === "blend" ? null : terrainOf(m.name);
        return { material, terrain: terrain === null ? null : THUG2_TERRAIN_TABLE.indexOf(terrain as never) };
    };
    const made = model.materials.map(one);
    const plain = one(
        { name: "", colour: [1, 1, 1, 1], picture: null, blend: "opaque", cutoff: 0.5, doubleSided: false },
        made.length,
    );
    return { made, plain, textures };
}

// --- geometry -----------------------------------------------------------------------------------------------------

function boxOf(points: readonly (readonly number[])[]): { bbox: number[]; sphere: number[] } {
    const lo = [0, 1, 2].map((k) => Math.min(...points.map((p) => p[k]!)));
    const hi = [0, 1, 2].map((k) => Math.max(...points.map((p) => p[k]!)));
    const centre = [0, 1, 2].map((k) => (lo[k]! + hi[k]!) / 2);
    let radius = 0;
    for (const p of points)
        radius = Math.max(radius, Math.hypot(p[0]! - centre[0]!, p[1]! - centre[1]!, p[2]! - centre[2]!));
    return { bbox: [...lo, ...hi], sphere: [...centre, radius] };
}

// A triangle list as one strip (new_level.ts stripOf's rule: joins kept even so each triangle keeps its winding).
function stripOf(triangles: readonly number[]): number[] {
    const strip: number[] = [];
    for (let i = 0; i + 2 < triangles.length; i += 3) {
        const [a, b, c] = [triangles[i]!, triangles[i + 1]!, triangles[i + 2]!];
        if (strip.length) {
            strip.push(strip[strip.length - 1]!, a);
            if (strip.length % 2 === 1) strip.push(a);
        }
        strip.push(a, b, c);
    }
    return strip;
}

export interface Part {
    positions: number[][]; // (the game's coordinates)
    bgra: number[][];
    uvs: number[][];
    triangles: number[];
}

// A mesh's triangles in parts of at most MOST_VERTICES vertices each (each part its own vertices).
export function splitParts(part: Part, most = MOST_VERTICES): Part[] {
    if (part.positions.length <= most) return [part];
    const out: Part[] = [];
    let current: Part = { positions: [], bgra: [], uvs: [], triangles: [] };
    let index = new Map<number, number>();
    for (let i = 0; i + 2 < part.triangles.length; i += 3) {
        const corners = [part.triangles[i]!, part.triangles[i + 1]!, part.triangles[i + 2]!];
        if (current.positions.length + corners.filter((c) => !index.has(c)).length > most) {
            out.push(current);
            current = { positions: [], bgra: [], uvs: [], triangles: [] };
            index = new Map();
        }
        for (const c of corners) {
            let at = index.get(c);
            if (at === undefined) {
                at = current.positions.length;
                index.set(c, at);
                current.positions.push(part.positions[c]!);
                current.bgra.push(part.bgra[c]!);
                current.uvs.push(part.uvs[c]!);
            }
            current.triangles.push(at);
        }
    }
    if (current.triangles.length) out.push(current);
    return out;
}

function meshOf(part: Part, material: Material): Mesh {
    const strip = stripOf(part.triangles);
    const { bbox, sphere } = boxOf(part.positions);
    return {
        sphere,
        bbox,
        flags: MESH_THUG2,
        material: material.checksum,
        lods: [strip],
        strips: [strip],
        stride: STRIDE,
        vertexCount: part.positions.length,
        buffers: [
            [0, Buffer.concat(part.positions.map((p, i) => pack("<3f4B2f", ...p, ...part.bgra[i]!, ...part.uvs[i]!)))],
        ],
        vertexShader: [FVF, 0],
        offsets: [0, 12, 16],
        hasWibble: 0,
        indexSets: 1,
        pixelShader: pixelShader(material),
    };
}

function collisionObject(name: number, points: number[][], faces: Face[]): ColObject {
    const { bbox } = boxOf(points);
    const object: ColObject = {
        checksum: name,
        flags: 0,
        smallFaces: points.length <= 256 ? 1 : 0,
        fixedVerts: 0,
        bbox: [bbox[0]!, bbox[1]!, bbox[2]!, 1, bbox[3]!, bbox[4]!, bbox[5]!, 1],
        verts: points.map((p) => [...p]),
        intensities: Buffer.alloc(points.length, FULL),
        faces,
        reach: Buffer.alloc(0),
        bsp: buildTree(points, faces),
    };
    setReaches(object);
    return object;
}

export interface Built {
    scene: Scene;
    col: ColFile;
    tex: TexFile;
    pieces: string[]; // (each piece's sector name)
    names: Map<number, string>;
    box: { min: number[]; max: number[] };
}

// The model as THUG2's scene, collision and textures; the pieces named <prefix>_<part> (unique).
export function buildModel(model: Model, prefix: string, scale: number, warnings: string[]): Built {
    const { made, plain, textures } = materials(model, prefix, warnings);
    const names = new Map<number, string>();
    const sectors: Sector[] = [];
    const objects: ColObject[] = [];
    const pieces: string[] = [];
    const groups = [...new Set(model.meshes.map((m) => m.group))];
    const usedNames = new Set<string>();
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const group of groups) {
        let base = `${prefix}_${slug(group).replace(/^level$/, "piece")}`;
        for (let n = 2; usedNames.has(base.toLowerCase()); n++) base = `${prefix}_${slug(group)}_${n}`;
        usedNames.add(base.toLowerCase());
        const meshes: Mesh[] = [];
        const colPoints: number[][] = [];
        const colFaces: Face[] = [];
        const colObjects: { points: number[][]; faces: Face[] }[] = [];
        for (const m of model.meshes.filter((x) => x.group === group)) {
            const mat = m.material >= 0 ? (made[m.material] ?? plain) : plain;
            const modelMaterial = model.materials[m.material];
            const tint = modelMaterial?.colour ?? [1, 1, 1, 1];
            const count = m.positions.length / 3;
            const part: Part = { positions: [], bgra: [], uvs: [], triangles: [] };
            for (let i = 0; i < count; i++) {
                // (the game's coordinates: z the other way round)
                const p = [
                    m.positions[i * 3]! * scale,
                    m.positions[i * 3 + 1]! * scale,
                    -m.positions[i * 3 + 2]! * scale,
                ];
                part.positions.push(p);
                for (let k = 0; k < 3; k++) {
                    lo[k] = Math.min(lo[k]!, p[k]!);
                    hi[k] = Math.max(hi[k]!, p[k]!);
                }
                const c = m.colours ? [0, 1, 2, 3].map((k) => m.colours![i * 4 + k]!) : [1, 1, 1, 1];
                const channel = (k: number) => Math.max(0, Math.min(255, Math.round(c[k]! * tint[k]! * FULL)));
                part.bgra.push([channel(2), channel(1), channel(0), channel(3)]);
                part.uvs.push(m.uvs ? [m.uvs[i * 2]!, m.uvs[i * 2 + 1]!] : [0, 0]);
            }
            // (wound back: the mirror in z turns the fronts round)
            for (let i = 0; i + 2 < m.triangles.length; i += 3)
                part.triangles.push(m.triangles[i]!, m.triangles[i + 2]!, m.triangles[i + 1]!);
            for (const piece of splitParts(part)) {
                meshes.push(meshOf(piece, mat.material));
                if (mat.terrain === null) continue;
                for (let i = 0; i + 2 < piece.triangles.length; i += 3) {
                    if (colPoints.length + 3 > MOST_VERTICES) {
                        colObjects.push({ points: colPoints.splice(0), faces: colFaces.splice(0) });
                    }
                    const at = colPoints.length;
                    for (let k = 0; k < 3; k++) colPoints.push(piece.positions[piece.triangles[i + k]!]!);
                    colFaces.push([0, mat.terrain, at, at + 1, at + 2]);
                }
            }
        }
        if (!meshes.length) continue;
        const name = checksum(base);
        names.set(name, base);
        const points = meshes.flatMap((x) => [x.bbox.slice(0, 3), x.bbox.slice(3, 6)]);
        sectors.push({ checksum: name, bone: -1, flags: SECTOR_FLAGS, ...boxOf(points), meshes });
        pieces.push(base);
        if (colFaces.length) colObjects.push({ points: colPoints, faces: colFaces });
        colObjects.forEach((o, i) => {
            const objectName = i === 0 ? base : `${base}_col${i + 1}`;
            names.set(checksum(objectName), objectName);
            objects.push(collisionObject(checksum(objectName), weld(o.points, o.faces), o.faces));
        });
    }
    return {
        scene: {
            versions: [1, 1, 1],
            materials: [...made.map((m) => m.material), plain.material],
            sectors,
            hierarchyCount: 0,
            tail: Buffer.alloc(0),
        },
        col: { objects, pad: 0 },
        tex: { version: 1, textures },
        pieces,
        names,
        box: { min: lo, max: hi },
    };
}

// The collision's corners that are the same point made one (the faces' indices changed in place).
function weld(points: number[][], faces: Face[]): number[][] {
    const index = new Map<string, number>();
    const out: number[][] = [];
    const remap = points.map((p) => {
        const key = p.map((v) => v.toFixed(4)).join(",");
        let at = index.get(key);
        if (at === undefined) {
            at = out.length;
            index.set(key, at);
            out.push(p);
        }
        return at;
    });
    for (const f of faces) {
        f[2] = remap[f[2]]!;
        f[3] = remap[f[3]]!;
        f[4] = remap[f[4]]!;
    }
    return out;
}

// --- the node array -----------------------------------------------------------------------------------------------

const v3 = (p: readonly number[]) => `(${p.map((v) => v.toFixed(2)).join(", ")})`;

function restartNs(n: number, type: string, at: number[], name: string, types: string[]): string {
    return [
        "    {",
        `        Pos=${v3(at)} `,
        "        Angles=(0.0, 0.0, 0.0) ",
        `        Name=TRG_Restart${String(n).padStart(2, "0")} `,
        "        Class=Restart ",
        `        Type=${type} `,
        "        CreatedAtStart ",
        `        RestartName="${name}" `,
        `        restart_types=[${types.join(" ")}] `,
        "    } ",
    ].join("\n");
}

function geometryNs(name: string): string {
    return [
        "    {",
        "        Pos=(0.0, 0.0, 0.0) ",
        "        Angles=(0.0, 0.0, 0.0) ",
        `        Name=${name} `,
        "        Class=LevelGeometry ",
        "        CreatedAtStart ",
        "    } ",
    ].join("\n");
}

// The model's node array: a LevelGeometry node a piece, and (a level) the restarts on top of the model's middle.
export function modelNs(level: string, built: Built, restarts: boolean): string {
    const nodes = built.pieces.map(geometryNs);
    if (restarts) {
        const cx = (built.box.min[0]! + built.box.max[0]!) / 2;
        const cz = (built.box.min[2]! + built.box.max[2]!) / 2;
        const top = built.box.max[1]! + 100;
        const bottom = built.box.min[1]! - 100;
        // (the others beside it, inside the model)
        const aside = Math.min(120, (built.box.max[0]! - built.box.min[0]!) / 4);
        const at = (dx: number): number[] => {
            const y = groundAt(built.col.objects, cx + dx, cz, top, bottom) ?? built.box.max[1]!;
            return [cx + dx, y, cz];
        };
        nodes.unshift(
            restartNs(1, "Player1", at(0), "Start", ["Player1", "MultiPlayer", "Horse"]),
            restartNs(2, "Player2", at(aside), "2P", ["Player2", "MultiPlayer"]),
            restartNs(3, "MultiPlayer", at(-aside), "2P", ["MultiPlayer"]),
            restartNs(4, "Generic", at(0), "Middle", ["Generic"]),
        );
    }
    const terrains = new Set(built.col.objects.flatMap((o) => o.faces.map((f) => THUG2_TERRAIN_TABLE[f[1]]!)));
    return `${level}_NodeArray = [\n${nodes.join("\n")}\n]\n${loadTerrainNs([...terrains])}\n`;
}

// --- the whole import ---------------------------------------------------------------------------------------------

export interface Imported {
    kind: "level" | "props";
    level: string;
    title: string;
    pieces: number;
    warnings: string[];
}

export function importModel(
    file: string,
    as: "level" | "props",
    thug2: string,
    title: string | null,
    scale: number,
    ns: string,
): Imported {
    const model = readModel(file);
    const warnings = [...model.warnings];
    const clean = cleanTitle(title ?? path.basename(file).replace(/\.[^.]+$/, ""));
    if (as === "level") {
        const { level, levelNum } = newLevelName(thug2, clean);
        const built = buildModel(model, level, scale, warnings);
        const out = path.join(thug2, STAGING);
        prepareStaging(out, false);
        const dir = freshLevelFolder(out, level);
        writeLevel(dir, level, built.scene, built.tex, built.col);
        const sky = `${level}_sky`;
        const dome = skyScene(sky);
        writeLevel(freshLevelFolder(out, sky), sky, dome.scene, dome.textures, null);
        nsCompile(ns, modelNs(level, built, true), path.join(dir, `${level}.qb`));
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
        writeManifest(path.join(out, MANIFEST), { title: SECTION_TITLE, levels: [entry] });
        return { kind: "level", level, title: clean, pieces: built.pieces.length, warnings };
    }
    // props: a source level in the props folder's models (its name md_<title>, numbered when another has it)
    const props = modelsRoot(thug2);
    const root = path.join(props, "Data", "levels");
    fs.mkdirSync(root, { recursive: true });
    const have = new Set([...fs.readdirSync(root).map((n) => n.toLowerCase()), ...taken(thug2).names]);
    let level = `${MODEL_PREFIX}${slug(clean)}`;
    for (let n = 2; have.has(level.toLowerCase()); n++) level = `${MODEL_PREFIX}${slug(clean)}_${n}`;
    const built = buildModel(model, level, scale, warnings);
    const dir = path.join(root, level);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${level}.scn.xbx`), writeScene(built.scene));
    fs.writeFileSync(path.join(dir, `${level}.col.xbx`), writeCol(built.col));
    fs.writeFileSync(path.join(dir, `${level}.tex.xbx`), writeTex(built.tex));
    nsCompile(ns, modelNs(level, built, false), path.join(dir, `${level}.qb`));
    return { kind: "props", level, title: clean, pieces: built.pieces.length, warnings };
}

export function printImported(made: Imported): void {
    for (const w of made.warnings) print(`warning\t${w}`);
    if (made.kind === "level") print(["made", `Load_${made.level}`, made.level, made.title].join("\t"));
    else print(["models", made.level, String(made.pieces), made.title].join("\t"));
}

const USAGE =
    "usage: mesh_import.ts <model> --as level|props --thug2 <THUG2 folder> [--title <title>] [--scale <factor>] [--ns <ns>]";

function main(): number {
    const { values, positionals } = parseCli(USAGE, {
        allowPositionals: true,
        options: {
            as: { type: "string" },
            thug2: { type: "string" },
            title: { type: "string" },
            scale: { type: "string" },
            ns: { type: "string" },
        },
    });
    const file = positionals[0];
    if (!file || !values.thug2 || (values.as !== "level" && values.as !== "props")) exitWith(USAGE);
    const ns = findNs(values.ns);
    if (ns === null) exitWith(nsMissing(values.ns));
    const scale = values.scale ? Number(values.scale) : INCHES_PER_METRE;
    if (!(scale > 0)) exitWith(`--scale ${values.scale}: not a size`);
    printImported(importModel(file, values.as, values.thug2, values.title ?? null, scale, ns));
    return 0;
}

if (isMain(import.meta.url)) await runMain(() => main());
