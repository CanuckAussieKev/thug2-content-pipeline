// img_file.ts: a paletted image (16 x 16 texels, a 12 x 10 picture) read top-down in BGRA, the picture cut out of it.

import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeImg, picture } from "./img_file.ts";
import { writeImg } from "./level_select_icons.ts";

test("a paletted image: texels top-down, the picture where it was", () => {
    const palette: [number, number, number, number][] = [];
    for (let i = 0; i < 16; i++) palette.push([i * 16, 255 - i * 16, (i * 37) & 255, 255]);
    const indices: number[] = [];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) indices.push((x >> 2) + 4 * (y >> 2));
    const data = writeImg(16, 16, palette, indices);
    data.writeUInt16LE(12, 24);
    data.writeUInt16LE(10, 26);
    const img = decodeImg(data);
    assert.deepEqual([img.tw, img.th, img.iw, img.ih], [16, 16, 12, 10]);
    assert.equal(picture(img).length, 12 * 10 * 4);
    // the texel at (5, 6) is palette entry (5 >> 2) + 4 * (6 >> 2) = 5
    const at = (6 * 16 + 5) * 4;
    // (the palette's entries are stored as given: the first three bytes of a texel are its entry's)
    assert.deepEqual([...img.bgra.subarray(at, at + 3)], palette[5]!.slice(0, 3));
});
