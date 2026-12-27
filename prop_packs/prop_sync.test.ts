// NOT ORIGINAL - prop_packs.ts sync (round PROPLINK): the props folder's packs and pictures into an overlay, linked
// when it can, else copied; a file there already is left when it is the same file on disk, else replaced - never
// written through.

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { OVERLAY, PROPS_FOLDER, sameFileOnDisk, sync } from "./prop_packs.ts";

function tempGame(): string {
    const game = fs.mkdtempSync(path.join(os.tmpdir(), "prop-sync-"));
    const write = (rel: string, text: string): void => {
        const file = path.join(game, ...rel.split("/"));
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, text);
    };
    write(`${PROPS_FOLDER}/levels/bo_chair/bo_chair.scn.xbx`, "scene");
    write(`${PROPS_FOLDER}/levels/bo_chair/source.txt`, "stamp");
    write(`${PROPS_FOLDER}/images/props/bo/0a1b2c3d.img.xbx`, "picture");
    fs.mkdirSync(path.join(game, OVERLAY));
    return game;
}

const props = (game: string, rel: string): string => path.join(game, PROPS_FOLDER, ...rel.split("/"));
const overlay = (game: string, rel: string): string => path.join(game, OVERLAY, ...rel.split("/"));

test("linked when it can: the overlay's files are the props folder's on disk; its stamps stay out", () => {
    const game = tempGame();
    try {
        const linked: string[] = [];
        const link = (from: string, to: string): boolean => {
            fs.linkSync(from, to);
            linked.push(to);
            return true;
        };
        assert.equal(sync(game, path.join(game, OVERLAY), link), 2);
        assert.equal(linked.length, 2);
        for (const rel of ["levels/bo_chair/bo_chair.scn.xbx", "images/props/bo/0a1b2c3d.img.xbx"])
            assert.ok(sameFileOnDisk(props(game, rel), overlay(game, rel)), rel);
        assert.ok(!fs.existsSync(overlay(game, "levels/bo_chair/source.txt")));
        // (again: the same files on disk are left - nothing linked or written)
        assert.equal(sync(game, path.join(game, OVERLAY), link), 2);
        assert.equal(linked.length, 2);
    } finally {
        fs.rmSync(game, { recursive: true, force: true });
    }
});

test("copied when it can't link; an overlay file linked from elsewhere is replaced, never written through", () => {
    const game = tempGame();
    try {
        // (the overlay's scene: a link of another folder's file - e.g. the overlay before)
        const elsewhere = path.join(game, "elsewhere.scn.xbx");
        fs.writeFileSync(elsewhere, "old scene");
        fs.mkdirSync(path.dirname(overlay(game, "levels/bo_chair/bo_chair.scn.xbx")), { recursive: true });
        fs.linkSync(elsewhere, overlay(game, "levels/bo_chair/bo_chair.scn.xbx"));
        assert.equal(
            sync(game, path.join(game, OVERLAY), () => false),
            2,
        );
        assert.equal(fs.readFileSync(overlay(game, "levels/bo_chair/bo_chair.scn.xbx"), "utf8"), "scene");
        assert.equal(fs.readFileSync(elsewhere, "utf8"), "old scene");
        assert.ok(
            !sameFileOnDisk(
                props(game, "levels/bo_chair/bo_chair.scn.xbx"),
                overlay(game, "levels/bo_chair/bo_chair.scn.xbx"),
            ),
        );
        // (no link: as before - copies)
        fs.rmSync(path.join(game, OVERLAY), { recursive: true });
        fs.mkdirSync(path.join(game, OVERLAY));
        assert.equal(sync(game), 2);
        assert.equal(fs.readFileSync(overlay(game, "images/props/bo/0a1b2c3d.img.xbx"), "utf8"), "picture");
        assert.ok(
            !sameFileOnDisk(
                props(game, "images/props/bo/0a1b2c3d.img.xbx"),
                overlay(game, "images/props/bo/0a1b2c3d.img.xbx"),
            ),
        );
    } finally {
        fs.rmSync(game, { recursive: true, force: true });
    }
});
