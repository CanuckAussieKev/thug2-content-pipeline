// NOT ORIGINAL - skeletal animation retargeting: an animation made for one skeleton played on another (THPS4's skater
// clips on THUG2's THPS6_Human - thps4_skater/convert.ts). General: two skeletons (parents and rest poses), a bone map by
// the bones' names, and the clip's keys; nothing here knows a game.
//
// How a pose carries over, per sample time (the union of the source's key times):
//   - the source pose in model space (each bone's rotation and position, down the hierarchy);
//   - a mapped target bone takes its source bone's model-space rotation, corrected once for the two rest poses:
//         W_t = W_s * inv(R_s) * A * R_t
//     R_s / R_t the bones' rest rotations in model space; A the smallest rotation turning the target bone's rest
//     direction (towards its mapped child) onto the source bone's - so a bone points where its source bone points even
//     where the rest poses differ (THPS4's legs rest splayed, THUG2's straight), and turns about itself as the source
//     does. Without a mapped child (a hand's last joint, the head) A is the identity;
//   - an unmapped target bone keeps its rest rotation under its (moving) parent - or `follow`s a mapped bone part way
//     (THUG2's shoulder: half of its sibling bicep's turn from rest, as THUG2's own animations move it);
//   - positions: each bone keeps its target rest offset from its parent (the target's own proportions), except the
//     bones marked `carry` (the hips, the board - the root's children: what the clips move), which follow their source
//     bone in model space: "scale" (the hips) at the source's position times the ratio of the two rest positions'
//     distances from the origin (a shorter skeleton's hips sit lower: P_t = P_s * |PR_t| / |PR_s|), "offset" (the
//     board, on the ground in both) moved as the source moved from rest (P_t = PR_t + P_s - PR_s);
//   - the target pose back to local keys (rotation and translation per bone per sample).
// poseError() measures the result: per mapped bone with a mapped child, the angle between the source's and the target's
// model-space bone directions (0 where the pose carried over exactly).

import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import {
    conj,
    IDENTITY,
    normalize,
    type Quat,
    qmul,
    rotate,
    type Vec,
} from "thug2-level-converter-core/level_port/thug2_skeleton.ts";

export interface Skeleton {
    ids: number[]; // the bones' name checksums
    parents: number[]; // -1: the root
    rest: { q: Quat; t: Vec }[]; // local (Hamilton), relative to the parent
}

// A clip: per bone its keys (time in frames; rotations Hamilton, local; translations local).
export interface Clip {
    duration: number; // seconds
    rotations: { time: number; q: Quat }[][];
    translations: { time: number; t: Vec }[][];
}

// Per target bone: where its pose comes from.
export type BoneRule =
    | { kind: "map"; source: number; carry: Carry | null }
    | { kind: "rest" }
    | { kind: "follow"; bone: number; fraction: number }; // part of target bone `bone`'s local turn from rest

export type Carry = "scale" | "offset";

export interface BoneMap {
    rules: BoneRule[]; // per target bone
}

// A map by names: target bone name -> source bone name (or { follow, fraction }); the others rest. `carry`: the target
// bones whose positions follow their source's. Throws on a name not in its skeleton.
export function mapByName(
    source: Skeleton,
    target: Skeleton,
    names: Readonly<Record<string, string | { follow: string; fraction: number }>>,
    carry: Readonly<Record<string, Carry>> = {},
): BoneMap {
    const find = (s: Skeleton, name: string, which: string): number => {
        const i = s.ids.indexOf(checksum(name));
        if (i < 0) throw new FormatError(`retarget: the ${which} skeleton has no bone ${name}`);
        return i;
    };
    const rules: BoneRule[] = target.ids.map(() => ({ kind: "rest" }));
    const carried = new Map(Object.entries(carry).map(([n, c]) => [find(target, n, "target"), c] as const));
    for (const [to, from] of Object.entries(names)) {
        const t = find(target, to, "target");
        rules[t] =
            typeof from === "string"
                ? { kind: "map", source: find(source, from, "source"), carry: carried.get(t) ?? null }
                : { kind: "follow", bone: find(target, from.follow, "target"), fraction: from.fraction };
    }
    for (const t of carried.keys())
        if (rules[t]!.kind !== "map") throw new FormatError(`retarget: carried bone ${t} unmapped`);
    checkHierarchy(source, target, rules);
    return { rules };
}

