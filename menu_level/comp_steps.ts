// A ported competition's own sequences (round COMPS) - the steps of its game's competition flow, run where THUG2's
// competition goal (goal_competition.qb) reaches the same point.
//
// A converter gives a competition goal `comp_steps` - {<step>=<script> ...}: each step a script of the level's career
// .qb that runs the source game's sequence with the level's parameters (THPS3's: thps3_career.ts COMP_FLOW - its game
// flow calls CompIntroSequence2, Comp_Wait_RunStart_Setup, CompEndRun, CompEndRun_Leaders, CompEndRun_LeadersDone and
// CompEndSequence_1st / _2nd / _3rd / _Lose with each level's <x>CompParams: the judges' cameras and the level's hook
// scripts). A goal without `comp_steps` (THPS4's competitions - their flow is their own ported goal scripts; THUG2's)
// is left as THUG2 runs it. The steps, where THPS3's StandardGameFlow / GameFlow_StartRun run them:
//   intro       the rules' fly-over (StartRunScript -> CompIntroSequence): only when the level has been loaded since it
//               last ran - THPS3.exe's ShouldRunIntroScript (0x00422AD0) is set by a level's load (0x00438BA0) and by
//               ReinsertSkaters, never by Retry (0x0043A610 restarts the game flow alone): a retried competition goes
//               straight to its first heat's start, as THUG2's classic retry skips the run's intro
//   heat_start  each heat's start (GameFlow_StartRun: StartCompetitionRun, the wait at the start - "First Run",
//               X to go on -, then ResetSkaters): THUG2's activate (the first heat) and the next heat in
//               goal_comp_expire2, the camera's animation and the messages stopped first (GameFlow_StartRun's PlaySkaterCamAnim stop
//               and KillMessages - the intro's "Competition Rules" title is held until taken away),
//               the competition's clock stopped meanwhile, the pause menu closed off (THPS3's
//               DisablePause) and the skater's input given back after the reset (THPS3's skater reset, 0x0049BEE0,
//               enables it: 0x0049BA30(1, 1) - no script of THPS3's does) and the run clock started again (the rest of
//               GameFlow_StartRun: ResetClock, UnpauseClock - the heat's wait script, FreezeSkaterTemp, and the judges'
//               SkaterJudgedAnims_Idle stop it with PauseClock; round T3COMP: without it heats 2 and 3 never counted down)
//   judged      the judges' fly-by while the run's scores are given (New_Judge_screen_gameflow's task): before
//               EndCompetitionRun, unless the competition was ended (END COMPETITION - THPS3's CompetitionEnded branch
//               shows the standings alone)
//   leaders     the skater before the judges while the standings are up (leader_screen_gameflow): when THUG2's
//               standings come (goal_comp_add_leader_board after goal_comp_scores_done) - that script is the engine's,
//               spawned without the goal's parameters, so the step's script is kept in a global for it
//   leaders_done the standings closed (leader_screen_gameflow_task's end): after the run's comp_continue
//   end_1 / end_2 / end_3 / end_lose  the final results (GameFlow_End -> placing_screen): in place of the career's
//               speech box (ported_career_comp_results)
import { exitWith } from "thug2-level-converter-core/lib/cli.ts";

export const INTRO_DUE_GLOBAL = "ported_career_comp_intro_due";
export const LEADERS_GLOBAL = "ported_career_comp_leaders";
export const STEP_SCRIPT = "ported_career_comp_step";
export const FIRST_HEAT_SCRIPT = "ported_career_comp_first_heat";

// The statements that run the goal's `step` (in a script with the goal's parameters), indented by `indent`.
// (stepRun: where comp_steps is known to be there)
export function stepRun(step: string, indent: string): string {
    return (
        `${indent}if StructureContains structure=<comp_steps> ${step} {\n` +
        `${indent}    ${STEP_SCRIPT} step_script=(<comp_steps>.${step})\n${indent}}\n`
    );
}
export function stepCall(step: string, indent: string): string {
    return `${indent}if GotParam comp_steps {\n${stepRun(step, `${indent}    `)}${indent}}\n`;
}
const indented = (text: string, indent: string): string =>
    text
        .split("\n")
        .map((line) => (line ? indent + line : line))
        .join("\n");

