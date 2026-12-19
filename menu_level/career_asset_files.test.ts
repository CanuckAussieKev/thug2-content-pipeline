// NOT ORIGINAL - (round T1BEGIN) career_asset_files.ts: the file a string names, and on a game with converted careers
// (THUG2_CAREER_GAME, else the user's C:\Games\THUG2, read only) that every file a career's installed globals name is
// there - but one its own converted set names that its source game lacks too (career_cas.ts converts each texture its
// game's part lists name into textures/<id>_cas/ and reports the ones its game hasn't: THPS4's part lists name a few
// Neversoft heads under other names than its files'), which the engine's texture swap leaves as it was.

import assert from "node:assert/strict";
import { test } from "node:test";
import { auditFiles, namedFile } from "./career_asset_files.ts";
import { convertedCareers } from "./career_resolution.ts";

test("namedFile: a texture's and a model's file as the game holds them; other strings name none", () => {
    assert.equal(namedFile("textures/boards/PR_AL_deck01"), "textures/boards/pr_al_deck01.img.xbx");
    assert.equal(
        namedFile("textures\\skater_male\\CAS_TZ_Backpack02a.png"),
        "textures/skater_male/cas_tz_backpack02a.img.xbx",
    );
    assert.equal(namedFile("models/skater_male/shirt_tshirt.skin"), "models/skater_male/shirt_tshirt.skin.xbx");
    assert.equal(namedFile("CS_NSN_TShirt01.png"), null); // (a texture inside the model: no file)
    assert.equal(namedFile("models/skater_male"), null);
    assert.equal(namedFile("Hawk"), null);
});

const GAME = process.env["THUG2_CAREER_GAME"] ?? "C:\\Games\\THUG2";
const careers = (() => {
    try {
        return convertedCareers(GAME);
    } catch {
        return [];
    }
})();
const skip = careers.length === 0 && `needs a game with converted careers (${GAME} or THUG2_CAREER_GAME)`;

test("every file a ported career's installed globals name is in the game", { skip }, () => {
    const report = auditFiles(GAME);
    const missing = Object.entries(report).flatMap(([id, r]) =>
        r.missing
            .filter((m) => !m.file.startsWith(`textures/${id}_cas/`))
            .map((m) => `${id} ${m.set} ${m.global}: ${m.value}`),
    );
    assert.deepEqual(missing, []);
});
