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
// header holds the sizes themselves.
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