// The competition's step scripts (in goal_competition.qb, which only a ported career loads).
export const STEP_SCRIPTS = `script ${STEP_SCRIPT} {
    printf "ported career: a step of the competition's own flow"
    <step_script>
}
script ${FIRST_HEAT_SCRIPT} {
    wait 1 gameframe
    GoalManager_PauseCompetition name=<goal_id>
    kill_start_key_binding
    change ${LEADERS_GLOBAL}=none
    if StructureContains structure=<comp_steps> leaders {
        change ${LEADERS_GLOBAL}=(<comp_steps>.leaders)
    }
    if (${INTRO_DUE_GLOBAL} = 1) {
        change ${INTRO_DUE_GLOBAL}=0
${stepRun("intro", "        ")}    }
    KillSkaterCamAnim all
    kill_panel_messages
${stepRun("heat_start", "    ")}    ResetSkaters node_name=<restart_node>
    EnablePlayerInput
    UnPauseClock
    restore_start_key_binding
    GoalManager_UnPauseCompetition name=<goal_id>
    RunStarted
}
`;

// The script `name`'s text in `text` (from its `script <name> {` line to the next script's): [start, end].
function scriptSpan(text: string, name: string): [number, number] {
    const head = new RegExp(`^script ${name} \\{[^\\n]*\\n`, "gm");
    const at = [...text.matchAll(head)];
    if (at.length !== 1) exitWith(`goal_competition.qb: ${name} not found once`);
    const start = at[0]!.index;
    const next = text.slice(start + at[0]![0].length).search(/^script /m);
    return [start, next < 0 ? text.length : start + at[0]![0].length + next];
}
function inScript(text: string, name: string, change: (body: string) => string): string {
    const [start, end] = scriptSpan(text, name);
    return text.slice(0, start) + change(text.slice(start, end)) + text.slice(end);
}
function replaceIn(
    body: string,
    pattern: RegExp,
    count: number,
    replace: (m: RegExpExecArray) => string,
    what: string,
): string {
    const at = [...body.matchAll(pattern)];
    if (at.length !== count)
        exitWith(`goal_competition.qb: ${what} not found ${count === 1 ? "once" : `${count} times`}`);
    return body.replace(pattern, (...m: unknown[]) => replace(m as unknown as RegExpExecArray));
}

const RUN_STARTED = /^( *)Skater:RunStarted *\n/gm;
const END_RUN = /^( *)EndCompetitionRun *\n/gm;
const NEXT_RUN = /^( *)StartCompetitionRun *\n/gm;
const CONTINUE = /^( *)WaitForEvent type=comp_continue *\n/gm;
const SCORES_DONE = /^( *)WaitForEvent type=goal_comp_scores_done *\n/gm;
const HAND_BRAKE = /^( *)MakeSkaterGoto HandBrake *\n/gm;

