import { demoInviteGroups, demoResponses } from "../data/demo";
import {
  getGuestDisplayName,
  type AdminSummary,
  type CheckInEventType,
  type GuestCheckInAttendee,
  type GuestCheckInState,
  type GuestSlotType,
  type InviteGroup,
  type InviteGuest,
  type InviteMessageTemplates,
  type InviteWithRsvp,
  type RsvpDraft,
  type RsvpResponse,
  type RsvpSettings,
} from "../types/rsvp";
import { defaultInviteMessageTemplates } from "./inviteMessage";
import { readAccessSession, sessionDurationForRole, type AccessRole, type AccessSession } from "./access";
import { getSupabaseBrowserClient } from "./supabase";
import { buildAdminSummary } from "./adminSummary";
import { cleanNameFix, nameFixProblem } from "./nameFix";
import { findDemoGeneralInvite, planDemoReply, readDemoGuestGeneralInvite } from "./demoGeneralInvites";
import { replyFromDraft } from "./generalReply";
import { applyMove, cleanCategoryInput } from "./inviteList";
import type { GeneralReply } from "../types/generalInvite";
import { normalizeDinnerMealOption } from "./rsvpValidation";
import {
  createUniquePasswordForName,
  formatInviteNameSlug,
  normalizeInvitePassword,
} from "./invitePassword";
import type { NotionConflictSide, NotionRemovalChoice, NotionSyncApplied, NotionSyncPreview } from "../types/notionSync";

const demoActiveEventStorageKey = "wedding-demo-active-check-in-event";
export const demoInviteGroupsStorageKey = "wedding-demo-invite-groups-v3";
const demoResponsesStorageKey = "wedding-demo-rsvp-responses-v3";
const demoRsvpSettingsStorageKey = "wedding-demo-rsvp-settings";
const demoInviteMessageTemplatesStorageKey = "wedding-demo-invite-message-templates";

function mainGuestName(invite: Pick<InviteGroup, "groupName" | "guests">) {
  return invite.guests.find((guest) => !guest.isPlusOne)?.name || invite.groupName;
}

function deterministicNumber(seed: string) {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return 1000 + (hash % 9000);
}

function demoInvitePassword(invite: InviteGroup) {
  if (invite.invitePassword?.trim()) return invite.invitePassword.trim();
  const slug = formatInviteNameSlug(mainGuestName(invite));
  return `${slug}-${deterministicNumber(invite.id || slug)}`;
}

function normalizeGuest(guest: Partial<InviteGuest>, index: number): InviteGuest {
  return {
    id: guest.id || crypto.randomUUID(),
    sortOrder: typeof guest.sortOrder === "number" ? guest.sortOrder : index,
    name: String(guest.name ?? "").trim() || (guest.isPlusOne ? "Plus One" : `Guest ${index + 1}`),
    isPlusOne: Boolean(guest.isPlusOne),
    slotType: guest.slotType ?? (guest.isPlusOne ? "plus_one" : "guest"),
    customName: guest.isPlusOne && guest.customName?.trim() ? guest.customName.trim() : null,
    churchInvited: guest.churchInvited ?? true,
    dinnerInvited: guest.dinnerInvited ?? false,
    churchAttending: Boolean(guest.churchAttending),
    dinnerAttending: Boolean(guest.dinnerAttending),
    dinnerMeal: normalizeDinnerMealOption(guest.dinnerMeal),
    dietaryPreference: String(guest.dietaryPreference ?? ""),
    remarks: String(guest.remarks ?? ""),
    churchCheckedIn: Boolean(guest.churchCheckedIn),
    dinnerCheckedIn: Boolean(guest.dinnerCheckedIn),
    notionPageId: guest.notionPageId ?? null,
    tableName: guest.tableName ?? null,
    notionRsvpStatus: guest.notionRsvpStatus ?? null,
    suggestedName: guest.suggestedName?.trim() || null,
    childAge: guest.childAge ?? null,
    churchRequest: guest.churchRequest ?? null,
    dinnerRequest: guest.dinnerRequest ?? null,
  };
}

function withDemoInviteDefaults(invite: InviteGroup): InviteGroup {
  return {
    ...invite,
    invitePassword: demoInvitePassword(invite),
    guests: (invite.guests ?? []).map(normalizeGuest).sort((a, b) => a.sortOrder - b.sortOrder),
  };
}

function withDemoInviteStatus(invite: InviteGroup): InviteGroup {
  return {
    ...withDemoInviteDefaults(invite),
    hasSubmitted: getDemoResponse(invite.id) !== null,
  };
}

function readJson<T>(key: string, fallback: T): T {
  const stored = localStorage.getItem(key);
  if (!stored) return fallback;

  try {
    return JSON.parse(stored) as T;
  } catch {
    return fallback;
  }
}

export function readDemoInviteGroups() {
  return readJson<InviteGroup[]>(
    demoInviteGroupsStorageKey,
    demoInviteGroups.map(withDemoInviteDefaults),
  ).map(withDemoInviteDefaults);
}

export function writeDemoInviteGroups(invites: InviteGroup[]) {
  localStorage.setItem(demoInviteGroupsStorageKey, JSON.stringify(invites.map(withDemoInviteDefaults)));
}

function readDemoResponses() {
  return readJson<RsvpResponse[]>(demoResponsesStorageKey, demoResponses);
}

function writeDemoResponses(responses: RsvpResponse[]) {
  localStorage.setItem(demoResponsesStorageKey, JSON.stringify(responses));
}

export function readDemoRsvpSettings(): RsvpSettings {
  return readJson<RsvpSettings>(demoRsvpSettingsStorageKey, { rsvpDeadline: null });
}

/** Fill any unset or empty template with its default; ignores every other key. */
function withTemplateDefaults(stored: { lunchTemplate?: unknown; dinnerTemplate?: unknown } | null): InviteMessageTemplates {
  const pick = (value: unknown, fallback: string) => (typeof value === "string" && value.trim() ? value : fallback);
  return {
    lunchTemplate: pick(stored?.lunchTemplate, defaultInviteMessageTemplates.lunchTemplate),
    dinnerTemplate: pick(stored?.dinnerTemplate, defaultInviteMessageTemplates.dinnerTemplate),
  };
}

