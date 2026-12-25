// NOT ORIGINAL - the pictures a model's materials use (editor_import/mesh_import.ts), read into RGBA and made THUG2
// textures: PNG (every colour type and depth, interlaced or not, its transparency), JPEG (baseline and extended
// sequential - Huffman coded; progressive and arithmetic-coded ones are refused with the reason), TGA (true-colour and
// grey, plain or run-length) and BMP (24 / 32-bit). Written here from the formats' specifications (PNG: W3C PNG 2nd
// edition; JPEG: ITU-T T.81; TGA: Truevision TGA 2.0; BMP: the Windows bitmap headers).

import * as zlib from "node:zlib";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import type { Texture } from "thug2-level-converter-core/level_port/tex.ts";

export interface Picture {
    width: number;
    height: number;
    rgba: Uint8Array; // width * height * 4, rows top first
}

export class PictureError extends Error {}

export function decodePicture(data: Uint8Array, name: string): Picture {
    const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    try {
        if (b.length >= 8 && b.readUInt32BE(0) === 0x89504e47) return decodePng(b);
        if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8) return decodeJpeg(b);
        if (b.length >= 2 && b.toString("latin1", 0, 2) === "BM") return decodeBmp(b);
        if (/\.tga$/i.test(name)) return decodeTga(b);
    } catch (err) {
        if (err instanceof PictureError) throw new PictureError(`${name}: ${err.message}`);
        throw new PictureError(`${name}: broken (${(err as Error).message})`);
    }
    throw new PictureError(`${name}: not a PNG, JPEG, TGA or BMP picture`);
}

// --- PNG ---------------------------------------------------------------------------------------------------------

function paeth(a: number, b: number, c: number): number {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

const ADAM7 = [
    [0, 0, 8, 8],
    [4, 0, 8, 8],
    [0, 4, 4, 8],
    [2, 0, 4, 4],
    [0, 2, 2, 4],
    [1, 0, 2, 2],
    [0, 1, 1, 2],
] as const;

export function decodePng(data: Buffer): Picture {
    let at = 8;
    let width = 0;
    let height = 0;
    let depth = 0;
    let colour = 0;
    let interlace = 0;
    let palette: Buffer | null = null;
    let trns: Buffer | null = null;
    const idat: Buffer[] = [];
    while (at + 8 <= data.length) {
        const length = data.readUInt32BE(at);
        const type = data.toString("latin1", at + 4, at + 8);
        const body = data.subarray(at + 8, at + 8 + length);
        if (type === "IHDR") {
            width = body.readUInt32BE(0);
            height = body.readUInt32BE(4);
            depth = body[8]!;
            colour = body[9]!;
            interlace = body[12]!;
        } else if (type === "PLTE") palette = body;
        else if (type === "tRNS") trns = body;
        else if (type === "IDAT") idat.push(body);
        else if (type === "IEND") break;
        at += 12 + length;
    }
    const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colour];
    if (!channels || ![1, 2, 4, 8, 16].includes(depth))
        throw new PictureError(`a PNG of colour type ${colour}, depth ${depth}`);
    if (colour === 3 && !palette) throw new PictureError("a paletted PNG without its palette");
    const raw = zlib.inflateSync(Buffer.concat(idat));
    const out = new Uint8Array(width * height * 4);
    const bitsPerPixel = channels * depth;
    const bpp = Math.max(1, bitsPerPixel >> 3); // (the filters' byte distance)
    let offset = 0;
    const max = (1 << depth) - 1;
    const sample = (line: Uint8Array, index: number): number => {
        if (depth === 8) return line[index]!;
        if (depth === 16) return line[index * 2]!; // (the high byte)
        const bit = index * depth;
        return (line[bit >> 3]! >> (8 - depth - (bit & 7))) & max;
    };
    const scale = (v: number): number => (depth >= 8 ? v : Math.round((v * 255) / max));
    const passes = interlace ? ADAM7 : ([[0, 0, 1, 1]] as const);
    for (const [x0, y0, dx, dy] of passes) {
        const w = Math.ceil((width - x0) / dx);
        const h = Math.ceil((height - y0) / dy);
        if (w <= 0 || h <= 0) continue;
        const stride = Math.ceil((w * bitsPerPixel) / 8);
        let previous = new Uint8Array(stride);
        for (let y = 0; y < h; y++) {
            const filter = raw[offset]!;
            const line = new Uint8Array(raw.subarray(offset + 1, offset + 1 + stride));
            offset += stride + 1;
            for (let i = 0; i < stride; i++) {
                const a = i >= bpp ? line[i - bpp]! : 0;
                const b = previous[i]!;
                const c = i >= bpp ? previous[i - bpp]! : 0;
                const p =
                    filter === 1
                        ? a
                        : filter === 2
                          ? b
                          : filter === 3
                            ? (a + b) >> 1
                            : filter === 4
                              ? paeth(a, b, c)
                              : 0;
                line[i] = (line[i]! + p) & 0xff;
            }
            previous = line;
            for (let x = 0; x < w; x++) {
                const o = ((y0 + y * dy) * width + (x0 + x * dx)) * 4;
                const s = (k: number): number => sample(line, x * channels + k);
                let r: number;
                let g: number;
                let bl: number;
                let alpha = 255;
                if (colour === 3) {
                    const index = s(0);
                    r = palette![index * 3] ?? 0;
                    g = palette![index * 3 + 1] ?? 0;
                    bl = palette![index * 3 + 2] ?? 0;
                    alpha = trns && index < trns.length ? trns[index]! : 255;
                } else if (colour === 0 || colour === 4) {
                    const grey = s(0);
                    r = g = bl = scale(grey);
                    if (colour === 4) alpha = scale(s(1));
                    else if (trns && trns.length >= 2 && grey === trns.readUInt16BE(0) >> (depth === 16 ? 8 : 0))
                        alpha = 0;
                } else {
                    r = s(0);
                    g = s(1);
                    bl = s(2);
                    if (colour === 6) alpha = s(3);
                    else if (
                        trns &&
                        trns.length >= 6 &&
                        depth === 8 &&
                        r === trns.readUInt16BE(0) &&
                        g === trns.readUInt16BE(2) &&
                        bl === trns.readUInt16BE(4)
                    )
                        alpha = 0;
                }
                out[o] = r;
                out[o + 1] = g;
                out[o + 2] = bl;
                out[o + 3] = alpha;
            }
        }
    }
    return { width, height, rgba: out };
}

