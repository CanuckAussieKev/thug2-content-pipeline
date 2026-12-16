// NOT ORIGINAL - (round T4SEL) a ported career's special items are its game's own.
//
// A special item is a prop the skater holds - THPS4's guitar, boom box, pizza box, ferret... - made by CreateSpecialItem
// from a details structure (specialitems.qb guitar_skateshop_details: Class=GameObject Type=SpecialItem
// skeletonName=si_generic animName=animload_si_generic model="specialitems/guitar/guitar.skin"
// TriggerScript=guitar_skateshop_Script). The career's trick set brings those structures with its scripts (the shop
// skater's Caballero guitar - THPS4 skateshop.qb SkateshopAI: TurnOnSSGuitar -, the special tricks' props), but before
// this round nothing brought what they name: THPS4's model files, its skeletons (THUG2 has a skeleton named si_generic
// of its own) and its animation sets. CreateSpecialItem built the object on THUG2's si_generic, its animation blender
// asked for `default` in the set si_generic, which THUG2 has none of, and the frame lookup read through null (the crash
// on the career's skater select, scrolling to Caballero; THUG2's own code crashes there too - 0x00482BA2).
// The rule: every structure of the set that CreateSpecialItem builds (Type=SpecialItem) is made of its game's own
// files, converted by the game's converter (career_anims.ts SKATER_RIGS `specialItems`: THPS4's Thps4Animals) - the
// skeleton, the skin on it, the animation set loaded under the skeleton's name (THUG2 finds an object's animations by
// its ReferenceChecksum, else its skeleton's name; THPS4 by its animName, the set's reference) - and the structure names
// ours. The sets load once with the career, as THPS4's startup.qb load_special_items loaded them once at start: the
// career's load script (career_anims.ts) ends by running `load_<id>_special_items`.

import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";

// What a game's converter makes of one item (Thps4Animals' Animal): our skeleton (also the animations' reference), the
// set's load script and the model.
export interface SpecialItem {
    skeleton: string;
    anims: string;
    model: string;
}
// A game's converter of its special items (Thps4Animals): an item from its details structure (null: not one of its
// skins on its own skeletons, or it doesn't convert - why in failures), the set's load script (NeverScript), and the
// files into the overlay (a report line).
export interface SpecialItemPort {
    specialItem(details: Struct): SpecialItem | null;
    script(item: SpecialItem): string;
    write(overlay: string): string;
    readonly failures: ReadonlyMap<string, string>;
}

export interface CareerSpecialItems {
    load: string; // the script loading every set (empty: the career has no special item)
    ns: string; // the sets' scripts and the load script
    items: string[]; // the structures made the game's own
    unconverted: string[]; // the structures the converter couldn't make (name: why)
    port: SpecialItemPort;
}

export const loadScript = (id: string): string => `load_${id}_special_items`;
const SPECIAL_ITEM = qb.checksum("SpecialItem");

// Whether a value is a details structure CreateSpecialItem builds (Type=SpecialItem).
export function isSpecialItem(v: QbValue): v is Struct {
    if (!(v instanceof Struct)) return false;
    const type = v.get("Type");
    return type instanceof Name && type.value === SPECIAL_ITEM;
}

// The structure with the item's names: its skeleton, set and model ours (every other entry as it was).
export function withItem(details: Struct, item: SpecialItem): Struct {
    const to = new Map<number, QbValue>([
        [qb.checksum("skeletonName"), new Name(qb.checksum(item.skeleton))],
        [qb.checksum("animName"), new Name(qb.checksum(item.anims))],
        [qb.checksum("model"), item.model],
    ]);
    return new Struct(details.entries.map(([k, v]) => [k, k === null ? v : (to.get(k.value) ?? v)]));
}

// The set's fields with each special item made the game's own (`fields` changed in place; `names` gets our names).
export function portSpecialItems(
    id: string,
    fields: Map<number, QbValue>,
    port: SpecialItemPort,
    names: Map<number, string>,
): CareerSpecialItems {
    const items: string[] = [];
    const unconverted: string[] = [];
    const scripts = new Map<string, string>();
    for (const [k, v] of [...fields].sort(([a], [b]) => a - b)) {
        if (!isSpecialItem(v)) continue;
        const label = qb.nameText(k, names);
        const item = port.specialItem(v);
        if (item === null) {
            unconverted.push(label);
            continue;
        }
        for (const n of [item.skeleton, item.anims]) names.set(qb.checksum(n), n);
        fields.set(k, withItem(v, item));
        items.push(label);
        if (!scripts.has(item.anims)) scripts.set(item.anims, port.script(item));
    }
    if (!scripts.size) return { load: "", ns: "", items, unconverted, port };
    const load = loadScript(id);
    const calls = [...scripts.keys()].map((s) => `    ${s}\n`).join("");
    const ns = `${[...scripts.values()].join("")}script ${load} {\n${calls}}\n`;
    return { load, ns, items, unconverted, port };
}

// A load script (`script <name> { ... }` in NeverScript) that also runs `call` at its end.
export function withCallAtEnd(ns: string, name: string, call: string): string {
    const start = ns.search(new RegExp(`^script ${name} \\{`, "m"));
    if (start < 0) throw new Error(`no script ${name} to run ${call} from`);
    const end = ns.indexOf("\n}\n", start);
    if (end < 0) throw new Error(`script ${name} has no end`);
    return `${ns.slice(0, end)}\n    ${call}${ns.slice(end)}`;
}

// The source scripts a special item runs (its TriggerScript: THPS4's guitar_skateshop_details -> guitar_skateshop_Script,
// SpecialItem_SyncAnims playing the item's clip while its owner plays the matching one) for every special-item structure
// the scripts reachable from `roots` name - followed through the scripts they call. The trick set brings those
// structures as the data its scripts read (career_tricks.ts scriptDataGlobals) but a structure's script names aren't
// calls: brought without them, CreateSpecialItem made the prop and nothing ran on it - Caballero's guitar lay at his
// feet in its rest pose while he played it.
export function specialItemScripts(
    bodies: ReadonlyMap<number, readonly qb.Statement[]>,
    globals: ReadonlyMap<number, QbValue>,
    roots: Iterable<number>,
): Set<number> {
    const found = new Set<number>();
    const seen = new Set<number>();
    const todo = [...roots];
    const named = (v: QbValue, out: Set<number>): void => {
        if (v instanceof Name) out.add(v.value);
        else if (v instanceof Struct) for (const [, x] of v.entries) named(x, out);
        else if (Array.isArray(v)) for (const x of v) named(x, out);
    };
    while (todo.length) {
        const s = todo.pop()!;
        if (seen.has(s)) continue;
        seen.add(s);
        for (const st of bodies.get(s) ?? [])
            for (const [t, p] of st) {
                if (t !== 0x16) continue;
                const n = p.readUInt32LE(0);
                if (bodies.has(n)) {
                    todo.push(n);
                    continue;
                }
                const v = globals.get(n);
                if (v === undefined || !isSpecialItem(v)) continue;
                const its = new Set<number>();
                named(v, its);
                for (const x of its)
                    if (bodies.has(x) && !found.has(x)) {
                        found.add(x);
                        todo.push(x);
                    }
            }
    }
    return found;
}
