// NOT ORIGINAL - a ported career's platform tests at its source game's PC answers (round PLATFORMTESTS, port decision
// D-157): the converters' fact tables (THPS4.exe's, THUG.exe's), given to the career's translations (core
// TranslatorOptions.platform, level_port/platform_tests.ts) as each converter gives them to its own. THPS3.exe has no
// platform commands (none of IsPS2 / IsXBOX / IsWIN32 / GetPlatform / IsPal is in its CFunction table): its scripts
// test none, and it has no table.

import type { PlatformAnswers } from "thug2-level-converter-core/level_port/platform_tests.ts";
import { THPS4_PLATFORM } from "thug2-thps4-level-converter/thps4_levels/thps4_platform.ts";
import { THUG1_PLATFORM } from "thug2-thug1-level-converter/thug1_levels/thug1_platform.ts";

const SOURCE_PLATFORMS: Readonly<Record<string, PlatformAnswers>> = { thps4: THPS4_PLATFORM, thug1: THUG1_PLATFORM };

// The translator option for a career of `game` (its id or name, any case): its game's PC answers, or none.
export function platformOption(game: string): { platform?: PlatformAnswers } {
    const answers = SOURCE_PLATFORMS[game.toLowerCase()];
    return answers === undefined ? {} : { platform: answers };
}

// A test's answer on the source game's PC build, where it is a constant (THPS4's isXbox: true), else undefined.
export function platformConstant(game: string, command: string): boolean | undefined {
    const answers = SOURCE_PLATFORMS[game.toLowerCase()];
    if (answers === undefined) return undefined;
    const lower = command.toLowerCase();
    const answer = Object.entries(answers).find(([n]) => n.toLowerCase() === lower)?.[1];
    return typeof answer === "boolean" ? answer : undefined;
}
