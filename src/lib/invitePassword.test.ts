import { describe, expect, it, vi } from "vitest";
import {
    createInvitePassword,
    createUniquePasswordForName,
    formatInviteNameSlug,
    invitePasswordWords,
    normalizeInvitePassword,
} from "./invitePassword";

describe("invitePassword (client)", () => {
    it("uses 128 short, common, easy-to-spell lowercase words", () => {
        expect(invitePasswordWords).toHaveLength(128);
        expect(new Set(invitePasswordWords).size).toBe(128);
        for (const word of invitePasswordWords) {
            expect(word).toMatch(/^[a-z]{3,6}$/);
        }
        for (const retired of ["quill", "zinnia", "thistle", "saffron"]) {
            expect(invitePasswordWords).not.toContain(retired);
        }
    });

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

    it("generates <guest-name>-<word> passwords", () => {
        const generated = createInvitePassword("Marcus Lee");
        expect(generated.startsWith("marcus-lee-")).toBe(true);
        const word = generated.slice("marcus-lee-".length);
        expect((invitePasswordWords as readonly string[]).includes(word)).toBe(true);
    });

    it("normalizes passwords by ignoring case, spaces, and hyphens", () => {
        expect(normalizeInvitePassword("Marcus Lee Maple")).toBe("marcusleemaple");
        expect(normalizeInvitePassword("marcus-lee-maple")).toBe("marcusleemaple");
        expect(normalizeInvitePassword("  MARCUS   lee-MAPLE  ")).toBe("marcusleemaple");
        expect(normalizeInvitePassword("---")).toBe("");
    });

    it("gives same-name guests different words and avoids normalized collisions", () => {
        const taken = new Set<string>(["marcusleemaple"]);
        const first = createUniquePasswordForName("Marcus Lee", taken);
        const second = createUniquePasswordForName("Marcus Lee", taken);

        expect(first).not.toBe("marcus-lee-maple");
        expect(second).not.toBe("marcus-lee-maple");
        expect(normalizeInvitePassword(first)).not.toBe(normalizeInvitePassword(second));
    });

    it("still produces unique passwords even when all 128 words for a name are taken", () => {
        const taken = new Set<string>();
        const passwords = Array.from({ length: 135 }, () => createUniquePasswordForName("Marcus Lee", taken));
        expect(new Set(passwords.map(normalizeInvitePassword)).size).toBe(135);
    });

    it("uses crypto.getRandomValues cleanly", () => {
        const spy = vi.spyOn(crypto, "getRandomValues").mockImplementation((array) => {
            (array as Uint32Array)[0] = 0;
            return array;
        });
        expect(createInvitePassword("Marcus Lee")).toBe(`marcus-lee-${invitePasswordWords[0]}`);
        spy.mockRestore();
    });
});
