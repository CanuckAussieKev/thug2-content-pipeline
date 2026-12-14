// NOT ORIGINAL - a skinned model made for one skeleton re-skinned onto another (round CAREERCAS: THPS4's Create-a-Skater
// parts on THUG2's skater skeleton, THPS6_Human). General: a Retarget (retarget.ts - the two skeletons, the bone map, the
// rest poses) and the source skeleton's bind pose (the pose its models are modelled in); nothing here knows a game.
//
// Why: a ported career's skater plays its game's clips retargeted onto THPS6_Human (retarget.ts) and THUG2's own clips,
// so its model must be skinned to THPS6_Human. Each vertex keeps its source bone's motion:
//   - Q = the retarget of the source bind pose: the target pose in which every mapped target bone points where its
//     source bone points in the bind pose (its model-space rotation W_t = W_s * C - retarget.ts' correction C, the one
//     the career's clips are made with), at the target's own joints;
//   - a vertex v weighted to source bone b (or b's nearest mapped ancestor: a bone no target bone maps to - THPS4's
//     cloth bones, the hips' scale bones - moves with its parent) goes to the target bone t mapped from it, at the same
//     offset from t's joint in Q as from b's joint in the bind pose, moved as the joints near it moved from the bind
//     pose to Q: v_Q = v + sum_k a_k (P_Q[k] - P_s[k]) over b's joint and its mapped children's (a_k by inverse square
//     distance from v, summing to 1) - so it turns about t as it turned about b, and sits at the target's proportions.
//     (round T3CAS7: b's own joint's move alone, v_Q = P_Q[t] + (v - P_s[b]), tore the surface where two bones'
//     joints moved apart - THPS3's chest joint sits 3.6 units higher in THUG2's skeleton, its neck 1.5 lower, and the
//     chest's vertices beside the neck rose 5 units over the neck's: spikes beside the neck. Near a joint every bone's
//     vertices now move as that joint did, so the surface stays whole across bones;)
//   - then into the target's rest pose (what THUG2's skinning takes vertices in): v' = P_T[t] + R_T[t] * inv(R_Q[t]) *
//     (v_Q - P_Q[t]); normals turned by the same R_T[t] * inv(R_Q[t]);
//   - a vertex with several weights (round T3CAS7): its pose-Q position v_Q (each weight's, blended) put where THUG2's
//     linear blend skinning takes it back to in Q, with the weights the engine reads (engineWeights): with each target
//     bone's Q-from-rest transform M_j(x) = P_Q[j] + inv(turn[j]) * (x - P_T[j]) and A = sum w_j inv(turn[j]),
//         v' = inv(A) * (v_Q - sum w_j (P_Q[j] - inv(turn[j]) P_T[j]))      n' = inv(A) * n (normalised)
//     - so sum w_j M_j(v') = v_Q exactly. (Blending each weight's own v' instead is exact only where the bones' turns
//     agree: THPS3's chest turns 15 degrees and its collars 20 more than the neck / head do, and the neck's and
//     shoulders' vertices weighted across them rose into spikes beside the neck - THPS3's No Shirt.) The weights and
//     their order kept; two weights that end up on one target bone merged. A vertex with one bone: v' as above.
// The vertices' joints move by the two skeletons' proportion differences only (THPS4 -> THUG2: 0.7 - 4.4 units, the
// neck most); bone directions are kept exactly.

import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import * as geometry from "thug2-level-converter-core/level_port/geometry.ts";
import * as thug2Scene from "thug2-level-converter-core/level_port/thug2_scene.ts";
import {
    conj,
    normalize,
    type Quat,
    qmul,
    rotate,
    type Vec,
} from "thug2-level-converter-core/level_port/thug2_skeleton.ts";
import { modelPose, type Pose, type Retarget } from "./retarget.ts";

const SKIN_BASE_STRIDE = 32; // (a skinned vertex without its uvs - thug2_scene.ts)

