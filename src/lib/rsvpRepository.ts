import { demoInviteGroups, demoResponses } from "../data/demo";
import {
  getGuestDisplayName,
  type AdminSummary,
  type CheckInEventType,
  type GuestCheckInAttendee,
  type GuestCheckInState,
  type InviteGroup,
  type InviteGuest,
  type InviteMessageTemplates,
  type InviteWithRsvp,
  type RsvpDraft,
  type RsvpResponse,
  type RsvpSettings,
} from "../types/rsvp";
import { defaultInviteMessageTemplates } from "./inviteMessage";
import { normalizeName } from "./name";
import { readAccessSession, sessionDurationForRole, type AccessRole, type AccessSession } from "./access";
import { getSupabaseBrowserClient } from "./supabase";
import { normalizeDinnerMealOption } from "./rsvpValidation";
import type { NotionSyncApplied, NotionSyncPreview } from "../types/notionSync";

const demoActiveEventStorageKey = "wedding-demo-active-check-in-event";
const demoInviteGroupsStorageKey = "wedding-demo-invite-groups-v2";
const demoResponsesStorageKey = "wedding-demo-rsvp-responses-v2";
const demoGuestPasswordsStorageKey = "wedding-demo-guest-passwords";
const demoRsvpSettingsStorageKey = "wedding-demo-rsvp-settings";
const demoInviteMessageTemplatesStorageKey = "wedding-demo-invite-message-templates";

function demoInvitePassword(invite: InviteGroup) {
  return invite.invitePassword?.trim() || `demo-${invite.id.replace(/^demo-/, "")}`;
}

function normalizeGuest(guest: Partial<InviteGuest>, index: number): InviteGuest {
  return {
    id: guest.id || crypto.randomUUID(),
    sortOrder: typeof guest.sortOrder === "number" ? guest.sortOrder : index,
    name: String(guest.name ?? "").trim() || (guest.isPlusOne ? "Plus One" : `Guest ${index + 1}`),
    isPlusOne: Boolean(guest.isPlusOne),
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

function readDemoInviteGroups() {
  return readJson<InviteGroup[]>(
    demoInviteGroupsStorageKey,
    demoInviteGroups.map(withDemoInviteDefaults),
  ).map(withDemoInviteDefaults);
}

function writeDemoInviteGroups(invites: InviteGroup[]) {
  localStorage.setItem(demoInviteGroupsStorageKey, JSON.stringify(invites.map(withDemoInviteDefaults)));
}

function readDemoResponses() {
  return readJson<RsvpResponse[]>(demoResponsesStorageKey, demoResponses);
}

function writeDemoResponses(responses: RsvpResponse[]) {
  localStorage.setItem(demoResponsesStorageKey, JSON.stringify(responses));
}

function readDemoGuestPasswords() {
  return readJson(demoGuestPasswordsStorageKey, {
    lunchPassword: "church",
    fullPassword: "dinner",
  });
}

function readDemoRsvpSettings(): RsvpSettings {
  return readJson<RsvpSettings>(demoRsvpSettingsStorageKey, { rsvpDeadline: null });
}

function readDemoInviteMessageTemplates(): InviteMessageTemplates {
  return {
    ...defaultInviteMessageTemplates,
    ...readJson<Partial<InviteMessageTemplates>>(demoInviteMessageTemplatesStorageKey, {}),
  };
}

function assertRsvpWritesOpen(settings = readDemoRsvpSettings()) {
  if (settings.rsvpDeadline && Date.now() >= new Date(settings.rsvpDeadline).getTime()) {
    throw new Error("The RSVP deadline has passed. Please contact us for changes.");
  }
}

export function createDemoSessionForPassword(password: string): AccessSession | null {
  const normalizedPassword = password.trim();
  const { lunchPassword, fullPassword } = readDemoGuestPasswords();
  const adminPassword = import.meta.env.VITE_DEMO_ADMIN_PASSWORD || "admin";
  const now = Date.now();
  const guestExpiresAt = now + sessionDurationForRole("lunch");
  const adminExpiresAt = now + sessionDurationForRole("admin");

  if (normalizedPassword === adminPassword) {
    return { role: "admin" as const, expiresAt: adminExpiresAt, token: `demo-admin-${adminExpiresAt}`, inviteGroupId: null };
  }

  if (normalizedPassword === fullPassword) {
    return { role: "full" as const, expiresAt: guestExpiresAt, token: `demo-full-${guestExpiresAt}`, inviteGroupId: null };
  }

  if (normalizedPassword === lunchPassword) {
    return { role: "lunch" as const, expiresAt: guestExpiresAt, token: `demo-lunch-${guestExpiresAt}`, inviteGroupId: null };
  }

  const invite = readDemoInviteGroups().find((row) => row.invitePassword === normalizedPassword);
  if (invite) {
    const role: AccessRole = invite.guests.some((guest) => guest.dinnerInvited) ? "full" : "lunch";
    return { role, expiresAt: guestExpiresAt, token: `demo-${role}-${invite.id}-${guestExpiresAt}`, inviteGroupId: invite.id };
  }

  return null;
}

const mapInviteGuest = (row: Record<string, unknown>, index: number): InviteGuest => ({
  id: String(row.id ?? crypto.randomUUID()),
  sortOrder: Number(row.sort_order ?? row.sortOrder ?? index),
  name: String(row.name ?? ""),
  isPlusOne: Boolean(row.is_plus_one ?? row.isPlusOne),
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
});

function getDemoResponse(inviteGroupId: string) {
  return readDemoResponses().find((response) => response.inviteGroupId === inviteGroupId) ?? null;
}

function upsertDemoResponse(response: RsvpResponse) {
  const responses = readDemoResponses();
  writeDemoResponses([
    ...responses.filter((item) => item.id !== response.id && item.inviteGroupId !== response.inviteGroupId),
    response,
  ]);
}

function buildAdminSummary(rows: (InviteGroup & { rsvp: RsvpResponse | null })[]): AdminSummary {
  return rows.reduce<AdminSummary>(
    (summary, row) => {
      summary.totalInviteGroups += 1;

      if (!row.rsvp) {
        summary.pendingResponses += 1;
      }

      row.guests.forEach((guest) => {
        if (guest.churchInvited) summary.ceremonyInvited += 1;
        if (guest.dinnerInvited) summary.dinnerInvited += 1;

        if (row.rsvp) {
          if (guest.churchAttending) summary.ceremonyAttending += 1;
          if (guest.dinnerAttending) {
            summary.dinnerAttending += 1;
            const meal = normalizeDinnerMealOption(guest.dinnerMeal);
            summary.mealCounts[meal] = (summary.mealCounts[meal] || 0) + 1;
          }
        }
      });

      return summary;
    },
    {
      totalInviteGroups: 0,
      ceremonyInvited: 0,
      ceremonyAttending: 0,
      dinnerInvited: 0,
      dinnerAttending: 0,
      pendingResponses: 0,
      mealCounts: {
        "Standard (Chinese Banquet)": 0,
        Halal: 0,
        Vegetarian: 0,
      },
    },
  );
}

async function adminApiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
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
    throw new Error(payload?.error || "Admin request failed.");
  }
  if (!payload) {
    throw new Error("Admin request returned an empty response.");
  }
  return payload;
}

