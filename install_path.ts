// A path into a game install (THUG2, THUGPRO, the source games), found without regard to case: each part as the
// install spells it - "data", "DATA" or "Data" -, which Linux and macOS tell apart. Where a part isn't there, the path
// as asked, to name what is missing (round BATCH18; install_paths.test.ts keeps every install path going through it).

import path from "node:path";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";

export function installPath(root: string, ...parts: string[]): string {
    return findCaseless(root, ...parts) ?? path.join(root, ...parts);
}
