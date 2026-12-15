import { describe, expect, it } from "vitest";
import { buildInviteLink, parseInviteLinkHash } from "./inviteLink";

describe("buildInviteLink", () => {
    it("puts the password after # on /invite", () => {
        expect(buildInviteLink("https://wedding.test", "alex-tan-rose")).toBe("https://wedding.test/invite#alex-tan-rose");
    });

    it("drops a trailing slash from the site address", () => {
        expect(buildInviteLink("https://wedding.test/", "alex-tan-rose")).toBe("https://wedding.test/invite#alex-tan-rose");
    });

    it("encodes spaces, accents and symbols", () => {
        const link = buildInviteLink("https://wedding.test", " Zoë & co #1 ");
        expect(link).toBe("https://wedding.test/invite#Zo%C3%AB%20%26%20co%20%231");
        expect(parseInviteLinkHash(new URL(link).hash)).toBe("Zoë & co #1");
    });

    it("gives the plain site address when there is no password", () => {
        expect(buildInviteLink("https://wedding.test", "  ")).toBe("https://wedding.test");
    });
});

describe("parseInviteLinkHash", () => {
    it("reads the password from the hash", () => {
        expect(parseInviteLinkHash("#alex-tan-rose")).toBe("alex-tan-rose");
    });

    it("is null for an empty or missing hash", () => {
        expect(parseInviteLinkHash("")).toBeNull();
        expect(parseInviteLinkHash("#")).toBeNull();
        expect(parseInviteLinkHash("#%20%20")).toBeNull();
    });

    it("is null for a malformed encoding", () => {
        expect(parseInviteLinkHash("#%E0%A4%A")).toBeNull();
    });
});
