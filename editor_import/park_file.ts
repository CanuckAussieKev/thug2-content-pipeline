// NOT ORIGINAL - a THUG2 Create-A-Park file read: the premade parks (Data\CustomParks\custom<n>.prk) and the player's
// saved parks (<name>.PRK in the game's save folder). Read from the game's own code and data, as the decomp has them
// (src/formats/park_map_format.h, src/game/park_editing/park_map.cpp, rail_editor_script.cpp, save_cards/save_types.h).
//
// A park is one script structure in the struct-buffer format (core level_port/save_buffer.ts; its short names THUG2's
// compress.qb WriteToBuffer_CompressionLookupTable_8):
//   Park_editor_map    the park map: an integer array of 3750 words, the map's 0x3A98 bytes little-endian
//   Park_editor_goals  the park's Create-a-Goal goals (a structure)
//   CreatedRails       the rail editor's rails: [{ Points=[{ Pos=(x, y, z) [HasPost] } ...] } ...]
//   MaxPlayers         the players it was saved for
// A saved park has the save header first (0x14 bytes: CRC, the summary's CRC, the summary's size, the contents' size,
// the version), then the summary structure, then the park's.
//
// The map (park_map_format.h): +0x00 CRC, +0x04 bytes used (u16), +0x06 version (u16, 20004 now), +0x08 the shell size
// (u16: the theme), +0x0C the build area x, z, width, length (u8 each), +0x10 metapieces (u16), +0x12 gaps (u16),
// +0x14 max players (u8), +0x18 the theme (u32), +0x1C the name (0x40 bytes), +0x5C the floor heights (i8, 58 x 58, the
// cell x * 58 + z), then the metapieces (8 bytes: u32 z << 18 | x << 10 | the name's index in Ed_Save_Map; u32
// ((y + 16) & 0x1F) << 2 | quarter turns) and the gaps (0x30 bytes, 0x2C in older parks).

import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import {
    getInt,
    getStruct,
    readStruct,
    type SaveStruct,
    type SaveValue,
} from "thug2-level-converter-core/level_port/save_buffer.ts";

export const MAP_BYTES = 0x3a98;
export const MAP_WORDS = MAP_BYTES / 4;
export const MAP_VERSION = 20004;
export const FLOOR_SIZE = 58;
const HEADER_SIZE = 0x5c;
const RECORDS_START = HEADER_SIZE + FLOOR_SIZE * FLOOR_SIZE;
const PIECE_SIZE = 8;
const GAP_SIZE = 0x30;
const OLD_GAP_SIZE = 0x2c;
const NAME_BYTES = 0x40;
const GAP_TEXT_BYTES = 0x20;
const FLOOR_DEPTH = 16; // (a piece's height is saved with this added)
const SAVE_HEADER = 0x14;

export const PARK_EDITOR_MAP = checksum("Park_editor_map");
export const PARK_EDITOR_GOALS = checksum("Park_editor_goals");
export const CREATED_RAILS = checksum("CreatedRails");
export const MAX_PLAYERS = checksum("MaxPlayers");
const POINTS = checksum("Points");
const POS = checksum("Pos");
const HAS_POST = checksum("HasPost");

export interface MapPiece {
    index: number; // the name's index in Ed_Save_Map
    x: number;
    z: number;
    y: number;
    rot: number;
}

export interface GapEnd {
    x: number;
    y: number;
    z: number;
    rot: number;
    left: number;
    right: number;
}

export interface MapGap {
    ends: [GapEnd, GapEnd];
    text: string;
    points: number;
    cancel: number;
}

export interface ParkMap {
    version: number;
    shellSize: number;
    area: { x: number; z: number; w: number; l: number };
    maxPlayers: number;
    theme: number;
    name: string;
    floor: Int8Array; // (x * 58 + z)
    pieces: MapPiece[];
    gaps: MapGap[];
}

export interface CreatedRailPoint {
    pos: { x: number; y: number; z: number };
    post: boolean;
}

export interface ParkFile {
    map: ParkMap;
    rails: CreatedRailPoint[][];
    goals: SaveStruct | undefined;
    maxPlayers: number | undefined;
    saved: boolean; // (a saved park: the save header was there)
}

export class ParkFileError extends Error {}

function latin1(bytes: Uint8Array): string {
    const end = bytes.indexOf(0);
    return Buffer.from(end < 0 ? bytes : bytes.subarray(0, end)).toString("latin1");
}

