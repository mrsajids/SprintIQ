import { describe, expect, it } from "vitest";
import { evenRanks, rankAfter, rankBetween } from "../src/lib/rank.js";
import { firstFree, projectKeyBase, slugify } from "../src/lib/naming.js";
import { CATEGORY_TO_LEGACY, LEGACY_TO_CATEGORY } from "../src/services/lookup.service.js";

describe("rank", () => {
    it("keeps order through random inserts", () => {
        const list = ["000001", "000002"];
        for (let n = 0; n < 2000; n++) {
            const i = Math.floor(Math.random() * (list.length + 1));
            const r = rankBetween(list[i - 1] ?? null, list[i] ?? null);
            if (i > 0) expect(r > list[i - 1]).toBe(true);
            if (i < list.length) expect(r < list[i]).toBe(true);
            expect(r).toMatch(/^[0-9a-z]*[1-9a-z]$/);
            list.splice(i, 0, r);
        }
    });
    it("appends after migrated ranks", () => expect(rankAfter("000001") > "000001").toBe(true));
    it("rejects reversed bounds", () => expect(() => rankBetween("b", "a")).toThrow());
});

describe("naming", () => {
    it.each([
        ["CRM System", "CS"],
        ["Atlas Web App", "AWA"],
        ["One Two Three Four Five", "OTTF"],
        ["Platform", "PLA"],
        ["!!!", "PRJ"],
    ])("project key %s -> %s", (name, key) => expect(projectKeyBase(name)).toBe(key));

    it("slugs", () => {
        expect(slugify("TechNova Solutions!")).toBe("technova-solutions");
        expect(slugify("***")).toBe("workspace");
    });
    it("numbers duplicates", () => {
        expect(firstFree("MA", ["MA"])).toBe("MA2");
        expect(firstFree("acme", ["acme", "acme-2"], "-")).toBe("acme-3");
        expect(firstFree("NEW", ["MA"])).toBe("NEW");
    });
});

describe("legacy status mapping", () => {
    it("round-trips the four legacy names", () => {
        for (const [legacy, category] of Object.entries(LEGACY_TO_CATEGORY)) {
            expect(CATEGORY_TO_LEGACY[category]).toBe(legacy);
        }
    });
    it("folds extra categories into legacy columns", () => {
        expect(CATEGORY_TO_LEGACY.BACKLOG).toBe("TODO");
        expect(CATEGORY_TO_LEGACY.CANCELED).toBe("DONE");
    });
});

describe("evenRanks", () => {
    it("is sorted, unique, equal-length and never ends in 0", () => {
        for (const n of [1, 2, 35, 36, 1000, 5000]) {
            const ranks = evenRanks(n);
            expect(ranks).toHaveLength(n);
            expect([...ranks].sort()).toEqual(ranks);
            expect(new Set(ranks).size).toBe(n);
            expect(new Set(ranks.map((r) => r.length)).size).toBe(1);
            expect(ranks.every((r) => !r.endsWith("0"))).toBe(true);
        }
    });
    it("leaves room to insert between neighbours and at the ends", () => {
        const ranks = evenRanks(100);
        for (let i = 0; i <= ranks.length; i++) {
            const r = rankBetween(ranks[i - 1] ?? null, ranks[i] ?? null);
            if (i > 0) expect(r > ranks[i - 1]).toBe(true);
            if (i < ranks.length) expect(r < ranks[i]).toBe(true);
            expect(r.length).toBeLessThanOrEqual(ranks[0].length + 1);
        }
    });
    it("handles zero", () => expect(evenRanks(0)).toEqual([]));
});
