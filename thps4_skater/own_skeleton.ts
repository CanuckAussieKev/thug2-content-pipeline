// NOT ORIGINAL - (round T4CAS3) THPS4's career skater on THPS4's own skeleton: the skeleton, THPS4's own skater clips
// as they are, and THUG2's skater clips retargeted onto that skeleton for what THUG2's scripts still play in the career.
//
// THPS4's skater is skinned to its one human skeleton (skeletons\human.ske: 50 bones - names, parents and mirror bones;
// the rest pose is anims\Ped_F\default.ska, the bind pose its skins are in) and plays THPS4's clips on it: the cloth
// bones (sleeves, shirt tail, trousers, mullet, hood), the jaw and the shoulder bones move as THPS4 animated them. The
// ported career's skater uses it whole (the user's rule: the career's own game's skater, models and animations):
//   - the skeleton: THPS4's bones, parents, mirror bones and bind pose, written as THUG2's .ske.xbx under the career's
//     own name (`<id>_skater` - not the levels' THPS4_human: a level loads and unloads that one with its peds). A bone
//     the career rig maps to one of THUG2's skater bones (convert.ts BONES - the head, the wrists, the hips...) is named
//     as THUG2's: the engine's and THUG2's scripts' lookups of a skater bone by name (the head the camera frames, the
//     wrist a thrown object leaves from, the hips; the board's wheels as THUG2's trucks - NAMED_AS) find THPS4's bone of
//     that role; every other bone (the cloth bones, the jaw, the shoulders) keeps THPS4's own name. Names are a bone's handle only: the bones, their
//     hierarchy, rest pose and mirror partners are THPS4's;
//   - THPS4's clips: every clip of the sets THPS4's skater plays under its skater reference (allanims.qb
//     `SetReferenceChecksum animload_human`: animload_human - with its tricks, bails, the skater's specials - the luge,
//     slalom and cart rides, the skate shop's idles; SKATER_SETS), each file as THPS4 wrote it with its standard-key
//     table keys written out (core thug2_skeleton.untableAnim, as THPS4's people's) - not retargeted, under its own name;
//   - THUG2's clips: THUG2's own skater scripts still run in the career where THPS4's skater layer has no script of the
//     name (walking, the front end's idles, THUG2's states a converted level sends the skater into...) and play THUG2's
//     clips by name. Each clip of THUG2's skater set (every LoadAnim under `SetReferenceChecksum THPS6_human` in THUG2's
//     allanims.qb) whose name THPS4's set hasn't is retargeted onto THPS4's skeleton (retarget/retarget.ts, THUG2 -> THPS4
//     by the rig's bone map read the other way) - THPS4's name wins: a THUG2 script playing `Idle` plays THPS4's Idle.
//     THPS4's own bones without a THUG2 partner (cloth, jaw) rest under their parents in those clips;
//   - one load script, `load_<id>_skater`: LoadSkeleton, then every clip under the skeleton's name (the animation
//     blender finds a clip by its name + the skeleton's name). The career's Create-a-Skater set names the skeleton and
//     the script in its `skater_asset_info` (menu_level/career_cas.ts); the engine loads them once, at the career's
//     start, and puts the skater on the skeleton while the career runs (src/game/rider/skater_rig.h).

import * as fs from "node:fs";
import { findArchive } from "thug2-level-converter-core/level_port/archive_files.ts";
import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import { checksum, nameText, QbFile } from "thug2-level-converter-core/level_port/qb.ts";
import { conj, type Quat, untableAnim, type Vec } from "thug2-level-converter-core/level_port/thug2_skeleton.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import { decodeLatin1 } from "thug2-level-converter-core/lib/text.ts";
import {
    type BoneMap,
    type Carry,
    type Clip,
    mapByName,
    Retarget,
    type Skeleton,
    slerp,
} from "../retarget/retarget.ts";
import * as ska from "../thaw_bmx/ska.ts";
import {
    BONES,
    CARRIED,
    readClip,
    readThug2Skeleton,
    skaterProportions,
    thps4File,
    thps4Skeleton,
    thug2Skeleton,
    toAnim,
} from "./convert.ts";