export interface Rebind {
    // per source bone: the target bone its vertices go to (-1: none - an unmapped bone without a mapped ancestor)
    targetOf: number[];
    // per source bone: the source bone whose bind joint its vertices are measured from (itself, or the mapped ancestor)
    measuredFrom: number[];
    // per source bone with a target bone: the source bones whose joints' moves (bind -> Q) move its vertices - its own
    // and its mapped children's
    near: number[][];
    moved: Vec[]; // per source bone: P_Q[its target bone] - P_s (0 for a bone without a target)
    bind: Pose; // source model pose (bind)
    q: Pose; // target model pose Q
    rest: Pose; // target model rest pose
    turn: Quat[]; // per target bone: R_T * inv(R_Q)
}

// The rebind of `retarget`'s source skeleton in bind pose `bindLocal` (local rotations / translations, Hamilton).
export function makeRebind(retarget: Retarget, bindLocal: readonly { q: Quat; t: Vec }[]): Rebind {
    const source = retarget.source;
    const target = retarget.target;
    const direct = source.ids.map(() => -1);
    retarget.map.rules.forEach((r, t) => {
        if (r.kind === "map" && direct[r.source] === -1) direct[r.source] = t;
    });
    const targetOf: number[] = [];
    const measuredFrom: number[] = [];
    source.parents.forEach((_, b) => {
        let a = b;
        while (a >= 0 && direct[a] === -1) a = source.parents[a]!;
        targetOf.push(a < 0 ? -1 : direct[a]!);
        measuredFrom.push(a < 0 ? b : a);
    });
    const bind = modelPose(source.parents, bindLocal);
    const q = modelPose(target.parents, retarget.pose(bindLocal));
    const rest = modelPose(target.parents, target.rest);
    const turn = target.ids.map((_, t) => normalize(qmul(rest.q[t]!, conj(q.q[t]!))));
    const near = source.ids.map((_, b): number[] => (direct[b] === -1 ? [] : [b]));
    source.parents.forEach((parent, b) => {
        if (direct[b] !== -1 && parent >= 0) near[measuredFrom[parent]!]?.push(b);
    });
    const moved = source.ids.map((_, b): Vec => (direct[b] === -1 ? [0, 0, 0] : sub(q.p[direct[b]!]!, bind.p[b]!)));
    return { targetOf, measuredFrom, near, moved, bind, q, rest, turn };
}

const sub = (a: readonly number[], b: readonly number[]): Vec => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const add = (a: readonly number[], b: readonly number[]): Vec => [a[0]! + b[0]!, a[1]! + b[1]!, a[2]! + b[2]!];

// A vertex of source bone `b` (bind pose) in pose Q: moved as the joints near it moved (b's mapped joint and its mapped
// children's, by inverse square distance).
export function atQ(r: Rebind, b: number, position: readonly number[]): Vec {
    const from = r.measuredFrom[b]!;
    const joints = r.near[from] ?? [];
    let move: Vec = [0, 0, 0];
    let total = 0;
    for (const k of joints) {
        const d = sub(position, r.bind.p[k]!);
        const a = 1 / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] + 1e-6);
        move = add(
            move,
            r.moved[k]!.map((x) => x * a),
        );
        total += a;
    }
    return add(position, total > 0 ? move.map((x) => x / total) : (r.moved[from] ?? [0, 0, 0]));
}

// One vertex's position and normal for source bone `b`, in the target's rest pose, and its target bone.
export function placeOnTarget(
    r: Rebind,
    b: number,
    position: readonly number[],
    normal: readonly number[],
): {
    bone: number;
    position: Vec;
    normal: Vec;
} {
    const t = r.targetOf[b];
    if (t === undefined || t < 0) throw new FormatError(`rebind: source bone ${b} has no target bone`);
    const offset = sub(atQ(r, b, position), r.q.p[t]!);
    return {
        bone: t,
        position: add(r.rest.p[t]!, rotate(r.turn[t]!, offset)),
        normal: rotate(r.turn[t]!, [normal[0]!, normal[1]!, normal[2]!]),
    };
}

export interface RebindStats {
    vertices: number;
    // the largest distance a vertex moved (units) and the mean
    worst: number;
    mean: number;
}

