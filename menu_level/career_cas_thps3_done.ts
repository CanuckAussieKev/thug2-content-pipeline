// NOT ORIGINAL - (round T3LOAD) THPS3's Done page of Create-a-Skater in a ported THPS3 career: a page of the career's
// Edit Skater (edit_skater_categories) with THPS3's rows (casmenu.qb cas_done_children: Save changes, Reset Appearance,
// Randomize appearance, Done - their words and order), on THUG2's information screen's rows as the General page's
// (career_cas_thps3_general.ts).
//
// What a row does is its target's (casmenu.qb / memcard.qb):
//   - _EditCurrentSaveCAS (Save changes): a pro's changes are saved with the options and pros (ProSave - here the
//     career's own save, PortedCareer_Save); another skater is named on the keyboard (mem_card_keyboard_control: "Enter
//     name:", 1 to 16 characters, the skater's display_name first), a file of that name already saved asks "Overwrite
//     previous save?" (Yes / No), then DoSaveCAS: "Saving..." "Saving data. Please wait.", "Successful" "Save successful !"
//     or "Error !" "Save failed !". The file: THPS3's own format (the engine's PortedCareer_SaveCas - career_cas_file.h);
//   - go_back (Done): Create-a-Skater left (THUG2's edit_skater_menu_exit - the career's list, ported_careers.ts);
//   - a target the port has no command for (reset_to_defaults: ResetDefaultAppearance / ResetDefaultStats,
//     randomize_appearance: RandomizeAppearance - THPS3.exe commands THUG2 lacks) - its row shown, not focusable, and
//     listed in the set's left_out.
// THPS3 also showed its save files menu before saving (SetUpFilesMenu Save: the files there, each overwritten by choosing
// it) - not made: the keyboard's name picks the file (listed in left_out).

import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { PAGE_FOCUS, pageHead } from "./career_cas_thps3_general.ts";

export const DONE_ROWS = "cas_done_children";
// THPS3's targets the port runs (casmenu.qb's target name -> what it does here)
export const DONE_TARGETS: Readonly<Record<string, "save" | "back">> = {
    _editcurrentsavecas: "save",
    go_back: "back",
};

export interface DoneRow {
    text: string;
    target: string; // THPS3's target script
    runs?: "save" | "back";
}