// THPS4's sets under its skater's reference (allanims.qb `SetReferenceChecksum animload_human`) that its skater plays:
// the skater set, the three rides and the skate shop. (The rest under that reference are its people's level sets.)
export const SKATER_SETS: readonly string[] = [
    "animload_human",
    "animload_skater_luge",
    "animload_skater_slalom",
    "animload_skater_Trolley",
    "animload_skateshop",
];
// THUG2's skater's animation reference, and the archives its clips are in (a packed game; an unpacked one has them
// loose under Data\anims). (round T3CAS8) mainmenu_scripts.prx: the front-end level's archive, which holds
// anims\THPS6_FrontEnd (animload_THPS6_FrontEnd, loaded by levels\mainmenu - Create-a-Skater's CasAI board holds,
// the main menu's idles): without it a career's skater held its pose on the Deck pages.
export const THUG2_REFERENCE = "THPS6_human";
export const THUG2_ARCHIVES: readonly string[] = [
    "anims.prx",
    "unloadableanims.prx",
    "netanims.prx",
    "mainmenu_scripts.prx",
];

export const skeletonName = (id: string): string => `${id}_skater`;
export const loadScriptName = (id: string): string => `load_${id}_skater`;
export const animRoot = (id: string): string => `anims\\${id.toUpperCase()}_Skater_Own`;

// A LoadAnim row: the clip's name and its file as the game names it ("anims\\Ped_M\\Ped_M_Idle1.ska").
export interface ReferenceRow {
    desc: string;
    file: string;
}

const NAME_KEY = checksum("name");
const DESC_KEY = checksum("descChecksum");
const SET_REFERENCE = checksum("SetReferenceChecksum");

// Every LoadAnim row (`name="..." descChecksum=<name>`) of `scripts` (all of the file's when none are given) loaded under
// `reference` - the script's SetReferenceChecksum before the row - in file order, each name once (the first).
export function referenceRows(file: QbFile, reference: string, scripts?: readonly string[]): ReferenceRow[] {
    const want = checksum(reference);
    const only = scripts === undefined ? undefined : new Set(scripts.map(checksum));
    const rows: ReferenceRow[] = [];
    const seen = new Set<number>();
    for (const [script, lines] of file.scripts) {
        if (only !== undefined && !only.has(script)) continue;
        let current = 0;
        for (const line of lines) {
            const head = line.findIndex(([t]) => t !== 0x01 && t !== 0x02);
            if (head >= 0 && line[head]![0] === 0x16 && line[head]![1].readUInt32LE(0) === SET_REFERENCE) {
                const v = line[head + 1];
                current = v !== undefined && v[0] === 0x16 ? v[1].readUInt32LE(0) : 0;
                continue;
            }
            let name = "";
            let desc = 0;
            for (let i = 0; i + 2 < line.length; i++) {
                const [t, p] = line[i]!;
                if (t !== 0x16 || line[i + 1]![0] !== 0x07) continue;
                const [vt, vp] = line[i + 2]!;
                if (p.readUInt32LE(0) === NAME_KEY && vt === 0x1b) name = decodeLatin1(vp).replace(/\0+$/, "");
                if (p.readUInt32LE(0) === DESC_KEY && vt === 0x16) desc = vp.readUInt32LE(0);
            }
            if (!name || desc === 0 || current !== want || seen.has(desc)) continue;
            const text = file.names.get(desc);
            if (text === undefined) throw new FormatError(`${file.name}: ${name}'s descChecksum has no name`);
            seen.add(desc);
            rows.push({ desc: text, file: name });
        }
    }
    return rows;
}

// A clip's name as a NeverScript name (a keyword - THPS4's `default` - or a name it can't spell as its checksum).
export const descText = (desc: string): string => nameText(checksum(desc), new Map([[checksum(desc), desc]]));