// Each target bone from the source bone of the same name (the others at rest); a bone hung straight from the root in
// both skeletons carries its clip's positions (menu_level/career_cas.ts thug1Retarget; retarget/thug1_skater.ts the other way).
export function sameNameRules(source: Skeleton, target: Skeleton): BoneRule[] {
    const fromRoot = (s: Skeleton, b: number): boolean => {
        const parent = s.parents[b]!;
        return parent >= 0 && s.parents[parent]! < 0;
    };
    return target.ids.map((id, b) => {
        const s = source.ids.indexOf(id);
        if (s < 0) return { kind: "rest" };
        return { kind: "map", source: s, carry: fromRoot(target, b) && fromRoot(source, s) ? "scale" : null };
    });
}

// The mapped bones must keep their order: a mapped target bone's nearest mapped ancestor maps to an ancestor of its
// source bone (else the map crosses the limbs).
export function checkHierarchy(source: Skeleton, target: Skeleton, rules: readonly BoneRule[]): void {
    const ancestors = (s: Skeleton, b: number): Set<number> => {
        const out = new Set<number>();
        for (let p = s.parents[b]!; p >= 0; p = s.parents[p]!) out.add(p);
        return out;
    };
    rules.forEach((r, b) => {
        if (r.kind !== "map") return;
        let p = target.parents[b]!;
        while (p >= 0 && rules[p]!.kind !== "map") p = target.parents[p]!;
        if (p < 0) return;
        const up = rules[p] as { source: number };
        if (!ancestors(source, r.source).has(up.source))
            throw new FormatError(`retarget: target bone ${b} maps under ${up.source}, not an ancestor of ${r.source}`);
    });
}

// --- maths ---------------------------------------------------------------------------------------------------------

export function slerp(a: Quat, b: Quat, f: number): Quat {
    let [x, y, z, w] = b;
    let d = a[0] * x + a[1] * y + a[2] * z + a[3] * w;
    if (d < 0) {
        x = -x;
        y = -y;
        z = -z;
        w = -w;
        d = -d;
    }
    if (d > 0.9995)
        return normalize([a[0] + (x - a[0]) * f, a[1] + (y - a[1]) * f, a[2] + (z - a[2]) * f, a[3] + (w - a[3]) * f]);
    const th = Math.acos(Math.min(1, d));
    const s = Math.sin(th);
    const ka = Math.sin((1 - f) * th) / s;
    const kb = Math.sin(f * th) / s;
    return [a[0] * ka + x * kb, a[1] * ka + y * kb, a[2] * ka + z * kb, a[3] * ka + w * kb];
}

// The smallest rotation turning direction u onto v (both non-zero).
export function between(u: Vec, v: Vec): Quat {
    const nu = Math.hypot(...u);
    const nv = Math.hypot(...v);
    const a: Vec = [u[0] / nu, u[1] / nu, u[2] / nu];
    const b: Vec = [v[0] / nv, v[1] / nv, v[2] / nv];
    const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    if (d < -0.999999) {
        // opposite: half a turn about any axis square to u
        const axis: Vec = Math.abs(a[0]) < 0.9 ? [0, -a[2], a[1]] : [-a[2], 0, a[0]];
        const n = Math.hypot(...axis);
        return [axis[0] / n, axis[1] / n, axis[2] / n, 0];
    }
    const c: Vec = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    return normalize([c[0], c[1], c[2], 1 + d]);
}

const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export interface Pose {
    q: Quat[]; // model space
    p: Vec[];
}

// Local rotations / translations down the hierarchy into model space (parents come before their children).
export function modelPose(parents: readonly number[], local: readonly { q: Quat; t: Vec }[]): Pose {
    const q: Quat[] = [];
    const p: Vec[] = [];
    parents.forEach((parent, b) => {
        if (parent >= b) throw new FormatError(`retarget: bone ${b}'s parent ${parent} comes after it`);
        const l = local[b]!;
        if (parent < 0) {
            q.push(normalize(l.q));
            p.push([...l.t]);
        } else {
            q.push(normalize(qmul(q[parent]!, l.q)));
            p.push(add(p[parent]!, rotate(q[parent]!, l.t)));
        }
    });
    return { q, p };
}

