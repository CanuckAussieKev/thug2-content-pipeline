// NOT ORIGINAL - tests of THPS3's Neversoft names in its career's Create-a-Skater (career_cas_thps3_neversoft.ts).

import assert from "node:assert/strict";
import { test } from "node:test";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { neversoftListText, neversoftScripts } from "./career_cas_thps3_neversoft.ts";

// (casmenu.qb's scripts as NeverScript lines)
const SCRIPTS = new Map<string, string[]>([
    [
        "check_for_neversoft_skaters",
        ["ForEachIn master_neversoft_skater_list do=check_for_neversoft_skater params=<...>"],
    ],
    [
        "check_for_neversoft_skater",
        [
            "if IsTrue give_neversoft_skaters {",
            "if GotParam unlock_with_multiple {",
            "if ArrayContains array=<unlock_with_multiple> contains=<string> {",
            "set_neversoft_skater {info=<info> appearance=<appearance>}",
            "reload_cas",
            "}",
            "} else {",
            "if StringEquals a=<string> b=<unlock_with> {",
            "set_neversoft_skater {info=<info> appearance=<appearance>}",
            "reload_cas",
            "}",
            "}",
            "}",
        ],
    ],
    ["set_neversoft_skater", ["SetNeversoftSkater <...>"]],
    ["reload_cas", ["ReloadCurrentSkater"]],
]);

test("neversoftScripts: the keyboard's check and what it reaches, THPS3's commands as the port's", () => {
    const made = neversoftScripts("thps3", "check_for_neversoft_skaters", (n) => SCRIPTS.get(n.toLowerCase()));
    assert.deepEqual(made.missing, []);
    assert.deepEqual(
        [...made.made.keys()],
        ["check_for_neversoft_skaters", "check_for_neversoft_skater", "set_neversoft_skater"],
    );
    assert.match(made.ns, /do=thps3_check_for_neversoft_skater params=<\.\.\.>/);
    assert.match(made.ns, /thps3_set_neversoft_skater \{info=<info> appearance=<appearance>\}/);
    assert.match(made.ns, /PortedCareer_SetNeversoftSkater player=<CurrentSkaterProfileIndex> <\.\.\.>/);
    assert.match(made.ns, /RefreshSkaterModel skater=0 profile=<CurrentSkaterProfileIndex>/);
    assert.doesNotMatch(made.ns, /ReloadCurrentSkater|script thps3_reload_cas/);
    // (a command the port hasn't: nothing made, the statement reported)
    const other = new Map(SCRIPTS);
    other.set("set_neversoft_skater", ["SomeThps3Command"]);
    const refused = neversoftScripts("thps3", "check_for_neversoft_skaters", (n) => other.get(n.toLowerCase()));
    assert.equal(refused.ns, "");
    assert.deepEqual(refused.missing, ["set_neversoft_skater: SomeThps3Command"]);
});

test("neversoftListText: each entry's appearance the set's, the rest as THPS3 has it", () => {
    const name = (s: string): qb.Name => new qb.Name(qb.checksum(s));
    const names = new Map(["unlock_with", "info", "display_name", "appearance"].map((n) => [qb.checksum(n), n]));
    const list = [
        new qb.Struct([
            [name("unlock_with"), "Eastside"],
            [name("info"), new qb.Struct([[name("display_name"), "Aaron Cammarata"]])],
            [name("appearance"), new qb.Struct([])],
        ]),
        new qb.Struct([
            [name("unlock_with"), "Nobody"],
            [name("appearance"), new qb.Struct([])],
        ]),
    ];
    const leftOut: string[] = [];
    let k = 0;
    const out = neversoftListText(list, names, () => (k++ === 0 ? "{made}" : undefined), leftOut);
    assert.equal(out?.count, 1);
    assert.match(out!.text, /unlock_with="Eastside"/);
    assert.match(out!.text, /info=\{\s*display_name="Aaron Cammarata"\s*\}/);
    assert.match(out!.text, /appearance=\{made\}/);
    assert.equal(leftOut.length, 1);
});

// (round T3CHEATS4) THPS3's state the career keeps: a global its scripts change read under the career's name
test("neversoftScripts: a global THPS3's scripts change is read as the career's", () => {
    const made = neversoftScripts(
        "thps3",
        "check_for_neversoft_skaters",
        (n) => SCRIPTS.get(n.toLowerCase()),
        (word) => (word.toLowerCase() === "give_neversoft_skaters" ? `thps3_global_${word}` : undefined),
    );
    assert.match(made.ns, /if IsTrue thps3_global_give_neversoft_skaters \{/);
    assert.doesNotMatch(made.ns, /IsTrue give_neversoft_skaters/);
    assert.match(made.ns, /contains=<string>/);
});