// THUG2's .ske.xbx from bone ids (the names' checksums): u32 2, u32 0, u32 count, the ids, their parents' (0: none),
// their mirror bones' (0: none), then per bone its rest rotation (the stored form: conjugated) and translation (w 1) -
// core thug2_skeleton.writeSkeleton's layout, from checksums (THPS4's bones without a known name keep their checksum).
export function writeSkeletonIds(
    ids: readonly number[],
    parents: readonly number[],
    mirrors: readonly number[],
    rest: readonly { q: Quat; t: Vec }[],
): Buffer {
    const out = Buffer.alloc(12 + 12 * ids.length + 32 * ids.length);
    out.writeUInt32LE(2, 0);
    out.writeUInt32LE(0, 4);
    out.writeUInt32LE(ids.length, 8);
    let p = 12;
    for (const id of ids) p = out.writeUInt32LE(id >>> 0, p);
    for (const parent of parents) p = out.writeUInt32LE(parent < 0 ? 0 : ids[parent]! >>> 0, p);
    for (const mirror of mirrors) p = out.writeUInt32LE(mirror < 0 ? 0 : ids[mirror]! >>> 0, p);
    for (const r of rest) {
        for (const v of conj(r.q)) p = out.writeFloatLE(v, p);
        for (const v of [...r.t, 1]) p = out.writeFloatLE(v, p);
    }
    return out;
}

// (round T4FIX, the user's decision) THPS4's bones named as THUG2's bones of the same role that the rig maps no clip
// motion between - names only, for the engine's and THUG2's scripts' lookups: THPS4's board has a wheel bone at each end
// (burnq_front_wheel, burnq_back_wheel - skeletons\human.ske) where THUG2's board has a truck bone at each end
// (Bone_Trucks_Nose / _Tail: the skid trails, a grind's sparks). THUG2's Bone_Board_Nose / _Tail have no THPS4 bone:
// absent, as in THPS4.
export const NAMED_AS: Readonly<Record<string, string>> = {
    Bone_Trucks_Nose: "burnq_front_wheel",
    Bone_Trucks_Tail: "burnq_back_wheel",
};

// THUG2's skater bone name <- THPS4's (BONES' plain entries, read the other way, and NAMED_AS): THPS4 name (lower case)
// -> THUG2's.
export function thug2Names(): Map<string, string> {
    const out = new Map<string, string>();
    for (const [to, from] of Object.entries(BONES)) if (typeof from === "string") out.set(from.toLowerCase(), to);
    for (const [to, from] of Object.entries(NAMED_AS)) out.set(from.toLowerCase(), to);
    return out;
}

// The skeleton's bone ids: THUG2's name where the rig maps the THPS4 bone to one, else THPS4's own id.
export function ourIds(thps4Ids: readonly number[]): number[] {
    const byId = new Map([...thug2Names()].map(([from, to]) => [checksum(from), checksum(to)]));
    return thps4Ids.map((id) => byId.get(id) ?? id);
}

export interface OwnSkater {
    skeleton: string; // the skeleton's name: its asset and the clips' reference
    script: string; // the load script's name
    ns: string; // the load script, NeverScript
    files: Map<string, Buffer>; // overlay path (with /) -> bytes
    sourceIds: number[]; // THPS4's bone ids, in the skeleton's order (a name is THPS4's bone when its checksum is one)
    boneName(thps4Bone: string): string; // a THPS4 bone's name on the skeleton (THUG2's where mapped, else its own)
    loaded: ReadonlySet<number>; // (round T1ANIMS) the names its load script loads clips under (its game's and THUG2's)
    counts: {
        thps4: number;
        thps4Unread: string[];
        thug2: number;
        thug2Shadowed: number; // THUG2 names THPS4's set has (THPS4's clip plays)
        thug2Unread: string[];
        bytes: number;
        worst: number; // retarget pose error, degrees
        mean: number;
        errors: { desc: string; worst: number; bone: number; mean: number }[]; // per THUG2 clip retargeted
    };
    report: string[];
}

