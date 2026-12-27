// Pure helpers for pushing website state back to the Notion Guest List (issue #4).
// The website owns RSVP answers and invite-sent status; these map them onto Notion properties.
import { formatKidsNames, parseKidsNames, sameKidsNames } from "./kidsNames.js";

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

/**
 * The Notion "Kids Names" to write for the website's child slots ("Millie, Lexi"), or null when no child
 * is named or Notion already lists the same names. The push adds the column before it writes.
 */
export function buildKidsNamesUpdate(kidsNames, page) {
    const next = formatKidsNames(kidsNames ?? []).slice(0, notionTextLimit);
    if (!next || sameKidsNames(parseKidsNames(next), parseKidsNames(plainText(page?.properties?.["Kids Names"])))) return null;
    return { "Kids Names": { rich_text: [{ type: "text", text: { content: next } }] } };
}

// Guest list structure (issue #91): the website owns each invite's name, category, order, invited
// events and +1 / kid slots, and mirrors them to its Notion page.

const guestNameProperty = "Guest Name";

function titleText(property) {
    return (property?.title ?? [])
        .map((part) => part.plain_text ?? part.text?.content ?? "")
        .join("")
        .replace(/\s+/g, " ")
        .trim();
}

function legacyCount(property) {
    const value = Number(property?.number ?? 0);
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/** The invite's main guest: the first non-slot guest by sort order. */
export function pickHost(guests) {
    return (
        [...guests]
            .filter((guest) => !guest.is_plus_one && (guest.slot_type ?? "guest") === "guest")
            .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))[0] ?? null
    );
}

/** What the invite's Notion page should say, from website rows: group (invite_groups) plus its guests. */
export function desiredStructure(group, guests) {
    const host = pickHost(guests);
    const slots = guests.filter((guest) => guest !== host && (guest.is_plus_one || guest.slot_type !== "guest"));
    const count = (type, event) =>
        slots.filter((slot) => (slot.slot_type ?? "plus_one") === type && Boolean(slot[event])).length;
    return {
        name: String(host?.name ?? group.group_name ?? "").trim(),
        category: normalizeTableName(group.category),
        sort: Number(group.sort_order ?? 0),
        church: Boolean(host?.church_invited),
        dinner: Boolean(host?.dinner_invited),
        churchPlusOnes: count("plus_one", "church_invited"),
        dinnerPlusOnes: count("plus_one", "dinner_invited"),
        churchKids: count("child", "church_invited"),
        dinnerKids: count("child", "dinner_invited"),
    };
}

/**
 * Notion properties to write so the page matches `desired`, or null when it already does.
 * With no page (a row about to be created) every property is included.
 */
export function buildStructureUpdate(desired, page) {
    const props = page?.properties ?? null;
    const update = {};
    const set = (name, changed, value) => {
        if (!props || changed) update[name] = value;
    };

    set(guestNameProperty, titleText(props?.[guestNameProperty]) !== desired.name, {
        title: [{ type: "text", text: { content: desired.name.slice(0, notionTextLimit) } }],
    });
    set("Category", (props?.Category?.select?.name ?? null) !== desired.category, {
        select: desired.category ? { name: desired.category } : null,
    });
    set("Sort", props?.Sort?.number !== desired.sort, { number: desired.sort });
    set("Church", Boolean(props?.Church?.checkbox) !== desired.church, { checkbox: desired.church });
    set("Dinner", Boolean(props?.Dinner?.checkbox) !== desired.dinner, { checkbox: desired.dinner });
    for (const [event, plusOnes, kids] of [
        ["Church", desired.churchPlusOnes, desired.churchKids],
        ["Dinner", desired.dinnerPlusOnes, desired.dinnerKids],
    ]) {
        const box = `${event} +1`;
        const legacy = `${event} +1s`;
        const legacyCurrent = legacyCount(props?.[legacy]);
        set(box, Boolean(props?.[box]?.checkbox) !== plusOnes > 0, { checkbox: plusOnes > 0 });
        // The old count column is read too, so keep it in step whenever the page still uses it.
        if (props && legacyCurrent > 0 && legacyCurrent !== plusOnes) update[legacy] = { number: plusOnes };
        set(`${event} Kids`, legacyCount(props?.[`${event} Kids`]) !== kids, { number: kids });
    }
    return Object.keys(update).length ? update : null;
}
