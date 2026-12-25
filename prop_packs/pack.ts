// NOT ORIGINAL - prop packs: pieces of a THUG2 level (a scenery sector, the collision that belongs to it and the
// grind rails on it) cut out of the level's own files into a small scene of their own, which another level loads
// beside its own scene (LoadScene / LoadCollision - prop_packs.ts, retail_props.ts).
//
// A pack is levels\<id>\<id>.scn.xbx / .tex.xbx / .col.xbx (THUG2's formats, written by the converter core) and
// <id>.txt, its manifest (below). The piece is moved so that the middle of its bottom is at the origin: the level
// editor puts it where it is dropped (its layout's sector / clone records), the retail export bakes it there.
//
// What belongs to a piece (as the level editor's own grouping - src/editor/level_editor_scenery.h select_group, and
// its shared collision rules):
//   - its render sector (a LevelGeometry node's Name=), with the materials and textures its meshes use;
//   - its collision object (the same checksum), and the collision-only objects (no render sector of their name)
//     lying inside its box grown by NEAR (or reaching below its bottom: belongsBelow) - LA's Fire_Tender's sunken
//     collision shell - merged into one object;
//   - the rail nodes whose Cluster= is the piece, or that lie inside its box grown by NEAR: their positions, terrain
//     and the links between them (links out of the set are dropped). Their TriggerScripts (gaps, sounds) are not
//     carried (a later stage: scripts).

import * as fs from "node:fs";
import * as path from "node:path";
import { expandIncludes } from "thug2-level-converter-core/level_port/nodes.ts";
import { checksum, Name, QbFile, type QbValue, Struct, Vector } from "thug2-level-converter-core/level_port/qb.ts";
import { dataGlobals } from "thug2-level-converter-core/level_port/qb_data_values.ts";
import { readTex, type TexFile, type Texture, writeTex } from "thug2-level-converter-core/level_port/tex.ts";
import {
    buildTree,
    type ColFile,
    type ColObject,
    type Face,
    readCol,
    setReaches,
    writeCol,
} from "thug2-level-converter-core/level_port/thug2_col.ts";
import {
    type Material,
    readScene,
    type Scene,
    type Sector,
    writeScene,
} from "thug2-level-converter-core/level_port/thug2_scene.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import { hex8 } from "thug2-level-converter-core/lib/text.ts";

export const PREFIX = "pp_";
export const NEAR = 24;
// 2: collision-only objects sunk below the piece's bottom taken along (belongsBelow) - a pack of 1 is cut again (the
// level editor asks for it: src/editor/level_editor_props.h kManifestVersion).
export const MANIFEST_VERSION = 2;

export interface V3 {
    x: number;
    y: number;
    z: number;
}

// The editor's placement (tools/game/layout_file.ts): `twist` (radians, a record's turn=) about up after the quarter
// turns; `tilt` (radians, tilt=<x>,<z>) the pitch about x and the roll about z before them - Ry(heading) Rx Rz.
export interface Placement {
    quarters: number;
    offset: V3;
    scale: V3;
    twist?: number;
    tilt?: { x: number; z: number };
}

export const IDENTITY: Placement = { quarters: 0, offset: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } };

// --- placing (as tools/game/apply_layout.ts: the editor's get_quarter_turn(per_axis(v, scale), quarters) + offset) ---

export function quarterTurn(v: V3, quarters: number): V3 {
    switch (quarters & 3) {
        case 1:
            return { x: v.z, y: v.y, z: -v.x };
        case 2:
            return { x: -v.x, y: v.y, z: -v.z };
        case 3:
            return { x: -v.z, y: v.y, z: v.x };
        default:
            return { x: v.x, y: v.y, z: v.z };
    }
}

// A direction turned by the placement (no scale, no offset): its tilt (about z, then x), its quarter turns, its twist.
export function turnPlaced(v: V3, p: Placement): V3 {
    let r = { x: v.x, y: v.y, z: v.z };
    if (p.tilt && (p.tilt.x || p.tilt.z)) {
        const cz = Math.cos(p.tilt.z);
        const sz = Math.sin(p.tilt.z);
        r = { x: Math.fround(r.x * cz - r.y * sz), y: Math.fround(r.x * sz + r.y * cz), z: r.z };
        const cx = Math.cos(p.tilt.x);
        const sx = Math.sin(p.tilt.x);
        r = { x: r.x, y: Math.fround(r.y * cx - r.z * sx), z: Math.fround(r.y * sx + r.z * cx) };
    }
    const q = quarterTurn(r, p.quarters);
    if (!p.twist) return q;
    const c = Math.cos(p.twist);
    const s = Math.sin(p.twist);
    return { x: Math.fround(q.x * c + q.z * s), y: q.y, z: Math.fround(-q.x * s + q.z * c) };
}

function isTurned(p: Placement): boolean {
    return (p.quarters & 3) !== 0 || !!p.twist || !!(p.tilt && (p.tilt.x || p.tilt.z));
}

