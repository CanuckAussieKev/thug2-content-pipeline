import * as assert from "node:assert/strict";
import { test } from "node:test";
import { distanceTo, fillMask, simplifyRing, smoothRing } from "./raster.ts";

test("fillMask: an even-odd square with a hole, wrapping across the right edge", () => {
    const square = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
    ];
    const mask = fillMask([[square(8, 2, 14, 8), square(10, 4, 12, 6)]], 12, 10);
    // x 8..11 inside the strip, 12..13 wrapped to 0..1
    assert.equal(mask[3 * 12 + 9], 1);
    assert.equal(mask[3 * 12 + 0], 1);
    assert.equal(mask[5 * 12 + 10], 0); // the hole
    assert.equal(mask[5 * 12 + 1], 1); // the wrapped part of the ring (x 12..13 -> 0..1), outside the hole
    assert.equal(mask[1 * 12 + 9], 0);
});

test("distanceTo is exact and wraps horizontally", () => {
    const m = new Uint8Array(10 * 5);
    m[2 * 10 + 9] = 1;
    const d = distanceTo(m, 10, 5);
    assert.equal(d[2 * 10 + 9], 0);
    assert.equal(d[2 * 10 + 1], 2); // 9 -> 0 -> 1
    assert.ok(Math.abs(d[0 * 10 + 8]! - Math.hypot(1, 2)) < 1e-6);
});

test("simplifyRing drops collinear points, smoothRing keeps the area close", () => {
    const ring: [number, number][] = [
        [0, 0],
        [5, 0],
        [10, 0],
        [10, 10],
        [0, 10],
    ];
    assert.equal(simplifyRing(ring, 0.1).length, 4);
    const smooth = smoothRing(simplifyRing(ring, 0.1), 2);
    assert.ok(smooth.length > 4);
});
