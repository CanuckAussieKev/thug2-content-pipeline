// NOT ORIGINAL - THAW's BMX for THUG2, phase 4: the bike's sounds. THAW keeps its
// global sounds in one file, data\sounds\pak\global_sfx.pak.wpc - each sound a 0x80-byte header (a WAVEFORMATEX: PCM,
// 16 bits, mono, its rate) and its samples, at the Offset / Size that scripts\game\sounds\global_sfx_dat_wpc.qb's
// global_sfx_addresses_wpc lists by the checksum of the sound's name (LOOPING for the loops); its bike's are in it.
// THUG2 PC's sounds are data\sounds\<path>.snd: a RIFF WAVE whose "fmt " says PCM 16-bit but whose "data" is 4-bit
// IMA ADPCM (low nibble first, one channel, from 0 at step 0 - THUG2's decoder Platform::DecodeAdpcm 0x005F5A20,
// src/game/sys/platform_system.cpp), its fmt's bytes-per-second holding the decoded size in bytes, and a "smpl" chunk
// with one loop for a looping sound (PCWave::Load 0x0047C870). So each bike sound is encoded to that - the converter
// core's level_port/snd.ts writes it (one copy, shared with the THPS3 / THPS4 / THAW converters).

import * as fs from "node:fs";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { writeSnd } from "thug2-level-converter-core/level_port/snd.ts";
import * as thaw from "thug2-thaw-level-converter/thaw/thaw.ts";

export const ADDRESSES_FILE = "scripts\\game\\sounds\\global_sfx_dat_wpc.qb";
export const ADDRESSES = "global_sfx_addresses_wpc";
export const HEADER = 0x80;

export interface SfxEntry {
    offset: number;
    size: number;
    looping: boolean;
}

// THAW's sound index: name checksum -> where the sound is in global_sfx.pak.wpc.
export function readIndex(qbPak: string, names: Map<number, string>): Map<number, SfxEntry> {
    for (const [e, d] of thaw.pakFiles(qbPak)) {
        if (!e.path || e.path.toLowerCase().replaceAll(".wpc", "") !== ADDRESSES_FILE) continue;
        const list = new thaw.QbItems(d, e.path, names).get(ADDRESSES);
        if (!Array.isArray(list)) throw new Error(`THAW: ${ADDRESSES} isn't an array`);
        const out = new Map<number, SfxEntry>();
        const key = (s: Struct, k: string): QbValue | undefined =>
            s.entries.find(([n]) => n?.value === qb.checksum(k))?.[1];
        const looping = qb.checksum("LOOPING");
        for (const s of list) {
            if (!(s instanceof Struct)) continue;
            const c = key(s, "Checksum");
            const offset = key(s, "Offset");
            const size = key(s, "Size");
            if (typeof c !== "number" || typeof offset !== "number" || typeof size !== "number") continue;
            const loop = s.entries.some(([n, v]) => n === null && v instanceof Name && v.value === looping);
            out.set(c >>> 0, { offset, size, looping: loop });
        }
        return out;
    }
    throw new Error(`${qbPak}: no ${ADDRESSES_FILE}`);
}

// One sound's 16-bit samples and rate out of global_sfx.pak.wpc (PCM, mono, 16 bits - anything else refused).
export function readSound(pak: Buffer, entry: SfxEntry, name = "sound"): { rate: number; samples: Int16Array } {
    if (entry.offset + HEADER + entry.size > pak.length) throw new Error(`${name}: past the end of global_sfx`);
    const format = pak.readUInt16LE(entry.offset);
    const channels = pak.readUInt16LE(entry.offset + 2);
    const rate = pak.readUInt32LE(entry.offset + 4);
    const bits = pak.readUInt16LE(entry.offset + 14);
    if (format !== 1 || channels !== 1 || bits !== 16)
        throw new Error(`${name}: format ${format}, ${channels} channels, ${bits} bits`);
    const count = entry.size >> 1;
    const samples = new Int16Array(count);
    for (let i = 0; i < count; i++) samples[i] = pak.readInt16LE(entry.offset + HEADER + 2 * i);
    return { rate, samples };
}

// The named sounds from THAW into `<out>\sounds\<folder>\<name>.snd`; the files written (relative).
export function convertSounds(
    qbPak: string,
    sfxPak: string,
    names: Map<number, string>,
    wanted: readonly string[],
    write: (rel: string, data: Buffer) => void,
    folder: string,
): string[] {
    const index = readIndex(qbPak, names);
    const pak = fs.readFileSync(sfxPak);
    const done: string[] = [];
    for (const name of wanted) {
        const entry = index.get(qb.checksum(name));
        if (!entry) throw new Error(`THAW: no sound ${name} in ${ADDRESSES}`);
        const { rate, samples } = readSound(pak, entry, name);
        const rel = `sounds\\${folder}\\${name}.snd`;
        write(rel, writeSnd(samples, rate, entry.looping));
        done.push(rel);
    }
    return done;
}
