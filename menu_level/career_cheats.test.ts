import assert from "node:assert/strict";
import { test } from "node:test";
import { CHEAT_EFFECTS, CHEAT_SCRIPTS, rowText, UNLOCK_GLOBALS, unlockGlobalsText } from "./career_cheats.ts";
import { RUNS } from "./career_menu.ts";
import { pauseEntryText, pauseScripts } from "./career_pause.ts";

test("a cheat row's text is its name from the source's On / Off texts", () => {
    assert.equal(rowText({ on: "Snowboard: On", off: "Snowboard: Off" }), "SNOWBOARD");
    assert.equal(rowText({ on: "First Person : On", off: "First Person: Off" }), "FIRST PERSON");
    assert.equal(rowText({ on: "", off: "Moon Physics: Off" }), "MOON PHYSICS");
});

test("only THPS3's career reads unlock globals (THPS4 never had them)", () => {
    assert.equal(unlockGlobalsText("THPS3"), " unlock_globals={skaters=AllSkatersUnlocked decks=AllDecksUnlocked}");
    assert.equal(unlockGlobalsText("THPS4"), "");
    assert.deepEqual(Object.keys(UNLOCK_GLOBALS), ["THPS3"]);
});

test("the ported effects are THPS3's seven with code in the port", () => {
    assert.deepEqual(Object.keys(CHEAT_EFFECTS["THPS3"]!).sort(), [
        "CHEAT_ALWAYS_SPECIAL",
        "CHEAT_MATRIX",
        "CHEAT_MOON",
        "CHEAT_PERFECT_MANUAL",
        "CHEAT_PERFECT_RAIL",
        "CHEAT_SIM",
        "CHEAT_STATS_13",
    ]);
});

test("the career menu runs Cheats; the pause menu makes it; THPS3 resets goals at once", () => {
    assert.ok(RUNS.has("cheats"));
    assert.match(pauseEntryText("THPS3"), /ported_pause_cheats/);
    assert.match(pauseEntryText("THPS3"), / reset_goals_at_once=1/);
    assert.doesNotMatch(pauseEntryText("THPS4"), /reset_goals_at_once/);
    assert.match(pauseScripts(), /script ported_pause_cheats \{\n {4}if ! InNetGame/);
    assert.match(CHEAT_SCRIPTS, /PortedCareer_TryCheatString string=<string>/);
    assert.match(CHEAT_SCRIPTS, /script ported_career_cheat_toggle/);
});
