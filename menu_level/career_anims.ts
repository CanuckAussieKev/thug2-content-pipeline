// NOT ORIGINAL - (round CAREERANIMS) a ported career's tricks play their own game's animations.
//
// The career's trick set (career_tricks.ts) names its animations the way its game did - `Anim=KickFlip`,
// `OutAnim=MuteInvert_Out`, `Idle=Indy_Idle`, a translated script's `PlayAnim Anim=XSpin_Init` - and THUG2's skater
// has animations of many of those names (its own KickFlip...) and lacks the rest. So before this round a career trick
// played THUG2's clip of the name, or none. The rule: every animation the set names is the source game's own -
//   - which names are animations: the names under an animation key. The animation keys come from the games' own
//     scripts: a key whose value a script hands to an animation (`Anim=<OutAnim>`: PlayAnim's and the other animation
//     commands' parameter), closed over the keys handed on to such a key (`OutAnim=<OllieOutAnim>`) - in the source
//     game's scripts and THUG2's (the set's tricks run THUG2's scripts of the names THUG2 has). A name elsewhere -
//     a trick's Scr, an exception, a flag - is not an animation even where an animation has its name (THPS3's
//     NoComply is a script and a clip);
//   - of those, the ones the source game's skater set loads (its animload script, followed through the sets it calls:
//     the rig's ANIM_SET) are retargeted onto THUG2's skater skeleton from the user's install (the rigs:
//     retarget/thps3_skater.ts, thps4_skater/convert.ts) and loaded under the career's name for them, `<id>_<name>`
//     (none of THUG2's names - THUG2's own of the same name stays THUG2's tricks'), and the set names them so - in its
//     data and in its translated scripts;
//   - a name under an animation key that the source game's skater set doesn't load is reported (`missing`: the source
//     game played nothing for it either - THPS3's Maul / Darth tricks name clips its PC data hasn't).
// The clips load with the career: its entry's `trick_anims` (ported_careers.ts) names the load script, which the engine
// runs once as the career's skater layer is installed (round T3CAS7: src/game/skate/career_moves.cpp load_trick_anims -
// permanent, so the layer's scripts find them in the skate shop too; was: with each of the career's levels).

import * as path from "node:path";
import { ownParticleTexture } from "thug2-level-converter-core/level_port/particle_textures.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import type * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import { decodeLatin1 } from "thug2-level-converter-core/lib/text.ts";
import * as thps3Peds from "thug2-thps3-level-converter/thps3_levels/thps3_peds.ts";
import { Thps4Animals } from "thug2-thps4-level-converter/thps4_levels/thps4_animals.ts";
import * as thps4ParticleTextures from "thug2-thps4-level-converter/thps4_levels/thps4_particle_textures.ts";
import * as thug1ParticleTextures from "thug2-thug1-level-converter/thug1_levels/thug1_particle_textures.ts";
import type { Clip, Retarget } from "../retarget/retarget.ts";
import * as thps3Skater from "../retarget/thps3_skater.ts";
import * as thug1Skater from "../retarget/thug1_skater.ts";
import * as thps4Skater from "../thps4_skater/convert.ts";
import type { OwnSkater } from "../thps4_skater/own_skeleton.ts";
import type { SpecialItemPort } from "./career_special_items.ts";
import { nativeImg } from "./loading_art.ts";
import { type Place, writePlace } from "./overlay_build.ts";

// The key a script hands an animation by (PlayAnim Anim=..., the trick scripts' Anim=<OutAnim>).
export const ANIMATION_KEY = "Anim";
export const REFERENCE = "THPS6_human"; // THUG2's skater's animation set (the clips are loaded under it)

export const loadScript = (id: string): string => `animload_${id}_tricks`;
export const animName = (id: string, name: string): string => `${id}_${name}`;
export const animFolder = (id: string): string => `anims\\${id.toUpperCase()}_Tricks`;

// A clip of the source game's skater set: its name (LoadAnim's descChecksum) and its file (LoadAnim's name=); `as`: the
// name the career loads it under, when not animName(id, desc) (stateAnims: THUG2's state names it by its own name).
export interface AnimRow {
    desc: string;
    file: string;
    as?: string;
}

const NAME_KEY = qb.checksum("name");
const DESC_KEY = qb.checksum("descChecksum");

