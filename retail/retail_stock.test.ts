import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import {
    entryData,
    entryIndex,
    makeEntry,
    PRX_VERSION,
    readArchive,
    writeArchive,
} from "thug2-level-converter-core/level_port/prx.ts";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { entryBytes, entryFromBytes, sha256 } from "./retail_export.ts";
import { type BakedLevel, planStock, type StockChange, stockLayouts } from "./retail_stock.ts";

const codec = { entryBytes, entryFromBytes, sha256 };

function install(): string {
    const game = fs.mkdtempSync(path.join(os.tmpdir(), "retail-stock-"));
    fs.mkdirSync(path.join(game, "Data", "pre"), { recursive: true });
    fs.mkdirSync(path.join(game, "Data", "levels", "TR"), { recursive: true });
    const archive = {
        version: PRX_VERSION,
        entries: [
            makeEntry("levels\\TR\\TR.scn.xbx", Buffer.from("the scene")),
            makeEntry("levels\\TR\\TR.tex.xbx", Buffer.from("the textures")),
        ],
    };
    fs.writeFileSync(path.join(game, "Data", "pre", "TRscn.prx"), writeArchive(archive));
    fs.writeFileSync(path.join(game, "Data", "levels", "TR", "TR.qb"), "the node array");
    return game;
}

function write(game: string, stateDir: string, plan: ReturnType<typeof planStock>): void {
    for (const [file, data] of plan.baseFiles) {
        fs.mkdirSync(path.dirname(path.join(stateDir, file)), { recursive: true });
        fs.writeFileSync(path.join(stateDir, file), data);
    }
    for (const [file, data] of plan.writes) fs.writeFileSync(path.join(game, ...file.split("/")), data);
}

const sceneOf = (game: string): string => {
    const a = readArchive(fs.readFileSync(path.join(game, "Data", "pre", "TRscn.prx")));
    return entryData(a.entries[entryIndex(a, "levels\\TR\\TR.scn.xbx")]!).toString();
};

test("a baked level's files replace its archive entries and loose files; uninstall gives the bytes back", () => {
    const game = install();
    const stateDir = path.join(game, "state");
    try {
        const baked: BakedLevel = {
            level: "TR",
            files: new Map([
                ["TR.scn.xbx", Buffer.from("the baked scene")],
                ["TR.qb", Buffer.from("the baked nodes")],
            ]),
            report: [],
        };
        const plan = planStock(game, stateDir, [], [baked], codec);
        assert.deepEqual(plan.problems, []);
        assert.equal(plan.changes.length, 2);
        write(game, stateDir, plan);
        assert.equal(sceneOf(game), "the baked scene");
        assert.equal(fs.readFileSync(path.join(game, "Data", "levels", "TR", "TR.qb"), "utf8"), "the baked nodes");
        // (the archive's other entries as they were)
        const a = readArchive(fs.readFileSync(path.join(game, "Data", "pre", "TRscn.prx")));
        assert.equal(entryData(a.entries[entryIndex(a, "levels\\TR\\TR.tex.xbx")]!).toString(), "the textures");
        // installed again: the same bytes (from the originals, not baked twice)
        const again = planStock(game, stateDir, plan.changes, [baked], codec);
        assert.deepEqual(again.problems, []);
        assert.equal(again.writes.size, 0);
        // uninstalled: as before
        const back = planStock(game, stateDir, plan.changes, [], codec);
        write(game, stateDir, back);
        assert.equal(sceneOf(game), "the scene");
        assert.equal(fs.readFileSync(path.join(game, "Data", "levels", "TR", "TR.qb"), "utf8"), "the node array");
    } finally {
        fs.rmSync(game, { recursive: true, force: true });
    }
});

test("refused: a file changed since the bake went in, a file the install doesn't have", () => {
    const game = install();
    const stateDir = path.join(game, "state");
    try {
        const plan = planStock(
            game,
            stateDir,
            [],
            [{ level: "TR", files: new Map([["TR.qb", Buffer.from("baked")]]), report: [] }],
            codec,
        );
        write(game, stateDir, plan);
        fs.writeFileSync(path.join(game, "Data", "levels", "TR", "TR.qb"), "the user's own edit");
        const changes: StockChange[] = plan.changes;
        assert.match(planStock(game, stateDir, changes, [], codec).problems.join("\n"), /changed since/);
        const missing = planStock(
            game,
            stateDir,
            [],
            [{ level: "TR", files: new Map([["TR_scripts.qb", Buffer.from("x")]]), report: [] }],
            codec,
        );
        assert.match(missing.problems.join("\n"), /has no TR_scripts\.qb/);
    } finally {
        fs.rmSync(game, { recursive: true, force: true });
    }
});

test("the stock layouts: those of levels the install has, not the converted ones", () => {
    const game = install();
    try {
        const layouts = path.join(game, "thug2-decomp-layouts");
        fs.mkdirSync(layouts);
        const hex = (n: number) => n.toString(16).padStart(8, "0");
        // (TR's scene checksum, and a converted level's)
        fs.writeFileSync(path.join(layouts, `${hex(0x12345678)}.txt`), "scene 12345678\n");
        fs.writeFileSync(path.join(layouts, `${hex(checksum("TR"))}.txt`), `scene ${hex(checksum("TR"))}\n`);
        fs.writeFileSync(path.join(layouts, `${hex(checksum("ed_lot"))}.txt`), `scene ${hex(checksum("ed_lot"))}\n`);
        const found = stockLayouts(game, game, new Set(["ed_lot"]));
        assert.deepEqual(
            found.map(([, level]) => level),
            ["TR"],
        );
    } finally {
        fs.rmSync(game, { recursive: true, force: true });
    }
});
