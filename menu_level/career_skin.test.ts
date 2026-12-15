// NOT ORIGINAL - tests of career_skin.ts: the career entry's skin parts (fonts and menu sounds) as the engine's style
// reads them.

import * as assert from "node:assert/strict";
import { test } from "node:test";
import { type CareerSkin, levelSelectPanelEntry, type SkinText, skinEntry } from "./career_skin.ts";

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
        pictureFiles: new Map(),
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
        pictureFiles: new Map(),
        report: [],
    };
    assert.equal(skinEntry(skin), "");
});

test("levelSelectPanelEntry: the panel's texts, medals and pips as the entry's level_models takes them", () => {
    const text: SkinText = {
        font: "fonts\\thps3_font_small.fnt.xbx",
        scale: 1,
        rgba: [120, 190, 210, 70],
        shadow: [0.05, 0.05],
    };
    const skin: CareerSkin = {
        game: "THPS3",
        fonts: {},
        fontScales: {},
        fontFiles: new Map(),
        sounds: {},
        soundFiles: new Map(),
        pictureFiles: new Map(),
        report: [],
        levelSelectPanel: {
            heading: { ...text, font: "fonts\\thps3_font_title.fnt.xbx", scale: 0.85 },
            line: text,
            medals: [{ picture: "PanelSprites\\thps3_medal_1", rgba: [234, 190, 92, 115] }],
            pip: "PanelSprites\\thps3_pip",
            pipSpacing: 5,
            pipLit: [135, 65, 15, 150],
            pipUnlit: [75, 79, 95, 35],
        },
    };
    assert.equal(
        levelSelectPanelEntry(skin),
        String.raw` panel={heading={font="fonts\\thps3_font_title.fnt.xbx" scale=0.85 rgba=[120 190 210 70] shadow=[0.05 0.05]}` +
            String.raw` line={font="fonts\\thps3_font_small.fnt.xbx" scale=1 rgba=[120 190 210 70] shadow=[0.05 0.05]}` +
            String.raw` medals=[{picture="PanelSprites\\thps3_medal_1" rgba=[234 190 92 115]}] pip="PanelSprites\\thps3_pip" pip_spacing=5` +
            " pip_lit=[135 65 15 150] pip_unlit=[75 79 95 35]}",
    );
    assert.equal(levelSelectPanelEntry(undefined), "");
});
