// Editable public site copy: the section list, the shape of each section and the read from site_content.
// PR 2's PUT reuses validateSectionValue and SECTION_KEYS from here.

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
  contact: isTextRecord(["title", "body"]),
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
