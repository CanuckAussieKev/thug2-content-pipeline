// NOT ORIGINAL - the model files the level editor imports (editor_import/mesh_import.ts), read into one shape: glTF 2.0
// (.gltf with its buffers and pictures beside it or inside it as data: URIs, and .glb) and Wavefront OBJ (+ its .mtl).
// Written from the formats' specifications (Khronos glTF 2.0; the Wavefront OBJ / MTL file formats).
//
// Coordinates are kept as they are: both formats are y up, right-handed, a face's front wound anticlockwise - THUG2's
// level files the same way round (a floor's cross(b - a, c - a) points up, as in THUG2's own levels - new_level.ts
// groundGrid). Sizes: glTF is in metres; OBJ has no unit (taken as metres too - what modelling programs write); the
// caller scales them to the game's units (mesh_import.ts).

import * as fs from "node:fs";
import * as path from "node:path";

export interface ModelMaterial {
    name: string;
    colour: [number, number, number, number]; // (the base colour, 0..1, multiplied into the vertices' colours)
    picture: { name: string; data: Buffer } | null;
    blend: "opaque" | "mask" | "blend";
    cutoff: number; // (mask: the alpha below which a texel is cut away, 0..1)
    doubleSided: boolean;
}

export interface ModelMesh {
    group: string; // (the piece it belongs to: glTF's root node, OBJ's object or group)
    material: number; // (-1: none - a plain white surface)
    positions: number[]; // x, y, z per vertex (in the file's units, its transforms applied)
    uvs: number[] | null; // u, v per vertex (v down from the picture's top, as glTF's)
    colours: number[] | null; // r, g, b, a per vertex, 0..1
    triangles: number[]; // three vertex indices each, the front anticlockwise
}

export interface Model {
    meshes: ModelMesh[];
    materials: ModelMaterial[];
    warnings: string[];
}

export class ModelError extends Error {}

export function readModel(file: string): Model {
    const lower = file.toLowerCase();
    if (lower.endsWith(".obj")) return readObj(file);
    if (lower.endsWith(".gltf") || lower.endsWith(".glb")) return readGltf(file);
    throw new ModelError(`${path.basename(file)}: not a .gltf, .glb or .obj model`);
}

const defaultMaterial = (name: string): ModelMaterial => ({
    name,
    colour: [1, 1, 1, 1],
    picture: null,
    blend: "opaque",
    cutoff: 0.5,
    doubleSided: false,
});

// --- glTF ---------------------------------------------------------------------------------------------------------

interface GltfJson {
    asset?: { version?: string };
    scene?: number;
    scenes?: { nodes?: number[] }[];
    nodes?: {
        name?: string;
        mesh?: number;
        children?: number[];
        matrix?: number[];
        translation?: number[];
        rotation?: number[];
        scale?: number[];
    }[];
    meshes?: {
        name?: string;
        primitives: { attributes: Record<string, number>; indices?: number; material?: number; mode?: number }[];
    }[];
    accessors?: {
        bufferView?: number;
        byteOffset?: number;
        componentType: number;
        normalized?: boolean;
        count: number;
        type: string;
        sparse?: unknown;
    }[];
    bufferViews?: { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number }[];
    buffers?: { uri?: string; byteLength: number }[];
    materials?: {
        name?: string;
        pbrMetallicRoughness?: { baseColorFactor?: number[]; baseColorTexture?: { index: number; texCoord?: number } };
        alphaMode?: string;
        alphaCutoff?: number;
        doubleSided?: boolean;
        extensions?: Record<string, unknown>;
    }[];
    textures?: { source?: number }[];
    images?: { uri?: string; bufferView?: number; mimeType?: string; name?: string }[];
    extensionsRequired?: string[];
}

const COMPONENTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const COMPONENT_BYTES: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

function dataUri(uri: string): Buffer | null {
    const m = /^data:[^;,]*(;base64)?,(.*)$/s.exec(uri);
    if (!m) return null;
    return m[1] ? Buffer.from(m[2]!, "base64") : Buffer.from(decodeURIComponent(m[2]!), "latin1");
}

type Matrix = number[]; // (4 x 4, column-major as glTF's)

const IDENTITY: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function multiply(a: Matrix, b: Matrix): Matrix {
    const out = new Array<number>(16).fill(0);
    for (let c = 0; c < 4; c++)
        for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[c * 4 + r]! += a[k * 4 + r]! * b[c * 4 + k]!;
    return out;
}

