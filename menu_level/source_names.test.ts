import assert from "node:assert/strict";
import { test } from "node:test";

import { addSourceNames } from "./source_names.ts";

const LEVELS = `Level_LA = {
    structure_name=Level_LA
    load_script=Load_LA
}
Level_practice = {
    structure_name=Level_practice
    load_script=Load_practice
    qb="a.qb"
}
Level_alc = {
    structure_name=Level_alc
    load_script=Load_alc
}
Level_thps3_la = {
    structure_name=Level_thps3_la
    load_script=Load_thps3_la
}
`;

test("a renamed level says its source game's name; one that kept it, or whose name is a THUG2 level's, doesn't", () => {
    const text = addSourceNames(LEVELS, [
        { load: "Load_practice", folder: "SkateShop" },
        { load: "Load_alc", folder: "Alc" },
        { load: "Load_thps3_la", folder: "LA" },
    ]);
    assert.equal(
        text,
        LEVELS.replace(
            "load_script=Load_practice",
            "load_script=Load_practice\n    source_load_script=Load_SkateShop ",
        ),
    );
});
