// A ported career's own menu rows (career_menu.ts, round T3CAS4).

import assert from "node:assert/strict";
import { test } from "node:test";
import {
    ASKS_SKATER,
    asksSkater,
    type MenuRow,
    menuReport,
    menuRowsNs,
    NOT_RUN_WHY,
    RUNS,
    THPS3_LINKS,
    THPS4_SCRIPTS,
} from "./career_menu.ts";
import { addCareerMenuReturnSkateshop } from "./ported_careers.ts";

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

test("CAREERUI2: THPS4 and THPS3 ask for a skater at every start, each with its reason", () => {
    assert.ok(asksSkater("thps4") && asksSkater("THPS3"));
    assert.ok(!asksSkater("THUG1"));
    assert.match(ASKS_SKATER.THPS4!, /create_career_options_menu/);
    assert.match(ASKS_SKATER.THPS3!, /user's decision/);
});

test("CAREERUI2: the skater select's Back goes to the career's while a career screen opened it", () => {
    const shop = [
        "script launch_ss_menu {\n    x\n}\n",
        "script select_skater_menu_back {\n    call <callback>\n}\n",
        "script SkateshopAI {\n    SkaterInit a ReturnControl\n    stream_freq = 0\n    idle\n}\n",
        "script select_skater_menu_add_hmenu_items {\n        if ! GetGlobalFlag flag=(<unlock_flag> + 0) {\n        }\n}\n",
    ].join("");
    const out = addCareerMenuReturnSkateshop(shop);
    assert.match(
        out,
        /script select_skater_menu_back \{\n {4}if \(ported_career_menu_open = 1\) \{\n {8}callback = ported_career_select_back\n/,
    );
    assert.match(out, /ported_career_menu_start = 0\n/);
});