export async function searchInviteGroups(query: string): Promise<InviteGroup[]> {
  const normalized = normalizeName(query);
  if (normalized.length < 2) {
    return [];
  }

  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    return readDemoInviteGroups()
      .filter((invite) =>
        normalizeName(
          [
            invite.groupName,
            invite.invitePassword ?? "",
            ...invite.guests.flatMap((guest) => [guest.name, guest.customName ?? ""]),
          ].join(" "),
        ).includes(normalized),
      )
      .map(withDemoInviteStatus);
  }

  const { data, error } = await supabase.rpc("search_invite_groups", { search_text: normalized });
  if (error) {
    throw error;
  }

  return (data ?? []).map(mapInviteGroup);
}

export async function getInviteWithRsvp(inviteGroupId: string): Promise<InviteWithRsvp> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    const inviteGroup = readDemoInviteGroups().find((invite) => invite.id === inviteGroupId);
    if (!inviteGroup) {
      throw new Error("Invite group not found.");
    }

    return {
      inviteGroup: withDemoInviteStatus(inviteGroup),
      rsvp: getDemoResponse(inviteGroupId),
    };
  }

  const { data, error } = await supabase.rpc("get_public_rsvp", { p_invite_group_id: inviteGroupId });
  if (error) {
    throw error;
  }

  if (!data?.invite_group) {
    throw new Error("Invite group not found.");
  }

  return {
    inviteGroup: mapInviteGroup(data.invite_group),
    rsvp: data.rsvp_response ? mapRsvpResponse(data.rsvp_response) : null,
  };
}

