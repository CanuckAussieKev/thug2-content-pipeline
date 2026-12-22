// NOT ORIGINAL - (round CAREERANIMS) THPS3's skater rig for the retarget (retarget.ts): its skeleton, its clips and the
// map of its bones onto THUG2's THPS6_Human - so the ported THPS3 career's tricks play THPS3's own animations
// (menu_level/career_anims.ts). Read from the user's THPS3 install each time; nothing of THPS3 is stored.
//
// - THPS3's skater: the male skater model, Models\skater_m\skater_m.skn (THPS3's iniskater.qb names it for every male
//   skater; its female and secret skaters play the same clips - Data\Anims has one skater folder, skater_m). 29 bones,
//   no names (RenderWare: a number per bone frame - thug2-thps3-level-converter thps3_skin.ts readSkn), z up, the
//   origin at bone 0 (the hips' root), the bind pose the rest pose (positions; the arms' bones turned a quarter about
//   the bone's length).
// - Its clips: the .ska files THPS3's skater set loads (the LoadAnim rows of animload_skater_m and the sets it calls -
//   skater_m_basics, _fliptricks, _grabtricks, _grind, _lip, _special...: Anims\skater_m\skater_m_<name>.ska), local
//   keys per bone in seconds (readSka).
// - Model space: THUG2's THPS6_Human is y up, its root (Control_Root) turning its z-up bones up - the same quarter turn
//   THPS3's skin's root frame makes (thps3_peds.ts ROOT; the ports' THPS3 people stand on it). So THPS3's skeleton gets
//   a root of that turn at the ground (the toes' level, as THUG2's toes rest at 0), bone 0 under it at the toes' depth
//   below the hips (38.66 units) - the hips then rest 38.9 high, THUG2's 39.3.
// - The bones by their places in the bind pose (left at +x: THPS3's people are x-symmetric, right at -x; THUG2's left
//   bones rest at +x too; down the limbs by distance):
//     0 the hips' root (its children: 1 and the board)  1 pelvis  2-5 / 22-25 left / right thigh, knee, ankle, toes
//     6 stomach  7 chest  8 neck  9 head  16-21 / 10-15 left / right collar, bicep, forearm, the forearm's twist
//     (6.5 units on, where THUG2's wrist bone rests 8.3 on), wrist (THUG2's palm), hand (THUG2's fingers' base)
//     26 board  27 / 28 its back / front truck.
//   THUG2's bones with no partner rest under their parent (Bone_Stomach_Upper - the chest takes the whole bend -,
//   the fingers' tips, forefingers and thumbs, its trucks and cloth); its shoulders follow half the bicep's turn
//   (as thps4_skater's). The hips and the board carry the clips' movement, as THPS4's (thps4_skater/convert.ts CARRIED).

import * as fs from "node:fs";
import * as path from "node:path";
import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import { checksum, QbFile, rstripNul, type Statement } from "thug2-level-converter-core/level_port/qb.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import * as thps3Peds from "thug2-thps3-level-converter/thps3_levels/thps3_peds.ts";
import * as skin from "thug2-thps3-level-converter/thps3_levels/thps3_skin.ts";
import {
    readThug2Skeleton,
    SHOULDER_FRACTION,
    skaterProportions,
    thug2Skeleton,
    toAnim,
} from "../thps4_skater/convert.ts";
import {
    animRoot,
    descText,
    loadScriptName,
    NAMED_AS,
    type OwnSkater,
    skeletonName,
    thug2ClipsOnto,
    writeSkeletonIds,
} from "../thps4_skater/own_skeleton.ts";
import { type BoneMap, type Carry, type Clip, checkHierarchy, Retarget, type Skeleton } from "./retarget.ts";

export const MODEL = ["Models", "skater_m", "skater_m.skn"] as const;
export const ANIM_SET = "animload_skater_m"; // the skater's animation set (pedpro_*.qb and the skaters run it)
export const BONE_COUNT = 29;
// THPS3's skin's root frame: z-up bones into a y-up model (thug2-thps3-level-converter thps3_peds.ts ROOT)
export const ROOT: skin.Quat = [-Math.SQRT1_2, 0, 0, Math.SQRT1_2];
const FPS = 60; // (the retarget's clips count frames)