export function applyPlacement(p: Placement, v: V3): V3 {
    const t = turnPlaced({ x: v.x * p.scale.x, y: v.y * p.scale.y, z: v.z * p.scale.z }, p);
    return { x: t.x + p.offset.x, y: t.y + p.offset.y, z: t.z + p.offset.z };
}

// A layout record's turn= and tilt= fields (src/editor/level_editor_layout.h): the twist and tilt in radians (each
// absent when none; malformed fields are skipped, as the pack's readers skip other unknown fields).
export function readTurnFields(words: readonly string[]): { twist?: number; tilt?: { x: number; z: number } } {
    const out: { twist?: number; tilt?: { x: number; z: number } } = {};
    for (const w of words) {
        if (w.startsWith("turn=")) {
            const degrees = Number(w.slice(5));
            if (Number.isFinite(degrees) && degrees) out.twist = (out.twist ?? 0) + (degrees * Math.PI) / 180;
        } else if (w.startsWith("tilt=")) {
            const parts = w.slice(5).split(",").map(Number);
            if (parts.length === 2 && parts.every(Number.isFinite) && (parts[0] || parts[1]))
                out.tilt = { x: (parts[0]! * Math.PI) / 180, z: (parts[1]! * Math.PI) / 180 };
        }
    }
    return out;
}

const FVF_XYZ = 0x002;
const FVF_POSITION_MASK = 0x400e;
const FVF_NORMAL = 0x010;

function normalOffset(fvf: number, stride: number): number {
    if (fvf >= 0x10000 || (fvf & FVF_POSITION_MASK) !== FVF_XYZ || !(fvf & FVF_NORMAL) || stride < 24) return -1;
    return 12;
}

interface Box {
    min: V3;
    max: V3;
}

function boundsOf(points: readonly V3[]): Box & { centre: V3; radius: number } {
    const min = { x: Infinity, y: Infinity, z: Infinity };
    const max = { x: -Infinity, y: -Infinity, z: -Infinity };
    for (const p of points) {
        min.x = Math.min(min.x, p.x);
        min.y = Math.min(min.y, p.y);
        min.z = Math.min(min.z, p.z);
        max.x = Math.max(max.x, p.x);
        max.y = Math.max(max.y, p.y);
        max.z = Math.max(max.z, p.z);
    }
    const centre = { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 };
    let radius = 0;
    for (const p of points) radius = Math.max(radius, Math.hypot(p.x - centre.x, p.y - centre.y, p.z - centre.z));
    return { min, max, centre, radius };
}

// A sector's render vertices (and normals) placed; its meshes' and its own boxes and spheres made again. Scaled
// normals are turned only (stage 1: the editor's prop placements aren't scaled by the pack itself).
export function placeSector(sector: Sector, p: Placement): void {
    const all: V3[] = [];
    for (const mesh of sector.meshes) {
        const fvf = mesh.vertexShader[0] ?? 0;
        const stride = mesh.stride;
        const normalAt = normalOffset(fvf, stride);
        const points: V3[] = [];
        mesh.buffers = mesh.buffers.map(([flag, data]) => {
            const copy = Buffer.from(data);
            if (!(fvf & FVF_XYZ) || stride < 12 || copy.length < stride * mesh.vertexCount) return [flag, copy];
            for (let v = 0; v < mesh.vertexCount; v++) {
                const at = v * stride;
                const q = applyPlacement(p, {
                    x: copy.readFloatLE(at),
                    y: copy.readFloatLE(at + 4),
                    z: copy.readFloatLE(at + 8),
                });
                copy.writeFloatLE(q.x, at);
                copy.writeFloatLE(q.y, at + 4);
                copy.writeFloatLE(q.z, at + 8);
                points.push(q);
                if (normalAt >= 0 && isTurned(p)) {
                    const n = turnPlaced(
                        {
                            x: copy.readFloatLE(at + normalAt),
                            y: copy.readFloatLE(at + normalAt + 4),
                            z: copy.readFloatLE(at + normalAt + 8),
                        },
                        p,
                    );
                    copy.writeFloatLE(n.x, at + normalAt);
                    copy.writeFloatLE(n.y, at + normalAt + 4);
                    copy.writeFloatLE(n.z, at + normalAt + 8);
                }
            }
            return [flag, copy];
        });
        if (points.length) {
            const b = boundsOf(points);
            mesh.bbox = [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z];
            mesh.sphere = [b.centre.x, b.centre.y, b.centre.z, b.radius];
            all.push(...points);
        }
    }
    if (all.length) {
        const b = boundsOf(all);
        sector.bbox = [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z];
        sector.sphere = [b.centre.x, b.centre.y, b.centre.z, b.radius];
    }
}

