import * as assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, Struct, Vector } from "thug2-level-converter-core/level_port/qb.ts";
import type { Face } from "thug2-level-converter-core/level_port/thug2_col.ts";
import { applyInsertions } from "../retail/script_merge.ts";
import {
    applyPlacement,
    belongsBelow,
    countObjects,
    cutBelow,
    type LevelData,
    makeObjectPack,
    memberName,
    packId,
    readManifest,
    setStem,
} from "./pack.ts";
import { HOOK, levelsQbInsertions, readLayoutProps } from "./retail_props.ts";

test("pack ids and member names", () => {
    assert.equal(packId("LA", "Fire_Tender"), "pp_la_fire_tender");
    assert.equal(packId("SE2", "a b-c"), "pp_se2_a_b_c");
    assert.ok(packId("LA", "x".repeat(80)).length <= 48);
    assert.equal(memberName("pp_la_x", 0), "pp_la_x");
    assert.equal(memberName("pp_la_x", 2), "pp_la_x_2");
});

test("placement: scale, quarter turn, offset (the editor's order)", () => {
    const p = { quarters: 1, offset: { x: 10, y: 0, z: 0 }, scale: { x: 2, y: 1, z: 1 } };
    assert.deepEqual(applyPlacement(p, { x: 1, y: 2, z: 3 }), { x: 13, y: 2, z: -2 });
});

test("a layout's turn= and tilt= read and baked (the editor's Ry Rx Rz)", () => {
    const layout = readLayoutProps(
        "thug2-decomp layout 2\nscene 00000001\nsector 0000ABCD 1 0 0 0 0 turn=10 tilt=30,0\nclone 0000ABCD 0 5 0 0 tilt=0,90\n",
    );
    const p = layout.sectors.get(0xabcd)!.placement;
    assert.ok(Math.abs((p.twist ?? 0) - Math.PI / 18) < 1e-12 && Math.abs(p.tilt!.x - Math.PI / 6) < 1e-12);
    // +z: pitched down 30, a quarter turn (to +x), then 10 more about up
    const q = applyPlacement({ ...p, twist: 0 }, { x: 0, y: 0, z: 1 });
    assert.ok(Math.abs(q.x - Math.cos(Math.PI / 6)) < 1e-6 && Math.abs(q.y + 0.5) < 1e-6);
    // a clone rolled 90: +x to +y, then moved
    const c = applyPlacement(layout.clones[0]!.placement, { x: 1, y: 0, z: 0 });
    assert.ok(Math.abs(c.x - 5) < 1e-6 && Math.abs(c.y - 1) < 1e-6);
});

test("collision-only objects: inside the piece, or sunk below its bottom", () => {
    // (LA's Fire_Tender and the collision shell under it - b98f305e)
    const truck = { min: { x: -2703, y: -418, z: 6056 }, max: { x: -1975, y: -248, z: 6618 } };
    const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => ({
        min: { x: x0, y: y0, z: z0 },
        max: { x: x1, y: y1, z: z1 },
    });
    assert.ok(belongsBelow(box(-2702, -610, 6065, -1975, -240, 6618), truck)); // sunk into the ground
    assert.ok(belongsBelow(box(-2693, -420, 6370, -2587, -374, 6502), truck)); // inside
    assert.ok(!belongsBelow(box(-2720, -451, 6429, -1950, 784, 6626), truck)); // a trigger reaching far above
    assert.ok(!belongsBelow(box(-2702, -900, 6065, -1975, -500, 6618), truck)); // wholly under it
    assert.ok(!belongsBelow(box(-3336, -610, 5978, -2556, -300, 6699), truck)); // wider than it
});

test("a sunk shell cut off below the piece's bottom", () => {
    // (a wall from y -200 to 100 in two faces, and a bottom face at -200)
    const shell = {
        checksum: 1,
        flags: 0,
        smallFaces: 1,
        fixedVerts: 0,
        bbox: [0, -200, 0, 1, 10, 100, 10, 1],
        verts: [
            [0, -200, 0],
            [10, -200, 0],
            [10, 100, 0],
            [0, 100, 0],
            [0, -200, 10],
        ],
        intensities: Buffer.alloc(5),
        faces: [
            [0, 0, 0, 1, 2],
            [0, 0, 0, 2, 3],
            [0, 0, 0, 1, 4],
        ] as Face[],
        reach: Buffer.alloc(0),
        bsp: { kind: "leaf" as const, faces: [], low: 3 },
    };
    const cut = cutBelow(shell, -24);
    assert.deepEqual(
        cut.verts.map((v) => v[1]),
        [-24, -24, 100, 100, -24],
    );
    assert.equal(cut.faces.length, 2); // (the bottom face, now flat on the floor, gone)
    assert.equal(shell.verts[0]![1], -200); // (the source left as it was)
});

