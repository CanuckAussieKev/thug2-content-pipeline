// NOT ORIGINAL - (round T1ANIMS) THUG1's career skater on THUG1's own skeleton, with THUG1's own skater animations.
//
// As rounds T4CAS3 / T3CAS8 put THPS4's and THPS3's career skaters on their own games' skeletons
// (thps4_skater/own_skeleton.ts, retarget/thps3_skater.ts - the user's rule: the career's own game's skater, models and
// animations), and as the career's trick set already runs THUG1's whole skater layer (round T1SKATER):
//   - the skeleton: THUG1's skater skeleton, THPS5_human (Data\pre\skeletons.pre skeletons\THPS5_human.ske.xbx - 55
//     bones, THUG2's file format; THUG1's skater parts are skinned to it, thug2-thug1-level-converter thug1_cas.ts),
//     written byte for byte under the career's own name (`<id>_skater`: THUG1's people load THPS5_human with the levels
//     that have them - thug1_peds.ts - and a level's unload takes it away). Its bones keep THUG1's names: 47 are THUG2's
//     skater bones' own names (the head, the wrists and palms the engine looks up...), the other 8 THUG1's alone
//     (Bone_Jaw, Bone_Brow, Bone_PonyTail_2, Cloth_Hat, the cuffs and trousers' cloth bones);
//   - THUG1's clips: every LoadAnim row under its skater's reference (`SetReferenceChecksum animload_THPS5_human`) of the
//     sets THUG1's start-up loads for its skater (startup.qb load_permanent_anims: animload_THPS5_human, the anims.pre
//     set; load_unloadable_anims: animload_THPS5_human_unloadable, unloadableanims.pre - followed through the sets they
//     run), each file as THUG1 wrote it with its standard-key table keys written out (core thug2_skeleton.untableAnim,
//     as THUG1's people's and cutscenes'), and THUG2's no-cache flag on one past the animation cache's reach
//     (thps4_skater/convert.ts uncachedWhenTooLong - THUG1's clips have a key a frame); under its own name;
//   - THUG2's skater clips THUG1's set has no clip of the name of (what THUG2's scripts still play on the career's
//     skater: the front end's idles, THUG2's states a converted level sends the skater into): retargeted onto THPS5_human
//     bone by bone of the same name (retarget.ts sameNameRules, THUG2 -> THUG1 - the rule THUG1's parts were re-skinned
//     onto THUG2's by before this round, read the other way; the hips and the board carry their clip's positions),
//     onto the skater's proportions (convert.ts skaterProportions over THUG1's clips) - own_skeleton.ts thug2ClipsOnto;
//   - one load script, `load_<id>_skater` (the career's Create-a-Skater set names it and the skeleton in its
//     skater_asset_info - career_cas.ts; the engine loads them once and puts the skater on the skeleton while the career
//     runs: src/game/rider/skater_rig.h).
// The Create-a-Skater parts are THUG1's skins on THPS5_human as they are (no rebind), and the cutscenes' stand-ins keep
// THUG1's own animations on THPS5_human (the converter's - career_cutscenes.ts retargets them only for a skater on
// THUG2's rig). Read from the user's THUG1 install each time; nothing of THUG1 is stored.

import { findArchive } from "thug2-level-converter-core/level_port/archive_files.ts";
import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import { checksum, QbFile, type Statement } from "thug2-level-converter-core/level_port/qb.ts";
import { untableAnim } from "thug2-level-converter-core/level_port/thug2_skeleton.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import {
    readClip,
    readThug2Skeleton,
    skaterProportions,
    thug2Skeleton,
    uncachedWhenTooLong,
} from "../thps4_skater/convert.ts";
import {
    animRoot,
    descText,
    loadScriptName,
    type OwnSkater,
    referenceRows,
    skeletonName,
    thug2ClipsOnto,
} from "../thps4_skater/own_skeleton.ts";
import { type Clip, checkHierarchy, Retarget, type Skeleton, sameNameRules } from "./retarget.ts";

