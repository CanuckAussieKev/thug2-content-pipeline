// NOT ORIGINAL - the level editor's File > Import Park: a THUG2 Create-A-Park park (a premade one,
// Data\CustomParks\custom<n>.prk, or one the player saved, <name>.PRK) made into a level of its own - one the editor
// opens, plays, saves and bakes like any other (the decomp's src/editor/level_editor_import.h).
//
//   node editor_import/park_import.ts <park file> --game <THUG2> [--thug2 <THUG2 folder>] [--title <title>] [--ns <ns>]
//
// Everything is made from the player's own game files, the way THUG2's park generator builds a park (read from the
// decomp: src/game/park_editing/ - park_io.cpp set_up_abstract_metas, park_metapieces.cpp, park_lists.cpp
// make_placed_piece, park_manager.cpp place_meta_piece_in_park, park_floor.cpp regenerate_ground / rebuild_floor_piece /
// rebuild_inner_shell / generate_node_array, park_scene.cpp light_piece, park_nodes.cpp build_rails /
// write_*_nodes, rail_editor_draw.cpp / rail_editor_script.cpp for the created rails):
//   - the pieces: levels\sk5ed's scene, collision and textures (each piece a sector there, sitting at the origin); the
//     metapieces of scripts\game\EdPieces2.qb's Ed_standard_metapieces (single / multiple / ack), named by the map's
//     index into Ed_Save_Map; each placed piece a copy of its sector turned and moved where the generator puts it, lit
//     by Ed_Light_Info's lights (ambient + 255 * sum 1 / (d^2 + 160000) * falloff per channel, clamped), its collision
//     the same (the intensities the grey of the lit colour);
//   - the floor: riser_above<n> / riser_floor / riser_floor_below / riser_below over the build area and the ring round
//     it, the fence (Sk4Ed_Fence_20x20) round the build area;
//   - the shell: the theme's level structure (scripts\game\Levels.qb Level_Sk5Ed<n>) names its outer_shell and sky;
//     the shell's sectors outside the park (those touching the build area left out, as the generator hides them) and
//     the sky as the level's own <level>_sky;
//   - the nodes: a node per placed piece (ncomp_LvlGeom_park / ncomp_GameObj_park / ncomp_GameObj_park_NoNet's fields,
//     Cluster, the piece's TriggerScript), the pieces' rails (each piece type's rails in levels\sk5ed's node array,
//     Cluster = the piece's geometry; turned with the piece), the rail editor's rails (CreatedRails: RailNodes,
//     TERRAIN_METALSMOOTH, Cluster CreatedRailCluster<n>) with their geometry (Sk5Ed_RA_Dynamic stretched between the
//     points, Sk5Ed_RAp_Dynamic posts down to the ground), the restarts (the placed restart pieces' and the generator's
//     automatic ones round the middle of the park), the CTF flags;
//   - the scripts the nodes name (the pieces' TriggerScripts and what they call), copied from levels\sk5ed's .qb
//     files into the level's own .qb;
//   - the level's entry in <THUG2>\thug2-decomp-new\levels.json (as New Level's - new_level.ts): the level select's
//     YOUR LEVELS, with the park theme's lights.
// What a park has that this doesn't make (printed as "kept-out" lines): its gaps (the park's gap registry -
// FireCustomParkGap - is the park editor's own) and its Create-a-Goal goals.
//
// Prints "kept-out\t<what and why>" lines, "left\t<2 gaps, 5 goals>" (what of the park stays behind, short - the
// editor's message), then "made\t<load script>\t<level>\t<title>" as new_level.ts does.