// --- JPEG (sequential, Huffman) ----------------------------------------------------------------------------------

const ZIGZAG = [
    0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21,
    28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54,
    47, 55, 62, 63,
];

interface Huffman {
    lookup: Map<number, number>; // (length << 16 | code) -> value
}

function huffman(counts: Uint8Array, values: Uint8Array): Huffman {
    const lookup = new Map<number, number>();
    let code = 0;
    let k = 0;
    for (let length = 1; length <= 16; length++) {
        for (let i = 0; i < counts[length - 1]!; i++) lookup.set((length << 16) | code++, values[k++]!);
        code <<= 1;
    }
    return { lookup };
}

interface Component {
    id: number;
    h: number;
    v: number;
    quant: number;
    dc: number;
    ac: number;
    blocksW: number;
    blocksH: number;
    pixels: Uint8Array;
    previous: number;
}

// The 8 x 8 inverse DCT, separable, in floating point.
const COS = (() => {
    const t = new Float64Array(64);
    for (let x = 0; x < 8; x++)
        for (let u = 0; u < 8; u++)
            t[x * 8 + u] = (u === 0 ? Math.SQRT1_2 : 1) * Math.cos(((2 * x + 1) * u * Math.PI) / 16);
    return t;
})();

function idct(block: Float64Array, out: Uint8Array, stride: number, at: number): void {
    const tmp = new Float64Array(64);
    for (let y = 0; y < 8; y++)
        for (let u = 0; u < 8; u++) {
            let s = 0;
            for (let v = 0; v < 8; v++) s += COS[y * 8 + v]! * block[v * 8 + u]!;
            tmp[y * 8 + u] = s / 2;
        }
    for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
            let s = 0;
            for (let u = 0; u < 8; u++) s += COS[x * 8 + u]! * tmp[y * 8 + u]!;
            out[at + y * stride + x] = Math.max(0, Math.min(255, Math.round(s / 2 + 128)));
        }
}