// THUG1's skater's animation reference (its animload scripts' SetReferenceChecksum) and its skeleton's file.
export const REFERENCE = "animload_THPS5_human";
export const SKELETON_FILE = "skeletons\\THPS5_human.ske.xbx";
// The skater skeleton's name in THUG1's scripts (bails.qb BailBoardComponents' skeleton component: the board a bail
// throws, made of the skater's own board geometry - SKELETON_FILE's name)
export const SKELETON = "THPS5_human";
// THUG1's start-up scripts that load its skater's sets in a single-player game (startup.qb: load_permanent_anims,
// load_unloadable_anims; load_net_anims is a net game's).
export const SKATER_LOADERS: readonly string[] = ["load_permanent_anims", "load_unloadable_anims"];
// The root of the skater set the trick set's animations are read against (career_anims.ts SKATER_RIGS animSet).
export const ANIM_SET = "animload_THPS5_human";
// THUG1's archives its skater's clips and its standard key tables are in.
export const ARCHIVES: readonly string[] = ["anims.pre", "unloadableanims.pre", "netanims.pre"];
const BITS = "Bits.pre";
export const BONES = 55;

// A statement that runs a script of `names` - `<name>` or `<name> <...>` (THUG1's sets pass their LoadFunction on).
export function calledScript(line: Statement): number | undefined {
    const first = line[0];
    if (first?.[0] !== 0x16) return undefined;
    if (line.length === 1 || (line.length === 2 && line[1]![0] === 0x2c)) return first[1].readUInt32LE(0);
    return undefined;
}

// The scripts `roots` run, closed over the file's statements that run a script (the roots included; a script another
// file defines is listed, not followed).
export function scriptsRun(file: QbFile, roots: readonly number[]): number[] {
    const out = new Set<number>();
    const todo = [...roots];
    while (todo.length) {
        const k = todo.pop()!;
        if (out.has(k)) continue;
        out.add(k);
        for (const line of file.scripts.get(k) ?? []) {
            const called = calledScript(line);
            if (called !== undefined) todo.push(called);
        }
    }
    return [...out];
}

// THUG1's skater set: the LoadAnim rows under its skater's reference of the sets its start-up loads (`startup`:
// startup.qb, `allanims`: allanims.qb - THUG1's, read with its random weights).
export function skaterRows(startup: QbFile, allanims: QbFile): { desc: string; file: string }[] {
    const sets = scriptsRun(startup, SKATER_LOADERS.map(checksum)).filter((k) => allanims.scripts.has(k));
    const run = scriptsRun(allanims, sets).filter((k) => allanims.scripts.has(k));
    return referenceRows(
        allanims,
        REFERENCE,
        run.map((k) => allanims.names.get(k) ?? ""),
    );
}

// THUG1's install, read: its Data folder, its archives' clips (by file name, lower case, no .xbx), its key tables, its
// skater skeleton (the file and as a Skeleton), and its scripts.
export class Thug1Skater {
    readonly data: string;
    private readonly clips = new Map<string, Buffer>();
    readonly tables: { q: Buffer; t: Buffer };
    readonly skeletonFile: Buffer;
    readonly skeleton: Skeleton;
    private readonly scripts = new Map<string, Buffer>();

    constructor(install: string) {
        const data = findCaseless(install, "data") ?? findCaseless(install, "game", "data");
        if (data === null) throw new FormatError(`${install}: no THUG1 data folder`);
        this.data = data;
        const pre = (name: string): string => {
            const f = findArchive(data, "pre", name);
            if (f === null) throw new FormatError(`THUG1: no Data\\pre\\${name}`);
            return f;
        };
        for (const archive of ARCHIVES)
            for (const [n, bytes] of prx.entries(pre(archive), (x) => x.toLowerCase().endsWith(".ska.xbx"))) {
                const k = n
                    .toLowerCase()
                    .replaceAll("/", "\\")
                    .replace(/\.xbx$/, "");
                if (!this.clips.has(k)) this.clips.set(k, bytes);
            }
        const q = prx.find(pre(BITS), "anims\\standardkeyQ.bin");
        const t = prx.find(pre(BITS), "anims\\standardkeyT.bin");
        if (q === null || t === null) throw new FormatError("THUG1: no standard key tables in Bits.pre");
        this.tables = { q, t };
        const ske = prx.find(pre("skeletons.pre"), SKELETON_FILE);
        if (ske === null) throw new FormatError(`THUG1: no ${SKELETON_FILE} in skeletons.pre`);
        this.skeletonFile = ske;
        this.skeleton = thug2Skeleton(ske);
        if (this.skeleton.ids.length !== BONES)
            throw new FormatError(`THUG1's THPS5_human: ${this.skeleton.ids.length} bones, not ${BONES}`);
        for (const [n, bytes] of prx.entries(pre("qb.pre"), (x) => /\.qb$/i.test(x)))
            this.scripts.set(n.toLowerCase().replaceAll("/", "\\").replace(/^.*\\/, ""), bytes);
    }

