// NOT ORIGINAL - round NOHIDE: no proximity hiding in THUG2's own levels. Their proximity nodes' scripts switch the mood
// of a place at its door - fog, the level's lights (Boston's library and subway, Australia's secret area, New Orleans'
// sewer) - and hide the place itself from everywhere else: Invisible / Kill of its geometry, peds and trains on one side,
// Visible / Create on the other. The hiding is a hand-made distance cull, and nothing is culled by distance any more;
// the mood stays. The rule is the converters' (thug2-level-converter-core level_port/proxim_hide.ts: what one side of a
// proximity node takes away and the other shows is kept shown - Invisible -> Visible, Kill -> made if it isn't alive
// outside a net game -, every other statement kept; a swap - each side hiding what the other shows - kept as it is),
// applied to the game's own level scripts through our data overlay: the user's files are never changed. Each changed
// file is the game's (or the overlay's, when TP-42 - thugpro_apply.ts - wrote one first) with the rule applied, written
// to <overlay>\levels\<L>\ where the game reads it first.
//
//   node tools/pipeline/thug2_levels/nohide.ts [--game <folder>] [--install] [--allow-main] [--level BO ...]
// Without --install: the counts only (per level: proximity nodes, hiding statements before -> after, the mood kept).
// make_menu_level.ts calls installNoHide() after the TP-42 entries, so a rebuilt overlay keeps it.

