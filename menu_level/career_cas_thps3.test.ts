// NOT ORIGINAL - career_cas_thps3.ts: THPS3's Create-a-Skater translated (round T3CAS2).

import assert from "node:assert/strict";
import { test } from "node:test";
import * as zlib from "node:zlib";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import {
    evalMeshes,
    evalTarget,
    exceptionsScript,
    flagsOf,
    scriptBodies,
    shifted,
    statementParams,
} from "./career_cas_thps3.ts";
import { readPngBgra } from "./ported_career_hud.ts";

const SCRIPTS = scriptBodies(
    [
        "script set_male_skintone_2 {",
        "    SetSkaterHSV h=0 s=0 v=78 ",
        '    ReplaceSkinTexture replace="CS_NH_M_wht_hand.png" with="CS_NH_M_bwn_hand.png" image_dir=<image_dir> ',
        "} ",
        "script AddMaleHead2 {",
        '    ReplaceSkinTexture replace="CS_NN_face_M_A_01.png" with=<texture> image_dir="textures/skater_m" ',
        '    set_male_skintone_2 image_dir="textures/skater_m" ',
        "} ",
        "script replace_boardsdown {",
        '    ReplaceSkinTexture {replace="CS_NH_board.png" with=<texture> image_dir="textures/boards"} ',
        "} ",
        "script apply_mesh_with_skintone {",
        "    VerifyParam param=body_part func=apply_mesh_with_skintone <...> ",
        "    if GotParam light_face {",
        "        ApplyMesh partChecksum=<body_part> mesh=<light_mesh> ",
        "    } else {",
        "        if GotParam tan_face {",
        "            ApplyMesh partChecksum=<body_part> mesh=<tan_mesh> ",
        "        } else {",
        '            script_assert "no face" ',
        "        } ",
        "    } ",
        "} ",
        "script possibly_replace_male_skullcap {",
        "    if GotParam <look_for_param> {",
        "        VerifyParam param=skullcap_texture func=possibly_replace_male_skullcap <...> ",
        "        if GotParam light_face {",
        '            ReplaceSkinTexture replace="cs_nn_face_M_W_01.png" with=<skullcap_texture> image_dir="textures\\\\skater_m" ',
        "        } else {",
        "            if GotParam tan_face {",
        '                ReplaceSkinTexture replace="cs_nn_face_M_A_01.png" with=<skullcap_texture> image_dir="textures\\\\skater_m" ',
        "            } ",
        "        } ",
        "    } ",
        "} ",
        "script replace_male_skullcap {",
        "    ForEachIn male_skullcap_list do=possibly_replace_male_skullcap params=<...> ",
        "} ",
        "script apply_beard {",
        '    apply_mesh_with_skintone {body_part=jaw light_mesh="models/skater_m/Jaw_M_W_Beard.skn" tan_mesh="models/skater_m/Jaw_M_A_Beard.skn" <...>} ',
        "} ",
    ].join("\n"),
);
const scripts = (name: string): readonly string[] | undefined => SCRIPTS.get(name.toLowerCase());

test("statementParams: strings, numbers, <params> and <...>", () => {
    const p = statementParams(
        ' replace="a.png" with=<texture> h=12 image_dir=<missing> <...>',
        new Map<string, string | number>([
            ["texture", "b.png"],
            ["x", 1],
        ]),
    );
    assert.equal(p.get("replace"), "a.png");
    assert.equal(p.get("with"), "b.png");
    assert.equal(p.get("h"), 12);
    assert.equal(p.has("image_dir"), false);
    assert.equal(p.get("x"), 1);
});

test("evalTarget: a head's target - its face texture, then its skin tone's colour and textures", () => {
    const r = evalTarget(scripts, "AddMaleHead2", new Map([["texture", "face2.png"]]));
    assert.deepEqual(r.swaps, [
        { replace: "CS_NN_face_M_A_01.png", with: "textures/skater_m/face2.png" },
        { replace: "CS_NH_M_wht_hand.png", with: "textures/skater_m/CS_NH_M_bwn_hand.png" },
    ]);
    assert.deepEqual(r.hsv, { h: 0, s: 0, v: 78 });
    assert.deepEqual(r.dynamic, []);
    assert.deepEqual(evalTarget(scripts, "replace_boardsdown", new Map([["texture", "deck.png"]])).swaps, [
        { replace: "CS_NH_board.png", with: "textures/boards/deck.png" },
    ]);
    assert.deepEqual(evalTarget(scripts, "not_there", new Map()).dynamic, ["not_there"]);
});

test("evalTarget: ForEachIn over a list - a hair's skullcap by the head's skin and face flags (round T3CAS3)", () => {
    const lists = (name: string) =>
        name === "male_skullcap_list"
            ? [
                  new Map<string, string | number | boolean>([
                      ["look_for_param", "light_skin_1"],
                      ["skullcap_texture", "cs_nn_face_M_W_H01.png"],
                  ]),
                  new Map<string, string | number | boolean>([
                      ["look_for_param", "tan_skin_2"],
                      ["skullcap_texture", "cs_nn_face_M_A_H02.png"],
                  ]),
              ]
            : undefined;
    const head = (...flags: string[]) => new Map<string, string | number | boolean>(flags.map((f) => [f, true]));
    assert.deepEqual(evalTarget(scripts, "replace_male_skullcap", head("tan_skin_2", "tan_face"), lists).swaps, [
        { replace: "cs_nn_face_M_A_01.png", with: "textures\\skater_m/cs_nn_face_M_A_H02.png" },
    ]);
    assert.deepEqual(evalTarget(scripts, "replace_male_skullcap", head("light_skin_1", "light_face"), lists).swaps, [
        { replace: "cs_nn_face_M_W_01.png", with: "textures\\skater_m/cs_nn_face_M_W_H01.png" },
    ]);
    // no head with a listed skin: nothing; no lists: the ForEachIn is noted as not run
    assert.deepEqual(evalTarget(scripts, "replace_male_skullcap", head("dark_face"), lists).swaps, []);
    assert.equal(evalTarget(scripts, "replace_male_skullcap", head("light_skin_1")).dynamic.length, 1);
});