    script(name: string): QbFile {
        const bytes = this.scripts.get(name.toLowerCase());
        if (bytes === undefined) throw new FormatError(`THUG1: no scripts\\${name} in qb.pre`);
        return new QbFile(bytes, name, true);
    }

    // THUG1's skater set's rows.
    rows(): { desc: string; file: string }[] {
        return skaterRows(this.script("startup.qb"), this.script("allanims.qb"));
    }

    // A clip's file as THUG2's (its table keys written out, the no-cache flag past the cache's reach); throws
    // FormatError when THUG1's archives haven't it or it can't be read.
    clipFile(file: string): Buffer {
        const raw = this.clips.get(file.toLowerCase().replaceAll("/", "\\"));
        if (raw === undefined) throw new FormatError(`no file of ${file} in THUG1's archives`);
        const bytes = untableAnim(raw, this.tables.q, this.tables.t, file);
        if (bytes.readUInt32LE(0xc) !== BONES) throw new FormatError(`${bytes.readUInt32LE(0xc)} bones`);
        return uncachedWhenTooLong(bytes);
    }
}

// (no table keys once written out)
const NO_TABLES = { q: Buffer.alloc(0), t: Buffer.alloc(0) };

const why = (e: unknown): string => {
    // (by name: a linked converter may bring its own copy of the core's class)
    if (e instanceof Error && e.name === "FormatError") return e.message;
    throw e;
};

