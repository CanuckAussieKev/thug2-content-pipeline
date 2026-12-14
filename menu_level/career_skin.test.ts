// NOT ORIGINAL - tests of career_skin.ts: the career entry's skin parts (fonts and menu sounds) as the engine's style
// reads them.

import * as assert from "node:assert/strict";
import { test } from "node:test";
import { type CareerSkin, skinEntry } from "./career_skin.ts";

const sound = (file: string, vol: number) => ({ file, vol, pitch: 100, load_vol: 100, load_pitch: 100, source: "" });

test("skinEntry: the fonts and the sounds of the roles the source game has, in role order", () => {
    const skin: CareerSkin = {
        game: "thps4",
        fonts: { display: "thps4_font_testtitle", body: "thps4_font_small" },
        fontScales: { display: 1.4, body: 1 },
        screenLines: 448,
        fontFiles: new Map(),
        sounds: { back: sound("thps4\\menu\\thps4_menuback", 100), up: sound("thps4\\menu\\thps4_menuup", 37.5) },
        soundFiles: new Map(),
        report: [],
    };
    assert.equal(
        skinEntry(skin),
        String.raw` skin_fonts={display="fonts\\thps4_font_testtitle.fnt.xbx" body="fonts\\thps4_font_small.fnt.xbx"` +
            " display_scale=1.4 body_scale=1 screen_lines=448}" +
            String.raw` menu_sounds={up={file="thps4\\menu\\thps4_menuup" vol=37.5 pitch=100 load_vol=100 load_pitch=100}` +
            String.raw` back={file="thps4\\menu\\thps4_menuback" vol=100 pitch=100 load_vol=100 load_pitch=100}}`,
    );
});

test("skinEntry: nothing for a skin without fonts or sounds", () => {
    const skin: CareerSkin = {
        game: "x",
        fonts: {},
        fontScales: {},
        fontFiles: new Map(),
        sounds: {},
        soundFiles: new Map(),
        report: [],
    };
    assert.equal(skinEntry(skin), "");
});
