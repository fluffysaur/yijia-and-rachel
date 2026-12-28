// General invite links for the client (issue #172): the guest's reply, and the admin's links and requests.
import type {
    GeneralInvite,
    GeneralInviteInput,
    GeneralInvitesOverview,
    GeneralReply,
    GeneralReplyResult,
    GeneralRequestChoice,
    GuestGeneralInvite,
} from "../types/generalInvite";
import type { InviteGroup, InviteWithRsvp, RsvpResponse } from "../types/rsvp";
import { readAccessSession } from "./access";
import {
    generalReplyMessages,
    planDemoReply,
    readDemoGeneralInvites,
    readDemoGuestGeneralInvite,
    readDemoSubmission,
    saveDemoSubmission,
    writeDemoGeneralInvites,
} from "./demoGeneralInvites";
import { buildGeneralOverview, cleanGeneralInvite, decideRequest } from "./generalReply";
import { applyMove, cleanCategoryInput } from "./inviteList";
import { createLinkCode, createUniquePasswordForName, normalizeInvitePassword } from "./invitePassword";
import {
    adminApiJson,
    assertRsvpWritesOpen,
    createDemoGuestSession,
    editDemoGeneralReply,
    getInviteWithRsvp,
    guestApiJson,
    listAdminInvites,
    mapRsvpPayload,
    readDemoInviteGroups,
    readDemoRsvpSettings,
    upsertDemoResponse,
    writeDemoInviteGroups,
    type RsvpPayload,
} from "./rsvpRepository";
import { getSupabaseBrowserClient } from "./supabase";

const settingsPath = "/api/admin/settings/general-invites";
const isDemo = () => !getSupabaseBrowserClient();

function demoGeneralInviteId(): string {
    const id = readAccessSession()?.generalInviteId;
    if (!id) throw new Error(generalReplyMessages.missing);
    return id;
}

/** The rules of the general link this guest signed in with, before they reply. */
export async function getGuestGeneralInvite(): Promise<GuestGeneralInvite> {
    if (isDemo()) {
        const found = readDemoGuestGeneralInvite(
            demoGeneralInviteId(),
            readDemoInviteGroups(),
            readDemoRsvpSettings().rsvpDeadline,
        );
        if (!found) throw new Error(generalReplyMessages.missing);
        return found;
    }
    return (await guestApiJson<{ generalInvite: GuestGeneralInvite }>("GET")).generalInvite;
}

/**
 * Send a new reply through a general link. Make one submissionKey (crypto.randomUUID()) per reply and keep it
 * for every retry, so a double tap or a lost answer never creates a second invite. The result's `session` is
 * the guest's own; the caller signs them in with it.
 */
export async function submitGeneralReply(submissionKey: string, reply: GeneralReply): Promise<GeneralReplyResult> {
    if (!isDemo()) {
        const payload = await guestApiJson<
            RsvpPayload & Pick<GeneralReplyResult, "session" | "invitePassword" | "alreadySaved">
        >("POST", { submissionKey, ...reply });
        const { session, invitePassword, alreadySaved } = payload;
        return { ...mapRsvpPayload(payload), session, invitePassword, alreadySaved };
    }

    const generalInviteId = demoGeneralInviteId();
    const result = async (invite: InviteGroup, alreadySaved: boolean): Promise<GeneralReplyResult> => ({
        ...(await getInviteWithRsvp(invite.id)),
        session: createDemoGuestSession(invite),
        invitePassword: invite.invitePassword ?? "",
        alreadySaved,
    });

    const invites = readDemoInviteGroups();
    const earlierId = readDemoSubmission(submissionKey);
    const earlier = invites.find((invite) => invite.id === earlierId && invite.generalInviteId === generalInviteId);
    if (earlier) return result(earlier, true);

    assertRsvpWritesOpen();
    const { link, people, mobile } = planDemoReply(generalInviteId, invites, null, reply);
    const id = crypto.randomUUID();
    const groupName = people[0].name;
    const created: InviteGroup = {
        id,
        groupName,
        invitePassword: createUniquePasswordForName(
            groupName,
            new Set(invites.map((invite) => normalizeInvitePassword(invite.invitePassword ?? ""))),
        ),
        category: link.category,
        sortOrder: 0,
        notionSyncPending: true,
        generalInviteId,
        mobile: mobile ?? null,
        guests: people.map((person) => ({
            ...person,
            id: crypto.randomUUID(),
            remarks: "",
            churchCheckedIn: false,
            dinnerCheckedIn: false,
        })),
    };
    writeDemoInviteGroups(applyMove([...invites, created], id, link.category, Number.MAX_SAFE_INTEGER));
    const now = new Date().toISOString();
    const response: RsvpResponse = {
        id: crypto.randomUUID(),
        inviteGroupId: id,
        responderName: groupName,
        generalNotes: reply.generalNotes?.trim() ?? "",
        lockedForGuestEdit: true,
        submittedAt: now,
        updatedAt: now,
    };
    upsertDemoResponse(response);
    saveDemoSubmission(submissionKey, id);
    return result(created, false);
}