function readDemoInviteMessageTemplates(): InviteMessageTemplates {
  return withTemplateDefaults(readJson<Record<string, unknown>>(demoInviteMessageTemplatesStorageKey, {}));
}

export function assertRsvpWritesOpen(settings = readDemoRsvpSettings()) {
  if (settings.rsvpDeadline && Date.now() >= new Date(settings.rsvpDeadline).getTime()) {
    throw new Error("The RSVP deadline has passed. Please contact us for changes.");
  }
}

export function createDemoSessionForPassword(password: string): AccessSession | null {
  const normalizedPassword = password.trim();
  const adminPassword = import.meta.env.VITE_DEMO_ADMIN_PASSWORD || "admin";
  const now = Date.now();
  const guestExpiresAt = now + sessionDurationForRole("lunch");
  const adminExpiresAt = now + sessionDurationForRole("admin");

  if (normalizedPassword === adminPassword) {
    return {
      role: "admin" as const,
      expiresAt: adminExpiresAt,
      token: `demo-admin-${adminExpiresAt}`,
      inviteGroupId: null,
    };
  }

  const normalizedInvitePassword = normalizeInvitePassword(password);
  const invite = normalizedInvitePassword
    ? readDemoInviteGroups().find(
        (row) => normalizeInvitePassword(row.invitePassword ?? "") === normalizedInvitePassword,
      )
    : undefined;
  if (invite) return createDemoGuestSession(invite);

  const general = findDemoGeneralInvite(normalizedInvitePassword);
  if (general) {
    // Opening the link again on the device that replied through it goes back to that reply.
    const ownId = readAccessSession()?.inviteGroupId;
    const own = readDemoInviteGroups().find((row) => row.id === ownId && row.generalInviteId === general.id);
    if (own) return createDemoGuestSession(own);
    const role: AccessRole = general.includesDinner ? "full" : "lunch";
    return {
      role,
      expiresAt: guestExpiresAt,
      token: `demo-${role}-${general.id}-${guestExpiresAt}`,
      inviteGroupId: null,
      generalInviteId: general.id,
    };
  }

  return null;
}

export function createDemoGuestSession(invite: InviteGroup): AccessSession {
  const expiresAt = Date.now() + sessionDurationForRole("lunch");
  const role: AccessRole = invite.guests.some((guest) => guest.dinnerInvited || guest.dinnerRequest === "requested")
    ? "full"
    : "lunch";
  return { role, expiresAt, token: `demo-${role}-${invite.id}-${expiresAt}`, inviteGroupId: invite.id };
}

const mapInviteGuest = (row: Record<string, unknown>, index: number): InviteGuest => ({
  id: String(row.id ?? crypto.randomUUID()),
  sortOrder: Number(row.sort_order ?? row.sortOrder ?? index),
  name: String(row.name ?? ""),
  isPlusOne: Boolean(row.is_plus_one ?? row.isPlusOne),
  slotType: (row.slot_type ?? row.slotType ?? ((row.is_plus_one ?? row.isPlusOne) ? "plus_one" : "guest")) as GuestSlotType,
  customName: row.custom_name ?? row.customName ? String(row.custom_name ?? row.customName) : null,
  churchInvited: Boolean(row.church_invited ?? row.churchInvited ?? true),
  dinnerInvited: Boolean(row.dinner_invited ?? row.dinnerInvited ?? false),
  churchAttending: Boolean(row.church_attending ?? row.churchAttending ?? false),
  dinnerAttending: Boolean(row.dinner_attending ?? row.dinnerAttending ?? false),
  dinnerMeal: normalizeDinnerMealOption(row.dinner_meal ?? row.dinnerMeal),
  dietaryPreference:
    row.dietary_preference ?? row.dietaryPreference ? String(row.dietary_preference ?? row.dietaryPreference) : "",
  remarks: row.remarks ? String(row.remarks) : "",
  churchCheckedIn: Boolean(row.church_checked_in ?? row.churchCheckedIn ?? false),
  dinnerCheckedIn: Boolean(row.dinner_checked_in ?? row.dinnerCheckedIn ?? false),
  tableName: row.table_name ?? row.tableName ? String(row.table_name ?? row.tableName) : null,
  notionRsvpStatus:
    row.notion_rsvp_status ?? row.notionRsvpStatus ? String(row.notion_rsvp_status ?? row.notionRsvpStatus) : null,
  suggestedName: row.suggested_name ?? row.suggestedName ? String(row.suggested_name ?? row.suggestedName) : null,
  childAge: typeof row.childAge === "number" ? row.childAge : null,
  churchRequest: (row.churchRequest ?? null) as InviteGuest["churchRequest"],
  dinnerRequest: (row.dinnerRequest ?? null) as InviteGuest["dinnerRequest"],
});

const mapInviteGroup = (row: Record<string, unknown>): InviteGroup => {
  const rawGuests = Array.isArray(row.guests) ? (row.guests as Record<string, unknown>[]) : [];
  return {
    id: String(row.id),
    groupName: String(row.group_name ?? row.groupName),
    invitePassword:
      row.invite_password || row.invitePassword ? String(row.invite_password ?? row.invitePassword) : null,
    invitedAt: row.invited_at || row.invitedAt ? String(row.invited_at ?? row.invitedAt) : null,
    guests: rawGuests.map(mapInviteGuest).sort((a, b) => a.sortOrder - b.sortOrder),
    notes: row.notes ? String(row.notes) : null,
    hasSubmitted: Boolean(row.has_submitted ?? row.hasSubmitted),
    category: row.category ? String(row.category) : null,
    sortOrder: Number(row.sort_order ?? row.sortOrder ?? 0),
    generalInviteId: row.generalInviteId ? String(row.generalInviteId) : null,
  };
};

