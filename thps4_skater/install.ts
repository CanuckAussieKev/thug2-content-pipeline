// NOT ORIGINAL - puts THPS4's skater ride animations (convert.ts: the luge, slalom and shopping cart clips on THUG2's
// skeleton) into the data overlay - tools/pipeline/menu_level/make_menu_level.ts calls this when the game has the
// converted THPS4 levels (<game>\thug2-decomp-thps4), whose career's races ride them. Made from the user's THPS4 install
// each time (a few seconds); the anims and the manifest go into the overlay, and the load script
// (animload_thps4_skater_vehicles) is appended to the overlay's specialitems.qb (a file the game loads at start-up, as
// thaw_bmx/install.ts does) - the ported level's load_level_anims runs it when it exists.
// (round SPECIALTRICK: with the skater clips the career's tricks play - its careers\thps4.json skater_anims)

import * as fs from "node:fs";
import * as path from "node:path";
import { findInstall } from "thug2-level-converter-core/lib/install.ts";
import * as convert from "./convert.ts";

export const THPS4_STAGING = "thug2-decomp-thps4";

export interface Installed {
    files: number;
    script: string; // NeverScript text for specialitems.qb
    report: string[];
}

// null when the game has no converted THPS4 levels or THPS4 isn't at `thps4` (the races then ride without the clips:
// the level's load_level_anims asks ScriptExists first).
export function installInto(game: string, overlay: string, thps4: string): Installed | null {
    if (!fs.existsSync(path.join(game, THPS4_STAGING))) return null;
    const folder = findInstall(thps4, "thps4");
    if (folder === null) return null;
    const built = convert.build({ thps4: folder, thug2: game, skaterAnims: convert.careerSkaterAnims(game) });
    const files = convert.writeFiles(built, overlay, (rel) => rel.startsWith("anims/") || rel === convert.MANIFEST);
    return { files: files.length, script: built.files.get(convert.SCRIPTS)!.toString("utf8"), report: built.report };
}