function nodeMatrix(node: NonNullable<GltfJson["nodes"]>[number]): Matrix {
    if (node.matrix?.length === 16) return node.matrix;
    const [tx, ty, tz] = node.translation ?? [0, 0, 0];
    const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
    const [sx, sy, sz] = node.scale ?? [1, 1, 1];
    const r = [
        1 - 2 * (y! * y! + z! * z!),
        2 * (x! * y! + z! * w!),
        2 * (x! * z! - y! * w!),
        2 * (x! * y! - z! * w!),
        1 - 2 * (x! * x! + z! * z!),
        2 * (y! * z! + x! * w!),
        2 * (x! * z! + y! * w!),
        2 * (y! * z! - x! * w!),
        1 - 2 * (x! * x! + y! * y!),
    ];
    return [
        r[0]! * sx!,
        r[1]! * sx!,
        r[2]! * sx!,
        0,
        r[3]! * sy!,
        r[4]! * sy!,
        r[5]! * sy!,
        0,
        r[6]! * sz!,
        r[7]! * sz!,
        r[8]! * sz!,
        0,
        tx!,
        ty!,
        tz!,
        1,
    ];
}

function determinant3(m: Matrix): number {
    return (
        m[0]! * (m[5]! * m[10]! - m[9]! * m[6]!) -
        m[4]! * (m[1]! * m[10]! - m[9]! * m[2]!) +
        m[8]! * (m[1]! * m[6]! - m[5]! * m[2]!)
    );
}

