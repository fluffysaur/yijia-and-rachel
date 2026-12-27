// Who owns each guest list field: the website or Notion (issue #90).
// Before the one-time cutover Notion seeds everything. After it, the website wins for every
// site-owned field and only Notion-owned columns flow in. The push-on-save (#91) and the narrow
// sync (#93) read this map instead of repeating the rules.
// `scope` says which record holds the field; `diffKeys` are the matching keys in a diffNotionSync
// guest or group update; `notionProperty` is the Notion column it is mirrored to.

/** site_settings key whose row marks that the cutover sync has run. */
export const CUTOVER_SETTING_KEY = "guest_list_cutover_at";

const site = (scope, notionProperty, diffKeys) => Object.freeze({ owner: "site", scope, notionProperty, diffKeys });

export const SITE_OWNED_FIELDS = Object.freeze({
  groupName: site("group", "Guest Name", ["groupName"]),
  category: site("group", "Category", ["category"]),
  sortOrder: site("group", "Sort", ["sortOrder"]),
  guestName: site("guest", "Guest Name", ["name"]),
  plusOneName: site("guest", "Plus One Name", ["customName"]),
  // Stored as each child slot's customName, which plusOneName already covers.
  kidsNames: site("guest", "Kids Names", []),
  churchInvited: site("guest", "Church", ["churchInvited"]),
  dinnerInvited: site("guest", "Dinner", ["dinnerInvited"]),
  plusOneSlots: site("guest", "Church +1", ["isPlusOne", "slotType", "sortOrder"]),
  kidSlots: site("guest", "Church Kids", []),
  sentState: site("guest", "RSVP", ["notionSyncPending"]),
  rsvp: site("guest", "RSVP", ["rsvp"]),
  dietary: site("guest", "Dietary Restrictions", ["dietaryPreference"]),
  table: site("guest", "Table", ["tableName"]),
});

// Every other Notion column (notes, contact details, anything the couple adds) stays Notion-owned.
export const NOTION_OWNED_FIELDS = Object.freeze({
  otherColumns: Object.freeze({ owner: "notion", scope: "guest", notionProperty: "*", diffKeys: [] }),
});

const ALL_FIELDS = { ...SITE_OWNED_FIELDS, ...NOTION_OWNED_FIELDS };

/** "site" or "notion" for a named field; unknown fields are Notion-owned. */
export function ownerOf(field) {
  return ALL_FIELDS[field]?.owner ?? "notion";
}

/** Whether Notion must not overwrite `field` once the cutover has happened. */
export function siteWinsAfterCutover(field) {
  return ownerOf(field) === "site";
}

/** The diff keys (on a guest or group update) that the website owns for a scope. */
export function siteOwnedDiffKeys(scope) {
  return Object.values(SITE_OWNED_FIELDS)
    .filter((entry) => entry.scope === scope)
    .flatMap((entry) => entry.diffKeys);
}

// Update keys that are instructions rather than stored values: dropped, not copied, to leave the site alone.
const INSTRUCTION_KEYS = new Set(["rsvp", "notionSyncPending"]);

/**
 * `fields` with every site-owned key replaced by `current`'s value, except keys in `allowed`
 * (what an admin explicitly chose to take from Notion).
 */
export function keepSiteFields(scope, fields, current, allowed = []) {
  const result = { ...fields };
  for (const key of siteOwnedDiffKeys(scope)) {
    if (allowed.includes(key)) continue;
    if (INSTRUCTION_KEYS.has(key)) delete result[key];
    else result[key] = current[key] ?? null;
  }
  return result;
}
