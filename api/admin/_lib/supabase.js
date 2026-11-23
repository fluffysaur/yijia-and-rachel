import { createClient } from "@supabase/supabase-js";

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
  };
}

const passwordWords = ["rose", "gold", "sage", "ivory", "dove", "pearl", "bloom", "vow", "joy", "lace", "ring", "toast"];

export function createInvitePassword() {
  const first = passwordWords[Math.floor(Math.random() * passwordWords.length)];
  const second = passwordWords[Math.floor(Math.random() * passwordWords.length)];
  const number = Math.floor(1000 + Math.random() * 9000);
  return `${first}-${second}-${number}`;
}

export async function createUniqueInvitePassword(supabase, requestedPassword = "") {
  const trimmed = String(requestedPassword || "").trim();
  if (trimmed) return trimmed;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = createInvitePassword();
    const { data, error } = await supabase
      .from("invite_groups")
      .select("id")
      .eq("invite_password", candidate)
      .maybeSingle();
    if (error) throw error;
    if (!data) return candidate;
  }

  return `${createInvitePassword()}-${Date.now().toString(36)}`;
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
  const [
    { data: inviteRows, error: inviteError },
    { data: guestRows, error: guestError },
    { data: responseRows, error: responseError },
  ] = await Promise.all([
    supabase.from("invite_groups").select("*").order("group_name", { ascending: true }),
    supabase.from("invite_guests").select("*").order("sort_order", { ascending: true }),
    supabase.from("rsvp_responses").select("*"),
  ]);

  if (inviteError) throw inviteError;
  if (guestError) throw guestError;
  if (responseError) throw responseError;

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
      rsvp,
    };
  });
}

export async function readGuestPasswords() {
  const fallback = {
    lunchPassword: process.env.LUNCH_PASSWORD || "church",
    fullPassword: process.env.FULL_PASSWORD || "dinner",
  };

  try {
    const supabase = getServiceClient();
    const { data, error } = await supabase
      .from("site_settings")
      .select("key,value")
      .in("key", ["lunch_password", "full_password"]);
    if (error) throw error;

    const values = Object.fromEntries((data ?? []).map((row) => [row.key, row.value]));
    return {
      lunchPassword: values.lunch_password || fallback.lunchPassword,
      fullPassword: values.full_password || fallback.fullPassword,
    };
  } catch {
    return fallback;
  }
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

export const defaultInviteMessageTemplates = {
  lunchTemplate: [
    "Dear {groupName}, you are invited to our wedding ceremony and lunch!",
    "",
    "{lunchDetails}",
    "",
    "Please RSVP on our wedding site by {rsvpDeadline}:",
    "{siteUrl}",
    "",
    "Your wedding site password is: {password}",
    "",
    "Please reply here if you have any questions.",
  ].join("\n"),
  dinnerTemplate: [
    "Dear {groupName}, you are invited to our wedding ceremony, lunch, and dinner banquet!",
    "",
    "{eventDetails}",
    "",
    "Please RSVP on our wedding site by {rsvpDeadline}:",
    "{siteUrl}",
    "",
    "Your wedding site password is: {password}",
    "",
    "Please reply here if you have any questions.",
  ].join("\n"),
  saveTheDateTemplate: [
    "Dear {groupName}, please save the date for Yi Jia & Rachel's wedding on {weddingDate}!",
    "",
    "Save the date link:",
    "{saveTheDateUrl}",
    "",
    "Formal invitation and RSVP details to follow.",
  ].join("\n"),
  saveTheDateUrl: "",
};

export async function readInviteMessageTemplates() {
  try {
    const supabase = getServiceClient();
    const { data, error } = await supabase
      .from("site_settings")
      .select("key,value")
      .in("key", ["invite_template_lunch", "invite_template_dinner", "invite_template_save_the_date", "save_the_date_url"]);
    if (error) throw error;

    const values = Object.fromEntries((data ?? []).map((row) => [row.key, row.value]));
    return {
      lunchTemplate: values.invite_template_lunch || defaultInviteMessageTemplates.lunchTemplate,
      dinnerTemplate: values.invite_template_dinner || defaultInviteMessageTemplates.dinnerTemplate,
      saveTheDateTemplate: values.invite_template_save_the_date || defaultInviteMessageTemplates.saveTheDateTemplate,
      saveTheDateUrl: values.save_the_date_url || defaultInviteMessageTemplates.saveTheDateUrl,
    };
  } catch {
    return defaultInviteMessageTemplates;
  }
}