export function readGltf(file: string): Model {
    const bytes = fs.readFileSync(file);
    const dir = path.dirname(file);
    let json: GltfJson;
    let bin: Buffer | null = null;
    if (bytes.length >= 12 && bytes.toString("latin1", 0, 4) === "glTF") {
        if (bytes.readUInt32LE(4) !== 2)
            throw new ModelError(`${path.basename(file)}: a glTF ${bytes.readUInt32LE(4)} binary (2 is read)`);
        let at = 12;
        json = {};
        while (at + 8 <= bytes.length) {
            const length = bytes.readUInt32LE(at);
            const type = bytes.readUInt32LE(at + 4);
            const body = bytes.subarray(at + 8, at + 8 + length);
            if (type === 0x4e4f534a) json = JSON.parse(body.toString("utf8")) as GltfJson;
            else if (type === 0x004e4942) bin = body;
            at += 8 + length;
        }
    } else json = JSON.parse(bytes.toString("utf8")) as GltfJson;
    if (!json.asset?.version?.startsWith("2")) throw new ModelError(`${path.basename(file)}: not glTF 2.0`);
    const unsupported = (json.extensionsRequired ?? []).filter(
        (e) => e !== "KHR_materials_unlit" && e !== "KHR_texture_transform",
    );
    if (unsupported.length) throw new ModelError(`${path.basename(file)}: needs ${unsupported.join(", ")}`);
    const warnings: string[] = [];
    const buffers = (json.buffers ?? []).map((b, i) => {
        if (b.uri === undefined) {
            if (!bin) throw new ModelError(`${path.basename(file)}: buffer ${i} has no data`);
            return bin;
        }
        return dataUri(b.uri) ?? fs.readFileSync(path.join(dir, decodeURIComponent(b.uri)));
    });
    const view = (index: number): Buffer => {
        const v = json.bufferViews?.[index];
        if (!v) throw new ModelError(`${path.basename(file)}: no buffer view ${index}`);
        const buffer = buffers[v.buffer];
        if (!buffer) throw new ModelError(`${path.basename(file)}: no buffer ${v.buffer}`);
        return buffer.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
    };
    // An accessor's values, as numbers (normalised integers made 0..1 / -1..1).
    const values = (index: number): { data: number[]; size: number } => {
        const a = json.accessors?.[index];
        if (!a) throw new ModelError(`${path.basename(file)}: no accessor ${index}`);
        if (a.sparse) throw new ModelError(`${path.basename(file)}: sparse accessors aren't read`);
        const size = COMPONENTS[a.type] ?? 1;
        const bytesEach = COMPONENT_BYTES[a.componentType] ?? 4;
        const data = new Array<number>(a.count * size).fill(0);
        if (a.bufferView === undefined) return { data, size };
        const v = view(a.bufferView);
        const stride = json.bufferViews![a.bufferView]!.byteStride || size * bytesEach;
        const base = a.byteOffset ?? 0;
        for (let i = 0; i < a.count; i++)
            for (let k = 0; k < size; k++) {
                const at = base + i * stride + k * bytesEach;
                let x: number;
                switch (a.componentType) {
                    case 5120:
                        x = v.readInt8(at);
                        if (a.normalized) x = Math.max(x / 127, -1);
                        break;
                    case 5121:
                        x = v.readUInt8(at);
                        if (a.normalized) x /= 255;
                        break;
                    case 5122:
                        x = v.readInt16LE(at);
                        if (a.normalized) x = Math.max(x / 32767, -1);
                        break;
                    case 5123:
                        x = v.readUInt16LE(at);
                        if (a.normalized) x /= 65535;
                        break;
                    case 5125:
                        x = v.readUInt32LE(at);
                        break;
                    default:
                        x = v.readFloatLE(at);
                }
                data[i * size + k] = x;
            }
        return { data, size };
    };
    const pictureOf = (textureIndex: number | undefined): ModelMaterial["picture"] => {
        if (textureIndex === undefined) return null;
        const source = json.textures?.[textureIndex]?.source;
        const image = source === undefined ? undefined : json.images?.[source];
        if (!image) return null;
        if (image.uri !== undefined) {
            const inline = dataUri(image.uri);
            if (inline) return { name: image.name ?? `image${source}`, data: inline };
            const relative = decodeURIComponent(image.uri);
            const where = path.join(dir, relative);
            if (!fs.existsSync(where)) {
                warnings.push(`picture ${relative}: not found`);
                return null;
            }
            return { name: relative, data: fs.readFileSync(where) };
        }
        if (image.bufferView !== undefined)
            return { name: image.name ?? `image${source}`, data: Buffer.from(view(image.bufferView)) };
        return null;
    };
    const materials: ModelMaterial[] = (json.materials ?? []).map((m, i) => {
        const pbr = m.pbrMetallicRoughness ?? {};
        const f = pbr.baseColorFactor ?? [1, 1, 1, 1];
        if ((pbr.baseColorTexture?.texCoord ?? 0) !== 0)
            warnings.push(`material ${m.name ?? i}: a second uv set (the first is used)`);
        return {
            name: m.name ?? `material${i}`,
            colour: [f[0] ?? 1, f[1] ?? 1, f[2] ?? 1, f[3] ?? 1],
            picture: pictureOf(pbr.baseColorTexture?.index),
            blend: m.alphaMode === "BLEND" ? "blend" : m.alphaMode === "MASK" ? "mask" : "opaque",
            cutoff: m.alphaCutoff ?? 0.5,
            doubleSided: m.doubleSided ?? false,
        };
    });
    const meshes: ModelMesh[] = [];
    const nodes = json.nodes ?? [];
    const visit = (index: number, parent: Matrix, group: string, depth: number): void => {
        const node = nodes[index];
        if (!node || depth > 64) return;
        const world = multiply(parent, nodeMatrix(node));
        const mesh = node.mesh === undefined ? undefined : json.meshes?.[node.mesh];
        // (a mirrored transform turns the faces over: their winding turned back)
        const mirrored = determinant3(world) < 0;
        for (const primitive of mesh?.primitives ?? []) {
            const mode = primitive.mode ?? 4;
            if (mode !== 4 && mode !== 5 && mode !== 6) continue; // (points and lines: nothing to draw as a surface)
            const position = primitive.attributes.POSITION;
            if (position === undefined) continue;
            const p = values(position);
            const count = p.data.length / 3;
            const positions: number[] = [];
            for (let i = 0; i < count; i++) {
                const [x, y, z] = [p.data[i * 3]!, p.data[i * 3 + 1]!, p.data[i * 3 + 2]!];
                positions.push(
                    world[0]! * x + world[4]! * y + world[8]! * z + world[12]!,
                    world[1]! * x + world[5]! * y + world[9]! * z + world[13]!,
                    world[2]! * x + world[6]! * y + world[10]! * z + world[14]!,
                );
            }
            const uv = primitive.attributes.TEXCOORD_0;
            const colour = primitive.attributes.COLOR_0;
            let colours: number[] | null = null;
            if (colour !== undefined) {
                const c = values(colour);
                colours = [];
                for (let i = 0; i < count; i++)
                    colours.push(
                        c.data[i * c.size]!,
                        c.data[i * c.size + 1]!,
                        c.data[i * c.size + 2]!,
                        c.size === 4 ? c.data[i * 4 + 3]! : 1,
                    );
            }
            const order = primitive.indices === undefined ? [...Array(count).keys()] : values(primitive.indices).data;
            const triangles: number[] = [];
            let outside = 0;
            const add = (a: number, b: number, c: number) => {
                if (a === b || b === c || a === c) return;
                if (Math.max(a, b, c) >= count) {
                    outside++;
                    return;
                }
                if (mirrored) triangles.push(a, c, b);
                else triangles.push(a, b, c);
            };
            if (mode === 4) for (let i = 0; i + 2 < order.length; i += 3) add(order[i]!, order[i + 1]!, order[i + 2]!);
            else if (mode === 5)
                for (let i = 0; i + 2 < order.length; i++)
                    i % 2 ? add(order[i + 1]!, order[i]!, order[i + 2]!) : add(order[i]!, order[i + 1]!, order[i + 2]!);
            else for (let i = 1; i + 1 < order.length; i++) add(order[0]!, order[i]!, order[i + 1]!);
            if (outside)
                warnings.push(`${mesh?.name ?? `mesh ${node.mesh}`}: ${outside} triangles past its vertices left out`);
            meshes.push({
                group,
                material: primitive.material ?? -1,
                positions,
                uvs: uv === undefined ? null : values(uv).data,
                colours,
                triangles,
            });
        }
        for (const child of node.children ?? []) visit(child, world, group, depth + 1);
    };
    const roots =
        json.scenes?.[json.scene ?? 0]?.nodes ??
        nodes.map((_, i) => i).filter((i) => !nodes.some((n) => n.children?.includes(i)));
    roots.forEach((root, i) => {
        visit(root, IDENTITY, nodes[root]?.name || json.meshes?.[nodes[root]?.mesh ?? -1]?.name || `piece${i + 1}`, 0);
    });
    if (!meshes.length) throw new ModelError(`${path.basename(file)}: no triangles in its scene`);
    return { meshes, materials, warnings };
}