const mapRsvpResponse = (row: Record<string, unknown>): RsvpResponse => ({
  id: String(row.id),
  inviteGroupId: String(row.invite_group_id ?? row.inviteGroupId),
  responderName: String(row.responder_name ?? row.responderName),
  generalNotes: row.general_notes ?? row.generalNotes ? String(row.general_notes ?? row.generalNotes) : "",
  lockedForGuestEdit: Boolean(row.locked_for_guest_edit ?? row.lockedForGuestEdit),
  submittedAt: String(row.submitted_at ?? row.submittedAt),
  updatedAt: String(row.updated_at ?? row.updatedAt),
  source: (row.source ?? "site") === "notion" ? "notion" : "site",
});

function getDemoResponse(inviteGroupId: string) {
  return readDemoResponses().find((response) => response.inviteGroupId === inviteGroupId) ?? null;
}

export function upsertDemoResponse(response: RsvpResponse) {
  const responses = readDemoResponses();
  writeDemoResponses([
    ...responses.filter((item) => item.id !== response.id && item.inviteGroupId !== response.inviteGroupId),
    response,
  ]);
}

export async function adminApiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = readAccessSession();
  if (session?.role !== "admin") {
    throw new Error("Admin session required.");
  }

  const response = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.token}`,
      ...init.headers,
    },
  });
  const payload = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok) {
    if (payload?.error) throw new Error(payload.error);
    // A platform timeout or crash returns no JSON body; surface the status instead.
    throw new Error(
      response.status === 504
        ? "The server timed out (HTTP 504)."
        : `Admin request failed (HTTP ${response.status}).`,
    );
  }
  if (!payload) {
    throw new Error("Admin request returned an empty response.");
  }
  return payload;
}

export async function getInviteWithRsvp(inviteGroupId: string): Promise<InviteWithRsvp> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    const inviteGroup = readDemoInviteGroups().find((invite) => invite.id === inviteGroupId);
    if (!inviteGroup) {
      throw new Error("Invite not found.");
    }

    return {
      inviteGroup: withDemoInviteStatus(inviteGroup),
      rsvp: getDemoResponse(inviteGroupId),
      ...readDemoReplyRules(inviteGroup),
    };
  }

  return guestRsvpApi();
}

/** The link's rules and the personal password for a reply that came through a general link; nothing for a personal invite. */
export function readDemoReplyRules(invite: InviteGroup): Pick<InviteWithRsvp, "generalInvite" | "invitePassword"> {
  if (!invite.generalInviteId) return {};
  return {
    generalInvite: readDemoGuestGeneralInvite(
      invite.generalInviteId,
      readDemoInviteGroups(),
      readDemoRsvpSettings().rsvpDeadline,
    ),
    invitePassword: invite.invitePassword ?? undefined,
  };
}

export class SessionExpiredError extends Error {}

/** Call /api/rsvp as the signed-in guest. */
export async function guestApiJson<T>(method: "GET" | "POST" | "PATCH", body?: unknown): Promise<T> {
  const session = readAccessSession();
  if (!session?.token) {
    throw new SessionExpiredError("Your session has expired. Please sign in again.");
  }

  const response = await fetch("/api/rsvp", {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => null)) as (T & { error?: string }) | null;

  if (response.status === 401) {
    throw new SessionExpiredError(payload?.error || "Your session has expired. Please sign in again.");
  }
  if (!response.ok || !payload) {
    throw new Error(payload?.error || "Unable to load your RSVP right now.");
  }
  return payload;
}

export type RsvpPayload = {
  inviteGroup?: Record<string, unknown>;
  rsvp?: Record<string, unknown> | null;
  generalInvite?: InviteWithRsvp["generalInvite"];
  invitePassword?: string | null;
};

export function mapRsvpPayload(payload: RsvpPayload): InviteWithRsvp {
  if (!payload.inviteGroup) throw new Error("Unable to load your RSVP right now.");
  return {
    inviteGroup: mapInviteGroup(payload.inviteGroup),
    rsvp: payload.rsvp ? mapRsvpResponse(payload.rsvp) : null,
    ...(payload.generalInvite ? { generalInvite: payload.generalInvite } : {}),
    ...(payload.invitePassword ? { invitePassword: payload.invitePassword } : {}),
  };
}

// The server picks the invite from the signed session, so a guest can only reach their own RSVP.
async function guestRsvpApi(
  draft?: RsvpDraft,
  nameFix?: { guestId: string; suggestedName: string },
): Promise<InviteWithRsvp> {
  return mapRsvpPayload(
    nameFix
      ? await guestApiJson<RsvpPayload>("PATCH", nameFix)
      : draft
        ? await guestApiJson<RsvpPayload>("POST", {
            responderName: draft.responderName,
            generalNotes: draft.generalNotes,
            guests: draft.guests,
          })
        : await guestApiJson<RsvpPayload>("GET"),
  );
}

/**
 * Save a guest's suggested fix for how their name is written. It is stored beside the official name
 * (one pending fix per guest) and never changes it; an admin accepts or dismisses it later.
 * Independent of the RSVP itself, so it works before or after replying.
 */
export async function suggestGuestNameFix(inviteGroupId: string, guestId: string, suggestedName: string): Promise<string> {
  const next = cleanNameFix(suggestedName);
  if (!getSupabaseBrowserClient()) {
    const invites = readDemoInviteGroups();
    const invite = invites.find((item) => item.id === inviteGroupId);
    const guest = invite?.guests.find((item) => item.id === guestId && !item.isPlusOne);
    if (!invite || !guest) throw new Error("We couldn't find that guest on your invite.");
    const problem = nameFixProblem(guest.name, next);
    if (problem) throw new Error(problem);
    writeDemoInviteGroups(
      invites.map((item) =>
        item.id === inviteGroupId
          ? { ...item, guests: item.guests.map((row) => (row.id === guestId ? { ...row, suggestedName: next } : row)) }
          : item,
      ),
    );
    return next;
  }

  const result = await guestRsvpApi(undefined, { guestId, suggestedName: next });
  return result.inviteGroup.guests.find((guest) => guest.id === guestId)?.suggestedName ?? next;
}

/** Change a reply that came through a general link, within the link's rules. */
export function editDemoGeneralReply(inviteGroupId: string, reply: GeneralReply): InviteWithRsvp {
  assertRsvpWritesOpen();
  const invites = readDemoInviteGroups();
  const existing = invites.find((invite) => invite.id === inviteGroupId);
  if (!existing?.generalInviteId) throw new Error("Invite not found.");
  const { people, mobile } = planDemoReply(existing.generalInviteId, invites, existing, reply);
  const updated = withDemoInviteDefaults({
    ...existing,
    guests: people.map((person) => ({
      ...normalizeGuest(existing.guests.find((guest) => guest.id === person.id) ?? {}, person.sortOrder),
      ...person,
      id: person.id ?? crypto.randomUUID(),
    })),
    mobile: mobile === undefined ? existing.mobile : mobile,
    notionSyncPending: true,
  });
  writeDemoInviteGroups(invites.map((invite) => (invite.id === inviteGroupId ? updated : invite)));

  const saved = getDemoResponse(inviteGroupId);
  const now = new Date().toISOString();
  const response: RsvpResponse = {
    id: saved?.id ?? crypto.randomUUID(),
    inviteGroupId,
    responderName: existing.groupName,
    generalNotes: reply.generalNotes?.trim() ?? saved?.generalNotes ?? "",
    lockedForGuestEdit: true,
    submittedAt: saved?.submittedAt ?? now,
    updatedAt: now,
  };
  upsertDemoResponse(response);
  return { inviteGroup: withDemoInviteStatus(updated), rsvp: response, ...readDemoReplyRules(updated) };
}

export async function submitGuestRsvp(draft: RsvpDraft): Promise<InviteWithRsvp> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    assertRsvpWritesOpen();
    const invites = readDemoInviteGroups();
    const existingGroup = invites.find((invite) => invite.id === draft.inviteGroupId);
    if (!existingGroup) {
      throw new Error("Invite not found.");
    }
    if (existingGroup.generalInviteId) {
      return editDemoGeneralReply(existingGroup.id, {
        ...replyFromDraft(existingGroup.guests, draft.guests),
        generalNotes: draft.generalNotes,
      });
    }

    const draftByGuestId = new Map(draft.guests.map((g) => [g.guestId, g]));
    const updatedGuests: InviteGuest[] = existingGroup.guests.map((guest) => {
      const submitted = draftByGuestId.get(guest.id);
      if (!submitted) {
        return {
          ...guest,
          churchAttending: false,
          dinnerAttending: false,
        };
      }

      const churchAttending = Boolean(guest.churchInvited && submitted.churchAttending);
      const dinnerAttending = Boolean(guest.dinnerInvited && submitted.dinnerAttending);
      const customName = guest.isPlusOne ? submitted.customName.trim() || null : guest.customName;

      if (guest.isPlusOne && (churchAttending || dinnerAttending) && !customName) {
        throw new Error(`Please enter a name for ${guest.name.trim() || "your +1 guest"}.`);
      }

      return {
        ...guest,
        customName,
        churchAttending,
        dinnerAttending,
        dinnerMeal: normalizeDinnerMealOption(submitted.dinnerMeal),
        dietaryPreference: submitted.dietaryPreference.trim(),
      };
    });

    const updatedGroup: InviteGroup = {
      ...existingGroup,
      guests: updatedGuests,
      hasSubmitted: true,
    };
    writeDemoInviteGroups(invites.map((item) => (item.id === updatedGroup.id ? updatedGroup : item)));

    const existingResponse = getDemoResponse(draft.inviteGroupId);
    const now = new Date().toISOString();
    const response: RsvpResponse = {
      id: existingResponse?.id ?? crypto.randomUUID(),
      inviteGroupId: draft.inviteGroupId,
      responderName: draft.responderName.trim(),
      generalNotes: draft.generalNotes.trim(),
      lockedForGuestEdit: true,
      submittedAt: existingResponse?.submittedAt ?? now,
      updatedAt: now,
    };
    upsertDemoResponse(response);

    return { inviteGroup: updatedGroup, rsvp: response };
  }

  return guestRsvpApi(draft);
}

export async function getAdminSummary(): Promise<AdminSummary> {
  if (!getSupabaseBrowserClient()) {
    return buildAdminSummary(await listAdminInvites());
  }

  const payload = await adminApiJson<{ summary: AdminSummary }>("/api/admin/summary");
  return payload.summary;
}

export async function listAdminInvites() {
  if (!getSupabaseBrowserClient()) {
    const responses = readDemoResponses();
    return readDemoInviteGroups()
      .map((invite) => ({
        ...withDemoInviteStatus(invite),
        rsvp: responses.find((response) => response.inviteGroupId === invite.id) ?? null,
      }))
      .sort((first, second) => first.groupName.localeCompare(second.groupName));
  }

  const payload = await adminApiJson<{ rows: (InviteGroup & { rsvp: RsvpResponse | null })[] }>("/api/admin/invites");
  return payload.rows;
}

/** The website-owned guest fields an admin can change; the guest list itself comes from Notion. */
export type AdminGuestEdit = Pick<
  InviteGuest,
  | "id"
  | "customName"
  | "churchAttending"
  | "dinnerAttending"
  | "dinnerMeal"
  | "dietaryPreference"
  | "remarks"
  | "churchCheckedIn"
  | "dinnerCheckedIn"
> &
  Partial<Pick<InviteGuest, "churchInvited" | "dinnerInvited">>;

/** A +1 or child slot to add to an invite. */
export type AdminNewSlot = {
  slotType: "plus_one" | "child";
  churchInvited: boolean;
  dinnerInvited: boolean;
  customName?: string | null;
};

function makeDemoSlot(slot: AdminNewSlot, sortOrder: number): InviteGuest {
  return normalizeGuest(
    {
      name: slot.slotType === "child" ? "Child" : "Plus One",
      isPlusOne: true,
      slotType: slot.slotType,
      customName: slot.customName ?? null,
      churchInvited: slot.churchInvited,
      dinnerInvited: slot.dinnerInvited,
      notionRsvpStatus: null,
    },
    sortOrder,
  );
}

export async function updateAdminInviteGroup(input: {
  id: string;
  invitePassword: string;
  guests: AdminGuestEdit[];
  notes: string;
  groupName?: string;
  /** Pass null to clear the category; omit to leave it alone. */
  category?: string | null;
  /** 0-based position among the target category's other invites. */
  position?: number;
  addGuests?: AdminNewSlot[];
  /** +1 or child slots to remove; main guests are never removed. */
  removeGuestIds?: string[];
  /** Guests' suggested names to accept (the admin may have edited them); renames the guest and clears the tag. */
  acceptNameFixes?: { guestId: string; name: string }[];
  /** Guests whose suggested name is dismissed: clears the tag, nothing else changes. */
  dismissNameFixGuestIds?: string[];
}) {
  if (!getSupabaseBrowserClient()) {
    const invites = readDemoInviteGroups();
    const existing = invites.find((invite) => invite.id === input.id);
    if (!existing) {
      throw new Error("Invite not found.");
    }

    if (input.dismissNameFixGuestIds) {
      const dismissed = new Set(input.dismissNameFixGuestIds);
      const cleared: InviteGroup = {
        ...existing,
        guests: existing.guests.map((guest) => (dismissed.has(guest.id) ? { ...guest, suggestedName: null } : guest)),
      };
      writeDemoInviteGroups(invites.map((invite) => (invite.id === input.id ? cleared : invite)));
      return withDemoInviteDefaults(cleared);
    }

    const trimmedPassword = input.invitePassword.trim();
    const normalizedPassword = normalizeInvitePassword(trimmedPassword);
    if (!trimmedPassword || !normalizedPassword) {
      throw new Error("Invite password is required.");
    }
    if (
      invites.some(
        (invite) =>
          invite.id !== input.id &&
          normalizeInvitePassword(invite.invitePassword ?? "") === normalizedPassword,
      )
    ) {
      throw new Error("Invite password must be unique.");
    }

    const editById = new Map(input.guests.map((guest) => [guest.id, guest]));
    const acceptedNames = new Map(
      (input.acceptNameFixes ?? [])
        .map((fix) => [fix.guestId, cleanNameFix(fix.name)] as const)
        .filter(([, name]) => name),
    );
    const removeIds = new Set(input.removeGuestIds ?? []);
    const guests = existing.guests
      .filter((guest) => !(removeIds.has(guest.id) && guest.isPlusOne))
      .map((guest): InviteGuest => {
        const merged = { ...guest, ...editById.get(guest.id) };
        const acceptedName = guest.isPlusOne ? undefined : acceptedNames.get(guest.id);
        return {
          ...merged,
          ...(acceptedName ? { name: acceptedName, suggestedName: null } : {}),
          churchAttending: Boolean(merged.churchInvited && merged.churchAttending),
          dinnerAttending: Boolean(merged.dinnerInvited && merged.dinnerAttending),
          // Inviting someone by hand settles what they asked for through a general link.
          churchRequest: merged.churchInvited ? null : merged.churchRequest,
          dinnerRequest: merged.dinnerInvited ? null : merged.dinnerRequest,
        };
      });
    (input.addGuests ?? []).forEach((slot, index) => guests.push(makeDemoSlot(slot, guests.length + index)));
    let updated = withDemoInviteDefaults({
      ...existing,
      invitePassword: trimmedPassword,
      groupName:
        input.groupName?.trim() ||
        acceptedNames.get(existing.guests.find((guest) => guest.name === existing.groupName && !guest.isPlusOne)?.id ?? "") ||
        existing.groupName,
      category: input.category === undefined ? (existing.category ?? null) : cleanCategoryInput(input.category),
      guests,
      notes: input.notes.trim() || null,
      notionSyncPending: true,
    });
    let all = invites.map((invite) => (invite.id === input.id ? updated : invite));
    if (input.category !== undefined || input.position !== undefined) {
      all = applyMove(all, input.id, updated.category ?? null, input.position ?? Number.MAX_SAFE_INTEGER);
      updated = all.find((invite) => invite.id === input.id) as InviteGroup;
    }
    writeDemoInviteGroups(all);
    return updated;
  }

  const payload = await adminApiJson<{ invite: InviteGroup }>(`/api/admin/invites/${input.id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
  return payload.invite;
}

