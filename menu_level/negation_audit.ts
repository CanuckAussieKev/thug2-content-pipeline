// Negations in compiled THUG2 scripts (round T3LOAD3): NeverScript negates with `!` (token 0x39); `NOT` is no keyword
// of it - `if NOT X` compiles to a call of a script named NOT (a name token with the checksum of "NOT"), which never
// negates anything (round T3LOAD2 found 31 such conditions in the THPS3 career's CAS). This counts, over every .qb
// under the folders given, the real negations and the names NOT - and over every script unpacked to TypeScript (.ts:
// `!(...)` and `NOT(...)`, how the translator writes them); `notNames` is what make_menu_level refuses.
//
//   node tools/pipeline/run.ts menu_level/negation_audit.ts <folder>...
import * as fs from "node:fs";
import * as path from "node:path";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { exitWith, isMain } from "thug2-level-converter-core/lib/cli.ts";

const NOT_NAME = qb.checksum("NOT"); // (checksums ignore case: not / Not alike)

export interface NegationCount {
    negations: number; // 0x39 tokens
    notNames: number; // name tokens (0x16) with NOT's checksum
}

// THUG2's .qb (random tokens with weights); a file that doesn't read is counted as nothing and returned in `unread`.
export function countNegations(data: Uint8Array): NegationCount {
    const count: NegationCount = { negations: 0, notNames: 0 };
    for (const [, t, payload] of qb.tokens(data, qb.RANDOM_WEIGHTS.thug2)) {
        if (t === 0x39) count.negations++;
        else if (t === 0x16 && payload.length === 4 && payload.readUInt32LE(0) === NOT_NAME) count.notNames++;
    }
    return count;
}

// A script unpacked to TypeScript: `if (!(yield* X(...)))` for a negation, `yield* NOT(N.X, ...)` for a name NOT.
export function countTsNegations(text: string): NegationCount {
    return { negations: text.match(/!\(yield\* /g)?.length ?? 0, notNames: text.match(/\bNOT\(/g)?.length ?? 0 };
}

function* qbFiles(dir: string): Generator<string> {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) yield* qbFiles(full);
        else if (/\.(qb|ts)$/i.test(entry.name)) yield full;
    }
}

export interface FolderAudit {
    files: number;
    negations: number;
    notNames: number;
    withNot: [string, number][]; // file, its names NOT
    unread: string[];
}

export function auditFolder(dir: string): FolderAudit {
    const audit: FolderAudit = { files: 0, negations: 0, notNames: 0, withNot: [], unread: [] };
    for (const file of qbFiles(dir)) {
        audit.files++;
        let c: NegationCount;
        try {
            c = /\.ts$/i.test(file)
                ? countTsNegations(fs.readFileSync(file, "utf-8"))
                : countNegations(fs.readFileSync(file));
        } catch {
            audit.unread.push(path.relative(dir, file));
            continue;
        }
        audit.negations += c.negations;
        audit.notNames += c.notNames;
        if (c.notNames) audit.withNot.push([path.relative(dir, file), c.notNames]);
    }
    return audit;
}

if (isMain(import.meta.url)) {
    const dirs = process.argv.slice(2);
    if (!dirs.length) exitWith("usage: negation_audit.ts <folder>...");
    for (const dir of dirs) {
        const a = auditFolder(dir);
        console.log(
            `${dir}: ${a.files} .qb / .ts, ${a.negations} negations (!), ${a.notNames} names NOT, ${a.unread.length} unread`,
        );
        for (const [file, n] of a.withNot) console.log(`  ${file}: ${n} NOT`);
        for (const file of a.unread.slice(0, 10)) console.log(`  unread: ${file}`);
    }
}
