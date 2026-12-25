import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { writeStruct } from "thug2-level-converter-core/level_port/save_buffer.ts";
import type { ColObject } from "thug2-level-converter-core/level_port/thug2_col.ts";
import type { Sector } from "thug2-level-converter-core/level_port/thug2_scene.ts";
import { CREATED_RAILS, FLOOR_SIZE, MAP_BYTES, MAP_VERSION, PARK_EDITOR_MAP, readParkFile } from "./park_file.ts";
import { CELL, groundAt, type Lighting, lightColour, type PieceSet, placePark, readMetas } from "./park_import.ts";

// A park map's bytes: the header, the floor, the pieces ([index, x, y, z, rot]).
function mapOf(
    area: [number, number, number, number],
    pieces: number[][],
    floor: (x: number, z: number) => number = () => 0,
): Buffer {
    const b = Buffer.alloc(MAP_BYTES);
    b.writeUInt16LE(MAP_VERSION, 6);
    b.set(area, 0x0c);
    b.writeUInt16LE(pieces.length, 0x10);
    b.write("Test Park", 0x1c, "latin1");
    for (let x = 0; x < FLOOR_SIZE; x++)
        for (let z = 0; z < FLOOR_SIZE; z++) b.writeInt8(floor(x, z), 0x5c + x * FLOOR_SIZE + z);
    let at = 0x5c + FLOOR_SIZE * FLOOR_SIZE;
    for (const [index, x, y, z, rot] of pieces as [number, number, number, number, number][]) {
        b.writeUInt32LE((index | (x << 10) | (z << 18)) >>> 0, at);
        b.writeUInt32LE((((y + 16) << 2) | rot) >>> 0, at + 4);
        at += 8;
    }
    return b;
}

function words(b: Buffer): { t: "int"; v: number }[] {
    const out: { t: "int"; v: number }[] = [];
    for (let i = 0; i < b.length; i += 4) out.push({ t: "int", v: b.readInt32LE(i) });
    return out;
}

test("a park file: the map's pieces, area and floor, its created rails; raw or behind a save's header", () => {
    const map = mapOf([10, 12, 20, 18], [[3, 11, 2, 13, 1]], (x, z) => (x === 11 && z === 13 ? -2 : 0));
    const rails = {
        t: "array" as const,
        kind: 10,
        v: [
            {
                t: "struct" as const,
                v: [
                    [
                        checksum("Points"),
                        {
                            t: "array" as const,
                            kind: 10,
                            v: [
                                {
                                    t: "struct" as const,
                                    v: [[checksum("Pos"), { t: "vector" as const, v: [1, 2, 3] }]],
                                },
                                {
                                    t: "struct" as const,
                                    v: [
                                        [checksum("Pos"), { t: "vector" as const, v: [4, 5, 6] }],
                                        [0, { t: "name" as const, v: checksum("HasPost") }],
                                    ],
                                },
                            ],
                        },
                    ],
                ],
            },
        ],
    };
    // (ints in an array take 4 bytes each, as Park_editor_map's)
    const raw = Buffer.from(
        writeStruct([
            [PARK_EDITOR_MAP, { t: "array", kind: 1, v: words(map) }],
            [CREATED_RAILS, rails as never],
        ]),
    );
    const park = readParkFile(raw, []);
    assert.equal(park.saved, false);
    assert.deepEqual(park.map.area, { x: 10, z: 12, w: 20, l: 18 });
    assert.equal(park.map.name, "Test Park");
    assert.deepEqual(park.map.pieces, [{ index: 3, x: 11, y: 2, z: 13, rot: 1 }]);
    assert.equal(park.map.floor[11 * FLOOR_SIZE + 13], -2);
    assert.deepEqual(park.rails, [
        [
            { pos: { x: 1, y: 2, z: 3 }, post: false },
            { pos: { x: 4, y: 5, z: 6 }, post: true },
        ],
    ]);
    // a saved park: a 0x14-byte header (sizes of the summary and the contents at 8 and 12), the summary, the park
    const summary = Buffer.from(writeStruct([[checksum("Filename"), { t: "string", v: "aa" }]]));
    const header = Buffer.alloc(0x14);
    header.writeUInt32LE(summary.length, 8);
    header.writeUInt32LE(raw.length, 12);
    header.writeUInt32LE(6, 16);
    const saved = readParkFile(Buffer.concat([header, summary, raw]), []);
    assert.equal(saved.saved, true);
    assert.deepEqual(saved.map.pieces, park.map.pieces);
});

test("a park's lights: ambient times the colour plus the lights' falloff, clamped", () => {
    const light: Lighting = { ambient: [0.5, 0.5, 0.5], falloff: [0, 0, 0], lights: [] };
    assert.deepEqual(lightColour(light, 0, 0, [200, 100, 0]), [100, 50, 0]);
    const lit: Lighting = { ambient: [1, 1, 1], falloff: [160000, 0, 0], lights: [{ x: 0, z: 0 }] };
    // (at the light: 255 * 160000 / 160000 more red)
    assert.deepEqual(lightColour(lit, 0, 0, [0, 10, 10]), [255, 10, 10]);
    assert.deepEqual(lightColour(lit, 0, 0, [100, 10, 10]), [255, 10, 10]);
});

