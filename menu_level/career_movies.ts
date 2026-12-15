// NOT ORIGINAL - (round T3CHEATS3, D-91) a ported career's movies screen: THPS3's Options > movies (optionsmenu.qb
// options_main_menu's `link=movies_menu` row), read from its own movies.qb:
//   - movies_menu_create's menu: the title (its static first row), each row's text and the movie its playmovie_script
//     plays ("movies\THPS3"), Play Unlocked Movies (target PlayAllMovies) and Done (go_back);
//   - its MaybeMakeStatic rows (shown, not choosable until the flag is set: the pros' movies, Pro Bails, the Gearbox
//     Tribute) and MaybeDestroy rows (not shown until the flag is set: the secret skaters' movies);
//   - _PlayAllMovies (PlayAllMovies' spawned script): the movies in its order, each `if GetGlobalFlag Flag=<f>` the
//     flag it waits for - one played after the other.
// A flag is the career's (the save import's name of the bit - its global_flags -, else the constant's own name, as the
// cheats' translation names them - career_cheats.ts). The movies play through PlayMovie with the career's movie source
// (its game's own: data\movies\bik\thps3_<name> - the converter brings Data\MOVIES\<name>.mpg into the overlay; the
// engine's FFmpeg codec plays MPEG program streams - src/media_ffmpeg/ffmpeg_playback.h). A statement of the screen's
// scripts the port doesn't know: the screen isn't made (reported).

import * as fs from "node:fs";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import type { Decompile } from "./career_cas.ts";
import { scriptBodies } from "./career_cas_thps3.ts";
import { readSources } from "./career_cheats.ts";

const MOVIES_QB = "movies.qb";
const MENU_CREATE = "movies_menu_create";
const PLAY_ALL = "_playallmovies";
const PLAY = "playmovie_script";

export interface MovieRow {
    text: string;
    movie?: string; // the movie played ("movies\\tony")
    all?: boolean; // Play Unlocked Movies
    lockedUnless?: string; // MaybeMakeStatic's flag (the career's)
    hiddenUnless?: string; // MaybeDestroy's flag
}
export interface CareerMovies {
    title: string;
    rows: MovieRow[];
    all: { movie: string; flag?: string }[];
    entry: string; // the career entry's movies_menu={...}
    report: string[];
}

const q = (s: string): string => `"${s.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
const pick = (text: string, key: string): string | undefined =>
    new RegExp(`\\b${key}=("(?:[^"\\\\]|\\\\.)*"|[-A-Za-z0-9_.]+)`).exec(text)?.[1]?.replace(/^"(.*)"$/, "$1");
// (NeverScript's string escapes: "movies\\THPS3" -> movies\THPS3)
const nsString = (s: string): string => s.replaceAll("\\\\", "\\");

