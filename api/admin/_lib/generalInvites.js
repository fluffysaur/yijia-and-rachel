// General invite links (issue #172): database reads and writes for the sign-in, RSVP and admin settings
// routes. The rules live in generalReply.js. Everything that personal invites also go through treats a
// database without the general_invites table as one with no general links.
import {
    buildGeneralOverview,
    cleanGeneralInvite,
    cleanMobile,
    decideRequest,
    hasOnlyRequests,
    planReply,
} from "./generalReply.js";
import { cleanCategory } from "./inviteOrder.js";
import { createLinkCode, normalizeInvitePassword } from "./invitePassword.js";
import { markNotionPending, onlyRequested } from "./notionPush.js";
import { pickHost } from "./notionWriteback.js";
import { chunk, selectAll } from "./paged.js";
import {
    buildGroupNormalizedName,
    createUniqueInvitePasswords,
    listAdminInviteRows,
    mapInviteGuest,
    normalizeDinnerMealOption,
    readRsvpSettings,
} from "./supabase.js";

/** Tries at saving one reply while others on the same link keep getting in first. */
const saveAttempts = 8;

export const replyMessages = {
    closed: "This invite link is closed. Please contact us if you'd like to join.",
    deadline: "The RSVP deadline has passed. Please contact us for changes.",
    missing: "This invite link no longer works. Please ask for a new one.",
    busy: "Many people are replying right now. Your answers are still here, so please try again.",
    rateLimited: "Too many replies from this connection. Please wait 15 minutes and try again.",
};

/** Whether the error only says that the general invites migration has not been run on this database. */
export function isMissingSchema(error) {
    return ["42P01", "42703", "PGRST204", "PGRST205"].includes(error?.code);
}

export function mapGeneralInvite(row) {
    return {
        id: String(row.id),
        name: String(row.name ?? ""),
        code: String(row.code ?? ""),
        category: row.category ?? null,
        includesDinner: Boolean(row.includes_dinner),
        extraAdults: Number(row.extra_adults ?? 1),
        churchChildren: row.church_children ?? "welcome",
        dinnerChildren: row.dinner_children ?? "ask",
        churchSeatLimit: row.church_seat_limit ?? null,
        dinnerSeatLimit: row.dinner_seat_limit ?? null,
        message: row.message ?? "",
        closedAt: row.closed_at ?? null,
        createdAt: row.created_at ?? null,
        updatedAt: row.updated_at ?? null,
    };
}

const toRow = (values) => ({
    name: values.name,
    category: cleanCategory(values.category),
    includes_dinner: values.includesDinner,
    extra_adults: values.extraAdults,
    church_children: values.churchChildren,
    dinner_children: values.dinnerChildren,
    church_seat_limit: values.churchSeatLimit,
    dinner_seat_limit: values.dinnerSeatLimit,
    message: values.message,
});

async function readGeneralInvite(supabase, id) {
    const { data, error } = await supabase.from("general_invites").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? mapGeneralInvite(data) : null;
}

/** The link behind a code, ignoring case, spaces and hyphens, or null. */
export async function findGeneralInviteByCode(supabase, code) {
    const normalized = normalizeInvitePassword(code);
    if (!normalized) return null;
    try {
        const rows = await selectAll(supabase, "general_invites", "*");
        const row = rows.find((item) => normalizeInvitePassword(item.code) === normalized);
        return row ? mapGeneralInvite(row) : null;
    } catch (error) {
        if (isMissingSchema(error)) return null;
        throw error;
    }
}

async function readGroup(supabase, inviteGroupId) {
    const { data, error } = await supabase.from("invite_groups").select("*").eq("id", inviteGroupId).maybeSingle();
    if (error) throw error;
    return data ?? null;
}

async function readGuests(supabase, inviteGroupId) {
    const { data, error } = await supabase
        .from("invite_guests")
        .select("*")
        .eq("invite_group_id", inviteGroupId)
        .order("sort_order", { ascending: true });
    if (error) throw error;
    return data ?? [];
}

export async function isReplyToGeneralInvite(supabase, inviteGroupId, generalInviteId) {
    return (await readGroup(supabase, inviteGroupId))?.general_invite_id === generalInviteId;
}

/** The link an invite's guest replied through, or null for a personal invite. */
export async function readGeneralInviteIdOf(supabase, inviteGroupId) {
    return (await readGroup(supabase, inviteGroupId))?.general_invite_id ?? null;
}