// A collision object placed: vertices, box, tree and reaches made again (floats: fixed-point vertices dropped).
export function placeCollision(o: ColObject, p: Placement): void {
    o.verts = o.verts.map((v) => {
        const q = applyPlacement(p, { x: v[0]!, y: v[1]!, z: v[2]! });
        return [q.x, q.y, q.z];
    });
    if (!o.verts.length) return;
    const b = boundsOf(o.verts.map((v) => ({ x: v[0]!, y: v[1]!, z: v[2]! })));
    o.bbox = [b.min.x, b.min.y, b.min.z, 1, b.max.x, b.max.y, b.max.z, 1];
    o.fixedVerts = 0;
    o.bsp = buildTree(o.verts, o.faces);
    setReaches(o);
}

export function cloneSector(s: Sector, name: number): Sector {
    return {
        ...s,
        checksum: name,
        bbox: [...s.bbox],
        sphere: [...s.sphere],
        meshes: s.meshes.map((m) => ({
            ...m,
            buffers: m.buffers.map(([f, d]) => [f, Buffer.from(d)] as [number, Buffer]),
        })),
    };
}

export function cloneCollision(o: ColObject, name: number): ColObject {
    return {
        ...o,
        checksum: name,
        bbox: [...o.bbox],
        verts: o.verts.map((v) => [...v]),
        faces: o.faces.map((f) => [...f] as Face),
        intensities: Buffer.from(o.intensities),
        reach: Buffer.from(o.reach),
    };
}

// A collision object cut off at `floor`: its vertices below it raised onto it, the faces left flat by that dropped. A
// shell sunk into the source level's ground (belongsBelow) would otherwise stand in whatever lies under the spot the
// piece is placed on - a stairwell, a lower street - as an invisible wall.
export function cutBelow(o: ColObject, floor: number): ColObject {
    const out = cloneCollision(o, o.checksum);
    out.verts = out.verts.map((v) => [v[0]!, Math.max(v[1]!, floor), v[2]!]);
    // (a face wholly on the floor - the shell's bottom, or a side squashed onto it - goes)
    out.faces = out.faces.filter(([, , a, b, c]) => [a, b, c].some((i) => out.verts[i]![1]! > floor));
    return out;
}

// Several collision objects as one (named `name`): vertices and faces appended, the tree and reaches made again.
export function mergeCollision(objects: readonly ColObject[], name: number): ColObject {
    const first = objects[0]!;
    const verts: number[][] = [];
    const faces: Face[] = [];
    const intensities: Buffer[] = [];
    for (const o of objects) {
        const base = verts.length;
        verts.push(...o.verts.map((v) => [v[0]!, v[1]!, v[2]!]));
        faces.push(...o.faces.map((f) => [f[0], f[1], f[2] + base, f[3] + base, f[4] + base] as Face));
        const own = Buffer.alloc(o.verts.length, 0x80);
        o.intensities.copy(own, 0, 0, Math.min(o.intensities.length, o.verts.length));
        intensities.push(own);
    }
    const merged: ColObject = {
        ...first,
        checksum: name,
        smallFaces: verts.length > 255 ? 0 : first.smallFaces,
        fixedVerts: 0,
        verts,
        faces,
        intensities: Buffer.concat(intensities),
        reach: Buffer.alloc(0),
        bbox: [...first.bbox],
    };
    placeCollision(merged, IDENTITY);
    return merged;
}

// --- a level's files ------------------------------------------------------------------------------------------------

export interface RailPoint {
    name: number;
    pos: V3;
    terrain: number; // a TerrainType checksum (0: none)
    links: number[]; // names of the points it links to (within the piece)
    trickObject: boolean;
}

export interface LevelData {
    level: string; // the folder's name (LA)
    dir: string;
    scene: Scene;
    col: ColFile;
    tex: TexFile;
    names: Map<number, string>;
    nodes: Struct[];
}

const SKIPPED = /(_sky|_shell|_net)$|^(mainmenu|default|sk5ed\d*)$/i;

// Where the pieces come from: a game folder, or several (round EDIMPORT: the game's and the models the editor imported
// - prop_packs.ts modelsRoot -, each a folder with Data\levels\<x>); a level is the first one's that has it.
export type Sources = string | readonly string[];

const rootsOf = (sources: Sources): readonly string[] => (typeof sources === "string" ? [sources] : sources);

// The THUG2 levels of the sources (Data\levels\<x> with <x>.scn.xbx and <x>.qb), skies and shells left out.
export function levelsOf(sources: Sources): string[] {
    const out = new Map<string, string>();
    for (const game of rootsOf(sources)) {
        const root = findCaseless(game, "Data", "levels");
        if (!root) continue;
        for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
            if (!entry.isDirectory() || SKIPPED.test(entry.name) || out.has(entry.name.toLowerCase())) continue;
            const dir = path.join(root, entry.name);
            // (its scripts as a .qb, or - a game unpacked to loose files and TypeScript - as <level>.json's data)
            const scripts = findCaseless(dir, `${entry.name}.qb`) ?? findCaseless(dir, `${entry.name}.json`);
            if (findCaseless(dir, `${entry.name}.scn.xbx`) && scripts) out.set(entry.name.toLowerCase(), entry.name);
        }
    }
    return [...out.values()].sort((a, b) => a.localeCompare(b));
}