// THUG2's THPS6_Human bone <- THPS3's skater bone (its number in skater_m.skn; the source skeleton's index is one more:
// index 0 is the root made below).
export const BONES: Readonly<Record<string, number | { follow: string; fraction: number }>> = {
    bone_pelvis: 1,
    Bone_Stomach_Lower: 6,
    Bone_chest: 7,
    bone_neck: 8,
    bone_head: 9,
    Bone_Collar_L: 16,
    bone_bicep_L: 17,
    Bone_forearm_L: 18,
    bone_wrist_l: 19,
    bone_palm_l: 20,
    Bone_fingers_Base_L: 21,
    Bone_Shoulder_L: { follow: "bone_bicep_L", fraction: SHOULDER_FRACTION },
    Bone_Collar_R: 10,
    bone_bicep_R: 11,
    Bone_forearm_R: 12,
    bone_wrist_r: 13,
    bone_palm_r: 14,
    Bone_fingers_Base_R: 15,
    Bone_Shoulder_R: { follow: "bone_bicep_R", fraction: SHOULDER_FRACTION },
    Bone_Thigh_L: 2,
    Bone_knee_L: 3,
    bone_ankle_l: 4,
    Bone_toe_L: 5,
    Bone_Thigh_R: 22,
    Bone_knee_R: 23,
    bone_ankle_r: 24,
    Bone_toe_R: 25,
    bone_board_root: 26,
};
export const ROOT_BONE = "Control_Root"; // <- the root made below
export const CARRIED: Readonly<Record<string, Carry>> = {
    Control_Root: "offset",
    bone_pelvis: "scale",
    bone_board_root: "offset",
};
// the toes' bones (their rest depth below bone 0 is the ground's)
const TOES = [5, 25];

const sub = (a: skin.Vec, b: skin.Vec): skin.Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// THPS3's skater skeleton: the made root (index 0: the turn up, at the ground) and the skin's 29 bones under it.
export function thps3Skeleton(model: skin.Skn): { skeleton: Skeleton; height: number } {
    if (model.bones.length !== BONE_COUNT)
        throw new FormatError(`THPS3's skater_m.skn: ${model.bones.length} bones, not ${BONE_COUNT}`);
    const height = -Math.min(...TOES.map((b) => model.bones[b]!.position[2]));
    const rest = [{ q: ROOT, t: [0, 0, 0] as skin.Vec }];
    const parents = [-1];
    for (const bone of model.bones) {
        if (bone.parent < 0) {
            rest.push({ q: bone.rotation, t: [bone.position[0], bone.position[1], bone.position[2] + height] });
        } else {
            const parent = model.bones[bone.parent]!;
            const inverse = skin.conj(parent.rotation);
            rest.push({
                q: skin.normalize(skin.qmul(inverse, bone.rotation)),
                t: skin.rotate(inverse, sub(bone.position, parent.position)),
            });
        }
        parents.push(bone.parent + 1);
    }
    // (ids: the made root's and the bones' numbers - names only for the log)
    const ids = [checksum("thps3_root"), ...model.bones.map((_, b) => checksum(`thps3_bone${b}`))];
    return { skeleton: { ids, parents, rest }, height };
}

// A THPS3 clip on that skeleton: the root's rest (no keys), bone 0's keys raised to the hips' height; times in frames.
export function thps3Clip(anim: skin.Ska, height: number): Clip {
    return {
        duration: anim.duration,
        rotations: [[], ...anim.rotations.map((keys) => keys.map((k) => ({ time: k.time * FPS, q: k.q })))],
        translations: [
            [],
            ...anim.translations.map((keys, b) =>
                keys.map((k) => ({
                    time: k.time * FPS,
                    t: (b === 0 ? [k.t[0], k.t[1], k.t[2] + height] : [...k.t]) as skin.Vec,
                })),
            ),
        ],
    };
}

// The map onto THUG2's skeleton (BONES by THPS3's numbers; the root to Control_Root).
export function thps3Map(source: Skeleton, target: Skeleton): BoneMap {
    const find = (name: string): number => {
        const i = target.ids.indexOf(checksum(name));
        if (i < 0) throw new FormatError(`retarget: THUG2's skeleton has no bone ${name}`);
        return i;
    };
    const rules: BoneMap["rules"] = target.ids.map(() => ({ kind: "rest" }));
    rules[find(ROOT_BONE)] = { kind: "map", source: 0, carry: CARRIED[ROOT_BONE] ?? null };
    for (const [to, from] of Object.entries(BONES)) {
        const t = find(to);
        rules[t] =
            typeof from === "number"
                ? { kind: "map", source: from + 1, carry: CARRIED[to] ?? null }
                : { kind: "follow", bone: find(from.follow), fraction: from.fraction };
    }
    checkHierarchy(source, target, rules);
    return { rules };
}

