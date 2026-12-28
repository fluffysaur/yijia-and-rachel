import { createClient } from "@supabase/supabase-js";
import { createInvitePassword, createUniquePasswordForName, normalizeInvitePassword } from "./invitePassword.js";
import { selectAll } from "./paged.js";
import { readNotionChangedIds } from "./notionChanged.js";

let client = null;

export function getServiceClient() {
  const url = process.env.VITE_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !secretKey) {
    throw new Error("VITE_SUPABASE_URL and SUPABASE_SECRET_KEY are required.");
  }

  client ??= createClient(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return client;
}

export function normalizeDinnerMealOption(meal) {
  if (meal === "Halal" || meal === "Vegetarian") {
    return meal;
  }
  return "Standard (Chinese Banquet)";
}

export function mapInviteGuest(row, fallbackSortOrder = 0) {
  return {
    id: String(row.id),
    sortOrder: Number(row.sort_order ?? row.sortOrder ?? fallbackSortOrder),
    name: String(row.name ?? ""),
    isPlusOne: Boolean(row.is_plus_one ?? row.isPlusOne),
    slotType: row.slot_type ?? row.slotType ?? ((row.is_plus_one ?? row.isPlusOne) ? "plus_one" : "guest"),
    customName: row.custom_name ?? row.customName ? String(row.custom_name ?? row.customName) : null,
    churchInvited: Boolean(row.church_invited ?? row.churchInvited ?? true),
    dinnerInvited: Boolean(row.dinner_invited ?? row.dinnerInvited ?? false),
    churchAttending: Boolean(row.church_attending ?? row.churchAttending ?? false),
    dinnerAttending: Boolean(row.dinner_attending ?? row.dinnerAttending ?? false),
    dinnerMeal: normalizeDinnerMealOption(row.dinner_meal ?? row.dinnerMeal),
    dietaryPreference: row.dietary_preference ?? row.dietaryPreference ? String(row.dietary_preference ?? row.dietaryPreference) : "",
    remarks: row.remarks ? String(row.remarks) : "",
    churchCheckedIn: Boolean(row.church_checked_in ?? row.churchCheckedIn ?? false),
    dinnerCheckedIn: Boolean(row.dinner_checked_in ?? row.dinnerCheckedIn ?? false),
    notionPageId: row.notion_page_id ?? row.notionPageId ?? null,
    tableName: row.table_name ?? row.tableName ?? null,
    notionRsvpStatus: row.notion_rsvp_status ?? row.notionRsvpStatus ?? null,
    // A name fix the guest suggested; the official name stays until an admin accepts it.
    suggestedName: row.suggested_name ?? row.suggestedName ?? null,
    childAge: row.child_age ?? row.childAge ?? null,
    // Asked for but not given: such a guest is neither invited to nor attending that event.
    churchRequest: row.church_request ?? row.churchRequest ?? null,
    dinnerRequest: row.dinner_request ?? row.dinnerRequest ?? null,
  };
}

export function mapInviteGroup(row, guestRows = null) {
  const rawGuests = Array.isArray(guestRows)
    ? guestRows
    : Array.isArray(row.guests)
      ? row.guests
      : [];

  return {
    id: String(row.id),
    groupName: String(row.group_name ?? row.groupName),
    invitePassword:
      row.invite_password || row.invitePassword ? String(row.invite_password ?? row.invitePassword) : null,
    invitedAt: row.invited_at || row.invitedAt ? String(row.invited_at ?? row.invitedAt) : null,
    guests: rawGuests
      .map((guest, index) => mapInviteGuest(guest, index))
      .sort((a, b) => a.sortOrder - b.sortOrder),
    notes: row.notes ? String(row.notes) : null,
    hasSubmitted: Boolean(row.has_submitted ?? row.hasSubmitted),
    notionGroupKey: row.notion_group_key ?? row.notionGroupKey ?? null,
    category: row.category ?? null,
    sortOrder: Number(row.sort_order ?? row.sortOrder ?? 0),
    // True while the invite's latest changes have not reached Notion (shown as "Not in Notion yet").
    notionSyncPending: rawGuests.some((guest) => Boolean(guest.notion_sync_pending ?? guest.notionSyncPending)),
    generalInviteId: row.general_invite_id ?? row.generalInviteId ?? null,
    // For the couple only: never sent to guests, Notion or the logs.
    mobile: row.mobile ?? null,
    duplicateDismissedIds: row.duplicate_dismissed_ids ?? row.duplicateDismissedIds ?? [],
  };
}

/** Fresh passwords for `namesOrCount`, distinct (ignoring case/spaces/hyphens) from each other and existing invites. */
export async function createUniqueInvitePasswords(supabase, namesOrCount, generate = createInvitePassword) {
  const names = typeof namesOrCount === "number"
    ? Array.from({ length: Math.max(0, namesOrCount) }, () => "")
    : Array.from(namesOrCount ?? []);
  if (names.length === 0) return [];
  const rows = await selectAll(supabase, "invite_groups", "invite_password");
  const taken = new Set(rows.map((row) => normalizeInvitePassword(row.invite_password)).filter(Boolean));
  return names.map((name) => createUniquePasswordForName(name, taken, generate));
}

