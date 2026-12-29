// Editable public site copy: the section list, the shape of each section and the read from site_content.
// The admin save (PUT in api/content.js) reuses validateSectionValue and adds the event rules below.

export const SECTION_KEYS = ["hero", "story", "ceremony", "dinner", "faq", "qa", "contact"];

const eventFields = [
  "label",
  "title",
  "date",
  "startTime",
  "endTime",
  "venueName",
  "address",
  "attire",
  "description",
  "mapUrl",
  "mapEmbedUrl",
];

const isRecord = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const isText = (value) => typeof value === "string";

// Every field must be present with the right type, and nothing else is allowed.
function hasExactFields(value, fields) {
  return isRecord(value) && Object.keys(value).length === fields.length && fields.every((field) => Object.hasOwn(value, field));
}

const isTextRecord = (fields) => (value) => hasExactFields(value, fields) && fields.every((field) => isText(value[field]));

const isQuestionList = (value) =>
  hasExactFields(value, ["items"]) &&
  Array.isArray(value.items) &&
  value.items.every((item) => isTextRecord(["question", "answer"])(item));

const checks = {
  hero: isTextRecord(["headline", "body"]),
  story: (value) =>
    hasExactFields(value, ["title", "paragraphs"]) && isText(value.title) && Array.isArray(value.paragraphs) && value.paragraphs.every(isText),
  ceremony: isTextRecord(eventFields),
  dinner: isTextRecord([...eventFields, "rsvpNote"]),
  faq: isQuestionList,
  qa: isQuestionList,
  contact: (value) => {
    if (!isRecord(value) || !Object.hasOwn(value, "body") || !isText(value.body)) return false;
    const keys = Object.keys(value);
    if (keys.length === 1) return true;
    return keys.length === 2 && Object.hasOwn(value, "title") && isText(value.title);
  },
};

/** Checks one section's value. Returns { ok: true, value } or { ok: false, error }. */
export function validateSectionValue(key, value) {
  if (!Object.hasOwn(checks, key)) return { ok: false, error: `Unknown section "${key}".` };
  if (!checks[key](value)) return { ok: false, error: `The ${key} section is malformed.` };
  return { ok: true, value };
}

/** Sections a session may read. The dinner details go only to dinner-level roles, never to lunch guests. */
export function sectionKeysForRole(role) {
  return role === "lunch" ? SECTION_KEYS.filter((key) => key !== "dinner") : SECTION_KEYS;
}

/**
 * Reads the sections a role may see as { key: { value, updatedAt, updatedBy } }.
 * Throws when the read fails or a section is missing or malformed: callers never fall back to defaults.
 */
export async function readSiteContent(supabase, role) {
  const keys = sectionKeysForRole(role);
  const { data, error } = await supabase.from("site_content").select("key, value, updated_at, updated_by").in("key", keys);
  if (error) throw error;

  const rows = new Map((data ?? []).map((row) => [row.key, row]));
  const sections = {};
  for (const key of keys) {
    const row = rows.get(key);
    if (!row) throw new Error(`The ${key} section is missing.`);
    const checked = validateSectionValue(key, row.value);
    if (!checked.ok) throw new Error(checked.error);
    sections[key] = { value: checked.value, updatedAt: row.updated_at, updatedBy: row.updated_by ?? null };
  }
  return sections;
}

// ---- Event details (ceremony and dinner) ----

const SECTION_LABELS = {
  hero: "Hero",
  story: "Our story",
  ceremony: "Ceremony",
  dinner: "Dinner",
  faq: "FAQ",
  qa: "Q&A",
  contact: "Contact",
};

export const sectionLabel = (key) => SECTION_LABELS[key] ?? key;

const TIME_PATTERN = /^(1[0-2]|[1-9]):([0-5]\d) (AM|PM)$/;

/** Minutes after midnight for a stored "h:mm AM" time, or null when it is not in that format. */
export function minutesOfDay(time) {
  const match = TIME_PATTERN.exec(time);
  if (!match) return null;
  return (Number(match[1]) % 12) * 60 + Number(match[2]) + (match[3] === "PM" ? 720 : 0);
}