/** People confirmed for each event through one link. Requests take no seat. */
async function countSeats(supabase, generalInviteId) {
    const groups = await selectAll(supabase, "invite_groups", "id", (query) => query.eq("general_invite_id", generalInviteId));
    const pages = await Promise.all(
        chunk(groups.map((group) => group.id)).map((ids) =>
            selectAll(supabase, "invite_guests", "id,church_attending,dinner_attending", (query) => query.in("invite_group_id", ids)),
        ),
    );
    const guests = pages.flat();
    return {
        church: guests.filter((guest) => guest.church_attending).length,
        dinner: guests.filter((guest) => guest.dinner_attending).length,
    };
}

async function isPastDeadline() {
    const { rsvpDeadline } = await readRsvpSettings();
    return Boolean(rsvpDeadline) && Date.now() >= new Date(rsvpDeadline).getTime();
}

/** What a guest may see of a link: its rules, never its name, category or message. Null when it is gone. */
export async function readGuestGeneralInvite(supabase, generalInviteId) {
    const link = await readGeneralInvite(supabase, generalInviteId);
    if (!link) return null;
    const [seats, deadlinePassed] = await Promise.all([countSeats(supabase, link.id), isPastDeadline()]);
    const left = (limit, taken) => (limit === null ? null : Math.max(0, limit - taken));
    return {
        id: link.id,
        includesDinner: link.includesDinner,
        extraAdults: link.extraAdults,
        churchChildren: link.churchChildren,
        dinnerChildren: link.dinnerChildren,
        seatsLeft: {
            church: left(link.churchSeatLimit, seats.church),
            dinner: link.includesDinner ? left(link.dinnerSeatLimit, seats.dinner) : null,
        },
        closed: link.closedAt !== null,
        deadlinePassed,
    };
}

/** A reply from the request body, with every field the type the rules expect. */
export function cleanReply(body) {
    const text = (value, limit) => (typeof value === "string" ? value.trim().slice(0, limit) : "");
    return {
        coming: body?.coming !== false,
        people: (Array.isArray(body?.people) ? body.people : []).slice(0, 60).map((person) => ({
            ...(typeof person?.guestId === "string" ? { guestId: person.guestId } : {}),
            kind: person?.kind === "child" ? "child" : "adult",
            name: typeof person?.name === "string" ? person.name : "",
            // Undefined keeps a saved age; anything else that is not a whole number is refused by the rules.
            age: person?.age ?? undefined,
            churchAttending: person?.churchAttending === true,
            dinnerAttending: person?.dinnerAttending === true,
            dinnerMeal: normalizeDinnerMealOption(person?.dinnerMeal),
            dietaryPreference: text(person?.dietaryPreference, 500),
        })),
        removedGuestIds: (Array.isArray(body?.removedGuestIds) ? body.removedGuestIds : []).filter((id) => typeof id === "string"),
        ...(body?.mobile === undefined ? {} : { mobile: String(body.mobile ?? "") }),
        ...(body?.generalNotes === undefined ? {} : { generalNotes: text(body.generalNotes, 2000) }),
    };
}

const personRow = (person, isNew) => ({
    id: person.id,
    sort_order: person.sortOrder,
    name: person.name,
    is_plus_one: person.isPlusOne,
    slot_type: person.slotType,
    custom_name: person.customName,
    child_age: person.childAge,
    church_invited: person.churchInvited,
    church_attending: person.churchAttending,
    church_request: person.churchRequest,
    dinner_invited: person.dinnerInvited,
    dinner_attending: person.dinnerAttending,
    dinner_request: person.dinnerRequest,
    dinner_meal: person.dinnerMeal,
    dietary_preference: person.dietaryPreference,
    // A new invite waits for "Update Notion", unless its main guest is only asking for a place.
    notion_sync_pending: isNew && !person.isPlusOne && !hasOnlyRequests(person),
});

/**
 * Save a reply: a new invite (submissionKey) or an edit of one (inviteGroupId). The rules are worked out
 * here, then save_general_reply saves them only if the link, its seats and the invite are still as read;
 * otherwise read again and retry. Returns { status, error } or { inviteGroupId, invitePassword, alreadySaved }.
 * createReply: builds the reply from the invite's current people (the older RSVP form needs them).
 */