export function levelDir(sources: Sources, level: string): string {
    for (const game of rootsOf(sources)) {
        const dir = findCaseless(game, "Data", "levels", level);
        if (dir) return dir;
    }
    throw new Error(`${rootsOf(sources)[0]}: no Data\\levels\\${level}`);
}

// A level's file: the first of `dirs` that has it.
function levelFile(dirs: readonly string[], level: string, suffix: string): string {
    for (const dir of dirs) {
        const file = findCaseless(dir, `${level}${suffix}`);
        if (file) return file;
    }
    throw new Error(`${dirs[0]}: no ${level}${suffix}`);
}

export function readLevel(game: Sources, level: string, withTextures = true): LevelData {
    return readLevelFrom([levelDir(game, level)], withTextures);
}

// (round EDCONTENT3) A level as the game reads it: each of its files from the first of `dirs` that has it - the data
// overlay's folder, then the game's (gameLevelDirs: the overlay holds the ported levels whole, and a THUG2 level's
// edited node array beside the game's scene).
export function readLevelFrom(dirs: readonly string[], withTextures = true): LevelData {
    const dir = dirs[0]!;
    const real = path.basename(dir);
    // (the node array from the .qb, or from <level>.json - the same values, qb_data_values.ts - in a game unpacked to
    // loose files and TypeScript: no level was found there, and the catalogue and prefab pictures came out empty)
    const qbPath = dirs.map((d) => findCaseless(d, `${real}.qb`)).find((f) => f !== null && f !== undefined);
    const qb = qbPath
        ? // (THUG2's format: a random token's choices carry weights - the ported levels' scripts have them; read without,
          // every ported level failed: "list index out of range")
          new QbFile(fs.readFileSync(qbPath), `${real}.qb`, true)
        : dataGlobals(fs.readFileSync(levelFile(dirs, real, ".json"), "utf8"));
    const globals = new Map<number, QbValue>(qb.globals.map(([n, v]) => [n.value, v]));
    let array: QbValue | undefined;
    for (const [n, v] of qb.globals)
        if (Array.isArray(v) && /_nodearray$/i.test(qb.names.get(n.value) ?? "")) array = v;
    const nodes = Array.isArray(array) ? expandIncludes(array, globals).filter((n) => n instanceof Struct) : [];
    return {
        level: real,
        dir,
        scene: readScene(fs.readFileSync(levelFile(dirs, real, ".scn.xbx")), `${real}.scn.xbx`),
        col: readCol(fs.readFileSync(levelFile(dirs, real, ".col.xbx")), `${real}.col.xbx`),
        tex: withTextures
            ? readTex(fs.readFileSync(levelFile(dirs, real, ".tex.xbx")), `${real}.tex.xbx`)
            : { version: 1, textures: [] },
        names: qb.names,
        nodes: nodes as Struct[],
    };
}

// (round EDCONTENT3) The folders a level's files are read from, as the game's file layer reads them: the data
// overlay's levels\<L> (`overlay`), then each source's Data\levels\<L> - those that are there.
export function gameLevelDirs(overlay: string | null, sources: Sources, level: string): string[] {
    const out: string[] = [];
    const own = overlay ? findCaseless(overlay, "levels", level) : null;
    if (own) out.push(own);
    for (const game of rootsOf(sources)) {
        const dir = findCaseless(game, "Data", "levels", level);
        if (dir) out.push(dir);
    }
    return out;
}

// (round EDCONTENT3) Every level the game can load from the overlay and the sources (a scene file in one of its
// folders, a node array in one), skies and shells left out.
export function gameLevels(overlay: string | null, sources: Sources): string[] {
    const names = new Map<string, string>();
    const roots = [
        ...(overlay ? [findCaseless(overlay, "levels")] : []),
        ...rootsOf(sources).map((g) => findCaseless(g, "Data", "levels")),
    ];
    for (const root of roots) {
        if (!root) continue;
        for (const entry of fs.readdirSync(root, { withFileTypes: true }))
            if (entry.isDirectory() && !SKIPPED.test(entry.name) && !names.has(entry.name.toLowerCase()))
                names.set(entry.name.toLowerCase(), entry.name);
    }
    return [...names.values()]
        .filter((level) => {
            const dirs = gameLevelDirs(overlay, sources, level);
            const has = (suffix: string) => dirs.some((d) => findCaseless(d, `${level}${suffix}`));
            return has(".scn.xbx") && (has(".qb") || has(".json"));
        })
        .sort((a, b) => a.localeCompare(b));
}

function nameOf(v: QbValue | undefined): number {
    return v instanceof Name ? v.value : 0;
}

