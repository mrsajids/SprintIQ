/**
 * Fractional ranks for ordering issues without renumbering.
 *
 * A rank is a string over 0-9a-z (base 36). Strings are compared plainly
 * (code-unit order), which for this alphabet is the same in JS, in Postgres
 * "C" collation and in the usual locale collations. A rank never ends in "0",
 * so there is always room to insert between any two ranks.
 */

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";
const BASE = DIGITS.length;

const digit = (s: string, i: number, fallback: number) =>
    i < s.length ? DIGITS.indexOf(s[i]) : fallback;

/**
 * A rank strictly between `before` and `after`.
 * Pass null for "start of list" / "end of list".
 */
export function rankBetween(before: string | null, after: string | null): string {
    const a = before ?? "";
    const b = after ?? "";
    if (after !== null && a >= b) {
        throw new Error(`rankBetween: "${a}" must sort before "${b}"`);
    }

    let result = "";
    for (let i = 0; ; i++) {
        const lo = digit(a, i, 0);
        const hi = after === null ? BASE : digit(b, i, BASE);

        if (lo === hi) {
            result += DIGITS[lo];
            continue;
        }
        if (hi - lo > 1) {
            // Room at this position: take the middle digit.
            return result + DIGITS[(lo + hi) >> 1];
        }
        // Adjacent digits: keep `lo` and look for room after it, with no upper bound.
        result += DIGITS[lo];
        const rest = a.slice(i + 1);
        return result + rankBetween(rest === "" ? null : rest, null);
    }
}

/** A rank after `last` (the current end of the list), or the first rank. */
export const rankAfter = (last: string | null) => rankBetween(last, null);

/** Ranks longer than this trigger a rebalance of the project's list. */
export const MAX_RANK_LENGTH = 24;

/**
 * `count` evenly spaced, equal-length ranks in ascending order, used to
 * rebalance a list whose ranks have grown long from repeated inserts.
 * Each ends in "i" (mid alphabet), so none ends in "0" and every gap has room.
 */
export function evenRanks(count: number): string[] {
    if (count <= 0) return [];
    let width = 1;
    while (BASE ** width < count + 1) width++;
    width++; // spare digit: gaps of at least ~36 between neighbours
    const step = Math.floor(BASE ** width / (count + 1));
    return Array.from({ length: count }, (_, i) => ((i + 1) * step).toString(BASE).padStart(width, "0") + "i");
}