export function decodeJpeg(data: Buffer): Picture {
    const quant: Int32Array[] = [];
    const dcTables: Huffman[] = [];
    const acTables: Huffman[] = [];
    let components: Component[] = [];
    let width = 0;
    let height = 0;
    let restart = 0;
    let hMax = 1;
    let vMax = 1;
    let adobe = -1;
    let at = 2;
    while (at + 4 <= data.length) {
        if (data[at] !== 0xff) {
            at++;
            continue;
        }
        const marker = data[at + 1]!;
        if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xff) {
            at += marker === 0xff ? 1 : 2;
            continue;
        }
        if (marker === 0xd9) break;
        const length = data.readUInt16BE(at + 2);
        const body = data.subarray(at + 4, at + 2 + length);
        at += 2 + length;
        if (marker === 0xdb) {
            for (let p = 0; p < body.length; ) {
                const precision = body[p]! >> 4;
                const id = body[p]! & 15;
                const table = new Int32Array(64);
                for (let i = 0; i < 64; i++)
                    table[ZIGZAG[i]!] = precision ? body.readUInt16BE(p + 1 + i * 2) : body[p + 1 + i]!;
                quant[id] = table;
                p += 1 + (precision ? 128 : 64);
            }
        } else if (marker === 0xc4) {
            for (let p = 0; p < body.length; ) {
                const kind = body[p]! >> 4;
                const id = body[p]! & 15;
                const counts = body.subarray(p + 1, p + 17);
                const total = counts.reduce((a, c) => a + c, 0);
                const table = huffman(counts, body.subarray(p + 17, p + 17 + total));
                (kind ? acTables : dcTables)[id] = table;
                p += 17 + total;
            }
        } else if (marker === 0xc0 || marker === 0xc1) {
            if (body[0] !== 8) throw new PictureError(`a ${body[0]}-bit JPEG`);
            height = body.readUInt16BE(1);
            width = body.readUInt16BE(3);
            const count = body[5]!;
            components = [];
            for (let i = 0; i < count; i++) {
                const c = body.subarray(6 + i * 3, 9 + i * 3);
                components.push({
                    id: c[0]!,
                    h: c[1]! >> 4,
                    v: c[1]! & 15,
                    quant: c[2]!,
                    dc: 0,
                    ac: 0,
                    blocksW: 0,
                    blocksH: 0,
                    pixels: new Uint8Array(0),
                    previous: 0,
                });
            }
            hMax = Math.max(...components.map((c) => c.h));
            vMax = Math.max(...components.map((c) => c.v));
        } else if (marker >= 0xc2 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
            throw new PictureError(
                marker === 0xc2
                    ? "a progressive JPEG (save it as a baseline JPEG or a PNG)"
                    : "a JPEG of a kind not read",
            );
        } else if (marker === 0xdd) restart = body.readUInt16BE(0);
        else if (marker === 0xee && body.toString("latin1", 0, 5) === "Adobe") adobe = body[11] ?? -1;
        else if (marker === 0xda) {
            at = scan(data, at, body, components, dcTables, acTables, quant, width, height, hMax, vMax, restart);
        }
    }
    if (!components.length || !components[0]!.pixels.length) throw new PictureError("a JPEG with no picture");
    const rgba = new Uint8Array(width * height * 4);
    const sampleOf = (c: Component, x: number, y: number): number => {
        const sx = Math.floor((x * c.h) / hMax);
        const sy = Math.floor((y * c.v) / vMax);
        return c.pixels[sy * c.blocksW * 8 + sx]!;
    };
    const transform = components.length === 3 && adobe !== 0;
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const o = (y * width + x) * 4;
            if (components.length >= 3) {
                const Y = sampleOf(components[0]!, x, y);
                const cb = sampleOf(components[1]!, x, y);
                const cr = sampleOf(components[2]!, x, y);
                const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
                if (transform) {
                    rgba[o] = clamp(Y + 1.402 * (cr - 128));
                    rgba[o + 1] = clamp(Y - 0.344136 * (cb - 128) - 0.714136 * (cr - 128));
                    rgba[o + 2] = clamp(Y + 1.772 * (cb - 128));
                } else {
                    rgba[o] = Y;
                    rgba[o + 1] = cb;
                    rgba[o + 2] = cr;
                }
            } else {
                rgba[o] = rgba[o + 1] = rgba[o + 2] = sampleOf(components[0]!, x, y);
            }
            rgba[o + 3] = 255;
        }
    return { width, height, rgba };
}