const isRealDate = (date) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
};

/** The Google Maps search for a venue: what the small map and, without an exact link, the Directions button use. */
export function venueQuery(event) {
  return [event.venueName, event.address].map((part) => part.trim()).filter(Boolean).join(", ");
}

export const mapSearchUrl = (event) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venueQuery(event))}`;

export const mapEmbedUrl = (event) => `https://maps.google.com/maps?q=${encodeURIComponent(venueQuery(event))}&output=embed`;

const SEARCH_URL_PREFIX = "https://www.google.com/maps/search/?api=1&query=";

/** True for the link made from the venue and address, as opposed to an exact link an admin pasted. */
export const isDerivedMapLink = (url) => url.startsWith(SEARCH_URL_PREFIX);

/** Only Google Maps links are accepted for the exact map link. */
export function isGoogleMapsLink(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase();
  if (host === "maps.app.goo.gl") return true;
  if (host === "goo.gl") return url.pathname.startsWith("/maps");
  if (host === "maps.google.com") return true;
  return /^(www\.)?google\.(com|com\.sg)$/.test(host) && url.pathname.startsWith("/maps");
}

/**
 * Checks an event before it is saved and fills in the derived map fields.
 * Returns { ok: true, value } with mapUrl and mapEmbedUrl worked out from the venue, or { ok: false, error }.
 */
export function prepareEventForSave(key, value) {
  const checked = validateSectionValue(key, value);
  if (!checked.ok) return checked;

  const event = Object.fromEntries(Object.entries(value).map(([field, text]) => [field, text.trim()]));
  for (const field of ["label", "title", "venueName", "address"]) {
    if (!event[field]) return { ok: false, error: `The ${field} cannot be empty.` };
  }
  if (!isRealDate(event.date)) return { ok: false, error: "Pick a valid date." };
  const start = minutesOfDay(event.startTime);
  const end = minutesOfDay(event.endTime);
  if (start === null || end === null) return { ok: false, error: "Pick a start and end time." };
  if (end <= start) return { ok: false, error: "The end time must be after the start time." };

  const exact = event.mapUrl && !isDerivedMapLink(event.mapUrl) ? event.mapUrl : "";
  if (exact && !isGoogleMapsLink(exact)) return { ok: false, error: "The exact map link must be a Google Maps link." };

  return { ok: true, value: { ...event, mapUrl: exact || mapSearchUrl(event), mapEmbedUrl: mapEmbedUrl(event) } };
}

export const isEventKey = (key) => key === "ceremony" || key === "dinner";

/**
 * Checks and tidies a text section (hero, story, FAQ, Q&A, contact) before it is saved: text is trimmed,
 * empty story paragraphs are dropped and required fields must not be blank.
 */
export function prepareTextSectionForSave(key, value) {
  const checked = validateSectionValue(key, value);
  if (!checked.ok) return checked;

  switch (key) {
    case "hero":
      if (!value.headline.trim()) return { ok: false, error: "The headline cannot be empty." };
      return { ok: true, value: { headline: value.headline.trim(), body: value.body.trim() } };
    case "story":
      if (!value.title.trim()) return { ok: false, error: "The title cannot be empty." };
      return {
        ok: true,
        value: { title: value.title.trim(), paragraphs: value.paragraphs.map((text) => text.trim()).filter(Boolean) },
      };
    case "contact":
      return {
        ok: true,
        value: Object.hasOwn(value, "title")
          ? { title: value.title.trim(), body: value.body.trim() }
          : { body: value.body.trim() },
      };
    default: {
      const items = value.items.map((item) => ({ question: item.question.trim(), answer: item.answer.trim() }));
      if (items.some((item) => !item.question || !item.answer)) {
        return { ok: false, error: "Every item needs a question and an answer." };
      }
      return { ok: true, value: { items } };
    }
  }
}