export async function submitGuestRsvp(draft: RsvpDraft): Promise<InviteWithRsvp> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    assertRsvpWritesOpen();
    const invites = readDemoInviteGroups();
    const existingGroup = invites.find((invite) => invite.id === draft.inviteGroupId);
    if (!existingGroup) {
      throw new Error("Invite group not found.");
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

  const { error } = await supabase.rpc("submit_guest_rsvp", {
    payload: {
      invite_group_id: draft.inviteGroupId,
      responder_name: draft.responderName,
      general_notes: draft.generalNotes,
      guests: draft.guests,
    },
  });

  if (error) {
    throw error;
  }

  pushRsvpToNotion(draft.inviteGroupId);
  return getInviteWithRsvp(draft.inviteGroupId);
}

// Fire-and-forget: the RSVP is already saved, and the server marks failed Notion writes for retry.
function pushRsvpToNotion(inviteGroupId: string) {
  const session = readAccessSession();
  if (!session?.token) return;
  void fetch("/api/rsvp/notion-writeback", {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.token}` },
    body: JSON.stringify({ inviteGroupId }),
  }).catch(() => undefined);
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

export type CreateAdminGuestInput = {
  name: string;
  isPlusOne?: boolean;
  churchInvited: boolean;
  dinnerInvited: boolean;
  remarks?: string;
};

export async function createAdminInviteGroup(input: {
  groupName: string;
  invitePassword?: string;
  guests: CreateAdminGuestInput[];
  notes: string;
}) {
  const cleanedGuests: InviteGuest[] = input.guests
    .map((guest, index) =>
      normalizeGuest(
        {
          id: crypto.randomUUID(),
          sortOrder: index,
          name: guest.name.trim() || (guest.isPlusOne ? "Plus One" : ""),
          isPlusOne: Boolean(guest.isPlusOne),
          churchInvited: guest.churchInvited,
          dinnerInvited: guest.dinnerInvited,
          remarks: guest.remarks?.trim() ?? "",
        },
        index,
      ),
    )
    .filter((guest) => guest.name);

  const inviteGroup: InviteGroup = {
    id: crypto.randomUUID(),
    groupName: input.groupName.trim(),
    invitePassword: input.invitePassword?.trim() || undefined,
    guests: cleanedGuests,
    notes: input.notes.trim() || null,
    invitedAt: null,
  };

  if (!getSupabaseBrowserClient()) {
    const invite = withDemoInviteDefaults(inviteGroup);
    writeDemoInviteGroups([...readDemoInviteGroups(), invite]);
    return invite;
  }

  const payload = await adminApiJson<{ invite: InviteGroup }>("/api/admin/invites", {
    method: "POST",
    body: JSON.stringify(inviteGroup),
  });
  return payload.invite;
}

export async function deleteAdminInviteGroup(inviteGroupId: string) {
  if (!getSupabaseBrowserClient()) {
    writeDemoInviteGroups(readDemoInviteGroups().filter((invite) => invite.id !== inviteGroupId));
    writeDemoResponses(readDemoResponses().filter((response) => response.inviteGroupId !== inviteGroupId));
    return;
  }

  await adminApiJson<{ ok: boolean }>(`/api/admin/invites/${inviteGroupId}`, { method: "DELETE" });
}

export async function updateAdminInviteGroup(input: {
  id: string;
  groupName: string;
  invitePassword: string;
  guests: InviteGuest[];
  notes: string;
}) {
  if (!getSupabaseBrowserClient()) {
    const invites = readDemoInviteGroups();
    const existing = invites.find((invite) => invite.id === input.id);
    if (!existing) {
      throw new Error("Invite group not found.");
    }

    const updated = withDemoInviteDefaults({
      ...existing,
      groupName: input.groupName.trim(),
      invitePassword: input.invitePassword.trim(),
      guests: input.guests.map((guest, index) => normalizeGuest({ ...guest, sortOrder: index }, index)),
      notes: input.notes.trim() || null,
    });
    writeDemoInviteGroups(invites.map((invite) => (invite.id === input.id ? updated : invite)));
    return updated;
  }

  const payload = await adminApiJson<{ invite: InviteGroup }>(`/api/admin/invites/${input.id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
  return payload.invite;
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

export async function getGuestPasswords() {
  if (!getSupabaseBrowserClient()) {
    return readDemoGuestPasswords();
  }

  return adminApiJson<{ lunchPassword: string; fullPassword: string }>("/api/admin/settings/passwords");
}

export async function updateGuestPasswords(input: { lunchPassword: string; fullPassword: string }) {
  if (!getSupabaseBrowserClient()) {
    const passwords = {
      lunchPassword: input.lunchPassword.trim(),
      fullPassword: input.fullPassword.trim(),
    };
    localStorage.setItem(demoGuestPasswordsStorageKey, JSON.stringify(passwords));
    return passwords;
  }

  return adminApiJson<{ lunchPassword: string; fullPassword: string }>("/api/admin/settings/passwords", {
    method: "PUT",
    body: JSON.stringify(input),
  });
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

  return adminApiJson<InviteMessageTemplates>("/api/admin/settings/invite-messages");
}

export async function updateInviteMessageTemplates(input: InviteMessageTemplates): Promise<InviteMessageTemplates> {
  const templates: InviteMessageTemplates = {
    lunchTemplate: input.lunchTemplate.trim(),
    dinnerTemplate: input.dinnerTemplate.trim(),
    saveTheDateTemplate: input.saveTheDateTemplate?.trim() || defaultInviteMessageTemplates.saveTheDateTemplate,
    saveTheDateUrl: input.saveTheDateUrl?.trim() || "",
  };
  if (!templates.lunchTemplate || !templates.dinnerTemplate || !templates.saveTheDateTemplate) {
    throw new Error("Lunch, dinner, and save the date invite message templates are required.");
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
      throw new Error("Invite group not found.");
    }

    const updated = { ...existing, invitedAt };
    writeDemoInviteGroups(invites.map((invite) => (invite.id === inviteGroupId ? updated : invite)));
    return updated;
  }

  const payload = await adminApiJson<{ invite: InviteGroup }>(`/api/admin/invites/${inviteGroupId}/status`, {
    method: "PUT",
    body: JSON.stringify({ invitedAt }),
  });
  return payload.invite;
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
      const normalized = input.invitePassword.trim().toLowerCase();
      group = invites.find((item) => (item.invitePassword || "").trim().toLowerCase() === normalized);
    } else if (input.inviteGroupId) {
      group = invites.find((item) => item.id === input.inviteGroupId);
    }

    if (!group) {
      throw new Error("Invite group not found.");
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
  const params = new URLSearchParams();
  if (input.inviteGroupId) params.set("inviteGroupId", input.inviteGroupId);
  if (input.invitePassword) params.set("invitePassword", input.invitePassword);
  if (input.eventType) params.set("eventType", input.eventType);

  const response = await fetch(`/api/check-in?${params.toString()}`, {
    headers: session?.token ? { Authorization: `Bearer ${session.token}` } : {},
  });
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
  groupCreates: [{ ref: "new:group:demo family", groupName: "Demo Family", notionGroupKey: "group:demo family" }],
  groupUpdates: [
    { id: "demo-1", groupName: "Demo Friends", notionGroupKey: "group:demo friends", changes: ["linked to Notion"] },
  ],
  groupDeletes: [{ id: "demo-2", groupName: "Website Only Group", guestCount: 2, flagged: true }],
  guestInserts: [
    { groupRef: "new:group:demo family", groupName: "Demo Family", name: "Demo Guest A", slotType: "guest" },
    { groupRef: "new:group:demo family", groupName: "Demo Family", name: "Child", slotType: "child" },
  ],
  guestUpdates: [
    {
      id: "demo-guest-1",
      groupName: "Demo Friends",
      movedFrom: null,
      fields: { name: "Demo Guest B" },
      changes: ["dinner invited"],
      flagged: false,
    },
  ],
  guestDeletes: [],
  warnings: ['Invite groups "Demo Friends" and "Demo Frends" look alike. Check for a typo in Notion.'],
  stats: { notionRows: 6, notInvited: 1, missingName: 0 },
  flaggedCount: 1,
  pendingWritebacks: 0,
};

export async function previewNotionSync(): Promise<NotionSyncPreview> {
  if (!getSupabaseBrowserClient()) {
    return demoNotionSyncPreview;
  }

  const payload = await adminApiJson<{ preview: NotionSyncPreview }>("/api/admin/notion-sync");
  return payload.preview;
}

export async function applyNotionSync(confirmFlaggedCount: number): Promise<NotionSyncApplied> {
  if (!getSupabaseBrowserClient()) {
    throw new Error("Notion sync needs the live site. Demo mode only shows a sample preview.");
  }

  const payload = await adminApiJson<{ applied: NotionSyncApplied }>("/api/admin/notion-sync", {
    method: "POST",
    body: JSON.stringify({ confirmFlaggedCount }),
  });
  return payload.applied;
}