const q = (s: string): string => `"${s.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
export const doneScript = (id: string): string => `${id}_cas_done`;
const saveScript = (id: string): string => `${id}_cas_save`;
const namedScript = (id: string): string => `${id}_cas_save_named`;
const writeScript = (id: string): string => `${id}_cas_save_write`;
const messageScript = (id: string): string => `${id}_cas_message`;
const backScript = (id: string): string => `${id}_cas_done_back`;
const rowItem = (id: string, k: number): string => `${id}_cas_done_row_${k}`;

// cas_done_children's rows: their text and target.
export function doneRows(children: qb.QbValue | undefined, names: ReadonlyMap<number, string>): DoneRow[] {
    if (!Array.isArray(children)) return [];
    const rows: DoneRow[] = [];
    for (const c of children) {
        if (!(c instanceof qb.Struct)) continue;
        const text = c.get("text");
        const target = c.get("target");
        if (typeof text !== "string") continue;
        const t =
            typeof target === "string" ? target : target instanceof qb.Name ? qb.nameText(target.value, names) : "";
        const runs = DONE_TARGETS[t.toLowerCase()];
        rows.push({ text, target: t, ...(runs !== undefined ? { runs } : {}) });
    }
    return rows;
}

// The page's scripts. `pageTitle`: the title the page shows (THPS3's page name).
export function doneNs(id: string, rows: readonly DoneRow[], pageTitle: string): string {
    const rowLines = rows.map((r, k) => {
        const common = `text=${q(r.text)} item_id=${rowItem(id, k)} tab=tab2 focus_params={top_row} unfocus_params={top_row} top_row`;
        if (r.runs === "save") return `    edit_skater_info_add_item {${common} pad_choose_script=${saveScript(id)}}`;
        if (r.runs === "back") return `    edit_skater_info_add_item {${common} pad_choose_script=${backScript(id)}}`;
        return `    edit_skater_info_add_item {${common} not_focusable=not_focusable}`;
    });
    const page =
        `script ${doneScript(id)} {\n` +
        pageHead("", "{pad_back create_edit_skater_menu}", q(pageTitle)) +
        `${rowLines.join("\n")}\n` +
        "    skater:SwitchOffBoard\n    killskatercamanim all\n    cas_setup_rotating_camera\n    MakeSkaterGoto CasAI params={no_init}\n" +
        "    FireEvent type=focus target=current_menu\n" +
        PAGE_FOCUS +
        "}\n";
    const back =
        `script ${backScript(id)} {\n` +
        "    if ObjectExists id=current_menu_anchor {\n        DestroyScreenElement id=current_menu_anchor\n    }\n" +
        "    edit_skater_menu_exit\n}\n";
    // (a message box over the page: THPS3's dialog's title and lines; OK back to the page, none while saving)
    const message =
        `script ${messageScript(id)} {\n` +
        "    dialog_box_exit\n" +
        "    if ObjectExists id=current_menu_anchor {\n        DestroyScreenElement id=current_menu_anchor\n    }\n" +
        "    if GotParam busy {\n" +
        "        create_snazzy_dialog_box {title=<title> text=<text> text_dims=(400.0, 0.0) no_bg}\n" +
        "    } else {\n" +
        `        create_snazzy_dialog_box {title=<title> text=<text> text_dims=(400.0, 0.0) no_bg pad_back_script=${doneScript(id)} buttons=[{font=small text="OK" pad_choose_script=${doneScript(id)}}]}\n` +
        "    }\n}\n";
    const save =
        `script ${saveScript(id)} {\n` +
        "    GetCurrentSkaterProfileIndex\n    GetSkaterProfileInfo player=<CurrentSkaterProfileIndex>\n" +
        "    if GotParam is_pro {\n        if (<is_pro> = 1) {\n" +
        "            PortedCareer_Save\n" +
        `            ${messageScript(id)} title="Successful" text="Save successful !"\n` +
        "            return\n        }\n    }\n" +
        "    if ScreenElementExists id=cas_category_menu {\n        FireEvent type=unfocus target=cas_category_menu\n    }\n" +
        "    DestroyScreenElement id=current_menu_anchor\n    wait 1 frame\n" +
        '    create_onscreen_keyboard {\n        text=<display_name>\n        keyboard_title="Enter name:"\n' +
        "        min_length=1\n        max_length=16\n" +
        `        keyboard_done_script=${namedScript(id)}\n        keyboard_cancel_script=${backFromKeyboard(id)}\n        allow_cancel\n    }\n}\n` +
        `script ${backFromKeyboard(id)} {\n    destroy_onscreen_keyboard\n    ${doneScript(id)}\n}\n` +
        `script ${namedScript(id)} {\n` +
        "    GetTextElementString id=keyboard_current_string\n    destroy_onscreen_keyboard\n" +
        "    if PortedCareer_CasFileExists name=<string> {\n" +
        "        if ObjectExists id=current_menu_anchor {\n            DestroyScreenElement id=current_menu_anchor\n        }\n" +
        `        create_snazzy_dialog_box {title="Overwrite" text="Overwrite previous save?" text_dims=(400.0, 0.0) no_bg pad_back_script=${doneScript(id)} buttons=[{font=small text="Yes" pad_choose_script=${writeScript(id)} pad_choose_params={name=<string>}} {font=small text="No" pad_choose_script=${doneScript(id)}}]}\n` +
        "    } else {\n" +
        `        ${writeScript(id)} name=<string>\n` +
        "    }\n}\n" +
        `script ${writeScript(id)} {\n` +
        `    ${messageScript(id)} title="Saving..." text="Saving data.\\\\nPlease wait." busy\n` +
        "    wait 2 gameframes\n" +
        "    if PortedCareer_SaveCas name=<name> {\n" +
        "        GetCurrentSkaterProfileIndex\n        SetSkaterProfileInfo player=<CurrentSkaterProfileIndex> params={file_name=<name>}\n" +
        "        PortedCareer_Save\n" +
        `        ${messageScript(id)} title="Successful" text="Save successful !"\n` +
        "    } else {\n" +
        `        ${messageScript(id)} title="Error !" text="Save failed !"\n` +
        "    }\n}\n";
    return page + back + message + save;
}
const backFromKeyboard = (id: string): string => `${id}_cas_save_cancel`;
