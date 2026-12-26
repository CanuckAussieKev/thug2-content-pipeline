// NOT ORIGINAL - (round OVERLAYADD) tests of what lets make_menu_level.ts make the overlay again in the time its changes
// take (overlay_build.ts, overlay_checks.ts): a run with kept results and linked level files makes the overlay a run
// from nothing makes; the level editor's add fails only on the problems it brings in; the overlay in use is never
// written - not by a run that fails, not by one stopped part way.
//
// A small game folder stands for the user's: staging folders with levels (a node array, a scene), and a build made of
// make_menu_level's own parts - the level files installed (installLevelFiles), a level list and a picture per level
// (kept by the memo), the checks (checkFull / checkAdd), the swap.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { installFiles, loadManifest } from "thug2-level-converter-core/level_port/ported_levels.ts";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { NEVER } from "thug2-level-converter-core/level_port/script_port.ts";
import { recoverOverlay, stagingOf, swapOverlay } from "./make_menu_level.ts";
import {
    cacheOf,
    installLevelFiles,
    journalOf,
    LinkGuard,
    linkedPlace,
    Memo,
    newProblems,
    sha256,
    treeFiles,
} from "./overlay_build.ts";
import { checkAdd, checkFull } from "./overlay_checks.ts";
import { diffTrees } from "./overlay_diff.ts";
import { portedLevelGames } from "./stale_levels.ts";

// --- compiled script bytes (the forms endless_waits.test.ts / overlay_names.test.ts use) --------------------------------

const name = (n: string): number[] => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(checksum(n));
    return [0x16, ...b];
};
const script = (n: string, body: number[]): number[] => [0x23, ...name(n), ...body, 0x24, 0x01];
const wait = [...name("Wait"), 0x17, 1, 0, 0, 0, ...name("gameframe"), 0x01];
const fine = (n: string): number[] => script(n, [0x01, 0x20, 0x01, ...wait, 0x21, 0x01]);
// (a loop whose only way out a port decided false: the endless wait endless_waits.ts finds)
const stuck = (n: string): number[] =>
    script(n, [
        0x01,
        0x20,
        0x01,
        0x47,
        0,
        0,
        ...name("GotParam"),
        ...name(NEVER),
        0x01,
        0x22,
        0x01,
        0x28,
        0x01,
        ...wait,
        0x21,
        0x01,
    ]);
const qbFile = (...scripts: number[][]): Buffer => Buffer.from([0x01, ...scripts.flat(), 0x00]);

// --- the game folder ----------------------------------------------------------------------------------------------------

interface LevelSpec {
    qb: Buffer;
    scene?: Buffer;
}

function writeFile(file: string, data: Buffer | string): void {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
}

function stage(game: string, staging: string, levels: Record<string, LevelSpec>): void {
    const root = path.join(game, staging);
    fs.rmSync(root, { recursive: true, force: true });
    const entries = Object.keys(levels).map((level, i) => ({ level, level_num: 900 + i + staging.length * 10 }));
    writeFile(path.join(root, "levels.json"), JSON.stringify({ levels: entries }));
    for (const [level, spec] of Object.entries(levels)) {
        writeFile(path.join(root, "levels", level, `${level}.qb`), spec.qb);
        writeFile(path.join(root, "levels", level, `${level}.scn.xbx`), spec.scene ?? Buffer.alloc(4096, level.length));
        fs.mkdirSync(path.join(root, "levels", level, "empty"), { recursive: true });
    }
}