// --- OBJ ----------------------------------------------------------------------------------------------------------

function readMtl(file: string, warnings: string[]): Map<string, ModelMaterial> {
    const out = new Map<string, ModelMaterial>();
    if (!fs.existsSync(file)) {
        warnings.push(`${path.basename(file)}: not found`);
        return out;
    }
    const dir = path.dirname(file);
    let current: ModelMaterial | null = null;
    for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
        const line = raw.replace(/#.*/, "").trim();
        const [key, ...rest] = line.split(/\s+/);
        if (!key) continue;
        const lower = key.toLowerCase();
        if (lower === "newmtl") {
            current = defaultMaterial(rest.join(" "));
            out.set(current.name, current);
        } else if (!current) continue;
        else if (lower === "kd" && rest.length >= 3) {
            current.colour = [Number(rest[0]), Number(rest[1]), Number(rest[2]), current.colour[3]];
        } else if (lower === "d" && rest.length) {
            current.colour[3] = Number(rest[rest.length - 1]);
            if (current.colour[3] < 1) current.blend = "blend";
        } else if (lower === "tr" && rest.length) {
            current.colour[3] = 1 - Number(rest[rest.length - 1]);
            if (current.colour[3] < 1) current.blend = "blend";
        } else if (lower === "map_kd" || lower === "map_d") {
            // (the file name: what follows the options, "-o 0 0 0 name.png")
            const words = [...rest];
            const takes: Record<string, number> = {
                "-o": 3,
                "-s": 3,
                "-t": 3,
                "-mm": 2,
                "-bm": 1,
                "-boost": 1,
                "-texres": 1,
                "-blendu": 1,
                "-blendv": 1,
                "-clamp": 1,
                "-cc": 1,
                "-imfchan": 1,
            };
            while (words.length && words[0]!.startsWith("-"))
                words.splice(0, 1 + (takes[words[0]!.toLowerCase()] ?? 0));
            const name = words.join(" ");
            if (lower === "map_d") {
                if (current.blend === "opaque") current.blend = "mask";
                continue;
            }
            const where = path.isAbsolute(name) ? name : path.join(dir, name.replaceAll("\\", "/"));
            if (fs.existsSync(where)) current.picture = { name, data: fs.readFileSync(where) };
            else warnings.push(`picture ${name}: not found`);
        }
    }
    return out;
}