export async function saveGeneralReply(supabase, { generalInviteId, submissionKey = null, inviteGroupId = null, createReply }) {
    const isNew = !inviteGroupId;
    const alreadySaved = (group) => ({ inviteGroupId: group.id, invitePassword: group.invite_password, alreadySaved: true });

    if (isNew) {
        // Checked first: a repeat must succeed even if the link has closed or filled up since.
        const { data: earlier, error } = await supabase
            .from("invite_groups")
            .select("*")
            .eq("submission_key", submissionKey)
            .maybeSingle();
        if (error) throw error;
        if (earlier?.general_invite_id === generalInviteId) return alreadySaved(earlier);
    }
    if (await isPastDeadline()) return { status: 403, error: replyMessages.deadline };

    for (let attempt = 0; attempt < saveAttempts; attempt += 1) {
        const [link, seats, rows] = await Promise.all([
            readGeneralInvite(supabase, generalInviteId),
            countSeats(supabase, generalInviteId),
            isNew ? [] : readGuests(supabase, inviteGroupId),
        ]);
        if (!link || (!isNew && !rows.length)) return { status: 404, error: replyMessages.missing };
        if (isNew && link.closedAt) return { status: 403, error: replyMessages.closed };

        const current = rows.map((row, index) => mapInviteGuest(row, index));
        const reply = createReply(current);
        const mobile = cleanMobile(reply.mobile);
        if (mobile === undefined) return { status: 400, error: "Please check the mobile number, or leave it empty." };
        const plan = planReply({ link, seats, current, reply });
        if (plan.error) return { status: 400, error: plan.error };

        const host = plan.people.find((person) => !person.isPlusOne);
        const invitePassword = isNew ? (await createUniqueInvitePasswords(supabase, [host.name]))[0] : null;
        const { data, error } = await supabase.rpc("save_general_reply", {
            payload: {
                general_invite_id: link.id,
                expected_link_updated_at: link.updatedAt,
                expected_church_seats: seats.church,
                expected_dinner_seats: seats.dinner,
                normalized_name: buildGroupNormalizedName(host.name, plan.people),
                responder_name: host.name,
                people: plan.people.map((person) => personRow(person, isNew)),
                // Left out of an edit that doesn't mention them, so what was saved stays.
                ...(reply.generalNotes === undefined ? {} : { general_notes: reply.generalNotes }),
                ...(reply.mobile === undefined ? {} : { mobile }),
                ...(isNew
                    ? { submission_key: submissionKey, group_name: host.name, invite_password: invitePassword }
                    : {
                          invite_group_id: inviteGroupId,
                          removed_guest_ids: plan.removedGuestIds,
                          expected_people: Object.fromEntries(
                              rows.map((row) => [
                                  row.id,
                                  [
                                      row.church_invited,
                                      row.church_attending,
                                      row.church_request,
                                      row.dinner_invited,
                                      row.dinner_attending,
                                      row.dinner_request,
                                  ],
                              ]),
                          ),
                      }),
            },
        });
        if (error) {
            // Another new invite took the same password between the check and the save: pick another.
            if (error.code === "23505") continue;
            // Without `details`, which can quote the row, mobile number included, into the logs.
            throw new Error(`save_general_reply failed (${error.code}): ${error.message}`);
        }
        if (data?.status === "saved") {
            if (!isNew) await flagForNotion(supabase, inviteGroupId);
            return { inviteGroupId: data.invite_group_id, invitePassword, alreadySaved: false };
        }
        if (data?.status === "duplicate") return alreadySaved(await readGroup(supabase, data.invite_group_id));
        if (data?.status === "closed") return { status: 403, error: replyMessages.closed };
        if (data?.status === "deadline") return { status: 403, error: replyMessages.deadline };
        if (data?.status !== "changed") return { status: 404, error: replyMessages.missing };
    }
    return { status: 503, error: replyMessages.busy };
}

/** After a saved change: wait for "Update Notion", or stop waiting when only requests are left. Never fails the caller. */
async function flagForNotion(supabase, inviteGroupId) {
    try {
        const host = pickHost(await readGuests(supabase, inviteGroupId));
        if (host && !host.notion_page_id && onlyRequested(host)) {
            const { error } = await supabase.from("invite_guests").update({ notion_sync_pending: false }).eq("id", host.id);
            if (error) throw error;
            return false;
        }
        return await markNotionPending(supabase, { groupIds: [inviteGroupId] });
    } catch (error) {
        console.error("Unable to flag the reply for Notion.", error);
        return false;
    }
}

