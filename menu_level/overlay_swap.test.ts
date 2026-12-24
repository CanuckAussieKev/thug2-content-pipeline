// NOT ORIGINAL - tests of make_menu_level.ts's overlay swap (round EDSAFE): the overlay made beside the one in use and
// put in its place only when the run worked; a run stopped part way leaves the overlay in use whole.

import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { asideOf, recoverOverlay, stagingOf, swapOverlay } from "./make_menu_level.ts";

function folderWith(root: string, name: string, files: Record<string, string>): string {
    const at = path.join(root, name);
    for (const [file, text] of Object.entries(files)) {
        fs.mkdirSync(path.dirname(path.join(at, file)), { recursive: true });
        fs.writeFileSync(path.join(at, file), text);
    }
    return at;
}

const read = (file: string): string => fs.readFileSync(file, "utf8");

test("the staging and aside folders are names the game never reads (no thug2-decomp- prefix)", () => {
    const live = path.join("C:\\Games\\THUG2\\Game", "thug2-decomp-data");
    assert.equal(path.basename(stagingOf(live)), ".thug2-decomp-data.new");
    assert.equal(path.basename(asideOf(live)), ".thug2-decomp-data.old");
    assert.ok(!path.basename(stagingOf(live)).startsWith("thug2-decomp-"));
});

test("a finished run's overlay replaces the one in use; nothing is left beside it", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "overlay-swap-"));
    try {
        const live = folderWith(root, "thug2-decomp-data", { "scripts/old.qb": "old", "frontend/fonts/a.ttf": "font" });
        const staged = folderWith(root, ".thug2-decomp-data.new", { "scripts/new.qb": "new" });
        assert.equal(swapOverlay(live, staged), null);
        assert.equal(read(path.join(live, "scripts", "new.qb")), "new");
        assert.ok(!fs.existsSync(path.join(live, "scripts", "old.qb")));
        assert.ok(!fs.existsSync(staged) && !fs.existsSync(asideOf(live)));
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("a run stopped part way (its staging folder left) leaves the overlay in use whole", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "overlay-swap-"));
    try {
        const live = folderWith(root, "thug2-decomp-data", { "scripts/levels.qb": "whole" });
        folderWith(root, ".thug2-decomp-data.new", { "scripts/half.qb": "half" }); // (killed mid-build)
        recoverOverlay(live);
        assert.equal(read(path.join(live, "scripts", "levels.qb")), "whole");
        assert.ok(!fs.existsSync(path.join(live, "scripts", "half.qb")));
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("a swap stopped between its renames: the overlay that was in use comes back on the next run", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "overlay-swap-"));
    try {
        const live = path.join(root, "thug2-decomp-data");
        folderWith(root, ".thug2-decomp-data.old", { "scripts/levels.qb": "whole" }); // (moved aside, then stopped)
        recoverOverlay(live);
        assert.equal(read(path.join(live, "scripts", "levels.qb")), "whole");
        assert.ok(!fs.existsSync(asideOf(live)));
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});

test("an overlay that can't be moved (in use) is left as it was", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "overlay-swap-"));
    try {
        const live = folderWith(root, "thug2-decomp-data", { "scripts/levels.qb": "whole" });
        const missing = path.join(root, ".nothing.new"); // (the rename in fails: the old one must come back)
        const why = swapOverlay(live, missing);
        assert.ok(why !== null);
        assert.equal(read(path.join(live, "scripts", "levels.qb")), "whole");
        assert.ok(!fs.existsSync(asideOf(live)));
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});
