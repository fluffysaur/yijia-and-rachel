// Pure helpers for pushing website state back to the Notion Guest List (issue #4).
// The website owns RSVP answers and invite-sent status; these map them onto Notion properties.

// Keep in sync with src/lib/dietary.ts (a test asserts they match).
export const notionDietaryOptions = [
    "Vegetarian",
    "Vegan",
    "Gluten-Free",
    "Dairy-Free",
    "Nut Allergy",
    "Halal",
    "Kosher",
];

export const notesMarker = "Website dietary:";

// Notion RSVP statuses that need no "Invited" write: a reply is already recorded (RSVPed is the
// legacy reply), or the row is already Invited. "Invited" never overwrites any of these.
const settledStatuses = new Set(["Attending Both", "Church Only", "Dinner Only", "RSVPed", "Not Attending", "Invited"]);

/** Whether an invited guest with no website RSVP still needs Notion's RSVP set to "Invited". */
export function needsInvitedStatus(status) {
    return !settledStatuses.has(String(status ?? "").trim());
}
const notionTextLimit = 2000;

export function attendanceStatus({ churchAttending, dinnerAttending }) {
    if (churchAttending && dinnerAttending) return "Attending Both";
    if (churchAttending) return "Church Only";
    if (dinnerAttending) return "Dinner Only";
    return "Not Attending";
}

/** Split stored dietary text ("Vegan, Halal; no shellfish") into Notion chips and free text. */
export function parseDietary(text) {
    const chips = [];
    const other = [];
    for (const token of String(text ?? "").split(/[;,]/)) {
        const trimmed = token.trim();
        if (!trimmed) continue;
        const option = notionDietaryOptions.find((name) => name.toLowerCase() === trimmed.toLowerCase());
        if (option) {
            if (!chips.includes(option)) chips.push(option);
        } else {
            other.push(trimmed);
        }
    }
    return { chips, other: other.join(", ") };
}

/** Replace (never stack) the website's dietary line inside the Notion Notes text. */
export function mergeNotes(existingNotes, otherDietary) {
    const kept = String(existingNotes ?? "")
        .split("\n")
        .filter((line) => !line.trimStart().startsWith(notesMarker));
    while (kept.length && !kept[kept.length - 1].trim()) kept.pop();
    if (otherDietary) kept.push(`${notesMarker} ${otherDietary}`);
    return kept.join("\n").slice(0, notionTextLimit);
}

function plainText(property) {
    return (property?.rich_text ?? []).map((part) => part.plain_text ?? part.text?.content ?? "").join("");
}

/**
 * The reverse of buildNotionUpdate's dietary write: Notion's Dietary Restrictions chips (minus "None")
 * plus the website's line in Notes, as stored dietary text ("Vegan, Halal, no shellfish").
 */
export function dietaryFromNotion(page) {
    const props = page?.properties ?? {};
    const chips = (props["Dietary Restrictions"]?.multi_select ?? [])
        .map((option) => option?.name?.trim())
        .filter((name) => name && name !== "None");
    const noted = plainText(props.Notes)
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.startsWith(notesMarker))
        .map((line) => line.slice(notesMarker.length).trim())
        .filter(Boolean);
    return [...chips, ...noted].join(", ");
}

/** Whether two stored dietary texts mean the same thing (chip order, case and spacing ignored). */
export function sameDietary(a, b) {
    const canonical = (text) => {
        const { chips, other } = parseDietary(text);
        return JSON.stringify([[...chips].sort(), other.toLowerCase().replace(/\s+/g, " ")]);
    };
    return canonical(a) === canonical(b);
}

/**
 * Notion properties to write for one synced guest, or null when Notion is already right.
 * guest: { churchAttending, dinnerAttending, dietaryPreference }
 * page: the raw Notion page (its current RSVP status and Notes are read from it).
 */
export function buildNotionUpdate({ guest, hasRsvp, invited, page }) {
    const props = page?.properties ?? {};
    const currentStatus = props.RSVP?.status?.name?.trim() || props.RSVP?.select?.name?.trim() || null;

    if (!hasRsvp) {
        if (!invited || !needsInvitedStatus(currentStatus)) return null;
        return { RSVP: { status: { name: "Invited" } } };
    }

    const { chips, other } = parseDietary(guest.dietaryPreference);
    const currentNotes = plainText(props.Notes);
    const nextNotes = mergeNotes(currentNotes, other);
    const update = {
        RSVP: { status: { name: attendanceStatus(guest) } },
        "Dietary Restrictions": {
            multi_select: (chips.length || other ? chips : ["None"]).map((name) => ({ name })),
        },
    };
    if (nextNotes !== currentNotes) {
        update.Notes = { rich_text: nextNotes ? [{ type: "text", text: { content: nextNotes } }] : [] };
    }
    return update;
}

/** Notion select names can't contain commas; an empty name clears the select. */
export function normalizeTableName(value) {
    const name = String(value ?? "")
        .replace(/,/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 100);
    return name || null;
}

/** The Notion Table property to write for a website table edit, or null when Notion already matches. */
export function buildTableUpdate(tableName, page) {
    const next = normalizeTableName(tableName);
    const current = page?.properties?.Table?.select?.name ?? null;
    if (next === current) return null;
    return { Table: { select: next ? { name: next } : null } };
}

/**
 * The Notion "Plus One Name" to write for a +1's website name (custom_name), or null when the
 * name is blank, Notion already has it, or the page has no such column yet (pre-migration).
 */
export function buildPlusOneNameUpdate(customName, page) {
    const property = page?.properties?.["Plus One Name"];
    if (!property) return null;
    const next = String(customName ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, notionTextLimit);
    if (!next || next === plainText(property).replace(/\s+/g, " ").trim()) return null;
    return { "Plus One Name": { rich_text: [{ type: "text", text: { content: next } }] } };
}