/** Every link with its seats, plus what waits for the couple. */
export async function readGeneralOverview(supabase) {
    let links;
    try {
        links = await selectAll(supabase, "general_invites", "*", (query) => query.order("created_at", { ascending: true }));
    } catch (error) {
        if (isMissingSchema(error)) return null;
        throw error;
    }
    return buildGeneralOverview(links.map(mapGeneralInvite), await listAdminInviteRows());
}

export async function createGeneralInvite(supabase, input) {
    const cleaned = cleanGeneralInvite(input);
    if (cleaned.error) return { status: 400, error: cleaned.error };
    const { data, error } = await supabase
        .from("general_invites")
        .insert({ ...toRow(cleaned.values), code: createLinkCode() })
        .select("*")
        .single();
    if (error) throw error;
    return { link: mapGeneralInvite(data) };
}

async function updateLink(supabase, id, values) {
    const { data, error } = await supabase
        .from("general_invites")
        .update({ ...values, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select("*")
        .single();
    if (error) throw error;
    return { link: mapGeneralInvite(data) };
}

const linkNotFound = { status: 404, error: "Link not found." };

/** Change a link's settings. The code never changes, and people already confirmed keep their seats. */
export async function updateGeneralInvite(supabase, id, input) {
    const existing = await readGeneralInvite(supabase, id);
    if (!existing) return linkNotFound;
    const cleaned = cleanGeneralInvite(input, existing);
    if (cleaned.error) return { status: 400, error: cleaned.error };
    return updateLink(supabase, id, toRow(cleaned.values));
}

export async function setGeneralInviteClosed(supabase, id, closed) {
    const existing = await readGeneralInvite(supabase, id);
    if (!existing) return linkNotFound;
    return updateLink(supabase, id, { closed_at: closed ? (existing.closedAt ?? new Date().toISOString()) : null });
}

const stale = { status: 409, error: "This request has changed since you opened it. Reload to see the latest." };

/** Approve, decline or undo requests on one invite: [{ guestId, event, decision }]. */
export async function decideGeneralRequests(supabase, inviteGroupId, choices) {
    if (!Array.isArray(choices) || !choices.length) return { status: 400, error: "Choose a request to answer." };
    const group = await readGroup(supabase, inviteGroupId);
    if (!group?.general_invite_id) return { status: 404, error: "Reply not found." };
    const rows = new Map((await readGuests(supabase, inviteGroupId)).map((row) => [String(row.id), row]));

    // People with the same change are written together, so a party is approved or declined as one.
    const batches = new Map();
    for (const choice of choices) {
        const row = rows.get(String(choice?.guestId));
        const place = row && decideRequest(mapInviteGuest(row), choice.event, choice.decision);
        if (!place) return stale;
        const column = `${choice.event}_request`;
        const key = JSON.stringify([choice.event, choice.decision, row[column] ?? null]);
        const batch = batches.get(key) ?? {
            ids: [],
            column,
            before: row[column] ?? null,
            values: {
                [`${choice.event}_invited`]: place[`${choice.event}Invited`],
                [`${choice.event}_attending`]: place[`${choice.event}Attending`],
                [column]: place[`${choice.event}Request`],
                updated_at: new Date().toISOString(),
            },
        };
        batch.ids.push(row.id);
        batches.set(key, batch);
    }

    let missed = false;
    for (const { ids, column, before, values } of batches.values()) {
        const query = supabase.from("invite_guests").update(values).eq("invite_group_id", inviteGroupId).in("id", ids);
        const { data, error } = await (before === null ? query.is(column, null) : query.eq(column, before)).select("id");
        if (error) throw error;
        if ((data ?? []).length !== new Set(ids).size) missed = true;
    }
    const notionPending = await flagForNotion(supabase, inviteGroupId);
    return missed ? stale : { notionPending };
}

/** Remember that two invites are different people. */
export async function dismissGeneralDuplicate(supabase, inviteGroupId, otherInviteGroupId) {
    const [group, other] = await Promise.all([readGroup(supabase, inviteGroupId), readGroup(supabase, otherInviteGroupId)]);
    if (!group || !other) return { status: 404, error: "Invite not found." };
    const dismissed = [...new Set([...(group.duplicate_dismissed_ids ?? []), other.id])];
    const { error } = await supabase
        .from("invite_groups")
        .update({ duplicate_dismissed_ids: dismissed, updated_at: new Date().toISOString() })
        .eq("id", group.id);
    if (error) throw error;
    return { dismissed: true };
}