/** Create an invite with a main guest; the site owns the guest list, and "Update Notion" sends it there. */
export async function createAdminInvite(input: {
  groupName: string;
  category: string | null;
  /** 0-based position among the category's invites; omit for the end. */
  position?: number;
  churchInvited?: boolean;
  dinnerInvited?: boolean;
}): Promise<InviteGroup> {
  const groupName = input.groupName.trim();
  if (!groupName) throw new Error("An invite needs a name.");
  const category = cleanCategoryInput(input.category);
  // A new invite is church only unless chosen otherwise.
  const churchInvited = input.churchInvited ?? true;
  const dinnerInvited = input.dinnerInvited ?? false;

  if (!getSupabaseBrowserClient()) {
    const invites = readDemoInviteGroups();
    const invitePassword = createUniquePasswordForName(
      groupName,
      new Set(invites.map((invite) => normalizeInvitePassword(invite.invitePassword ?? ""))),
    );
    const created = withDemoInviteDefaults({
      id: crypto.randomUUID(),
      groupName,
      invitePassword,
      category,
      sortOrder: 0,
      notionSyncPending: true,
      guests: [normalizeGuest({ name: groupName, churchInvited, dinnerInvited }, 0)],
    });
    const all = applyMove([...invites, created], created.id, category, input.position ?? Number.MAX_SAFE_INTEGER);
    writeDemoInviteGroups(all);
    return all.find((invite) => invite.id === created.id) as InviteGroup;
  }

  const payload = await adminApiJson<{ invite: InviteGroup }>("/api/admin/invites", {
    method: "POST",
    body: JSON.stringify({
      groupName,
      category,
      position: input.position,
      guests: [{ name: groupName, slotType: "guest", churchInvited, dinnerInvited }],
    }),
  });
  return payload.invite;
}

