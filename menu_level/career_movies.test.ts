import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { RUNS } from "./career_menu.ts";
import { careerMovies, MOVIES_SCRIPTS } from "./career_movies.ts";

// (THPS3's movies.qb, as NeverScript gives it - cut down: a row of each kind)
const MOVIES_NS = `script _PlayAllMovies {
    playmovie_script "movies\\\\THPS3" waitforfinish 
    if GetGlobalFlag Flag=MOVIE_UNLOCKED_HAWK {
        playmovie_script "movies\\\\tony" waitforfinish 
    } 
} 
script movies_menu_create {
    DestroyElement id=movies_menu 
    createmenu {type=verticalmenu id=movies_menu x=150.0 y=90.0 children=[{type=textmenuelement auto_id text="Movies" static dont_gray drawer=title} {type=scrollingmenu id=movies_scrolling_menu num_visible=10 children=[{type=textmenuelement id=Movie_THPS3 text="THPS3 Intro" target="playmovie_script" params={"movies\\\\THPS3"}} {type=textmenuelement id=Movie_Hawk text="Tony Hawk" target="playmovie_script" params={"movies\\\\tony"}} {type=textmenuelement id=Movie_Slater text="Slater" target="playmovie_script" params={"movies\\\\slater"}} {type=textmenuelement id=Movie_PlayAllMovies text="Play Unlocked Movies" target="PlayAllMovies"} {type=textmenuelement id=movies_menu_done text="Done" target="go_back" params={id=movies_menu}}]} {type=textmenuelement auto_id text=" " static lock_layout y=222}]} 
    MaybeMakeStatic ElementId=Movie_Hawk Flag=MOVIE_UNLOCKED_HAWK 
    MaybeDestroy ElementId=Movie_Slater Flag=MOVIE_UNLOCKED_SLATER 
    attachchild parent=contain1 child=movies_menu 
} 
`;

test("THPS3's movies screen - its rows, locked and hidden ones, Play Unlocked Movies (round T3CHEATS3)", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "movies-"));
    try {
        fs.writeFileSync(path.join(dir, "movies.qb"), "");
        const m = careerMovies("THPS3", dir, () => MOVIES_NS, [{ bit: 7, flag: "UNUSED" }]);
        assert.ok(m !== undefined);
        assert.equal(m.title, "Movies");
        assert.deepEqual(m.rows, [
            { text: "THPS3 Intro", movie: "movies\\THPS3" },
            { text: "Tony Hawk", movie: "movies\\tony", lockedUnless: "MOVIE_UNLOCKED_HAWK" },
            { text: "Slater", movie: "movies\\slater", hiddenUnless: "MOVIE_UNLOCKED_SLATER" },
            { text: "Play Unlocked Movies", all: true },
        ]);
        assert.deepEqual(m.all, [{ movie: "movies\\THPS3" }, { movie: "movies\\tony", flag: "MOVIE_UNLOCKED_HAWK" }]);
        assert.match(m.entry, /^ movies_menu=\{title="Movies" rows=\[\{text="THPS3 Intro" movie="movies\\\\THPS3"\}/);
        assert.equal(
            careerMovies("THPS4", dir, () => MOVIES_NS, []),
            undefined,
        );
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("the career menu runs movies; its scripts play and come back to the screen", () => {
    assert.ok(RUNS.has("movies"));
    assert.match(MOVIES_SCRIPTS, /script ported_career_movies_play \{[\s\S]*?PlayMovie <movie>\n/);
    assert.match(MOVIES_SCRIPTS, /PortedCareer_GetFlag flag=\(<row>\.locked_unless\)/);
});
