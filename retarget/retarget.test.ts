// NOT ORIGINAL - tests of the retarget (synthetic skeletons, no game data).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import type { Quat, Vec } from "thug2-level-converter-core/level_port/thug2_skeleton.ts";
import { between, type Clip, mapByName, modelPose, Retarget, type Skeleton, sample, slerp } from "./retarget.ts";

const axisAngle = (axis: Vec, deg: number): Quat => {
    const h = (deg * Math.PI) / 360;
    const n = Math.hypot(...axis);
    return [(axis[0] / n) * Math.sin(h), (axis[1] / n) * Math.sin(h), (axis[2] / n) * Math.sin(h), Math.cos(h)];
};
const I: Quat = [0, 0, 0, 1];
const near = (a: readonly number[], b: readonly number[], eps = 1e-6): void => {
    a.forEach((v, i) => {
        assert.ok(Math.abs(v - b[i]!) < eps, `${a.join(",")} vs ${b.join(",")}`);
    });
};

// root -> hip -> knee -> foot: the source's leg rests splayed 30 degrees, the target's straight and longer.
const skeleton = (names: string[], rest: { q: Quat; t: Vec }[]): Skeleton => ({
    ids: names.map(checksum),
    parents: [-1, 0, 1, 2],
    rest,
});
const source = skeleton(
    ["s_root", "s_hip", "s_knee", "s_foot"],
    [
        { q: I, t: [0, 40, 0] },
        { q: axisAngle([0, 0, 1], 30), t: [4, 0, 0] },
        { q: I, t: [0, -18, 0] },
        { q: I, t: [0, -18, 0] },
    ],
);
const target = skeleton(
    ["t_root", "t_hip", "t_knee", "t_foot"],
    [
        { q: I, t: [0, 0, 0] },
        { q: I, t: [4, 38, 0] },
        { q: I, t: [0, -20, 0] },
        { q: I, t: [0, -19, 0] },
    ],
);
const map = (): ReturnType<typeof mapByName> =>
    mapByName(source, target, { t_root: "s_root", t_hip: "s_hip", t_knee: "s_knee", t_foot: "s_foot" });

test("between turns a direction onto another", () => {
    const q = between([1, 0, 0], [0, 1, 0]);
    near(
        modelPose(
            [-1, 0],
            [
                { q, t: [0, 0, 0] },
                { q: I, t: [1, 0, 0] },
            ],
        ).p[1]!,
        [0, 1, 0],
    );
    near(slerp(I, axisAngle([0, 1, 0], 90), 0.5), axisAngle([0, 1, 0], 45));
});

test("the rest pose carries over as the source's leg direction", () => {
    const r = new Retarget(source, target, map());
    const pose = r.pose(source.rest);
    const s = modelPose(source.parents, source.rest);
    const t = modelPose(target.parents, pose);
    // the target's thigh points where the source's does, at the target's own length
    const ds = [s.p[2]![0] - s.p[1]![0], s.p[2]![1] - s.p[1]![1], s.p[2]![2] - s.p[1]![2]];
    const dt = [t.p[2]![0] - t.p[1]![0], t.p[2]![1] - t.p[1]![1], t.p[2]![2] - t.p[1]![2]];
    near(
        dt.map((v) => v / 20),
        ds.map((v) => v / 18),
    );
});

test("a bent knee over a clip: no pose error, keys at the source's times", () => {
    const clip: Clip = {
        duration: 1,
        rotations: [
            [{ time: 0, q: I }],
            [{ time: 0, q: axisAngle([0, 0, 1], 30) }],
            [
                { time: 0, q: I },
                { time: 30, q: axisAngle([1, 0, 0], 60) },
                { time: 60, q: I },
            ],
            [],
        ],
        translations: [[{ time: 0, t: [0, 40, 0] }], [], [], []],
    };
    const r = new Retarget(source, target, map());
    const out = r.clip(clip);
    assert.deepEqual(
        out.rotations[2]!.map((k) => k.time),
        [0, 30, 60],
    );
    const e = r.poseError(clip, out);
    assert.ok(e.worst < 1e-4, `worst ${e.worst}`); // (degrees: float rounding only)
    // the still bones keep one translation key
    assert.equal(out.translations[3]!.length, 1);
    near(sample(out, target.rest, 0)[3]!.t, [0, -19, 0]);
});

test("carried hips follow the source, scaled or offset", () => {
    const clip: Clip = {
        duration: 1,
        rotations: [[], [], [], []],
        translations: [[{ time: 0, t: [0, 20, 0] }], [], [], []],
    };
    const scaled = new Retarget(
        source,
        target,
        mapByName(source, target, { t_root: "s_root", t_hip: "s_hip" }, { t_hip: "scale" }),
    );
    const hip = (r: Retarget): Vec => modelPose(target.parents, r.pose(sample(clip, source.rest, 0))).p[1]!;
    // source hip at (4, 20): scaled by |(4,38)| / |(4,40)|
    const k = Math.hypot(4, 38) / Math.hypot(4, 40);
    near(hip(scaled), [4 * k, 20 * k, 0]);
    const offset = new Retarget(
        source,
        target,
        mapByName(source, target, { t_root: "s_root", t_hip: "s_hip" }, { t_hip: "offset" }),
    );
    near(hip(offset), [4, 18, 0]);
});

test("a map across limbs is refused", () => {
    assert.throws(() => mapByName(source, target, { t_hip: "s_knee", t_knee: "s_hip" }));
});

test("a follower takes part of its bone's turn", () => {
    const three: Skeleton = {
        ids: ["a", "b", "c"].map(checksum),
        parents: [-1, 0, 0],
        rest: [
            { q: I, t: [0, 0, 0] },
            { q: I, t: [1, 0, 0] },
            { q: I, t: [1, 0, 0] },
        ],
    };
    const r = new Retarget(
        three,
        three,
        mapByName(three, three, { a: "a", b: "b", c: { follow: "b", fraction: 0.5 } }),
    );
    const pose = r.pose([three.rest[0]!, { q: axisAngle([0, 0, 1], 80), t: [1, 0, 0] }, three.rest[2]!]);
    near(pose[2]!.q, axisAngle([0, 0, 1], 40));
});