// The LoadAnim rows of the animload script `root` and of the animload scripts it runs (a statement of one name that
// is an animload script), in order - later files' scripts of a name winning, as the game loads them.
export function animSetRows(files: readonly qb.QbFile[], root: string): AnimRow[] {
    const scripts = new Map<number, { lines: qb.Statement[]; names: ReadonlyMap<number, string> }>();
    for (const f of files) for (const [k, lines] of f.scripts) scripts.set(k, { lines, names: f.names });
    const rows: AnimRow[] = [];
    const seen = new Set<number>();
    const visit = (script: number): void => {
        if (seen.has(script)) return;
        seen.add(script);
        const s = scripts.get(script);
        if (s === undefined) return;
        for (const line of s.lines) {
            // (round T1ANIMS: `<set> <...>` too - THUG1's sets run their parts passing their LoadFunction on)
            const called = thug1Skater.calledScript(line);
            if (called !== undefined) {
                if (/^animload_/i.test(s.names.get(called) ?? "")) visit(called);
                continue;
            }
            let file = "";
            let desc = "";
            for (let i = 0; i + 2 < line.length; i++) {
                const [t, p] = line[i]!;
                if (t !== 0x16 || line[i + 1]![0] !== 0x07) continue;
                const [vt, vp] = line[i + 2]!;
                const key = p.readUInt32LE(0);
                if (key === NAME_KEY && vt === 0x1b) file = decodeLatin1(qb.rstripNul(vp));
                if (key === DESC_KEY && vt === 0x16) desc = s.names.get(vp.readUInt32LE(0)) ?? "";
            }
            if (file && desc) rows.push({ desc, file });
        }
    };
    visit(qb.checksum(root));
    return rows;
}

// The animation keys of these scripts: `Anim`, and every key K of a call `<command> <key>=<K>` (a local handed on to
// a command - a C function, member function or script; not an assignment `x = ...`) where <key> is one - to a fixed
// point.
export function animationKeys(files: Iterable<qb.QbFile>): Set<number> {
    const handed = new Map<number, Set<number>>(); // key -> the keys whose values are handed to it
    for (const f of files) {
        for (const lines of f.scripts.values()) {
            for (const line of lines) {
                const head = line.findIndex(([t]) => t !== 0x01 && t !== 0x02);
                if (head < 0 || line[head]![0] !== 0x16 || line[head + 1]?.[0] === 0x07) continue;
                for (let i = head + 1; i + 3 < line.length; i++) {
                    const [t, p] = line[i]!;
                    if (t !== 0x16 || line[i + 1]![0] !== 0x07 || line[i + 2]![0] !== 0x2d) continue;
                    if (line[i + 3]![0] !== 0x16) continue;
                    const key = p.readUInt32LE(0);
                    const from = line[i + 3]![1].readUInt32LE(0);
                    const set = handed.get(key) ?? new Set<number>();
                    handed.set(key, set);
                    set.add(from);
                }
            }
        }
    }
    const keys = new Set([qb.checksum(ANIMATION_KEY)]);
    const todo = [...keys];
    while (todo.length) {
        const k = todo.pop()!;
        for (const from of handed.get(k) ?? []) {
            if (keys.has(from)) continue;
            keys.add(from);
            todo.push(from);
        }
    }
    return keys;
}

// Every name under an animation key in a value (an array under the key: each of its names).
function namesUnderKeys(v: QbValue, keys: ReadonlySet<number>, under: boolean, out: Set<number>): void {
    if (v instanceof Name) {
        if (under) out.add(v.value);
    } else if (v instanceof Struct) {
        for (const [k, x] of v.entries) namesUnderKeys(x, keys, k !== null && keys.has(k.value), out);
    } else if (Array.isArray(v)) for (const x of v) namesUnderKeys(x, keys, under, out);
}

// A value with the names under animation keys renamed (`renamed`).
export function renameAnims(
    v: QbValue,
    keys: ReadonlySet<number>,
    renamed: ReadonlyMap<number, number>,
    under = false,
): QbValue {
    if (v instanceof Name) {
        const to = under ? renamed.get(v.value) : undefined;
        return to === undefined ? v : new Name(to);
    }
    if (v instanceof Struct)
        return new Struct(
            v.entries.map(([k, x]) => [k, renameAnims(x, keys, renamed, k !== null && keys.has(k.value))]),
        );
    if (Array.isArray(v)) return v.map((x) => renameAnims(x, keys, renamed, under));
    return v;
}

