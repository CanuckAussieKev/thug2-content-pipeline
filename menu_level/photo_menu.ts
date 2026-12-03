// NOT ORIGINAL - the pause menu's PHOTO MODE (the game's src/devtools/photo_mode.h): the game held, a free camera, the
// picture clean. The game's script commands PhotoMode_Item (whether the item is made: in a level, not a network game)
// and PhotoMode_Start answer and act; leaving photo mode (its key, Esc, a pad's B or Start) comes back to the pause
// menu, which stays under it.

import { exitWith } from "thug2-level-converter-core/lib/cli.ts";

export const PHOTO_MENU_SCRIPTS = `script photo_mode_menu_start {
    PhotoMode_Start
}
`;

// The pause menu's PHOTO MODE item just before the DEBUG OPTIONS block addLevelEditor put there (after DEMOS, which
// addDemoMenu puts at the same place first), and its script. Inside the menu's `if ! InNetGame` with YOUR OPTIONS;
// PhotoMode_Item answers false in a network game and outside a level too.
export function addPhotoMenu(text: string): string {
    const at = text.search(/\n( *)if ! CD \{\n( *)add_roundbar_menu_item text="DEBUG OPTIONS"/);
    if (at < 0) exitWith("gamemenu_pause.qb: the DEBUG OPTIONS item not found (addLevelEditor first)");
    const indent = /\n( *)if/.exec(text.slice(at))![1]!;
    const block =
        `${indent}if PhotoMode_Item {\n` +
        `${indent}    add_roundbar_menu_item text="PHOTO MODE" id=menu_photo_mode pad_choose_script=photo_mode_menu_start \n` +
        `${indent}} \n`;
    text = text.slice(0, at + 1) + block + text.slice(at + 1);
    const register = text.indexOf("\n__register_checksums__");
    const end = register >= 0 ? register + 1 : text.length;
    return text.slice(0, end) + PHOTO_MENU_SCRIPTS + text.slice(end);
}
