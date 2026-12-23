// NOT ORIGINAL - unit tests of particle_pictures.ts (round SPLATGUARD: the overlay's scripts' `<game>_<name>` particle
// pictures against its converted levels), on overlays made here from .qb token streams.

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import {
    missingParticlePictures,
    missingPicturesText,
    picturesNamed,
    portedLevelFolders,
} from "./particle_pictures.ts";

const NL = 0x01;
const EQ = 0x07;
const SCRIPT = 0x23;
const ENDSCRIPT = 0x24;

// A .qb token stream: a number is a token, a string a name (its checksum, and its text in the name table), {s} a string.
function qb(...parts: (number | string | { s: string })[]): Buffer {
    const out: number[] = [];
    const names = new Set<string>();
    const u32 = (v: number): void => {
        out.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
    };
    for (const p of parts) {
        if (typeof p === "number") out.push(p);
        else if (typeof p === "string") {
            out.push(0x16);
            u32(checksum(p));
            names.add(p);
        } else {
            out.push(0x1b);
            u32(p.s.length + 1);
            for (const c of Buffer.from(`${p.s}\0`, "latin1")) out.push(c);
        }
    }
    for (const n of names) {
        out.push(0x2b);
        u32(checksum(n));
        for (const c of Buffer.from(`${n}\0`, "latin1")) out.push(c);
    }
    out.push(0x00);
    return Buffer.from(out);
}

// THUG1's bail (its TextureSplat names its picture by a string) and a particle system (texture= a name).
const BAIL = qb(NL, SCRIPT, "bail_blood", NL, "TextureSplat", "name", EQ, { s: "thug1_blood_01" }, NL, ENDSCRIPT, NL);
const SYSTEM = qb(
    NL,
    SCRIPT,
    "sparks",
    NL,
    "CreateParticleSystem",
    "texture",
    EQ,
    "thug1_particle_test02",
    NL,
    ENDSCRIPT,
    NL,
);

test("what names a picture: texture= (a name or a string), TextureSplat's name= string - no other name=", () => {
    assert.deepEqual([...picturesNamed(BAIL)], ["thug1_blood_01"]);
    assert.deepEqual([...picturesNamed(SYSTEM)], ["thug1_particle_test02"]);
    const other = qb(NL, SCRIPT, "x", NL, "Create", "name", EQ, { s: "thug1_trg_ped" }, NL, ENDSCRIPT, NL);
    assert.deepEqual([...picturesNamed(other)], []);
    const object = qb(
        NL,
        SCRIPT,
        "y",
        NL,
        "skater",
        0x42,
        "TextureSplat",
        "Name",
        EQ,
        { s: "thug1_skidtrail" },
        NL,
        ENDSCRIPT,
        NL,
    );
    assert.deepEqual([...picturesNamed(object)], ["thug1_skidtrail"]);
});

// An overlay: `files` (path with / -> bytes).
function overlay(files: Record<string, Uint8Array | string>): string {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "particle-pictures-"));
    for (const [file, data] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        fs.writeFileSync(path.join(root, file), data);
    }
    return root;
}

const LEVELS = new Map([
    ["thug1", ["nj", "hi"]],
    ["thps4", ["alc"]],
]);

test("a stale convert: a picture a career script names missing from one of the game's levels fails, with the hint", () => {
    const root = overlay({
        "scripts/game/Levels.qb": BAIL,
        "levels/nj/thug1_blood_01.img.xbx": "x",
        "levels/hi/hi.qb": qb(NL),
    });
    try {
        const missing = missingParticlePictures(root, LEVELS);
        assert.deepEqual(missing, [
            { game: "thug1", name: "thug1_blood_01", levels: ["hi"], scripts: ["scripts/game/Levels.qb"] },
        ]);
        const text = missingPicturesText(missing);
        assert.match(text, /thug1_blood_01: not in 1 thug1 level\(s\) \(hi\)/);
        assert.match(text, /reconvert thug1 \(node tools\/pipeline\/run\.ts thug1_levels\/thug1_levels\.ts convert/);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("a current convert passes: every level has it, or the overlay's images have it (a career's engine particles)", () => {
    const root = overlay({
        "scripts/game/Levels.qb": Buffer.concat([BAIL.subarray(0, BAIL.length - 1), SYSTEM]),
        "levels/nj/THUG1_Blood_01.img.xbx": "x", // (case ignored, as the game's file look-ups)
        "levels/hi/thug1_blood_01.img.xbx": "x",
        "images/thug1_particles/thug1_particle_test02.img.xbx": "x",
    });
    try {
        assert.deepEqual(missingParticlePictures(root, LEVELS), []);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("a level's own script needs the picture in its own folder only; other games' and THUG2's names are not checked", () => {
    const root = overlay({
        "levels/nj/nj.qb": SYSTEM,
        "levels/nj/thug1_particle_test02.img.xbx": "x",
        "levels/alc/alc.qb": qb(
            NL,
            SCRIPT,
            "z",
            NL,
            "CreateParticleSystem",
            "texture",
            EQ,
            "thps4_water_spray",
            NL,
            ENDSCRIPT,
            NL,
        ),
        "scripts/game/skater.qb": qb(
            NL,
            SCRIPT,
            "w",
            NL,
            "TextureSplat",
            "name",
            EQ,
            { s: "blood_01" },
            NL,
            ENDSCRIPT,
            NL,
        ),
    });
    try {
        const missing = missingParticlePictures(root, LEVELS);
        assert.deepEqual(
            missing.map((m) => [m.game, m.name, m.levels]),
            [["thps4", "thps4_water_spray", ["alc"]]],
        );
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("the ported games' level folders from the converted levels' entries (every staging's game listed)", () => {
    const folders = portedLevelFolders([
        { level: "nj", staging: "thug2-decomp-thug1" },
        { level: "alc", staging: "thug2-decomp-thps4" },
        { level: "hi", staging: "thug2-decomp-thug1" },
    ]);
    assert.deepEqual(folders.get("thug1"), ["nj", "hi"]);
    assert.deepEqual(folders.get("thps4"), ["alc"]);
    assert.deepEqual(folders.get("thaw"), []);
    assert.deepEqual(portedLevelFolders(null).get("thps3"), []);
});