test("evalMeshes: a meshscript's mesh for each face", () => {
    assert.deepEqual(evalMeshes(scripts, "apply_beard", new Map([["light_face", true]])), [
        "models/skater_m/Jaw_M_W_Beard.skn",
    ]);
    assert.deepEqual(evalMeshes(scripts, "apply_beard", new Map([["tan_face", true]])), [
        "models/skater_m/Jaw_M_A_Beard.skn",
    ]);
    assert.deepEqual(evalMeshes(scripts, "apply_beard", new Map([["dark_face", true]])), []);
});

test("flagsOf: bare flags and the flags structure's", () => {
    const s = new qb.Struct([
        [null, new qb.Name(qb.checksum("hidden"))],
        [new qb.Name(qb.checksum("flags")), new qb.Struct([[null, new qb.Name(qb.checksum("no_hair"))]])],
    ]);
    assert.deepEqual(flagsOf(s), [qb.checksum("hidden"), qb.checksum("no_hair")]);
});

test("exceptionsScript: every condition tested first, then the parts disqualified", () => {
    const n = (s: string): qb.Name => new qb.Name(qb.checksum(s));
    const names = new Map(["hair", "head", "flag", "is_pro_head", "glasses"].map((s) => [qb.checksum(s), s]));
    const table = [
        new qb.Struct([
            [n("condition"), new qb.Struct([[n("flag"), n("is_pro_head")]])],
            [
                n("disqualify"),
                [
                    new qb.Struct([[null, n("hair")]]),
                    new qb.Struct([
                        [null, n("glasses")],
                        [null, "i-Patch"],
                    ]),
                ],
            ],
        ]),
    ];
    const made = exceptionsScript(
        table,
        [
            ["head", "t_m_head"],
            ["hair", "t_m_hair"],
            ["glasses", "t_m_glasses"],
        ],
        names,
        "t_body",
        "t_m_head",
    );
    assert.equal(made.conditions, 1);
    const text = made.text;
    assert.ok(text.indexOf("PartGotFlag part=t_m_head flag=is_pro_head") < text.indexOf("ClearPart part=t_m_hair"));
    assert.match(text, /ChecksumEquals a=<desc_id> b=`i-Patch`/);
});

test("shifted: THPS3's bone b is the rig's b + 1", () => {
    const r = shifted({
        targetOf: [9, 1, 2],
        measuredFrom: [0, 1, 2],
        bind: { p: [], q: [] },
        q: { p: [], q: [] },
        rest: { p: [], q: [] },
        turn: [],
    } as never);
    assert.deepEqual(r.targetOf, [1, 2]);
    assert.deepEqual(r.measuredFrom, [1, 2]);
});

// a PNG of the given header fields and raw (filtered) rows
function png(
    width: number,
    height: number,
    depth: number,
    colour: number,
    interlace: number,
    rows: Buffer,
    plte?: Buffer,
): Buffer {
    const chunk = (type: string, body: Buffer): Buffer => {
        const head = Buffer.alloc(8);
        head.writeUInt32BE(body.length, 0);
        head.write(type, 4, "latin1");
        return Buffer.concat([head, body, Buffer.alloc(4)]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = depth;
    ihdr[9] = colour;
    ihdr[12] = interlace;
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk("IHDR", ihdr),
        ...(plte ? [chunk("PLTE", plte)] : []),
        chunk("IDAT", zlib.deflateSync(rows)),
        chunk("IEND", Buffer.alloc(0)),
    ]);
}

test("readPngBgra: a 4-bit paletted PNG (THPS3's CAS textures)", () => {
    // 3 x 1: indices 1, 2, 0 -> bytes 0x12 0x00 (filter 0)
    const p = readPngBgra(
        png(3, 1, 4, 3, 0, Buffer.from([0, 0x12, 0x00]), Buffer.from([0, 0, 0, 255, 0, 0, 0, 255, 0])),
    );
    assert.deepEqual([...p.bgra], [0, 0, 255, 255, 0, 255, 0, 255, 0, 0, 0, 255]);
});

test("readPngBgra: an interlaced (Adam7) 8-bit greyscale PNG", () => {
    // 2 x 2: pass 1 (0, 0), pass 6 (1, 0), pass 7 row 1 (0, 1) (1, 1) - each row a filter byte and its samples
    const rows = Buffer.from([0, 10, 0, 20, 0, 30, 40]);
    const p = readPngBgra(png(2, 2, 8, 0, 1, rows));
    assert.deepEqual(
        [...p.bgra].filter((_, i) => i % 4 === 0),
        [10, 20, 30, 40],
    );
});
