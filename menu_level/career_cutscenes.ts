// NOT ORIGINAL - (round T1CUT2) A ported career's cutscenes' stand-ins on the career's skater rig.
//
// A cutscene's stand-in (an object of the Skater / Player model: it plays as the skater himself - THUG.exe 0x00508340,
// thug2-thug1-level-converter thug1_cutscenes.ts isStandIn) is drawn with the skater's model, and the engine trades the
// skater's and the stand-in's bone palettes while it plays (the decomp's cutscene_load.cpp lend_level_model). THUG1's
// stand-ins are on THUG1's skater skeleton (THPS5_human, 55 bones) with THUG1's animation for it; the career's skater is
// THUG2's rig (THPS6_Human, 50 bones - its Create-a-Skater parts re-skinned onto it by bone checksum: career_cas.ts
// thug1Retarget). So each stand-in's animation is retargeted onto that rig by the same rule its parts were (the rig's
// Retarget: each THPS6_Human bone from THUG1's bone of the same name, the others at rest; the hips and the board - the
// root's children - carry the clip's positions: round T1CUTACTORS), and the stand-in names the
// rig's skeleton - every bone the animation moves is one the skater's model has.
// (round T1ANIMS) Since THUG1's career skater is on THUG1's own skeleton (retarget/thug1_skater.ts: THPS5_human's bones
// as they are) this runs only for a career whose skater is on THUG2's rig (ported_careers.ts careerRig): THUG1's
// stand-ins keep THUG1's own animations on the cutscene's copy of THPS5_human, the bones the skater's model has.
//
// The other objects (the cutscene's people and props) keep the skeletons the converter brought for them.

import * as fs from "node:fs";
import * as path from "node:path";
import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { hex8 } from "thug2-level-converter-core/lib/text.ts";
import * as cuts from "thug2-thug1-level-converter/thug1_levels/thug1_cutscenes.ts";
import type { Clip, Retarget } from "../retarget/retarget.ts";
import { readClip, toAnim } from "../thps4_skater/convert.ts";

// The skater rig's skeleton (THUG2's, loaded by the game at start-up: Data\skeletons\THPS6_Human.ske.xbx - the rig
// thps4_skater/convert.ts thug2Skeleton reads).
export const SKATER_SKELETON = "THPS6_Human";

// (the converter writes every key out - thug1.untableAnim - so no animation here reads the standard key tables)
const NO_TABLES = { q: Buffer.alloc(0), t: Buffer.alloc(0) };

export interface StandIns {
    bundle: Buffer;
    standIns: number; // stand-ins put on the rig
    clips: number; // their animations retargeted
    worst: number; // the largest pose error (degrees: bone directions against the source's)
    worstAt: string; // (where: the cutscene, the target bone)
    mean: number; // (the clips' mean pose errors' mean)
    moving: number; // (round T1CUTACTORS) the clips that move a carried bone (the hips, the board) from its rest
    report: string[];
}

// (round T1CUTACTORS) Whether a clip moves one of the retarget's carried bones (Retarget "carry": the hips, the board)
// away from its rest position - by more than a hundredth of a unit.
export function movesCarried(clip: Clip, retarget: Retarget): boolean {
    return retarget.map.rules.some((r) => {
        if (r.kind !== "map" || !r.carry) return false;
        const rest = retarget.source.rest[r.source]!.t;
        return (clip.translations[r.source] ?? []).some(
            (k) => Math.hypot(k.t[0] - rest[0], k.t[1] - rest[1], k.t[2] - rest[2]) > 0.01,
        );
    });
}

// The bone names of a skeleton file (u32 version, u32 flags, u32 count, the names).
function skeletonIds(data: Buffer): number[] {
    const count = data.readUInt32LE(8);
    if (12 + 4 * count > data.length) throw new FormatError(`a skeleton of ${count} bones past its file`);
    return [...Array(count)].map((_, i) => data.readUInt32LE(12 + 4 * i));
}