/** Remove an invite; its Notion pages are archived first (restorable in Notion for 30 days). */
export async function deleteAdminInvite(inviteGroupId: string, options: { keepalive?: boolean } = {}): Promise<void> {
  if (!getSupabaseBrowserClient()) {
    writeDemoInviteGroups(readDemoInviteGroups().filter((invite) => invite.id !== inviteGroupId));
    writeDemoResponses(readDemoResponses().filter((response) => response.inviteGroupId !== inviteGroupId));
    return;
  }

  await adminApiJson<{ removed: boolean }>(`/api/admin/invites/${inviteGroupId}`, {
    method: "DELETE",
    keepalive: options.keepalive,
  });
}

export async function updateAdminRsvp(response: RsvpResponse) {
  if (!getSupabaseBrowserClient()) {
    upsertDemoResponse({
      ...response,
      updatedAt: new Date().toISOString(),
      submittedAt: response.submittedAt || new Date().toISOString(),
      lockedForGuestEdit: true,
    });
    return;
  }

  await adminApiJson<{ ok: boolean }>(`/api/admin/rsvp/${response.id}`, {
    method: "PUT",
    body: JSON.stringify({ response }),
  });
}

export async function deleteAdminRsvp(responseId: string) {
  if (!getSupabaseBrowserClient()) {
    const response = readDemoResponses().find((item) => item.id === responseId);
    writeDemoResponses(readDemoResponses().filter((item) => item.id !== responseId));
    if (response) {
      const invites = readDemoInviteGroups();
      writeDemoInviteGroups(
        invites.map((invite) =>
          invite.id === response.inviteGroupId
            ? {
                ...invite,
                guests: invite.guests.map((guest) => ({
                  ...guest,
                  churchAttending: false,
                  dinnerAttending: false,
                })),
              }
            : invite,
        ),
      );
    }
    return;
  }

  await adminApiJson<{ ok: boolean }>(`/api/admin/rsvp/${responseId}`, { method: "DELETE" });
}

