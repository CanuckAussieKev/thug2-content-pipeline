// The skeletal clips the game's animation cache would garble (round T1CUTACTORS).
//
// A compressed clip without the no-cache flag (0x1000) is copied into the animation cache the first time it plays
// (JointClipFrames::get_frames / build_cache, the reference build's 0x00485270). The cache entry starts each bone's
// keys at a 16-bit byte offset and the copy writes at offset & 0xFFFF, so a clip whose keys pass 64 KB in the cache's
// key size wraps its later bones onto its first ones: THUG1's cutscenes' stand-in drawn folded under the floor, Eric
// contorted, nobody holding the tools. THUG2 runs the cache as "fullres" (startup script DefCacheType=fullres: type 4,
// 20-byte rotation / 16-byte translation keys), and every one of THUG2's own cutscene clips carries the flag. This
// audit counts, over folders of game / converted data (cutscene bundles' clips and loose .ska.xbx), the clips the cache
// would take that don't fit it - the class, which must be 0 - and the cutscene clips without the flag.
//
//   node tools/pipeline/menu_level/anim_cache_audit.ts <folder> [<folder>...]   (exit 1 when any clip would be garbled)

import * as fs from "node:fs";
import * as path from "node:path";
import { isMain, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { hex8 } from "thug2-level-converter-core/lib/text.ts";
import * as cuts from "thug2-thug1-level-converter/thug1_levels/thug1_cutscenes.ts";
import { fitsAnimCache, NO_CACHE_FLAG } from "../thps4_skater/convert.ts";

const COMPRESSED = 0x800000; // (a clip's flag: compressed keys - the ones the cache takes)

export interface ClipKeys {
    where: string;
    flags: number;
    rotations: number;
    translations: number;
    inCutscene: boolean;
}

// A .ska's header (u32 version, flags, f32 duration, u32 bones, rotation keys, translation keys).
export function clipKeys(data: Buffer, where: string, inCutscene: boolean): ClipKeys | null {
    if (data.length < 0x18 || data.readUInt32LE(0) !== 1) return null;
    return {
        where,
        flags: data.readUInt32LE(4),
        rotations: data.readUInt32LE(0x10),
        translations: data.readUInt32LE(0x14),
        inCutscene,
    };
}

// Whether the game copies the clip into its animation cache.
export const cached = (c: ClipKeys): boolean => (c.flags & COMPRESSED) !== 0 && (c.flags & NO_CACHE_FLAG) === 0;

// Whether a clip's keys fit a cache entry's 16-bit offsets.
export const fitsCache = (c: ClipKeys): boolean => fitsAnimCache(c.rotations, c.translations);

export function* folderClips(folder: string): Generator<ClipKeys> {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
        const file = path.join(folder, entry.name);
        if (entry.isDirectory()) {
            yield* folderClips(file);
            continue;
        }
        const lower = entry.name.toLowerCase();
        if (lower.endsWith(".ska.xbx")) {
            const keys = clipKeys(fs.readFileSync(file), file, false);
            if (keys) yield keys;
        } else if (lower.endsWith(".cut.xbx")) {
            let entries: cuts.Entry[];
            try {
                entries = cuts.readBundle(fs.readFileSync(file), entry.name);
            } catch {
                continue; // (not a bundle this reader knows)
            }
            for (const e of entries) {
                if (e.type >>> 0 !== cuts.TYPE.anim) continue;
                const keys = clipKeys(e.data, `${file} ${hex8(e.name)}`, true);
                if (keys) yield keys;
            }
        }
    }
}

export interface Audit {
    clips: number;
    garbled: ClipKeys[]; // cached and past the cache's offsets: the class
    cutsceneWithoutFlag: number; // cutscene clips the cache takes (THUG2's own: none)
}

export function audit(folder: string): Audit {
    const clips = [...folderClips(folder)];
    return {
        clips: clips.length,
        garbled: clips.filter((c) => cached(c) && !fitsCache(c)),
        cutsceneWithoutFlag: clips.filter((c) => c.inCutscene && cached(c)).length,
    };
}

function main(folders: string[]): number {
    let garbled = 0;
    for (const folder of folders) {
        const a = audit(folder);
        garbled += a.garbled.length;
        print(
            `${folder}: ${a.clips} clips; ${a.garbled.length} cached past the cache's 16-bit offsets; ` +
                `${a.cutsceneWithoutFlag} cutscene clips without the no-cache flag`,
        );
        for (const c of a.garbled)
            print(`  ${c.where}: ${c.rotations} rotation keys, ${c.translations} translation keys`);
    }
    return garbled === 0 ? 0 : 1;
}

if (isMain(import.meta.url)) await runMain(() => main(process.argv.slice(2)));