// One cutscene (THUG2's bundle, as the converter wrote it) with its stand-ins on `retarget`'s target rig: their
// animations retargeted, their skeleton the rig's. Null when it has no stand-in.
export function standInsOnRig(data: Buffer, cut: string, retarget: Retarget): StandIns | null {
    const entries = cuts.readBundle(data, cut);
    const table = entries.find((e) => e.type === cuts.TYPE.objects);
    if (table === undefined) return null;
    const { version, objects } = cuts.readObjects(table.data, `${cut} objects`);
    const standIns = objects.filter((o) => cuts.isStandIn(o) && o.skeleton !== 0);
    if (!standIns.length) return null;
    const report: string[] = [];
    const rig = checksum(SKATER_SKELETON);
    const source = retarget.source.ids;
    const done = new Map<number, Buffer>(); // (an animation two stand-ins share: retargeted once)
    let worst = 0;
    let worstAt = "";
    let sum = 0;
    let measured = 0; // (clips with a bone to measure)
    let moved = 0;
    let moving = 0;
    const out = objects.map((o) => {
        if (!cuts.isStandIn(o) || o.skeleton === 0) return o;
        const skeleton = entries.find((e) => e.type === cuts.TYPE.skeleton && e.name === o.skeleton);
        const ids = skeleton === undefined ? null : skeletonIds(skeleton.data);
        if (ids === null || ids.length !== source.length || ids.some((id, b) => id !== source[b])) {
            report.push(`${cut}: stand-in ${hex8(o.name)}'s skeleton isn't the rig's source skeleton - left as it is`);
            return o;
        }
        moved++;
        if (o.anim !== 0 && !done.has(o.anim)) {
            const anim = entries.find((e) => e.type === cuts.TYPE.anim && e.name === o.anim);
            if (anim === undefined) report.push(`${cut}: stand-in ${hex8(o.name)}'s animation not in the cutscene`);
            else {
                const clip = readClip(anim.data, NO_TABLES, `${cut} ${hex8(o.anim)}`);
                if (movesCarried(clip, retarget)) moving++;
                const on = retarget.clip(clip);
                const e = retarget.poseError(clip, on);
                if (Number.isFinite(e.mean)) {
                    sum += e.mean;
                    measured++;
                }
                if (e.worst > worst) {
                    worst = e.worst;
                    worstAt = `${cut} bone ${hex8(retarget.target.ids[e.bone] ?? 0)}`;
                }
                done.set(o.anim, cuts.cutsceneClip(toAnim(on, `${cut} ${hex8(o.anim)}`))); // (THUG2's cutscene clips' flag)
            }
        }
        return { ...o, skeleton: rig };
    });
    const bundle = cuts.writeBundle(
        entries.map((e) => {
            if (e.type === cuts.TYPE.objects) return { ...e, data: cuts.writeObjects(version, out) };
            const anim = e.type === cuts.TYPE.anim ? done.get(e.name) : undefined;
            return anim === undefined ? e : { ...e, data: anim };
        }),
    );
    return {
        bundle,
        standIns: moved,
        clips: done.size,
        worst,
        worstAt,
        mean: measured ? sum / measured : 0,
        moving,
        report,
    };
}

// Every cutscene a staging brings (<staging>\cutscenes, installed into the overlay's cutscenes folder by core's
// installFiles) rewritten in the overlay with its stand-ins on the rig. Returns report lines.
export function writeStandIns(stagingCutscenes: string, overlay: string, retarget: Retarget, who: string): string[] {
    if (!fs.existsSync(stagingCutscenes)) return [];
    const report: string[] = [];
    let cutscenes = 0;
    let standIns = 0;
    let clips = 0;
    let moving = 0;
    let worst = 0;
    let worstAt = "";
    let sum = 0;
    const walk = (rel: string): void => {
        for (const e of fs.readdirSync(path.join(stagingCutscenes, rel), { withFileTypes: true })) {
            const sub = path.join(rel, e.name);
            if (e.isDirectory()) walk(sub);
            else if (/\.cut\.xbx$/i.test(e.name)) {
                const target = path.join(overlay, "cutscenes", sub);
                if (!fs.existsSync(target)) continue;
                const r = standInsOnRig(fs.readFileSync(target), e.name.slice(0, -".cut.xbx".length), retarget);
                if (r === null) continue;
                fs.writeFileSync(target, r.bundle);
                cutscenes++;
                standIns += r.standIns;
                clips += r.clips;
                moving += r.moving;
                sum += r.mean * r.clips;
                if (r.worst > worst) {
                    worst = r.worst;
                    worstAt = r.worstAt;
                }
                report.push(...r.report.map((l) => `${who}: ${l}`));
            }
        }
    };
    walk("");
    report.unshift(
        `${who}: cutscenes' stand-ins on the skater's ${SKATER_SKELETON} - ${standIns} in ${cutscenes} cutscenes, ` +
            `${clips} animations retargeted (pose error mean ${(clips ? sum / clips : 0).toFixed(2)} degrees, worst ` +
            `${worst.toFixed(2)} - ${worstAt}; ${moving} of them move the hips or the board, carried)`,
    );
    return report;
}
