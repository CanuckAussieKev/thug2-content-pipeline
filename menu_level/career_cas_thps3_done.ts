// NOT ORIGINAL - (round T3LOAD) THPS3's Done page of Create-a-Skater in a ported THPS3 career: a page of the career's
// Edit Skater (edit_skater_categories) with THPS3's rows (casmenu.qb cas_done_children: Save changes, Reset Appearance,
// Randomize appearance, Done - their words and order), on THUG2's information screen's rows as the General page's
// (career_cas_thps3_general.ts).
//
// What a row does is its target's (casmenu.qb / memcard.qb):
//   - _EditCurrentSaveCAS (Save changes): a pro's changes are saved with the options and pros (ProSave - here the
//     career's own save, PortedCareer_Save); another skater is named on the keyboard (mem_card_keyboard_control: "Enter
//     name:", 1 to 16 characters, the skater's display_name first). Then (MemCardKeyboardControlAccept):
//       - a file of that name already saved: "Overwrite previous save?" - Yes saves over it, No back to the keyboard;
//       - else THPS3's files menu (SetUpFilesMenu Save, memcardmenu.qb memcard_files_menu: "THPS3 files", "Create new"
//         first - THPS3.exe 0x0044DD60 -, each saved file by its title, "Free space: %d KB"); no files at all: saved
//         straight away (NoFiles). "Create new" saves under the name (CreateNewCASSave); a file chosen asks "Overwrite
//         previous file?" (SaveCAS) - Yes deletes it and saves under the name (DoReplaceWithCAS), No back to the menu;
//         back leaves it for the Done page (EndScr GoBackToCasMenu);
//     the saving: "Saving..." "Saving data. Please wait.", then "Successful" "Save successful !" or "Error !" "Save
//     failed !". The file: THPS3's own format (the engine's PortedCareer_SaveCas - career_cas_file.h). The files the menu
//     lists are the career's own folder's - the files the port writes (THPS3's own install is never written);
//   - go_back (Done): Create-a-Skater left (THUG2's edit_skater_menu_exit - the career's list, ported_careers.ts);
//   - (round T3LOAD2) a target script whose statements all have a port (TARGET_COMMANDS: reset_to_defaults -
//     ResetDefaultAppearance ResetDefaultStats reload_cas; randomize_appearance - RandomizeAppearance reload_cas) runs
//     them; a target with a statement the port has no command for: its row shown, not focusable, listed in left_out.

import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { PAGE_FOCUS, pageHead } from "./career_cas_thps3_general.ts";

export const DONE_ROWS = "cas_done_children";
// (round T3LOAD3) A yes/no dialog of THPS3's opens on its first line that can be chosen (LaunchSimpleMenu's lines - a
// vertical menu's first selectable line; only a menu whose show script picks another differs: game.qb Select_No, casmenu.qb
// create_new_warning_on_show); memcard.qb's overwrite questions list Yes first, so they open on Yes. THUG2's
// create_snazzy_dialog_box opens on its "No" (dialogbox.qb create_dialog_button: id no_button), so a dialog ported from
// THPS3 names its first button and moves the focus there, as THPS3 had it.
export const FIRST_LINE = "thps3_dialog_first_line";
export const FIRST_LINE_FOCUS =
    "    FireEvent type=unfocus target=dialog_box_vmenu\n" +
    `    FireEvent type=focus target=dialog_box_vmenu data={child_id=${FIRST_LINE}}\n`;
// THPS3's targets the port runs (casmenu.qb's target name -> what it does here)
export const DONE_TARGETS: Readonly<Record<string, "save" | "back">> = {
    _editcurrentsavecas: "save",
    go_back: "back",
};
// (round T3LOAD2) THPS3's commands a Done row's target script runs, as the port's statements (lower-case name ->
// NeverScript; "" a command that does nothing):
//   - ResetDefaultAppearance (THPS3.exe 0x0041B3C0 -> 0x004BDA50): the engine's PortedCareer_ResetAppearance;
//   - ResetDefaultStats (0x0041B4A0 -> 0x004BDBA0): THPS3 only prints "Reset stats here" - nothing;
//   - RandomizeAppearance (0x0041B510 -> 0x004BDBC0): PortedCareer_RandomizeAppearance;
//   - reload_cas (casmenu.qb: the skater made again from its profile): THUG2's RefreshSkaterModel.
export const TARGET_COMMANDS: Readonly<Record<string, string>> = {
    resetdefaultappearance: "PortedCareer_ResetAppearance player=<CurrentSkaterProfileIndex>",
    resetdefaultstats: "",
    randomizeappearance: "PortedCareer_RandomizeAppearance player=<CurrentSkaterProfileIndex>",
    reload_cas: "RefreshSkaterModel skater=0 profile=<CurrentSkaterProfileIndex>",
};
// THPS3's files menu's words (memcardmenu.qb memcard_files_menu_title, THPS3.exe 0x0044DD60 / its free space line)
export const FILES_TITLE = "THPS3 files";
export const FILES_NEW = "Create new";
export const FILES_FREE = "Free space: %k KB";
// (memcard.qb SpaceNeededText "Space needed: %d KB" - the file's KB, 4 more and CASIconSpaceRequired's: 0x0044E290)
export const FILES_NEEDED = "Space needed: %k KB";
export const ICON_KB = "CASIconSpaceRequired";

