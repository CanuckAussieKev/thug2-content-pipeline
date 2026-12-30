import assert from "node:assert/strict";
import { test } from "node:test";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { nameTok, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import {
    CHEAT_EFFECTS,
    CHEAT_SCRIPTS,
    careerGlobal,
    careerStateNs,
    changedGlobals,
    OPTIONS_ROW_SCRIPT,
    optionsRowRewrite,
    rowText,
    type Sources,
    UNLOCK_GLOBALS,
    unlockGlobalsText,
} from "./career_cheats.ts";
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

test("the ported effects are THPS3's eleven with code in the port (T3CHEATS2: all its menu's)", () => {
    assert.deepEqual(Object.keys(CHEAT_EFFECTS["THPS3"]!).sort(), [
        "CHEAT_ALWAYS_SPECIAL",
        "CHEAT_FIRST_PERSON",
        "CHEAT_GIANT",
        "CHEAT_KID",
        "CHEAT_MATRIX",
        "CHEAT_MOON",
        "CHEAT_PERFECT_MANUAL",
        "CHEAT_PERFECT_RAIL",
        "CHEAT_SIM",
        "CHEAT_SNOWBOARD",
        "CHEAT_STATS_13",
    ]);
});

test("the career menu runs Cheats; the pause menu makes it", () => {
    assert.ok(RUNS.has("cheats"));
    assert.match(pauseEntryText("THPS3"), /ported_pause_cheats/);
    assert.match(pauseScripts(), /script ported_pause_cheats \{\n {4}if ! InNetGame/);
    assert.match(CHEAT_SCRIPTS, /PortedCareer_TryCheatString string=<string>/);
    assert.match(CHEAT_SCRIPTS, /script ported_career_cheat_toggle/);
});

// (round T3CHEATS4) the career's own state: every global the source's scripts change
test("changedGlobals / careerGlobal: the globals a change statement names, under the career's name", () => {
    const n = (s: string): Buffer => Buffer.from(Uint32Array.of(qb.checksum(s)).buffer);
    const file = new qb.QbFile(
        Buffer.concat([
            Buffer.from([0x23, 0x16]),
            n("cheat_give_neversoft_skaters"),
            Buffer.from([0x01, 0x16]),
            n("change"),
            Buffer.from([0x16]),
            n("give_neversoft_skaters"),
            Buffer.from([0x07, 0x17, 1, 0, 0, 0, 0x01, 0x24, 0x01, 0x00]),
        ]),
        "cheats.qb",
    );
    const src: Sources = {
        files: new Map([["cheats.qb", file]]),
        names: new Map(),
        ints: new Map(),
        aliases: new Map(),
        globals: new Map(),
    };
    assert.deepEqual([...changedGlobals(src)], [qb.checksum("give_neversoft_skaters")]);
    assert.equal(careerGlobal("thps3", "give_neversoft_skaters"), "thps3_global_give_neversoft_skaters");
});

// (round T1FLAGS2) THUG1's: the six its exe asks by name with the effect in the engine; the codes typed in the pause menu
test("THUG1's cheats: its engine effects, its codes typed in the pause menu and back there (T1FLAGS2)", () => {
    assert.deepEqual(Object.keys(CHEAT_EFFECTS.THUG1!).sort(), [
        "CHEAT_ALWAYS_SPECIAL",
        "CHEAT_MOON",
        "CHEAT_PERFECT_MANUAL",
        "CHEAT_PERFECT_RAIL",
        "CHEAT_PERFECT_SKITCH",
        "CHEAT_STATS_13",
    ]);
    // (THUG1's script-made cheats - its model, board, specials - aren't the engine's: THPS3's CHEAT_KID effect would be
    // drawn twice)
    assert.equal(CHEAT_EFFECTS.THUG1!.CHEAT_KID, undefined);
    // (round T1FLAGS3: typed in THUG1's own pause Options - its Cheats row's statement rewritten to the row script, which
    // adds the codes' row; back to that Options screen; no pause menu row of the port's)
    assert.doesNotMatch(CHEAT_SCRIPTS, /ported_career_cheat_codes_item|pause_codes/);
    assert.match(CHEAT_SCRIPTS, /script ported_career_options_cheats_row \{\n {4}make_theme_menu_item <\.\.\.>/);
    assert.match(CHEAT_SCRIPTS, /options_codes \{\n {12}create_options_menu/);
    assert.match(CHEAT_SCRIPTS, /min_length=<min_length>/);
});

test("THUG1's Options: its Cheats row's statement calls the row script, any other row stays (T1FLAGS3)", () => {
    const tok = (s: string): Tok => nameTok(qb.checksum(s), 0);
    const eq = new Tok(0x07, Buffer.alloc(0), 0);
    const rewrite = optionsRowRewrite().get(qb.checksum("make_theme_menu_item"))!;
    const cheats = [tok("make_theme_menu_item"), tok("id"), eq, tok("menu_real_cheats")];
    assert.equal(rewrite(cheats)![0]!.name(), qb.checksum(OPTIONS_ROW_SCRIPT));
    assert.equal(rewrite(cheats)!.length, cheats.length);
    const other = [tok("make_theme_menu_item"), tok("id"), eq, tok("menu_sound_options")];
    assert.equal(rewrite(other)![0]!.name(), qb.checksum("make_theme_menu_item"));
});

test("a career's state is declared only where its start-file code names it (round PORTGAP 3)", () => {
    const state = new Map([
        ["thps3_global_give_neversoft_skaters", "thps3_global_give_neversoft_skaters = 0\n"],
        ["thps3_global_FirstTimeFromSkateshop", "thps3_global_FirstTimeFromSkateshop = 0\n"],
    ]);
    const code = "script x {\n    change THPS3_global_give_neversoft_skaters=1\n}\n";
    assert.equal(careerStateNs(state, code), "thps3_global_give_neversoft_skaters = 0\n");
});

test("a career's state the converted levels' state already declares in the start file isn't declared again (round PORTGAP 4)", () => {
    const state = new Map([["thps3_global_FirstTimeFromSkateshop", "thps3_global_FirstTimeFromSkateshop = 0\n"]]);
    const code = "script x {\n    change thps3_global_FirstTimeFromSkateshop=1\n}\n";
    assert.equal(careerStateNs(state, code), "thps3_global_FirstTimeFromSkateshop = 0\n");
    assert.equal(careerStateNs(state, code, "thps3_global_FirstTimeFromSkateshop = 1\n"), "");
});