// A clip's local pose at `frame` (each bone's keys interpolated; a bone without keys holds its rest).
export function sample(clip: Clip, rest: readonly { q: Quat; t: Vec }[], frame: number): { q: Quat; t: Vec }[] {
    return rest.map((r, b) => {
        const rk = clip.rotations[b] ?? [];
        const tk = clip.translations[b] ?? [];
        let q = r.q;
        if (rk.length) {
            let i = 0;
            while (i + 1 < rk.length && rk[i + 1]!.time <= frame) i++;
            const k = rk[i]!;
            const n = rk[i + 1];
            q = n === undefined || frame <= k.time ? k.q : slerp(k.q, n.q, (frame - k.time) / (n.time - k.time));
        }
        let t = r.t;
        if (tk.length) {
            let i = 0;
            while (i + 1 < tk.length && tk[i + 1]!.time <= frame) i++;
            const k = tk[i]!;
            const n = tk[i + 1];
            if (n === undefined || frame <= k.time) t = k.t;
            else {
                const f = (frame - k.time) / (n.time - k.time);
                t = [k.t[0] + (n.t[0] - k.t[0]) * f, k.t[1] + (n.t[1] - k.t[1]) * f, k.t[2] + (n.t[2] - k.t[2]) * f];
            }
        }
        return { q, t };
    });
}

// --- the retarget ----------------------------------------------------------------------------------------------------

// Each bone's first child whose rule is a map (the direction its rest pose is aligned by), or -1. A carried child
// doesn't count: its position is its own, not a bone length.
function mappedChild(s: Skeleton, rules: readonly BoneRule[], b: number): number {
    for (let c = 0; c < s.parents.length; c++) {
        const r = rules[c]!;
        if (s.parents[c] === b && r.kind === "map" && !r.carry) return c;
    }
    return -1;
}

export class Retarget {
    readonly source: Skeleton;
    readonly target: Skeleton;
    readonly map: BoneMap;
    private readonly restS: Pose;
    private readonly restT: Pose;
    private readonly correction: Quat[]; // per mapped target bone: inv(R_s) * A * R_t
    readonly aligned: number[]; // per target bone: its mapped child used for A (-1: none)

    constructor(source: Skeleton, target: Skeleton, map: BoneMap) {
        this.source = source;
        this.target = target;
        this.map = map;
        this.restS = modelPose(source.parents, source.rest);
        this.restT = modelPose(target.parents, target.rest);
        this.aligned = target.ids.map(() => -1);
        this.correction = map.rules.map((r, b) => {
            if (r.kind !== "map") return IDENTITY;
            let a: Quat = IDENTITY;
            const child = mappedChild(target, map.rules, b);
            if (child >= 0) {
                const sc = (map.rules[child] as { source: number }).source;
                const dt = sub(this.restT.p[child]!, this.restT.p[b]!);
                const ds = sub(this.restS.p[sc]!, this.restS.p[r.source]!);
                if (Math.hypot(...dt) > 1e-3 && Math.hypot(...ds) > 1e-3) {
                    a = between(dt, ds);
                    this.aligned[b] = child;
                }
            }
            return normalize(qmul(qmul(conj(this.restS.q[r.source]!), a), this.restT.q[b]!));
        });
    }