/** Change the signed-in guest's reply. It follows the same rules; people already confirmed keep their seats. */
export async function updateGeneralReply(inviteGroupId: string, reply: GeneralReply): Promise<InviteWithRsvp> {
    if (isDemo()) return editDemoGeneralReply(inviteGroupId, reply);
    return mapRsvpPayload(await guestApiJson<RsvpPayload>("POST", reply));
}

/** Every link with its seats, plus the requests and possible duplicates waiting for the couple. */
export async function getGeneralInvitesOverview(): Promise<GeneralInvitesOverview> {
    if (isDemo()) return buildGeneralOverview(readDemoGeneralInvites(), await listAdminInvites());
    return adminApiJson<GeneralInvitesOverview>(settingsPath);
}

export async function createGeneralInvite(input: Partial<GeneralInviteInput>): Promise<GeneralInvite> {
    if (isDemo()) {
        const cleaned = cleanGeneralInvite(input);
        if (cleaned.error !== undefined) throw new Error(cleaned.error);
        const now = new Date().toISOString();
        const link: GeneralInvite = {
            ...cleaned.values,
            category: cleanCategoryInput(cleaned.values.category),
            id: crypto.randomUUID(),
            code: createLinkCode(),
            closedAt: null,
            createdAt: now,
            updatedAt: now,
        };
        writeDemoGeneralInvites([...readDemoGeneralInvites(), link]);
        return link;
    }
    const { link } = await adminApiJson<{ link: GeneralInvite }>(settingsPath, {
        method: "POST",
        body: JSON.stringify(input),
    });
    return link;
}

function updateDemoLink(id: string, change: (link: GeneralInvite) => Partial<GeneralInvite>): GeneralInvite {
    const links = readDemoGeneralInvites();
    const existing = links.find((link) => link.id === id);
    if (!existing) throw new Error("Link not found.");
    const updated = { ...existing, ...change(existing), updatedAt: new Date().toISOString() };
    writeDemoGeneralInvites(links.map((link) => (link.id === id ? updated : link)));
    return updated;
}

/** Change a link's settings; fields left out stay as they are. Its code never changes. */
export async function updateGeneralInvite(id: string, input: Partial<GeneralInviteInput>): Promise<GeneralInvite> {
    if (isDemo()) {
        return updateDemoLink(id, (existing) => {
            const cleaned = cleanGeneralInvite(input, existing);
            if (cleaned.error !== undefined) throw new Error(cleaned.error);
            return { ...cleaned.values, category: cleanCategoryInput(cleaned.values.category) };
        });
    }
    const { link } = await adminApiJson<{ link: GeneralInvite }>(settingsPath, {
        method: "PUT",
        body: JSON.stringify({ ...input, id }),
    });
    return link;
}

/** Close a link to new replies, or open it again. Replies already sent keep working. */
export async function setGeneralInviteClosed(id: string, closed: boolean): Promise<GeneralInvite> {
    if (isDemo()) {
        return updateDemoLink(id, (existing) => ({
            closedAt: closed ? (existing.closedAt ?? new Date().toISOString()) : null,
        }));
    }
    const { link } = await adminApiJson<{ link: GeneralInvite }>(settingsPath, {
        method: "PATCH",
        body: JSON.stringify({ action: closed ? "close" : "reopen", id }),
    });
    return link;
}

/** Approve, decline or undo requests on one invite. Fails if the guest changed their reply meanwhile. */
export async function decideGeneralRequests(inviteGroupId: string, choices: GeneralRequestChoice[]): Promise<void> {
    if (isDemo()) {
        const invites = readDemoInviteGroups();
        const invite = invites.find((item) => item.id === inviteGroupId && item.generalInviteId);
        if (!invite) throw new Error("Reply not found.");
        const guests = invite.guests.map((guest) => ({ ...guest }));
        for (const choice of choices) {
            const guest = guests.find((item) => item.id === choice.guestId);
            const place = guest && decideRequest(guest, choice.event, choice.decision);
            if (!place) throw new Error("This request has changed since you opened it. Reload to see the latest.");
            Object.assign(guest, place);
        }
        const updated = { ...invite, guests, notionSyncPending: true };
        writeDemoInviteGroups(invites.map((item) => (item.id === inviteGroupId ? updated : item)));
        return;
    }
    await adminApiJson(settingsPath, {
        method: "PATCH",
        body: JSON.stringify({ action: "decide", inviteGroupId, choices }),
    });
}

/** Remember that two invites are different people, so they are not flagged again. */
export async function dismissGeneralDuplicate(inviteGroupId: string, otherInviteGroupId: string): Promise<void> {
    if (isDemo()) {
        writeDemoInviteGroups(
            readDemoInviteGroups().map((invite) =>
                invite.id === inviteGroupId
                    ? {
                          ...invite,
                          duplicateDismissedIds: [...new Set([...(invite.duplicateDismissedIds ?? []), otherInviteGroupId])],
                      }
                    : invite,
            ),
        );
        return;
    }
    await adminApiJson(settingsPath, {
        method: "PATCH",
        body: JSON.stringify({ action: "dismissDuplicate", inviteGroupId, otherInviteGroupId }),
    });
}
