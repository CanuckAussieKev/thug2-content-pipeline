// NOT ORIGINAL - tests of nohide.ts (no game data): a level's files in a made-up Data\pre archive, the overlay's copy
// preferred, the rule applied and written into the overlay with the archive's spelling of the names.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import * as proximHide from "thug2-level-converter-core/level_port/proxim_hide.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { encodeValue, scriptSpans } from "thug2-level-converter-core/level_port/qb_write.ts";
import { levelFiles } from "./nohide.ts";
import { Archives } from "./sources.ts";

const c = qb.checksum;
const n = (t: string): Name => new Name(c(t));
const u32 = (v: number): number[] => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(v >>> 0);
    return [...b];
};
const word = (t: string): number[] => [0x16, ...u32(c(t))];
const nameTable = (...texts: string[]): Buffer =>
    Buffer.concat(texts.map((t) => Buffer.from([0x2b, ...u32(c(t)), ...Buffer.from(`${t}\0`, "latin1")])));
const on = (command: string, target: string): number[] => [
    ...word(command),
    ...word("name"),
    0x07,
    ...word(target),
    0x01,
];
const script = (name: string, body: number[]): Buffer => Buffer.from([0x01, 0x23, ...word(name), 0x01, ...body, 0x24]);
const node = (name: string, ...entries: [string, QbValue][]): Struct =>
    new Struct([[n("Name"), n(name)], ...entries.map(([k, v]): [Name, QbValue] => [n(k), v])]);

// LV: a room shown inside the proximity box, hidden outside; the fog switched at the door.
function files(): { nodes: Buffer; scripts: Buffer } {
    const array: QbValue[] = [
        node("Room01", ["Class", n("LevelGeometry")]),
        node("TRG_Room", ["Class", n("ProximNode")], ["TriggerScript", n("TRG_RoomScript")]),
    ];
    const nodes = Buffer.concat([
        Buffer.from([0x01, ...word("LV_NodeArray"), 0x07]),
        encodeValue(array),
        Buffer.from([0x01]),
        nameTable("LV_NodeArray", "Room01", "TRG_Room", "LevelGeometry", "ProximNode"),
        Buffer.from([0x00]),
    ]);
    const scripts = Buffer.concat([
        script("TRG_RoomScript", [
            0x47,
            0,
            0,
            ...word("Inside"),
            0x01,
            ...word("SetFogOff"),
            0x01,
            ...on("Visible", "Room01"),
            0x48,
            0,
            0,
            0x01,
            ...word("SetFogOn"),
            0x01,
            ...on("Invisible", "Room01"),
            0x28,
            0x01,
        ]),
        Buffer.from([0x01]),
        nameTable("TRG_RoomScript"),
        Buffer.from([0x00]),
    ]);
    return { nodes, scripts };
}

test("the level's files from the archive, the overlay's copy first; the rule writes Visible in place", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nohide-"));
    try {
        const pre = path.join(dir, "pre");
        fs.mkdirSync(pre);
        const f = files();
        const archive: prx.Archive = {
            version: 0xabcd0002,
            entries: [
                prx.makeEntry("levels\\LV\\LV.qb", f.nodes),
                prx.makeEntry("levels\\LV\\LV_scripts.qb", f.scripts),
                prx.makeEntry("models\\veh\\veh_x\\veh_x.qb", Buffer.from([0x00])),
            ],
        };
        fs.writeFileSync(path.join(pre, "LV_scripts.prx"), prx.writeArchive(archive));
        const game = new Archives(pre);
        // (a model's scripts aren't the level's)
        assert.deepEqual(
            levelFiles(game, "LV", null).map((x) => x.name),
            ["levels\\LV\\LV.qb", "levels\\LV\\LV_scripts.qb"],
        );
        const overlay = path.join(dir, "overlay");
        fs.mkdirSync(path.join(overlay, "levels", "LV"), { recursive: true });
        const mine = Buffer.concat([f.scripts.subarray(0, f.scripts.length - 1), nameTable("Mine"), Buffer.from([0])]);
        fs.writeFileSync(path.join(overlay, "levels", "LV", "LV_scripts.qb"), mine);
        const read = levelFiles(game, "LV", overlay);
        assert.ok(read[1]!.data.equals(mine));
        const r = proximHide.noHide(read, "nohide_LV");
        assert.deepEqual([...r.changed], [1]);
        const [a, b] = scriptSpans(r.files[1]!).get(c("TRG_RoomScript"))!;
        const body = r.files[1]!.subarray(a, b);
        assert.ok(!body.includes(Buffer.from(word("Invisible"))));
        assert.ok(body.includes(Buffer.from(word("SetFogOn"))));
        assert.equal(r.audit.hiding, 1);
        assert.equal(r.audit.kept, 0);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});