// The weights of a vertex's target bones (any number, any total) as THUG2 skins with them (render_pc get_skin, from
// MeshRef::set_up_skinning's unpacking): at most three bones, their three weights explicit (no fourth from what is
// left), and the packed fields read SIGNED - 11 / 11 bits / 1023 and 10 bits / 511 - so a weight packed past 1 (1024)
// reads -1: the vertex turned through the model's origin (round T4SKIN: two source weights merged onto one target bone
// summed to 1.001 - THPS4's parts' spikes to the ground and black, inside-out faces). The three heaviest kept, in the
// vertex's order, scaled to sum to 1 and quantised as the fields hold them: the first two n / 1023, the third what is
// left of 1 in / 511 steps - so the sum the engine reads is 1 (to 1/1022) and no field reaches its sign bit.
export function engineWeights(entries: readonly (readonly [number, number])[]): { bones: number[]; weights: number[] } {
    const kept = entries
        .map(([bone, w], i) => ({ bone, w, i }))
        .filter((e) => e.w > 0)
        .sort((a, b) => b.w - a.w || a.i - b.i)
        .slice(0, 3)
        .sort((a, b) => a.i - b.i);
    if (!kept.length) throw new FormatError("rebind: a vertex without a weighted bone");
    const total = kept.reduce((a, e) => a + e.w, 0);
    const q0 = kept.length === 1 ? 1023 : Math.min(1023, Math.round((kept[0]!.w / total) * 1023));
    const q1 =
        kept.length === 1
            ? 0
            : kept.length === 2
              ? 1023 - q0
              : Math.min(1023 - q0, Math.round((kept[1]!.w / total) * 1023));
    const q2 = kept.length === 3 ? Math.round(((1023 - q0 - q1) / 1023) * 511) : 0;
    const bones = kept.map((e) => e.bone);
    while (bones.length < 4) bones.push(bones[0]!);
    return { bones, weights: [q0 / 1023, q1 / 1023, q2 / 511] };
}

// A vertex's pose-Q position (its weights' own, blended - v_Q above).
function toQ(r: Rebind, v: thug2Scene.SkinVertex, total: number): Vec {
    let q: Vec = [0, 0, 0];
    v.weights.forEach((w, i) => {
        if (w <= 0) return;
        const b = v.bones[i]!;
        const t = r.targetOf[b];
        if (t === undefined || t < 0) throw new FormatError(`rebind: source bone ${b} has no target bone`);
        const at = atQ(r, b, v.position);
        q = add(
            q,
            at.map((x) => (x * w) / total),
        );
    });
    return q;
}

// 3x3 rotation matrix of a quaternion (x, y, z, w), row-major.
function matrix(q: Quat): number[] {
    const [x, y, z, w] = q;
    return [
        1 - 2 * (y * y + z * z),
        2 * (x * y - z * w),
        2 * (x * z + y * w),
        2 * (x * y + z * w),
        1 - 2 * (x * x + z * z),
        2 * (y * z - x * w),
        2 * (x * z - y * w),
        2 * (y * z + x * w),
        1 - 2 * (x * x + y * y),
    ];
}
const apply = (m: readonly number[], v: readonly number[]): Vec => [
    m[0]! * v[0]! + m[1]! * v[1]! + m[2]! * v[2]!,
    m[3]! * v[0]! + m[4]! * v[1]! + m[5]! * v[2]!,
    m[6]! * v[0]! + m[7]! * v[1]! + m[8]! * v[2]!,
];
function inverse3(m: readonly number[]): number[] {
    const [a, b, c, d, e, f, g, h, i] = m as [number, number, number, number, number, number, number, number, number];
    const A = e * i - f * h;
    const B = f * g - d * i;
    const C = d * h - e * g;
    const det = a * A + b * B + c * C;
    if (Math.abs(det) < 1e-6) throw new FormatError("rebind: a vertex's bones turn too far apart to skin it back");
    return [
        A / det,
        (c * h - b * i) / det,
        (b * f - c * e) / det,
        B / det,
        (a * i - c * g) / det,
        (c * d - a * f) / det,
        C / det,
        (b * g - a * h) / det,
        (a * e - b * d) / det,
    ];
}