function vec(v: QbValue | undefined): V3 | null {
    if (!(v instanceof Vector) || v.values.length < 3) return null;
    return { x: v.values[0]!, y: v.values[1]!, z: v.values[2]! };
}

function boxOf(bbox: readonly number[]): Box {
    return { min: { x: bbox[0]!, y: bbox[1]!, z: bbox[2]! }, max: { x: bbox[3]!, y: bbox[4]!, z: bbox[5]! } };
}

function colBox(o: ColObject): Box {
    return {
        min: { x: o.bbox[0]!, y: o.bbox[1]!, z: o.bbox[2]! },
        max: { x: o.bbox[4]!, y: o.bbox[5]!, z: o.bbox[6]! },
    };
}

function inside(p: V3, b: Box, grow: number): boolean {
    return (
        p.x >= b.min.x - grow &&
        p.x <= b.max.x + grow &&
        p.y >= b.min.y - grow &&
        p.y <= b.max.y + grow &&
        p.z >= b.min.z - grow &&
        p.z <= b.max.z + grow
    );
}

// Whether a collision-only object's box `a` goes with a piece of box `b`: inside it grown by NEAR, except that it may
// reach any depth below the piece's bottom (but not lie wholly under it). Level designers sink such shells into the
// ground: LA's Fire_Tender's (b98f305e: the truck's footprint, 192 units below the street to its roof) is what stops
// the skater - the truck's own sides start 24 units up, above the skater's feelers (8 units up when skating).
export function belongsBelow(a: Box, b: Box): boolean {
    const lowered: Box = { min: { ...b.min, y: Math.min(b.min.y, a.min.y) }, max: b.max };
    return inside(a.min, lowered, NEAR) && inside(a.max, b, NEAR);
}

export interface Piece {
    name: string;
    checksum: number; // the piece's own sector (a cluster's: the sector the cluster is named after)
    members: number[]; // its sectors: its own first, then the rest of its cluster
    box: Box; // all of them
    triangles: number;
    textures: number[];
    collision: Map<number, number[]>; // a member -> the collision objects that go with it (its own first)
    rails: RailPoint[];
}

function unionBox(boxes: readonly Box[]): Box {
    return boundsOf(boxes.flatMap((b) => [b.min, b.max]));
}

function triangleCount(sector: Sector): number {
    let n = 0;
    for (const mesh of sector.meshes) {
        const strip = mesh.lods[0] ?? [];
        for (let i = 2; i < strip.length; i++) {
            const a = strip[i - 2]!;
            const b = strip[i - 1]!;
            const c = strip[i]!;
            if (a !== b && b !== c && a !== c) n++;
        }
    }
    return n;
}

function texturesOf(sector: Sector, materials: ReadonlyMap<number, Material>): number[] {
    const out = new Set<number>();
    for (const mesh of sector.meshes) {
        for (const pass of materials.get(mesh.material)?.passes ?? []) if (pass.texture) out.add(pass.texture);
    }
    return [...out];
}

