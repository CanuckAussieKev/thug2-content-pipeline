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
//     offset from t's joint in Q as from b's joint in the bind pose: v_Q = P_Q[t] + (v - P_s[b]) - so it turns about
//     t as it turned about b, and sits at the target's proportions;
//   - then into the target's rest pose (what THUG2's skinning takes vertices in): v' = P_T[t] + R_T[t] * inv(R_Q[t]) *
//     (v_Q - P_Q[t]); normals turned by the same R_T[t] * inv(R_Q[t]);
//   - a vertex with several weights: each weight's v' blended (the weights and their order kept; two weights that end up
//     on one target bone merged).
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
    return { targetOf, measuredFrom, bind, q, rest, turn };
}

const sub = (a: readonly number[], b: readonly number[]): Vec => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const add = (a: readonly number[], b: readonly number[]): Vec => [a[0]! + b[0]!, a[1]! + b[1]!, a[2]! + b[2]!];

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
    const from = r.measuredFrom[b]!;
    const offset = sub(position, r.bind.p[from]!);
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
                const nl = Math.hypot(...n) || 1;
                const { bones, weights } = engineWeights([...merged]);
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
