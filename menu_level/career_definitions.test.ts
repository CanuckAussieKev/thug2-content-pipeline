// NOT ORIGINAL - (round SRCDEFS) career_definitions.ts's pieces on made-up data (no game data).

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { nameTok, Source, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import {
    _test,
    bodiesOf,
    globalsGlobal,
    layerGlobal,
    levelLoadRenames,
    renameNames,
    sourceName,
} from "./career_definitions.ts";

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

test("(round T1SHOPAI) a source level's load script is the ported level's in the brought scripts", () => {
    const staging = fs.mkdtempSync(path.join(os.tmpdir(), "loads-"));
    try {
        fs.writeFileSync(
            path.join(staging, "levels.json"),
            JSON.stringify({
                levels: [
                    { folder: "CAS_BEDROOM", level: "thug1_cas_bedroom" },
                    { folder: "NJ", level: "nj" },
                ],
            }),
        );
        const names = new Map<number, string>();
        const globals = new Map<number, QbValue>();
        const level = (key: string, folder: string, load: string): void => {
            names.set(checksum(load), load);
            globals.set(
                checksum(key),
                new Struct([
                    [new Name(checksum("level")), folder],
                    [new Name(checksum("load_script")), new Name(checksum(load))],
                ]),
            );
        };
        level("level_cas", "CAS_BEDROOM", "load_cas");
        level("level_nj", "NJ", "load_nj"); // (the same name: not listed)
        level("level_skateshop", "Skateshop", "load_skateshop"); // (not ported: not listed)
        assert.deepEqual(levelLoadRenames(globals, names, staging), { load_cas: "Load_thug1_cas_bedroom" });
    } finally {
        fs.rmSync(staging, { recursive: true, force: true });
    }
});

test("(round T1SHOPAI) renameNames renames every mention of a name in a source's scripts, a condition's too, not a key", () => {
    const source = new Source(Buffer.from([0]), "x");
    const eq = new Tok(0x07, Buffer.alloc(0), 2);
    source.scripts.set(checksum("s"), [nameTok(checksum("LevelIs"), 0), nameTok(checksum("load_cas"), 1)]);
    source.scripts.set(checksum("t"), [nameTok(checksum("load_cas"), 0), eq, nameTok(checksum("load_cas"), 3)]);
    renameNames(source, new Map([[checksum("load_cas"), checksum("Load_bed")]]));
    assert.deepEqual(
        source.scripts.get(checksum("s"))!.map((t) => t.name()),
        [checksum("LevelIs"), checksum("Load_bed")],
    );
    assert.deepEqual(
        source.scripts.get(checksum("t"))!.map((t) => (t.t === 0x16 ? t.name() : null)),
        [checksum("load_cas"), null, checksum("Load_bed")],
    );
});
