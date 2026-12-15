// NOT ORIGINAL - (round T3CAS6) THPS3's General page of Create-a-Skater (Name, Hometown, Age, Sex, Height, Weight, Trick
// Style, Stance, Push Style) in a ported THPS3 career: a page of the career's Edit Skater (edit_skater_categories) whose
// rows are THPS3's - its words, order, values and ranges - on THUG2's information screen's rows (mainmenu_cas.qb
// edit_skater_info_add_item: a row's value beside it, Left / Right changing it, X on a text row its keyboard).
//
// Read from THPS3's own data (casmenu.qb):
//   - the rows: cas_general_children (text, id, link);
//   - what a row's link opens: attach_new_cas_multi_menu's keyboards (cas_name_keyboard_control: max_chars, the profile
//     field it sets) and attach_new_cas_general_menus' menus - a slider (cas_age_menu: lower / upper / delta, a number or
//     a global - cas_min_height...) or a list of choices (cas_sex_menu: each choice's text and the value it sets);
//   - the bodies (full_optionset_list): Sex sets body_type male / female, and THPS3 then gives the skater that body's
//     defaultprofile appearance (THPS3.exe 0x004BBEF0); a row shows the body's frontenddesc.
// What THPS3 shows for a value is its exe's (0x004BD260): Age a number or "Unknown" (-1), Height "%d ft. %d in." of
// round(height_scale x 72), Weight "%d pounds" of round(weight_scale x 180) - "---" for a pro -, Trick Style
// Street / All-around / Vert, Stance Regular / Goofy, Push Style Never Mongo / Always Mongo / Mongo on Switch (VALUE_TEXT).
// A height or weight stored is inches x 1/72 / pounds x 1/180 (0x004BBEF0), the body made again
// (career_cas_thps3_body.ts). THPS3's name check (check_for_neversoft_skaters - its Neversoft names once the weeatdirt
// code set give_neversoft_skaters): run on every change of the name typed, as THPS3's keyboard ran it (round T3CHEATS4;
// career_cas_thps3.ts neversoftNs, the keyboard's contents_changed_script - keyboard_qwerty.ts). The
// rows a pro can't change: LOCKED_ROWS (the row-enabled script).

import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { bodyShapeScript } from "./career_cas_thps3_body.ts";

export const KEYBOARDS_SCRIPT = "attach_new_cas_multi_menu";
export const MENUS_SCRIPT = "attach_new_cas_general_menus";
export const GENERAL_ROWS = "cas_general_children";

// (round T3CAS7) THPS3's submenus as its menus have them: a choice set as it's selected (an IsSelectedEventHandler -
// Trick Style, Stance, Push Style) or as it's chosen (a ChooseEventHandler that sets it - Sex); a slider's words beside
// its value (text="years") and whether choosing it goes back (a ChooseEventHandler: Height, Weight - not Age).
export interface Choice {
    text: string;
    value: string; // the value set (male, vert, never_mongo...)
    onSelect: boolean; // set as the selection lands on it
}
export type GeneralMenu =
    // (round T3CHEATS3) changed: the scripts its other ContentsChangedEventHandlers run (check_for_neversoft_skaters)
    | { kind: "keyboard"; field: string; max: number; title: string; changed: string[] }
    | {
          kind: "slider";
          field: string;
          lower: number | string;
          upper: number | string;
          delta: number;
          unit: string;
          chooseBack: boolean;
      }
    | { kind: "choice"; field: string; choices: Choice[] };

// A statement's `key=value` (the first after `from`).
const pick = (text: string, key: string): string | undefined =>
    new RegExp(`\\b${key}=("(?:[^"\\\\]|\\\\.)*"|[-A-Za-z0-9_.]+)`).exec(text)?.[1]?.replace(/^"(.*)"$/, "$1");