// The level's pieces: every named render sector with a LevelGeometry node, with what belongs to it - a trick-object
// cluster (the nodes' Cluster=) is one piece, named after its own sector (LA's Fire_Tender: the truck, its cabs and
// tyres); its other sectors aren't listed alone.
export function piecesOf(data: LevelData): Piece[] {
    const materials = new Map(data.scene.materials.map((m) => [m.checksum, m]));
    const sectors = new Map(data.scene.sectors.map((s) => [s.checksum, s]));
    const classOf = (n: Struct) => nameOf(n.get("Class"));
    const kLevelGeometry = checksum("LevelGeometry");
    const kRailNode = checksum("RailNode");
    const kTrickObject = checksum("TrickObject");
    const clusterOf = new Map<number, number>();
    for (const node of data.nodes) {
        if (classOf(node) !== kLevelGeometry) continue;
        const name = nameOf(node.get("Name"));
        const cluster = nameOf(node.get("Cluster"));
        clusterOf.set(name, cluster && sectors.has(cluster) ? cluster : name);
    }
    const members = new Map<number, number[]>();
    for (const sector of data.scene.sectors) {
        const head = clusterOf.get(sector.checksum);
        if (head === undefined || !sector.meshes.length || !data.names.has(sector.checksum)) continue;
        const list = members.get(head) ?? [];
        if (sector.checksum === head) list.unshift(head);
        else list.push(sector.checksum);
        members.set(head, list);
    }
    const collisionOnly = data.col.objects.filter((o) => !sectors.has(o.checksum) && o.verts.length);
    const rails = data.nodes.filter((node) => classOf(node) === kRailNode && vec(node.get("Pos")) !== null);
    const nameAt = (index: number) => nameOf(data.nodes[index]?.get("Name"));
    const out: Piece[] = [];
    for (const [head, list] of members) {
        if (list[0] !== head) continue; // (a cluster named after a sector without geometry)
        const parts = list.map((c) => sectors.get(c)!);
        const box = unionBox(parts.map((s) => boxOf(s.bbox)));
        const collision = new Map<number, number[]>();
        for (const s of parts)
            collision.set(s.checksum, data.col.objects.some((o) => o.checksum === s.checksum) ? [s.checksum] : []);
        for (const o of collisionOnly) if (belongsBelow(colBox(o), box)) collision.get(head)!.push(o.checksum);
        const own = rails.filter((node) => {
            const pos = vec(node.get("Pos"))!;
            return inside(pos, box, NEAR) || (list.includes(nameOf(node.get("Cluster"))) && inside(pos, box, 4 * NEAR));
        });
        const names = new Set(own.map((node) => nameOf(node.get("Name"))));
        out.push({
            name: data.names.get(head)!,
            checksum: head,
            members: list,
            box,
            triangles: parts.reduce((n, s) => n + triangleCount(s), 0),
            textures: [...new Set(parts.flatMap((s) => texturesOf(s, materials)))],
            collision,
            rails: own.map((node) => {
                const links = node.get("Links");
                return {
                    name: nameOf(node.get("Name")),
                    pos: vec(node.get("Pos"))!,
                    terrain: nameOf(node.get("TerrainType")),
                    links: (Array.isArray(links) ? links : [])
                        .filter((l): l is number => typeof l === "number")
                        .map(nameAt)
                        .filter((n) => names.has(n)),
                    trickObject: node.entries.some(
                        ([k, v]) => k === null && v instanceof Name && v.value === kTrickObject,
                    ),
                };
            }),
        });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
}

// --- a pack ---------------------------------------------------------------------------------------------------------

export function packId(level: string, piece: string): string {
    // (no "_sky" in a scene's name: the game takes such a scene for a sky - render::cfunc_load_scene)
    const text = `${PREFIX}${level}_${piece}`
        .toLowerCase()
        .replaceAll(/[^a-z0-9_]/g, "_")
        .replaceAll("_sky", "_ski");
    return text.length > 48 ? `${text.slice(0, 39)}_${hex8(checksum(text)).toLowerCase()}` : text;
}

export function railName(id: string, name: string): string {
    return `${id}_${name}`;
}

export interface Pack {
    id: string;
    scene: Scene;
    col: ColFile;
    tex: TexFile;
    manifest: string;
}

function nameText(names: ReadonlyMap<number, string>, value: number): string {
    return names.get(value) ?? hex8(value);
}

// A pack's sectors' names: its own sector `id`, the rest of its cluster `id`_1, _2...
export function memberName(id: string, index: number): string {
    return index === 0 ? id : `${id}_${index}`;
}

// The piece cut out into a pack: its sectors (renamed), each with its collision (the collision-only objects merged
// into its own sector's), the materials and textures they use, its rails - all moved so the middle of its bottom is at
// the origin.
export function makePack(data: LevelData, piece: Piece): Pack {
    const id = packId(data.level, piece.name);
    const anchor = {
        x: (piece.box.min.x + piece.box.max.x) / 2,
        y: piece.box.min.y,
        z: (piece.box.min.z + piece.box.max.z) / 2,
    };
    const toLocal: Placement = {
        quarters: 0,
        offset: { x: -anchor.x, y: -anchor.y, z: -anchor.z },
        scale: IDENTITY.scale,
    };
    const sectors: Sector[] = [];
    const col: ColFile = { ...data.col, objects: [] };
    const sectorLines: string[] = [];
    piece.members.forEach((member, index) => {
        const name = memberName(id, index);
        const value = checksum(name);
        const sector = cloneSector(data.scene.sectors.find((s) => s.checksum === member)!, value);
        placeSector(sector, toLocal);
        sectors.push(sector);
        // (the collision-only objects cut off a little below the piece's bottom: cutBelow)
        const floor = piece.box.min.y - NEAR;
        const objects = (piece.collision.get(member) ?? [])
            .map((c) => data.col.objects.find((o) => o.checksum === c))
            .filter((o): o is ColObject => o !== undefined)
            .map((o) => (o.checksum !== member && o.bbox[1]! < floor ? cutBelow(o, floor) : o));
        if (objects.length) {
            const merged = mergeCollision(objects, value);
            placeCollision(merged, toLocal);
            col.objects.push(merged);
        }
        sectorLines.push(`sector ${hex8(value).toLowerCase()} ${name} ${nameText(data.names, member)}`);
    });
    const used = new Set(sectors.flatMap((s) => s.meshes.map((m) => m.material)));
    const materials = data.scene.materials.filter((m) => used.has(m.checksum));
    const wanted = new Set(piece.textures);
    const textures: Texture[] = data.tex.textures.filter((t) => wanted.has(t.checksum));
    const scene: Scene = { ...data.scene, materials, sectors, hierarchyCount: 0, tail: Buffer.alloc(0) };
    const local = unionBox(sectors.map((s) => boxOf(s.bbox)));
    const r3 = (v: number) => Number(v.toFixed(3));
    const lines = [
        `prop-pack ${MANIFEST_VERSION}`,
        `id ${id}`,
        `source ${data.level} ${piece.name} ${hex8(piece.checksum).toLowerCase()}`,
        `anchor ${r3(anchor.x)} ${r3(anchor.y)} ${r3(anchor.z)}`,
        ...sectorLines,
        `size ${[local.min.x, local.min.y, local.min.z, local.max.x, local.max.y, local.max.z].map(r3).join(" ")}`,
        `triangles ${piece.triangles}`,
        `textures ${textures.length}`,
        `collision ${col.objects.reduce((n, o) => n + o.faces.length, 0)}`,
    ];
    for (const r of piece.rails) {
        const p = applyPlacement(toLocal, r.pos);
        const links = r.links.map((l) => railName(id, nameText(data.names, l)));
        const terrain = r.terrain ? nameText(data.names, r.terrain) : "-";
        lines.push(
            `rail ${railName(id, nameText(data.names, r.name))} ${r3(p.x)} ${r3(p.y)} ${r3(p.z)} ${terrain} ${links.length ? links.join(",") : "-"}${r.trickObject ? " trick" : ""}`,
        );
    }
    return { id, scene, col, tex: { version: data.tex.version, textures }, manifest: `${lines.join("\n")}\n` };
}

export function writePack(pack: Pack, folder: string): string[] {
    const dir = path.join(folder, "levels", pack.id);
    fs.mkdirSync(dir, { recursive: true });
    const files: [string, Buffer | string][] = [
        [`${pack.id}.scn.xbx`, writeScene(pack.scene)],
        [`${pack.id}.tex.xbx`, writeTex(pack.tex)],
        [`${pack.id}.col.xbx`, writeCol(pack.col)],
        [`${pack.id}.txt`, pack.manifest],
    ];
    for (const [name, data] of files) fs.writeFileSync(path.join(dir, name), data);
    return files.map(([name]) => path.join(dir, name));
}

export interface PackManifest {
    id: string;
    sourceLevel: string;
    sourcePiece: string;
    sectors: number[];
    // (round EDCONTENT3) each sector's name in its source level, as the manifest spells it (a name, or 0x<8 hex>)
    sectorSources: string[];
    objects: boolean; // (an object pack - makeObjectPack: `kind objects`)
    rails: { name: string; pos: V3; terrain: string; links: string[]; trick: boolean }[];
}

export function readManifest(text: string): PackManifest {
    const out: PackManifest = {
        id: "",
        sourceLevel: "",
        sourcePiece: "",
        sectors: [],
        sectorSources: [],
        objects: false,
        rails: [],
    };
    for (const line of text.split(/\r?\n/)) {
        const w = line.trim().split(/\s+/);
        if (w[0] === "id") out.id = w[1] ?? "";
        else if (w[0] === "source") [out.sourceLevel, out.sourcePiece] = [w[1] ?? "", w[2] ?? ""];
        else if (w[0] === "kind") out.objects = w[1] === OBJECTS_KIND;
        else if (w[0] === "sector") {
            out.sectors.push(Number.parseInt(w[1] ?? "0", 16));
            out.sectorSources.push(w[3] ?? w[2] ?? "");
        } else if (w[0] === "rail" && w.length >= 7)
            out.rails.push({
                name: w[1]!,
                pos: { x: Number(w[2]), y: Number(w[3]), z: Number(w[4]) },
                terrain: w[5]!,
                links: w[6] === "-" ? [] : w[6]!.split(","),
                trick: w[7] === "trick",
            });
    }
    return out;
}

// --- object packs (round EDCONTENT3) ----------------------------------------------------------------------------------
//
// Things the game draws with a scene sector: a LevelObject node is drawn and collided by the sector of its Name (its
// model a copy of that sector's geometry, its collision shape that sector's collision - the decomp's
// src/engine/objects/model_component_init.cpp set_up_mesh and collision_component.cpp configure_from_data), and the
// level's files keep such a sector in the object's own frame (about the object's origin: the node's Pos and Angles
// put it in the world). An object pack is a level's sectors of such things - a bouncy set's members, one object - cut
// out as a pack is, but each sector kept in its own frame (not moved: the object it is copied to stands at its own Pos)
// and named memberName(id, n); its manifest says `kind objects` and, for each sector, the node it draws. The level
// editor's Game Library loads it beside the level and gives each new thing a copy of its member's sector, named as the
// thing (src/editor/level_editor_library.h); the layout bake does the same (tools/game/apply_layout.ts).

export const OBJECTS_KIND = "objects";
export const kLevelObject = checksum("LevelObject");

export function objectPackId(level: string, name: string): string {
    return packId(level, `${name}_objects`);
}

// The name the editor groups a level's bouncy things by (src/editor/level_editor_content_rules.h set_stem): trailing
// digits, then trailing '_', taken off; the name itself when that would leave nothing.
export function setStem(name: string): string {
    const stem = name.replace(/\d+$/, "").replace(/_+$/, "");
    return stem.length ? stem : name;
}

function hasFlag(node: Struct, flag: number): boolean {
    return node.entries.some(([k, v]) => k === null && v instanceof Name && v.value === flag);
}

// Why a node drawn by its sector couldn't be placed from its level's files (null: it can) - the level's scene has no
// sector of its name (only a collision object: an invisible collider - NO's g_grv_collision_00), or one without
// geometry.
export function objectRefusal(data: LevelData, name: number): string | null {
    const sector = data.scene.sectors.find((s) => s.checksum === name);
    if (!sector && data.col.objects.some((o) => o.checksum === name))
        return "collision only - an invisible collider, nothing to draw";
    if (!sector) return "its level's scene has no sector of its name";
    if (!sector.meshes.length) return "its sector has no geometry";
    return null;
}

export interface ObjectCount {
    level: string;
    levelObjects: number; // (every LevelObject node)
    bouncy: number; // (those flagged bouncy)
    sets: number; // (the bouncy ones by setStem)
    placeable: number; // (bouncy ones whose sector is there)
    refused: { name: string; why: string }[]; // (bouncy ones that aren't, and why)
}

// A level's things drawn by their sectors, counted: every LevelObject, the bouncy ones by set, each bouncy one placeable
// or not (objectRefusal).
export function countObjects(data: LevelData): ObjectCount {
    const kBouncy = checksum("bouncy");
    const out: ObjectCount = { level: data.level, levelObjects: 0, bouncy: 0, sets: 0, placeable: 0, refused: [] };
    const stems = new Set<string>();
    for (const node of data.nodes) {
        if (nameOf(node.get("Class")) !== kLevelObject) continue;
        out.levelObjects++;
        if (!hasFlag(node, kBouncy)) continue;
        out.bouncy++;
        const name = nameOf(node.get("Name"));
        const text = nameText(data.names, name);
        stems.add(setStem(text));
        const why = objectRefusal(data, name);
        if (why) out.refused.push({ name: text, why });
        else out.placeable++;
    }
    out.sets = stems.size;
    return out;
}

// The sectors of `members` (the nodes' names - LevelObjects of the level) cut out into an object pack named for `name`.
// Throws when one of them can't be (objectRefusal).
export function makeObjectPack(data: LevelData, name: string, members: readonly number[]): Pack {
    const id = objectPackId(data.level, name);
    const sectors: Sector[] = [];
    const col: ColFile = { ...data.col, objects: [] };
    const sectorLines: string[] = [];
    const textures = new Set<number>();
    const materials = new Map(data.scene.materials.map((m) => [m.checksum, m]));
    let triangles = 0;
    members.forEach((member, index) => {
        const why = objectRefusal(data, member);
        if (why) throw new Error(`${data.level}'s ${nameText(data.names, member)}: ${why}`);
        const source = data.scene.sectors.find((s) => s.checksum === member)!;
        const value = checksum(memberName(id, index));
        sectors.push(cloneSector(source, value));
        triangles += triangleCount(source);
        for (const t of texturesOf(source, materials)) textures.add(t);
        const own = data.col.objects.find((o) => o.checksum === member);
        if (own) col.objects.push(cloneCollision(own, value));
        const spelled = data.names.get(member) ?? `0x${hex8(member).toLowerCase()}`;
        sectorLines.push(`sector ${hex8(value).toLowerCase()} ${memberName(id, index)} ${spelled}`);
    });
    const used = new Set(sectors.flatMap((s) => s.meshes.map((m) => m.material)));
    const scene: Scene = {
        ...data.scene,
        materials: data.scene.materials.filter((m) => used.has(m.checksum)),
        sectors,
        hierarchyCount: 0,
        tail: Buffer.alloc(0),
    };
    const local = unionBox(sectors.map((s) => boxOf(s.bbox)));
    const r3 = (v: number) => Number(v.toFixed(3));
    const lines = [
        `prop-pack ${MANIFEST_VERSION}`,
        `id ${id}`,
        `source ${data.level} ${name} ${hex8(members[0] ?? 0).toLowerCase()}`,
        `kind ${OBJECTS_KIND}`,
        "anchor 0 0 0",
        ...sectorLines,
        `size ${[local.min.x, local.min.y, local.min.z, local.max.x, local.max.y, local.max.z].map(r3).join(" ")}`,
        `triangles ${triangles}`,
        `textures ${textures.size}`,
        `collision ${col.objects.reduce((n, o) => n + o.faces.length, 0)}`,
    ];
    return {
        id,
        scene,
        col,
        tex: { version: data.tex.version, textures: data.tex.textures.filter((t) => textures.has(t.checksum)) },
        manifest: `${lines.join("\n")}\n`,
    };
}
