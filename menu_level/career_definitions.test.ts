// NOT ORIGINAL - (round SRCDEFS) career_definitions.ts's pieces on made-up data (no game data).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { _test, bodiesOf, globalsGlobal, layerGlobal, sourceName } from "./career_definitions.ts";

test("the career's source layer names", () => {
    assert.equal(layerGlobal("thps4"), "thps4_source_layer");
    assert.equal(globalsGlobal("thug1"), "thug1_source_globals");
    assert.equal(sourceName("thps4", "TurnOnSpecialItem"), "thps4_src_TurnOnSpecialItem");
});

test("a special item set the trick set made already isn't made again", () => {
    const made = "script anims_SprayCan {\n    a\n}\nscript load_thps4_special_items {\n    anims_SprayCan\n}\n";
    const items = {
        load: "load_thps4_src_special_items",
        ns: "script anims_SprayCan {\n    a\n}\nscript anims_Flag {\n    b\n}\nscript load_thps4_src_special_items {\n    anims_SprayCan\n    anims_Flag\n}\n",
        items: [],
        unconverted: [],
        port: undefined as never,
    };
    assert.equal(
        _test.withoutMade(items, made),
        "script anims_Flag {\n    b\n}\nscript load_thps4_src_special_items {\n    anims_SprayCan\n    anims_Flag\n}\n",
    );
});

test("translated scripts read back as bodies by their names", () => {
    // (`script <name> <call> endscript`: 0x23, the name, a newline 0x01, the call, 0x01, 0x24)
    const name = (s: string): Buffer =>
        Buffer.concat([Buffer.from([0x16]), Buffer.from(Uint32Array.of(checksum(s)).buffer)]);
    const code = Buffer.concat([
        Buffer.from([0x23]),
        name("a"),
        Buffer.from([0x01]),
        name("b"),
        Buffer.from([0x01, 0x24]),
    ]);
    const bodies = bodiesOf(new Map([[checksum("a"), code]]));
    assert.deepEqual(
        bodies
            .get(checksum("a"))
            ?.filter((t) => t.t === 0x16)
            .map((t) => t.p.readUInt32LE(0)),
        [checksum("b")],
    );
});
