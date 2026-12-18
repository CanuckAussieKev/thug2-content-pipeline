// NOT ORIGINAL (round GLOBALSFX3) - career_sounds.ts: the sounds a career's trick scripts play, its game's own.

import assert from "node:assert/strict";
import { test } from "node:test";
import type { PermSound } from "thug2-level-converter-core/level_port/perm_sounds.ts";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { type Thug2, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import type { Word } from "thug2-level-converter-core/level_port/sound_clash.ts";
import { loaderNs, loadPath, renameBuilt } from "./career_sounds.ts";

const sum = (v: number): Buffer => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(v >>> 0);
    return b;
};
const name = (s: string): Word => ({ t: 0x16, p: sum(checksum(s)) });
const eol: Word = { t: 0x01, p: Buffer.alloc(0) };
const code = (words: Word[]): Buffer => Buffer.concat(words.map((w) => Buffer.concat([Buffer.from([w.t]), w.p])));
const str = (s: string): Word => ({ t: 0x1b, p: Buffer.from(`${s}\0`, "latin1") });
const tok = (t: number, p: Buffer = Buffer.alloc(0)): Tok => new Tok(t, p, 0);

// THUG2 loads foleymove01 at start-up (and plays it itself); not boneless09's sibling bail04
const thug2 = {
    bodies: new Map([[checksum("LoadPermSounds"), new Set<number>()]]),
    scriptBody: (n: number): Word[] | undefined =>
        n === checksum("LoadPermSounds") ? [name("LoadSound"), str("Skater\\foleymove01"), eol] : undefined,
} as unknown as Thug2;

const perm = (path: string, params: Tok[] = []): PermSound => ({
    path,
    name: checksum(path.split("\\").pop()!),
    params,
});

test("renameBuilt: a play of a name THUG2 loads at start-up is the game's own name; the loader loads it from the game's folder", () => {
    const scripts = new Map<number, Buffer>([
        [
            checksum("trick"),
            code([name("PlaySound"), name("foleymove01"), eol, name("PlaySound"), name("bail04"), eol]),
        ],
    ]);
    const names = new Map<number, string>();
    const sounds = renameBuilt(
        "THPS4",
        [
            perm("Skater\\foleymove01", [tok(0x16, sum(checksum("vol"))), tok(0x07), tok(0x17, sum(50))]),
            perm("Skater\\bail04"),
        ],
        scripts,
        names,
        thug2,
    );
    assert.equal(sounds.refs, 1);
    assert.deepEqual([...sounds.renamed.values()], ["thps4_foleymove01"]);
    assert.equal(names.get(checksum("thps4_foleymove01")), "thps4_foleymove01");
    const played = renameBuilt("THPS4", [perm("Skater\\foleymove01")], scripts, names, thug2);
    assert.equal(played.refs, 0); // already renamed: nothing of THUG2's name left
    assert.ok(sounds.played.has(checksum("thps4_foleymove01")));
    assert.ok(sounds.played.has(checksum("bail04")));
    assert.equal(loadPath(sounds, sounds.perm[0]!), "thps4\\Skater\\thps4_foleymove01");
    assert.equal(loadPath(sounds, sounds.perm[1]!), "thps4\\Skater\\bail04");
    const ns = loaderNs("thps4", sounds, new Map([[checksum("vol"), "vol"]]));
    assert.equal(
        ns,
        'script thps4_career_sounds {\n    LoadSound "thps4\\\\Skater\\\\thps4_foleymove01" vol = 50\n    LoadSound "thps4\\\\Skater\\\\bail04" \n}\n',
    );
});
