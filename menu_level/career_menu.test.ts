// A ported career's own menu rows (career_menu.ts, round T3CAS4).

import assert from "node:assert/strict";
import { test } from "node:test";
import { type MenuRow, menuReport, menuRowsNs, RUNS, THPS3_LINKS, THPS4_SCRIPTS } from "./career_menu.ts";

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
    assert.equal(menuReport(rows), "Change Appearance (appearance), ------- (divider), Say \"hi\" (? x)");
});

test("the rows the port runs open THUG2's screen of their job", () => {
    assert.equal(THPS3_LINKS.cas_menu_container, "appearance");
    assert.equal(THPS4_SCRIPTS.skateshop_create_cas_menu, "appearance");
    for (const a of ["appearance", "tricks", "skater", "progress"] as const) assert.ok(RUNS.has(a));
    assert.ok(!RUNS.has("board"));
});
