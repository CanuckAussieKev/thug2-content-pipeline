// Tests of career_cutscenes.ts (round T1CUT2): the stand-ins put on the career skater's rig.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import * as cuts from "thug2-thug1-level-converter/thug1_levels/thug1_cutscenes.ts";
import type { Retarget } from "../retarget/retarget.ts";
import { SKATER_SKELETON, standInsOnRig } from "./career_cutscenes.ts";

const skeletonFile = (ids: number[]): Buffer => {
    const b = Buffer.alloc(12 + 4 * ids.length);
    b.writeUInt32LE(ids.length, 8);
    for (const [i, id] of ids.entries()) b.writeUInt32LE(id, 12 + 4 * i);
    return b;
};
const SOURCE = [checksum("a"), checksum("b")];
const RETARGET = { source: { ids: SOURCE }, target: { ids: [] } } as unknown as Retarget;
const bundle = (skeletonIds: number[], model: string): Buffer =>
    cuts.writeBundle([
        { name: 0x1234, type: cuts.TYPE.skeleton, data: skeletonFile(skeletonIds) },
        {
            name: 0,
            type: cuts.TYPE.objects,
            data: cuts.writeObjects(1, [
                { name: 1, model: checksum(model), skeleton: 0x1234, anim: 0, flags: 0 },
                { name: 2, model: checksum("Eric"), skeleton: 0x1234, anim: 0, flags: 0 },
            ]),
        },
    ]);
const objectsOf = (data: Buffer): cuts.CutObject[] =>
    cuts.readObjects(cuts.readBundle(data).find((e) => e.type === cuts.TYPE.objects)!.data).objects;

test("standInsOnRig: a stand-in on the rig's source skeleton plays on the skater's rig; the cutscene's people as they were", () => {
    const r = standInsOnRig(bundle(SOURCE, "Player"), "c", RETARGET);
    assert.ok(r !== null);
    assert.equal(r.standIns, 1);
    const [standIn, eric] = objectsOf(r.bundle);
    assert.equal(standIn!.skeleton, checksum(SKATER_SKELETON));
    assert.equal(eric!.skeleton, 0x1234);
});

test("standInsOnRig: a stand-in on another skeleton is left as it is (reported); no stand-in, nothing to do", () => {
    const r = standInsOnRig(bundle([checksum("x")], "Skater"), "c", RETARGET);
    assert.equal(r?.standIns, 0);
    assert.match(r?.report[0] ?? "", /isn't the rig's source skeleton/);
    assert.equal(standInsOnRig(bundle(SOURCE, "Eric"), "c", RETARGET), null);
});