// The (offset of the name's checksum, the name) of each `<animation key>=<name>` in THUG2-format script code.
function scriptAnimRefs(code: Uint8Array, keys: ReadonlySet<number>): [number, number][] {
    const toks = [...qb.tokens(Buffer.concat([Buffer.from(code), Buffer.from([0])]), true)];
    const out: [number, number][] = [];
    for (let i = 0; i + 2 < toks.length; i++) {
        const [, t, p] = toks[i]!;
        if (t !== 0x16 || toks[i + 1]![1] !== 0x07 || toks[i + 2]![1] !== 0x16) continue;
        if (!keys.has(p.readUInt32LE(0))) continue;
        const [at, , vp] = toks[i + 2]!;
        out.push([at + 1, vp.readUInt32LE(0)]);
    }
    return out;
}

// Script code with its `<animation key>=<name>` names renamed (same length: the checksum replaced in place).
export function renameScriptAnims(
    code: Uint8Array,
    keys: ReadonlySet<number>,
    renamed: ReadonlyMap<number, number>,
): Buffer {
    const out = Buffer.from(code);
    for (const [at, name] of scriptAnimRefs(code, keys)) {
        const to = renamed.get(name);
        if (to !== undefined) out.writeUInt32LE(to, at);
    }
    return out;
}

export interface TrickAnims {
    rows: AnimRow[]; // the source game's clips the set names (each loaded as animName(id, desc))
    renamed: Map<number, number>; // the source name's checksum -> the career's
    missing: string[]; // names under animation keys the source game's skater set doesn't load
    thug2Had: number; // of `rows`, those THUG2's skater has a clip of the name of (it played THUG2's before)
    named: number[]; // (round T1ANIMS) every name under an animation key in the set (sorted)
}

// The set's animations (`fields`, the translated `scripts`) against the source game's skater set (`rows`).
export function trickAnims(
    id: string,
    fields: ReadonlyMap<number, QbValue>,
    scripts: ReadonlyMap<number, Uint8Array>,
    keys: ReadonlySet<number>,
    skaterSet: readonly AnimRow[],
    thug2Anims: ReadonlySet<number>,
    names: ReadonlyMap<number, string>,
): TrickAnims {
    const used = new Set<number>();
    for (const v of fields.values()) namesUnderKeys(v, keys, false, used);
    for (const code of scripts.values()) for (const [, n] of scriptAnimRefs(code, keys)) used.add(n);
    const byName = new Map(skaterSet.map((r) => [qb.checksum(r.desc), r]));
    const rows: AnimRow[] = [];
    const renamed = new Map<number, number>();
    const missing: string[] = [];
    for (const n of [...used].sort((a, b) => a - b)) {
        const row = byName.get(n);
        if (row === undefined) {
            missing.push(names.get(n) ?? `#"${n.toString(16).padStart(8, "0")}"`);
            continue;
        }
        rows.push(row);
        renamed.set(n, qb.checksum(animName(id, row.desc)));
    }
    rows.sort((a, b) => a.desc.localeCompare(b.desc));
    missing.sort();
    return {
        rows,
        renamed,
        missing,
        thug2Had: rows.filter((r) => thug2Anims.has(qb.checksum(r.desc))).length,
        named: [...used].sort((a, b) => a - b),
    };
}

