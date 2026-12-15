// A ported career's own menu rows (career_menu.ts, round T3CAS4).

import assert from "node:assert/strict";
import { test } from "node:test";
import {
    appearanceScript,
    type MenuRow,
    menuReport,
    menuRowsNs,
    menuScreenScripts,
    modeStarts,
    NOT_RUN_WHY,
    RUNS,
    THPS3_LINKS,
    THPS4_SCRIPTS,
} from "./career_menu.ts";

test("a THPS4 menu screen the port has a screen of runs the port's (round CAREERPLAY / CAREERPLAY2)", () => {
    const screens = menuScreenScripts("THPS4");
    assert.equal(screens.get("create_secrets_menu"), "ported_career_shop");
    assert.equal(screens.get("create_secrets_sub_menu"), "ported_career_shop_list");
    assert.equal(screens.get("edit_skater_create_main_menu"), "create_edit_skater_menu");
    // (its Create-a-Skater screen is the set's: career_cas.ts casScreenNames' enter)
    assert.equal(screens.has("skateshop_create_cas_menu"), false);
    assert.equal(appearanceScript("THPS4"), "skateshop_create_cas_menu");
    assert.equal(menuScreenScripts("THPS3").size, 0);
    assert.equal(appearanceScript("THPS3"), undefined);
});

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