export interface DoneRow {
    text: string;
    target: string; // THPS3's target script
    runs?: "save" | "back" | "lines";
    lines?: string[]; // (runs "lines") the target's statements as the port's
    missing?: string[]; // (not run) the target's statements the port has no command for
}

const q = (s: string): string => `"${s.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
export const doneScript = (id: string): string => `${id}_cas_done`;
const saveScript = (id: string): string => `${id}_cas_save`;
const namedScript = (id: string): string => `${id}_cas_save_named`;
const writeScript = (id: string): string => `${id}_cas_save_write`;
const filesScript = (id: string): string => `${id}_cas_save_files`;
const replaceScript = (id: string): string => `${id}_cas_save_replace`;
const messageScript = (id: string): string => `${id}_cas_message`;
const backScript = (id: string): string => `${id}_cas_done_back`;
const rowScript = (id: string, k: number): string => `${id}_cas_done_run_${k}`;
const rowItem = (id: string, k: number): string => `${id}_cas_done_row_${k}`;

// cas_done_children's rows: their text and target, and what a target script's statements are here (`scripts`: a
// script's lines, career_cas_thps3.ts Scripts).
export function doneRows(
    children: qb.QbValue | undefined,
    names: ReadonlyMap<number, string>,
    scripts?: (name: string) => readonly string[] | undefined,
): DoneRow[] {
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
        if (runs !== undefined) {
            rows.push({ text, target: t, runs });
            continue;
        }
        const body = scripts?.(t);
        if (body === undefined) {
            rows.push({ text, target: t, missing: [t] });
            continue;
        }
        const lines: string[] = [];
        const missing: string[] = [];
        for (const line of body) {
            const command = line.trim().split(/\s+/)[0] ?? "";
            if (command === "") continue;
            const port = TARGET_COMMANDS[command.toLowerCase()];
            if (port === undefined) missing.push(command);
            else if (port !== "") lines.push(port);
        }
        rows.push(missing.length ? { text, target: t, missing } : { text, target: t, runs: "lines", lines });
    }
    return rows;
}

// The page's scripts. `pageTitle`: the title the page shows (THPS3's page name).
export function doneNs(id: string, rows: readonly DoneRow[], pageTitle: string, iconKb = 0): string {
    const rowLines = rows.map((r, k) => {
        const common = `text=${q(r.text)} item_id=${rowItem(id, k)} tab=tab2 focus_params={top_row} unfocus_params={top_row} top_row`;
        if (r.runs === "save") return `    edit_skater_info_add_item {${common} pad_choose_script=${saveScript(id)}}`;
        if (r.runs === "back") return `    edit_skater_info_add_item {${common} pad_choose_script=${backScript(id)}}`;
        if (r.runs === "lines")
            return `    edit_skater_info_add_item {${common} pad_choose_script=${rowScript(id, k)}}`;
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
    // (round T3LOAD2) a row running its target's statements, the page staying as it is
    const runs = rows
        .map((r, k) =>
            r.runs === "lines"
                ? `script ${rowScript(id, k)} {\n    GetCurrentSkaterProfileIndex\n${(r.lines ?? []).map((l) => `    ${l}\n`).join("")}}\n`
                : "",
        )
        .join("");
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
    const dialogOff =
        "    dialog_box_exit\n" +
        "    if ObjectExists id=current_menu_anchor {\n        DestroyScreenElement id=current_menu_anchor\n    }\n";
    const save =
        `script ${saveScript(id)} {\n` +
        "    GetCurrentSkaterProfileIndex\n    GetSkaterProfileInfo player=<CurrentSkaterProfileIndex>\n" +
        "    if GotParam is_pro {\n        if (<is_pro> = 1) {\n" +
        "            PortedCareer_Save\n" +
        `            ${messageScript(id)} title="Successful" text="Save successful !"\n` +
        "            return\n        }\n    }\n" +
        // (No on "Overwrite previous save?" comes back here with the name typed)
        // (the profile's own `name` is the skater's: the name typed comes back as `typed`)
        "    typed_name = <display_name>\n    if GotParam typed {\n        typed_name = <typed>\n    }\n" +
        dialogOff +
        "    if ScreenElementExists id=cas_category_menu {\n        FireEvent type=unfocus target=cas_category_menu\n    }\n" +
        "    wait 1 frame\n" +
        '    create_onscreen_keyboard {\n        text=<name>\n        keyboard_title="Enter name:"\n' +
        "        min_length=1\n        max_length=16\n" +
        `        keyboard_done_script=${namedScript(id)}\n        keyboard_cancel_script=${backFromKeyboard(id)}\n        allow_cancel\n    }\n}\n` +
        `script ${backFromKeyboard(id)} {\n    destroy_onscreen_keyboard\n    ${doneScript(id)}\n}\n` +
        `script ${namedScript(id)} {\n` +
        "    GetTextElementString id=keyboard_current_string\n    destroy_onscreen_keyboard\n" +
        "    if PortedCareer_CasFileExists name=<string> {\n" +
        "        dialog_box_exit\n" +
        `        create_snazzy_dialog_box {title="Overwrite" text="Overwrite previous save?" text_dims=(400.0, 0.0) no_bg pad_back_script=${saveScript(id)} pad_back_params={typed=<string>} buttons=[{font=small text="Yes" id=${FIRST_LINE} pad_choose_script=${writeScript(id)} pad_choose_params={name=<string>}} {font=small text="No" pad_choose_script=${saveScript(id)} pad_choose_params={typed=<string>}}]}\n` +
        FIRST_LINE_FOCUS.replaceAll(/^/gm, "    ") +
        "    } else {\n" +
        `        ${filesScript(id)} name=<string>\n` +
        "    }\n}\n" +
        // THPS3's files menu (SetUpFilesMenu Save): none - saved at once
        `script ${filesScript(id)} {\n` +
        dialogOff +
        `    if ! PortedCareer_CasFiles own icon_kb=${iconKb} {\n` +
        `        ${writeScript(id)} name=<name>\n        return\n    }\n` +
        `    make_new_roundbar_menu title=${q(FILES_TITLE)} pos=(130.0, 100.0) spacing=6 pad_back_script=generic_menu_pad_back pad_back_params={callback=${doneScript(id)}} vmenu_id=${id}_cas_files_vmenu\n` +
        `    add_roundbar_menu_item text=${q(FILES_NEW)} pad_choose_script=${writeScript(id)} pad_choose_params={name=<name>}\n` +
        "    GetArraySize <files>\n    num_files = <array_size>\n    i = 0\n    while {\n" +
        "        file_row = (<files> [<i>])\n" +
        `        add_roundbar_menu_item text=(<file_row>.title) pad_choose_script=${replaceScript(id)} pad_choose_params={name=<name> file=(<file_row>.file)}\n` +
        "        i = (<i> + 1)\n    } repeat <num_files>\n" +
        `    FormatText textname=needed_text ${q(FILES_NEEDED)} k=<needed_kb>\n` +
        "    add_roundbar_menu_item text=<needed_text> not_focusable\n" +
        `    FormatText textname=free_text ${q(FILES_FREE)} k=<free_kb>\n` +
        "    add_roundbar_menu_item text=<free_text> not_focusable\n" +
        "    roundbar_menu_finish build_pause_parts=0\n}\n" +
        `script ${replaceScript(id)} {\n` +
        dialogOff +
        `    create_snazzy_dialog_box {title="Overwrite" text="Overwrite previous file?" text_dims=(400.0, 0.0) no_bg pad_back_script=${filesScript(id)} pad_back_params={name=<name>} buttons=[{font=small text="Yes" id=${FIRST_LINE} pad_choose_script=${writeScript(id)} pad_choose_params={name=<name> replace=<file>}} {font=small text="No" pad_choose_script=${filesScript(id)} pad_choose_params={name=<name>}}]}\n` +
        FIRST_LINE_FOCUS +
        "}\n" +
        `script ${writeScript(id)} {\n` +
        `    ${messageScript(id)} title="Saving..." text="Saving data.\\\\nPlease wait." busy\n` +
        "    wait 2 gameframes\n" +
        '    if ! GotParam replace {\n        replace = ""\n    }\n' +
        "    if PortedCareer_SaveCas name=<name> replace=<replace> {\n" +
        "        GetCurrentSkaterProfileIndex\n        SetSkaterProfileInfo player=<CurrentSkaterProfileIndex> params={file_name=<name>}\n" +
        "        PortedCareer_Save\n" +
        `        ${messageScript(id)} title="Successful" text="Save successful !"\n` +
        "    } else {\n" +
        `        ${messageScript(id)} title="Error !" text="Save failed !"\n` +
        "    }\n}\n";
    return page + runs + back + message + save;
}
const backFromKeyboard = (id: string): string => `${id}_cas_save_cancel`;