import * as fs from "node:fs";
import * as path from "node:path";
import { archiveFind, archivesIn } from "thug2-level-converter-core/level_port/archive_files.ts";
import { nsCompile, writeLevel } from "thug2-level-converter-core/level_port/common.ts";
import {
    colTerrains,
    expandIncludes,
    loadTerrainNs,
    nodeTerrains,
    terrainNames,
} from "thug2-level-converter-core/level_port/nodes.ts";
import { type LevelEntry, MANIFEST, writeManifest } from "thug2-level-converter-core/level_port/ported_levels.ts";
import {
    checksum,
    Name,
    QbFile,
    type QbValue,
    Struct,
    tokens,
    toNs,
    Vector,
} from "thug2-level-converter-core/level_port/qb.ts";
import { putScripts, scriptSpans } from "thug2-level-converter-core/level_port/qb_write.ts";
import { freshLevelFolder, prepareStaging } from "thug2-level-converter-core/level_port/staging.ts";
import { readTex, type TexFile, type Texture } from "thug2-level-converter-core/level_port/tex.ts";
import { type ColFile, type ColObject, readCol } from "thug2-level-converter-core/level_port/thug2_col.ts";
import {
    type Material,
    readScene,
    type Scene,
    type Sector,
} from "thug2-level-converter-core/level_port/thug2_scene.ts";
import { exitWith, isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import { findNs, nsMissing } from "thug2-level-converter-core/lib/neverscript.ts";
import { Float } from "thug2-level-converter-core/lib/numbers.ts";
import { cloneCollision, cloneSector, IDENTITY, placeCollision, placeSector, type V3 } from "../prop_packs/pack.ts";
import { cleanTitle, newLevelName, SECTION_TITLE, STAGING } from "./new_level.ts";
import { FLOOR_SIZE, type ParkFile, type ParkMap, readParkFile } from "./park_file.ts";

// --- the park editor's constants (src/game/park_editing/park.h, park_floor.cpp, park_generator.cpp) ---------------

export const CELL = 120; // a cell across (x and z)
export const STEP = 48; // a step up
const CENTRE = 29; // the grid's middle cell (58 / 2)
const SHELL = { x: 1, z: 1, w: 56, l: 56 }; // the shell's cells (set_default_bounds)
const SLACK = 2; // (sizes in cells: int((size + 2) / cell))
const RISER_DEPTH = 15; // how far down a riser_below reaches
const RISER_BELOW_DROP = 1.5; // a riser_below outside the build area sinks this much
const SHELL_MARGIN = 60; // the shell box's corners: the middle of the park's first and last cells
const LIGHT_DISTANCE = 160000;
const RESTART_LIFT = 50; // a restart node stands this far above its point
const POST_WIDTH = 2.625;
const QUARTER = Math.PI / 2;

const RAIL_SOURCE = "Sk5Ed_RA_Dynamic";
const POST_SOURCE = "Sk5Ed_RAp_Dynamic";
const START_VERTICES = [1, 9, 3, 10, 14, 19, 0, 13, 2, 16];
const END_VERTICES = [6, 11, 7, 8, 15, 18, 4, 12, 5, 17];
const POST_FOOT = [8, 9, 10, 11, 1, 2, 5, 6];
const FENCE = "Sk4Ed_Fence_20x20";
const DEAD = [checksum("Sk6Ed_dead"), 0xe2730bc0]; // (the current parks' dead piece, the older parks')
const LADDERS = ["sk6ed_ladderSmall", "sk6ed_ladderMid", "sk6ed_ladderTall"].map(checksum);
const QUARTER_TURNED = [0x649fddca, 0x54055089]; // (two pieces whose climbing points face a quarter turn round)
const LAMP = checksum("sk6ed_Lamp"); // (its rails left out)

// The restart kinds (park.h RestartPoint) and the special_type that places each.
const PLAYER1 = 1;
const PLAYER2 = 2;
const HORSE = 3;
const CROWN = 4;
const RED_FLAG = 5;
const FLAG_COLOURS = ["red", "green", "blue", "yellow"];
const RESTART_TYPES: Record<string, number> = {
    restart_1: PLAYER1,
    restart_multi: PLAYER2,
    restart_horse: HORSE,
    king_of_hill: CROWN,
    red_flag: RED_FLAG,
    green_flag: RED_FLAG + 1,
    blue_flag: RED_FLAG + 2,
    yellow_flag: RED_FLAG + 3,
};
// How many of each kind the park keeps (ParkAssembler::fetch_spawn_slots).
const SLOTS: Record<number, number> = { 1: 1, 2: 1, 3: 6, 4: 6, 5: 1, 6: 1, 7: 1, 8: 1 };

// The level structure's keys taken from the park theme's (Levels.qb Level_sk5ed_defaults and Level_Sk5Ed<n>).
const LIGHT_KEYS = /^(ambient_|heading_|pitch_|red_|green_|blue_|mod_factor_|fog_)/i;

// --- the game's files, loose or in their archives -------------------------------------------------------------------

// A file of the game's Data (`relative` as the game names it, levels\sk5ed\sk5ed.qb): loose, else in one of `archives`
// (Data\pre, any case), else in any archive there. Null when it is nowhere.
export function gameFile(game: string, relative: string, archives: readonly string[] = []): Buffer | null {
    const parts = relative.split(/[\\/]/);
    const loose = findCaseless(game, "Data", ...parts);
    if (loose && fs.statSync(loose).isFile()) return fs.readFileSync(loose);
    const pre = findCaseless(game, "Data", "pre");
    if (!pre) return null;
    const all = archivesIn(pre, ".prx");
    const wanted = archives.map((a) => a.toLowerCase());
    const ordered = [...all.filter((a) => wanted.includes(a.toLowerCase())), ...all];
    for (const archive of new Set(ordered)) {
        const data = archiveFind(game, archive, relative);
        if (data) return data;
    }
    return null;
}

function needFile(game: string, relative: string, archives: readonly string[] = []): Buffer {
    const data = gameFile(game, relative, archives);
    if (!data) exitWith(`${game}: no Data\\${relative} (loose or in Data\\pre)`);
    return data;
}

function globalOf(q: QbFile, name: string): QbValue | undefined {
    const k = checksum(name);
    return q.globals.find(([n]) => n.value === k)?.[1];
}

// --- the pieces' sources --------------------------------------------------------------------------------------------

interface SourceRail {
    climbing: boolean;
    climbable: boolean;
    loop: boolean;
    points: { pos: V3; angles: V3; type: number; terrain: number }[];
}

interface Source {
    name: number;
    sector: Sector;
    col: ColObject | undefined;
    extent: V3; // (TileTemplate::extent: x and z whole cells, y the height - at least a step when it has one)
    gameObject: boolean;
    absentInNet: boolean;
    triggerScript: number;
    rails: SourceRail[];
}

export interface PieceSet {
    scene: Scene;
    col: ColFile;
    tex: TexFile;
    names: Map<number, string>;
    sources: Map<number, Source>;
    qbs: QbFile[]; // (the pieces' scripts: levels\sk5ed's .qb files)
    qbBytes: Buffer[];
}

const nameOf = (v: QbValue | undefined): number => (v instanceof Name ? v.value : 0);
const vec = (v: QbValue | undefined): V3 | null =>
    v instanceof Vector && v.values.length >= 3 ? { x: v.values[0]!, y: v.values[1]!, z: v.values[2]! } : null;

function extentOf(sector: Sector): V3 {
    const [x0, y0, z0, x1, y1, z1] = sector.bbox as [number, number, number, number, number, number];
    const cells = (size: number) => Math.max(1, Math.trunc((size + SLACK) / CELL)) * CELL;
    const height = y1 - y0;
    return { x: cells(x1 - x0), y: height < STEP && height > 0 ? STEP : height, z: cells(z1 - z0) };
}

// The piece type's rails (ParkAssembler::build_source_rails): the rail and climbing nodes whose Cluster is the piece's
// geometry, string by string along their links.
function sourceRails(nodes: readonly Struct[], geometry: number): SourceRail[] {
    const kRail = checksum("RailNode");
    const kClimbing = checksum("ClimbingNode");
    const kNoClimbing = checksum("NoClimbing");
    const mine: number[] = [];
    nodes.forEach((n, i) => {
        const cls = nameOf(n.get("Class"));
        if ((cls === kRail || cls === kClimbing) && nameOf(n.get("Cluster")) === geometry) mine.push(i);
    });
    const linkOf = (i: number): number | null => {
        const links = nodes[i]!.get("Links");
        return Array.isArray(links) && typeof links[0] === "number" ? links[0] : null;
    };
    const used = new Set<number>();
    const out: SourceRail[] = [];
    // (a string from a node no other of the piece's links to; then what's left are loops)
    const linkedTo = new Set(mine.map(linkOf).filter((l): l is number => l !== null));
    const starts = [...mine.filter((i) => !linkedTo.has(i)), ...mine];
    for (const start of starts) {
        if (used.has(start)) continue;
        const chain: number[] = [];
        let loop = false;
        for (let i: number | null = start; i !== null; i = linkOf(i)) {
            if (used.has(i)) {
                loop = i === start;
                break;
            }
            if (!mine.includes(i)) break;
            used.add(i);
            chain.push(i);
        }
        const first = nodes[chain[0]!]!;
        out.push({
            climbing: nameOf(first.get("Class")) === kClimbing,
            climbable: chain.every((i) => !nodes[i]!.entries.some(([k, v]) => k === null && nameOf(v) === kNoClimbing)),
            loop,
            points: chain.map((i) => {
                const n = nodes[i]!;
                return {
                    pos: vec(n.get("Pos")) ?? { x: 0, y: 0, z: 0 },
                    angles: vec(n.get("Angles")) ?? { x: 0, y: 0, z: 0 },
                    type: nameOf(n.get("Type")),
                    terrain: nameOf(n.get("TerrainType")),
                };
            }),
        });
    }
    return out;
}

export function readPieceSet(game: string): PieceSet {
    const scnPrx = ["Sk5edscn.prx"];
    const scene = readScene(needFile(game, "levels\\sk5ed\\sk5ed.scn.xbx", scnPrx), "sk5ed.scn.xbx");
    const col = readCol(needFile(game, "levels\\sk5ed\\sk5ed.col.xbx", ["Sk5edcol.prx"]), "sk5ed.col.xbx");
    const tex = readTex(needFile(game, "levels\\sk5ed\\sk5ed.tex.xbx", scnPrx), "sk5ed.tex.xbx");
    const scripts = ["Sk5ed_scripts.prx"];
    const qbBytes: Buffer[] = [];
    const qbs: QbFile[] = [];
    for (const file of ["sk5ed.qb", "sk5ed_scripts.qb", "ParkEd_node_scripts.qb"]) {
        const data = gameFile(game, `levels\\sk5ed\\${file}`, scripts);
        if (!data) continue;
        qbBytes.push(data);
        qbs.push(new QbFile(data, file, true));
    }
    if (!qbs.length) exitWith(`${game}: no Data\\levels\\sk5ed\\sk5ed.qb`);
    const level = qbs[0]!;
    const names = new Map<number, string>();
    for (const q of qbs) for (const [k, v] of q.names) names.set(k, v);
    const globals = new Map<number, QbValue>(level.globals.map(([n, v]) => [n.value, v]));
    for (const q of qbs.slice(1)) for (const [n, v] of q.globals) if (!globals.has(n.value)) globals.set(n.value, v);
    let array: QbValue | undefined;
    for (const [n, v] of level.globals)
        if (Array.isArray(v) && /_nodearray$/i.test(names.get(n.value) ?? "")) array = v;
    const nodes = (Array.isArray(array) ? expandIncludes(array, globals) : []).filter(
        (n): n is Struct => n instanceof Struct,
    );
    const kLevelGeometry = checksum("LevelGeometry");
    const kGameObject = checksum("GameObject");
    const kAbsent = checksum("AbsentInNetGames");
    const nodeOf = new Map<number, Struct>();
    for (const n of nodes) {
        const cls = nameOf(n.get("Class"));
        if (cls === kLevelGeometry || cls === kGameObject) nodeOf.set(nameOf(n.get("Name")), n);
    }
    const collision = new Map(col.objects.map((o) => [o.checksum, o]));
    const sources = new Map<number, Source>();
    for (const sector of scene.sectors) {
        const node = nodeOf.get(sector.checksum);
        sources.set(sector.checksum, {
            name: sector.checksum,
            sector,
            col: collision.get(sector.checksum),
            extent: extentOf(sector),
            gameObject: nameOf(node?.get("Class")) === kGameObject,
            absentInNet: Boolean(node?.entries.some(([k, v]) => k === null && nameOf(v) === kAbsent)),
            triggerScript: nameOf(node?.get("TriggerScript")),
            rails: sourceRails(nodes, sector.checksum),
        });
    }
    return { scene, col, tex, names, sources, qbs, qbBytes };
}

// --- the metapieces (ParkLayout::set_up_abstract_metas) --------------------------------------------------------------

interface Slot {
    piece: number; // a source's name, or (an ack's) a metapiece's
    x: number;
    y: number;
    z: number;
    rot: number;
    setsFloor: boolean;
}

interface Meta {
    name: number;
    single: boolean; // (kSector: one piece, named after it)
    builtShell: boolean;
    noRails: boolean;
    special: string;
    w: number;
    h: number;
    l: number;
    slots: Slot[];
}

function footprintOf(source: Source, rot = 0): { w: number; h: number; l: number } {
    const e = source.extent;
    const [x, z] = rot & 1 ? [e.z, e.x] : [e.x, e.z];
    const cells = (size: number, cell: number) => Math.trunc((size + SLACK) / cell) & 0xff;
    return { w: cells(x, CELL), h: cells(e.y, STEP), l: cells(z, CELL) };
}

function grow(meta: Meta, s: Slot, size: { w: number; h: number; l: number }): void {
    meta.w = Math.max(meta.w, s.x + size.w);
    meta.h = Math.max(meta.h, s.y + size.h);
    meta.l = Math.max(meta.l, s.z + size.l);
}

const u8 = (n: number): number => n & 0xff;
const i8 = (n: number): number => (n << 24) >> 24;

export function readMetas(metapieces: readonly QbValue[], pieces: PieceSet, warnings: string[]): Map<number, Meta> {
    const metas = new Map<number, Meta>();
    const used: number[] = [];
    const flag = (s: Struct, f: string) => s.entries.some(([k, v]) => k === null && nameOf(v) === checksum(f));
    const source = (name: number): Source | undefined => {
        const s = pieces.sources.get(name);
        if (!s) warnings.push(`metapiece piece ${pieces.names.get(name) ?? name.toString(16)}: not in levels\\sk5ed`);
        return s;
    };
    const coordinates = (v: QbValue | undefined): number[] =>
        Array.isArray(v) ? v.map((n) => (typeof n === "number" ? n : 0)) : [0, 0, 0];
    for (const desc of metapieces) {
        if (!(desc instanceof Struct)) continue;
        const meta: Meta = {
            name: 0,
            single: false,
            builtShell: false,
            noRails: false,
            special: "",
            w: 0,
            h: 0,
            l: 0,
            slots: [],
        };
        const single = nameOf(desc.get("single"));
        const multiple = desc.get("multiple");
        const ack = desc.get("ack");
        if (single) {
            const s = source(single);
            const at = coordinates(desc.get("pos"));
            const slot = { piece: single, x: u8(at[0]!), y: i8(at[1]!), z: u8(at[2]!), rot: 0, setsFloor: false };
            meta.slots.push(slot);
            if (s) grow(meta, slot, footprintOf(s));
            meta.h = Math.max(meta.h, 1);
            used.push(single);
            meta.single = true;
            meta.name = single;
            const special = desc.get("special_type");
            if (special instanceof Name) meta.special = pieces.names.get(special.value) ?? special.value.toString(16);
        } else if (Array.isArray(multiple) || Array.isArray(ack)) {
            for (const entry of (Array.isArray(multiple) ? multiple : ack) as QbValue[]) {
                if (!(entry instanceof Struct)) continue;
                const name = nameOf(entry.entries.find(([k, v]) => k === null && v instanceof Name)?.[1]);
                const at = coordinates(entry.entries.find(([k, v]) => k === null && Array.isArray(v))?.[1]);
                const slot = {
                    piece: name,
                    x: u8(at[0]!),
                    y: i8(at[1]!),
                    z: u8(at[2]!),
                    rot: at.length > 3 ? at[3]! : 0,
                    setsFloor: flag(entry, "riser"),
                };
                meta.slots.push(slot);
                if (Array.isArray(multiple)) {
                    const s = source(name);
                    used.push(name);
                    if (s) grow(meta, slot, footprintOf(s));
                    meta.h = Math.max(meta.h, 1);
                } else {
                    const part = metas.get(name);
                    if (!part) {
                        warnings.push(
                            `metapiece part ${pieces.names.get(name) ?? name.toString(16)}: not defined before`,
                        );
                        continue;
                    }
                    grow(meta, slot, part);
                }
            }
        }
        const named = desc.get("name");
        if (named instanceof Name) {
            meta.name = named.value;
            meta.single = false;
        }
        meta.builtShell = flag(desc, "is_riser");
        meta.noRails = flag(desc, "no_rails");
        if (meta.name) metas.set(meta.name, meta);
    }
    // (a single-piece metapiece for every piece used that has none)
    for (const name of used) {
        if (metas.has(name)) continue;
        const s = pieces.sources.get(name);
        if (!s) continue;
        const f = footprintOf(s);
        metas.set(name, {
            name,
            single: true,
            builtShell: false,
            noRails: false,
            special: "",
            w: f.w,
            h: f.h,
            l: f.l,
            slots: [{ piece: name, x: 0, y: 0, z: 0, rot: 0, setsFloor: false }],
        });
    }
    return metas;
}

// A metapiece's pieces, nested metapieces opened one level (PieceBlueprint::get_entry).
function entriesOf(meta: Meta, metas: ReadonlyMap<number, Meta>): Slot[] {
    const out: Slot[] = [];
    for (const outer of meta.slots) {
        const entry = metas.get(outer.piece);
        if (!entry || entry.single) {
            out.push(outer);
            continue;
        }
        for (const inner of entry.slots) {
            let x = outer.x;
            let z = outer.z;
            switch (outer.rot) {
                case 1:
                    x += inner.z;
                    z += meta.w - inner.x - entry.w;
                    break;
                case 2:
                    x += meta.w - inner.x - entry.w;
                    z += meta.l - inner.z - entry.l;
                    break;
                case 3:
                    x += meta.l - inner.z - entry.l;
                    z += inner.x;
                    break;
                default:
                    x += inner.x;
                    z += inner.z;
            }
            out.push({ ...inner, rot: inner.rot + outer.rot, y: i8(inner.y + outer.y), x: u8(x), z: u8(z) });
        }
    }
    return out;
}

// --- placing (make_placed_piece, set_quarter_turns, place_meta_piece_in_park) ----------------------------------------

export interface PlacedPiece {
    source: Source;
    at: V3; // the piece's point
    rot: number; // its quarter turns
    builtShell: boolean;
    noRails: boolean;
    special: string;
    cluster: number; // the generator's piece number (0: a built-shell piece - no cluster)
}

export interface Placing {
    pieces: PlacedPiece[];
    restarts: { type: number; at: V3; rot: number; automatic: boolean }[];
    next: number;
}

function placeMeta(
    placing: Placing,
    meta: Meta,
    metas: ReadonlyMap<number, Meta>,
    pieces: PieceSet,
    cell: { x: number; y: number; z: number },
    rot: number,
    riserBelow = false,
): void {
    // the placed metapiece: its pieces at their cells (turned by their own turns), recentred (finish_pieces)
    const placed: { source: Source; slot: Slot }[] = [];
    for (const e of entriesOf(meta, metas)) {
        const source = pieces.sources.get(e.piece);
        if (source) placed.push({ source, slot: { ...e, rot: e.rot & 3 } });
    }
    if (!placed.length) return;
    let lo = { x: Infinity, y: Infinity, z: Infinity };
    let hi = { x: -Infinity, y: -Infinity, z: -Infinity };
    for (const { source, slot } of placed) {
        const e = source.extent;
        const [sx, sz] = slot.rot & 1 ? [e.z, e.x] : [e.x, e.z];
        const x = slot.x * CELL + sx / 2;
        const y = slot.y * STEP;
        const z = slot.z * CELL + sz / 2;
        lo = { x: Math.min(lo.x, x - sx / 2), y: Math.min(lo.y, y), z: Math.min(lo.z, z - sz / 2) };
        hi = { x: Math.max(hi.x, x + sx / 2), y: Math.max(hi.y, y + e.y), z: Math.max(hi.z, z + sz / 2) };
    }
    const cellsOf = (size: number, c: number) => Math.trunc((size + SLACK) / c) & 0xff;
    let w = cellsOf(hi.x - lo.x, CELL);
    let l = cellsOf(hi.z - lo.z, CELL);
    // the turn: width and length swap on an odd one; each piece's cell turned about the metapiece's corner
    const turn = rot & 3;
    if (turn & 1) [w, l] = [l, w];
    const slots = placed.map(({ source, slot }) => {
        const f = footprintOf(source, slot.rot);
        let { x, z } = slot;
        if (turn === 1) [x, z] = [slot.z, l - slot.x - f.w];
        else if (turn === 2) [x, z] = [w - slot.x - f.w, l - slot.z - f.l];
        else if (turn === 3) [x, z] = [w - slot.z - f.l, slot.x];
        return { source, x: u8(x), y: slot.y, z: u8(z), rot: (slot.rot + turn) & 3 };
    });
    const origin = {
        x: (w * 0.5 + cell.x) * CELL - CELL * FLOOR_SIZE * 0.5,
        y: cell.y * STEP - (riserBelow ? RISER_BELOW_DROP : 0),
        z: (l * 0.5 + cell.z) * CELL - CELL * FLOOR_SIZE * 0.5,
    };
    for (const s of slots) {
        const e = s.source.extent;
        const [sx, sz] = s.rot & 1 ? [e.z, e.x] : [e.x, e.z];
        placing.pieces.push({
            source: s.source,
            at: {
                x: s.x * CELL + sx * 0.5 - w * CELL * 0.5 + origin.x,
                y: u8(s.y) * STEP + origin.y,
                z: s.z * CELL + sz * 0.5 - l * CELL * 0.5 + origin.z,
            },
            rot: s.rot,
            builtShell: meta.builtShell,
            noRails: meta.noRails,
            special: meta.special,
            cluster: placing.next++,
        });
    }
    const type = RESTART_TYPES[meta.special];
    if (type !== undefined) placing.restarts.push({ type, at: origin, rot: turn, automatic: false });
}

function findMeta(metas: ReadonlyMap<number, Meta>, name: string, warnings: string[]): Meta | undefined {
    const meta = metas.get(checksum(name));
    if (!meta) warnings.push(`metapiece ${name}: not in Ed_standard_metapieces`);
    return meta;
}

// The floor (regenerate_ground and rebuild_floor_piece) and the fence (rebuild_inner_shell).
function placeFloor(
    placing: Placing,
    map: ParkMap,
    metas: ReadonlyMap<number, Meta>,
    pieces: PieceSet,
    warnings: string[],
): void {
    const area = map.area;
    const inArea = (x: number, z: number) => x >= area.x && x < area.x + area.w && z >= area.z && z < area.z + area.l;
    // (no floor height outside the park)
    const height = (x: number, z: number): number =>
        x >= 0 && z >= 0 && x < FLOOR_SIZE && z < FLOOR_SIZE && inArea(x, z) ? map.floor[x * FLOOR_SIZE + z]! : 0;
    for (let x = area.x - 1; x < area.x + area.w + 1; x++) {
        for (let z = area.z - 1; z < area.z + area.l + 1; z++) {
            const h = height(x, z);
            let lowest = Infinity;
            lowest = x > SHELL.x ? Math.min(lowest, height(x - 1, z)) : 0;
            lowest = x < SHELL.x + SHELL.w - 1 ? Math.min(lowest, height(x + 1, z)) : Math.min(lowest, 0);
            lowest = z > SHELL.z ? Math.min(lowest, height(x, z - 1)) : Math.min(lowest, 0);
            lowest = z < SHELL.z + SHELL.l - 1 ? Math.min(lowest, height(x, z + 1)) : Math.min(lowest, 0);
            let top = "";
            let below = "";
            let y = 0;
            let belowY = -RISER_DEPTH;
            if (h > 0) {
                top = `riser_above${h - 1}`;
                y = 0;
                if (lowest < 0) below = "riser_below";
            } else if (h === 0) {
                top = "riser_floor";
                y = -1;
                if (lowest < 0) {
                    top = "";
                    below = "riser_below";
                }
            } else {
                top = "riser_floor_below";
                y = h;
                if (lowest < h) {
                    belowY = h - RISER_DEPTH;
                    top = "";
                    below = "riser_below";
                }
            }
            if (lowest >= 0 && !inArea(x, z)) top = "";
            if (top) {
                const meta = findMeta(metas, top, warnings);
                if (meta) placeMeta(placing, meta, metas, pieces, { x, y, z }, 0);
            }
            if (below) {
                const meta = findMeta(metas, below, warnings);
                if (meta) placeMeta(placing, meta, metas, pieces, { x, y: belowY, z }, 0, !inArea(x, z));
            }
        }
    }
    const fence = findMeta(metas, FENCE, warnings);
    if (!fence) return;
    for (let x = area.x; x < area.x + area.w; x += 2) {
        placeMeta(placing, fence, metas, pieces, { x, y: 0, z: area.z - 1 }, 0);
        placeMeta(placing, fence, metas, pieces, { x, y: 0, z: area.z + area.l }, 2);
    }
    for (let z = area.z; z < area.z + area.l; z += 2) {
        placeMeta(placing, fence, metas, pieces, { x: area.x - 1, y: 0, z }, 1);
        placeMeta(placing, fence, metas, pieces, { x: area.x + area.w, y: 0, z }, 3);
    }
}

export function placePark(
    park: ParkFile,
    metas: ReadonlyMap<number, Meta>,
    saveMap: readonly number[],
    pieces: PieceSet,
    warnings: string[],
): Placing {
    const placing: Placing = { pieces: [], restarts: [], next: 1 };
    for (const p of park.map.pieces) {
        const name = saveMap[p.index];
        if (name === undefined) {
            warnings.push(`map piece ${p.index}: past Ed_Save_Map (${saveMap.length})`);
            continue;
        }
        if (DEAD.includes(name)) continue;
        const meta = metas.get(name);
        if (!meta) {
            warnings.push(`map piece ${pieces.names.get(name) ?? name.toString(16)}: no such metapiece`);
            continue;
        }
        placeMeta(placing, meta, metas, pieces, { x: p.x, y: p.y, z: p.z }, p.rot);
    }
    placeFloor(placing, park.map, metas, pieces, warnings);
    return placing;
}

// --- geometry ------------------------------------------------------------------------------------------------------

function turned(v: V3, rot: number): V3 {
    switch (rot & 3) {
        case 1:
            return { x: v.z, y: v.y, z: -v.x };
        case 2:
            return { x: -v.x, y: v.y, z: -v.z };
        case 3:
            return { x: -v.z, y: v.y, z: v.x };
        default:
            return v;
    }
}

export interface Lighting {
    ambient: [number, number, number];
    falloff: [number, number, number];
    lights: { x: number; z: number }[];
}

// ParkAssembler::sample_light_colour of one channel set: [r, g, b] 0..255.
export function lightColour(light: Lighting, x: number, z: number, rgb: readonly number[]): number[] {
    let sum = 0;
    for (const l of light.lights) sum += 1 / ((z - l.z) ** 2 + (x - l.x) ** 2 + LIGHT_DISTANCE);
    sum *= 255;
    return [0, 1, 2].map((k) => {
        const value = sum * light.falloff[k]! + rgb[k]! * light.ambient[k]!;
        return value > 255 ? 255 : Math.trunc(value) & 0xff;
    });
}

function colourOffset(fvf: number): number {
    return 12 + (fvf & 0x10 ? 12 : 0);
}

function lightSector(sector: Sector, light: Lighting): void {
    for (const mesh of sector.meshes) {
        const fvf = mesh.vertexShader[0] ?? 0;
        if (!(fvf & 0x40)) continue;
        const at = colourOffset(fvf);
        for (const [, data] of mesh.buffers) {
            for (let v = 0; v < mesh.vertexCount && (v + 1) * mesh.stride <= data.length; v++) {
                const o = v * mesh.stride;
                // (the vertex's colour bytes are b, g, r, a: the sample takes r, g, b - Geom::plat_get_render_colors)
                const [r, g, b] = lightColour(light, data.readFloatLE(o), data.readFloatLE(o + 8), [
                    data[o + at + 2]!,
                    data[o + at + 1]!,
                    data[o + at]!,
                ]);
                data[o + at] = b!;
                data[o + at + 1] = g!;
                data[o + at + 2] = r!;
            }
        }
    }
}

function lightCollision(o: ColObject, light: Lighting): void {
    const out = Buffer.alloc(o.verts.length);
    o.verts.forEach((v, i) => {
        const grey = o.intensities[i] ?? 0x80;
        const [r, g, b] = lightColour(light, v[0]!, v[2]!, [grey, grey, grey]);
        out[i] = Math.trunc((r! + g! + b!) / 3);
    });
    o.intensities = out;
}

// A sector's vertices, all its meshes' in order (Geom::get_vertices), and written back.
function sectorVertices(sector: Sector): V3[] {
    const out: V3[] = [];
    for (const m of sector.meshes) {
        const data = m.buffers[0]?.[1];
        if (!data) continue;
        for (let v = 0; v < m.vertexCount; v++) {
            const o = v * m.stride;
            out.push({ x: data.readFloatLE(o), y: data.readFloatLE(o + 4), z: data.readFloatLE(o + 8) });
        }
    }
    return out;
}

function setSectorVertices(sector: Sector, vertices: readonly V3[]): void {
    let k = 0;
    for (const m of sector.meshes) {
        const base = k;
        for (const [, data] of m.buffers) {
            for (let v = 0; v < m.vertexCount; v++) {
                const p = vertices[base + v]!;
                const o = v * m.stride;
                data.writeFloatLE(p.x, o);
                data.writeFloatLE(p.y, o + 4);
                data.writeFloatLE(p.z, o + 8);
            }
        }
        k += m.vertexCount;
    }
    placeSector(sector, IDENTITY); // (the boxes made again)
}

// orient_rail_vertices: the vertices `indices` turned from the source's +x to `direction` (about the first of them)
// and moved to `to`.
function orient(direction: V3, to: V3, vertices: V3[], indices: readonly number[]): void {
    const length = Math.hypot(direction.x, direction.y, direction.z);
    const d = length > 0 ? { x: direction.x / length, y: direction.y / length, z: direction.z / length } : direction;
    let side: V3;
    if (Math.abs(d.y) > 0.99999) side = { x: 0, y: 0, z: 1 };
    else {
        const s = { x: d.z, y: 0, z: -d.x };
        const sl = Math.hypot(s.x, s.z);
        side = sl > 0 ? { x: s.x / sl, y: 0, z: s.z / sl } : s;
    }
    let up = { x: side.z * d.y - side.y * d.z, y: d.z * side.x - side.z * d.x, z: side.y * d.x - d.y * side.x };
    const ul = Math.hypot(up.x, up.y, up.z);
    if (ul > 0) up = { x: up.x / ul, y: up.y / ul, z: up.z / ul };
    const origin = vertices[indices[0]!]!;
    for (const i of indices) {
        const v = vertices[i]!;
        const o = { x: v.x - origin.x, y: v.y - origin.y, z: v.z - origin.z };
        vertices[i] = {
            x: o.x * d.x + o.y * up.x + o.z * side.x + to.x,
            y: o.x * d.y + o.y * up.y + o.z * side.y + to.y,
            z: o.x * d.z + o.y * up.z + o.z * side.z + to.z,
        };
    }
}

// The highest collision face at (x, z) between `top` and `bottom` (a feeler straight down), or null.
export function groundAt(
    objects: readonly ColObject[],
    x: number,
    z: number,
    top: number,
    bottom: number,
): number | null {
    let best: number | null = null;
    for (const o of objects) {
        if (x < o.bbox[0]! || x > o.bbox[4]! || z < o.bbox[2]! || z > o.bbox[6]!) continue;
        if (o.bbox[5]! < bottom || o.bbox[1]! > top) continue;
        for (const [, , a, b, c] of o.faces) {
            const p = o.verts[a]!;
            const q = o.verts[b]!;
            const r = o.verts[c]!;
            const det = (q[2]! - r[2]!) * (p[0]! - r[0]!) + (r[0]! - q[0]!) * (p[2]! - r[2]!);
            if (Math.abs(det) < 1e-9) continue;
            const u = ((q[2]! - r[2]!) * (x - r[0]!) + (r[0]! - q[0]!) * (z - r[2]!)) / det;
            const v = ((r[2]! - p[2]!) * (x - r[0]!) + (p[0]! - r[0]!) * (z - r[2]!)) / det;
            if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
            const y = u * p[1]! + v * q[1]! + (1 - u - v) * r[1]!;
            if (y <= top && y >= bottom && (best === null || y > best)) best = y;
        }
    }
    return best;
}

// --- making the level ------------------------------------------------------------------------------------------------

export interface MadePark {
    scene: Scene;
    col: ColFile;
    tex: TexFile;
    nodes: Struct[];
    names: Map<number, string>;
    scripts: number[]; // the scripts the nodes name
    keptOut: string[];
    left: string[]; // (what of the park the level doesn't carry, for the editor's message: "2 gaps", "5 goals")
}

interface Shell {
    scene: Scene;
    col: ColFile;
    tex: TexFile;
    nodes: Struct[];
    names: Map<number, string>;
}

function readLevelFiles(game: string, folder: string, archives: { scn: string; col: string; scripts: string }): Shell {
    const rel = (ext: string) => `levels\\${folder}\\${folder}${ext}`;
    const scene = readScene(needFile(game, rel(".scn.xbx"), [archives.scn]), `${folder}.scn.xbx`);
    const colData = gameFile(game, rel(".col.xbx"), [archives.col]);
    const col: ColFile = colData ? readCol(colData, `${folder}.col.xbx`) : { objects: [], pad: 0 };
    const tex = readTex(needFile(game, rel(".tex.xbx"), [archives.scn]), `${folder}.tex.xbx`);
    const qbData = gameFile(game, rel(".qb"), [archives.scripts]);
    const names = new Map<number, string>();
    let nodes: Struct[] = [];
    if (qbData) {
        const q = new QbFile(qbData, `${folder}.qb`, true);
        for (const [k, v] of q.names) names.set(k, v);
        const globals = new Map<number, QbValue>(q.globals.map(([n, v]) => [n.value, v]));
        for (const [n, v] of q.globals)
            if (Array.isArray(v) && /_nodearray$/i.test(q.names.get(n.value) ?? ""))
                nodes = expandIncludes(v, globals).filter((x): x is Struct => x instanceof Struct);
    }
    return { scene, col, tex, nodes, names };
}

function v3(v: V3): Vector {
    return new Vector("vector", [v.x, v.y, v.z]);
}

function flagEntry(name: string): [null, Name] {
    return [null, new Name(checksum(name))];
}

export function makePark(
    park: ParkFile,
    level: string,
    pieces: PieceSet,
    metas: ReadonlyMap<number, Meta>,
    saveMap: readonly number[],
    light: Lighting,
    shell: Shell | null,
): MadePark {
    const warnings: string[] = [];
    const placing = placePark(park, metas, saveMap, pieces, warnings);
    const names = new Map<number, string>(pieces.names);
    const name = (text: string): number => {
        const k = checksum(text);
        names.set(k, text);
        return k;
    };
    const sectors: Sector[] = [];
    const objects: ColObject[] = [];
    const nodes: Struct[] = [];
    const scripts = new Set<number>();
    const pieceNode = new Map<PlacedPiece, number>();
    let count = 0;
    for (const p of placing.pieces) {
        // (the tools, the restarts' and flags' markers and the gap markers aren't part of the park played)
        if (p.special) continue;
        const sectorName = name(`${level}_${String(++count).padStart(4, "0")}`);
        pieceNode.set(p, sectorName);
        const placement = { quarters: p.rot, offset: p.at, scale: IDENTITY.scale };
        const sector = cloneSector(p.source.sector, sectorName);
        placeSector(sector, placement);
        lightSector(sector, light);
        sectors.push(sector);
        if (p.source.col) {
            const o = cloneCollision(p.source.col, sectorName);
            placeCollision(o, placement);
            lightCollision(o, light);
            objects.push(o);
        }
        if (p.builtShell) continue; // (kPieceFlagBuiltShell: no node)
        const entries: [Name | null, QbValue][] = [
            [new Name(checksum("Pos")), v3(p.at)],
            [new Name(checksum("Name")), new Name(sectorName)],
        ];
        if (!p.source.gameObject) {
            entries.push(
                [new Name(checksum("Class")), new Name(checksum("LevelGeometry"))],
                flagEntry("CreatedAtStart"),
                flagEntry("TrickObject"),
                [new Name(checksum("Cluster")), new Name(sectorName)],
            );
        } else {
            entries.push([new Name(checksum("Class")), new Name(checksum("GameObject"))], flagEntry("CreatedAtStart"));
            if (p.source.absentInNet) entries.push(flagEntry("AbsentInNetGames"));
            entries.push(flagEntry("TrickObject"));
        }
        if (p.source.triggerScript) {
            entries.push([new Name(checksum("TriggerScript")), new Name(p.source.triggerScript)]);
            scripts.add(p.source.triggerScript);
        }
        nodes.push(new Struct(entries));
    }

    // the pieces' rails (build_rails + write_rail_nodes)
    let railCount = 0;
    const railNode = (): number => name(`${level}_Rail${String(++railCount).padStart(4, "0")}`);
    for (const p of placing.pieces) {
        if (p.special || p.noRails || p.source.name === LAMP) continue;
        const angle = LADDERS.includes(p.source.name) ? Math.PI : QUARTER_TURNED.includes(p.source.name) ? QUARTER : 0;
        const cluster = p.builtShell ? 0 : (pieceNode.get(p) ?? 0);
        for (const rail of p.source.rails) {
            const first = nodes.length;
            rail.points.forEach((pt, i) => {
                const t = turned(pt.pos, p.rot);
                const pos = { x: t.x + p.at.x, y: pt.pos.y + p.at.y, z: t.z + p.at.z };
                const entries: [Name | null, QbValue][] = [[new Name(checksum("Pos")), v3(pos)]];
                if (rail.climbing) {
                    entries.push([new Name(checksum("Angles")), v3({ ...pt.angles, y: angle + p.rot * QUARTER })]);
                }
                entries.push([new Name(checksum("Name")), new Name(railNode())]);
                if (!rail.climbing) {
                    entries.push(
                        [new Name(checksum("Class")), new Name(checksum("RailNode"))],
                        flagEntry("CreatedAtStart"),
                    );
                    if (!rail.climbable) entries.push(flagEntry("NoClimbing"));
                    entries.push([new Name(checksum("TerrainType")), new Name(pt.terrain)]);
                    if (cluster)
                        entries.push(flagEntry("TrickObject"), [new Name(checksum("Cluster")), new Name(cluster)]);
                } else {
                    entries.push(
                        [new Name(checksum("Class")), new Name(checksum("ClimbingNode"))],
                        flagEntry("CreatedAtStart"),
                        [new Name(checksum("Type")), new Name(pt.type)],
                    );
                }
                const last = i === rail.points.length - 1;
                if (!last || rail.loop) entries.push([new Name(checksum("Links")), [last ? first : first + i + 1]]);
                nodes.push(new Struct(entries));
            });
        }
    }

    // the rail editor's rails (RailAuthoring::write_nodes) and their geometry (EditedRailPoint::draw_segment / draw_post)
    const railSource = pieces.sources.get(checksum(RAIL_SOURCE));
    const postSource = pieces.sources.get(checksum(POST_SOURCE));
    const ground = (x: number, z: number, y: number): number => groundAt(objects, x, z, y + 10000, y - 10000) ?? 0;
    park.rails.forEach((rail, r) => {
        const cluster = name(`CreatedRailCluster${r}`);
        const first = nodes.length;
        rail.forEach((pt, i) => {
            const entries: [Name | null, QbValue][] = [
                [new Name(checksum("Pos")), v3(pt.pos)],
                [new Name(checksum("Name")), new Name(railNode())],
                [new Name(checksum("Class")), new Name(checksum("RailNode"))],
                flagEntry("CreatedAtStart"),
                flagEntry("TrickObject"),
                [new Name(checksum("Cluster")), new Name(cluster)],
                [new Name(checksum("TerrainType")), new Name(checksum("TERRAIN_METALSMOOTH"))],
            ];
            if (i < rail.length - 1) entries.push([new Name(checksum("Links")), [first + i + 1]]);
            nodes.push(new Struct(entries));
        });
        for (let i = 0; i + 1 < rail.length && railSource; i++) {
            const a = rail[i + 1]!.pos;
            const b = rail[i]!.pos;
            const segment = name(`${level}_CreatedRail${r}_${i}`);
            const sector = cloneSector(railSource.sector, segment);
            const before = sectorVertices(railSource.sector);
            const vertices = before.map((v) => ({ ...v }));
            const direction = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
            orient(direction, a, vertices, START_VERTICES);
            orient(direction, b, vertices, END_VERTICES);
            setSectorVertices(sector, vertices);
            lightSector(sector, light);
            sectors.push(sector);
            if (railSource.col) {
                const o = cloneCollision(railSource.col, segment);
                o.verts = o.verts.map((v) => {
                    const same = before.findIndex((p) => p.x === v[0] && p.y === v[1] && p.z === v[2]);
                    if (same >= 0) return [vertices[same]!.x, vertices[same]!.y, vertices[same]!.z];
                    const flat = before.findIndex((p) => p.x === v[0] && p.z === v[2]);
                    if (flat >= 0)
                        return [vertices[flat]!.x, vertices[flat]!.y + (v[1]! - before[flat]!.y), vertices[flat]!.z];
                    return v;
                });
                placeCollision(o, IDENTITY);
                lightCollision(o, light);
                objects.push(o);
            }
        }
        rail.forEach((pt, i) => {
            if (!pt.post || !postSource) return;
            const height = pt.pos.y - ground(pt.pos.x, pt.pos.z, pt.pos.y - 1);
            if (height < POST_WIDTH) return;
            const vertices = sectorVertices(postSource.sector);
            const high = Math.max(...vertices.map((v) => v.y));
            const next = rail[i + 1];
            const previous = rail[i - 1];
            let width = POST_WIDTH;
            if (next && previous) {
                const s = {
                    x: (previous.pos.x - pt.pos.x + pt.pos.x - next.pos.x) / 2,
                    y: (previous.pos.y - pt.pos.y + pt.pos.y - next.pos.y) / 2,
                    z: (previous.pos.z - pt.pos.z + pt.pos.z - next.pos.z) / 2,
                };
                const len = Math.hypot(s.x, s.y, s.z) || 1;
                width = Math.sqrt(1 - (s.y / len) ** 2) * POST_WIDTH;
            }
            const drop = width + high;
            const moved = vertices.map((v) => ({ x: v.x + pt.pos.x, y: v.y + pt.pos.y - drop, z: v.z + pt.pos.z }));
            const foot = height - drop - high;
            for (const k of POST_FOOT) if (moved[k]) moved[k] = { ...moved[k]!, y: moved[k]!.y - foot };
            if (next) {
                let dx = pt.pos.x - next.pos.x;
                let dz = pt.pos.z - next.pos.z;
                const len = Math.hypot(dx, dz);
                if (len > 0) [dx, dz] = [dx / len, dz / len];
                for (let k = 0; k < moved.length; k++) {
                    const rx = moved[k]!.x - pt.pos.x;
                    const rz = moved[k]!.z - pt.pos.z;
                    moved[k] = { x: dx * rx - dz * rz + pt.pos.x, y: moved[k]!.y, z: dz * rx + dx * rz + pt.pos.z };
                }
            }
            const sector = cloneSector(postSource.sector, name(`${level}_CreatedPost${r}_${i}`));
            setSectorVertices(sector, moved);
            lightSector(sector, light);
            sectors.push(sector);
        });
    });

    // the shell outside the park (update_bounds: the sectors touching the build area hidden)
    if (shell) {
        const a = park.map.area;
        const lo = { x: (a.x - CENTRE) * CELL + SHELL_MARGIN, z: (a.z - CENTRE) * CELL + SHELL_MARGIN };
        const hi = {
            x: (a.x + a.w - 1 - CENTRE) * CELL + SHELL_MARGIN,
            z: (a.z + a.l - 1 - CENTRE) * CELL + SHELL_MARGIN,
        };
        const hidden = new Set<number>();
        for (const s of shell.scene.sectors) {
            const [x0, , z0, x1, , z1] = s.bbox as [number, number, number, number, number, number];
            if (!(lo.x > x1) && !(x0 > hi.x) && !(lo.z > z1) && !(z0 > hi.z)) hidden.add(s.checksum);
            else sectors.push(s);
        }
        for (const o of shell.col.objects) if (!hidden.has(o.checksum)) objects.push(o);
        for (const [k, v] of shell.names) if (!names.has(k)) names.set(k, v);
        for (const n of shell.nodes) if (!hidden.has(nameOf(n.get("Name")))) nodes.push(n);
    }

    // the restarts: the placed ones, then the generator's automatic ones round the middle of the park
    const restarts = placing.restarts.filter(
        (r, i, all) => all.filter((o, j) => j < i && o.type === r.type).length < (SLOTS[r.type] ?? 0),
    );
    const area = park.map.area;
    const mid = { x: area.x + (area.w >> 1), z: area.z + (area.l >> 1) };
    for (let i = 0; i < 18; i++) {
        let { x, z } = mid;
        let type = PLAYER1;
        let want = 1;
        if (i === 1) [x, type] = [x + 1, PLAYER2];
        else if (i >= 2 && i <= 5) [x, z, type] = [x + [-2, 0, 2, 4][i - 2]!, z + 2, RED_FLAG + i - 2];
        else if (i >= 6 && i <= 11) [x, z, type, want] = [x + i - 9, z - 2, HORSE, 6];
        else if (i >= 12) [x, z, type, want] = [x + i - 15, z - 3, CROWN, 6];
        if (restarts.filter((r) => r.type === type).length >= want) continue;
        const px = (x - CENTRE) * CELL + CELL / 2;
        const pz = (z - CENTRE) * CELL + CELL / 2;
        const floor = x >= 0 && z >= 0 && x < FLOOR_SIZE && z < FLOOR_SIZE ? park.map.floor[x * FLOOR_SIZE + z]! : 0;
        const py = floor * STEP;
        const hit = groundAt(objects, px, pz, py + 10000, py - 1000);
        const y = hit === null ? py : i >= 2 && i <= 5 ? hit : hit + STEP;
        restarts.push({ type, at: { x: px, y, z: pz }, rot: 0, automatic: true });
    }
    let restartCount = 0;
    const restartAngles = (rot: number) => v3({ x: 0, y: (rot + 2) * QUARTER, z: 0 });
    const kinds: Record<number, string> = { 1: "Player1", 2: "Multiplayer", 3: "Horse", 4: "Crown" };
    const player1 = restarts.find((r) => r.type === PLAYER1);
    if (player1) {
        nodes.push(
            new Struct([
                [new Name(checksum("Pos")), v3(player1.at)],
                [new Name(checksum("Angles")), restartAngles(player1.rot)],
                [new Name(checksum("Name")), new Name(name("TRG_G_TrickAttack_RestartNode"))],
                [new Name(checksum("Class")), new Name(checksum("Restart"))],
                [new Name(checksum("Type")), new Name(checksum("Player"))],
                [new Name(checksum("RestartName")), "High Score"],
                flagEntry("CreatedAtStart"),
                [new Name(checksum("restart_types")), [new Name(checksum("Player1"))]],
            ]),
        );
    }
    const order = [PLAYER2, PLAYER1, HORSE, CROWN, RED_FLAG, RED_FLAG + 1, RED_FLAG + 2, RED_FLAG + 3];
    for (const type of order) {
        for (const r of restarts.filter((x) => x.type === type)) {
            const flag = type >= RED_FLAG;
            const copies = type === HORSE || type === PLAYER1 ? 2 : 1;
            for (let k = 0; k < copies; k++) {
                const kind = flag ? "CTF" : k === 1 || type === PLAYER2 ? "Multiplayer" : kinds[type]!;
                const colour = flag ? FLAG_COLOURS[type - RED_FLAG]! : "";
                const nodeName = flag
                    ? `TRG_CTF_Restart_${colour[0]!.toUpperCase()}${colour.slice(1)}`
                    : `TRG_Restart${String(++restartCount).padStart(2, "0")}`;
                const label =
                    k === 0
                        ? ((
                              { 1: "Player 1 Restart", 2: "Player 2 Restart", 3: "Horse Restart" } as Record<
                                  number,
                                  string
                              >
                          )[type] ?? (flag ? "Team: CTF" : "Multi Restart"))
                        : "Multi Restart";
                const entries: [Name | null, QbValue][] = [
                    [new Name(checksum("Pos")), v3({ ...r.at, y: r.at.y + RESTART_LIFT })],
                    [new Name(checksum("Class")), new Name(checksum(type === CROWN ? "GenericNode" : "Restart"))],
                    [new Name(checksum("Angles")), restartAngles(r.rot)],
                    [new Name(checksum("Name")), new Name(name(nodeName))],
                    [new Name(checksum("Type")), new Name(name(kind))],
                    flagEntry("CreatedAtStart"),
                ];
                if (type !== CROWN) {
                    entries.push([new Name(checksum("RestartName")), label]);
                    entries.push([new Name(checksum("restart_types")), [new Name(checksum(kind))]]);
                }
                nodes.push(new Struct(entries));
            }
            if (!flag) continue;
            const colour = FLAG_COLOURS[type - RED_FLAG]!;
            const flagNode = (nodeName: string, flagType: string, model: string, script: string | null): void => {
                const entries: [Name | null, QbValue][] = [
                    [new Name(checksum("Pos")), v3(r.at)],
                    [new Name(checksum("Angles")), restartAngles(r.rot)],
                    [new Name(checksum("Name")), new Name(name(nodeName))],
                    [new Name(checksum("Class")), new Name(checksum("GameObject"))],
                    [new Name(checksum("Type")), new Name(name(flagType))],
                    [new Name(checksum("model")), model],
                ];
                if (script) {
                    entries.push([new Name(checksum("TriggerScript")), new Name(name(script))]);
                    scripts.add(checksum(script));
                }
                entries.push(
                    [new Name(checksum("nodeIndex")), nodes.length],
                    [new Name(checksum("SuspendDistance")), 0],
                    [new Name(checksum("lod_dist1")), 800],
                    [new Name(checksum("lod_dist2")), 801],
                );
                nodes.push(new Struct(entries));
            };
            const model = `gameobjects\\flags\\flag_${colour}\\flag_${colour}.mdl`;
            const base = `gameobjects\\flags\\flag_${colour}_base\\flag_${colour}_base.mdl`;
            flagNode(`TRG_Flag_${colour}`, `Flag_${colour}`, model, `TRG_Flag_${colour}Script_Parked`);
            flagNode(`TRG_CTF_${colour}`, `Flag_${colour}`, model, `TRG_Flag_${colour}Script_Parked`);
            flagNode(`TRG_CTF_${colour}_Base`, `Flag_${colour}_Base`, base, null);
        }
    }

    const materials = new Map<number, Material>();
    for (const m of [...pieces.scene.materials, ...(shell?.scene.materials ?? [])])
        if (!materials.has(m.checksum)) materials.set(m.checksum, m);
    const textures = new Map<number, Texture>();
    for (const t of [...pieces.tex.textures, ...(shell?.tex.textures ?? [])])
        if (!textures.has(t.checksum)) textures.set(t.checksum, t);
    const keptOut = [...warnings];
    const left: string[] = [];
    const counted = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
    if (park.map.gaps.length)
        keptOut.push(`gaps: ${park.map.gaps.length} (the park editor's own gap registry - FireCustomParkGap)`);
    if (park.map.gaps.length) left.push(counted(park.map.gaps.length, "gap"));
    const goals = park.goals?.find(([, v]) => v.t === "array");
    if (goals && goals[1].t === "array" && goals[1].v.length)
        keptOut.push(`goals: ${goals[1].v.length} (Create-a-Goal goals)`);
    if (goals && goals[1].t === "array" && goals[1].v.length) left.push(counted(goals[1].v.length, "goal"));
    return {
        scene: {
            ...pieces.scene,
            materials: [...materials.values()],
            sectors,
            hierarchyCount: 0,
            tail: Buffer.alloc(0),
        },
        col: { ...pieces.col, objects },
        tex: { version: pieces.tex.version, textures: [...textures.values()] },
        nodes,
        names,
        scripts: [...scripts],
        keptOut,
        left,
    };
}

// --- the scripts ---------------------------------------------------------------------------------------------------

// The scripts `wanted` names and every script they call, from the pieces' .qb files: [name, body] for putScripts, and
// the names their bodies use.
export function copyScripts(
    pieces: PieceSet,
    wanted: readonly number[],
): { scripts: [number, Buffer][]; missing: number[] } {
    const out = new Map<number, Buffer>();
    const missing: number[] = [];
    const queue = [...wanted];
    while (queue.length) {
        const name = queue.shift()!;
        if (out.has(name)) continue;
        const at = pieces.qbs.findIndex((q) => q.scripts.has(name));
        if (at < 0) {
            if (wanted.includes(name)) missing.push(name);
            continue;
        }
        const data = pieces.qbBytes[at]!;
        const span = scriptSpans(data).get(name);
        if (!span) continue;
        let body = data.subarray(span[0] + 6, span[1] - 1);
        if (body[0] === 0x01) body = body.subarray(1);
        out.set(name, Buffer.from(body));
        for (const [, t, payload] of tokens(body, true)) {
            if (t !== 0x16) continue;
            const called = payload.readUInt32LE(0);
            if (!out.has(called) && pieces.qbs.some((q) => q.scripts.has(called))) queue.push(called);
        }
    }
    return { scripts: [...out], missing };
}

// --- the theme -----------------------------------------------------------------------------------------------------

export interface Theme {
    structure: string;
    shell: string;
    sky: string;
    lighting: Record<string, number | Float>;
    light: Lighting;
}

export function readTheme(game: string, shellSize: number, levelsQb: QbFile, edPieces: QbFile): Theme {
    const structure = shellSize ? `Level_Sk5Ed${shellSize + 1}` : "Level_Sk5Ed";
    const own = globalOf(levelsQb, structure);
    if (!(own instanceof Struct)) exitWith(`${game}: no ${structure} in scripts\\game\\Levels.qb`);
    const globals = new Map<number, QbValue>(levelsQb.globals.map(([n, v]) => [n.value, v]));
    // (the structure with what it includes - Level_sk5ed_defaults - first)
    const entries: [Name | null, QbValue][] = [];
    for (const [k, v] of own.entries) {
        const included = k === null && v instanceof Name ? globals.get(v.value) : undefined;
        if (included instanceof Struct) entries.push(...included.entries);
        else entries.push([k, v]);
    }
    const lighting: Record<string, number | Float> = {};
    let sky = "";
    let shell = "";
    for (const [k, v] of entries) {
        if (!k) continue;
        const key = levelsQb.names.get(k.value) ?? "";
        if (key.toLowerCase() === "sky" && typeof v === "string") sky = v;
        if (key.toLowerCase() === "outer_shell" && typeof v === "string") shell = v;
        if (LIGHT_KEYS.test(key) && (typeof v === "number" || v instanceof Float)) lighting[key] = v;
    }
    const info = globalOf(edPieces, "Ed_Light_Info");
    const first = Array.isArray(info) && Array.isArray(info[0]) ? info[0][0] : undefined;
    if (!(first instanceof Struct)) exitWith(`${game}: no Ed_Light_Info in scripts\\game\\EdPieces2.qb`);
    const num = (v: QbValue | undefined): number => (typeof v === "number" ? v : v instanceof Float ? v.value : 0);
    const ambientRgb = vec(first.get("ambient_rgb")) ?? { x: 1, y: 1, z: 1 };
    const falloffRgb = vec(first.get("falloff_rgb")) ?? { x: 0, y: 0, z: 0 };
    const ambient = num(first.get("ambient_const"));
    const falloff = num(first.get("falloff_const"));
    const positions = first.get("pos");
    return {
        structure,
        shell,
        sky,
        lighting,
        light: {
            ambient: [ambientRgb.x * ambient, ambientRgb.y * ambient, ambientRgb.z * ambient],
            falloff: [falloffRgb.x * falloff, falloffRgb.y * falloff, falloffRgb.z * falloff],
            lights: (Array.isArray(positions) ? positions : [])
                .map(vec)
                .filter((p): p is V3 => p !== null)
                .map((p) => ({ x: p.x * CELL, z: p.z * CELL })),
        },
    };
}

// --- the whole import ----------------------------------------------------------------------------------------------

export interface Imported {
    level: string;
    load: string;
    title: string;
    folder: string;
    keptOut: string[];
    left: string[];
}

function qbOf(game: string, relative: string): QbFile {
    return new QbFile(needFile(game, relative, ["qb_scripts.prx"]), path.basename(relative), true);
}

// THUG2's struct-buffer short names (compress.qb WriteToBuffer_CompressionLookupTable_8).
export function shortNames(game: string): number[] {
    const list = globalOf(qbOf(game, "scripts\\game\\misc\\compress.qb"), "WriteToBuffer_CompressionLookupTable_8");
    return Array.isArray(list) ? list.map(nameOf) : [];
}

// A premade park's name (Data\CustomParks\custom<n>.prk): the game's premade_parks_info's for slot n
// (park_map.cpp transfer_park_file), else null.
export function premadeName(game: string, file: string): string | null {
    const slot = /^custom(\d+)\.prk$/i.exec(path.basename(file))?.[1];
    if (!slot || path.basename(path.dirname(file)).toLowerCase() !== "customparks") return null;
    const data = gameFile(game, "scripts\\game\\menu\\gamemenu_levelselect.qb", ["qb_scripts.prx"]);
    if (!data) return null;
    const info = globalOf(new QbFile(data, "gamemenu_levelselect.qb", true), "premade_parks_info");
    for (const s of Array.isArray(info) ? info : []) {
        if (s instanceof Struct && s.get("slot") === Number(slot) && typeof s.get("name") === "string")
            return s.get("name") as string;
    }
    return null;
}

export function importPark(file: string, game: string, thug2: string, title: string | null, ns: string): Imported {
    const park = readParkFile(fs.readFileSync(file), shortNames(game));
    const edPieces = qbOf(game, "scripts\\game\\EdPieces2.qb");
    const levelsQb = qbOf(game, "scripts\\game\\Levels.qb");
    const metapieces = globalOf(edPieces, "Ed_standard_metapieces");
    const saveMapValue = globalOf(edPieces, "Ed_Save_Map");
    if (!Array.isArray(metapieces) || !Array.isArray(saveMapValue))
        exitWith(`${game}: no park pieces in scripts\\game\\EdPieces2.qb`);
    const pieces = readPieceSet(game);
    const warnings: string[] = [];
    const metas = readMetas(metapieces, pieces, warnings);
    const theme = readTheme(game, park.map.shellSize, levelsQb, edPieces);
    const prefix = theme.shell.replace(/_shell$/i, "");
    const archives = {
        scn: `${prefix}_shellscn.prx`,
        col: `${prefix}_shellcol.prx`,
        scripts: `${prefix}_shell_scripts.prx`,
    };
    const shellFolder = findCaseless(game, "Data", "levels", theme.shell);
    const shell = readLevelFiles(game, shellFolder ? path.basename(shellFolder) : theme.shell, archives);
    const clean = cleanTitle(
        title ?? premadeName(game, file) ?? (park.map.name || path.basename(file).replace(/\.prk$/i, "")),
    );
    const { level, levelNum } = newLevelName(thug2, clean);
    const made = makePark(park, level, pieces, metas, saveMapValue.map(nameOf), theme.light, shell);
    made.keptOut.unshift(...warnings);

    const out = path.join(thug2, STAGING);
    prepareStaging(out, false);
    const levelDir = freshLevelFolder(out, level);
    writeLevel(levelDir, level, made.scene, made.tex, made.col);
    // the sky: the theme's, as the level's own
    const sky = `${level}_sky`;
    const skyFolder = findCaseless(game, "Data", "levels", theme.sky);
    const skyFiles = readLevelFiles(game, skyFolder ? path.basename(skyFolder) : theme.sky, archives);
    writeLevel(freshLevelFolder(out, sky), sky, skyFiles.scene, skyFiles.tex, null);
    // the .qb: the node array, LoadTerrain, then the scripts the nodes name
    const { scripts, missing } = copyScripts(pieces, made.scripts);
    for (const m of missing)
        made.keptOut.push(`script ${made.names.get(m) ?? m.toString(16)}: not in levels\\sk5ed's scripts`);
    const terrains = [...terrainNames(colTerrains(made.col)), ...nodeTerrains(made.nodes)];
    const text = `${level}_NodeArray = ${toNs(made.nodes, made.names)}\n${loadTerrainNs(new Set(terrains))}\n`;
    const qbFile = path.join(levelDir, `${level}.qb`);
    nsCompile(ns, text, qbFile);
    if (scripts.length) {
        const usedNames = new Map<number, string>();
        for (const [, body] of scripts) {
            for (const [, t, payload] of tokens(body, true)) {
                if (t !== 0x16) continue;
                const k = payload.readUInt32LE(0);
                const known = made.names.get(k);
                if (known) usedNames.set(k, known);
            }
        }
        for (const [k] of scripts) if (made.names.has(k)) usedNames.set(k, made.names.get(k)!);
        fs.writeFileSync(qbFile, putScripts(fs.readFileSync(qbFile), scripts, usedNames));
    }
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
        lighting: theme.lighting,
    };
    writeManifest(path.join(out, MANIFEST), { title: SECTION_TITLE, levels: [entry] });
    return { level, load: `Load_${level}`, title: clean, folder: levelDir, keptOut: made.keptOut, left: made.left };
}

const USAGE = "usage: park_import.ts <park file> --game <THUG2> [--thug2 <THUG2 folder>] [--title <title>] [--ns <ns>]";

function main(): number {
    const { values, positionals } = parseCli(USAGE, {
        allowPositionals: true,
        options: {
            game: { type: "string" },
            thug2: { type: "string" },
            title: { type: "string" },
            ns: { type: "string" },
        },
    });
    const file = positionals[0];
    if (!file || !values.game) exitWith(USAGE);
    const ns = findNs(values.ns);
    if (ns === null) exitWith(nsMissing(values.ns));
    const made = importPark(file, values.game, values.thug2 ?? values.game, values.title ?? null, ns);
    for (const line of made.keptOut) print(`kept-out\t${line}`);
    if (made.left.length) print(`left\t${made.left.join(", ")}`);
    print(["made", made.load, made.level, made.title].join("\t"));
    return 0;
}

if (isMain(import.meta.url)) await runMain(() => main());