// The menus a General row can link, by id: THPS3's CreateAndAttachMenu statements in the two scripts.
export function readGeneralMenus(lines: readonly string[]): Map<string, GeneralMenu> {
    const out = new Map<string, GeneralMenu>();
    for (const line of lines) {
        if (!/^CreateAndAttachMenu\b/.test(line)) continue;
        const id = pick(line, "id");
        const type = pick(line, "type");
        if (id === undefined || type === undefined) continue;
        if (type.toLowerCase() === "keyboardcontrol") {
            const field = pick(line, "field_id");
            const max = Number(pick(line, "max_chars"));
            // (the handlers besides set_profile_data: THPS3 runs them as the text changes, the typed string given)
            const changed = [...line.matchAll(/type=ContentsChangedEventHandler target="([^"]+)"/gi)]
                .map((m) => m[1]!)
                .filter((t) => t.toLowerCase() !== "set_profile_data");
            if (field !== undefined && Number.isFinite(max))
                out.set(id.toLowerCase(), {
                    kind: "keyboard",
                    field,
                    max,
                    title: pick(line, "title_string") ?? "",
                    changed,
                });
            continue;
        }
        // (a vertical menu: its children, each from its `{type=` on)
        const children: string[] = [];
        for (const chunk of line.split(/\{type=/).slice(2)) {
            // (an element's event handlers - {type=showeventhandler...} - belong to the element before them)
            if (/^[a-z]*menuelement\b/i.test(chunk) || !children.length) children.push(chunk);
            else children[children.length - 1] += ` {type=${chunk}`;
        }
        const slider = children.find((c) => /^slidermenuelement\b/i.test(c));
        if (slider !== undefined) {
            const field = pick(slider, "field_id");
            const num = (s: string | undefined): number | string | undefined =>
                s === undefined ? undefined : /^-?[0-9.]+$/.test(s) ? Number(s) : s;
            const lower = num(pick(slider, "lower"));
            const upper = num(pick(slider, "upper"));
            const delta = Number(pick(slider, "delta") ?? 1);
            const unit = pick(slider, "text") ?? "";
            const chooseBack = /\{type=ChooseEventHandler\b/i.test(slider);
            if (field !== undefined && lower !== undefined && upper !== undefined)
                out.set(id.toLowerCase(), { kind: "slider", field, lower, upper, delta, unit, chooseBack });
            continue;
        }
        const choices: Choice[] = [];
        let field: string | undefined;
        for (const c of children) {
            const text = pick(c, "text");
            const value = pick(c, "select_if") ?? pick(c, "value");
            field ??= pick(c, "field_id");
            const onSelect = /\{type=IsSelectedEventHandler\b/i.test(c);
            if (text !== undefined && value !== undefined) choices.push({ text, value, onSelect });
        }
        if (field !== undefined && choices.length) out.set(id.toLowerCase(), { kind: "choice", field, choices });
    }
    return out;
}

export interface GeneralRow {
    id: string; // cas_name...
    text: string;
    menu: GeneralMenu;
}

// The page's rows (cas_general_children with the menu each links); `missing` gets a row whose link isn't read.
export function generalRows(
    children: qb.QbValue | undefined,
    names: ReadonlyMap<number, string>,
    menus: ReadonlyMap<string, GeneralMenu>,
    missing: string[],
): GeneralRow[] {
    const out: GeneralRow[] = [];
    if (!Array.isArray(children)) return out;
    for (const c of children) {
        if (!(c instanceof qb.Struct)) continue;
        const text = c.get("text");
        const id = c.get("id");
        const link = c.get("link");
        if (typeof text !== "string" || !(id instanceof qb.Name) || !(link instanceof qb.Name)) continue;
        const menu = menus.get(qb.nameText(link.value, names).toLowerCase());
        if (menu === undefined) {
            missing.push(text);
            continue;
        }
        out.push({ id: qb.nameText(id.value, names), text, menu });
    }
    return out;
}

// What THPS3 shows for a profile value (THPS3.exe 0x004BD260; it shows "Unknown" for anything else).
export const VALUE_TEXT: Readonly<Record<string, Readonly<Record<string, string>>>> = {
    trickstyle: { street: "Street", vert: "Vert" }, // (and All-around for a value no THPS3 data sets)
    stance: { goofy: "Goofy", regular: "Regular" },
    pushstyle: { mongo_when_switch: "Mongo on Switch", always_mongo: "Always Mongo", never_mongo: "Never Mongo" },
};
export const UNKNOWN = "Unknown";
export const PRO_WEIGHT = "---";
// height_scale / weight_scale per inch / pound as THPS3 multiplies (float 1/72, 1/180 - 0x004BBEF0)
export const PER_INCH = "0.0138888890";
export const PER_POUND = "0.00555555569";

export interface GeneralBody {
    type: string; // body_type value (male, female, demoness...)
    desc: string; // frontenddesc
    appearance: string; // defaultprofile (a global)
}

export const generalScript = (id: string): string => `${id}_cas_general`;
const valuesScript = (id: string): string => `${id}_cas_general_values`;
const changeScript = (id: string): string => `${id}_cas_general_change`;
const rowScript = (id: string): string => `${id}_cas_general_row`;
const keyboardScript = (id: string): string => `${id}_cas_general_keyboard`;
const keyboardDoneScript = (id: string): string => `${id}_cas_general_keyboard_done`;
const keyboardChangedScript = (id: string): string => `${id}_cas_general_keyboard_changed`;
const rowItem = (id: string, row: string): string => `${id}_cas_general_${row}`.toLowerCase();
// (round T3CAS7) a row's submenu (THPS3's slider / list), a choice's setting and its selection's
const subScript = (id: string): string => `${id}_cas_general_sub`;
const pickScript = (id: string): string => `${id}_cas_general_pick`;
const pickFocusScript = (id: string): string => `${id}_cas_general_pick_focus`;
const subItem = (id: string, k: number | "slider"): string => `${id}_cas_general_sub_${k}`;

const q = (s: string): string => `"${s.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
const ind = (text: string, n: number): string =>
    text
        .split("\n")
        .map((l) => (l.length ? " ".repeat(n) + l : l))
        .join("\n");

// The value text a row shows, into <value_<row>> (NeverScript lines of the values script).
function valueLines(row: GeneralRow, bodyPart: string, bodies: readonly GeneralBody[]): string {
    const v = `value_${row.id}`;
    const m = row.menu;
    const field = m.field.toLowerCase();
    if (m.kind === "keyboard") return `${v} = <${m.field}>`;
    if (field === "age")
        return `if (<age> = -1) {\n    ${v} = ${q(UNKNOWN)}\n} else {\n    FormatText textname=${v} "%a" a=<age>\n}`;
    if (field === "height")
        return `feet = (<inches> / 12)\nFormatText textname=${v} "%f ft. %i in." f=<feet> i=(<inches> - (<feet> * 12))`;
    if (field === "weight")
        return `if (<is_pro> = 1) {\n    ${v} = ${q(PRO_WEIGHT)}\n} else {\n    FormatText textname=${v} "%p pounds" p=<pounds>\n}`;
    if (field === "body_type") {
        const lines = [`${v} = ${q(UNKNOWN)}`];
        for (const b of bodies) lines.push(`if (<body_desc> = ${b.type}) {\n    ${v} = ${q(b.desc)}\n}`);
        void bodyPart;
        return lines.join("\n");
    }
    const texts = VALUE_TEXT[field];
    const lines = [`${v} = ${q(UNKNOWN)}`];
    for (const [value, text] of Object.entries(texts ?? {}))
        lines.push(`if (<${m.field}> = ${value}) {\n    ${v} = ${q(text)}\n}`);
    return lines.join("\n");
}

// A slider's bound as script text (a number, or the global THPS3 names - the set carries it).
const bound = (b: number | string): string => (typeof b === "number" ? String(b) : b);

// A slider's change on Left / Right in its submenu (NeverScript lines of the change script, run when <field> is the
// row's id).
function changeLines(id: string, row: GeneralRow): string {
    const m = row.menu;
    const field = m.field.toLowerCase();
    if (m.kind !== "slider") return "";
    const own = sliderValue(row);
    const step =
        `if GotParam left {\n    ${own} = (<${own}> - ${m.delta})\n    if (<${own}> < ${bound(m.lower)}) {\n        ${own} = ${bound(m.lower)}\n    }\n` +
        `} else {\n    ${own} = (<${own}> + ${m.delta})\n    if (<${own}> > ${bound(m.upper)}) {\n        ${own} = ${bound(m.upper)}\n    }\n}\n`;
    if (field === "height" || field === "weight") {
        const scale = field === "height" ? "height_scale" : "weight_scale";
        const per = field === "height" ? PER_INCH : PER_POUND;
        return (
            step +
            "GetPlayerAppearance player=<CurrentSkaterProfileIndex>\n" +
            `SetPlayerAppearance player=<CurrentSkaterProfileIndex> appearance_structure={<profile> ${scale}={scale=(<${own}> * ${per})}}\n` +
            `${bodyShapeScript(id)}\n` +
            "RefreshSkaterModel skater=0 profile=<CurrentSkaterProfileIndex>"
        );
    }
    return `${step}SetSkaterProfileInfo player=<CurrentSkaterProfileIndex> params={${m.field}=<${m.field}>}`;
}
// The local a slider's number is in (the values script's inches / pounds; the profile's field else).
function sliderValue(row: GeneralRow): string {
    const field = row.menu.field.toLowerCase();
    return field === "height" ? "inches" : field === "weight" ? "pounds" : row.menu.field;
}

// A choice set (NeverScript lines): the profile's field, or for Sex the body's whole appearance (THPS3.exe 0x004BBEF0)
// unless the skater has that body already.
function choiceSet(row: GeneralRow, c: Choice, bodies: readonly GeneralBody[]): string {
    if (row.menu.field.toLowerCase() !== "body_type")
        return `SetSkaterProfileInfo player=<CurrentSkaterProfileIndex> params={${row.menu.field}=${c.value}}`;
    const body = bodies.find((b) => b.type.toLowerCase() === c.value.toLowerCase());
    return body === undefined
        ? ""
        : `if (<body_desc> = ${body.type}) {\n} else {\n` +
              // (round T3LOAD2: put on as THPS3 puts an appearance on - 0x004B6090, the engine's career_cas_file.h)
              `    PortedCareer_ApplyAppearance player=<CurrentSkaterProfileIndex> appearance=${body.appearance}\n` +
              `    SetSkaterProfileInfo player=<CurrentSkaterProfileIndex> params={is_male=${body.desc.toLowerCase() === "female" ? 0 : 1}}\n` +
              "    RefreshSkaterModel skater=0 profile=<CurrentSkaterProfileIndex>\n}";
}
// The value a choice row holds now, as its choices' values are (Sex: the body's sex).
const choiceCurrent = (row: GeneralRow): string =>
    row.menu.field.toLowerCase() === "body_type" ? "<body_sex>" : `<${row.menu.field}>`;

// The page's scripts (NeverScript): the screen, its values, a row, Left / Right, the keyboard. `bodyPart`: the set's body
// part (its desc_id is the body type); `title`: the page's title script's way to it (pageScript) - here THPS3's
// is_locked test made again.
export function generalNs(
    id: string,
    rows: readonly GeneralRow[],
    bodyPart: string,
    bodies: readonly GeneralBody[],
    locks: Readonly<Record<string, readonly string[]>>,
    rowEnabled: string,
    titles: { locked: string; open: string },
    changedScripts: ReadonlyMap<string, string> = new Map(), // (round T3CHEATS3) a keyboard's changed script -> the port's
): string {
    const values =
        `script ${valuesScript(id)} {\n` +
        "    GetCurrentSkaterProfileIndex\n    GetSkaterProfileInfo player=<CurrentSkaterProfileIndex>\n" +
        "    GetPlayerAppearance player=<CurrentSkaterProfileIndex>\n" +
        // (height / weight: the appearance's scales as inches / pounds, rounded as THPS3 shows them)
        "    inches = 72.0\n    pounds = 180.0\n" +
        "    if StructureContains structure=<profile> height_scale {\n        inches = ((((<profile>.height_scale).scale) * 72.0) + 0.5)\n    }\n" +
        "    if StructureContains structure=<profile> weight_scale {\n        pounds = ((((<profile>.weight_scale).scale) * 180.0) + 0.5)\n    }\n" +
        "    CastToInteger inches\n    CastToInteger pounds\n" +
        // (the body type: the body part's desc_id; its sex the male / female body of the same frontenddesc)
        "    body_desc = none\n" +
        `    if StructureContains structure=<profile> ${bodyPart} {\n        body_desc = ((<profile>.${bodyPart}).desc_id)\n    }\n` +
        "    body_sex = male\n" +
        bodies
            .filter((b) => b.desc.toLowerCase() === "female")
            .map((b) => `    if (<body_desc> = ${b.type}) {\n        body_sex = female\n    }\n`)
            .join("") +
        rows.map((r) => ind(valueLines(r, bodyPart, bodies), 4)).join("\n") +
        `\n    return ${rows.map((r) => `value_${r.id}=<value_${r.id}>`).join(" ")} inches=<inches> pounds=<pounds> body_desc=<body_desc> body_sex=<body_sex>\n}\n`;
    const rowLines = rows.map((r) => {
        const lock = locks[r.id.toLowerCase()] ?? [];
        const common =
            `text=${q(r.text)} item_id=${rowItem(id, r.id)} tab=tab2 item_value_text=<value_${r.id}>` +
            (lock.length ? ` locks={${lock.map((l) => `locked_if_${l}`).join(" ")}}` : "");
        if (r.menu.kind === "keyboard")
            return (
                `    ${rowScript(id)} {${common} focus_params={top_row} unfocus_params={top_row} top_row ` +
                `pad_choose_script=${keyboardScript(id)} pad_choose_params={field=${r.menu.field} text=<${r.menu.field}> ` +
                `title=${q(r.menu.title)} max_length=${r.menu.max} focus=${rowItem(id, r.id)}}}`
            );
        // (round T3CAS7) X opens the row's submenu, as THPS3's row linked its menu
        return (
            `    ${rowScript(id)} {${common} focus_params={top_row} unfocus_params={top_row} top_row ` +
            `pad_choose_script=${subScript(id)} pad_choose_params={field=${r.id} focus=${rowItem(id, r.id)}}}`
        );
    });
    const screen =
        `script ${generalScript(id)} {\n` +
        pageHead(
            `    page_title = ${q(titles.open)}\n` +
                `    if GotParam is_locked {\n        if (<is_locked> = 1) {\n            page_title = ${q(titles.locked)}\n        }\n    }\n`,
            "{pad_back create_edit_skater_menu}",
        ) +
        `    ${valuesScript(id)}\n` +
        `${rowLines.join("\n")}\n` +
        "    skater:SwitchOffBoard\n    killskatercamanim all\n    cas_setup_rotating_camera\n    MakeSkaterGoto CasAI params={no_init}\n" +
        "    focus_data = {}\n    if GotParam focus {\n        focus_data = {child_id=<focus>}\n    }\n" +
        "    FireEvent type=focus target=current_menu data=<focus_data>\n" +
        PAGE_FOCUS +
        "}\n";
    const row =
        // (a row a pro can't change isn't focusable - the row-enabled script with its locks; edit_skater_info_add_item
        // takes it as THUG2's own info rows give it, `not_focusable=not_focusable`: its CreateScreenElement passes
        // <not_focusable> on - a bare flag isn't a parameter of that name, and the row stayed focusable)
        `script ${rowScript(id)} {\n    is_enabled = 1\n    if GotParam locks {\n        ${rowEnabled} <locks>\n    }\n` +
        "    if (<is_enabled> = 1) {\n        edit_skater_info_add_item <...>\n    } else {\n        edit_skater_info_add_item <...> not_focusable=not_focusable\n    }\n}\n";
    const sliders = rows.filter((r) => r.menu.kind === "slider");
    const choices = rows.filter((r) => r.menu.kind === "choice");
    // a slider's Left / Right in its submenu: the value stored, its number and words shown (THPS3's slider: "33 years")
    const change =
        `script ${changeScript(id)} {\n` +
        "    GetCurrentSkaterProfileIndex\n    GetSkaterProfileInfo player=<CurrentSkaterProfileIndex>\n" +
        `    ${valuesScript(id)}\n` +
        "    GetTags\n" +
        sliders.map((r) => `    if (<field> = ${r.id}) {\n${ind(changeLines(id, r), 8)}\n    }\n`).join("") +
        `    ${valuesScript(id)}\n` +
        sliders
            .map(
                (r) =>
                    `    if (<field> = ${r.id}) {\n        FormatText textname=shown "%n %u" n=<${sliderValue(r)}> u=<unit>\n    }\n`,
            )
            .join("") +
        "    SetScreenElementProps {id={<id> child=2} text=<shown>}\n" +
        "    GetStackedScreenElementPos X id={<id> child=2} offset=(11.0, 10.0)\n" +
        "    DoScreenElementMorph {time=0 id={<id> child=right_arrow} pos=<pos>}\n" +
        "    generic_menu_scroll_sideways_sound\n}\n";
    // (round T3CAS7) a row's submenu, as THPS3's row opened its menu (attach_new_cas_general_menus): a slider - its
    // number and words, Left / Right; X back where THPS3's slider chose (Height, Weight) - or a list of its choices, the
    // one the skater has selected, each set as THPS3 set it (as it's selected, or as it's chosen) and X back. Back: the
    // page, the row selected.
    const branch = (r: GeneralRow, body: string): string => `    if (<field> = ${r.id}) {\n${ind(body, 8)}\n    }\n`;
    const subRows = (r: GeneralRow): string => {
        const m = r.menu;
        const back = `pad_choose_params={focus=${rowItem(id, r.id)}}`;
        if (m.kind === "slider")
            return (
                `FormatText textname=sub_value "%n %u" n=<${sliderValue(r)}> u=${q(m.unit)}\n` +
                `edit_skater_info_add_item {text=${q(r.text)} item_id=${subItem(id, "slider")} tab=tab2 item_value_text=<sub_value> ` +
                `pad_choose_script=${m.chooseBack ? generalScript(id) : "nullscript"} ${back} ` +
                `pad_right_script=${changeScript(id)} pad_left_script=${changeScript(id)} ` +
                `pad_right_params={field=${r.id} unit=${q(m.unit)}} pad_left_params={field=${r.id} unit=${q(m.unit)} left}}\n` +
                `child = ${subItem(id, "slider")}`
            );
        if (m.kind !== "choice") return "";
        const lines = [`child = ${subItem(id, 0)}`];
        m.choices.forEach((c, k) => {
            lines.push(
                `edit_skater_info_add_item {text=${q(c.text)} item_id=${subItem(id, k)} tab=tab2 top_row ` +
                    `focus_script=${pickFocusScript(id)} focus_params={top_row field=${r.id} index=${k}${c.onSelect ? " select" : ""}} ` +
                    `unfocus_params={top_row} pad_choose_script=${pickScript(id)} ` +
                    `pad_choose_params={field=${r.id} index=${k} focus=${rowItem(id, r.id)} back}}`,
                `if (${choiceCurrent(r)} = ${c.value}) {\n    child = ${subItem(id, k)}\n}`,
            );
        });
        return lines.join("\n");
    };
    const sub =
        `script ${subScript(id)} {\n` +
        [...sliders, ...choices].map((r) => branch(r, `sub_title = ${q(r.text)}`)).join("") +
        pageHead("", "{pad_back " + generalScript(id) + " params={focus=<focus>}}", "<sub_title>") +
        `    ${valuesScript(id)}\n` +
        [...sliders, ...choices].map((r) => branch(r, subRows(r))).join("") +
        "    FireEvent type=focus target=current_menu data={child_id=<child>}\n" +
        PAGE_FOCUS +
        "}\n";
    const pick =
        `script ${pickScript(id)} {\n` +
        "    GetCurrentSkaterProfileIndex\n    GetSkaterProfileInfo player=<CurrentSkaterProfileIndex>\n" +
        `    ${valuesScript(id)}\n` +
        choices
            .map((r) =>
                branch(
                    r,
                    (r.menu.kind === "choice" ? r.menu.choices : [])
                        .map((c, k) => `if (<index> = ${k}) {\n${ind(choiceSet(r, c, bodies), 4)}\n}`)
                        .join("\n"),
                ),
            )
            .join("") +
        `    if GotParam back {\n        ${generalScript(id)} focus=<focus>\n    }\n}\n` +
        `script ${pickFocusScript(id)} {\n    edit_skater_info_focus <...>\n` +
        `    if GotParam select {\n        ${pickScript(id)} <...>\n    }\n}\n`;
    // (round T3CHEATS4) THPS3's other handlers of a keyboard (its Neversoft names: ContentsChangedEventHandler) run as
    // the text changes, the text typed so far given (string=): the on-screen keyboard's contents_changed_script
    // (keyboard_qwerty.ts contentsChangedKeyboard), the row's field its parameter
    const changedRows = rows
        .filter((r) => r.menu.kind === "keyboard")
        .map((r) => ({
            field: r.menu.field,
            scripts: (r.menu.kind === "keyboard" ? r.menu.changed : [])
                .map((t) => changedScripts.get(t.toLowerCase()))
                .filter((t): t is string => t !== undefined),
        }))
        .filter((r) => r.scripts.length > 0);
    const keyboard =
        `script ${keyboardScript(id)} {\n` +
        "    FireEvent type=unfocus target=cas_category_menu\n    DestroyScreenElement id=current_menu_anchor\n    wait 1 frame\n" +
        "    create_onscreen_keyboard {\n        text=<text>\n        keyboard_title=<title>\n        min_length=0\n        max_length=<max_length>\n" +
        "        text_to_change=<field>\n        focus=<focus>\n" +
        (changedRows.length
            ? `        contents_changed_script=${keyboardChangedScript(id)}\n        contents_changed_params={text_to_change=<field>}\n`
            : "") +
        `        keyboard_done_script=${keyboardDoneScript(id)}\n        keyboard_cancel_script=${keyboardDoneScript(id)}\n        allow_cancel\n    }\n}\n` +
        `script ${keyboardDoneScript(id)} {\n` +
        "    GetTextElementString id=keyboard_current_string\n    GetCurrentSkaterProfileIndex\n" +
        rows
            .filter((r) => r.menu.kind === "keyboard")
            .map(
                (r) =>
                    `    if (<text_to_change> = ${r.menu.field}) {\n        SetSkaterProfileInfo player=<CurrentSkaterProfileIndex> params={${r.menu.field}=<string>}\n    }\n`,
            )
            .join("") +
        `    destroy_onscreen_keyboard\n    ${generalScript(id)} focus=<focus>\n}\n` +
        (changedRows.length
            ? `script ${keyboardChangedScript(id)} {\n` +
              changedRows
                  .map(
                      (r) =>
                          `    if (<text_to_change> = ${r.field}) {\n` +
                          r.scripts.map((t) => `        ${t} string=<string>\n`).join("") +
                          "    }\n",
                  )
                  .join("") +
              "}\n"
            : "");
    return values + screen + row + change + sub + pick + keyboard;
}

// A page's screen up to its rows (NeverScript lines): the menu put away, THUG2's information screen's container and
// menu, `title` (lines setting <page_title>, or a title expression), `back` the menu's pad_back.
export function pageHead(titleLines: string, back: string, title = "<page_title>"): string {
    return (
        "    dialog_box_exit\n" +
        "    if ScreenElementExists id=cas_category_menu {\n        FireEvent type=unfocus target=cas_category_menu\n    }\n" +
        "    kill_cas_pull_back_camera\n" +
        "    if ObjectExists id=current_menu_anchor {\n        DestroyScreenElement id=current_menu_anchor\n    }\n" +
        "    SetScreenElementLock id=root_window off\n" +
        "    CreateScreenElement {\n        type=ContainerElement\n        parent=root_window\n        id=edit_skater_info_menu\n        just=[top left]\n    }\n" +
        "    AssignAlias id=edit_skater_info_menu alias=current_menu_anchor\n" +
        "    GetCurrentSkaterProfileIndex\n    GetSkaterProfileInfo player=<CurrentSkaterProfileIndex>\n" +
        titleLines +
        `    build_theme_sub_title title=${title} add_tab add_bar\n` +
        "    CreateScreenElement {\n        type=VMenu\n        parent=current_menu_anchor\n        id=edit_skater_info_vmenu\n" +
        "        pos=(70.0, 127.0)\n        just=[left top]\n        event_handlers=[\n" +
        `            {pad_back generic_menu_pad_back_sound}\n            ${back}\n` +
        "            {pad_up generic_menu_up_or_down_sound params={up}}\n            {pad_down generic_menu_up_or_down_sound params={down}}\n" +
        "        ]\n    }\n" +
        "    AssignAlias id=edit_skater_info_vmenu alias=current_menu\n" +
        '    create_helper_text {helper_text_elements=[{text="\\\\b7/\\\\b4=Select"} {text="\\\\b6/\\\\b5=Adjust"} {text="\\\\bn=Back"} {text="\\\\bm=Accept"}]}\n'
    );
}
// The Create-a-Skater page tabs focused again after a page is made (as the General page was).
export const PAGE_FOCUS =
    "    if ScreenElementExists id=cas_category_menu {\n        wait 2 gameframes\n        FireEvent type=focus target=cas_category_menu\n        update_cas_category_menu\n    }\n";
