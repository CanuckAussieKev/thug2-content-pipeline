// NOT ORIGINAL - (round T3CAS6) THPS3's body scaling in a ported THPS3 career: a skater's height, weight and scaling mode
// (the appearance's height_scale / weight_scale / scaling_mode, scaling.qb's apply_*_mode scripts and weight_table) as
// THUG2's appearance body_shape - the structure THUG2's model build reads (casutils.qb model_apply_scale:
// ModelApplyBodyShape scales each bone it names, ModelApplyObjectScale the model by its `scale`).
//
// What THPS3 does (THPS3.exe):
//   - InitSkaterModel (0x004B6FC0) keeps the appearance's scaling_mode (apply_normal_mode when it has none); the model's
//     scaling (0x004B7B10) runs that script on the model - ResetScale (both tables and the object scale cleared),
//     SetObjectScale {x y z} (the object scale set), ApplyScale {x y z bone} (a bone's scale set, replacing the bone's
//     earlier one - 0x00503580; a missing x / y / z is 1) - then loads weight_table (0x00503560) and the appearance's
//     weight_scale (0x004B7B90);
//   - skinning (0x005027D0 -> 0x005037D0 / 0x00503760): a bone's scale is its ApplyScale vector (1 when it has none) times,
//     per axis, 1 + (weight - 1) x the bone's weight_table factor - each vertex scaled about its bone in the bone's own
//     axes. A bone with neither scales nothing;
//   - the object scale (0x004B7BF0) is the mode's SetObjectScale times the appearance's height_scale, every axis;
//   - Create-a-Skater's Height and Weight rows (casmenu.qb cas_height_menu / cas_weight_menu sliders, 0x004BBEF0) store
//     inches x 1/72 as height_scale and pounds x 1/180 as weight_scale (the General page shows round(scale x 72) as
//     "%d ft. %d in." and round(scale x 180) as "%d pounds" - "---" for a pro - 0x004BD260).
// THUG2's bones: THPS3's skater bone n is the THUG2 bone retarget/thps3_skater.ts BONES maps it to; the retarget keeps
// each mapped bone's axes (rest frames within 0.3 rad - measured, round T3CAS6), so THPS3's per-axis scale is THUG2's
// bone's (THUG2's local bone scale also scales a vertex about its bone in its axes - src/engine/gfx/rig.cpp tick_frame).

import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Float } from "thug2-level-converter-core/lib/numbers.ts";
import * as thps3Skater from "../retarget/thps3_skater.ts";
import type { Scripts } from "./career_cas_thps3.ts";

export type Vec3 = readonly [number, number, number];

// THPS3's skater bones by number (skater_m.skn's HAnim ids are these names' checksums, in this order - checked against
// the file, round T3CAS6): ApplyScale / weight_table name bones so.
export const THPS3_BONE_NAMES: readonly string[] = [
    "dummy_scale",
    "pelvis",
    "left_hip",
    "left_knee",
    "left_ankle",
    "left_toes",
    "stomach",
    "chest",
    "neck",
    "head",
    "right_collar",
    "right_shoulder",
    "right_elbow",
    "right_forearm",
    "right_wrist",
    "right_fingers",
    "left_collar",
    "left_shoulder",
    "left_elbow",
    "left_forearm",
    "left_wrist",
    "left_fingers",
    "right_hip",
    "right_knee",
    "right_ankle",
    "right_toes",
    "burnq_board",
    "burnq_front_wheel",
    "burnq_back_wheel",
];

export const DEFAULT_MODE = "apply_normal_mode"; // (InitSkaterModel's, when the appearance names none)
export const WEIGHT_TABLE = "weight_table";
export const HEIGHT_INCHES = 72; // height_scale = inches / 72
export const WEIGHT_POUNDS = 180; // weight_scale = pounds / 180
export const BODY_SHAPE = "body_shape";