// THUG2's skater clips, by file name (lower case, no .xbx): from the archives, else loose under Data\anims.
function thug2ClipFiles(thug2: string): { get(file: string): Buffer | null } {
    const packed = new Map<string, Buffer>();
    for (const archive of THUG2_ARCHIVES) {
        const file = findArchive(thug2, "Data", "pre", archive);
        if (file === null) continue;
        for (const [n, data] of prx.entries(file, (x) => x.toLowerCase().endsWith(".ska.xbx")))
            packed.set(n.toLowerCase().replace(/\.xbx$/, ""), data);
    }
    return {
        get(file: string): Buffer | null {
            const key = file.toLowerCase().replaceAll("/", "\\");
            const hit = packed.get(key);
            if (hit !== undefined) return hit;
            const loose = findCaseless(thug2, "Data", ...`${key}.xbx`.split("\\"));
            return loose === null ? null : fs.readFileSync(loose);
        },
    };
}

function thug2Tables(thug2: string): ska.KeyTables {
    const read = (name: string): Buffer => {
        const loose = findCaseless(thug2, "Data", "anims", name);
        if (loose !== null) return fs.readFileSync(loose);
        const bits = findArchive(thug2, "Data", "pre", "Bits.prx");
        const packed = bits === null ? null : prx.find(bits, `anims\\${name}`);
        if (packed === null) throw new FormatError(`${thug2}: no Data\\anims\\${name}`);
        return packed;
    };
    return { q: read("standardkeyQ.bin"), t: read("standardkeyT.bin") };
}

function thug2Allanims(thug2: string): QbFile {
    const loose = findCaseless(thug2, "Data", "scripts", "allanims.qb");
    if (loose !== null) return new QbFile(fs.readFileSync(loose), "allanims.qb", true);
    const scripts = findArchive(thug2, "Data", "pre", "qb_scripts.prx");
    const data = scripts === null ? null : prx.find(scripts, "scripts\\allanims.qb");
    if (data === null) throw new FormatError(`${thug2}: no scripts\\allanims.qb (a packed game: restore it first)`);
    return new QbFile(data, "allanims.qb", true);
}

// THUG2's clip read as a clip (frames; Hamilton): the THUG2 layout with THUG2's key tables. With flags 0x4000 and
// 0x20000 (THUG2's own clips) a translation key is an offset from the bone's rest translation (the engine's decoder,
// boned_anim_frame_data.cpp decompressed_translation: the bind translation plus the key) - made absolute here.
const RELATIVE_TRANSLATIONS = 0x4000 | 0x20000;
// (a partial animation - flag 0x80000 - keys only the bones its mask has: `partial`, per bone)
export function readThug2Clip(
    data: Buffer,
    tables: ska.KeyTables,
    rest: Skeleton["rest"],
    name: string,
): { clip: Clip; partial: boolean[] | undefined } {
    const s = ska.readSka(data, "thug2", tables, name);
    const relative = (s.flags & RELATIVE_TRANSLATIONS) === RELATIVE_TRANSLATIONS;
    const partial =
        s.partial === undefined
            ? undefined
            : s.rotations.map((_, b) => ((s.partial!.bits[b >> 5] ?? 0) & (1 << (b & 31))) !== 0);
    return {
        clip: {
            duration: s.duration,
            rotations: s.rotations.map((keys) => keys.map((k) => ({ time: k.time, q: ska.keyQuat(k) }))),
            translations: s.translations.map((keys, b) =>
                keys.map((k) => {
                    const t = k.xyz.map((v) => v / ska.T_SCALE) as Vec;
                    const base = relative ? (rest[b]?.t ?? [0, 0, 0]) : [0, 0, 0];
                    return { time: k.time, t: [t[0] + base[0]!, t[1] + base[1]!, t[2] + base[2]!] as Vec };
                }),
            ),
        },
        partial,
    };
}

