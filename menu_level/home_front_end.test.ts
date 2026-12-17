// NOT ORIGINAL - unit tests of home_front_end.ts (THUG2's front end at home in THPS4's skate shop).

import * as assert from "node:assert/strict";
import { test } from "node:test";
import { addHomeFrontEnd, addHomeLoadingScreens, HOME_CLIPS, HOME_LAYER, HOME_LEVEL_ANIMS } from "./home_front_end.ts";

const LEVELS = `level_Mainmenu = {
    structure_name=level_Mainmenu
    load_script=Load_MainMenu
    loading_screen="loadscrn_generic"
    level_name="mainmenu"
    pre="mainmenu_scripts.pre"
    scnpre="mainmenuscn.pre"
    level="mainmenu"
    qb="levels\\\\mainmenu\\\\mainmenu.qb"
    colpre="mainmenucol.pre"
    level_qb="levels\\\\mainmenu\\\\mainmenu_scripts.qb"
    more_level_qbs=[
        "levels\\\\mainmenu\\\\mainmenu_cas.qb"
    ]
    startup_script=mainmenu_startup
    frontend_level=1
    ambient_red=66
    heading_0=-90.0
}
Level_practice = {
    structure_name=Level_practice
    load_script=Load_practice
    level_name="thps4_skateshop"
    source_load_script=Load_SkateShop
    level="thps4_skateshop"
    sky="thps4_skateshop_sky"
    setup_script=thps4_skateshop_ported_setup
    qb="levels\\\\thps4_skateshop\\\\thps4_skateshop.qb"
    ambient_red=70
    heading_0=-220
}
__register_checksums__ a b
`;

const menuOf = (text: string): string => /level_Mainmenu = \{[\s\S]*?\n\}/.exec(text)![0];

test("level_Mainmenu moves into the shop level and keeps what makes it THUG2's front end", () => {
    const { text, lines } = addHomeFrontEnd(LEVELS);
    const menu = menuOf(text);
    for (const kept of [
        "load_script=Load_MainMenu",
        'pre="mainmenu_scripts.pre"',
        "level_qb=",
        "mainmenu_cas.qb",
        "startup_script=mainmenu_startup",
        "frontend_level=1",
    ])
        assert.ok(menu.includes(kept), kept);
    for (const gone of ["scnpre=", "colpre=", 'level="mainmenu"', "heading_0=-90.0", "ambient_red=66"])
        assert.ok(!menu.includes(gone), gone);
    for (const taken of [
        'level="thps4_skateshop"',
        'sky="thps4_skateshop_sky"',
        "thps4_skateshop.qb",
        "heading_0=-220",
        "source_load_script=Load_SkateShop", // (round SHOPNAME: the shop's scripts ask for it by THPS4's name)
    ])
        assert.ok(menu.includes(taken), taken);
    assert.match(menu, /setup_script=home_front_end_setup/);
    assert.match(menu, new RegExp(`front_end_layer=${HOME_LAYER}`));
    assert.match(menu, /node_names=\{trg_playerrestart=TRG_SS_Appearance SS_player_restart=TRG_SS_Appearance\}/);
    assert.match(menu, /front_end_backdrop=1/);
    // (round FEHOME3) its first view: the main-menu camera's clip
    assert.match(menu, /first_view="levels\\\\thps4_skateshop\\\\SS_MenuCam\.ska"/);
    // the layer's scripts before the checksums, the shop's own setup run first, every THUG2 clip name loaded
    const scripts = text.slice(text.indexOf(`${HOME_LAYER} = {`), text.indexOf("__register_checksums__"));
    assert.match(scripts, /script home_front_end_setup \{\n {4}thps4_skateshop_ported_setup \n/);
    for (const name of Object.keys(HOME_CLIPS)) assert.match(scripts, new RegExp(`desc=${name} \\n`));
    // (round FEHOME2) THUG2's main-menu level's animation sets loaded too
    for (const name of HOME_LEVEL_ANIMS) assert.match(scripts, new RegExp(`\\n {4}${name} \\n`));
    assert.match(scripts, /PlaySkaterCamAnim skater=0 name=SS_MenuCam play_hold/);
    assert.match(scripts, /b=head \{\n {12}clip = SS_Appearance_Face/);
    assert.equal(lines.length, 1);
    // the shop's own structure unchanged
    assert.match(text, /load_script=Load_practice *\n {4}level_name="thps4_skateshop"/);
});

test("no converted shop: Levels.qb unchanged", () => {
    const without = LEVELS.replace(/Level_practice = \{[\s\S]*?\n\} *\n/, "");
    const { text, lines } = addHomeFrontEnd(without);
    assert.equal(text, without);
    assert.match(lines[0]!, /not made/);
});

test("the first load shows no picture", () => {
    const src = `script startup_loading_screen {
    if IsXbox {
        Displayloadingscreen "loadscrn"
    }
}
script load_level_handle_loading_screen {
    if IsTrue parked_loading_screen_in_use {
        return
    }
}
`;
    const { text } = addHomeLoadingScreens(src);
    // (round FEHOME3) the start-up's picture: the frame kept - the first view comes up over it
    assert.match(text, /script startup_loading_screen \{\n {4}if IsXbox \{\n {8}Displayloadingscreen freeze \n/);
    assert.ok(!text.includes('"loadscrn"'));
    assert.match(
        text,
        /script load_level_handle_loading_screen \{\n {4}if GotParam front_end_backdrop \{\n {8}if \(ANY_LEVEL_LOADED_YET = 0\) \{\n {12}Displayloadingscreen blank \n[\s\S]*\n {4}if IsTrue parked_loading_screen_in_use/,
    );
    // (round FEHOME2, D-130) its later loads: the frame kept, the park editor's parked screen first as before
    assert.match(
        text,
        /change ANY_LEVEL_LOADED_YET=1 \n {12}return \n {8}\} \n {8}if IsTrue parked_loading_screen_in_use \{ \n {12}parked_loading_screen_clear \n {12}return \n {8}\} \n {8}Displayloadingscreen freeze \n {8}return \n {4}\} \n/,
    );
    assert.deepEqual(addHomeLoadingScreens("nothing").text, "nothing");
});