export function addCompSteps(text: string): string {
    // the first heat: after THUG2's activate has started the competition and its first run
    text = inScript(text, "goal_comp_activate", (body) =>
        replaceIn(
            body,
            RUN_STARTED,
            1,
            (m) =>
                `${m[0]}${m[1]}if GotParam comp_steps {\n${m[1]}    SpawnSkaterScript ${FIRST_HEAT_SCRIPT} params=<...>\n${m[1]}}\n`,
            "goal_comp_activate's Skater:RunStarted",
        ),
    );
    text = inScript(text, "goal_comp_expire2", (body) => {
        // the judges (both branches: the final heat's and the others'), then the standings closed
        body = replaceIn(
            body,
            END_RUN,
            2,
            (m) => `${m[1]}if ! CompetitionEnded {\n${indented(stepCall("judged", "    "), m[1]!)}${m[1]}}\n${m[0]}`,
            "goal_comp_expire2's EndCompetitionRun",
        );
        let first = true;
        let seen = 0;
        body = body.replace(CONTINUE, (all: string, indent: string) => {
            seen++;
            // (each branch's first comp_continue: the run's scores and standings; the final branch's second is the
            // results')
            const run = first;
            first = false;
            return run || seen === 3 ? all + stepCall("leaders_done", indent) : all;
        });
        if (seen !== 3) exitWith("goal_competition.qb: goal_comp_expire2's comp_continue waits not found 3 times");
        // the next heat's start: after its StartCompetitionRun, the skater reset again as THPS3's GameFlow_StartRun does
        return replaceIn(
            body,
            NEXT_RUN,
            1,
            (m) =>
                `${m[0]}${m[1]}if GotParam comp_steps {\n${m[1]}    kill_start_key_binding\n${m[1]}    KillSkaterCamAnim all\n${m[1]}    kill_panel_messages\n` +
                `${indented(stepRun("heat_start", "    "), m[1]!)}` +
                `${m[1]}    ResetSkaters node_name=<restart_node>\n${m[1]}    EnablePlayerInput\n${m[1]}    UnPauseClock\n` +
                `${m[1]}    restore_start_key_binding\n${m[1]}}\n`,
            "goal_comp_expire2's StartCompetitionRun",
        );
    });
    text = inScript(text, "goal_comp_add_leader_board", (body) =>
        replaceIn(
            body,
            SCORES_DONE,
            1,
            (m) =>
                `${m[0]}${m[1]}if (${LEADERS_GLOBAL} = none) {\n${m[1]}} else {\n` +
                `${m[1]}    SpawnSkaterScript ${STEP_SCRIPT} params={step_script=${LEADERS_GLOBAL}}\n${m[1]}}\n`,
            "goal_comp_add_leader_board's goal_comp_scores_done wait",
        ),
    );
    // a competition left (won, lost, retried): the skater's input back - its sequences freeze him (THPS3's skater
    // reset gives it back) -, the run clock going again (they pause it: THPS3's next run's start unpaused it), the step
    // scripts stopped
    text = inScript(text, "goal_comp_deactivate", (body) =>
        replaceIn(
            body,
            HAND_BRAKE,
            1,
            (m) =>
                `${m[0]}${m[1]}if GotParam comp_steps {\n${m[1]}    KillSpawnedScript name=${FIRST_HEAT_SCRIPT}\n` +
                `${m[1]}    KillSpawnedScript name=${STEP_SCRIPT}\n${m[1]}    Skater:EnablePlayerInput\n${m[1]}    UnPauseClock\n${m[1]}}\n`,
            "goal_comp_deactivate's MakeSkaterGoto HandBrake",
        ),
    );
    // (before the decompiled file's closing __register_checksums__ line, when it has one)
    const names = text.search(/^__register_checksums__ /m);
    if (names < 0) return `${text.replace(/\n*$/, "\n")}${STEP_SCRIPTS}`;
    return text.slice(0, names) + STEP_SCRIPTS + text.slice(names);
}

// ported_career_comp_results' part: the final results as the goal's end_<place> step, when it has one - then the
// results' actions (ported_career_comp_results_done) - in place of the career's speech box.
export const RESULTS_STEP = `    GoalManager_GetGoalParams name=<goal_id>
    end_step = none
    if GotParam comp_steps {
        if (<place> = 1) {
            if StructureContains structure=<comp_steps> end_1 {
                end_step = (<comp_steps>.end_1)
            }
        }
        if (<place> = 2) {
            if StructureContains structure=<comp_steps> end_2 {
                end_step = (<comp_steps>.end_2)
            }
        }
        if (<place> = 3) {
            if StructureContains structure=<comp_steps> end_3 {
                end_step = (<comp_steps>.end_3)
            }
        }
        if (<place> = 0) {
            if StructureContains structure=<comp_steps> end_lose {
                end_step = (<comp_steps>.end_lose)
            }
        }
    }
    if (<end_step> = none) {
    } else {
        printf "ported career: the competition's final results - its own sequence"
        ${STEP_SCRIPT} step_script=<end_step>
        KillSkaterCamAnim all
        ported_career_comp_results_done goal_id=<goal_id> place=<place>
        return
    }
`;