import * as fs from "node:fs";
import * as path from "node:path";
import { networkName } from "thug2-level-converter-core/level_port/mode_layers.ts";
import * as proximHide from "thug2-level-converter-core/level_port/proxim_hide.ts";
import { reportLines as syncReportLines, syncWritten } from "thug2-level-converter-core/level_port/qbts/sync.ts";
import { isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { findCaseless, resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { Archives, DEFAULT_GAME, LEVELS } from "./sources.ts";
import { refusal } from "./thugpro_apply.ts";

// The level's own .qb files (levels\<L>\*.qb - not the vehicles' model scripts), node array first: each the overlay's
// copy when it has one (`overlay`: the overlay folder), else the game's.
// `network`: the files a network game reads (their network variants, where TP-42 made any - core mode_layers.ts networkName).
export function levelFiles(game: Archives, L: string, overlay: string | null, network = false): proximHide.LevelFile[] {
    const prefix = `levels\\${L.toLowerCase()}\\`;
    const own = (k: string): boolean =>
        k.startsWith(prefix) && k.endsWith(".qb") && !k.slice(prefix.length).includes("\\");
    // (the archives' own spelling of each name - the overlay's files are written with it)
    const found = new Map<string, [string, Buffer]>();
    for (const [name, data] of game.matching(own)) {
        const k = name.toLowerCase().replaceAll("/", "\\");
        if (!found.has(k)) found.set(k, [name.replaceAll("/", "\\"), Buffer.from(data)]);
    }
    return [...found.values()]
        .sort(([a], [b]) => a.length - b.length || (a < b ? -1 : 1))
        .map(([name, data]) => {
            const inOverlay = (n: string) => (overlay === null ? null : findCaseless(overlay, ...n.split("\\")));
            const mine = (network ? inOverlay(networkName(name)) : null) ?? inOverlay(name);
            return { name, data: mine !== null ? fs.readFileSync(mine) : data };
        });
}

export interface LevelResult {
    level: string;
    audit: proximHide.Audit;
    written: string[];
}

// The rule on each of THUG2's levels; with `overlay`, the changed files written into it.
export function noHideLevels(
    gameDir: string,
    overlay: string | null,
    levels: readonly string[] = LEVELS,
    write = overlay !== null,
): LevelResult[] {
    const root = resolveInstall(gameDir, "thug2");
    const pre = findCaseless(root, "Data", "pre");
    if (pre === null) throw new Error(`${root}: no Data\\pre`);
    const game = new Archives(pre);
    const out: LevelResult[] = [];
    for (const L of levels) {
        // (a level of two views - TP-42's network variants -: the rule on each, a file written under its network name where
        // its network form is another one; read before either is written)
        const own = levelFiles(game, L, overlay);
        if (!own.length) continue;
        const network = levelFiles(game, L, overlay, true);
        const twoViews = network.some((f, i) => !f.data.equals(own[i]!.data));
        const ownForm = new Map<string, Buffer>(); // the own view's files as the rule leaves them
        for (const files of twoViews ? [own, network] : [own]) {
            // (the level's scene: where its nodes are - a swap told from two culls)
            const scene = game.read(`levels\\${L.toLowerCase()}\\${L.toLowerCase()}.scn.xbx`) ?? undefined;
            const r = proximHide.noHide(files, `nohide_${L}`, { scene });
            const written: string[] = [];
            for (const [i, { name, data }] of files.entries()) {
                const form = r.files[i]!;
                if (files === own) ownForm.set(name, form);
                // (written: the own view's when the rule changed it; the network view's when what a network game would
                // read otherwise - its variant, else the own view's file - is another form)
                const read = files === own || !own[i]!.data.equals(data) ? data : ownForm.get(name)!;
                if (read.equals(form)) continue;
                const target = path.join(overlay ?? "", ...(files === own ? name : networkName(name)).split("\\"));
                written.push(target);
                if (write && overlay !== null) {
                    fs.mkdirSync(path.dirname(target), { recursive: true });
                    fs.writeFileSync(target, form);
                }
            }
            out.push({ level: files === own ? L : `${L} (network games)`, audit: r.audit, written });
        }
    }
    return out;
}

// For make_menu_level.ts: the rule on THUG2's own levels, into the overlay it has just made. Report lines.
export function installNoHide(gameDir: string, overlay: string): string[] {
    try {
        const results = noHideLevels(gameDir, overlay);
        const changed = results.filter((r) => r.written.length);
        const before = results.reduce((n, r) => n + r.audit.hiding, 0);
        const after = results.reduce((n, r) => n + r.audit.kept, 0);
        return [
            `THUG2 levels, no proximity hiding (thug2_levels/nohide.ts): hiding statements ${before} -> ${after}; ` +
                `${changed.map((r) => r.level).join(", ") || "no level"} changed`,
        ];
    } catch (e) {
        return [`THUG2 levels, no proximity hiding: not applied - ${e instanceof Error ? e.message : String(e)}`];
    }
}

const USAGE = "usage: nohide.ts [--game <folder>] [--install] [--allow-main] [--level <L> ...] [--details]";

export function main(argv: readonly string[] = process.argv.slice(2)): number {
    const { values } = parseCli(USAGE, {
        args: [...argv],
        options: {
            game: { type: "string", default: DEFAULT_GAME },
            install: { type: "boolean", default: false },
            "allow-main": { type: "boolean", default: false },
            level: { type: "string", multiple: true },
            details: { type: "boolean", default: false },
        },
    });
    const levels = values.level?.length ? values.level.map((l) => l.toUpperCase()) : LEVELS;
    let overlay: string | null = null;
    if (values.install) {
        const root = resolveInstall(values.game, "thug2");
        const why = refusal(root, values["allow-main"]);
        if (why) throw new Error(why);
        overlay = path.join(root, "thug2-decomp-data");
    }
    const results = noHideLevels(values.game, overlay, levels);
    for (const r of results) {
        print(proximHide.auditText(r.level, r.audit, values.details).join("\n"));
        for (const w of r.written) print(`  ${values.install ? "wrote" : "would write"} ${w}`);
    }
    const before = results.reduce((n, r) => n + r.audit.hiding, 0);
    const after = results.reduce((n, r) => n + r.audit.kept, 0);
    print(`all: hiding ${before} -> ${after}`);
    if (overlay === null) return 0;
    // (an unpacked game: the .qb / .ts pairs written brought into step - core qbts/sync.ts syncWritten; nothing on a
    // packed game or outside one)
    const synced = syncWritten(overlay);
    for (const line of synced ? syncReportLines(synced) : []) print(`scripts (unpacked game): ${line}`);
    return synced?.errors.length || synced?.failed.length ? 1 : 0;
}

if (isMain(import.meta.url)) await runMain(() => main());
