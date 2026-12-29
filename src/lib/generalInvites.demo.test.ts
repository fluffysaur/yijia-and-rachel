// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { readAccessSession, saveAccessSession } from "./access";
import {
    createGeneralInvite,
    decideGeneralRequests,
    dismissGeneralDuplicate,
    getGeneralInvitesOverview,
    getGuestGeneralInvite,
    setGeneralInviteClosed,
    submitGeneralReply,
    updateGeneralInvite,
    updateGeneralReply,
} from "./generalInvites";
import {
    createDemoSessionForPassword,
    getAdminSummary,
    getInviteWithRsvp,
    listAdminInvites,
    submitGuestRsvp,
    updateAdminInviteGroup,
    updateRsvpSettings,
} from "./rsvpRepository";
import type { GeneralInvite, GeneralInviteInput, GeneralReplyPerson } from "../types/generalInvite";
import type { InviteGuest } from "../types/rsvp";

const adult = (name: string): GeneralReplyPerson => ({ kind: "adult", name, churchAttending: true, dinnerAttending: true });
const child = (name: string, age: number): GeneralReplyPerson => ({ ...adult(name), kind: "child", age });
const kept = (guest: InviteGuest): GeneralReplyPerson => ({
    guestId: guest.id,
    name: guest.customName ?? guest.name,
    churchAttending: guest.churchAttending,
    dinnerAttending: guest.dinnerAttending || guest.dinnerRequest === "requested",
});

function openLink(link: GeneralInvite) {
    const session = createDemoSessionForPassword(link.code);
    if (!session) throw new Error("The link did not sign in.");
    saveAccessSession(session);
    return session;
}
const newLink = (input: Partial<GeneralInviteInput> = {}) =>
    createGeneralInvite({ name: "Demo circle", category: "Friends", includesDinner: true, ...input });