// THUG2's animation file (writeAnim's) made a partial one: flag 0x80000 and, after the per-bone sizes, the bone count
// and a bit per bone (the engine's decoder, boned_anim_frame_data.cpp; the layout core thug2_skeleton.untableAnim
// reads) - only `mask`'s bones are applied over the animation below it.
export const FLAG_PARTIAL = 0x80000;
export function withPartial(anim: Buffer, mask: readonly boolean[]): Buffer {
    const bones = anim.readUInt32LE(0xc);
    if (bones !== mask.length) throw new FormatError(`a partial mask of ${mask.length} bones for ${bones}`);
    const at = (0x24 + 4 * bones + 3) & ~3;
    const words = ((bones - 1) >> 5) + 1;
    const block = Buffer.alloc(4 + 4 * words);
    block.writeInt32LE(bones, 0);
    mask.forEach((on, b) => {
        if (on) block.writeUInt32LE((block.readUInt32LE(4 + 4 * (b >> 5)) | (1 << (b & 31))) >>> 0, 4 + 4 * (b >> 5));
    });
    const out = Buffer.concat([anim.subarray(0, at), block, anim.subarray(at)]);
    out.writeUInt32LE((out.readUInt32LE(4) | FLAG_PARTIAL) >>> 0, 4);
    return out;
}

// The map read the other way keeps the limbs' order (retarget.ts checkHierarchy): a target bone whose mapped
// descendant's source isn't a descendant of its own source is left unmapped (it rests under its parent). THPS4's wrist
// is its palm's parent; THUG2's wrist is a twist bone beside the palm - THPS4's wrist keeps its rest under the forearm
// and the palm takes THUG2's palm's turn.
export function keepOrder(
    source: Skeleton,
    target: Skeleton,
    names: Readonly<Record<string, string>>,
): Record<string, string> {
    const kept = { ...names };
    const index = (s: Skeleton, n: string): number => s.ids.indexOf(checksum(n));
    const above = (s: Skeleton, b: number, a: number): boolean => {
        for (let p = s.parents[b]!; p >= 0; p = s.parents[p]!) if (p === a) return true;
        return false;
    };
    for (let changed = true; changed; ) {
        changed = false;
        const byTarget = new Map(
            Object.entries(kept).map(([t, s]) => [index(target, t), [t, index(source, s)] as const]),
        );
        for (const [t, [, s]] of byTarget) {
            let p = target.parents[t]!;
            while (p >= 0 && !byTarget.has(p)) p = target.parents[p]!;
            if (p < 0) continue;
            const [upName, up] = byTarget.get(p)!;
            if (above(source, s, up)) continue;
            delete kept[upName];
            changed = true;
            break;
        }
    }
    return kept;
}

// A retargeted clip has a key per bone at every time any source bone had one; a key its neighbours give within
// `tolerance` (the angle, degrees, between the key and the turn halfway along their slerp; translations within
// `units`) is left out - THUG2's own clips are keyed so (THUG2's files of these clips are a third the size).
export const REDUCE_DEGREES = 0.1;
export const REDUCE_UNITS = 0.01;
export function reduceKeys(clip: Clip, tolerance = REDUCE_DEGREES, units = REDUCE_UNITS): Clip {
    const angle = (a: Quat, b: Quat): number => {
        const d = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]);
        return (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI;
    };
    const rot = (keys: Clip["rotations"][number]): Clip["rotations"][number] => {
        if (keys.length < 3) return keys;
        const out = [keys[0]!];
        for (let i = 1; i + 1 < keys.length; i++) {
            const a = out.at(-1)!;
            const n = keys[i + 1]!;
            // (every key skipped since the last kept must lie on the slerp from it to the next)
            let fits = true;
            for (let j = keys.indexOf(a) + 1; j <= i && fits; j++) {
                const k = keys[j]!;
                const f = (k.time - a.time) / (n.time - a.time);
                fits = angle(slerp(a.q, n.q, f), k.q) <= tolerance;
            }
            if (!fits) out.push(keys[i]!);
        }
        out.push(keys.at(-1)!);
        return out;
    };
    const tra = (keys: Clip["translations"][number]): Clip["translations"][number] => {
        if (keys.length < 3) return keys;
        const out = [keys[0]!];
        for (let i = 1; i + 1 < keys.length; i++) {
            const a = out.at(-1)!;
            const n = keys[i + 1]!;
            let fits = true;
            for (let j = keys.indexOf(a) + 1; j <= i && fits; j++) {
                const k = keys[j]!;
                const f = (k.time - a.time) / (n.time - a.time);
                fits = [0, 1, 2].every((c) => Math.abs(a.t[c]! + (n.t[c]! - a.t[c]!) * f - k.t[c]!) <= units);
            }
            if (!fits) out.push(keys[i]!);
        }
        out.push(keys.at(-1)!);
        return out;
    };
    return { duration: clip.duration, rotations: clip.rotations.map(rot), translations: clip.translations.map(tra) };
}