export function readParkMap(bytes: Uint8Array): ParkMap {
    if (bytes.length < RECORDS_START) throw new ParkFileError(`the park map is ${bytes.length} bytes - too short`);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const version = view.getUint16(6, true);
    const current = version === MAP_VERSION;
    const pieceCount = view.getUint16(0x10, true);
    const gapCount = view.getUint16(0x12, true);
    const pieces: MapPiece[] = [];
    let at = RECORDS_START;
    // (no further than the map's end - park_map.cpp read_compressed_map)
    for (let i = 0; i < pieceCount && at + PIECE_SIZE <= bytes.length; i++, at += PIECE_SIZE) {
        const where = view.getUint32(at, true);
        const how = view.getUint32(at + 4, true);
        pieces.push({
            index: where & 0x3ff,
            x: (where >>> 10) & 0xff,
            z: (where >>> 18) & 0xff,
            y: ((how >>> 2) & 0x1f) - FLOOR_DEPTH,
            rot: how & 3,
        });
    }
    const gapSize = current ? GAP_SIZE : OLD_GAP_SIZE;
    const gaps: MapGap[] = [];
    for (let i = 0; i < gapCount && at + gapSize <= bytes.length; i++, at += gapSize) {
        const g = bytes.subarray(at, at + gapSize);
        const end = (k: number): GapEnd => ({
            x: g[k]!,
            y: ((g[2 + k]! - 8) << 24) >> 24,
            z: g[4 + k]!,
            rot: (g[8]! >> (k * 4)) & 0xf,
            left: g[6 + k]! >> 4,
            right: g[6 + k]! & 0xf,
        });
        gaps.push({
            ends: [end(0), end(1)],
            text: latin1(g.subarray(0x0a, 0x0a + GAP_TEXT_BYTES)),
            points: view.getUint16(at + 0x0a + GAP_TEXT_BYTES, true),
            cancel: current ? view.getUint32(at + 0x0a + GAP_TEXT_BYTES + 2, true) : 0,
        });
    }
    return {
        version,
        shellSize: view.getUint16(8, true),
        area: { x: bytes[0x0c]!, z: bytes[0x0d]!, w: bytes[0x0e]!, l: bytes[0x0f]! },
        maxPlayers: bytes[0x14]!,
        theme: view.getUint32(0x18, true),
        name: latin1(bytes.subarray(0x1c, 0x1c + NAME_BYTES)),
        floor: Int8Array.from(bytes.subarray(HEADER_SIZE, RECORDS_START), (b) => (b << 24) >> 24),
        pieces,
        gaps,
    };
}

// The map's bytes from Park_editor_map's words (little-endian; a short array's rest zeroed).
export function mapBytes(words: readonly number[]): Buffer {
    const out = Buffer.alloc(MAP_BYTES);
    for (let i = 0; i < Math.min(words.length, MAP_WORDS); i++) out.writeUInt32LE(words[i]! >>> 0, i * 4);
    return out;
}

function vectorOf(v: SaveValue | undefined): { x: number; y: number; z: number } | null {
    return v?.t === "vector" ? { x: v.v[0], y: v.v[1], z: v.v[2] } : null;
}

function createdRails(park: SaveStruct): CreatedRailPoint[][] {
    const rails = park.find(([k]) => k === CREATED_RAILS)?.[1];
    if (rails?.t !== "array") return [];
    const out: CreatedRailPoint[][] = [];
    for (const rail of rails.v) {
        if (rail.t !== "struct") continue;
        const points = rail.v.find(([k]) => k === POINTS)?.[1];
        if (points?.t !== "array") continue;
        const list: CreatedRailPoint[] = [];
        for (const p of points.v) {
            if (p.t !== "struct") continue;
            const pos = vectorOf(p.v.find(([k]) => k === POS)?.[1]);
            if (!pos) continue;
            list.push({ pos, post: p.v.some(([k, v]) => k === 0 && v.t === "name" && v.v === HAS_POST) });
        }
        out.push(list);
    }
    return out;
}

// Whether `bytes` start with a save's header: the contents' sizes inside the file and a structure where they say.
function saveHeader(bytes: Uint8Array): { summary: number; contents: number } | null {
    if (bytes.length < SAVE_HEADER) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const summary = view.getUint32(8, true);
    const contents = view.getUint32(12, true);
    if (SAVE_HEADER + summary + contents > bytes.length || contents === 0) return null;
    return { summary, contents };
}

export function readParkFile(bytes: Uint8Array, shortNames: readonly number[]): ParkFile {
    const tries: { park: Uint8Array; saved: boolean }[] = [];
    const header = saveHeader(bytes);
    if (header) {
        const from = SAVE_HEADER + header.summary;
        tries.push({ park: bytes.subarray(from, from + header.contents), saved: true });
    }
    tries.push({ park: bytes, saved: false });
    let last: unknown = null;
    for (const t of tries) {
        let park: SaveStruct;
        try {
            park = readStruct(t.park, shortNames);
        } catch (err) {
            last = err;
            continue;
        }
        const map = park.find(([k]) => k === PARK_EDITOR_MAP)?.[1];
        if (map?.t !== "array") continue;
        const words = map.v.map((w) => (w.t === "int" ? w.v : 0));
        return {
            map: readParkMap(mapBytes(words)),
            rails: createdRails(park),
            goals: getStruct(park, PARK_EDITOR_GOALS),
            maxPlayers: getInt(park, MAX_PLAYERS),
            saved: t.saved,
        };
    }
    throw new ParkFileError(`not a park file (no Park_editor_map)${last instanceof Error ? ` - ${last.message}` : ""}`);
}
