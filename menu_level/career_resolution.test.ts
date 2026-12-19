// NOT ORIGINAL - (round LUGE) career_resolution.ts's rule on made-up definitions (no game data).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { type CareerCode, emptyDefinitions, thug2Resolved } from "./career_resolution.ts";

const n = (s: string): Tok => new Tok(0x16, Buffer.from(Uint32Array.of(checksum(s)).buffer), 0);

test("a name the career doesn't define resolves to THUG2's; its own, its layer's and the source-only ones don't count", () => {
    const source = emptyDefinitions();
    const thug2 = emptyDefinitions();
    for (const [name, shape] of [
        ["GetSkaterState", "a"],
        ["Vehicle_Start", "b"],
        ["create_panel_message", "c"],
        ["WaitAnimFinished", "same"],
        ["SourceOnly", "x"],
    ] as const) {
        source.scripts.set(checksum(name), shape);
        source.names.set(checksum(name), name);
        source.files.set(checksum(name), "file.qb");
    }
    for (const [name, shape] of [
        ["GetSkaterState", "a2"],
        ["Vehicle_Start", "b2"],
        ["create_panel_message", "c2"],
        ["WaitAnimFinished", "same"],
    ] as const)
        thug2.scripts.set(checksum(name), shape);
    source.globals.set(checksum("spraycan_details"), "{THPS4}");
    thug2.globals.set(checksum("spraycan_details"), "{THUG2}");
    source.names.set(checksum("spraycan_details"), "spraycan_details");
    const code: CareerCode = {
        bodies: new Map([
            [
                "lon_career.qb",
                new Map([
                    [
                        checksum("caller"),
                        [
                            n("GetSkaterState"),
                            n("Vehicle_Start"),
                            n("create_panel_message"),
                            n("WaitAnimFinished"),
                            n("SourceOnly"),
                            n("spraycan_details"),
                        ],
                    ],
                ]),
            ],
        ]),
        // (GetSkaterState: installed by the career's skater layer)
        scripts: new Set([checksum("caller"), checksum("GetSkaterState")]),
        globals: new Set(),
        names: new Map([[checksum("caller"), "caller"]]),
    };
    const rows = thug2Resolved(code, source, thug2, new Map([["create_panel_message", "a reason"]]));
    assert.deepEqual(
        rows.map((r) => [r.name, r.kind, r.alike, r.host]),
        [
            ["spraycan_details", "global", false, null],
            ["create_panel_message", "script", false, "a reason"],
            ["Vehicle_Start", "script", false, null],
            ["WaitAnimFinished", "script", true, null],
        ],
    );
    assert.deepEqual(rows[2]!.callers, ["lon_career.qb:caller"]);
});