test("manifest read back", () => {
    const m = readManifest(
        "prop-pack 1\nid pp_la_ft\nsource LA Fire_Tender 61ef3ad4\nsector 99e6f8e2 pp_la_ft Fire_Tender\n" +
            "sector b3d33307 pp_la_ft_1 FE_CAB\nrail pp_la_ft_TRG_1 1 2 3 TERRAIN_METALSMOOTH pp_la_ft_TRG_2 trick\n" +
            "rail pp_la_ft_TRG_2 4 5 6 - -\n",
    );
    assert.equal(m.id, "pp_la_ft");
    assert.deepEqual(m.sectors, [0x99e6f8e2, 0xb3d33307]);
    assert.equal(m.rails.length, 2);
    assert.deepEqual(m.rails[0]!.links, ["pp_la_ft_TRG_2"]);
    assert.equal(m.rails[0]!.trick, true);
    assert.deepEqual(m.rails[1]!.links, []);
});

test("layout records: packs, sectors, clones", () => {
    const l = readLayoutProps(
        "thug2-decomp layout 2\nscene 34e098ec\nprop pp_la_ft\nprop pp_la_ft\n" +
            "sector 99e6f8e2 1 100 0 200 0\nsector b3d33307 0 1 2 3 1 scale=2\nclone 99e6f8e2 2 9 8 7 scale=1,2,3 # c\n",
    );
    assert.equal(l.scene, 0x34e098ec);
    assert.deepEqual(l.packs, ["pp_la_ft"]);
    assert.equal(l.sectors.get(0x99e6f8e2)!.placement.quarters, 1);
    assert.equal(l.sectors.get(0xb3d33307)!.hidden, true);
    assert.deepEqual(l.sectors.get(0xb3d33307)!.placement.scale, { x: 2, y: 2, z: 2 });
    assert.deepEqual(l.clones[0]!.placement.scale, { x: 1, y: 2, z: 3 });
});

test("Levels.qb: the load_level hook once, a key per level", () => {
    const text =
        "script load_level {\n    LoadCollision scene=<level> \n    PopMemProfile \n    change ParseNodeArrayIgnoreGaps=0 \n}\n" +
        "Level_BO = {\n    structure_name=Level_BO \n} \nLevel_LA = {\n    structure_name=Level_LA \n} \n";
    const out = applyInsertions(text, levelsQbInsertions(text, ["BO", "LA"]));
    assert.ok(out.includes(`    PopMemProfile \n${HOOK.join("\n")}\n    change ParseNodeArrayIgnoreGaps=0`));
    assert.ok(out.includes('Level_BO = {\n    props_scene="BO_Props" \n'));
    assert.ok(out.includes('Level_LA = {\n    props_scene="LA_Props" \n'));
    assert.throws(() => levelsQbInsertions(out, ["BO"]));
    assert.deepEqual(levelsQbInsertions(text, []), []);
});

test("prefab pictures: drawn when missing or of another version, else kept", async () => {
    const fs = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    const { prefabThumbs, PROPS_FOLDER } = await import("./prop_packs.ts");
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "prefab-thumbs-"));
    try {
        const folder = path.join(out, "prefabs");
        fs.mkdirSync(folder);
        // (no pieces: the background alone - no game read)
        fs.writeFileSync(path.join(folder, "first.txt"), "thug2-decomp layout 2\n");
        fs.writeFileSync(path.join(folder, "second.txt"), "thug2-decomp layout 2\n");
        const pictures = path.join(out, PROPS_FOLDER, "images", "prefabs");
        assert.equal(prefabThumbs("-", out, folder, 16), 2);
        assert.ok(
            fs.existsSync(path.join(pictures, "first.img.xbx")) && fs.existsSync(path.join(pictures, "second.img.xbx")),
        );
        assert.equal(prefabThumbs("-", out, folder, 16), 0, "current: kept");
        fs.rmSync(path.join(pictures, "second.img.xbx"));
        assert.equal(prefabThumbs("-", out, folder, 16), 1, "a missing one drawn");
        assert.equal(prefabThumbs("-", out, folder, 32), 2, "another size: all drawn again");
        fs.writeFileSync(path.join(pictures, "thumbs.txt"), "prefab-thumbs 1 32\n");
        assert.equal(prefabThumbs("-", out, folder, 32), 2, "another version: all drawn again");
    } finally {
        fs.rmSync(out, { recursive: true, force: true });
    }
});

// --- object packs (round EDCONTENT3) ---