// The build: make_menu_level's own parts in its order. `checks` false: an overlay made before a check existed.
function build(
    game: string,
    live: string,
    options: { add?: boolean; cache?: boolean; checks?: boolean } = {},
): boolean {
    const useCache = options.cache ?? true;
    LinkGuard.recover(journalOf(live));
    recoverOverlay(live);
    const out = stagingOf(live);
    const memo = new Memo(useCache ? cacheOf(live) : null, "test tools");
    const there = fs.existsSync(live);
    const guard = useCache && there ? new LinkGuard(journalOf(live)) : null;
    fs.rmSync(out, { recursive: true, force: true });
    fs.mkdirSync(out, { recursive: true });
    let placed = false;
    try {
        installLevelFiles(game, out, there ? live : null, guard);
        // the level list and each level's picture (made from its scene: kept by the memo)
        const levels = fs.readdirSync(path.join(out, "levels")).sort();
        writeFile(path.join(out, "scripts", "game", "levels.qb"), qbFile(...levels.map((l) => fine(`Load_${l}`))));
        for (const level of levels) {
            const scene = fs.readFileSync(path.join(out, "levels", level, `${level}.scn.xbx`));
            writeFile(
                path.join(out, "images", `pic_${level}.img.xbx`),
                memo.blob(["picture", scene], () => Buffer.from(sha256(scene))),
            );
        }
        const checked = {
            game,
            live,
            out,
            levelsOf: new Map<string, string[]>(),
            gameOf: portedLevelGames(loadManifest(game)?.levels),
        };
        if (options.checks !== false && !(options.add ? checkAdd(checked, memo, there) : checkFull(checked, memo)))
            return false;
        guard?.release();
        assert.equal(swapOverlay(live, out), null);
        placed = true;
        return true;
    } finally {
        guard?.release();
        if (!placed) fs.rmSync(out, { recursive: true, force: true });
        memo.save(placed);
    }
}

function tempGame(): { root: string; game: string } {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "overlay-add-"));
    const game = path.join(root, "Game");
    fs.mkdirSync(game);
    return { root, game };
}

const snapshot = (dir: string): Map<string, string> =>
    new Map(treeFiles(dir).map((f) => [f, sha256(fs.readFileSync(path.join(dir, ...f.split("/"))))]));

function writable(dir: string): boolean {
    return treeFiles(dir).every((f) => (fs.statSync(path.join(dir, ...f.split("/"))).mode & 0o200) !== 0);
}

const sameTree = (a: string, b: string): void => {
    const d = diffTrees(a, b);
    assert.deepEqual([d.onlyA, d.onlyB, d.differ], [[], [], []]);
};

// What `run` prints (core cli.ts print: the standard output).
function printedBy(run: () => void): string {
    const write = process.stdout.write;
    let text = "";
    process.stdout.write = ((chunk: string | Uint8Array): boolean => {
        text += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
        return true;
    }) as typeof process.stdout.write;
    try {
        run();
    } finally {
        process.stdout.write = write;
    }
    return text;
}

// --- tests --------------------------------------------------------------------------------------------------------------

