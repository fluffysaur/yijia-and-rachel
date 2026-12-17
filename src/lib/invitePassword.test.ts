import { describe, expect, it, vi } from "vitest";
import {
    createInvitePassword,
    createUniquePasswordForName,
    formatInviteNameSlug,
    normalizeInvitePassword,
} from "./invitePassword";

describe("invitePassword (client)", () => {
    it("formats guest names into slugs, dropping accents and punctuation, and falls back to guest", () => {
        expect(formatInviteNameSlug("Marcus Lee")).toBe("marcus-lee");
        expect(formatInviteNameSlug("José Álvarez")).toBe("jose-alvarez");
        expect(formatInviteNameSlug("Dr. Tan, Jr.")).toBe("dr-tan-jr");
        expect(formatInviteNameSlug("O'Connor")).toBe("oconnor");
        expect(formatInviteNameSlug("Jean-Luc")).toBe("jean-luc");
        expect(formatInviteNameSlug("陈伟明")).toBe("guest");
        expect(formatInviteNameSlug("12345")).toBe("guest");
        expect(formatInviteNameSlug("---")).toBe("guest");
        expect(formatInviteNameSlug("")).toBe("guest");
    });

    it("generates <guest-name>-<4-digit-number> passwords", () => {
        const generated = createInvitePassword("Marcus Lee");
        expect(generated).toMatch(/^marcus-lee-\d{4}$/);
        const num = Number(generated.slice("marcus-lee-".length));
        expect(num).toBeGreaterThanOrEqual(1000);
        expect(num).toBeLessThanOrEqual(9999);
    });

    it("normalizes passwords by ignoring case, spaces, and hyphens", () => {
        expect(normalizeInvitePassword("Marcus Lee Maple")).toBe("marcusleemaple");
        expect(normalizeInvitePassword("marcus-lee-maple")).toBe("marcusleemaple");
        expect(normalizeInvitePassword("  MARCUS   lee-MAPLE  ")).toBe("marcusleemaple");
        expect(normalizeInvitePassword("---")).toBe("");
    });

    it("gives same-name guests different numbers and avoids normalized collisions", () => {
        const taken = new Set<string>(["marcuslee1000"]);
        const first = createUniquePasswordForName("Marcus Lee", taken);
        const second = createUniquePasswordForName("Marcus Lee", taken);

        expect(first).not.toBe("marcus-lee-1000");
        expect(second).not.toBe("marcus-lee-1000");
        expect(normalizeInvitePassword(first)).not.toBe(normalizeInvitePassword(second));
    });

    it("produces unique passwords across many same-name guests", () => {
        const taken = new Set<string>();
        const passwords = Array.from({ length: 200 }, () => createUniquePasswordForName("Marcus Lee", taken));
        expect(new Set(passwords.map(normalizeInvitePassword)).size).toBe(200);
    });

    it("uses crypto.getRandomValues cleanly", () => {
        const spy = vi.spyOn(crypto, "getRandomValues").mockImplementation((array) => {
            (array as Uint32Array)[0] = 0;
            return array;
        });
        expect(createInvitePassword("Marcus Lee")).toBe("marcus-lee-1000");
        spy.mockRestore();
    });
});