export async function setAdminCheckIn(
  inviteGroupId: string,
  eventType: CheckInEventType,
  checkedInGuestIds: string[],
) {
  if (!getSupabaseBrowserClient()) {
    const checkedSet = new Set(checkedInGuestIds);
    const invites = readDemoInviteGroups();
    writeDemoInviteGroups(
      invites.map((invite) =>
        invite.id === inviteGroupId
          ? {
              ...invite,
              guests: invite.guests.map((guest) =>
                eventType === "ceremony"
                  ? { ...guest, churchCheckedIn: checkedSet.has(guest.id) }
                  : { ...guest, dinnerCheckedIn: checkedSet.has(guest.id) },
              ),
            }
          : invite,
      ),
    );
    return;
  }

  await adminApiJson<{ ok: boolean }>("/api/admin/check-ins", {
    method: "PUT",
    body: JSON.stringify({ inviteGroupId, eventType, checkedInGuestIds }),
  });
}

export type AdminGuestTableResult = { tableName: string | null; guestIds: string[]; notionPending: boolean };

/** Same rules as the server: Notion select names can't contain commas, and blank clears the table. */
function normalizeTableName(value: string | null) {
  const name = String(value ?? "").replace(/,/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
  return name || null;
}

/** Hosts of a Notion row share a page id with their +1/kid slots (`<page>:plus_one:1`). */
function sameNotionRow(guest: Pick<InviteGuest, "id" | "notionPageId">, target: Pick<InviteGuest, "id" | "notionPageId">) {
  if (guest.id === target.id) return true;
  const host = (id?: string | null) => (id ? id.split(":")[0] : null);
  return Boolean(host(target.notionPageId)) && host(guest.notionPageId) === host(target.notionPageId);
}

/** Reassign a dinner table on the day; synced guests move with their whole Notion row. */
export async function setAdminGuestTable(guestId: string, tableName: string | null): Promise<AdminGuestTableResult> {
  if (!getSupabaseBrowserClient()) {
    const next = normalizeTableName(tableName);
    const invites = readDemoInviteGroups();
    const target = invites.flatMap((invite) => invite.guests).find((guest) => guest.id === guestId);
    if (!target) throw new Error("Guest not found.");
    const guestIds: string[] = [];
    writeDemoInviteGroups(
      invites.map((invite) => ({
        ...invite,
        guests: invite.guests.map((guest) => {
          if (!sameNotionRow(guest, target)) return guest;
          guestIds.push(guest.id);
          return { ...guest, tableName: next };
        }),
      })),
    );
    return { tableName: next, guestIds, notionPending: false };
  }

  return adminApiJson<AdminGuestTableResult>("/api/admin/check-ins", {
    method: "PATCH",
    body: JSON.stringify({ guestId, tableName }),
  });
}

export async function regenerateInvitePasswords(): Promise<{ updated: number }> {
  if (!getSupabaseBrowserClient()) {
    const invites = readDemoInviteGroups();
    const used = new Set<string>();
    const next = invites.map((invite) => ({
      ...invite,
      invitePassword: createUniquePasswordForName(mainGuestName(invite), used),
    }));
    writeDemoInviteGroups(next);
    return { updated: next.length };
  }

  return adminApiJson<{ updated: number }>("/api/admin/settings/invite-passwords", { method: "POST" });
}

export async function getRsvpSettings(): Promise<RsvpSettings> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    return readDemoRsvpSettings();
  }

  const { data, error } = await supabase.rpc("get_rsvp_settings");
  if (error) {
    throw error;
  }

  return {
    rsvpDeadline: data?.rsvp_deadline ? String(data.rsvp_deadline) : null,
  };
}