// The career `id`'s skater on THUG1's skeleton: THUG1's install read (`thug1`), THUG2's game folder (`thug2`) and the
// career's clips (`rows`: its tricks' - with the skater set's, each name once).
export function buildOwnSkater(
    id: string,
    thug1: Thug1Skater,
    thug2: string,
    rows: readonly { file: string; desc: string }[],
): OwnSkater {
    const files = new Map<string, Buffer>();
    const skeleton = skeletonName(id);
    files.set(`skeletons/${skeleton}.ske.xbx`, thug1.skeletonFile);

    // THUG1's own clips
    const root = animRoot(id);
    const loads: string[] = [];
    const unread: string[] = [];
    const have = new Set<number>();
    const clips: Clip[] = [];
    const ourFile = (sub: string, file: string): string =>
        `${root}\\${sub}${file.replaceAll("/", "\\").replace(/^anims\\/i, "")}`;
    let uncached = 0;
    for (const row of [...thug1.rows(), ...rows]) {
        if (have.has(checksum(row.desc))) continue;
        let bytes: Buffer;
        try {
            bytes = thug1.clipFile(row.file);
        } catch (e) {
            unread.push(`${row.desc}: ${why(e)}`);
            continue;
        }
        if (bytes.readUInt32LE(4) & 0x1000) uncached++;
        // (the skater's proportions: from its whole clips - a partial one keys only some bones)
        if (!(bytes.readUInt32LE(4) & 0x80000))
            try {
                clips.push(readClip(bytes, NO_TABLES, row.file));
            } catch (e) {
                why(e);
            }
        const ours = ourFile("", row.file);
        files.set(`${ours.replaceAll("\\", "/")}.xbx`, bytes);
        loads.push(`    LoadAnim name="${ours.replaceAll("\\", "\\\\")}" descChecksum=${descText(row.desc)}\n`);
        have.add(checksum(row.desc));
    }
    const own = loads.length;

    // THUG2's clips THUG1's set hasn't, retargeted onto THUG1's skeleton (the skater's proportions)
    const target: Skeleton = {
        ids: [...thug1.skeleton.ids],
        parents: [...thug1.skeleton.parents],
        rest: thug1.skeleton.rest.map((r) => ({ ...r })),
    };
    skaterProportions(target, clips);
    const onto = thug2ClipsOnto(
        thug2,
        target,
        {},
        {},
        "THUG1",
        have,
        (file) => ourFile("THUG2\\", file),
        (s, t) => {
            const rules = sameNameRules(s, t);
            checkHierarchy(s, t, rules);
            return { rules };
        },
    );
    for (const [k, v] of onto.files) files.set(k, v);
    loads.push(...onto.loads);
    const script = loadScriptName(id);
    const ns =
        `script ${script} {\n    LoadSkeleton name="skeletons/${skeleton}.ske" ${skeleton}\n` +
        `    SetReferenceChecksum ${skeleton}\n${loads.join("")}    SetReferenceChecksum 0\n}\n`;
    const bytes = [...files.values()].reduce((a, b) => a + b.length, 0);
    const thug2Ids = new Set(thug2Skeleton(readThug2Skeleton(thug2)).ids);
    const shared = target.ids.filter((b) => thug2Ids.has(b)).length;
    return {
        skeleton,
        script,
        ns,
        files,
        sourceIds: [...target.ids],
        boneName: (bone) => bone,
        loaded: have,
        counts: {
            thps4: own,
            thps4Unread: unread,
            thug2: onto.retargeted,
            thug2Shadowed: onto.shadowed,
            thug2Unread: onto.thug2Unread,
            bytes,
            worst: onto.worst,
            mean: onto.mean,
            errors: onto.errors,
        },
        report: [
            `its skater on THUG1's own skeleton ${skeleton} (THPS5_human: ${target.ids.length} bones, ${shared} of ` +
                `THUG2's names): ${own} of THUG1's clips as they are (${uncached} past the animation cache's reach, ` +
                `played from their keys)` +
                (unread.length ? ` (not readable: ${unread.join("; ")})` : "") +
                `, ${onto.retargeted} of THUG2's retargeted onto it (pose error mean ${onto.mean.toFixed(2)} degrees, ` +
                `worst ${onto.worst.toFixed(2)}; ${onto.shadowed} THUG2 names THUG1's clip plays)` +
                (onto.thug2Unread.length
                    ? `, THUG2's not converted: ${onto.thug2Unread.length} (${onto.thug2Unread.join("; ")})`
                    : "") +
                `, ${(bytes / 1048576).toFixed(1)} MB`,
        ],
    };
}

// THUG1's skater rig (career_anims.ts SKATER_RIGS): `build` retargets THUG1's clips onto THUG2's skater (the rule its
// parts were re-skinned by - career_cas.ts thug1Retarget), `own` puts the skater on THUG1's skeleton (buildOwnSkater).
export function rig(
    install: string,
    thug2: string,
): {
    unreadable(row: { file: string }): string | undefined;
    build(rows: readonly { file: string; desc: string }[]): { clips: Clip[]; retarget: Retarget };
    own(id: string, rows: readonly { file: string; desc: string }[]): OwnSkater;
    sourceSkeleton: string;
} {
    let read: Thug1Skater | undefined;
    const thug1 = (): Thug1Skater => {
        read ??= new Thug1Skater(install);
        return read;
    };
    return {
        sourceSkeleton: SKELETON,
        unreadable(row) {
            try {
                thug1().clipFile(row.file);
                return undefined;
            } catch (e) {
                return why(e);
            }
        },
        build(rows) {
            const source = thug1().skeleton;
            const target = thug2Skeleton(readThug2Skeleton(thug2));
            const rules = sameNameRules(source, target);
            checkHierarchy(source, target, rules);
            const clips = rows.map((r) => readClip(thug1().clipFile(r.file), NO_TABLES, r.file));
            return { clips, retarget: new Retarget(source, target, { rules }) };
        },
        own: (id, rows) => buildOwnSkater(id, thug1(), thug2, rows),
    };
}
