// NOT ORIGINAL - (round SRCDEFS) career_resolution.ts --check on a game with converted careers: every name a ported
// career's code reaches that its source game defines is the source's own (career_definitions.ts installs it), alike, or
// a host entry (career_resolution_hosts.json) - and no engine value a host keeps THUG2's means something else.
// The game: THUG2_CAREER_GAME, else the user's C:\Games\THUG2 (read only); skipped where no career is converted.

import assert from "node:assert/strict";
import { test } from "node:test";
import { auditGame, convertedCareers } from "./career_resolution.ts";

const GAME = process.env["THUG2_CAREER_GAME"] ?? "C:\\Games\\THUG2";
const careers = (() => {
    try {
        return convertedCareers(GAME);
    } catch {
        return [];
    }
})();
const skip = careers.length === 0 && `needs a game with converted careers (${GAME} or THUG2_CAREER_GAME)`;

test("every name a ported career reaches is its source game's own definition, alike or a host entry", { skip }, () => {
    const report = auditGame(GAME);
    const left = Object.entries(report).flatMap(([id, r]) =>
        r.rows.filter((x) => !x.alike && x.host === null).map((x) => `${id} ${x.kind} ${x.name}`),
    );
    assert.deepEqual(left, []);
    assert.deepEqual(
        Object.entries(report).flatMap(([id, r]) => r.problems.map((p) => `${id} ${p}`)),
        [],
    );
});