// A level of three things drawn by their sectors (two bouncy balls and a bench) and the sectors' files.
function objectLevel(): LevelData {
    const n = (text: string) => new Name(checksum(text));
    const names = new Map<number, string>();
    for (const t of ["Ball01", "Ball02", "Bench", "Ghost"]) names.set(checksum(t), t);
    const node = (name: string, bouncy: boolean) =>
        new Struct([
            [n("Pos"), new Vector("vector", [100, 0, 0])],
            [n("Name"), n(name)],
            [n("Class"), n("LevelObject")],
            ...(bouncy ? ([[null, n("bouncy")]] as [null, Name][]) : []),
        ]);
    const mesh = (material: number) => ({
        sphere: [0, 0, 0, 1],
        bbox: [-1, 0, -1, 1, 2, 1],
        flags: 0,
        material,
        lods: [[0, 1, 2]],
        strips: [],
        stride: 0,
        vertexCount: 3,
        buffers: [],
        vertexShader: [0, 0],
        offsets: [0, 0, 0],
        hasWibble: 0,
        indexSets: 0,
        pixelShader: 0,
    });
    const sector = (name: string, material: number) => ({
        checksum: checksum(name),
        bone: 0,
        flags: 0,
        bbox: [-1, 0, -1, 1, 2, 1],
        sphere: [0, 1, 0, 2],
        meshes: [mesh(material)],
    });
    const material = (c: number, texture: number) => ({ checksum: c, passes: [{ texture }] });
    const collision = (name: string) => ({
        checksum: checksum(name),
        flags: 0,
        smallFaces: 1,
        fixedVerts: 0,
        bbox: [-1, 0, -1, 1, 1, 2, 1, 1],
        verts: [],
        intensities: Buffer.alloc(0),
        faces: [],
        reach: Buffer.alloc(0),
    });
    return {
        level: "XX",
        dir: "",
        scene: {
            versions: [0, 0, 0],
            materials: [material(1, 11), material(2, 22)],
            sectors: [sector("Ball01", 1), sector("Ball02", 1), sector("Bench", 2)],
            hierarchyCount: 0,
            tail: Buffer.alloc(0),
        },
        col: { objects: [collision("Ball01"), collision("Ghost")] },
        tex: { version: 1, textures: [{ checksum: 11 }, { checksum: 22 }] },
        names,
        nodes: [node("Ball01", true), node("Ball02", true), node("Bench", false), node("Ghost", true)],
    } as unknown as LevelData;
}

test("set stems (as the editor's set_stem)", () => {
    assert.equal(setStem("BO_Bouncy_Ball01"), "BO_Bouncy_Ball");
    assert.equal(setStem("BO_Trashcan_03"), "BO_Trashcan");
    assert.equal(setStem("JG_BD_Cooler"), "JG_BD_Cooler");
    assert.equal(setStem("123"), "123");
});

test("things drawn by their sectors counted: placeable, or why not", () => {
    const c = countObjects(objectLevel());
    assert.deepEqual([c.levelObjects, c.bouncy, c.sets, c.placeable], [4, 3, 2, 2]);
    assert.deepEqual(c.refused, [{ name: "Ghost", why: "collision only - an invisible collider, nothing to draw" }]);
});

test("an object pack: the members' sectors in their own frame, renamed, with their collision and materials", () => {
    const data = objectLevel();
    const pack = makeObjectPack(data, "Ball", [checksum("Ball01"), checksum("Ball02")]);
    assert.equal(pack.id, "pp_xx_ball_objects");
    assert.deepEqual(
        pack.scene.sectors.map((s) => s.checksum),
        [checksum("pp_xx_ball_objects"), checksum("pp_xx_ball_objects_1")],
    );
    assert.deepEqual(pack.scene.sectors[0]!.bbox, [-1, 0, -1, 1, 2, 1]); // (not moved)
    assert.deepEqual(
        pack.col.objects.map((o) => o.checksum),
        [checksum("pp_xx_ball_objects")],
    );
    assert.deepEqual(
        pack.scene.materials.map((m) => m.checksum),
        [1],
    );
    assert.deepEqual(
        pack.tex.textures.map((t) => t.checksum),
        [11],
    );
    const manifest = readManifest(pack.manifest);
    assert.ok(manifest.objects);
    assert.deepEqual(manifest.sectorSources, ["Ball01", "Ball02"]);
    assert.throws(() => makeObjectPack(data, "Ghost", [checksum("Ghost")]), /invisible collider/);
    // (a piece pack's manifest isn't an object pack's)
    assert.ok(!readManifest("prop-pack 2\nid pp_a\nsector 00000001 pp_a Box\n").objects);
});