function scan(
    data: Buffer,
    start: number,
    header: Buffer,
    components: Component[],
    dcTables: Huffman[],
    acTables: Huffman[],
    quant: Int32Array[],
    width: number,
    height: number,
    hMax: number,
    vMax: number,
    restart: number,
): number {
    const count = header[0]!;
    const inScan: Component[] = [];
    for (let i = 0; i < count; i++) {
        const c = components.find((x) => x.id === header[1 + i * 2]);
        if (!c) throw new PictureError("a JPEG scan of an unknown component");
        c.dc = header[2 + i * 2]! >> 4;
        c.ac = header[2 + i * 2]! & 15;
        inScan.push(c);
    }
    const mcusX = Math.ceil(width / (8 * hMax));
    const mcusY = Math.ceil(height / (8 * vMax));
    for (const c of components) {
        c.blocksW = mcusX * c.h;
        c.blocksH = mcusY * c.v;
        if (!c.pixels.length) c.pixels = new Uint8Array(c.blocksW * c.blocksH * 64);
        c.previous = 0;
    }
    let at = start;
    let bits = 0;
    let bitCount = 0;
    const bit = (): number => {
        if (bitCount === 0) {
            if (at >= data.length) return 0;
            let byte = data[at++]!;
            if (byte === 0xff) {
                if (data[at] === 0)
                    at++; // (a stuffed 0xFF)
                else {
                    // (a marker: left where it is, zeros read from here)
                    at--;
                    byte = 0;
                }
            }
            bits = byte;
            bitCount = 8;
        }
        bitCount--;
        return (bits >> bitCount) & 1;
    };
    const receive = (n: number): number => {
        let v = 0;
        for (let i = 0; i < n; i++) v = (v << 1) | bit();
        return v;
    };
    const extend = (v: number, n: number): number => (n && v < 1 << (n - 1) ? v - (1 << n) + 1 : v);
    const decode = (table: Huffman | undefined): number => {
        if (!table) throw new PictureError("a JPEG scan without its Huffman table");
        let code = 0;
        for (let length = 1; length <= 16; length++) {
            code = (code << 1) | bit();
            const value = table.lookup.get((length << 16) | code);
            if (value !== undefined) return value;
        }
        throw new PictureError("a broken JPEG (no such Huffman code)");
    };
    const block = new Float64Array(64);
    const decodeBlock = (c: Component, bx: number, by: number): void => {
        block.fill(0);
        const q = quant[c.quant];
        if (!q) throw new PictureError("a JPEG without its quantisation table");
        const t = decode(dcTables[c.dc]);
        c.previous += t ? extend(receive(t), t) : 0;
        block[0] = c.previous * q[0]!;
        for (let k = 1; k < 64; ) {
            const rs = decode(acTables[c.ac]);
            const r = rs >> 4;
            const s = rs & 15;
            if (s === 0) {
                if (r !== 15) break;
                k += 16;
                continue;
            }
            k += r;
            if (k > 63) break;
            const z = ZIGZAG[k]!;
            block[z] = extend(receive(s), s) * q[z]!;
            k++;
        }
        idct(block, c.pixels, c.blocksW * 8, by * 8 * c.blocksW * 8 + bx * 8);
    };
    const single = inScan.length === 1;
    const total = single
        ? Math.ceil(Math.ceil((width * inScan[0]!.h) / hMax) / 8) *
          Math.ceil(Math.ceil((height * inScan[0]!.v) / vMax) / 8)
        : mcusX * mcusY;
    for (let n = 0; n < total; n++) {
        if (restart && n > 0 && n % restart === 0) {
            // (a restart marker: the bit reader and the DC predictions start again)
            bitCount = 0;
            while (at + 1 < data.length && !(data[at] === 0xff && data[at + 1]! >= 0xd0 && data[at + 1]! <= 0xd7)) at++;
            at += 2;
            for (const c of inScan) c.previous = 0;
        }
        if (single) {
            const c = inScan[0]!;
            const across = Math.ceil(Math.ceil((width * c.h) / hMax) / 8);
            decodeBlock(c, n % across, Math.floor(n / across));
        } else {
            const mx = n % mcusX;
            const my = Math.floor(n / mcusX);
            for (const c of inScan)
                for (let v = 0; v < c.v; v++) for (let h = 0; h < c.h; h++) decodeBlock(c, mx * c.h + h, my * c.v + v);
        }
    }
    // (on to the next marker)
    while (
        at + 1 < data.length &&
        !(data[at] === 0xff && data[at + 1] !== 0 && !(data[at + 1]! >= 0xd0 && data[at + 1]! <= 0xd7))
    )
        at++;
    return at;
}

