// NOT ORIGINAL - tests of the career skater's own skeleton's pieces (synthetic data, no game files).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { readSkeleton, writeAnim } from "thug2-level-converter-core/level_port/thug2_skeleton.ts";
import type { Clip, Skeleton } from "../retarget/retarget.ts";
import * as ska from "../thaw_bmx/ska.ts";
import { FLAG_PARTIAL, keepOrder, ourIds, reduceKeys, withPartial, writeSkeletonIds } from "./own_skeleton.ts";

test("writeSkeletonIds: THUG2's skeleton layout, read back by core's reader", () => {
    const ids = [checksum("root"), checksum("hip"), 0x12345678];
    const rest = [
        { q: [0, 0, 0, 1] as [number, number, number, number], t: [0, 1, 0] as [number, number, number] },
        { q: [0, 0.6, 0, 0.8] as [number, number, number, number], t: [2, 0, 0] as [number, number, number] },
        { q: [0, 0, 0, 1] as [number, number, number, number], t: [0, 0, 3] as [number, number, number] },
    ];
    const bytes = writeSkeletonIds(ids, [-1, 0, 1], [-1, -1, -1], rest);
    const back = readSkeleton(bytes);
    assert.deepEqual(back.parents, [-1, 0, 1]);
    assert.ok(Math.abs(back.rest[1]!.q[1] - 0.6) < 1e-6);
    assert.deepEqual(back.rest[2]!.t, [0, 0, 3]);
    assert.equal(bytes.readUInt32LE(12 + 8), 0x12345678);
});

test("withPartial: the flag and a bit per bone, the keys still readable", () => {
    const track = { rotations: [{ time: 0, q: [0, 0, 0, 1] as [number, number, number, number] }], translations: [] };
    const anim = writeAnim(1, [track, track, track]);
    const partial = withPartial(anim, [false, true, true]);
    assert.ok((partial.readUInt32LE(4) & FLAG_PARTIAL) !== 0);
    const read = ska.readSka(partial, "thug2", { q: Buffer.alloc(2048), t: Buffer.alloc(2048) }, "p");
    assert.deepEqual(read.partial, { count: 3, bits: [6] });
    assert.equal(read.rotations.length, 3);
    assert.throws(() => withPartial(anim, [true]));
});

test("keepOrder: a mapping that crosses the other's limb order is left out", () => {
    // source: arm -> wrist -> palm; target: arm -> {wrist (a twist leaf), palm}
    const s: Skeleton = { ids: ["arm", "wrist", "palm"].map(checksum), parents: [-1, 0, 1], rest: [] };
    const t: Skeleton = { ids: ["t_arm", "t_wrist", "t_palm"].map(checksum), parents: [-1, 0, 0], rest: [] };
    assert.deepEqual(keepOrder(s, t, { t_arm: "arm", t_wrist: "wrist", t_palm: "palm" }), {
        t_arm: "arm",
        t_wrist: "wrist",
        t_palm: "palm",
    });
    const t2: Skeleton = { ids: ["t_arm", "t_wrist", "t_palm"].map(checksum), parents: [-1, 2, 0], rest: [] };
    // (t2's wrist under its palm: the source's palm is under its wrist, so the palm's mapping goes)
    assert.deepEqual(keepOrder(s, t2, { t_arm: "arm", t_wrist: "wrist", t_palm: "palm" }), {
        t_arm: "arm",
        t_wrist: "wrist",
    });
});

test("reduceKeys: keys on the slerp between their neighbours are left out, turns kept", () => {
    const turn = (deg: number): [number, number, number, number] => [
        0,
        Math.sin((deg * Math.PI) / 360),
        0,
        Math.cos((deg * Math.PI) / 360),
    ];
    const clip: Clip = {
        duration: 4,
        rotations: [[0, 1, 2, 3, 4].map((i) => ({ time: i, q: turn(i < 3 ? i * 10 : 20) }))],
        translations: [[0, 1, 2].map((i) => ({ time: i, t: [i, 0, 0] as [number, number, number] }))],
    };
    const out = reduceKeys(clip);
    assert.deepEqual(
        out.rotations[0]!.map((k) => k.time),
        [0, 2, 4],
    );
    assert.deepEqual(
        out.translations[0]!.map((k) => k.time),
        [0, 2],
    );
});

test("ourIds: the rig's bones and the board's wheels take THUG2's names, the others keep THPS4's", () => {
    const thps4 = ["head", "burnq_front_wheel", "burnq_back_wheel", "burnq_board", "cloth_shirt_l"].map(checksum);
    const thug2 = ["bone_head", "Bone_Trucks_Nose", "Bone_Trucks_Tail", "bone_board_root"].map(checksum);
    assert.deepEqual(ourIds(thps4), [...thug2, checksum("cloth_shirt_l")]);
});
