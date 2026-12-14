// NOT ORIGINAL - (round T4SKIN) tests of a re-skinned vertex's weights as THUG2 reads them.

import assert from "node:assert/strict";
import { test } from "node:test";
import { packWeights } from "thug2-level-converter-core/level_port/thug2_scene.ts";
import { atQ, engineWeights, type Rebind } from "./rebind.ts";

// The packed fields as the engine reads them (MeshRef::set_up_skinning: signed 11 / 11 / 10 bits).
const engineRead = (weights: readonly number[]): number[] => {
    const p = packWeights(weights);
    const s11 = (b: number): number => (b & 0x400 ? (b & 0x7ff) - 0x800 : b & 0x7ff);
    const z = p >>> 22;
    return [s11(p) / 1023, s11(p >>> 11) / 1023, (z & 0x200 ? z - 0x400 : z) / 511];
};
const sum = (w: readonly number[]): number => w.reduce((a, b) => a + b, 0);

test("two source weights merged past 1 read as 1, not -1", () => {
    const { bones, weights } = engineWeights([[1, 512 / 1023 + 512 / 1023]]);
    assert.deepEqual(bones, [1, 1, 1, 1]);
    assert.deepEqual(engineRead(weights), [1, 0, 0]);
});

test("a weight total under 1 is scaled to 1", () => {
    const read = engineRead(
        engineWeights([
            [3, 0.5],
            [4, 0.3],
        ]).weights,
    );
    assert.ok(read.every((w) => w >= 0));
    assert.ok(Math.abs(sum(read) - 1) < 1 / 1000, `${read}`);
});

test("four bones: the three heaviest kept in order, summing to 1", () => {
    const { bones, weights } = engineWeights([
        [5, 0.4],
        [6, 0.05],
        [7, 0.3],
        [8, 0.25],
    ]);
    assert.deepEqual(bones, [5, 7, 8, 5]);
    const read = engineRead(weights);
    assert.ok(read.every((w) => w >= 0));
    assert.ok(Math.abs(sum(read) - 1) < 1 / 1000, `${read}`);
});

test("every split of three weights reads non-negative and sums to 1", () => {
    for (let a = 1; a < 20; a++)
        for (let b = 1; a + b < 20; b++) {
            const read = engineRead(
                engineWeights([
                    [0, a],
                    [1, b],
                    [2, 20 - a - b],
                ]).weights,
            );
            assert.ok(read.every((w) => w >= 0) && Math.abs(sum(read) - 1) < 1 / 1000, `${a} ${b}: ${read}`);
        }
});

// (round T3CAS7) A chest bone whose joint moved up 3.6 and a neck whose joint moved down 1.5 (THPS3's onto THUG2's): a
// chest vertex beside the neck moves as the neck joint did, not 5 units over the neck's own vertices.
test("atQ: a vertex moves as the joints near it moved", () => {
    const r = {
        targetOf: [0, 1],
        measuredFrom: [0, 1],
        near: [[0, 1], [1]],
        moved: [
            [0, 3.6, 0],
            [0, -1.5, 0],
        ],
        bind: {
            p: [
                [0, 49.6, 0],
                [0, 61.7, 0],
            ],
            q: [],
        },
    } as unknown as Rebind;
    const nearNeck = atQ(r, 0, [0, 61.2, 0]);
    assert.ok(Math.abs(nearNeck[1] - (61.2 - 1.5)) < 0.1, `${nearNeck[1]}`);
    const atChest = atQ(r, 0, [0, 49.6, 0]);
    assert.ok(Math.abs(atChest[1] - (49.6 + 3.6)) < 1e-3);
    const neck = atQ(r, 1, [0, 62, 0]);
    assert.equal(neck[1], 62 - 1.5);
});
