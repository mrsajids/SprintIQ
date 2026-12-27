/**
 * Name -> identifier rules. Same rules as the Phase 1 data migration.
 */

/** "TechNova Solutions!" -> "technova-solutions"; nothing usable -> "workspace". */
export function slugify(name: string): string {
    const slug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    return slug || "workspace";
}

/**
 * Project key from its name: initials of 2+ words (max 4), otherwise the
 * first 3 characters, upper-cased. "CRM System" -> "CS", "Platform" -> "PLA".
 */
export function projectKeyBase(name: string): string {
    const words = name.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim().split(" ").filter(Boolean);
    if (words.length === 0) return "PRJ";
    if (words.length >= 2) return words.map((w) => w[0]).join("").slice(0, 4);
    return words[0].slice(0, 3);
}

/**
 * The first free value: `base`, then `base{sep}2`, `base{sep}3`, ...
 * `taken` is the set of values already in use.
 */
export function firstFree(base: string, taken: Iterable<string>, sep = ""): string {
    const used = new Set(taken);
    if (!used.has(base)) return base;
    for (let n = 2; ; n++) {
        const candidate = `${base}${sep}${n}`;
        if (!used.has(candidate)) return candidate;
    }
}