// --- TGA, BMP ----------------------------------------------------------------------------------------------------

export function decodeTga(data: Buffer): Picture {
    const idLength = data[0]!;
    const mapType = data[1]!;
    const type = data[2]!;
    const mapLength = data.readUInt16LE(5);
    const mapDepth = data[7]!;
    const width = data.readUInt16LE(12);
    const height = data.readUInt16LE(14);
    const depth = data[16]!;
    const descriptor = data[17]!;
    if (![2, 3, 10, 11].includes(type) || (depth !== 8 && depth !== 24 && depth !== 32))
        throw new PictureError(`a TGA of type ${type}, ${depth} bits`);
    let at = 18 + idLength + (mapType ? mapLength * Math.ceil(mapDepth / 8) : 0);
    const bytes = depth >> 3;
    const pixels = new Uint8Array(width * height * 4);
    const put = (i: number, p: number): void => {
        const o = i * 4;
        if (bytes === 1) pixels[o] = pixels[o + 1] = pixels[o + 2] = data[p]!;
        else {
            pixels[o] = data[p + 2]!;
            pixels[o + 1] = data[p + 1]!;
            pixels[o + 2] = data[p]!;
        }
        pixels[o + 3] = bytes === 4 ? data[p + 3]! : 255;
    };
    const total = width * height;
    if (type === 2 || type === 3) {
        for (let i = 0; i < total; i++, at += bytes) put(i, at);
    } else {
        for (let i = 0; i < total; ) {
            const head = data[at++]!;
            const run = (head & 0x7f) + 1;
            if (head & 0x80) {
                for (let k = 0; k < run && i < total; k++) put(i++, at);
                at += bytes;
            } else {
                for (let k = 0; k < run && i < total; k++, at += bytes) put(i++, at);
            }
        }
    }
    // (bottom-up unless the descriptor's bit 5 says top-down)
    return (descriptor & 0x20) === 0 ? flipped({ width, height, rgba: pixels }) : { width, height, rgba: pixels };
}

function flipped(p: Picture): Picture {
    const out = new Uint8Array(p.rgba.length);
    const row = p.width * 4;
    for (let y = 0; y < p.height; y++) out.set(p.rgba.subarray(y * row, (y + 1) * row), (p.height - 1 - y) * row);
    return { ...p, rgba: out };
}

export function decodeBmp(data: Buffer): Picture {
    const offset = data.readUInt32LE(10);
    const width = data.readInt32LE(18);
    const rawHeight = data.readInt32LE(22);
    const depth = data.readUInt16LE(28);
    const compression = data.readUInt32LE(30);
    if ((depth !== 24 && depth !== 32) || (compression !== 0 && compression !== 3))
        throw new PictureError(`a ${depth}-bit BMP (compression ${compression})`);
    const height = Math.abs(rawHeight);
    const bytes = depth >> 3;
    const stride = Math.ceil((width * bytes) / 4) * 4;
    const rgba = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
        const row = offset + (rawHeight > 0 ? height - 1 - y : y) * stride;
        for (let x = 0; x < width; x++) {
            const p = row + x * bytes;
            const o = (y * width + x) * 4;
            rgba[o] = data[p + 2]!;
            rgba[o + 1] = data[p + 1]!;
            rgba[o + 2] = data[p]!;
            rgba[o + 3] = bytes === 4 && compression === 3 ? data[p + 3]! : 255;
        }
    }
    return { width, height, rgba };
}

