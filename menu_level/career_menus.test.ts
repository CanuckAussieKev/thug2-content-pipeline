// YOUR OPTIONS scoped to the active career (career_menus.ts, round CAREERMENU).

import assert from "node:assert/strict";
import { test } from "node:test";
import { addCareerProgress, scopeYourOptions } from "./career_menus.ts";

// create_your_options_menu as NeverScript writes it (the parts the edit reads).
const OPTIONS =
    "script create_your_options_menu {\n" +
    '    add_roundbar_menu_item text="EDIT TRICKS" id=menu_edit_tricks pad_choose_script=create_edit_tricks_menu \n' +
    "    if ((GameModeEquals is_career) or (GameModeEquals is_classic)) {\n" +
    '        add_roundbar_menu_item text="GAME PROGRESS" id=menu_game_progress pad_choose_script=game_progress_menu_create \n' +
    "    } \n" +
    '    add_roundbar_menu_item text="VIEW GAPS" id=menu_skip_to_gap pad_choose_script=launch_gap_menu \n' +
    "    if ((GameModeEquals is_career) or (GameModeEquals is_classic)) {\n" +
    "        if Skater:IsSkaterOnVehicle {\n" +
    '            add_roundbar_menu_item text="VIEW STATS" id=menu_edit_stats pad_choose_script=create_stats_menu not_focusable \n' +
    "        } else {\n" +
    '            add_roundbar_menu_item text="VIEW STATS" id=menu_edit_stats pad_choose_script=create_stats_menu \n' +
    "        } \n" +
    "    } \n" +
    "    if ! GameModeEquals is_career {\n" +
    '        add_roundbar_menu_item text="SET RESTART" id=menu_set_custom \n' +
    "    } \n" +
    "} \n" +
    "script create_debug_options_menu {\n" +
    "    if ((GameModeEquals is_career) or (GameModeEquals is_classic)) {\n" +
    "    } \n" +
    "} \n";

test("YOUR OPTIONS: GAME PROGRESS and VIEW STATS ask Career_Has; the rest of the menu as it was", () => {
    const out = scopeYourOptions(OPTIONS);
    assert.match(out, /if Career_Has item=progress \{\n {8}add_roundbar_menu_item text="GAME PROGRESS"/);
    assert.match(out, /if Career_Has item=stats \{\n {8}if Skater:IsSkaterOnVehicle \{/);
    const menu = out.slice(0, out.indexOf("script create_debug_options_menu"));
    assert.ok(!menu.includes("GameModeEquals is_classic"));
    assert.ok(menu.includes('text="VIEW GAPS"') && menu.includes('text="SET RESTART"'));
    // (another script's career test untouched)
    assert.ok(out.slice(out.indexOf("script create_debug_options_menu")).includes("GameModeEquals is_classic"));
});

test("YOUR OPTIONS: a menu whose career tests aren't the two expected is refused", () => {
    assert.throws(() =>
        scopeYourOptions(
            OPTIONS.replace(
                "if ((GameModeEquals is_career) or (GameModeEquals is_classic)) {\n        if Skater",
                "if Skater",
            ),
        ),
    );
});

test("GAME PROGRESS: a ported career goes to its own screen first; the screen's scripts added", () => {
    const text =
        "script game_progress_menu_create {\n    GetCareerLevelScore get_total \n} \n__register_checksums__ a b\n";
    const out = addCareerProgress(text);
    assert.ok(
        out.startsWith(
            "script game_progress_menu_create {\n    if GameModeEquals is_ported_career {\n        ported_career_progress_menu_create\n        return\n    }\n    GetCareerLevelScore",
        ),
    );
    assert.ok(out.indexOf("script ported_career_progress_menu_create {") < out.indexOf("__register_checksums__"));
    assert.match(out, /id=ported_progress_root/);
    assert.match(out, /script ported_career_progress_menu_exit \{[\s\S]*create_your_options_menu/);
});
