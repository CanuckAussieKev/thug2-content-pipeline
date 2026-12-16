// NOT ORIGINAL - tests of a career's special items made its game's own (career_special_items.ts), on a stand-in
// converter (no game data).

import assert from "node:assert/strict";
import { test } from "node:test";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import {
    isSpecialItem,
    portSpecialItems,
    type SpecialItem,
    type SpecialItemPort,
    specialItemScripts,
    withCallAtEnd,
} from "./career_special_items.ts";

const name = (s: string): Name => new Name(qb.checksum(s));
const details = (skeleton: string, set: string, model: string): Struct =>
    new Struct([
        [name("Name"), name("Guitar")],
        [name("Class"), name("GameObject")],
        [name("Type"), name("SpecialItem")],
        [name("skeletonName"), name(skeleton)],
        [name("animName"), name(set)],
        [name("model"), model],
        [name("TriggerScript"), name("guitar_Script")],
    ]);

function port(): SpecialItemPort & { scripts: string[] } {
    const scripts: string[] = [];
    return {
        scripts,
        failures: new Map(),
        specialItem(d: Struct): SpecialItem | null {
            const model = d.get("model");
            if (model === "bad.skin") return null;
            return { skeleton: "THPS4_si_generic", anims: "animload_THPS4_SI_Generic", model: `THPS4_Peds\\${model}` };
        },
        script(item: SpecialItem): string {
            scripts.push(item.anims);
            return `script ${item.anims} {\n}\n`;
        },
        write: () => "",
    };
}

test("isSpecialItem: a structure of Type=SpecialItem only", () => {
    assert.equal(isSpecialItem(details("si_generic", "animload_si_generic", "g.skin")), true);
    assert.equal(isSpecialItem(new Struct([[name("Type"), name("Ghost")]])), false);
    assert.equal(isSpecialItem(3), false);
});

test("portSpecialItems: the structures name ours, each set's script once, a load script running them", () => {
    const fields = new Map<number, QbValue>([
        [qb.checksum("guitar_details"), details("si_generic", "animload_si_generic", "guitar.skin")],
        [qb.checksum("guitar_skateshop_details"), details("si_generic", "animload_si_generic", "guitar.skin")],
        [qb.checksum("bad_details"), details("si_generic", "animload_si_generic", "bad.skin")],
        [qb.checksum("other"), new Struct([[name("Type"), name("Ghost")]])],
    ]);
    const names = new Map<number, string>([
        [qb.checksum("guitar_details"), "guitar_details"],
        [qb.checksum("guitar_skateshop_details"), "guitar_skateshop_details"],
        [qb.checksum("bad_details"), "bad_details"],
    ]);
    const p = port();
    const out = portSpecialItems("thps4", fields, p, names);
    assert.equal(out.load, "load_thps4_special_items");
    assert.deepEqual(out.items.sort(), ["guitar_details", "guitar_skateshop_details"]);
    assert.deepEqual(out.unconverted, ["bad_details"]);
    assert.deepEqual(p.scripts, ["animload_THPS4_SI_Generic"]);
    const made = fields.get(qb.checksum("guitar_skateshop_details")) as Struct;
    assert.equal((made.get("skeletonName") as Name).value, qb.checksum("THPS4_si_generic"));
    assert.equal((made.get("animName") as Name).value, qb.checksum("animload_THPS4_SI_Generic"));
    assert.equal(made.get("model"), "THPS4_Peds\\guitar.skin");
    assert.equal((made.get("TriggerScript") as Name).value, qb.checksum("guitar_Script"));
    assert.equal(names.get(qb.checksum("THPS4_si_generic")), "THPS4_si_generic");
    assert.match(out.ns, /script load_thps4_special_items \{\n {4}animload_THPS4_SI_Generic\n\}\n$/);
    // the unconverted structure is left as it was
    assert.equal(
        ((fields.get(qb.checksum("bad_details")) as Struct).get("skeletonName") as Name).value,
        qb.checksum("si_generic"),
    );
});

test("portSpecialItems: no special item - no load script", () => {
    const out = portSpecialItems("thps3", new Map([[1, 2]]), port(), new Map());
    assert.equal(out.load, "");
    assert.equal(out.ns, "");
});

test("withCallAtEnd: the call before the script's end, other scripts untouched", () => {
    const ns = "script a {\n    x\n}\nscript load_s {\n    LoadSkeleton y\n}\n";
    assert.equal(
        withCallAtEnd(ns, "load_s", "load_t"),
        "script a {\n    x\n}\nscript load_s {\n    LoadSkeleton y\n    load_t\n}\n",
    );
    assert.throws(() => withCallAtEnd(ns, "nope", "load_t"));
});

test("specialItemScripts: a special item's script, from the scripts reached through calls; not other structures' names", () => {
    const word = (s: string): Buffer => {
        const b = Buffer.alloc(4);
        b.writeUInt32LE(qb.checksum(s), 0);
        return b;
    };
    const call = (...ns: string[]): qb.Statement => ns.map((n): [number, Buffer] => [0x16, word(n)]);
    const bodies = new Map<number, qb.Statement[]>([
        [qb.checksum("SkateshopAI"), [call("TurnOnSSGuitar")]],
        [qb.checksum("TurnOnSSGuitar"), [call("TurnOnSpecialItem", "specialitem_details", "guitar_details")]],
        [qb.checksum("guitar_Script"), [call("SpecialItem_SyncAnims")]],
        [qb.checksum("SpecialItem_SyncAnims"), []],
        [qb.checksum("TurnOnSpecialItem"), []],
        [qb.checksum("menu_Script"), []],
        [qb.checksum("unreached_Script"), []],
    ]);
    const globals = new Map<number, QbValue>([
        [qb.checksum("guitar_details"), details("si_generic", "animload_si_generic", "guitar.skin")],
        [qb.checksum("menu"), new Struct([[name("pad_choose"), name("menu_Script")]])],
    ]);
    const found = specialItemScripts(bodies, globals, [qb.checksum("SkateshopAI")]);
    assert.deepEqual([...found], [qb.checksum("guitar_Script")]);
    assert.equal(specialItemScripts(bodies, globals, [qb.checksum("menu_Script")]).size, 0);
});