// (round BATCH9; the rule of round WATERKILL's THPS4 stateAnims, which moved here for every career) The clips of
// THUG2's own skater states the career's scripts send the skater into that THUG2's skater hasn't: a `MakeSkaterGoto` /
// `Goto` / `GotoPreserveParams <state>` naming a THUG2 script keeps THUG2's state (core script_port's rule), and THUG2's
// state plays its animations by name - THUG2's FlailingFall (tricks.qb) plays StretchtoFlailingFall / FlailingFall,
// BailSmack its GetUp clips, clips THUG2 PC never shipped: the skater fell in the bind pose (THPS4 Alcatraz's
// alc_LongFall, THPS3's restarts over a drop). The source game's skater set has them under the same names: those it
// loads join the career's clips under their own names (THUG2's state names them so; THUG2's skater has none of them).
// A state's names are read whole (THUG2's scripts are known by the names they use, not by key): a name it uses that
// THUG2's skater set hasn't and the source game's set loads is taken as its clip.
// `code`: the career's levels' converted scripts (each level's .qb and its career .qb, THUG2 code).
const STATE_GOTOS: ReadonlySet<number> = new Set(["MakeSkaterGoto", "Goto", "GotoPreserveParams"].map(qb.checksum));
export function stateAnims(
    code: Iterable<qb.QbFile>,
    thug2: { scripts: ReadonlySet<number>; bodies: ReadonlyMap<number, Iterable<number>>; anims: ReadonlySet<number> },
    skaterSet: readonly AnimRow[],
): { rows: AnimRow[]; states: Set<number> } {
    const byName = new Map(skaterSet.map((r) => [qb.checksum(r.desc), r]));
    const states = new Set<number>();
    for (const f of code)
        for (const lines of f.scripts.values())
            for (const line of lines)
                for (let i = 0; i + 1 < line.length; i++) {
                    const [t, p] = line[i]!;
                    const [nt, np] = line[i + 1]!;
                    if (t !== 0x16 || nt !== 0x16 || !STATE_GOTOS.has(p.readUInt32LE(0))) continue;
                    const state = np.readUInt32LE(0);
                    if (thug2.scripts.has(state)) states.add(state);
                }
    const rows = new Map<number, AnimRow>();
    for (const state of states)
        for (const n of thug2.bodies.get(state) ?? []) {
            const row = byName.get(n);
            if (row !== undefined && !thug2.anims.has(n)) rows.set(n, { ...row, as: row.desc });
        }
    return { rows: [...rows.values()].sort((a, b) => a.desc.localeCompare(b.desc)), states };
}

// A source skater rig: its clips read on its skeleton and the retarget onto THUG2's skater; `unreadable` says why a
// clip can't be read on the skeleton (undefined: it can).
// (round T4CAS3) `own`: the rig's game puts the career's skater on its own skeleton (thps4_skater/own_skeleton.ts) - the
// career's clips are its game's own, not retargeted, and the trick set names them by their own names.
export interface SkaterRig {
    unreadable(row: AnimRow): string | undefined;
    build(rows: readonly AnimRow[]): { clips: Clip[]; retarget: Retarget };
    own?(id: string, rows: readonly AnimRow[]): OwnSkater;
    // (round T1ANIMS) the name its game's skater scripts give the skater's skeleton (THUG1's THPS5_human: its bail
    // board's skeleton component); with its own skeleton the career's scripts name that one (`<id>_skater`) instead.
    // THPS3's and THPS4's skater layers name none.
    sourceSkeleton?: string;
}

// The source games' skater rigs (facts of each game: the skater set its skaters load, and its skater skeleton -
// retarget/thps3_skater.ts, thps4_skater/convert.ts), by the careers' game ("THPS3"), with the install folder they read.
export const SKATER_RIGS: Readonly<
    Record<
        string,
        {
            install: "thps3" | "thps4" | "thug1";
            animSet: string;
            rig: (install: string, thug2: string) => SkaterRig;
            // (round SKATERUI2) the scripts its engine's skater members ran, by member (career_tricks.ts CareerRig)
            memberScripts?: Readonly<Record<string, string>>;
            // (round T3PARTICLES) the skater particles its engine made itself (EngineParticles)
            engineParticles?: EngineParticles;
            // (round T4SEL) its converter of its special items (career_special_items.ts)
            specialItems?: (install: string) => SpecialItemPort;
            // (round REACH-T4NODES2, D-151) its own particle textures' names in its scripts (core particle_textures.ts:
            // `<game>_<name>`, the names its levels load them by), from its scripts (career_tricks.ts CareerRig)
            particleTextureRenames?: (sources: readonly scriptPort.Source[]) => Record<string, string>;
        }
    >