test("installLevelFiles makes what core's installFiles makes - from nothing and linked from an overlay in use", () => {
    const { root, game } = tempGame();
    try {
        stage(game, "thug2-decomp-thps3", { foun: { qb: qbFile(fine("a")) }, can: { qb: qbFile(fine("b")) } });
        stage(game, "thug2-decomp-thps4", { foun: { qb: qbFile(fine("c")) } }); // (a later staging's level wins)
        writeFile(path.join(game, "thug2-decomp-thps3", "models", "veh", "car.mdl"), "thps3 car");
        writeFile(path.join(game, "thug2-decomp-thps4", "models", "veh", "car.mdl"), "thps4 car");
        writeFile(path.join(game, "thug2-decomp-thps4", "models", "veh", "bus.mdl"), "bus");
        writeFile(path.join(game, "thug2-decomp-thps3", "scripts", "game", "car_scripts.qb"), "cars");
        const core = path.join(root, "core");
        const ours = path.join(root, "ours");
        assert.deepEqual(installLevelFiles(game, ours, null, null), installFiles(game, core));
        sameTree(core, ours);
        // linked from `ours` as the overlay in use: the same files again, the in-use ones read-only while linked
        const again = path.join(root, "again");
        const guard = new LinkGuard(path.join(root, "links"));
        assert.deepEqual(installLevelFiles(game, again, ours, guard), installFiles(game, path.join(root, "core2")));
        assert.ok(guard.total >= 4, `${guard.total} linked`);
        assert.ok(!writable(path.join(ours, "levels")));
        guard.release();
        assert.ok(writable(ours) && !fs.existsSync(path.join(root, "links")));
        sameTree(core, again);
        // a level changed in its staging folder is copied, not linked
        writeFile(path.join(game, "thug2-decomp-thps3", "levels", "can", "can.qb"), qbFile(fine("changed")));
        const third = path.join(root, "third");
        const g3 = new LinkGuard(path.join(root, "links3"));
        installLevelFiles(game, third, again, g3);
        g3.release();
        assert.deepEqual(fs.readFileSync(path.join(third, "levels", "can", "can.qb")), qbFile(fine("changed")));
        assert.notDeepEqual(fs.readFileSync(path.join(again, "levels", "can", "can.qb")), qbFile(fine("changed")));
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("an add's overlay is the one a full run from nothing makes, and the add links what it didn't change", () => {
    const { root, game } = tempGame();
    try {
        stage(game, "thug2-decomp-thps3", { foun: { qb: qbFile(fine("Foun_Startup")) } });
        stage(game, "thug2-decomp-new", { ed_a: { qb: qbFile(fine("ed_a_Startup")) } });
        const live = path.join(game, "thug2-decomp-data");
        assert.ok(build(game, live));
        // the editor makes a level: the add, and a full run from nothing on the same inputs
        stage(game, "thug2-decomp-new", {
            ed_a: { qb: qbFile(fine("ed_a_Startup")) },
            ed_b: { qb: qbFile(fine("ed_b_Startup")), scene: Buffer.alloc(8192, 7) },
        });
        const fooScene = path.join(live, "levels", "foun", "foun.scn.xbx");
        const inode = fs.statSync(fooScene).ino;
        assert.ok(build(game, live, { add: true }));
        assert.equal(fs.statSync(fooScene).ino, inode); // (linked: the same file, not a copy)
        const reference = path.join(root, "reference");
        assert.ok(build(game, reference, { cache: false }));
        sameTree(live, reference);
        assert.ok(writable(live));
        assert.ok(!fs.existsSync(journalOf(live)));
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("an unrelated level's problem the overlay in use has already doesn't stop the add; it stops a full run", () => {
    const { root, game } = tempGame();
    try {
        // (an overlay made before the check: a stale level's endless wait is in it)
        stage(game, "thug2-decomp-thps4", { jnk: { qb: qbFile(stuck("PC_CAS_Controller")) } });
        const live = path.join(game, "thug2-decomp-data");
        assert.ok(build(game, live, { checks: false }));
        stage(game, "thug2-decomp-new", { ed_a: { qb: qbFile(fine("ed_a_Startup")) } });
        const before = snapshot(live);
        // (the full run: its checks as they are - round STALEMSG: it names the level and the game to reconvert)
        const printed = printedBy(() => assert.equal(build(game, live), false));
        assert.ok(
            printed.includes(
                `ERROR - stale convert: jnk - reconvert thps4 (node tools/pipeline/run.ts thps4_levels/thps4_levels.ts convert --thug2 "${game}"), then run make_menu_level again`,
            ),
            printed,
        );
        assert.ok(!printed.includes("ed_a -"), printed); // (the editor's own level: no game to reconvert)
        assert.deepEqual(snapshot(live), before);
        assert.ok(build(game, live, { add: true }));
        assert.ok(fs.existsSync(path.join(live, "levels", "ed_a", "ed_a.qb")));
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("a new level's own problem stops the add; the overlay in use is left as it was, writable", () => {
    const { root, game } = tempGame();
    try {
        stage(game, "thug2-decomp-thps3", { foun: { qb: qbFile(fine("Foun_Startup")) } });
        const live = path.join(game, "thug2-decomp-data");
        assert.ok(build(game, live));
        const before = snapshot(live);
        stage(game, "thug2-decomp-new", { ed_bad: { qb: qbFile(stuck("ed_bad_Startup")) } });
        assert.equal(build(game, live, { add: true }), false);
        assert.deepEqual(snapshot(live), before);
        assert.ok(writable(live));
        assert.ok(!fs.existsSync(stagingOf(live)) && !fs.existsSync(journalOf(live)));
        // and a name of the new level's a start file has (the cross-file check, against the rest)
        stage(game, "thug2-decomp-new", { ed_c: { qb: qbFile(fine("Load_foun")) } });
        assert.equal(build(game, live, { add: true }), false);
        assert.deepEqual(snapshot(live), before);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("a run stopped part way: its linked files writable again at the next run's start", () => {
    const { root, game } = tempGame();
    try {
        stage(game, "thug2-decomp-thps3", { foun: { qb: qbFile(fine("Foun_Startup")) } });
        const live = path.join(game, "thug2-decomp-data");
        assert.ok(build(game, live));
        // (the run's process ends after linking: no release)
        const guard = new LinkGuard(journalOf(live));
        installLevelFiles(game, stagingOf(live), live, guard);
        assert.ok(!writable(live));
        assert.ok(LinkGuard.recover(journalOf(live)) > 0);
        assert.ok(writable(live) && !fs.existsSync(journalOf(live)));
        assert.ok(build(game, live, { add: true })); // (and the next run goes on as ever)
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("the memo: a result made once, used again by the next run, dropped when a run that worked didn't use it", () => {
    const { root } = tempGame();
    try {
        const dir = path.join(root, "cache");
        let made = 0;
        const make = (): Buffer => {
            made += 1;
            return Buffer.from("made");
        };
        const first = new Memo(dir, "v1");
        assert.equal(first.blob(["a"], make).toString(), "made");
        assert.equal(first.value("t", ["x"], () => ({ n: 1 })).n, 1);
        first.blob(["b"], make);
        first.save(true);
        const second = new Memo(dir, "v1");
        assert.equal(second.blob(["a"], make).toString(), "made");
        assert.equal(second.value("t", ["x"], () => ({ n: 2 })).n, 1);
        assert.equal(made, 2);
        second.save(true); // (b unused: dropped)
        const third = new Memo(dir, "v1");
        third.blob(["b"], make);
        assert.equal(made, 3);
        // another tools' version: nothing kept for it
        new Memo(dir, "v2").blob(["a"], make);
        assert.equal(made, 4);
        assert.deepEqual(newProblems(["p", "q"], ["q"]), { added: ["p"], kept: ["q"] });
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("linkedPlace: a file made in memory with the overlay in use's bytes is linked from it, any other written", () => {
    const { root } = tempGame();
    try {
        const live = path.join(root, "live");
        const out = path.join(root, "out");
        writeFile(path.join(live, "anims", "a.ska.xbx"), "same");
        writeFile(path.join(live, "anims", "b.ska.xbx"), "old");
        const guard = new LinkGuard(path.join(root, "links"));
        const place = linkedPlace(out, live, guard);
        place(path.join(out, "anims", "a.ska.xbx"), Buffer.from("same"));
        place(path.join(out, "anims", "b.ska.xbx"), Buffer.from("new"));
        place(path.join(out, "anims", "c.ska.xbx"), Buffer.from("only here"));
        assert.equal(guard.total, 1);
        assert.equal(
            fs.statSync(path.join(out, "anims", "a.ska.xbx")).ino,
            fs.statSync(path.join(live, "anims", "a.ska.xbx")).ino,
        );
        guard.release();
        assert.equal(fs.readFileSync(path.join(live, "anims", "b.ska.xbx"), "utf8"), "old");
        assert.equal(fs.readFileSync(path.join(out, "anims", "b.ska.xbx"), "utf8"), "new");
        assert.equal(fs.readFileSync(path.join(out, "anims", "c.ska.xbx"), "utf8"), "only here");
        assert.ok(writable(live));
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("the memo's keys: a byte array by its hash (a large one quickly), maps and sets by their entries", () => {
    const { root } = tempGame();
    try {
        const memo = new Memo(path.join(root, "cache"), "v1");
        let made = 0;
        const make = (): Buffer => {
            made += 1;
            return Buffer.from("x");
        };
        const big = Buffer.alloc(64 << 20, 1);
        const started = Date.now();
        memo.blob(["k", big, new Map([["a", Buffer.from("1")]]), new Set([1])], make);
        memo.blob(["k", Buffer.alloc(64 << 20, 1), new Map([["a", Buffer.from("1")]]), new Set([1])], make);
        assert.equal(made, 1);
        memo.blob(["k", big, new Map([["a", Buffer.from("2")]]), new Set([1])], make);
        assert.equal(made, 2);
        assert.ok(Date.now() - started < 5000, `${Date.now() - started} ms`);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});
