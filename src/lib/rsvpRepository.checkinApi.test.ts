import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveAccessSession } from "./access";

vi.mock("./supabase", () => ({
    getSupabaseBrowserClient: () => ({}),
    isDemoMode: () => false,
}));

const { getGuestCheckInState } = await import("./rsvpRepository");

describe("getGuestCheckInState API transport", () => {
    beforeEach(() => {
        localStorage.clear();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it("sends invitePassword in a POST JSON body and keeps it out of the URL", async () => {
        const mockPayload = {
            inviteGroup: {
                id: "invite-1",
                groupName: "Demo Family",
                invitePassword: null,
                notes: null,
                invitedAt: null,
                notionGroupKey: null,
                hasSubmitted: false,
                guests: [],
            },
            eventType: "dinner",
            attendees: [],
            checkedInGuestIds: [],
            hasRsvp: false,
        };

        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => mockPayload,
        });
        vi.stubGlobal("fetch", fetchMock);

        const result = await getGuestCheckInState({
            invitePassword: "rose-sage-lake-1234",
            eventType: "dinner",
        });

        expect(result).toEqual(mockPayload);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
        expect(url).toBe("/api/check-in");
        expect(url).not.toContain("invitePassword");
        expect(url).not.toContain("rose-sage-lake-1234");
        expect(init.method).toBe("POST");
        expect(init.headers).toMatchObject({
            "Content-Type": "application/json",
        });
        expect(JSON.parse(String(init.body))).toEqual({
            invitePassword: "rose-sage-lake-1234",
            eventType: "dinner",
        });
    });

    it("uses GET with Bearer token for session-based check-in lookup without invitePassword", async () => {
        saveAccessSession({
            role: "lunch",
            expiresAt: Date.now() + 60_000,
            token: "signed-session-token",
            inviteGroupId: "invite-1",
            dinnerEvent: null,
        });

        const mockPayload = {
            inviteGroup: {
                id: "invite-1",
                groupName: "Demo Family",
                invitePassword: null,
                notes: null,
                invitedAt: null,
                notionGroupKey: null,
                hasSubmitted: false,
                guests: [],
            },
            eventType: "ceremony",
            attendees: [],
            checkedInGuestIds: [],
            hasRsvp: false,
        };

        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => mockPayload,
        });
        vi.stubGlobal("fetch", fetchMock);

        const result = await getGuestCheckInState({
            inviteGroupId: "invite-1",
            eventType: "ceremony",
        });

        expect(result).toEqual(mockPayload);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
        expect(url).toBe("/api/check-in?inviteGroupId=invite-1&eventType=ceremony");
        expect(url).not.toContain("invitePassword");
        expect(init.method).toBeUndefined();
        expect(init.headers).toMatchObject({
            Authorization: "Bearer signed-session-token",
        });
    });
});