> = {
    // (THPS3.exe's skater member switch 0x004AEAE0: SparksOn / SparksOff 0x004B1CC7 / 0x004AF90A, BloodParticlesOn /
    // BloodParticlesOff 0x004B098C / 0x004AEEDA - its particle manager's systems, no script; the global texture
    // dictionary they took their textures from, Models\Bits\bits.tdx)
    THPS3: {
        install: "thps3",
        animSet: thps3Skater.ANIM_SET,
        rig: thps3Skater.rig,
        engineParticles: {
            members: {
                SparksOn: "CareerSparksOn",
                SparksOff: "CareerSparksOff",
                BloodParticlesOn: "CareerBloodParticlesOn",
                BloodParticlesOff: "CareerBloodParticlesOff",
            },
            bones: () => new Map(thps3Skater.BONE_NAMES.map((n, b) => [n, thps3Skater.ownBoneName(b)] as const)),
            textures: ["Models", "Bits", "bits.tdx"],
        },
    },
    // (THPS4.exe's skater member switch 0x004D08E0: SparksOn runs the script sparks_on - 0x004D4A49 -, SparksOff
    // sparks_off - 0x004D1E29; its skater's update ends them off a rail the same way, 0x004CCF80. THPS3.exe's sparks
    // are its engine's own: no script)
    THPS4: {
        install: "thps4",
        animSet: thps4Skater.SKATER_SET,
        rig: thps4Skater.rig,
        memberScripts: { SparksOn: "sparks_on", SparksOff: "sparks_off" },
        // (round T4SEL) its props on its own skeletons, as the THPS4 converter makes its animals and skinned objects
        specialItems: (install) => new Thps4Animals(install),
        // (round REACH-T4NODES2) skater_particlesys.qb's blood draws THPS4's particle_test02 - loaded by THPS4's levels as
        // thps4_particle_test02 (thug2-thps4-level-converter thps4_particle_textures.ts)
        particleTextureRenames: thps4ParticleTextures.ownTextureRenames,
    },
    // (round T1ANIMS) THUG1's skater on its own skeleton, THPS5_human, with its own clips (retarget/thug1_skater.ts)
    // (round T1BAIL: THUG.exe's skater member switch 0x005173C0: SparksOff runs the script sparks_off - 0x00517748 -,
    // SparksOn sparks_on - 0x00517B2E; its engine's own sparks-on 0x00516290 runs sparks_on too)
    THUG1: {
        install: "thug1",
        animSet: thug1Skater.ANIM_SET,
        rig: thug1Skater.rig,
        // (round OWNPARTICLES, D-153) skater_particlesys.qb's systems draw THUG1's own pictures (its blood's
        // particle_test02, dt_barf02, dt_ironblast01, dt_generic_particle01; skutils.qb's dt_nj_flame02) - loaded by
        // THUG1's levels as thug1_<name> (thug2-thug1-level-converter thug1_particle_textures.ts)
        particleTextureRenames: thug1ParticleTextures.ownTextureRenames,
        memberScripts: { SparksOn: "sparks_on", SparksOff: "sparks_off" },
    },
};

// (round T3PARTICLES, D-103) A game whose engine made its skater's particles itself, driven by skater members (THPS3's
// particle manager: its sparks and its bones' RenderWare systems): the decomp's engine answers those members with
// commands of its own for the career (src/game/skate/career_engine_particles.h) - the career's skater layer installs a
// script for each under THUG2's name for the member (career_tricks.ts layerEngineParticles), passing the skater's bones
// by the career skeleton's names (`bones`: the game's bone name, lower case -> the skeleton's) and the folder its
// textures are written to (every texture of its dictionary `textures`, under Data, as THUG2's pictures:
// engineParticleTextures).
export interface EngineParticles {
    members: Readonly<Record<string, string>>; // the game's member -> the engine's command
    bones: () => ReadonlyMap<string, string>;
    textures: readonly string[];
}
// The folder under images\ a career's engine particle textures are in.
export const particleFolder = (id: string): string => `${id}_particles`;
// Every texture of the game's particle dictionary as THUG2's picture (its first level, its alpha - an opaque raster's
// made opaque), keyed by its overlay path (images/<folder>/<name, lower case>.img.xbx: the engine loads `<folder>/<name>`,
// the texture keyed by its name's checksum - the name the game's scripts give). None without the dictionary.
export function engineParticleTextures(id: string, install: string, particles: EngineParticles): Map<string, Buffer> {
    const files = new Map<string, Buffer>();
    const data = findCaseless(install, "Data");
    const dictionary = data === null ? null : findCaseless(data, ...particles.textures);
    if (dictionary === null) return files;
    // (thps3_peds.readTdxBeside reads the .tdx of a model's name beside it)
    const textures = thps3Peds.readTdxBeside(dictionary.replace(/\.tdx$/i, ".skn"));
    for (const t of textures) {
        const level = t.levels[0];
        if (level === undefined) continue;
        const picture = { width: t.width, height: t.height, bgra: Buffer.from(level) };
        // (RenderWare's 888 raster - 0x0600 - has no alpha)
        // (round REACH-T4NODES2, D-151: under the game's own name - core particle_textures.ts; the engine's command takes
        // its game= so, src/game/skate/career_engine_particles.cpp texture_of)
        files.set(
            `images/${particleFolder(id)}/${ownParticleTexture(id, t.name.toLowerCase())}.img.xbx`,
            nativeImg(picture, (t.format & 0xf00) !== 0x0600),
        );
    }
    return files;
}