// The THUG2 bone a THPS3 bone (by name, any case) scales: BONES' plain entries; undefined for a bone without one (the
// root, the wheels).
export function thug2Bone(name: string): string | undefined {
    const n = THPS3_BONE_NAMES.findIndex((b) => b === name.toLowerCase());
    if (n < 0) return undefined;
    for (const [to, from] of Object.entries(thps3Skater.BONES)) if (from === n) return to;
    return undefined;
}

export interface ScalingMode {
    object: Vec3; // SetObjectScale's
    bones: Map<string, Vec3>; // ApplyScale's by THPS3 bone name (lower case)
    unknown: string[]; // statements it doesn't know (the report)
}

const vec = (s: string): Vec3 => {
    const get = (k: string): number => {
        const m = new RegExp(`\\b${k}=(-?[0-9.]+)`).exec(s);
        return m ? Number(m[1]) : 1;
    };
    return [get("x"), get("y"), get("z")];
};

// A scaling mode script (apply_rowley_mode...) run as THPS3 runs it on a freshly made model (scales cleared): its
// ResetScale / SetObjectScale / ApplyScale statements and the mode scripts it calls (apply_uyeda_mode: apply_kid_mode).
export function evalScalingMode(scripts: Scripts, name: string): ScalingMode {
    const out: ScalingMode = { object: [1, 1, 1], bones: new Map(), unknown: [] };
    const run = (script: string, depth: number): void => {
        const body = scripts(script);
        if (body === undefined || depth > 8) {
            out.unknown.push(script);
            return;
        }
        for (const line of body) {
            const word = /^([A-Za-z0-9_]+)\b(.*)$/.exec(line);
            if (!word) continue;
            const command = word[1]!.toLowerCase();
            if (command === "resetscale") {
                out.object = [1, 1, 1];
                out.bones.clear();
            } else if (command === "setobjectscale") out.object = vec(word[2]!);
            else if (command === "applyscale") {
                const bone = /\bbone="([^"]*)"/.exec(word[2]!)?.[1];
                if (bone === undefined) out.unknown.push(`${script}: ${line}`);
                else out.bones.set(bone.toLowerCase(), vec(word[2]!));
            } else run(word[1]!, depth + 1);
        }
    };
    run(name, 0);
    return out;
}

// weight_table ([{x y z bone="pelvis"} ...]): each bone's factors (a bone named twice: the first, as THPS3's lookup).
export function readWeightTable(value: qb.QbValue | undefined): Map<string, Vec3> {
    const out = new Map<string, Vec3>();
    if (!Array.isArray(value)) return out;
    for (const e of value) {
        if (!(e instanceof qb.Struct)) continue;
        const bone = e.get("bone");
        if (typeof bone !== "string" || out.has(bone.toLowerCase())) continue;
        const n = (k: string): number => numberOf(e.get(k)) ?? 1;
        out.set(bone.toLowerCase(), [n("x"), n("y"), n("z")]);
    }
    return out;
}

// A number of THPS3's data (an integer, or a float the reader keeps as Float).
export function numberOf(v: qb.QbValue | undefined): number | undefined {
    if (typeof v === "number") return v;
    if (v instanceof Float) return v.value;
    return undefined;
}

export interface BodyShape {
    scale: Vec3; // the model's
    bones: [string, Vec3][]; // THUG2 bone -> its scale (only bones that scale)
}

const f32 = (x: number): number => Math.fround(x);

