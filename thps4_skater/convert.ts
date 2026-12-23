// NOT ORIGINAL - THPS4's skater animations for its luge, slalom and shopping-cart rides (anims\skater_luge,
// skater_slalom, skater_trolley: THPS4's College / London luge runs, Kona's slalom, Alcatraz's cart race) on THUG2's
// skater skeleton (THPS6_Human), for the ported THPS4 career (thug2-thps4-level-converter's thps4_career: THPS4's
// `MakeSkaterGoto ShoppingCart_Start params={racemode=...}` runs THPS4's own ride scripts, skater_shoppingcart.qb, which
// play these names - round LUGE; THUG2 PC has none of the animations).
// Read from the user's THPS4 and THUG2 installs each time; nothing of either game is stored.
//
//     node tools/pipeline/thps4_skater/convert.ts convert --thug2 <game> [--thps4 C:\Games\THPS4] [--out <folder>]
//     node tools/pipeline/thps4_skater/convert.ts selfcheck [--thug2 ..] [--thps4 ..]        # each clip's pose error
//
// make_menu_level makes them itself (installInto) when the game has the converted THPS4 levels.
//
// Round SPECIALTRICK - also the skater's own THPS4 clips the ported career's tricks play that THUG2's skater hasn't
// (the converter's careers\thps4.json skater_anims: London's Ghetto Tag Grind - SprayPaint_Init / _Range / _Out -,
// Kona's Misty Flip): THPS4's skater set's rows of those names (allanims.qb animload_human), retargeted the same way and
// loaded by the same script.
//
// - THPS4's clips: allanims.qb's animload_skater_luge / _slalom / _Trolley (SetReferenceChecksum animload_human: the
//   skater's set) - the names and files (anims\skater_luge\Luge_Idle.ska is Luge_Idleska.dat, cut short in places).
//   THPS4's .ska is THUG2's format with THPS4's own standard-key tables (anims\standardkeyQ / T.bin): read as keys with
//   them (thaw_bmx/ska.ts).
// - THPS4's skater is on its one human skeleton (skeletons\human.ske: 50 bones - names and parents, no rest pose); the
//   rest pose is THPS4's anims\Ped_F\default.ska (one key per bone: the bind pose its skins are in).
// - THUG2's THPS6_Human (Data\skeletons\THPS6_Human.ske.xbx, or Data\pre\skeletons.prx): 50 bones of other names and
//   a deeper spine. The bones map by name (BONES below; retarget/retarget.ts does the rest): THPS4's cloth bones and
//   THUG2's scale / ponytail / cloth bones have no partner (THUG2's rest under their parent); THUG2's Bone_Stomach_Upper
//   has none (the chest takes the whole bend); THUG2's shoulders follow half the bicep's turn (as THUG2's own clips:
//   thaw_bmx's SHOULDER_FRACTION). The hips and the board carry THPS4's movement (the rider lies down on the luge: the
//   hips drop 33 units) - the hips scaled to THUG2's height (its skater's hips rest 39.3 high, THPS4's 42), so the
//   rider lies on the board as high as THPS4's does.
// - Out: anims\THPS4_Skater\<THPS4's folder>\<name>.ska.xbx, and the load script `animload_thps4_skater_vehicles`
//   (SetReferenceChecksum THPS6_human - the skater's set - and a LoadAnim per clip under THPS4's name), which the
//   ported level's load_level_anims runs when the script exists. None of these names is one of THUG2's (selfcheck).