// --- THUG2 textures ---------------------------------------------------------------------------------------------

export const MOST_TEXTURE = 1024;

const powerOfTwo = (v: number): number => {
    let p = 4;
    while (p < v && p < MOST_TEXTURE) p <<= 1;
    // (the nearer of the two powers either side)
    return p > v && p / 2 >= 4 && v - p / 2 < p - v ? p / 2 : p;
};

// The picture at another size: each new texel the average of the source texels it covers (or the nearest four,
// bilinear, when it grows).
export function resized(p: Picture, width: number, height: number): Picture {
    if (p.width === width && p.height === height) return p;
    const out = new Uint8Array(width * height * 4);
    const sx = p.width / width;
    const sy = p.height / height;
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const o = (y * width + x) * 4;
            if (sx <= 1 && sy <= 1) {
                const fx = Math.max(0, (x + 0.5) * sx - 0.5);
                const fy = Math.max(0, (y + 0.5) * sy - 0.5);
                const x0 = Math.floor(fx);
                const y0 = Math.floor(fy);
                const x1 = Math.min(p.width - 1, x0 + 1);
                const y1 = Math.min(p.height - 1, y0 + 1);
                const tx = fx - x0;
                const ty = fy - y0;
                for (let c = 0; c < 4; c++) {
                    const at = (yy: number, xx: number) => p.rgba[(yy * p.width + xx) * 4 + c]!;
                    const top = at(y0, x0) * (1 - tx) + at(y0, x1) * tx;
                    const bottom = at(y1, x0) * (1 - tx) + at(y1, x1) * tx;
                    out[o + c] = Math.round(top * (1 - ty) + bottom * ty);
                }
                continue;
            }
            const xa = Math.floor(x * sx);
            const xb = Math.max(xa + 1, Math.floor((x + 1) * sx));
            const ya = Math.floor(y * sy);
            const yb = Math.max(ya + 1, Math.floor((y + 1) * sy));
            const sum = [0, 0, 0, 0];
            for (let yy = ya; yy < yb; yy++)
                for (let xx = xa; xx < xb; xx++)
                    for (let c = 0; c < 4; c++) sum[c]! += p.rgba[(yy * p.width + xx) * 4 + c]!;
            const n = (xb - xa) * (yb - ya);
            for (let c = 0; c < 4; c++) out[o + c] = Math.round(sum[c]! / n);
        }
    return { width, height, rgba: out };
}

// Whether any texel isn't opaque.
export function hasAlpha(p: Picture): boolean {
    for (let i = 3; i < p.rgba.length; i += 4) if (p.rgba[i] !== 255) return true;
    return false;
}

// A picture as a THUG2 texture: powers of two (MOST_TEXTURE at most a side), 32-bit BGRA rows and their mips down to
// 4 texels (each the average of four of the level above).
export function textureOf(name: string, picture: Picture): Texture {
    const width = powerOfTwo(picture.width);
    const height = powerOfTwo(picture.height);
    let p = resized(picture, width, height);
    const levels: Buffer[] = [];
    for (;;) {
        const bgra = Buffer.alloc(p.width * p.height * 4);
        for (let i = 0; i < p.width * p.height; i++) {
            bgra[i * 4] = p.rgba[i * 4 + 2]!;
            bgra[i * 4 + 1] = p.rgba[i * 4 + 1]!;
            bgra[i * 4 + 2] = p.rgba[i * 4]!;
            bgra[i * 4 + 3] = p.rgba[i * 4 + 3]!;
        }
        levels.push(bgra);
        if (p.width <= 4 || p.height <= 4) break;
        p = resized(p, p.width >> 1, p.height >> 1);
    }
    return {
        checksum: checksum(name),
        width,
        height,
        texelDepth: 32,
        paletteDepth: 32,
        dxt: 0,
        palette: Buffer.alloc(0),
        levels,
    };
}
