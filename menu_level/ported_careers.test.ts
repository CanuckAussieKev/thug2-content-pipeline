// NOT ORIGINAL - ported_careers.ts: the careers' overlay edits, and none without a career.

import assert from "node:assert/strict";
import { test } from "node:test";
import {
    addToClassicMenu,
    addToFrontEnd,
    addToGameModes,
    addToLevels,
    type Career,
    careersGlobal,
    unlockText,
} from "./ported_careers.ts";

const CAREER: Career = {
    format: 1,
    id: "thps4",
    title: "THPS4 CAREER",
    game: "THPS4",
    points: { kind: "goal_points", per_goal: 1 },
    levels: [
        {
            level: "sch",
            load_script: "Load_sch",
            title: "College",
            goals_script: "sch_career_goals",
            goals: ["sch_goal_highscore"],
            unlock: { kind: "start" },
            career_qb: "levels\\sch\\sch_career.qb",
            career_nodes: "sch_career_nodes",
        },
        {
            level: "sf2",
            load_script: "Load_sf2",
            title: "San Francisco",
            goals_script: "sf2_career_goals",
            goals: [],
            unlock: { kind: "points", points: 8 },
        },
    ],
    left_out: [],
};

const LEVELS = `script load_level {
    if gotparam qb {
        preselect_random_parts <...>
    }
    if gotparam goals_script {
        <goals_script>
    }
}
__register_checksums__ a b
`;

// (as NeverScript writes it: a space after each line's last token)
const GAME_MODES = [
    "mode_info = [",
    '    {name="Free Skate" ',
    "        checksum=freeskate ",
    '        definition="mode_freeskate" ',
    "    } ",
    "] ",
    "mode_career = {",
    "    name=career ",
    "    is_career=1 ",
    "    is_classic=0 ",
    "} ",
    "mode_classic = {",
    "    name=classic ",
    "    default_time_limit=120 ",
    "    is_career=0 ",
    "    is_classic=1 ",
    "} ",
    "__register_checksums__ a",
    "",
].join("\n");

const CLASSIC = `script CheckClassicAdvancementStatus {
    if ! GameModeEquals is_classic {
        return
    }
}
`;

const FRONT_END = `script newfe_career_menu {
    add_roundbar_menu_item text="THUG STORY" id=menu_newfe_thugstory not_focusable
}
`;

test("no career: the files as they are", () => {
    assert.equal(addToLevels(LEVELS, []), LEVELS);
    assert.equal(addToGameModes(GAME_MODES, []), GAME_MODES);
    assert.equal(addToFrontEnd(FRONT_END, []), FRONT_END);
    assert.equal(addToClassicMenu(CLASSIC, []), CLASSIC);
});

test("Levels: the career .qb before preselect_random_parts, the goals dispatch before goals_script, the careers", () => {
    const text = addToLevels(LEVELS, [CAREER]);
    assert.ok(text.indexOf("ported_career_level_qb load_script") < text.indexOf("preselect_random_parts"));
    assert.ok(text.indexOf("ported_career_level_goals load_script") < text.indexOf("if gotparam goals_script"));
    assert.ok(text.indexOf("ported_careers = [") < text.indexOf("__register_checksums__"));
    assert.match(text, /script ported_career_goal_won \{/);
    const global = careersGlobal([CAREER]);
    assert.match(global, /\{career=thps4 title="THPS4 CAREER" per_goal=1 mode=portedcareer levels=\[/);
    assert.ok(
        global.includes(
            'unlock=start goals=[sch_goal_highscore] career_qb="levels\\sch\\sch_career.qb" career_nodes=sch_career_nodes}',
        ),
    );
    assert.match(global, /flag=ported_career_open_sf2 unlock=points points=8 goals=\[\]/);
});

test("unlock rules as the scripts read them (CAREER3's R1), points none and classic's flow", () => {
    assert.equal(
        unlockText({ kind: "goals", goals: 5, from: ["sub", "rio"] }),
        'unlock=goals goals_needed=5 from=["sub" "rio"]',
    );
    assert.equal(
        unlockText({
            kind: "all",
            of: [
                { kind: "goals", goals: 10, from: ["sub"] },
                { kind: "goals", goals: 1, from: ["rio"] },
            ],
        }),
        'unlock=all parts=[{unlock=goals goals_needed=10 from=["sub"]} {unlock=goals goals_needed=1 from=["rio"]}]',
    );
    const global = careersGlobal([{ ...CAREER, flow: "classic", points: { kind: "none" } }]);
    assert.match(global, /per_goal=0 mode=portedclassic /);
});

test("classic's advancement returns at once in a ported career (R3)", () => {
    const text = addToClassicMenu(CLASSIC, [CAREER]);
    assert.ok(
        text.startsWith(
            "script CheckClassicAdvancementStatus {\n    if GameModeEquals is_ported_career {\n        return\n    }\n",
        ),
    );
});

test("game modes: the entries, mode_portedcareer from mode_career, mode_portedclassic from mode_classic", () => {
    const text = addToGameModes(GAME_MODES, [CAREER]);
    assert.match(text, /mode_info = \[\n {4}\{name="Ported Career" \n {8}checksum=portedcareer /);
    assert.match(text, /\{name="Ported Classic" \n {8}checksum=portedclassic /);
    assert.match(
        text,
        /mode_portedcareer = \{\n {4}name=portedcareer \n {4}is_career=0 \n {4}is_ported_career=1 \n {4}is_classic=0 \n\} /,
    );
    assert.match(
        text,
        /mode_portedclassic = \{\n {4}name=portedclassic \n {4}default_time_limit=120 \n {4}is_career=0 \n {4}is_ported_career=1 \n {4}is_classic=1 \n\} /,
    );
    assert.match(text, /mode_career = \{\n {4}name=career \n {4}is_career=1 /);
});

test("front end: an item per career after THUG STORY", () => {
    const text = addToFrontEnd(FRONT_END, [CAREER]);
    assert.match(text, /THUG STORY.*\n {4}add_roundbar_menu_item text="THPS4 CAREER" id=menu_newfe_career_thps4 /);
    assert.match(text, /script newfe_ported_career_menu \{/);
});