// The skater model and a clip of THPS3's install (`data`: its Data folder).
export function readModel(data: string): skin.Skn {
    const file = findCaseless(data, ...MODEL);
    if (file === null) throw new FormatError(`THPS3: no Data\\${MODEL.join("\\")}`);
    return skin.readSkn(fs.readFileSync(file), "skater_m.skn");
}
export function readClipFile(data: string, file: string): skin.Ska {
    const parts = file.replaceAll("/", "\\").split("\\");
    const found = findCaseless(data, ...parts);
    if (found === null) throw new FormatError(`THPS3: no Data\\${file}`);
    return skin.readSka(fs.readFileSync(found), BONE_COUNT, file);
}

// THPS3's skater as a rig for the career's trick animations (menu_level/career_anims.ts): `thps3` THPS3's install
// folder (resolved), `thug2` THUG2's game folder.
export function rig(
    thps3: string,
    thug2: string,
): {
    unreadable(row: { file: string }): string | undefined;
    build(rows: readonly { file: string; desc: string }[]): { clips: Clip[]; retarget: Retarget };
    own(id: string, rows: readonly { file: string; desc: string }[]): OwnSkater;
} {
    const data = findCaseless(thps3, "Data");
    if (data === null) throw new FormatError(`${thps3}: no Data folder`);
    return {
        // (the only two of THPS3's 677 skater clips that don't read: skater_m_KickFlip.ska stores none of its keys'
        // links to their bones' previous keys, and its keys aren't in RenderWare's stream order the other 675 clips'
        // links follow - which bone a key moves can't be told; skater_m_NewNollie.ska has an empty header. The
        // skater set loads only the first: the career's Kickflip keeps THUG2's clip of the name)
        unreadable(row) {
            try {
                readClipFile(data, row.file);
                return undefined;
            } catch (e) {
                // (by name: a linked converter may bring its own copy of the core's class)
                if (e instanceof Error && e.name === "FormatError") return e.message;
                throw e;
            }
        },
        build(rows) {
            const { skeleton, height } = thps3Skeleton(readModel(data));
            const clips = rows.map((row) => thps3Clip(readClipFile(data, row.file), height));
            const target = thug2Skeleton(readThug2Skeleton(thug2));
            return { clips, retarget: new Retarget(skeleton, target, thps3Map(skeleton, target)) };
        },
        // (round T3CAS8) the career's skater on THPS3's own skeleton (buildOwnSkater)
        own: (id, rows) => buildOwnSkater(id, data, thug2, rows),
    };
}

// --- (round T3CAS8) the career's skater on THPS3's own skeleton ------------------------------------------------------
// As round T4CAS3 put THPS4's career skater on THPS4's skeleton (thps4_skater/own_skeleton.ts), the user's rule - the
// career's own game's skater, models and animations:
//   - the skeleton: THPS3's skater rig as above (thps3Skeleton: the made root - the skin's root frame's quarter turn, at
//     the ground - and skater_m.skn's 29 bones in its bind pose, the pose THPS3's Create-a-Skater parts are modelled
//     in), written as THUG2's .ske.xbx under the career's name (`<id>_skater`). Its bones' names: THUG2's skater bone
//     of the same role where BONES maps one (bone_head, the wrists, the hips... - the engine's and THUG2's scripts'
//     lookups by name; the made root Control_Root), the board's wheels THUG2's trucks (own_skeleton.ts NAMED_AS - the
//     user's decision for THPS4's same-named wheels), every other bone THPS3's own (dummy_scale - its hips' root);
//     mirror bones as THPS3's people's (thps3_peds.ts mirrors);
//   - THPS3's clips: every clip of its skater set (ANIM_SET and the sets it calls, Data\Scripts' LoadAnim rows) and the
//     career's, as THPS3 keyed them (thps3Clip - the made root held at its rest), under their own names;
//   - THUG2's skater clips THPS3's set has no clip of the name of: retargeted onto THPS3's skeleton (THUG2 -> THPS3 by
//     BONES read the other way - own_skeleton.ts thug2ClipsOnto), onto the skater's proportions (the clips' bone offsets
//     - convert.ts skaterProportions);
//   - one load script, `load_<id>_skater` (the CAS set's skater_asset_info names it and the skeleton).
// The Create-a-Skater parts are THPS3's skins as the THPS3 converter makes them for this rig (thps3_peds.convertCasPart:
// THPS3's bone numbers, the model turned and raised as bone 0 - the made root's turn), each bone number one on for the
// made root (menu_level/career_cas_thps3.ts) - no rebind.

