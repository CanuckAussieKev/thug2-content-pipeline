// A ported career's own menu rows (career_menu.ts, round T3CAS4).

import assert from "node:assert/strict";
import { test } from "node:test";
import {
    type MenuRow,
    menuReport,
    menuRowsNs,
    modeStarts,
    NOT_RUN_WHY,
    RUNS,
    THPS3_LINKS,
    THPS4_SCRIPTS,
} from "./career_menu.ts";

test("the scripts a career menu's mode rows run to start their mode (round CAREERPLAY)", () => {
    const rows: MenuRow[] = [
        { text: "Practice", action: "practice", source: "start_practice_run" },
        { text: "Change Appearance", action: "appearance", source: "skateshop_create_cas_menu" },
        { text: "Practice", action: "practice", source: "start_practice_run" },
    ];
    assert.deepEqual(modeStarts(rows), ["start_practice_run"]);
    assert.deepEqual(modeStarts([]), []);
});

test("a career's rows as the careers entry's menu=[...]", () => {
    const rows: MenuRow[] = [
        { text: "Change Appearance", action: "appearance", source: "cas_menu_container" },
        { text: "-------", action: "divider", source: "static" },
        { text: 'Say "hi"', action: undefined, source: "x" },
    ];
    assert.equal(
        menuRowsNs(rows),
        'menu=[{text="Change Appearance" action=appearance} {text="-------" action=divider} {text="Say \\"hi\\"" action=unknown}]',
    );
    assert.equal(menuReport(rows), 'Change Appearance (appearance), ------- (divider), Say "hi" (? x)');
});

test("the rows the port runs open THUG2's screen of their job", () => {
    assert.equal(THPS3_LINKS.cas_menu_container, "appearance");
    assert.equal(THPS4_SCRIPTS.skateshop_create_cas_menu, "appearance");
    for (const a of ["appearance", "tricks", "skater", "progress", "board", "practice"] as const)
        assert.ok(RUNS.has(a));
});

test("a row the port doesn't run says what keeps it from running; stats runs (T3CAS5)", () => {
    assert.ok(RUNS.has("stats"));
    assert.ok(RUNS.has("cash")); // (round CAREERUI: THPS4's Spend Cash, its secrets shop)
    for (const action of ["load"] as const) {
        assert.ok(!RUNS.has(action));
        assert.ok(NOT_RUN_WHY[action]);
    }
    const report = menuReport([{ text: "Load Skater", action: "load", source: "load_skater" }]);
    assert.match(report, /not run yet: THPS3.s Load Skater/);
});
