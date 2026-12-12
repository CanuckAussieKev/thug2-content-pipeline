// NOT ORIGINAL - THPS4's career HUD sprite for the ported THPS4 career (round C4POLISH): THPS4's own cash_goal picture
// ("CASH" over "PRO PTS.", its panelstuff.qb sprite the cash and goal point numbers are drawn on), read from the user's
// THPS4 files and written as THUG2's picture file images\PanelSprites\thps4_cash_goal.img.xbx - a name of its own, THUG2
// has a cash_goal picture of a different look. Nothing of THPS4's is stored: the overlay holds the converted copy only.

import * as fs from "node:fs";
import * as path from "node:path";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";

export const CASH_PANEL_NAME = "thps4_cash_goal";

// THPS4's data\images\PanelSprites\cash_goalimg.dat: the 8-bit paletted picture with the sizes of its texture as powers of two
// (u32 +8 width, +12 height), the palette (256 B G R A, alpha 0 - 255) and the texels as THUG2 stores them. THUG2's
// header holds the sizes themselves. (Every THPS4 PanelSprites picture is laid out so - 8-bit with a 16 or 256 colour
// palette, or 32-bit without one: writeCareerPictures.)
export function nativeCashPanel(dat: Buffer): Buffer {
    const out = Buffer.from(dat);
    out.writeUInt32LE(8, 4);
    out.writeUInt32LE(1 << dat.readUInt32LE(8), 8);
    out.writeUInt32LE(1 << dat.readUInt32LE(12), 12);
    out.writeUInt32LE(0, 20);
    return out;
}

// Writes the picture into the overlay when THPS4 is installed; the names written.
export function writeCashPanel(overlay: string, thps4Install: string | undefined): string[] {
    if (thps4Install === undefined) return [];
    const file = findCaseless(thps4Install, "data", "images", "PanelSprites", "cash_goalimg.dat");
    if (file === null) return [];
    const folder = path.join(overlay, "images", "PanelSprites");
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, `${CASH_PANEL_NAME}.img.xbx`), nativeCashPanel(fs.readFileSync(file)));
    return [CASH_PANEL_NAME];
}

// (round GOALTRICKS 2) A career's own screen pictures: the folder of the source game's install its sprites' pictures
// are read from, by name - facts of each game. THPS4's screens name their pictures (`texture=goal_right`, the pro
// challenge's `pro_<last name>`) and ask for them with AddTextureToVram, a stub on its PC, where every picture under
// data\images\PanelSprites (its subfolders too) is found by its name; the ported career's scripts load them with the
// engine's PortedCareer_LoadTexture (the converter's thps4_pictures.ts) from images\<the career's `pictures` folder>.
// Every picture of the folder is written (whatever a script names at run time, e.g. pro_<name>, is there).
export const GAME_PICTURES: Readonly<Record<string, readonly string[]>> = {
    THPS4: ["data", "images", "PanelSprites"],
};
// The overlay's folder under images\ for a game's pictures, or undefined when the game has none.
export function picturesFolder(game: string): string | undefined {
    return GAME_PICTURES[game.toUpperCase()] === undefined ? undefined : game.toLowerCase();
}

// THPS4's picture files (<name>img.dat) under a folder and its subfolders: [name, file], sorted by name.
export function pictureFiles(folder: string): [string, string][] {
    const out: [string, string][] = [];
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
        const file = path.join(folder, entry.name);
        if (entry.isDirectory()) out.push(...pictureFiles(file));
        else if (/img\.dat$/i.test(entry.name)) out.push([entry.name.slice(0, -"img.dat".length), file]);
    }
    return out.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

// Writes a game's pictures into the overlay's images\<folder> when its install is there; the number written.
export function writeCareerPictures(overlay: string, game: string, install: string | undefined): number {
    const folder = picturesFolder(game);
    const parts = GAME_PICTURES[game.toUpperCase()];
    if (folder === undefined || parts === undefined || install === undefined) return 0;
    const source = findCaseless(install, ...parts);
    if (source === null) return 0;
    const out = path.join(overlay, "images", folder);
    fs.mkdirSync(out, { recursive: true });
    const files = pictureFiles(source);
    for (const [name, file] of files) {
        fs.writeFileSync(path.join(out, `${name}.img.xbx`), nativeCashPanel(fs.readFileSync(file)));
    }
    return files.length;
}