// THPS3's skater bones by number (skater_m.skn's HAnim ids are these names' checksums, in this order - checked against
// the file, round T3CAS6): its scaling (ApplyScale / weight_table) names bones so.
export const BONE_NAMES: readonly string[] = [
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

// A THPS3 skater bone's name on the career's skeleton (by its number): THUG2's bone of its role, else its own.
export function ownBoneName(bone: number): string {
    for (const [to, from] of Object.entries(BONES)) if (from === bone) return to;
    const own = BONE_NAMES[bone];
    if (own === undefined) throw new FormatError(`THPS3's skater has no bone ${bone}`);
    for (const [to, from] of Object.entries(NAMED_AS)) if (from === own) return to;
    return own;
}

// The skeleton's bone names, in its order: the made root's (ROOT_BONE), then the skin's bones'.
export const ownBoneNames = (): string[] => [ROOT_BONE, ...BONE_NAMES.map((_, b) => ownBoneName(b))];

// A clip on THPS3's skeleton: the made root keyed at its rest (at the start and the end - the clip holds it there).
export function ownClip(anim: skin.Ska, height: number): Clip {
    const clip = thps3Clip(anim, height);
    const end = anim.duration * FPS;
    clip.rotations[0] = [
        { time: 0, q: ROOT },
        { time: end, q: ROOT },
    ];
    clip.translations[0] = [
        { time: 0, t: [0, 0, 0] },
        { time: end, t: [0, 0, 0] },
    ];
    return clip;
}

// The LoadAnim rows of THPS3's skater set (ANIM_SET and the animload_ scripts it calls) in Data\Scripts' .qb files.
export function skaterSetRows(data: string): { desc: string; file: string }[] {
    const dir = findCaseless(data, "Scripts");
    if (dir === null) throw new FormatError("THPS3: no Data\\Scripts");
    const scripts = new Map<number, { file: QbFile; lines: Statement[] }>();
    for (const n of fs.readdirSync(dir).sort()) {
        if (!/^skater_m.*\.qb$/i.test(n)) continue;
        const file = new QbFile(fs.readFileSync(path.join(dir, n)), n);
        for (const [k, lines] of file.scripts) scripts.set(k, { file, lines });
    }
    const rows: { desc: string; file: string }[] = [];
    const seen = new Set<number>();
    const named = (file: QbFile, k: number): string => file.names.get(k) ?? "";
    const visit = (script: number): void => {
        if (seen.has(script)) return;
        seen.add(script);
        const s = scripts.get(script);
        if (s === undefined) return;
        for (const line of s.lines) {
            const first = line[0];
            if (first?.[0] === 0x16 && line.length === 1) {
                const called = first[1].readUInt32LE(0);
                if (/^animload_/i.test(named(s.file, called))) visit(called);
                continue;
            }
            let file = "";
            let desc = "";
            for (let i = 0; i + 2 < line.length; i++) {
                const [t, p] = line[i]!;
                if (t !== 0x16 || line[i + 1]![0] !== 0x07) continue;
                const [vt, vp] = line[i + 2]!;
                const key = p.readUInt32LE(0);
                if (key === checksum("name") && vt === 0x1b) file = rstripNul(vp).toString("latin1");
                if (key === checksum("descChecksum") && vt === 0x16) desc = named(s.file, vp.readUInt32LE(0));
            }
            if (file && desc) rows.push({ desc, file });
        }
    };
    visit(checksum(ANIM_SET));
    return rows;
}

// The career `id`'s skater on THPS3's skeleton: THPS3's Data folder, THUG2's game folder (packed), and the career's
// clips (`rows`: its tricks' - with the skater set's, each name once).
export function buildOwnSkater(
    id: string,
    data: string,
    thug2: string,
    rows: readonly { file: string; desc: string }[],
): OwnSkater {
    const model = readModel(data);
    const { skeleton: bind, height } = thps3Skeleton(model);
    const names = ownBoneNames();
    const ids = names.map(checksum);
    const mirrors = [-1, ...thps3Peds.mirrors(model.bones).map((m) => (m < 0 ? -1 : m + 1))];
    const files = new Map<string, Buffer>();
    const skeleton = skeletonName(id);
    files.set(`skeletons/${skeleton}.ske.xbx`, writeSkeletonIds(ids, bind.parents, mirrors, bind.rest));

    // THPS3's own clips
    const root = animRoot(id);
    const loads: string[] = [];
    const thps3Unread: string[] = [];
    const have = new Set<number>();
    const clips: Clip[] = [];
    const ourFile = (sub: string, file: string): string =>
        `${root}\\${sub}${file.replaceAll("/", "\\").replace(/^anims\\/i, "")}`;
    const all = [...skaterSetRows(data), ...rows];
    for (const row of all) {
        if (have.has(checksum(row.desc))) continue;
        let clip: Clip;
        try {
            clip = ownClip(readClipFile(data, row.file), height);
        } catch (e) {
            if (!(e instanceof Error && e.name === "FormatError")) throw e;
            thps3Unread.push(`${row.desc}: ${e.message}`);
            continue;
        }
        clips.push(clip);
        const ours = ourFile("", row.file);
        files.set(`${ours.replaceAll("\\", "/")}.xbx`, toAnim(clip, row.file));
        loads.push(`    LoadAnim name="${ours.replaceAll("\\", "\\\\")}" descChecksum=${descText(row.desc)}\n`);
        have.add(checksum(row.desc));
    }
    const thps3Count = loads.length;

    // THUG2's clips THPS3's set hasn't, retargeted onto THPS3's skeleton (the skater's proportions)
    const target: Skeleton = { ids: [...ids], parents: [...bind.parents], rest: bind.rest.map((r) => ({ ...r })) };
    skaterProportions(target, clips);
    const byName: Record<string, string> = {};
    for (const [to, from] of Object.entries(BONES)) if (typeof from === "number") byName[to] = to;
    byName[ROOT_BONE] = ROOT_BONE;
    const onto = thug2ClipsOnto(thug2, target, byName, CARRIED, "THPS3", have, (file) => ourFile("THUG2\\", file));
    for (const [k, v] of onto.files) files.set(k, v);
    loads.push(...onto.loads);
    const script = loadScriptName(id);
    const ns =
        `script ${script} {\n    LoadSkeleton name="skeletons/${skeleton}.ske" ${skeleton}\n` +
        `    SetReferenceChecksum ${skeleton}\n${loads.join("")}    SetReferenceChecksum 0\n}\n`;
    const bytes = [...files.values()].reduce((a, b) => a + b.length, 0);
    const byOwn = new Map(BONE_NAMES.map((n, b) => [n, ownBoneName(b)] as const));
    return {
        skeleton,
        script,
        ns,
        files,
        sourceIds: ids,
        boneName: (bone) => byOwn.get(bone.toLowerCase()) ?? bone,
        loaded: have,
        counts: {
            thps4: thps3Count,
            thps4Unread: thps3Unread,
            thug2: onto.retargeted,
            thug2Shadowed: onto.shadowed,
            thug2Unread: onto.thug2Unread,
            bytes,
            worst: onto.worst,
            mean: onto.mean,
            errors: onto.errors,
        },
        report: [
            `its skater on THPS3's own skeleton ${skeleton} (${ids.length} bones, ` +
                `${names.filter((n, b) => b === 0 || n !== BONE_NAMES[b - 1]).length} named as THUG2's): ` +
                `${thps3Count} of THPS3's clips as they are` +
                (thps3Unread.length ? ` (not readable: ${thps3Unread.join("; ")})` : "") +
                `, ${onto.retargeted} of THUG2's retargeted onto it (pose error mean ${onto.mean.toFixed(2)} degrees, ` +
                `worst ${onto.worst.toFixed(2)}; ${onto.shadowed} THUG2 names THPS3's clip plays)` +
                (onto.thug2Unread.length
                    ? `, THUG2's not converted: ${onto.thug2Unread.length} (${onto.thug2Unread.join("; ")})`
                    : "") +
                `, ${(bytes / 1048576).toFixed(1)} MB`,
        ],
    };
}