describe("general links in demo mode", () => {
    beforeEach(() => localStorage.clear());

    it("takes a guest from the link to their own invite", async () => {
        const link = await newLink({ dinnerSeatLimit: 4 });
        expect(openLink(link)).toMatchObject({ role: "full", inviteGroupId: null, generalInviteId: link.id });
        expect(readAccessSession()?.generalInviteId).toBe(link.id);
        expect(await getGuestGeneralInvite()).toMatchObject({ seatsLeft: { church: null, dinner: 4 }, closed: false });

        const key = crypto.randomUUID();
        const reply = { coming: true, mobile: "8000 0000", people: [adult("Priya Nair"), child("Mia Nair", 4)] };
        const first = await submitGeneralReply(key, reply);
        const second = await submitGeneralReply(key, reply);
        expect([first.alreadySaved, second.alreadySaved]).toEqual([false, true]);
        expect(second.inviteGroup.id).toBe(first.inviteGroup.id);
        expect(first.inviteGroup.guests.map((guest) => guest.dinnerRequest)).toEqual([null, "requested"]);
        expect(createDemoSessionForPassword(first.invitePassword)?.inviteGroupId).toBe(first.inviteGroup.id);
        expect((await listAdminInvites()).find((row) => row.id === first.inviteGroup.id)).toMatchObject({
            category: "Friends",
            mobile: "+6580000000",
            notionSyncPending: true,
        });

        // The link reopens the reply only for the session that sent it.
        saveAccessSession(first.session);
        expect(createDemoSessionForPassword(link.code)?.inviteGroupId).toBe(first.inviteGroup.id);
    });

    it("gives the personal password again for a general reply only", async () => {
        openLink(await newLink());
        const { inviteGroup, invitePassword } = await submitGeneralReply(crypto.randomUUID(), {
            coming: true,
            people: [adult("Priya Nair")],
        });
        expect((await getInviteWithRsvp(inviteGroup.id)).invitePassword).toBe(invitePassword);
        const changed = await updateGeneralReply(inviteGroup.id, { coming: true, people: inviteGroup.guests.map(kept) });
        expect(changed.invitePassword).toBe(invitePassword);

        const personal = (await listAdminInvites()).find((row) => !row.generalInviteId);
        expect(await getInviteWithRsvp(personal!.id)).not.toHaveProperty("invitePassword");
    });

    it("keeps requests out of the summary until approved, and lets the couple undo", async () => {
        const before = await getAdminSummary();
        openLink(await newLink({ dinnerSeatLimit: 0, churchSeatLimit: 0 }));
        const { inviteGroup } = await submitGeneralReply(crypto.randomUUID(), { coming: true, people: [adult("Priya Nair")] });
        expect(await getAdminSummary()).toEqual(before);

        const answer = (decision: "approve" | "decline" | "undo") =>
            decideGeneralRequests(inviteGroup.id, [{ guestId: inviteGroup.guests[0].id, event: "dinner", decision }]);
        await answer("approve");
        expect((await getAdminSummary()).dinner.attending).toBe(before.dinner.attending + 1);
        await answer("undo");
        expect(await getAdminSummary()).toEqual(before);
        await answer("decline");
        await expect(answer("decline")).rejects.toThrow("has changed");
        expect((await getInviteWithRsvp(inviteGroup.id)).inviteGroup.guests[0].dinnerRequest).toBe("declined");
    });

    it("applies the limits to edits, from either form", async () => {
        const link = await newLink();
        openLink(link);
        const { inviteGroup } = await submitGeneralReply(crypto.randomUUID(), { coming: true, people: [adult("Priya Nair")] });
        await updateGeneralInvite(link.id, { dinnerSeatLimit: 0 });
        const added = await updateGeneralReply(inviteGroup.id, {
            coming: true,
            people: [...inviteGroup.guests.map(kept), adult("Sam Lee")],
        });
        expect(added.inviteGroup.guests.map((guest) => [guest.dinnerAttending, guest.dinnerRequest])).toEqual([
            [true, null],
            [false, "requested"],
        ]);

        const saved = await submitGuestRsvp({
            inviteGroupId: inviteGroup.id,
            responderName: "Priya Nair",
            generalNotes: "",
            guests: added.inviteGroup.guests.map((guest) => ({
                guestId: guest.id,
                customName: guest.customName ?? "",
                churchAttending: guest.churchAttending,
                dinnerAttending: guest.dinnerAttending,
                dinnerMeal: guest.dinnerMeal,
                dietaryPreference: "",
            })),
        });
        expect(saved.inviteGroup.guests[1].dinnerRequest).toBe("requested");
        await expect(
            updateGeneralReply(inviteGroup.id, { coming: true, people: [...saved.inviteGroup.guests.map(kept), adult("Mei Goh")] }),
        ).rejects.toThrow("up to 1 more adult");
    });

    it("stops new replies when closed or past the deadline, and still takes edits when closed", async () => {
        const link = await newLink();
        openLink(link);
        const { inviteGroup } = await submitGeneralReply(crypto.randomUUID(), { coming: true, people: [adult("Priya Nair")] });
        const another = () => submitGeneralReply(crypto.randomUUID(), { coming: false, people: [adult("Sam Lee")] });
        await setGeneralInviteClosed(link.id, true);
        expect((await getGuestGeneralInvite()).closed).toBe(true);
        await expect(another()).rejects.toThrow("closed");
        await updateGeneralReply(inviteGroup.id, { coming: true, people: inviteGroup.guests.map(kept) });
        await setGeneralInviteClosed(link.id, false);
        await updateRsvpSettings({ rsvpDeadline: "2020-01-01T00:00:00Z" });
        await expect(another()).rejects.toThrow("deadline");
    });

    it("flags a possible duplicate until it is dismissed, and settles a request invited by hand", async () => {
        const [existing] = await listAdminInvites();
        openLink(await newLink());
        const { inviteGroup, invitePassword } = await submitGeneralReply(crypto.randomUUID(), {
            coming: true,
            people: [adult(existing.groupName), child("Mia", 4)],
        });
        const overview = await getGeneralInvitesOverview();
        expect(overview.duplicates).toContainEqual(
            expect.objectContaining({ inviteGroupId: inviteGroup.id, otherInviteGroupId: existing.id, sameName: true }),
        );
        await dismissGeneralDuplicate(inviteGroup.id, existing.id);
        await updateAdminInviteGroup({
            id: inviteGroup.id,
            invitePassword,
            notes: "",
            guests: inviteGroup.guests.map((guest) => ({ ...guest, dinnerInvited: true })),
        });
        expect(await getGeneralInvitesOverview()).toMatchObject({ requests: [], duplicates: [], waitingCount: 0 });
    });
});