export async function updateRsvpSettings(input: RsvpSettings): Promise<RsvpSettings> {
  const rsvpDeadline = input.rsvpDeadline?.trim() || null;
  if (rsvpDeadline && Number.isNaN(new Date(rsvpDeadline).getTime())) {
    throw new Error("RSVP deadline must be a valid date and time.");
  }

  if (!getSupabaseBrowserClient()) {
    const settings = { rsvpDeadline };
    localStorage.setItem(demoRsvpSettingsStorageKey, JSON.stringify(settings));
    return settings;
  }

  return adminApiJson<RsvpSettings>("/api/admin/settings/rsvp", {
    method: "PUT",
    body: JSON.stringify({ rsvpDeadline }),
  });
}

export async function getInviteMessageTemplates(): Promise<InviteMessageTemplates> {
  if (!getSupabaseBrowserClient()) {
    return readDemoInviteMessageTemplates();
  }

  return withTemplateDefaults(
    await adminApiJson<{ lunchTemplate: string | null; dinnerTemplate: string | null }>("/api/admin/settings/invite-messages"),
  );
}

export async function updateInviteMessageTemplates(input: InviteMessageTemplates): Promise<InviteMessageTemplates> {
  const templates: InviteMessageTemplates = {
    lunchTemplate: input.lunchTemplate.trim(),
    dinnerTemplate: input.dinnerTemplate.trim(),
  };
  if (!templates.lunchTemplate || !templates.dinnerTemplate) {
    throw new Error("Lunch and dinner invite message templates are required.");
  }

  if (!getSupabaseBrowserClient()) {
    localStorage.setItem(demoInviteMessageTemplatesStorageKey, JSON.stringify(templates));
    return templates;
  }

  return adminApiJson<InviteMessageTemplates>("/api/admin/settings/invite-messages", {
    method: "PUT",
    body: JSON.stringify(templates),
  });
}

export async function updateAdminInviteStatus(inviteGroupId: string, invitedAt: string | null) {
  if (!getSupabaseBrowserClient()) {
    const invites = readDemoInviteGroups();
    const existing = invites.find((invite) => invite.id === inviteGroupId);
    if (!existing) {
      throw new Error("Invite not found.");
    }

    const updated = { ...existing, invitedAt, notionSyncPending: Boolean(invitedAt) || existing.notionSyncPending };
    writeDemoInviteGroups(invites.map((invite) => (invite.id === inviteGroupId ? updated : invite)));
    return updated;
  }

  const payload = await adminApiJson<{ invite: InviteGroup; notionPending?: boolean }>(`/api/admin/invites/${inviteGroupId}/status`, {
    method: "PUT",
    body: JSON.stringify({ invitedAt }),
  });
  return { ...payload.invite, notionSyncPending: Boolean(payload.notionPending) };
}

export type NotionUpdateResult = {
  /** Invites still not in Notion. */
  waiting: number;
  /** Invites held back because Notion was edited too; the Notion Sync review settles them. */
  needsReview: number;
  /** Notion refused some changes. */
  failed: boolean;
};

/** Send every waiting website change to Notion, in as many calls as it takes while progress is made. */
export async function sendChangesToNotion(): Promise<NotionUpdateResult> {
  if (!getSupabaseBrowserClient()) {
    writeDemoInviteGroups(readDemoInviteGroups().map((invite) => ({ ...invite, notionSyncPending: false })));
    return { waiting: 0, needsReview: 0, failed: false };
  }

  let previous = Number.POSITIVE_INFINITY;
  for (;;) {
    const result = await adminApiJson<NotionUpdateResult>("/api/admin/notion-sync", { method: "PUT" });
    if (result.waiting === 0 || result.waiting >= previous) return result;
    previous = result.waiting;
  }
}

export async function getActiveCheckInEvent(): Promise<CheckInEventType> {
  if (!getSupabaseBrowserClient()) {
    const stored = localStorage.getItem(demoActiveEventStorageKey);
    return stored === "dinner" ? "dinner" : "ceremony";
  }

  try {
    const response = await fetch("/api/admin/settings/active-event");
    if (!response.ok) return "ceremony";
    const data = (await response.json()) as { activeEvent?: CheckInEventType };
    return data.activeEvent === "dinner" ? "dinner" : "ceremony";
  } catch {
    return "ceremony";
  }
}

export async function setActiveCheckInEvent(event: CheckInEventType): Promise<CheckInEventType> {
  if (!getSupabaseBrowserClient()) {
    localStorage.setItem(demoActiveEventStorageKey, event);
    return event;
  }

  const payload = await adminApiJson<{ activeEvent: CheckInEventType }>("/api/admin/settings/active-event", {
    method: "PUT",
    body: JSON.stringify({ activeEvent: event }),
  });
  return payload.activeEvent;
}

export async function getGuestCheckInState(input: {
  inviteGroupId?: string;
  invitePassword?: string;
  eventType?: CheckInEventType;
}): Promise<GuestCheckInState> {
  if (!getSupabaseBrowserClient()) {
    const invites = readDemoInviteGroups();
    let group: InviteGroup | undefined;

    if (input.invitePassword) {
      const normalized = normalizeInvitePassword(input.invitePassword);
      group = normalized
        ? invites.find((item) => normalizeInvitePassword(item.invitePassword ?? "") === normalized)
        : undefined;
    } else if (input.inviteGroupId) {
      group = invites.find((item) => item.id === input.inviteGroupId);
    }

    if (!group) {
      throw new Error("Invite not found.");
    }

    const eventType = input.eventType ?? (await getActiveCheckInEvent());
    const rsvp = getDemoResponse(group.id);
    const hasRsvp = rsvp !== null;

    const attendingGuests = hasRsvp
      ? group.guests.filter((g) => (eventType === "ceremony" ? g.churchAttending : g.dinnerAttending))
      : [];

    const candidateGuests = attendingGuests.length
      ? attendingGuests
      : group.guests.filter((g) => (eventType === "ceremony" ? g.churchInvited : g.dinnerInvited));

    const attendees: GuestCheckInAttendee[] = candidateGuests.map((guest) => ({
      guestId: guest.id,
      name: getGuestDisplayName(guest),
      isPlusOne: guest.isPlusOne,
      checkedIn: eventType === "ceremony" ? guest.churchCheckedIn : guest.dinnerCheckedIn,
    }));

    const checkedInGuestIds = attendees.filter((a) => a.checkedIn).map((a) => a.guestId);

    return {
      inviteGroup: withDemoInviteStatus(group),
      eventType,
      attendees,
      checkedInGuestIds,
      hasRsvp,
    };
  }

  const session = readAccessSession();
  const authHeaders: Record<string, string> = session?.token
    ? { Authorization: `Bearer ${session.token}` }
    : {};

  let response: Response;
  if (input.invitePassword !== undefined) {
    response = await fetch("/api/check-in", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders,
      },
      body: JSON.stringify({
        invitePassword: input.invitePassword,
        ...(input.inviteGroupId ? { inviteGroupId: input.inviteGroupId } : {}),
        ...(input.eventType ? { eventType: input.eventType } : {}),
      }),
    });
  } else {
    const params = new URLSearchParams();
    if (input.inviteGroupId) params.set("inviteGroupId", input.inviteGroupId);
    if (input.eventType) params.set("eventType", input.eventType);
    const query = params.toString();

    response = await fetch(query ? `/api/check-in?${query}` : "/api/check-in", {
      headers: authHeaders,
    });
  }
  if (!response.ok) {
    const errorPayload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(errorPayload?.error || "Unable to load check-in details.");
  }
  return (await response.json()) as GuestCheckInState;
}