export function careerMovies(
    game: string,
    folder: string,
    decompile: Decompile,
    globalFlags: readonly { bit: number; flag: string }[],
): CareerMovies | undefined {
    if (game.toUpperCase() !== "THPS3" || !fs.existsSync(folder)) return undefined;
    const file = findCaseless(folder, MOVIES_QB);
    if (file === null) return undefined;
    const src = readSources(folder);
    const bodies = scriptBodies(decompile(fs.readFileSync(file), MOVIES_QB));
    const create = bodies.get(MENU_CREATE);
    if (create === undefined) return undefined;
    const report: string[] = [];
    // (a flag constant's career flag: the save import's name of its bit, else the constant's own name)
    const flagOf = (constant: string): string => {
        const bit = src.ints.get(qb.checksum(constant));
        return (bit === undefined ? undefined : globalFlags.find((f) => f.bit === bit)?.flag) ?? constant;
    };
    const menu = create.find((l) => /^createmenu\b/i.test(l));
    if (menu === undefined) return undefined;
    const elements = [...menu.matchAll(/\{type=textmenuelement ([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/gi)].map((m) => m[1]!);
    let title = "Movies";
    const rows: MovieRow[] = [];
    const ids = new Map<string, MovieRow>();
    const unknown: string[] = [];
    for (const e of elements) {
        const text = pick(e, "text") ?? "";
        const id = pick(e, "id");
        const target = pick(e, "target")?.toLowerCase();
        if (/\bstatic\b/.test(e) && target === undefined) {
            if (/drawer=title/.test(e)) title = text;
            continue; // (the title, the spacer)
        }
        let row: MovieRow | undefined;
        if (target === PLAY) {
            const movie = /params=\{"((?:[^"\\]|\\.)*)"\}/.exec(e)?.[1];
            if (movie !== undefined) row = { text, movie: nsString(movie) };
        } else if (target === "playallmovies") row = { text, all: true };
        else if (target === "go_back") continue; // (Done: the screen's way back)
        if (row === undefined) {
            unknown.push(`${id ?? text}: target ${target ?? "none"}`);
            continue;
        }
        rows.push(row);
        if (id !== undefined) ids.set(id.toLowerCase(), row);
    }
    for (const line of create) {
        const m = /^(MaybeMakeStatic|MaybeDestroy) ElementId=(\w+) Flag=(\w+)/i.exec(line);
        if (m === null) {
            if (!/^(DestroyElement|createmenu|attachchild)\b/i.test(line) && line !== "") unknown.push(line);
            continue;
        }
        const row = ids.get(m[2]!.toLowerCase());
        if (row === undefined) {
            unknown.push(`${m[1]} of no row: ${m[2]}`);
            continue;
        }
        if (m[1]!.toLowerCase() === "maybemakestatic") row.lockedUnless = flagOf(m[3]!);
        else row.hiddenUnless = flagOf(m[3]!);
    }
    // Play Unlocked Movies: _PlayAllMovies' order and flags
    const all: { movie: string; flag?: string }[] = [];
    let flag: string | undefined;
    for (const line of bodies.get(PLAY_ALL) ?? []) {
        const cond = /^if GetGlobalFlag Flag=(\w+) \{$/i.exec(line);
        const play = /^playmovie_script "((?:[^"\\]|\\.)*)"/i.exec(line);
        if (cond !== null) flag = flagOf(cond[1]!);
        else if (play !== null)
            all.push(flag === undefined ? { movie: nsString(play[1]!) } : { movie: nsString(play[1]!), flag });
        else if (line === "}") flag = undefined;
        else if (line !== "") unknown.push(`${PLAY_ALL}: ${line}`);
    }
    if (unknown.length) {
        report.push(`its movies screen not made - not known: ${unknown.join("; ")}`);
        return { title, rows, all, entry: "", report };
    }
    const rowText = (r: MovieRow): string =>
        `{text=${q(r.text)}` +
        (r.movie !== undefined ? ` movie=${q(r.movie)}` : "") +
        (r.all ? " all" : "") +
        (r.lockedUnless !== undefined ? ` locked_unless=${r.lockedUnless}` : "") +
        (r.hiddenUnless !== undefined ? ` hidden_unless=${r.hiddenUnless}` : "") +
        "}";
    const allText = all.map((a) => `{movie=${q(a.movie)}${a.flag !== undefined ? ` flag=${a.flag}` : ""}}`).join(" ");
    const entry = ` movies_menu={title=${q(title)} rows=[${rows.map(rowText).join(" ")}] all=[${allText}]}`;
    report.push(
        `its movies screen: ${rows.length} rows (${rows.filter((r) => r.lockedUnless !== undefined).length} shown locked, ` +
            `${rows.filter((r) => r.hiddenUnless !== undefined).length} hidden until their flag), Play Unlocked Movies ${all.length} movies`,
    );
    return { title, rows, all, entry, report };
}

// The screen (the career menu's movies row - ported_careers.ts ported_career_menu_row): its rows as THPS3 showed them,
// a movie chosen played (PlayMovie: the career's own movie), back to the screen; Play Unlocked Movies each movie whose
// flag is set, in order.
export const MOVIES_SCRIPTS = `script ported_career_movies_menu {
    ported_career_active_index
    if ! GotParam index {
        ported_career_menu_reopen
        return
    }
    movies = ((ported_careers [<index>]).movies_menu)
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    make_new_roundbar_menu title=(<movies>.title) pos=(130.0, 100.0) spacing=6 pad_back_script=generic_menu_pad_back pad_back_params={callback=ported_career_menu_reopen} vmenu_id=newfe_ported_career_vmenu
    rows = (<movies>.rows)
    GetArraySize <rows>
    i = 0
    while {
        row = (<rows> [<i>])
        shown = 1
        if StructureContains structure=<row> hidden_unless {
            if ! PortedCareer_GetFlag flag=(<row>.hidden_unless) {
                shown = 0
            }
        }
        if (<shown> = 1) {
            open = 1
            if StructureContains structure=<row> locked_unless {
                if ! PortedCareer_GetFlag flag=(<row>.locked_unless) {
                    open = 0
                }
            }
            if (<open> = 0) {
                add_roundbar_menu_item text=(<row>.text) not_focusable
            } else {
                if StructureContains structure=<row> all {
                    add_roundbar_menu_item text=(<row>.text) pad_choose_script=ported_career_movies_play_all
                } else {
                    add_roundbar_menu_item text=(<row>.text) pad_choose_script=ported_career_movies_play pad_choose_params={movie=(<row>.movie)}
                }
            }
        }
        i = (<i> + 1)
    } repeat <array_size>
    roundbar_menu_finish build_pause_parts=0
}
script ported_career_movies_play {
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    PlayMovie <movie>
    ported_career_movies_menu
}
script ported_career_movies_play_all {
    ported_career_active_index
    if ObjectExists id=current_menu_anchor {
        DestroyScreenElement id=current_menu_anchor
    }
    all = ((ported_careers [<index>]).movies_menu.all)
    GetArraySize <all>
    i = 0
    while {
        one = (<all> [<i>])
        play = 1
        if StructureContains structure=<one> flag {
            if ! PortedCareer_GetFlag flag=(<one>.flag) {
                play = 0
            }
        }
        if (<play> = 1) {
            PlayMovie (<one>.movie)
        }
        i = (<i> + 1)
    } repeat <array_size>
    ported_career_movies_menu
}
`;