const why = (e: unknown): string => {
    // (by name: a linked converter may bring its own copy of the core's class)
    if (e instanceof Error && e.name === "FormatError") return e.message;
    throw e;
};

// (round T3CAS8, from buildOwnSkater) THUG2's skater clips a career's own skeleton (`target`) has no clip of the name of
// (`have`: the names it has - each clip converted here is added) retargeted onto it: THUG2's skater set (every LoadAnim
// under THUG2_REFERENCE in THUG2's allanims.qb) by `names` (target bone -> THUG2 bone, kept in the limbs' order -
// keepOrder) and `carry` (by target bone), keys thinned (reduceKeys), partial clips kept partial (withPartial). Each
// clip's overlay file is `ourFile(THUG2's file)` and its LoadAnim line is in `loads`. `game` names the skeleton's game
// in the report.
export interface Thug2Onto {
    files: Map<string, Buffer>;
    loads: string[];
    retargeted: number;
    shadowed: number;
    worst: number;
    mean: number;
    errors: OwnSkater["counts"]["errors"];
    thug2Unread: string[];
}
export function thug2ClipsOnto(
    thug2: string,
    target: Skeleton,
    names: Readonly<Record<string, string>>,
    carry: Readonly<Record<string, Carry>>,
    game: string,
    have: Set<number>,
    ourFile: (file: string) => string,
    // (round T1ANIMS) the map itself, when the skeletons share their bones' names (THUG1's THPS5_human and THUG2's
    // THPS6_Human: retarget.ts sameNameRules) - `names` and `carry` are then unused
    map?: (source: Skeleton, target: Skeleton) => BoneMap,
): Thug2Onto {
    const source = thug2Skeleton(readThug2Skeleton(thug2));
    const retarget = new Retarget(
        source,
        target,
        map?.(source, target) ?? mapByName(source, target, keepOrder(source, target, names), carry),
    );
    const thug2Rows = referenceRows(thug2Allanims(thug2), THUG2_REFERENCE);
    const thug2Files = thug2ClipFiles(thug2);
    const thug2Keys = thug2Tables(thug2);
    const files = new Map<string, Buffer>();
    const loads: string[] = [];
    const thug2Unread: string[] = [];
    let retargeted = 0;
    let shadowed = 0;
    let worst = 0;
    let mean = 0;
    const errors: OwnSkater["counts"]["errors"] = [];
    for (const row of thug2Rows) {
        if (have.has(checksum(row.desc))) {
            shadowed++;
            continue;
        }
        const bytes = thug2Files.get(row.file);
        if (bytes === null) {
            thug2Unread.push(`${row.desc}: no file of ${row.file}`);
            continue;
        }
        let clip: Clip;
        let partial: boolean[] | undefined;
        try {
            ({ clip, partial } = readThug2Clip(bytes, thug2Keys, source.rest, row.file));
            if (clip.rotations.length !== source.ids.length)
                throw new FormatError(`${clip.rotations.length} bones, not ${source.ids.length}`);
        } catch (e) {
            thug2Unread.push(`${row.desc}: ${why(e)}`);
            continue;
        }
        const out = reduceKeys(retarget.clip(clip));
        // (a partial clip: the target bones mapped from its bones; none - THUG2's cloth bones only - can't be one)
        const mask =
            partial === undefined
                ? undefined
                : retarget.map.rules.map((r) => r.kind === "map" && partial[r.source] === true);
        if (mask !== undefined) {
            if (!mask.some((m) => m)) {
                thug2Unread.push(`${row.desc}: a partial animation of bones ${game}'s skeleton hasn't`);
                continue;
            }
            mask.forEach((m, b) => {
                if (!m) {
                    out.rotations[b] = [];
                    out.translations[b] = [];
                }
            });
        }
        const e = retarget.poseError(clip, out);
        errors.push({ desc: row.desc, ...e });
        worst = Math.max(worst, e.worst);
        if (Number.isFinite(e.mean)) mean += e.mean;
        const ours = ourFile(row.file);
        const anim = toAnim(out, row.file);
        files.set(`${ours.replaceAll("\\", "/")}.xbx`, mask === undefined ? anim : withPartial(anim, mask));
        loads.push(`    LoadAnim name="${ours.replaceAll("\\", "\\\\")}" descChecksum=${descText(row.desc)}\n`);
        have.add(checksum(row.desc));
        retargeted++;
    }
    mean /= Math.max(1, retargeted);
    return { files, loads, retargeted, shadowed, worst, mean, errors, thug2Unread };
}

