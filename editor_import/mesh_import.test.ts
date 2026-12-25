import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { encodePng } from "thug2-level-converter-core/lib/frame_diff.ts";
import { readModel } from "./mesh_formats.ts";
import { decodePicture, textureOf } from "./mesh_images.ts";
import { buildModel, INCHES_PER_METRE, splitParts, terrainOf } from "./mesh_import.ts";

// 16 x 16, its left half (220, 30, 30) and its right half (30, 30, 220) - a baseline JPEG with 4:2:0 colour (saved by
// .NET's encoder).
const JPEG = Buffer.from(
    "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDxKvIa9eryGv1TwM/5mX/cL/3KftfjJ/zL/wDuL/7jP//Z",
    "base64",
);

const pixel = (p: { width: number; rgba: Uint8Array }, x: number, y: number): number[] =>
    Array.from(p.rgba.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4));

test("the pictures: PNG and a baseline JPEG read into RGBA", () => {
    const rgb = new Uint8Array(4 * 2 * 3);
    rgb.set([255, 0, 0], 0);
    rgb.set([0, 0, 255], 3 * 3);
    const png = decodePicture(encodePng({ width: 4, height: 2, rgb }), "a.png");
    assert.deepEqual([png.width, png.height], [4, 2]);
    assert.deepEqual(pixel(png, 0, 0), [255, 0, 0, 255]);
    assert.deepEqual(pixel(png, 3, 0), [0, 0, 255, 255]);
    const jpeg = decodePicture(JPEG, "two.jpg");
    assert.deepEqual([jpeg.width, jpeg.height], [16, 16]);
    const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]!) <= 12);
    assert.ok(near(pixel(jpeg, 2, 2), [220, 30, 30, 255]), String(pixel(jpeg, 2, 2)));
    assert.ok(near(pixel(jpeg, 13, 13), [30, 30, 220, 255]), String(pixel(jpeg, 13, 13)));
    assert.throws(() => decodePicture(Buffer.from("nothing"), "x.gif"), /not a PNG/);
});

test("a texture: powers of two, BGRA, its mips until a side is 4", () => {
    const t = textureOf("t", { width: 20, height: 9, rgba: new Uint8Array(20 * 9 * 4).fill(200) });
    assert.deepEqual([t.width, t.height], [16, 8]);
    assert.deepEqual(
        t.levels.map((l) => l.length / 4),
        [128, 32],
    );
});

test("a material's terrain: a word of its name, else a terrain that word begins, else concrete; nocollide none", () => {
    assert.equal(terrainOf("Wood_Planks"), "WOOD");
    assert.equal(terrainOf("terrain_grass_01"), "GRASS");
    assert.equal(terrainOf("Metal"), "METALSMOOTH");
    assert.equal(terrainOf("Material.001"), "CONCSMOOTH");
    assert.equal(terrainOf("glass nocollide"), null);
});

test("a mesh past 65535 vertices is split, each part its own vertices, every triangle kept", () => {
    const n = 10;
    const part = {
        positions: Array.from({ length: n }, (_, i) => [i, 0, 0]),
        bgra: Array.from({ length: n }, () => [128, 128, 128, 128]),
        uvs: Array.from({ length: n }, () => [0, 0]),
        triangles: [0, 1, 2, 2, 3, 4, 5, 6, 7, 7, 8, 9],
    };
    const parts = splitParts(part, 4);
    assert.ok(parts.every((p) => p.positions.length <= 4));
    assert.equal(
        parts.reduce((k, p) => k + p.triangles.length, 0),
        part.triangles.length,
    );
    const xs = parts.flatMap((p) => p.triangles.map((i) => p.positions[i]![0]));
    assert.deepEqual(xs, part.triangles);
});

test("an OBJ and a glTF of the same box come out the same: pieces, inches, z the game's way, fronts kept", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mesh-import-"));
    try {
        // a 2 m cube's top (y = 1) and its front (z = 1), anticlockwise from outside
        const v = [
            [0, 1, 0],
            [0, 1, 1],
            [1, 1, 1],
            [1, 1, 0],
            [0, 0, 1],
            [1, 0, 1],
        ];
        fs.writeFileSync(
            path.join(dir, "box.obj"),
            `o Top\nusemtl Wood\n${v.map((p) => `v ${p.join(" ")}`).join("\n")}\nf 1 2 3 4\no Front\nf 5 6 3 2\n`,
        );
        const positions = Buffer.from(new Float32Array(v.flat()).buffer);
        const indices = Buffer.from(new Uint16Array([0, 1, 2, 0, 2, 3, 4, 5, 2, 4, 2, 1]).buffer);
        const bin = Buffer.concat([positions, indices]);
        fs.writeFileSync(
            path.join(dir, "box.gltf"),
            JSON.stringify({
                asset: { version: "2.0" },
                scenes: [{ nodes: [0] }],
                nodes: [{ name: "Top", mesh: 0 }],
                meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
                materials: [{ name: "Wood" }],
                buffers: [
                    { byteLength: bin.length, uri: `data:application/octet-stream;base64,${bin.toString("base64")}` },
                ],
                bufferViews: [
                    { buffer: 0, byteOffset: 0, byteLength: positions.length },
                    { buffer: 0, byteOffset: positions.length, byteLength: indices.length },
                ],
                accessors: [
                    { bufferView: 0, componentType: 5126, count: 6, type: "VEC3" },
                    { bufferView: 1, componentType: 5123, count: 12, type: "SCALAR" },
                ],
            }),
        );
        for (const file of ["box.obj", "box.gltf"]) {
            const warnings: string[] = [];
            const built = buildModel(readModel(path.join(dir, file)), "md_box", INCHES_PER_METRE, warnings);
            assert.deepEqual(warnings, []);
            const top = built.col.objects[0]!;
            // (1 m: 39.37 inches; z the other way round)
            assert.ok(Math.abs(top.bbox[5]! - INCHES_PER_METRE) < 1e-3, file);
            assert.ok(top.bbox[2]! < -INCHES_PER_METRE + 1e-3 && top.bbox[6]! <= 1e-3, file);
            // the top's faces face up (cross(b - a, c - a) up, as THUG2's floors - new_level.ts upward), the terrain the
            // material's
            const ups = top.faces.map(([, , a, b, c]) => {
                const [p, q, r] = [top.verts[a]!, top.verts[b]!, top.verts[c]!];
                const u = [q[0]! - p[0]!, q[2]! - p[2]!];
                const w = [r[0]! - p[0]!, r[2]! - p[2]!];
                return u[1]! * w[0]! - u[0]! * w[1]!;
            });
            assert.equal(ups.filter((y) => y > 0).length, 2, file);
            assert.equal(top.faces[0]![1], built.col.objects[0]!.faces[0]![1]);
        }
        const obj = buildModel(readModel(path.join(dir, "box.obj")), "md_box", INCHES_PER_METRE, []);
        assert.deepEqual(obj.pieces, ["md_box_top", "md_box_front"]);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