/** Look up an invite group by password, ignoring case, spaces, and hyphens. */
export async function findInviteGroupByPassword(supabase, password) {
  const normalized = normalizeInvitePassword(password);
  if (!normalized) return null;
  const rows = await selectAll(supabase, "invite_groups", "id,invite_password");
  return rows.find((row) => normalizeInvitePassword(row.invite_password) === normalized) ?? null;
}

/** What an invite's guests may see: "full" once anyone on it is invited to dinner or waiting to hear about it. */
export async function readInviteRole(supabase, inviteGroupId) {
  const { data: dinnerGuests, error } = await supabase
    .from("invite_guests")
    .select("id")
    .eq("invite_group_id", inviteGroupId)
    .eq("dinner_invited", true)
    .limit(1);
  if (error) throw error;
  if ((dinnerGuests ?? []).length > 0) return "full";

  // Every column, so this also works before the general invites migration adds dinner_request.
  const { data: guests, error: guestsError } = await supabase
    .from("invite_guests")
    .select("*")
    .eq("invite_group_id", inviteGroupId);
  if (guestsError) throw guestsError;
  return (guests ?? []).some((guest) => guest.dinner_request === "requested") ? "full" : "lunch";
}

export function mapResponse(row) {
  return {
    id: String(row.id),
    inviteGroupId: String(row.invite_group_id ?? row.inviteGroupId),
    responderName: String(row.responder_name ?? row.responderName),
    generalNotes: row.general_notes || row.generalNotes ? String(row.general_notes ?? row.generalNotes) : "",
    lockedForGuestEdit: Boolean(row.locked_for_guest_edit ?? row.lockedForGuestEdit),
    submittedAt: String(row.submitted_at ?? row.submittedAt),
    updatedAt: String(row.updated_at ?? row.updatedAt),
    source: (row.source ?? "site") === "notion" ? "notion" : "site",
  };
}

export function normalizeName(value) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function buildGroupNormalizedName(groupName, guests = []) {
  const guestTokens = guests.flatMap((guest) => [guest.name, guest.customName || ""]).filter(Boolean);
  return normalizeName([groupName, ...guestTokens].join(" "));
}

export async function listAdminInviteRows() {
  const supabase = getServiceClient();
  const [inviteRows, guestRows, responseRows] = await Promise.all([
    selectAll(supabase, "invite_groups", "*", (query) => query.order("group_name", { ascending: true })),
    selectAll(supabase, "invite_guests", "*", (query) => query.order("sort_order", { ascending: true })),
    selectAll(supabase, "rsvp_responses", "*"),
  ]);

  const changedIds = await readNotionChangedIds(supabase);
  const guestsByGroup = new Map();
  (guestRows ?? []).forEach((guest) => {
    const list = guestsByGroup.get(guest.invite_group_id) ?? [];
    list.push(guest);
    guestsByGroup.set(guest.invite_group_id, list);
  });

  const responseByGroup = new Map();
  (responseRows ?? []).forEach((response) => {
    responseByGroup.set(response.invite_group_id, response);
  });

  return (inviteRows ?? []).map((inviteRow) => {
    const responseRow = responseByGroup.get(inviteRow.id);
    const rsvp = responseRow ? mapResponse(responseRow) : null;
    const groupGuests = guestsByGroup.get(inviteRow.id) ?? [];

    return {
      ...mapInviteGroup(
        { ...inviteRow, has_submitted: Boolean(rsvp) },
        groupGuests,
      ),
      // Notion edited this invite (or its push was held back) and the Sync review has not settled it.
      notionChanged: changedIds.has(String(inviteRow.id)),
      rsvp,
    };
  });
}

export async function readRsvpSettings() {
  try {
    const supabase = getServiceClient();
    const { data, error } = await supabase
      .from("site_settings")
      .select("key,value")
      .eq("key", "rsvp_deadline")
      .maybeSingle();
    if (error) throw error;

    return {
      rsvpDeadline: data?.value || null,
    };
  } catch {
    return {
      rsvpDeadline: null,
    };
  }
}

/**
 * Saved invite message templates. A template that was never saved is null: the
 * client supplies the default wording. Read failures throw so the client can
 * block saving instead of overwriting saved wording with defaults.
 */
export async function readInviteMessageTemplates() {
  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("site_settings")
    .select("key,value")
    .in("key", ["invite_template_lunch", "invite_template_dinner"]);
  if (error) throw error;

  const values = Object.fromEntries((data ?? []).map((row) => [row.key, row.value]));
  return {
    lunchTemplate: values.invite_template_lunch || null,
    dinnerTemplate: values.invite_template_dinner || null,
  };
}