// A one-cell square piece at the origin, as levels\sk5ed keeps its pieces.
function square(name: string): { sector: Sector; col: ColObject } {
    const data = Buffer.alloc(4 * 24);
    const corners = [
        [-60, 0, -60],
        [60, 0, -60],
        [-60, 0, 60],
        [60, 0, 60],
    ];
    corners.forEach(([x, y, z], i) => {
        data.writeFloatLE(x!, i * 24);
        data.writeFloatLE(y!, i * 24 + 4);
        data.writeFloatLE(z!, i * 24 + 8);
        data.writeUInt32LE(0xff808080, i * 24 + 12);
    });
    const k = checksum(name);
    const sector: Sector = {
        checksum: k,
        bone: 0,
        flags: 0,
        bbox: [-60, 0, -60, 60, 0, 60],
        sphere: [0, 0, 0, 85],
        meshes: [
            {
                sphere: [0, 0, 0, 85],
                bbox: [-60, 0, -60, 60, 0, 60],
                flags: 0,
                material: 1,
                lods: [],
                strips: [[0, 1, 2, 3]],
                stride: 24,
                vertexCount: 4,
                buffers: [[0, data]],
                vertexShader: [0x142, 0],
                offsets: [0, 0, 0],
                hasWibble: 0,
                indexSets: 0,
                pixelShader: 0,
            },
        ],
    };
    const col = {
        checksum: k,
        flags: 0,
        smallFaces: 0,
        fixedVerts: 0,
        bbox: [-60, 0, -60, 1, 60, 0, 60, 1],
        verts: corners.map((c) => [...c]),
        intensities: Buffer.from([128, 128, 128, 128]),
        faces: [
            [0, 0, 0, 2, 1],
            [0, 0, 1, 2, 3],
        ],
        reach: Buffer.alloc(0),
        bsp: { leaf: true, faces: [] },
    } as unknown as ColObject;
    return { sector, col };
}

function pieceSet(names: string[]): PieceSet {
    const sources = new Map();
    for (const n of names) {
        const { sector, col } = square(n);
        sources.set(sector.checksum, {
            name: sector.checksum,
            sector,
            col,
            extent: { x: CELL, y: 0, z: CELL },
            gameObject: false,
            absentInNet: false,
            triggerScript: 0,
            rails: [],
        });
    }
    return { sources, names: new Map(names.map((n) => [checksum(n), n])) } as unknown as PieceSet;
}

test("a placed piece goes where the park generator puts it: its cell's middle, turned, the floor and fence round it", () => {
    const pieces = pieceSet(["Box", "Sk3Ed_F_10x10", "Sk4Ed_Fence_20x20"]);
    const single = (piece: string, extra: [Name | null, QbValue][] = []): Struct =>
        new Struct([[new Name(checksum("single")), new Name(checksum(piece))], ...extra]);
    const metas = readMetas(
        [
            single("Box"),
            single("Sk3Ed_F_10x10", [
                [new Name(checksum("name")), new Name(checksum("riser_floor"))],
                [null, new Name(checksum("is_riser"))],
            ]),
            single("Sk4Ed_Fence_20x20"),
        ],
        pieces,
        [],
    );
    const map = mapOf([10, 10, 2, 2], [[0, 10, 1, 11, 1]]);
    const park = readParkFile(
        Buffer.from(writeStruct([[PARK_EDITOR_MAP, { t: "array", kind: 1, v: words(map) }]])),
        [],
    );
    const warnings: string[] = [];
    const placing = placePark(park, metas, [checksum("Box")], pieces, warnings);
    const box = placing.pieces.filter((p) => p.source.name === checksum("Box"));
    assert.equal(box.length, 1);
    // ((cell + w / 2) * 120 - 58 * 60, y * 48)
    assert.deepEqual(box[0]!.at, { x: (10 + 0.5) * CELL - 3480, y: 48, z: (11 + 0.5) * CELL - 3480 });
    assert.equal(box[0]!.rot, 1);
    // the floor: the 2 x 2 area and the ring round it (4 x 4) - a floor piece a cell, one step down, built shell
    const floor = placing.pieces.filter((p) => p.source.name === checksum("Sk3Ed_F_10x10"));
    assert.equal(floor.length, 4);
    assert.ok(floor.every((p) => p.builtShell && p.at.y === -48));
    // the fence: every 2 cells along each side
    assert.equal(placing.pieces.filter((p) => p.source.name === checksum("Sk4Ed_Fence_20x20")).length, 4);
    // (the area's other risers aren't in this piece set)
    assert.ok(
        warnings.every((w) => /riser|metapiece/.test(w)),
        warnings.join("\n"),
    );
});

test("the ground under a point: the highest face between the heights", () => {
    const { col } = square("Ground");
    assert.equal(groundAt([col], 10, -20, 100, -100), 0);
    assert.equal(groundAt([col], 100, 0, 100, -100), null);
    assert.equal(groundAt([col], 0, 0, -1, -100), null);
});