// THPS3's scaling of a skater (height_scale, weight_scale, its mode) as THUG2 bones' scales and the model's scale.
export function bodyShape(
    height: number,
    weight: number,
    mode: ScalingMode,
    weights: ReadonlyMap<string, Vec3>,
): BodyShape {
    const bones: [string, Vec3][] = [];
    const names = [...new Set([...mode.bones.keys(), ...weights.keys()])];
    for (const name of THPS3_BONE_NAMES.filter((b) => names.includes(b))) {
        const to = thug2Bone(name);
        if (to === undefined) continue;
        const own = mode.bones.get(name);
        const factor = weights.get(name);
        if (own === undefined && (factor === undefined || weight === 1)) continue;
        const base: Vec3 = own ?? [1, 1, 1];
        const v = base.map((b, k) =>
            factor === undefined || weight === 1 ? b : f32(f32((weight - 1) * factor[k]! + 1) * b),
        ) as unknown as Vec3;
        if (v.every((x) => x === 1)) continue;
        bones.push([to, v]);
    }
    return { scale: mode.object.map((o) => f32(o * height)) as unknown as Vec3, bones };
}

// A float as NeverScript writes one (always with a point).
export function nsFloat(x: number): string {
    const s = String(Number(x.toPrecision(7)));
    return /[.e]/.test(s) ? s : `${s}.0`;
}
export const nsVec = (v: Vec3): string => `(${v.map(nsFloat).join(", ")})`;

// The appearance's body_shape structure (NeverScript).
export function bodyShapeNs(shape: BodyShape): string {
    return `{scale=${nsVec(shape.scale)}${shape.bones.map(([b, v]) => ` ${b}=${nsVec(v)}`).join("")}}`;
}

// --- the set's scripts: body_shape made again when the General page changes a height or weight ----------------------

export const bodyShapeScript = (id: string): string => `${id}_cas_body_shape`;

// `<id>_cas_body_shape`: the current skater's appearance's body_shape from its height_scale, weight_scale and
// scaling_mode (each mode's bones: its own scale + (weight - 1) x (its scale x the weight factor), per axis - the same
// sum bodyShape makes), the appearance set again with it. `modes`: the modes the set's appearances name (others: the
// default's).
export function bodyShapeScriptNs(
    id: string,
    modes: ReadonlyMap<string, ScalingMode>,
    weights: ReadonlyMap<string, Vec3>,
): string {
    const branches: string[] = [];
    for (const [name, mode] of [...modes].sort(([a], [b]) => a.localeCompare(b))) {
        const parts: string[] = [`scale=(<height> * ${nsVec(mode.object)})`];
        const names = [...new Set([...mode.bones.keys(), ...weights.keys()])];
        for (const bone of THPS3_BONE_NAMES.filter((b) => names.includes(b))) {
            const to = thug2Bone(bone);
            if (to === undefined) continue;
            const base: Vec3 = mode.bones.get(bone) ?? [1, 1, 1];
            const factor = weights.get(bone) ?? [0, 0, 0];
            const slope = base.map((b, k) => f32(b * factor[k]!)) as unknown as Vec3;
            parts.push(`${to}=(${nsVec(base)} + (<extra> * ${nsVec(slope)}))`);
        }
        branches.push(
            `    if (<mode> = ${name}) {\n        shape = {\n            ${parts.join("\n            ")}\n        }\n    }`,
        );
    }
    return (
        `script ${bodyShapeScript(id)} {\n` +
        "    GetCurrentSkaterProfileIndex\n" +
        "    GetPlayerAppearance player=<CurrentSkaterProfileIndex>\n" +
        "    height = 1.0\n    weight = 1.0\n" +
        `    mode = ${DEFAULT_MODE}\n` +
        "    if StructureContains structure=<profile> height_scale {\n        height = ((<profile>.height_scale).scale)\n    }\n" +
        "    if StructureContains structure=<profile> weight_scale {\n        weight = ((<profile>.weight_scale).scale)\n    }\n" +
        "    if StructureContains structure=<profile> scaling_mode {\n        mode = ((<profile>.scaling_mode).value)\n    }\n" +
        "    extra = (<weight> - 1.0)\n" +
        `${branches.join("\n")}\n` +
        "    if GotParam shape {\n" +
        `        SetPlayerAppearance player=<CurrentSkaterProfileIndex> appearance_structure={<profile> ${BODY_SHAPE}=<shape>}\n` +
        "    }\n}\n"
    );
}
