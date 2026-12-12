// NOT ORIGINAL - the game's image files (.img.xbx: a 32-byte header, a palette for 8-bit images, the texels swizzled when
// both sides are powers of two) read into a top-down BGRA picture; the menu builders and tests use it.
import { unswizzleOrder } from "thug2-level-converter-core/level_port/tex.ts";

const isPow2 = (n: number): boolean => n > 0 && (n & (n - 1)) === 0;

// An image's texels top-down (the stored rows are bottom-up: the sprite's top samples v = 1), the picture at the top
// left: tw x th BGRA.
export interface UiImage {
    tw: number;
    th: number;
    iw: number;
    ih: number;
    bgra: Buffer;
}

function storedOrder(w: number, h: number): number[] {
    // swizzled when both sides are powers of two (the loader's "plain" test), rows as stored otherwise
    if (isPow2(w) && isPow2(h)) return unswizzleOrder(w, h);
    return Array.from({ length: w * h }, (_, i) => i);
}

export function decodeImg(data: Buffer): UiImage {
    const tw = data.readUInt32LE(8);
    const th = data.readUInt32LE(12);
    const format = data.readUInt32LE(16);
    const iw = data.readUInt16LE(24);
    const ih = data.readUInt16LE(26);
    const paletteSize = data.readUInt32LE(28);
    const bgra = Buffer.alloc(tw * th * 4);
    const order = storedOrder(tw, th);
    if (format === 0) {
        const texels = data.subarray(32);
        for (let y = 0; y < th; y++)
            for (let x = 0; x < tw; x++) {
                const s = order[(th - 1 - y) * tw + x]! * 4;
                texels.copy(bgra, (y * tw + x) * 4, s, s + 4);
            }
    } else if (format === 0x13 || format === 8) {
        const palette = data.subarray(32, 32 + paletteSize);
        const indices = data.subarray(32 + paletteSize);
        for (let y = 0; y < th; y++)
            for (let x = 0; x < tw; x++) {
                const p = indices[order[(th - 1 - y) * tw + x]!]! * 4;
                palette.copy(bgra, (y * tw + x) * 4, p, p + 4);
            }
    } else throw new Error(`img format 0x${format.toString(16)} not handled`);
    return { tw, th, iw, ih, bgra };
}

// The picture alone (iw x ih).
export function picture(img: UiImage): Buffer {
    const out = Buffer.alloc(img.iw * img.ih * 4);
    for (let y = 0; y < img.ih; y++) img.bgra.copy(out, y * img.iw * 4, y * img.tw * 4, (y * img.tw + img.iw) * 4);
    return out;
}