import * as fs from "node:fs";
import * as path from "node:path";
import { parseArgs } from "node:util";
import { findArchive } from "thug2-level-converter-core/level_port/archive_files.ts";
import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import { checksum, QbFile } from "thug2-level-converter-core/level_port/qb.ts";
import { reportLines as syncReportLines, syncWritten } from "thug2-level-converter-core/level_port/qbts/sync.ts";
import {
    type Quat,
    readSkeleton,
    type Track,
    type Vec,
    writeAnim,
} from "thug2-level-converter-core/level_port/thug2_skeleton.ts";
import { helpFromHeader, isMain, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { findCaseless, resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { decodeLatin1 } from "thug2-level-converter-core/lib/text.ts";
import { type Carry, type Clip, mapByName, Retarget, type Skeleton } from "../retarget/retarget.ts";
import * as ska from "../thaw_bmx/ska.ts";
import { buildOwnSkater, type OwnSkater } from "./own_skeleton.ts";

export const STAGING = "thug2-decomp-thps4-skater";
export const MANIFEST = "thps4_skater.json";
export const SCRIPTS = "scripts/thps4_skater/thps4_skater.ns";
export const LOAD_SCRIPT = "animload_thps4_skater_vehicles"; // (the converter's load_level_anims runs it)
export const ANIM_ROOT = "anims\\THPS4_Skater";
export const REFERENCE = "THPS6_human"; // the skater's animation set
export const SETS = ["animload_skater_luge", "animload_skater_slalom", "animload_skater_Trolley"] as const;
// THPS4's skater set (its tricks' clips: anims\skater_specials...) - the rows the career's skater_anims name
export const SKATER_SET = "animload_human";
// the converter's career file in the game's THPS4 staging folder, and its list of the clips its tricks play
export const CAREER_FILE = ["careers", "thps4.json"] as const;
export const CAREER_ANIMS = "skater_anims";
export const SHOULDER_FRACTION = 0.5;

// THUG2's THPS6_Human bone <- THPS4's human bone.
export const BONES: Readonly<Record<string, string | { follow: string; fraction: number }>> = {
    Control_Root: "dummy_scale_zz",
    bone_pelvis: "pelvis",
    Bone_Stomach_Lower: "stomach",
    Bone_chest: "chest",
    bone_neck: "neck",
    bone_head: "head",
    Bone_Collar_L: "left_collar",
    bone_bicep_L: "left_bicep",
    Bone_forearm_L: "left_forearm",
    bone_wrist_l: "left_wrist",
    bone_palm_l: "left_palm",
    Bone_thumb_L: "left_thumb_base",
    Bone_forefinger_base_L: "left_forefinger_base",
    Bone_forefinger_tip_L: "left_forefinger_tip",
    Bone_fingers_Base_L: "left_fingers_base",
    Bone_fingers_tip_L: "left_fingers_tip",
    Bone_Shoulder_L: { follow: "bone_bicep_L", fraction: SHOULDER_FRACTION },
    Bone_Collar_R: "right_collar",
    bone_bicep_R: "right_bicep",
    Bone_forearm_R: "right_forearm",
    bone_wrist_r: "right_wrist",
    bone_palm_r: "right_palm",
    Bone_thumb_R: "right_thumb_base",
    Bone_forefinger_base_R: "right_forefinger_base",
    bone_forefinger_tip_r: "right_forefinger_tip",
    Bone_fingers_Base_R: "right_fingers_base",
    Bone_fingers_tip_R: "right_fingers_tip",
    Bone_Shoulder_R: { follow: "bone_bicep_R", fraction: SHOULDER_FRACTION },
    Bone_Thigh_L: "left_hip",
    Bone_knee_L: "left_knee",
    bone_ankle_l: "left_ankle",
    Bone_toe_L: "left_toes",
    Bone_Thigh_R: "right_hip",
    Bone_knee_R: "right_knee",
    bone_ankle_r: "right_ankle",
    Bone_toe_R: "right_toes",
    bone_board_root: "burnq_board",
};
// The bones that carry the clips' movement: the hips scaled to THUG2's height, the root and the board as they move.
export const CARRIED: Readonly<Record<string, Carry>> = {
    Control_Root: "offset",
    bone_pelvis: "scale",
    bone_board_root: "offset",
};

export interface LoadRow {
    set: string;
    path: string; // THPS4's "anims\\skater_luge\\Luge_Idle.ska"
    desc: string;
}

// The LoadAnim rows of the three sets in THPS4's allanims.qb (name="..." descChecksum=<name>), in order - and of the
// skater set's, those named in `skaterAnims` (case ignored, as the checksum).
export function loadRows(allanims: QbFile, skaterAnims: readonly string[] = []): LoadRow[] {
    const name = checksum("name");
    const desc = checksum("descChecksum");
    const rows: LoadRow[] = [];
    const wanted = new Set(skaterAnims.map((a) => checksum(a)));
    for (const set of wanted.size ? [...SETS, SKATER_SET] : SETS) {
        const lines = allanims.scripts.get(checksum(set));
        if (lines === undefined) throw new FormatError(`THPS4's allanims.qb: no ${set}`);
        for (const line of lines) {
            let file = "";
            let d = 0;
            for (let i = 0; i + 2 < line.length; i++) {
                const [t, p] = line[i]!;
                if (t !== 0x16 || line[i + 1]![0] !== 0x07) continue;
                const [vt, vp] = line[i + 2]!;
                if (p.readUInt32LE(0) === name && vt === 0x1b) file = decodeLatin1(vp).replace(/\0+$/, "");
                if (p.readUInt32LE(0) === desc && vt === 0x16) d = vp.readUInt32LE(0);
            }
            if (!file) continue;
            if (set === SKATER_SET && !wanted.has(d)) continue;
            const text = allanims.names.get(d);
            if (text === undefined) throw new FormatError(`${set}: ${file}'s descChecksum has no name`);
            rows.push({ set, path: file, desc: text });
        }
    }
    return rows;
}

// THPS4's file of "anims\\skater_luge\\Luge_Idle.ska": anims\skater_luge\Luge_Idleska.dat (names cut at 31 characters:
// the longest file whose name starts the wanted one, within two characters).
export function thps4File(data: string, file: string): string | null {
    const parts = file.replaceAll("/", "\\").split("\\");
    const wanted = `${parts.at(-1)!.replace(/\.ska$/i, "")}ska.dat`.toLowerCase();
    const dir = findCaseless(data, ...parts.slice(0, -1));
    if (dir === null) return null;
    // THPS4's data names a clip <name>ska.dat (1,648 of its 1,717) or <name>.ska (19), each cut to at most 30
    // characters (50 are cut: OneFootBluntKickFlip_Outska.d, Ped_PNT_CrouchStrokeFromCrouch) - a file whose name is
    // a form's first 29 or more characters (or all of it) is the clip - the THPS4 converter's findModelFile rule
    // (DISC_NAME_LIMIT 29); all 1,589 clips allanims.qb names are found.
    const plain = `${parts.at(-1)!.replace(/\.ska$/i, "")}.ska`.toLowerCase();
    let best: string | null = null;
    for (const e of fs.readdirSync(dir)) {
        const have = e.toLowerCase();
        if (have === wanted || have === plain) return path.join(dir, e);
        const cut = [wanted, plain].some((form) => form.startsWith(have) && have.length >= Math.min(form.length, 29));
        if (cut && (best === null || e.length > best.length)) best = e;
    }
    return best === null ? null : path.join(dir, best);
}

// THPS4's .ska as a clip (Hamilton quaternions, frames; translations in units).
export function readClip(data: Buffer, tables: ska.KeyTables, name: string): Clip {
    const s = ska.readSka(data, "thug2", tables, name);
    if (s.partial !== undefined) throw new FormatError(`${name}: a partial animation`);
    return {
        duration: s.duration,
        rotations: s.rotations.map((keys) => keys.map((k) => ({ time: k.time, q: ska.keyQuat(k) }))),
        translations: s.translations.map((keys) =>
            keys.map((k) => ({ time: k.time, t: k.xyz.map((v) => v / ska.T_SCALE) as Vec })),
        ),
    };
}

// THPS4's human skeleton: bones and parents from skeletons\human.ske (u32 version, u32 count, the names, the parents
// (0: none), the mirrors), the rest pose from the bind pose clip (frame 0 of each bone).
export function thps4Skeleton(ske: Buffer, bind: Clip): Skeleton {
    const count = ske.readUInt32LE(4);
    if (ske.length !== 8 + 12 * count)
        throw new FormatError(`THPS4's human.ske: ${ske.length} bytes for ${count} bones`);
    const ids = [...Array(count)].map((_, i) => ske.readUInt32LE(8 + 4 * i));
    const parents = [...Array(count)].map((_, i) => {
        const p = ske.readUInt32LE(8 + 4 * count + 4 * i);
        return p === 0 ? -1 : ids.indexOf(p);
    });
    if (bind.rotations.length !== count) throw new FormatError(`THPS4's bind pose: ${bind.rotations.length} bones`);
    const rest = ids.map((_, b) => ({
        q: (bind.rotations[b]![0]?.q ?? [0, 0, 0, 1]) as Quat,
        t: (bind.translations[b]![0]?.t ?? [0, 0, 0]) as Vec,
    }));
    return { ids, parents, rest };
}

// The skater's own bone lengths: the skater's clips hold each bone's offset as a key (the same in every clip but for
// the hips and the board, which they move), and they're the skater's, not the bind pose clip's (a person's: THPS4's
// skater has longer toes, a lower collar...). Each bone's offset the most clips start with; the carried bones keep the
// bind pose's.
export function skaterProportions(source: Skeleton, clips: readonly Clip[]): void {
    source.rest.forEach((r, b) => {
        const counts = new Map<string, [number, Vec]>();
        for (const c of clips) {
            const k = c.translations[b]![0];
            if (k === undefined) continue;
            const key = k.t.map((v) => v.toFixed(3)).join(",");
            const have = counts.get(key);
            counts.set(key, [(have?.[0] ?? 0) + 1, k.t]);
        }
        const best = [...counts.values()].sort((x, y) => y[0] - x[0])[0];
        if (best !== undefined && best[0] * 2 > clips.length) r.t = best[1];
    });
}

export function thug2Skeleton(data: Buffer): Skeleton {
    const count = data.readUInt32LE(8);
    const ids = [...Array(count)].map((_, i) => data.readUInt32LE(12 + 4 * i));
    const s = readSkeleton(data, "THPS6_Human.ske.xbx");
    return { ids, parents: s.parents, rest: s.rest };
}

// (round T1CUTACTORS) THUG2's animation cache: a compressed clip is copied into it the first time it plays unless its
// flags have 0x1000 (JointClipFrames::get_frames), and an entry starts each bone's keys at a 16-bit byte offset - the
// copy (the reference build's 0x00485270) writes at offset & 0xFFFF, so keys past 64 KB wrap round onto the first
// bones'. THUG2 runs the cache as "fullres" (the startup script's DefCacheType: 20-byte rotation keys, 16-byte
// translation keys). THUG2's own clips fit it or carry the flag (all its cutscene clips do); a retargeted clip has a
// key a frame and may not fit.
export const NO_CACHE_FLAG = 0x1000;
const CACHE_OFFSET_LIMIT = 0x10000;
export const fitsAnimCache = (rotationKeys: number, translationKeys: number): boolean =>
    20 * rotationKeys < CACHE_OFFSET_LIMIT && 16 * translationKeys < CACHE_OFFSET_LIMIT;

// A clip the cache can't hold played from its own keys: the no-cache flag set (its header: u32 version, flags,
// f32 duration, u32 bones, rotation keys, translation keys).
export function uncachedWhenTooLong(anim: Buffer): Buffer {
    if (fitsAnimCache(anim.readUInt32LE(0x10), anim.readUInt32LE(0x14))) return anim;
    anim.writeUInt32LE((anim.readUInt32LE(4) | NO_CACHE_FLAG) >>> 0, 4);
    return anim;
}

// A retargeted clip as THUG2's file (frames -> seconds); one past the animation cache's reach isn't cached.
export function toAnim(clip: Clip, name: string): Buffer {
    const tracks: Track[] = clip.rotations.map((keys, b) => ({
        rotations: keys.map((k) => ({ time: k.time / 60, q: k.q })),
        translations: clip.translations[b]!.map((k) => ({ time: k.time / 60, t: k.t })),
    }));
    return uncachedWhenTooLong(writeAnim(clip.duration, tracks, name));
}

export const ourPath = (row: LoadRow): string => `${ANIM_ROOT}\\${row.path.replace(/^anims[\\/]/i, "")}`;

export function scriptText(rows: readonly LoadRow[]): string {
    const loads = rows
        .map((r) => `    LoadAnim name="${ourPath(r).replaceAll("\\", "\\\\")}" descChecksum=${r.desc}\n`)
        .join("");
    return `script ${LOAD_SCRIPT} {\n    SetReferenceChecksum ${REFERENCE}\n${loads}    SetReferenceChecksum 0\n}\n`;
}

export interface Inputs {
    thps4: string; // THPS4's resolved Game folder
    thug2: string; // THUG2's game folder
    skaterAnims?: readonly string[]; // the skater set's clips the career's tricks play (careerSkaterAnims)
}

export function inputs(thps4: string, thug2: string): Inputs {
    return { thps4: resolveInstall(thps4, "thps4"), thug2, skaterAnims: careerSkaterAnims(thug2) };
}

// The skater clips the converted THPS4 career's tricks play (<game>\thug2-decomp-thps4\careers\thps4.json
// skater_anims), none when there is no such file or list.
export function careerSkaterAnims(thug2: string): string[] {
    const file = findCaseless(thug2, "thug2-decomp-thps4", ...CAREER_FILE);
    if (file === null) return [];
    const list = (JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>)[CAREER_ANIMS];
    return Array.isArray(list) ? list.filter((a): a is string => typeof a === "string") : [];
}

export function readThug2Skeleton(thug2: string): Buffer {
    const loose = findCaseless(thug2, "Data", "skeletons", "THPS6_Human.ske.xbx");
    if (loose !== null) return fs.readFileSync(loose);
    const pre = findArchive(thug2, "Data", "pre", "skeletons.prx");
    const packed = pre === null ? null : prx.find(pre, "skeletons\\THPS6_Human.ske.xbx");
    if (packed === null) throw new FormatError(`${thug2}: no Data\\skeletons\\THPS6_Human.ske.xbx`);
    return packed;
}

export interface Built {
    files: Map<string, Buffer>; // relative path (with /) -> bytes
    rows: LoadRow[];
    report: string[];
    errors: { desc: string; worst: number; mean: number; bone: number }[];
}

export function build(i: Inputs): Built {
    const data = findCaseless(i.thps4, "data");
    if (data === null) throw new FormatError(`${i.thps4}: no data folder`);
    const need = (...parts: string[]): string => {
        const f = findCaseless(data, ...parts);
        if (f === null) throw new FormatError(`THPS4: no data\\${parts.join("\\")}`);
        return f;
    };
    const tables: ska.KeyTables = {
        q: fs.readFileSync(need("anims", "standardkeyQ.bin")),
        t: fs.readFileSync(need("anims", "standardkeyT.bin")),
    };
    const allanims = new QbFile(fs.readFileSync(need("scripts", "allanims.qb")), "allanims.qb");
    const bindFile = thps4File(data, "anims\\Ped_F\\default.ska");
    if (bindFile === null) throw new FormatError("THPS4: no anims\\Ped_F\\default.ska (the bind pose)");
    const source = thps4Skeleton(
        fs.readFileSync(need("skeletons", "human.ske")),
        readClip(fs.readFileSync(bindFile), tables, "default.ska"),
    );
    const target = thug2Skeleton(readThug2Skeleton(i.thug2));
    const rows = loadRows(allanims, i.skaterAnims ?? []);
    const clips = rows.map((row) => {
        const file = thps4File(data, row.path);
        if (file === null) throw new FormatError(`THPS4: no file of ${row.path}`);
        const clip = readClip(fs.readFileSync(file), tables, row.path);
        if (clip.rotations.length !== source.ids.length)
            throw new FormatError(`${row.path}: ${clip.rotations.length} bones`);
        return clip;
    });
    skaterProportions(source, clips);
    const retarget = new Retarget(source, target, mapByName(source, target, BONES, CARRIED));
    const files = new Map<string, Buffer>();
    const errors: Built["errors"] = [];
    for (const [n, row] of rows.entries()) {
        const clip = clips[n]!;
        const out = retarget.clip(clip);
        errors.push({ desc: row.desc, ...retarget.poseError(clip, out) });
        files.set(`${ourPath(row).replaceAll("\\", "/")}.xbx`, toAnim(out, row.path));
    }
    const worst = errors.reduce((a, e) => Math.max(a, e.worst), 0);
    const mean = errors.reduce((a, e) => a + e.mean, 0) / Math.max(1, errors.length);
    const report = [
        `${rows.length} clips (${[...SETS, SKATER_SET].map((s) => `${s}: ${rows.filter((r) => r.set === s).length}`).join(", ")}) on THPS6_Human`,
        `pose error (bone directions vs THPS4's): mean ${mean.toFixed(2)} degrees, worst ${worst.toFixed(2)}`,
    ];
    files.set(SCRIPTS, Buffer.from(scriptText(rows), "utf8"));
    files.set(
        MANIFEST,
        Buffer.from(
            `${JSON.stringify({ script: LOAD_SCRIPT, reference: REFERENCE, anims: rows.map((r) => r.desc) }, null, 2)}\n`,
            "utf8",
        ),
    );
    return { files, rows, report, errors };
}

// (round CAREERANIMS) THPS4's skater as a rig for the career's trick animations (menu_level/career_anims.ts): the clips
// of THPS4's skater set the career's trick set names, on the human skeleton with the skater's own proportions (those
// clips' bone offsets, skaterProportions), mapped onto THUG2's skater as the rides' clips are. `thps4` the resolved
// Game folder, `thug2` THUG2's.
export function rig(
    thps4: string,
    thug2: string,
): {
    unreadable(row: { file: string }): string | undefined;
    build(rows: readonly { file: string; desc: string }[]): { clips: Clip[]; retarget: Retarget };
    own(id: string, rows: readonly { file: string }[]): OwnSkater;
} {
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
    const bones = fs.readFileSync(need("skeletons", "human.ske")).readUInt32LE(4);
    return {
        unreadable(row) {
            const file = thps4File(data, row.file);
            if (file === null) return `no file of ${row.file}`;
            try {
                const clip = readClip(fs.readFileSync(file), tables, row.file);
                return clip.rotations.length === bones ? undefined : `${clip.rotations.length} bones, not ${bones}`;
            } catch (e) {
                // (by name: a linked converter may bring its own copy of the core's class)
                if (e instanceof Error && e.name === "FormatError") return e.message;
                throw e;
            }
        },
        build(rows) {
            const bindFile = thps4File(data, "anims\\Ped_F\\default.ska");
            if (bindFile === null) throw new FormatError("THPS4: no anims\\Ped_F\\default.ska (the bind pose)");
            const source = thps4Skeleton(
                fs.readFileSync(need("skeletons", "human.ske")),
                readClip(fs.readFileSync(bindFile), tables, "default.ska"),
            );
            const clips = rows.map((row) => {
                const file = thps4File(data, row.file);
                if (file === null) throw new FormatError(`THPS4: no file of ${row.file}`);
                const clip = readClip(fs.readFileSync(file), tables, row.file);
                if (clip.rotations.length !== source.ids.length)
                    throw new FormatError(`${row.file}: ${clip.rotations.length} bones`);
                return clip;
            });
            skaterProportions(source, clips);
            const target = thug2Skeleton(readThug2Skeleton(thug2));
            return { clips, retarget: new Retarget(source, target, mapByName(source, target, BONES, CARRIED)) };
        },
        // (round T4CAS3) the career's skater on THPS4's own skeleton (own_skeleton.ts)
        // (round T4MINI2: with the career's skater_anims of THPS4's other sets - its minigames' clips)
        own: (id, rows) => buildOwnSkater(id, thps4, thug2, rows, careerSkaterAnims(thug2)),
    };
}

// Writes `built` into `folder` (the staging folder or the overlay).
export function writeFiles(built: Built, folder: string, only?: (rel: string) => boolean): string[] {
    const done: string[] = [];
    for (const [rel, bytes] of built.files) {
        if (only !== undefined && !only(rel)) continue;
        const to = path.join(folder, ...rel.split("/"));
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.writeFileSync(to, bytes);
        done.push(rel);
    }
    return done;
}

// THUG2's own animation names (Data\scripts\allanims.ns, an unpacked game) that these would shadow.
export function clashes(thug2: string, rows: readonly LoadRow[]): string[] | null {
    const ns = findCaseless(thug2, "Data", "scripts", "allanims.ns");
    if (ns === null) return null;
    const text = fs.readFileSync(ns, "utf8").toLowerCase();
    return rows.filter((r) => new RegExp(`descchecksum=${r.desc.toLowerCase()}\\b`).test(text)).map((r) => r.desc);
}

export function main(argv: string[]): number {
    const { values, positionals } = parseArgs({
        args: argv,
        options: {
            thps4: { type: "string", default: "C:\\Games\\THPS4" },
            thug2: { type: "string", default: "C:\\Games\\THUG2" },
            out: { type: "string" },
        },
        allowPositionals: true,
    });
    const what = positionals[0] ?? "convert";
    const built = build(inputs(values.thps4!, values.thug2!));
    for (const line of built.report) print(line);
    if (what === "selfcheck") {
        for (const e of built.errors)
            print(`  ${e.desc}: mean ${e.mean.toFixed(2)}, worst ${e.worst.toFixed(2)} (THUG2 bone ${e.bone})`);
        const clash = clashes(values.thug2!, built.rows);
        print(
            clash === null
                ? "(no Data\\scripts\\allanims.ns to compare names with)"
                : `names THUG2 has too: ${clash.length}`,
        );
        return clash?.length ? 1 : 0;
    }
    if (what !== "convert") {
        process.stderr.write(`unknown command ${what}\n`);
        return 2;
    }
    const out = values.out ?? path.join(values.thug2!, STAGING);
    fs.rmSync(out, { recursive: true, force: true });
    print(`${writeFiles(built, out).length} files into ${out}`);
    // (an unpacked game: the .qb / .ts pairs written brought into step - core qbts/sync.ts syncWritten; nothing on a
    // packed game or outside one)
    const synced = syncWritten(out);
    for (const line of synced ? syncReportLines(synced) : []) print(`scripts (unpacked game): ${line}`);
    return synced?.errors.length || synced?.failed.length ? 1 : 0;
}

if (isMain(import.meta.url)) {
    helpFromHeader(import.meta.url);
    await runMain(() => main(process.argv.slice(2)));
}
