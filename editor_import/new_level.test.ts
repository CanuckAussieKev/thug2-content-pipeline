import assert from "node:assert/strict";
import { test } from "node:test";
import { readTex, writeTex } from "thug2-level-converter-core/level_port/tex.ts";
import { readCol, writeCol } from "thug2-level-converter-core/level_port/thug2_col.ts";
import { readScene, writeScene } from "thug2-level-converter-core/level_port/thug2_scene.ts";
import {
    cleanTitle,
    GROUND_SIZE,
    GROUND_TILES,
    groundGrid,
    groundScene,
    levelName,
    levelNs,
    MOST_NAME,
    skyScene,
    stripOf,
    upward,
} from "./new_level.ts";

test("a new level's name: ed_ and its title, numbered when taken, never too long", () => {
    assert.equal(levelName("My Park!", new Set()), "ed_my_park");
    assert.equal(levelName("My Park", new Set(["ed_my_park"])), "ed_my_park_2");
    assert.equal(levelName("My Park", new Set(["ed_my_park", "ed_my_park_2"])), "ed_my_park_3");
    assert.equal(levelName("???", new Set()), "ed_level");
    const long = levelName("A very long title for a park somewhere", new Set());
    assert.ok(long.length + 3 <= MOST_NAME, long);
    assert.equal(cleanTitle("  my\tpark <3 "), "my park 3");
    assert.equal(cleanTitle(""), "New Level");
});

test("one strip of triangles keeps every triangle's winding", () => {
    const triangles: [number, number, number][] = [
        [0, 1, 2],
        [2, 1, 3],
        [4, 5, 6],
    ];
    const strip = stripOf(triangles);
    // (a strip's triangle k is (s[k], s[k+1], s[k+2]), the odd ones read reversed; degenerate ones skipped)
    const drawn: [number, number, number][] = [];
    for (let k = 0; k + 2 < strip.length; k++) {
        const [a, b, c] = [strip[k]!, strip[k + 1]!, strip[k + 2]!];
        if (a === b || b === c || a === c) continue;
        drawn.push(k % 2 === 0 ? [a, b, c] : [b, a, c]);
    }
    const turn = ([a, b, c]: readonly number[]): string => {
        const i = [a, b, c].indexOf(Math.min(a!, b!, c!));
        return [0, 1, 2].map((n) => [a, b, c][(i + n) % 3]).join(",");
    };
    assert.deepEqual(drawn.map(turn), triangles.map(turn));
});

test("the ground faces up, its files read back, its collision covers it", () => {
    const { points, triangles } = groundGrid(GROUND_SIZE, GROUND_TILES);
    assert.equal(triangles.length, GROUND_TILES * GROUND_TILES * 2);
    assert.ok(triangles.every((t) => upward(points, t)));
    const ground = groundScene("ed_test");
    const scene = readScene(writeScene(ground.scene));
    assert.equal(scene.sectors.length, 1);
    assert.equal(scene.sectors[0]!.meshes[0]!.vertexCount, (GROUND_TILES + 1) ** 2);
    const col = readCol(writeCol(ground.col));
    assert.equal(col.objects[0]!.faces.length, triangles.length);
    assert.equal(col.objects[0]!.checksum, scene.sectors[0]!.checksum);
    const tex = readTex(writeTex(ground.textures));
    assert.equal(tex.textures[0]!.checksum, scene.materials[0]!.passes[0]!.texture);
});

test("the sky dome reads back; the level's script has its restarts and ground node", () => {
    const sky = skyScene("ed_test_sky");
    assert.equal(readScene(writeScene(sky.scene)).sectors.length, 1);
    const ns = levelNs("ed_test");
    for (const want of [
        "ed_test_NodeArray",
        "Type=Player1",
        "Type=Player2",
        "Type=MultiPlayer",
        "Name=ed_test_ground",
        "script LoadTerrain",
    ]) {
        assert.ok(ns.includes(want), want);
    }
});