// The rest-pose position and normal THUG2's skinning (weights `weights` on `bones`, as engineWeights gives them) takes
// to `vQ` / `nQ` in pose Q.
function unblend(r: Rebind, bones: readonly number[], weights: readonly number[], vQ: Vec, nQ: Vec): [Vec, Vec] {
    const A = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    let c: Vec = [0, 0, 0];
    weights.forEach((w, i) => {
        if (w <= 0) return;
        const j = bones[i]!;
        const m = matrix(conj(r.turn[j]!));
        m.forEach((x, k) => {
            A[k] = A[k]! + w * x;
        });
        c = add(
            c,
            sub(r.q.p[j]!, apply(m, r.rest.p[j]!)).map((x) => x * w),
        );
    });
    const inv = inverse3(A);
    return [apply(inv, sub(vQ, c)), apply(inv, nQ)];
}

// A skinned THUG2 scene whose vertices carry the SOURCE skeleton's bone numbers (a converter's toThug2Skin output),
// re-skinned onto the target skeleton.
export function rebindScene(scene: thug2Scene.Scene, r: Rebind, stats?: RebindStats): thug2Scene.Scene {
    const sectors = scene.sectors.map((s) => {
        const meshes = s.meshes.map((mesh) => {
            const vertices = thug2Scene.readSkinVertices(mesh).map((v): thug2Scene.SkinVertex => {
                const total = v.weights.reduce((a, w) => a + w, 0) || 1;
                let p: Vec = [0, 0, 0];
                let n: Vec = [0, 0, 0];
                const merged = new Map<number, number>(); // target bone -> weight, in the vertex's order
                v.weights.forEach((w, i) => {
                    if (w <= 0) return;
                    const placed = placeOnTarget(r, v.bones[i]!, v.position, v.normal);
                    const k = w / total;
                    p = add(
                        p,
                        placed.position.map((x) => x * k),
                    );
                    n = add(
                        n,
                        placed.normal.map((x) => x * k),
                    );
                    merged.set(placed.bone, (merged.get(placed.bone) ?? 0) + w);
                });
                if (merged.size === 0) {
                    const placed = placeOnTarget(r, v.bones[0]!, v.position, v.normal);
                    p = placed.position;
                    n = placed.normal;
                    merged.set(placed.bone, 1);
                }
                const { bones, weights } = engineWeights([...merged]);
                if (merged.size > 1)
                    [p, n] = unblend(r, bones, weights, toQ(r, v, total), [v.normal[0]!, v.normal[1]!, v.normal[2]!]);
                const nl = Math.hypot(...n) || 1;
                if (stats) {
                    const d = Math.hypot(...sub(p, v.position));
                    stats.worst = Math.max(stats.worst, d);
                    stats.mean += d;
                    stats.vertices++;
                }
                return {
                    ...v,
                    position: p,
                    normal: n.map((x) => x / nl),
                    bones,
                    weights,
                };
            });
            const [lo, hi, center, radius] = geometry.bounds(vertices.map((x) => x.position));
            const parts: thug2Scene.SkinMesh = {
                sphere: [...center, radius],
                bbox: [...lo, ...hi],
                flags: mesh.flags,
                material: mesh.material,
                vertices,
                uvSets: (mesh.stride - SKIN_BASE_STRIDE) / 8,
                strip: mesh.strips[0]!,
                lod: mesh.lods[0]!,
                pixelShader: mesh.pixelShader,
            };
            if (mesh.psValue !== undefined) parts.psValue = mesh.psValue;
            if (mesh.psData !== undefined) parts.psData = mesh.psData;
            return thug2Scene.skinnedMesh(parts);
        });
        const all = meshes.flatMap((m) => thug2Scene.readSkinVertices(m).map((v) => v.position));
        if (!all.length) return { ...s, meshes };
        const [lo, hi, center, radius] = geometry.bounds(all);
        return { ...s, meshes, bbox: [...lo, ...hi], sphere: [...center, radius] };
    });
    return { ...scene, sectors };
}