// ---- History ----

export const HISTORY_LIMIT = 100;

/**
 * The saved versions of one section, newest first, plus the original text (what the section said before its
 * first recorded save, so the seed text stays reachable). Throws when the read fails.
 */
export async function readSiteContentHistory(supabase, key) {
  if (!SECTION_KEYS.includes(key)) return { status: 400, body: { error: `Unknown section "${key}".` } };
  const { data, error } = await supabase
    .from("site_content_history")
    .select("id, before, after, saved_by, saved_at")
    .eq("key", key)
    .order("saved_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  if (error) throw error;

  const rows = data ?? [];
  const versions = rows.map((row) => ({ id: row.id, value: row.after, savedBy: row.saved_by ?? null, savedAt: row.saved_at }));
  // With a truncated list the oldest row is not the first save, so the original is unknown.
  const oldest = rows.length < HISTORY_LIMIT ? rows[rows.length - 1] : null;
  return { status: 200, body: { versions, original: oldest?.before ?? null } };
}

// ---- Saving ----

const sameInstant = (a, b) => new Date(a).getTime() === new Date(b).getTime();

function minutesAgo(iso, now) {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}

export const conflictMessage = (key, row, now = Date.now()) =>
  `${row.updated_by || "Another admin"} saved ${sectionLabel(key)} ${minutesAgo(row.updated_at, now)}. Reload to see their version, then reapply your change.`;

const currentOf = (row) => ({ value: row.value, updatedAt: row.updated_at, updatedBy: row.updated_by ?? null });

/**
 * Saves one section if nobody saved it since `expectedUpdatedAt`.
 * Returns { status: 200, body } on success, { status: 409, body } for a stale save, or { status: 4xx } for bad input.
 * Throws when the database fails. The history row is written after the update (no transaction without new SQL),
 * so a history failure is logged and reported in the body but never undoes the save.
 */
export async function saveSiteContent(supabase, { key, value, expectedUpdatedAt, savedBy }) {
  const prepared = isEventKey(key) ? prepareEventForSave(key, value) : prepareTextSectionForSave(key, value);
  if (!prepared.ok) return { status: 400, body: { error: prepared.error } };
  if (typeof expectedUpdatedAt !== "string" || Number.isNaN(new Date(expectedUpdatedAt).getTime())) {
    return { status: 400, body: { error: "Missing the section's last-saved time. Reload and try again." } };
  }
  const name = typeof savedBy === "string" ? savedBy.trim().slice(0, 40) : "";

  const read = async () => {
    const { data, error } = await supabase.from("site_content").select("key, value, updated_at, updated_by").eq("key", key).maybeSingle();
    if (error) throw error;
    return data;
  };

  const row = await read();
  if (!row) return { status: 404, body: { error: `The ${sectionLabel(key)} section does not exist.` } };
  if (!sameInstant(row.updated_at, expectedUpdatedAt)) {
    return { status: 409, body: { error: conflictMessage(key, row), current: currentOf(row) } };
  }

  const updatedAt = new Date().toISOString();
  const { data: updated, error } = await supabase
    .from("site_content")
    .update({ value: prepared.value, updated_at: updatedAt, updated_by: name || null })
    .eq("key", key)
    .eq("updated_at", row.updated_at)
    .select("key, value, updated_at, updated_by");
  if (error) throw error;
  if (!updated || updated.length === 0) {
    // Someone saved between our read and our update.
    const latest = (await read()) ?? row;
    return { status: 409, body: { error: conflictMessage(key, latest), current: currentOf(latest) } };
  }

  let historyRecorded = true;
  const { error: historyError } = await supabase
    .from("site_content_history")
    .insert({ key, before: row.value, after: prepared.value, saved_by: name || null, saved_at: updatedAt });
  if (historyError) {
    historyRecorded = false;
    console.error("Saved site content but could not record its history.", historyError);
  }

  return { status: 200, body: { section: currentOf(updated[0]), historyRecorded } };
}