export interface BuiltAnims {
    files: Map<string, Buffer>; // overlay path (with /) -> bytes
    // (round CAREERCAS: the rig the clips were retargeted with - the career's CAS parts are re-skinned by it; none when
    // the skater is on its game's own skeleton)
    retarget: Retarget | undefined;
    script: string; // the load script, NeverScript
    report: string[];
    own?: OwnSkater; // (round T4CAS3) the career's skater on its game's own skeleton
}

const ourFile = (id: string, row: AnimRow): string => `${animFolder(id)}\\${row.desc}.ska`;

// The career's clips retargeted (`rig`) and their load script.
export function buildAnims(id: string, rows: readonly AnimRow[], rig: SkaterRig): BuiltAnims {
    if (rig.own !== undefined) {
        // (round T4CAS3) the skater on its game's own skeleton: its skeleton, every clip of its game's skater sets and
        // THUG2's it hasn't, loaded once with the career (the CAS set's skater_asset_info names them)
        const own = rig.own(id, rows);
        return { files: own.files, retarget: undefined, script: own.ns, report: own.report, own };
    }
    const { clips, retarget } = rig.build(rows);
    const files = new Map<string, Buffer>();
    let worst = 0;
    let mean = 0;
    for (const [n, row] of rows.entries()) {
        const out = retarget.clip(clips[n]!);
        const e = retarget.poseError(clips[n]!, out);
        worst = Math.max(worst, e.worst);
        mean += e.mean;
        files.set(`${ourFile(id, row).replaceAll("\\", "/")}.xbx`, thps4Skater.toAnim(out, row.desc));
    }
    const loads = rows
        .map(
            (r) =>
                `    LoadAnim name="${ourFile(id, r).replaceAll("\\", "\\\\")}" descChecksum=${r.as ?? animName(id, r.desc)}\n`,
        )
        .join("");
    const script = `script ${loadScript(id)} {\n    SetReferenceChecksum ${REFERENCE}\n${loads}    SetReferenceChecksum 0\n}\n`;
    const bytes = [...files.values()].reduce((a, b) => a + b.length, 0);
    return {
        files,
        retarget,
        script,
        report: [
            `${rows.length} clips retargeted onto THPS6_Human (${(bytes / 1048576).toFixed(1)} MB); pose error (bone ` +
                `directions vs the source's): mean ${(mean / Math.max(1, rows.length)).toFixed(2)} degrees, worst ${worst.toFixed(2)}`,
        ],
    };
}

// (`place`: how each file is put there - overlay_build.ts, round OVERLAYADD)
export function writeAnims(built: BuiltAnims, overlay: string, place: Place = writePlace): number {
    for (const [rel, bytes] of built.files) place(path.join(overlay, ...rel.split("/")), bytes);
    return built.files.size;
}

// (round T1ANIMS) The names the set's animation keys reach that its skater on its own skeleton loads no clip of (its
// game's set and THUG2's retargeted ones, OwnSkater.loaded) - each one a pose held in the game ("the set ... has no
// animation"). Must be none.
export function ownAnimsMissing(named: readonly (readonly [number, string])[], own: OwnSkater): string[] {
    return named.filter(([n]) => !own.loaded.has(n)).map(([, text]) => text);
}
