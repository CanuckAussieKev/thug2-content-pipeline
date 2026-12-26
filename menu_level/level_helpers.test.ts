import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import * as levelHelpers from "./level_helpers.ts";

// (a .qb file of one script calling `calls`)
function qbFile(script: string, calls: readonly string[]): Buffer {
    const name = (n: string): Buffer => {
        const b = Buffer.alloc(5);
        b[0] = 0x16;
        b.writeUInt32LE(checksum(n), 1);
        return b;
    };
    return Buffer.concat([
        Buffer.from([0x23]),
        name(script),
        Buffer.from([0x01]),
        ...calls.flatMap((c) => [name(c), Buffer.from([0x01])]),
        Buffer.from([0x24, 0x01, 0x00]),
    ]);
}

test("(round FSMENUS3) a level's call of <id>_src_<helper> no career brings is defined as THUG2's", () => {
    const game = fs.mkdtempSync(path.join(os.tmpdir(), "level-helpers-"));
    try {
        const level = path.join(game, "thug2-decomp-thug1", "levels", "nj");
        fs.mkdirSync(level, { recursive: true });
        fs.writeFileSync(path.join(level, "nj.qb"), qbFile("nj_goal", ["thug1_src_fadetoblack", "create_panel_block"]));
        const entries = [{ level: "nj", game: "THUG1", staging: "thug2-decomp-thug1" }] as never[];
        const called = levelHelpers.calledOwnHelpers(
            entries,
            ["create_panel_block", "fadetoblack", "unpause_rain"],
            levelHelpers.stagedLevelNames(game),
        );
        // (only the renamed call counts: create_panel_block is THUG2's own name, unpause_rain not called)
        assert.deepEqual(
            [...called].map(([id, h]) => [id, [...h]]),
            [["thug1", ["fadetoblack"]]],
        );
        // with no career: a forwarder to THUG2's, named in the report
        const none = levelHelpers.helperForwarders(called, levelHelpers.careersBring([]));
        assert.equal(none.ns, "script thug1_src_fadetoblack {\n    fadetoblack <...>\n}\n");
        assert.match(none.lines[0]!, /^thug1: .*\(1\): fadetoblack$/);
        // with the career bringing it: nothing added
        const career = levelHelpers.careersBring([{ id: "thug1", levelHelpers: ["FadeToBlack"] }]);
        assert.deepEqual(levelHelpers.helperForwarders(called, career), { ns: "", lines: [] });
        // a helper the career failed to bring is defined too (its report already names the ERROR)
        const failed = levelHelpers.careersBring([
            { id: "thug1", levelHelpers: ["fadetoblack"], helpersNotBrought: ["fadetoblack"] },
        ]);
        assert.match(levelHelpers.helperForwarders(called, failed).ns, /^script thug1_src_fadetoblack /);
    } finally {
        fs.rmSync(game, { recursive: true, force: true });
    }
});

test("(round FSMENUS3) the definitions go before Levels.qb's checksum names", () => {
    const text = "script a {\n}\n__register_checksums__ a\n";
    assert.equal(
        levelHelpers.withForwarders(text, "script b {\n}\n"),
        "script a {\n}\nscript b {\n}\n__register_checksums__ a\n",
    );
    assert.equal(levelHelpers.withForwarders(text, ""), text);
});
