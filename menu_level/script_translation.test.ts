// NOT ORIGINAL - (round TPCALLEES 3) script_translation.ts: an overlay's script files through core's QB -> TypeScript
// translator - one it reads passes, one it can't is listed with the translator's message; a career's source scripts
// (careers\<career>.json source_scripts) are not the overlay's scripts and aren't read.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { untranslatedScripts } from "./script_translation.ts";

const name = (n: string): number[] => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(checksum(n));
    return [0x16, ...b];
};
const line = (...tokens: number[]) => [...tokens, 0x01];
const script = (n: string, body: number[]): number[] => [...line(0x23, ...name(n)), ...body, ...line(0x24)];

// begin / if OnRail / a / repeat / endif / b, the if's false jump to its endif past the repeat (THAW's EL_Spring);
// `outer`: all of it inside another loop, which core's reader refuses (that outer repeat would take the loop's frame
// the jump leaves on the loop stack for its own).
function loopExit(outer: boolean): Buffer {
    const body = [
        ...(outer ? line(0x20) : []),
        ...line(0x20),
        0x47,
        0,
        0,
        ...line(...name("OnRail")),
        ...line(...name("a")),
        ...line(0x21),
        ...line(0x28),
        ...line(...name("b")),
        ...(outer ? line(0x21) : []),
    ];
    const bytes = Buffer.from([0x01, ...script("t", body), 0x00]);
    const field = bytes.indexOf(0x47) + 1;
    bytes.writeUInt16LE(bytes.indexOf(Buffer.from([0x01, 0x28, 0x01])) + 1 - field, field);
    return bytes;
}

test("the overlay's script files that don't translate are listed, with the translator's message", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "script-translation-"));
    try {
        const overlay = path.join(root, "thug2-decomp-data");
        const write = (rel: string, data: Buffer | string) => {
            fs.mkdirSync(path.dirname(path.join(overlay, rel)), { recursive: true });
            fs.writeFileSync(path.join(overlay, rel), data);
        };
        write("levels/z_el/z_el.qb", loopExit(false));
        write("levels/z_bad/z_bad.qb", loopExit(true));
        // (a career's source scripts: raw source-game files, not the overlay's - not read)
        write("careers/thps9.json", JSON.stringify({ source_scripts: { scripts: "thps9_source" } }));
        write("careers/thps9_source/x.qb", loopExit(true));
        const found = untranslatedScripts(overlay);
        assert.deepEqual(
            found.map((u) => u.file),
            ["levels/z_bad/z_bad.qb"],
        );
        assert.match(found[0]!.fault, /expected endif/);
        // (kept results: each file asked once, by its path)
        const asked: string[] = [];
        untranslatedScripts(overlay, (_full, rel, find) => {
            asked.push(rel);
            return find();
        });
        assert.deepEqual(asked, ["levels/z_bad/z_bad.qb", "levels/z_el/z_el.qb"]);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});
