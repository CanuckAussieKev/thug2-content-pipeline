// NOT ORIGINAL - ported_careers.ts: the careers' overlay edits, and none without a career.

import assert from "node:assert/strict";
import { test } from "node:test";
import { addToFrontEnd, addToGameModes, addToLevels, type Career, careersGlobal } from "./ported_careers.ts";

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
    "__register_checksums__ a",
    "",
].join("\n");

const FRONT_END = `script newfe_career_menu {
    add_roundbar_menu_item text="THUG STORY" id=menu_newfe_thugstory not_focusable
}
`;

test("no career: the files as they are", () => {
    assert.equal(addToLevels(LEVELS, []), LEVELS);
    assert.equal(addToGameModes(GAME_MODES, []), GAME_MODES);
    assert.equal(addToFrontEnd(FRONT_END, []), FRONT_END);
});

test("Levels: the dispatch before the level's goals_script, the careers and scripts before the checksums", () => {
    const text = addToLevels(LEVELS, [CAREER]);
    assert.ok(text.indexOf("if GameModeEquals is_ported_career") < text.indexOf("if gotparam goals_script"));
    assert.ok(text.indexOf("ported_careers = [") < text.indexOf("__register_checksums__"));
    assert.match(text, /script ported_career_goal_won \{/);
    const global = careersGlobal([CAREER]);
    assert.match(global, /\{career=thps4 title="THPS4 CAREER" per_goal=1 levels=\[/);
    assert.match(global, /load_script=Load_sch .* unlock=start goals=\[sch_goal_highscore\]/);
    assert.match(global, /flag=ported_career_open_sf2 unlock=points points=8 goals=\[\]/);
});

test("game modes: mode_info's entry and mode_portedcareer from mode_career", () => {
    const text = addToGameModes(GAME_MODES, [CAREER]);
    assert.match(text, /mode_info = \[\n {4}\{name="Ported Career" \n {8}checksum=portedcareer /);
    assert.match(
        text,
        /mode_portedcareer = \{\n {4}name=portedcareer \n {4}is_career=0 \n {4}is_ported_career=1 \n {4}is_classic=0 \n\} /,
    );
    assert.match(text, /mode_career = \{\n {4}name=career \n {4}is_career=1 /);
});

test("front end: an item per career after THUG STORY", () => {
    const text = addToFrontEnd(FRONT_END, [CAREER]);
    assert.match(text, /THUG STORY.*\n {4}add_roundbar_menu_item text="THPS4 CAREER" id=menu_newfe_career_thps4 /);
    assert.match(text, /script newfe_ported_career_menu \{/);
});
