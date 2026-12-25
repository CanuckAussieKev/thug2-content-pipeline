// NOT ORIGINAL - (round DROPROWS) left_out_tests_gate.ts on made-up records: unlisted, more, fewer, no reason.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { LeftOutTest } from "thug2-level-converter-core/level_port/left_out_tests.ts";
import { type AllowEntry, gate, readAllow } from "./left_out_tests_gate.ts";

const t = (scope: string, command: string, script = "S"): LeftOutTest => ({
    scope,
    part: "free skate",
    script,
    command,
});

test("left-out tests gate: listed at their count pass; unlisted, more and fewer than listed fail", () => {
    const allow: AllowEntry[] = [{ game: "thps4", command: "IsAlive", max: 2, why: "dead in free skate" }];
    // (a converter's level and the career's own translations count under one game)
    assert.deepEqual(gate([t("thps4/sch", "IsAlive"), t("thps4/overlay", "isalive")], allow), []);
    const more = gate([t("thps4/sch", "IsAlive"), t("thps4/sch", "IsAlive"), t("thps4/zoo", "IsAlive")], allow);
    assert.equal(more.length, 3);
    assert.match(more[0]!, /3 of thps4 isalive, 2 allowed/);
    assert.deepEqual(gate([t("thps4/sch", "IsAlive")], allow), [
        "allow-list: thps4 isalive allows 2, 1 found - lower the entry",
    ]);
    assert.match(gate([t("thug1/fl", "GoalManager_GoalIsActive")], [])[0]!, /not in the allow-list/);
    assert.match(gate([], [{ game: "x", command: "Y", max: 0, why: " " }])[0]!, /has no reason/);
});

test("left-out tests gate: the allow-list's every entry has a reason", () => {
    for (const a of readAllow()) assert.ok(a.why.trim().length > 20, `${a.game} ${a.command}`);
});