    // The target's local pose for a source local pose.
    pose(sourceLocal: readonly { q: Quat; t: Vec }[]): { q: Quat; t: Vec }[] {
        const s = modelPose(this.source.parents, sourceLocal);
        const t = this.target;
        const wq: Quat[] = [];
        const wp: Vec[] = [];
        const local: { q: Quat; t: Vec }[] = [];
        const rules = this.map.rules;
        // rotations first (a `follow` rule reads its bone's local turn, which may come later: two passes)
        const localQ: Quat[] = [];
        t.parents.forEach((parent, b) => {
            const r = rules[b]!;
            const parentQ = parent < 0 ? IDENTITY : wq[parent]!;
            let q: Quat;
            if (r.kind === "map") q = normalize(qmul(s.q[r.source]!, this.correction[b]!));
            else q = normalize(qmul(parentQ, t.rest[b]!.q));
            wq.push(q);
            localQ.push(normalize(qmul(conj(parentQ), q)));
        });
        rules.forEach((r, b) => {
            if (r.kind !== "follow") return;
            const turn = qmul(localQ[r.bone]!, conj(t.rest[r.bone]!.q));
            localQ[b] = normalize(qmul(slerp(IDENTITY, turn, r.fraction), t.rest[b]!.q));
        });
        // model rotations again with the followers' turns (their children hang off them)
        const q2: Quat[] = [];
        t.parents.forEach((parent, b) => {
            const r = rules[b]!;
            if (r.kind === "map") q2.push(wq[b]!);
            else q2.push(normalize(qmul(parent < 0 ? IDENTITY : q2[parent]!, localQ[b]!)));
            if (parent >= 0 && r.kind === "map") localQ[b] = normalize(qmul(conj(q2[parent]!), q2[b]!));
        });
        t.parents.forEach((parent, b) => {
            const r = rules[b]!;
            let p: Vec;
            if (r.kind === "map" && r.carry === "offset")
                p = add(this.restT.p[b]!, sub(s.p[r.source]!, this.restS.p[r.source]!));
            else if (r.kind === "map" && r.carry === "scale") {
                const k = Math.hypot(...this.restT.p[b]!) / (Math.hypot(...this.restS.p[r.source]!) || 1);
                p = [s.p[r.source]![0] * k, s.p[r.source]![1] * k, s.p[r.source]![2] * k];
            } else if (parent < 0) p = [...t.rest[b]!.t];
            else p = add(wp[parent]!, rotate(q2[parent]!, t.rest[b]!.t));
            wp.push(p);
            const lt: Vec = parent < 0 ? p : rotate(conj(q2[parent]!), sub(p, wp[parent]!));
            local.push({ q: localQ[b]!, t: lt });
        });
        return local;
    }

    // The whole clip: keys at the union of the source's key times (frames).
    clip(src: Clip): Clip {
        const times = new Set<number>([0]);
        for (const keys of [...src.rotations, ...src.translations]) for (const k of keys) times.add(k.time);
        const frames = [...times].sort((a, b) => a - b);
        const rotations: Clip["rotations"] = this.target.ids.map(() => []);
        const translations: Clip["translations"] = this.target.ids.map(() => []);
        for (const f of frames) {
            const pose = this.pose(sample(src, this.source.rest, f));
            pose.forEach((l, b) => {
                const prev = rotations[b]!.at(-1);
                // (keep the hemisphere of the previous key: no flips through the long way round)
                const q =
                    prev && prev.q[0] * l.q[0] + prev.q[1] * l.q[1] + prev.q[2] * l.q[2] + prev.q[3] * l.q[3] < 0
                        ? ([-l.q[0], -l.q[1], -l.q[2], -l.q[3]] as Quat)
                        : l.q;
                rotations[b]!.push({ time: f, q });
                translations[b]!.push({ time: f, t: l.t });
            });
        }
        return { duration: src.duration, rotations, translations: translations.map(dropStill) };
    }

    // Per mapped target bone with a mapped child, the largest angle (degrees) between the source's and the target's
    // model-space bone directions over the clip's sample times - and the mean over all.
    poseError(src: Clip, out: Clip): { worst: number; bone: number; mean: number } {
        const frames = [...new Set(out.rotations.flatMap((k) => k.map((x) => x.time)))].sort((a, b) => a - b);
        let worst = 0;
        let bone = -1;
        let sum = 0;
        let n = 0;
        for (const f of frames) {
            const s = modelPose(this.source.parents, sample(src, this.source.rest, f));
            const t = modelPose(this.target.parents, sample(out, this.target.rest, f));
            this.aligned.forEach((child, b) => {
                if (child < 0) return;
                const r = this.map.rules[b] as { source: number };
                const sc = (this.map.rules[child] as { source: number }).source;
                const u = sub(t.p[child]!, t.p[b]!);
                const v = sub(s.p[sc]!, s.p[r.source]!);
                const c = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v));
                const deg = (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
                sum += deg;
                n++;
                if (deg > worst) {
                    worst = deg;
                    bone = b;
                }
            });
        }
        return { worst, bone, mean: n ? sum / n : 0 };
    }
}

// A translation track that never moves: its first key only.
function dropStill(keys: { time: number; t: Vec }[]): { time: number; t: Vec }[] {
    const first = keys[0];
    if (first === undefined) return keys;
    const still = keys.every((k) => Math.hypot(...sub(k.t, first.t)) < 1e-3);
    return still ? [first] : keys;
}