export function readObj(file: string): Model {
    const warnings: string[] = [];
    const dir = path.dirname(file);
    const positions: number[] = [];
    const colours: number[] = [];
    const uvs: number[] = [];
    let haveColours = false;
    const library = new Map<string, ModelMaterial>();
    const materials: ModelMaterial[] = [];
    const materialIndex = new Map<string, number>();
    let group = path.basename(file).replace(/\.obj$/i, "");
    let objectNamed = false;
    let material = -1;
    // (one mesh per group and material; a vertex per distinct position / uv pair)
    const meshes = new Map<string, { mesh: ModelMesh; corners: Map<string, number>; hasUv: boolean }>();
    const meshOf = () => {
        const key = `${group}\u0000${material}`;
        let m = meshes.get(key);
        if (!m) {
            m = {
                mesh: { group, material, positions: [], uvs: [], colours: [], triangles: [] },
                corners: new Map(),
                hasUv: false,
            };
            meshes.set(key, m);
        }
        return m;
    };
    for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
        const line = raw.replace(/#.*/, "").trim();
        const words = line.split(/\s+/);
        const key = words[0];
        if (!key) continue;
        if (key === "v") {
            positions.push(Number(words[1]), Number(words[2]), Number(words[3]));
            if (words.length >= 7) {
                haveColours = true;
                colours.push(Number(words[4]), Number(words[5]), Number(words[6]), 1);
            } else colours.push(1, 1, 1, 1);
        } else if (key === "vt") uvs.push(Number(words[1]), 1 - Number(words[2] ?? 0));
        else if (key === "mtllib")
            for (const [k, v] of readMtl(path.join(dir, words.slice(1).join(" ")), warnings)) library.set(k, v);
        else if (key === "usemtl") {
            const name = words.slice(1).join(" ");
            let index = materialIndex.get(name);
            if (index === undefined) {
                index = materials.length;
                materials.push(library.get(name) ?? defaultMaterial(name));
                materialIndex.set(name, index);
            }
            material = index;
        } else if (key === "o" || (key === "g" && !objectNamed)) {
            const name = words.slice(1).join(" ");
            if (name) group = name;
            if (key === "o") objectNamed = true;
        } else if (key === "f") {
            const m = meshOf();
            const corner = (word: string): number => {
                const [vi, ti] = word.split("/");
                const resolve = (s: string | undefined, count: number): number => {
                    if (!s) return -1;
                    const n = Number.parseInt(s, 10);
                    return n < 0 ? count + n : n - 1;
                };
                const v = resolve(vi, positions.length / 3);
                const t = resolve(ti, uvs.length / 2);
                const id = `${v}/${t}`;
                let at = m.corners.get(id);
                if (at === undefined) {
                    at = m.mesh.positions.length / 3;
                    m.mesh.positions.push(positions[v * 3]!, positions[v * 3 + 1]!, positions[v * 3 + 2]!);
                    m.mesh.colours!.push(
                        colours[v * 4]!,
                        colours[v * 4 + 1]!,
                        colours[v * 4 + 2]!,
                        colours[v * 4 + 3]!,
                    );
                    m.mesh.uvs!.push(t >= 0 ? uvs[t * 2]! : 0, t >= 0 ? uvs[t * 2 + 1]! : 0);
                    if (t >= 0) m.hasUv = true;
                    m.corners.set(id, at);
                }
                return at;
            };
            const face = words.slice(1).map(corner);
            for (let i = 1; i + 1 < face.length; i++) m.mesh.triangles.push(face[0]!, face[i]!, face[i + 1]!);
        }
    }
    const out = [...meshes.values()].map(({ mesh, hasUv }) => ({
        ...mesh,
        uvs: hasUv ? mesh.uvs : null,
        colours: haveColours ? mesh.colours : null,
    }));
    if (!out.some((m) => m.triangles.length)) throw new ModelError(`${path.basename(file)}: no faces`);
    return { meshes: out.filter((m) => m.triangles.length), materials, warnings };
}
