// NOT ORIGINAL - (round CAREERSPRITES) career_pictures.ts: how a picture a career's script names is classified, and - on a
// game with converted careers (THUG2_CAREER_GAME, else the user's C:\Games\THUG2, read only) - the gate: no picture the
// source game has is left out of its career's folder (it would resolve to THUG2's picture of the name, or to none).

import assert from "node:assert/strict";
import { test } from "node:test";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { type PictureFile, pictureRows, type Reached } from "./career_pictures.ts";
import { convertedCareers } from "./career_resolution.ts";

const file = (name: string): PictureFile => ({ name, file: `${name}.img` });

test("pictureRows: THUG2's only / the source's own / both differing / the source's left out of the folder", () => {
    const named = (name: string): [number, Reached["pictures"] extends Map<number, infer V> ? V : never] => [
        qb.checksum(name),
        { name, keys: new Set(["texture"]), callers: new Set(["a"]), origins: new Set(["source"]) },
    ];
    const reached: Reached = {
        pictures: new Map([named("level_swatch"), named("goal_right"), named("dialog_frame"), named("go_done")]),
        scripts: 0,
        globals: 0,
    };
    const thug2 = new Map([
        ...["level_swatch", "goal_right", "dialog_frame", "go_done"].map((n) => [qb.checksum(n), file(n)] as const),
    ]);
    const source = new Map(["goal_right", "dialog_frame", "go_done"].map((n) => [qb.checksum(n), file(n)] as const));
    const folder = new Set(["goal_right", "dialog_frame"].map((n) => qb.checksum(n)));
    const rows = pictureRows(reached, { thug2, source }, folder, (a) => a.startsWith("goal_right"));
    const kinds = Object.fromEntries(rows.map((r) => [r.name, r.kind]));
    assert.deepEqual(kinds, {
        dialog_frame: "both (differing)",
        go_done: "source has it, the career's folder doesn't",
        goal_right: "source's own",
        level_swatch: "THUG2's only",
    });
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

test("every picture the source game has that a career's scripts name is in the career's folder", { skip }, async () => {
    const { main } = await import("./career_pictures.ts");
    assert.equal(main(["--game", GAME, "--check"]), 0);
});