// The career `id`'s skater on THPS4's skeleton: THPS4's install (`thps4`, the resolved Game folder) and THUG2's game
// folder (`thug2`, packed). `proportionRows`: the THPS4 skater clips whose bone offsets are the skater's proportions
// (the career's trick clips - convert.ts skaterProportions): the rest THUG2's clips are retargeted onto.
export function buildOwnSkater(
    id: string,
    thps4: string,
    thug2: string,
    proportionRows: readonly { file: string }[],
    careerAnims: readonly string[] = [],
): OwnSkater {
    const data = findCaseless(thps4, "data");
    if (data === null) throw new FormatError(`${thps4}: no data folder`);
    const need = (...parts: string[]): string => {
        const f = findCaseless(data, ...parts);
        if (f === null) throw new FormatError(`THPS4: no data\\${parts.join("\\")}`);
        return f;
    };
    const tables: ska.KeyTables = {
        q: fs.readFileSync(need("anims", "standardkeyQ.bin")),
        t: fs.readFileSync(need("anims", "standardkeyT.bin")),
    };
    const ske = fs.readFileSync(need("skeletons", "human.ske"));
    const bindFile = thps4File(data, "anims\\Ped_F\\default.ska");
    if (bindFile === null) throw new FormatError("THPS4: no anims\\Ped_F\\default.ska (the bind pose)");
    const bind = thps4Skeleton(ske, readClip(fs.readFileSync(bindFile), tables, "default.ska"));
    const count = bind.ids.length;
    const mirrors = [...Array(count)].map((_, i) => {
        const m = ske.readUInt32LE(8 + 8 * count + 4 * i);
        return m === 0 ? -1 : bind.ids.indexOf(m);
    });
    const ids = ourIds(bind.ids);
    const files = new Map<string, Buffer>();
    const skeleton = skeletonName(id);
    files.set(`skeletons/${skeleton}.ske.xbx`, writeSkeletonIds(ids, bind.parents, mirrors, bind.rest));

    // THPS4's own clips, as they are
    const allanims = new QbFile(fs.readFileSync(need("scripts", "allanims.qb")), "allanims.qb");
    const thps4Rows = referenceRows(allanims, "animload_human", SKATER_SETS);
    // (round T4MINI2) and the clips of THPS4's other sets under the skater's reference the career's skater scripts play
    // (careers\thps4.json skater_anims - its minigame states: College's tennis plays animload_Ped_TP's
    // Ped_TP_SkaterIdle... on the skater, minigame_pong.qb), THPS4's own as the others
    const wanted = new Set(careerAnims.map((a) => checksum(a)));
    const inSets = new Set(thps4Rows.map((r) => checksum(r.desc)));
    for (const row of referenceRows(allanims, "animload_human"))
        if (wanted.has(checksum(row.desc)) && !inSets.has(checksum(row.desc))) thps4Rows.push(row);
    const root = animRoot(id);
    const loads: string[] = [];
    const thps4Unread: string[] = [];
    const have = new Set<number>();
    const ourFile = (sub: string, file: string): string =>
        `${root}\\${sub}${file.replaceAll("/", "\\").replace(/^anims\\/i, "")}`;
    for (const row of thps4Rows) {
        const file = thps4File(data, row.file);
        if (file === null) {
            thps4Unread.push(`${row.desc}: no file of ${row.file}`);
            continue;
        }
        let bytes: Buffer;
        try {
            bytes = untableAnim(fs.readFileSync(file), tables.q, tables.t, row.file);
            if (bytes.readUInt32LE(0xc) !== count) throw new FormatError(`${bytes.readUInt32LE(0xc)} bones`);
        } catch (e) {
            thps4Unread.push(`${row.desc}: ${why(e)}`);
            continue;
        }
        const ours = ourFile("", row.file);
        files.set(`${ours.replaceAll("\\", "/")}.xbx`, bytes);
        loads.push(`    LoadAnim name="${ours.replaceAll("\\", "\\\\")}" descChecksum=${descText(row.desc)}\n`);
        have.add(checksum(row.desc));
    }

    // THUG2's clips THPS4's set hasn't, retargeted onto THPS4's skeleton (the skater's proportions)
    const target: Skeleton = { ids: [...bind.ids], parents: [...bind.parents], rest: bind.rest.map((r) => ({ ...r })) };
    const proportionClips: Clip[] = [];
    for (const row of proportionRows) {
        const file = thps4File(data, row.file);
        if (file === null) continue;
        try {
            const clip = readClip(fs.readFileSync(file), tables, row.file);
            if (clip.rotations.length === count) proportionClips.push(clip);
        } catch (e) {
            why(e);
        }
    }
    skaterProportions(target, proportionClips);
    const names: Record<string, string> = {};
    for (const [to, from] of Object.entries(BONES)) if (typeof from === "string") names[from] = to;
    const carry: Record<string, Carry> = {};
    for (const [to, c] of Object.entries(CARRIED)) {
        const from = BONES[to];
        if (typeof from === "string") carry[from] = c;
    }
    const onto = thug2ClipsOnto(thug2, target, names, carry, "THPS4", have, (file) => ourFile("THUG2\\", file));
    for (const [k, v] of onto.files) files.set(k, v);
    loads.push(...onto.loads);
    const { retargeted, shadowed, worst, mean, errors, thug2Unread } = onto;
    const script = loadScriptName(id);
    const ns =
        `script ${script} {\n    LoadSkeleton name="skeletons/${skeleton}.ske" ${skeleton}\n` +
        `    SetReferenceChecksum ${skeleton}\n${loads.join("")}    SetReferenceChecksum 0\n}\n`;
    const toThug2 = thug2Names();
    const bytes = [...files.values()].reduce((a, b) => a + b.length, 0);
    const counts: OwnSkater["counts"] = {
        thps4: loads.length - retargeted,
        thps4Unread,
        thug2: retargeted,
        thug2Shadowed: shadowed,
        thug2Unread,
        bytes,
        worst,
        mean,
        errors,
    };
    return {
        skeleton,
        script,
        ns,
        files,
        sourceIds: [...bind.ids],
        boneName: (bone) => toThug2.get(bone.toLowerCase()) ?? bone,
        loaded: have,
        counts,
        report: [
            `its skater on THPS4's own skeleton ${skeleton} (${count} bones, ` +
                `${ids.filter((x, i) => x !== bind.ids[i]).length} named as THUG2's): ${counts.thps4} of THPS4's clips as they are` +
                (thps4Unread.length ? ` (not readable: ${thps4Unread.join("; ")})` : "") +
                `, ${retargeted} of THUG2's retargeted onto it (pose error mean ${mean.toFixed(2)} degrees, worst ` +
                `${worst.toFixed(2)}; ${shadowed} THUG2 names THPS4's clip plays)` +
                (thug2Unread.length
                    ? `, THUG2's not converted: ${thug2Unread.length} (${thug2Unread.join("; ")})`
                    : "") +
                `, ${(bytes / 1048576).toFixed(1)} MB`,
        ],
    };
}