export async function submitGuestCheckIn(input: {
  inviteGroupId: string;
  eventType: CheckInEventType;
  checkedInGuestIds: string[];
}): Promise<{ ok: boolean }> {
  if (!getSupabaseBrowserClient()) {
    await setAdminCheckIn(input.inviteGroupId, input.eventType, input.checkedInGuestIds);
    return { ok: true };
  }

  const session = readAccessSession();
  const response = await fetch("/api/check-in", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    const errorPayload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(errorPayload?.error || "Unable to submit check-in.");
  }

  return { ok: true };
}

// Demo mode has no Notion connection, so the preview is a fixed sample with placeholder names.
const demoNotionSyncPreview: NotionSyncPreview = {
  cutover: true,
  groupCreates: [
    {
      ref: "new:solo:demo-page-a",
      groupName: "Demo Guest A",
      notionGroupKey: "solo:demo-page-a",
    },
  ],
  groupUpdates: [],
  groupDeletes: [],
  guestInserts: [
    { groupRef: "new:solo:demo-page-a", groupName: "Demo Guest A", name: "Demo Guest A", slotType: "guest" },
  ],
  guestUpdates: [],
  guestDeletes: [],
  rsvpCreates: [],
  rsvpDeletes: [],
  invitedUpdates: [],
  warnings: ["1 Notion row(s) have no Guest Name and were skipped."],
  stats: { notionRows: 6, notInvited: 1, missingName: 1 },
  flaggedCount: 0,
  uncategorisedCount: 1,
  conflicts: [
    {
      guestId: "demo-guest-2",
      name: "Demo Guest D",
      groupName: "Demo Guest D",
      fields: [
        { field: "category", label: "Category", notion: "Friends", website: "Family" },
        { field: "churchInvited", label: "Church invite", notion: "Not invited", website: "Invited" },
        { field: "table", label: "Table", notion: "Table 3", website: "Table 5" },
        { field: "dietary", label: "Dietary", notion: "Vegetarian", website: "Vegan" },
      ],
      notionEditedAt: "2026-11-20T09:00:00.000Z",
      websiteEditedAt: "2026-11-21T14:30:00.000Z",
      preferred: "notion",
    },
    {
      guestId: "demo-guest-3",
      name: "Demo Guest E",
      groupName: "Demo Guest E",
      fields: [{ field: "plusOnes", label: "+1s", notion: "None", website: "Church 1, Dinner 1" }],
      notionEditedAt: "2026-11-20T10:00:00.000Z",
      websiteEditedAt: "2026-11-19T10:00:00.000Z",
      preferred: "notion",
    },
    {
      guestId: "demo-guest-4",
      name: "Demo Guest F",
      groupName: "Demo Guest F",
      fields: [
        {
          field: "kids",
          label: "Kids",
          notion: "None",
          website: "Church 1",
          blocked:
            "Notion has fewer kid slots, but a kid slot on the website has a name or an RSVP. Remove it on the website first, or keep the website.",
        },
      ],
      notionEditedAt: "2026-11-20T11:00:00.000Z",
      websiteEditedAt: "2026-11-19T11:00:00.000Z",
      preferred: "website",
      blocked:
        "Notion has fewer kid slots, but a kid slot on the website has a name or an RSVP. Remove it on the website first, or keep the website.",
    },
  ],
  notionRemovals: [
    { groupId: "demo-removed-1", groupName: "Demo Guest G", pageId: "demo-page-g", guestCount: 2, hasRsvp: false },
    { groupId: "demo-removed-2", groupName: "Demo Guest H", pageId: "demo-page-h", guestCount: 1, hasRsvp: true },
  ],
  pendingWritebacks: 0,
};

export async function previewNotionSync(): Promise<NotionSyncPreview> {
  if (!getSupabaseBrowserClient()) {
    return demoNotionSyncPreview;
  }

  const payload = await adminApiJson<{ preview: NotionSyncPreview }>("/api/admin/notion-sync");
  return payload.preview;
}

export async function applyNotionSync(
  confirmFlaggedCount: number,
  conflictChoices: Record<string, NotionConflictSide> = {},
  removalChoices: Record<string, NotionRemovalChoice> = {},
): Promise<NotionSyncApplied> {
  if (!getSupabaseBrowserClient()) {
    throw new Error("Notion sync needs the live site. Demo mode only shows a sample preview.");
  }

  const payload = await adminApiJson<{ applied: NotionSyncApplied }>("/api/admin/notion-sync", {
    method: "POST",
    body: JSON.stringify({ confirmFlaggedCount, conflictChoices, removalChoices }),
  });
  return payload.applied;
}
