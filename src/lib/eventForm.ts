import type { EventDetails } from "../types/wedding";

/** What the Ceremony and Dinner editors edit. Date and times are native input values: YYYY-MM-DD and 24-hour HH:MM. */
export type EventDraft = {
    label: string;
    title: string;
    date: string;
    start: string;
    end: string;
    venueName: string;
    address: string;
    /** An exact Google Maps link, or "" to search by venue and address. */
    mapLink: string;
    attire: string;
    description: string;
    /** Dinner only. */
    rsvpNote: string;
};

/** The event as saved to site_content: no id, and rsvpNote only for the dinner. */
export type EventValue = Omit<EventDetails, "id" | "rsvpNote"> & { rsvpNote?: string };

// Keep the map and link rules in step with api/admin/_lib/siteContent.js (the server decides; eventForm.test.ts checks they agree).
const searchUrlPrefix = "https://www.google.com/maps/search/?api=1&query=";

const venueQuery = (venueName: string, address: string) =>
    [venueName, address]
        .map((part) => part.trim())
        .filter(Boolean)
        .join(", ");

export const mapSearchUrl = (venueName: string, address: string) =>
    `${searchUrlPrefix}${encodeURIComponent(venueQuery(venueName, address))}`;

export const mapEmbedUrl = (venueName: string, address: string) =>
    `https://maps.google.com/maps?q=${encodeURIComponent(venueQuery(venueName, address))}&output=embed`;

/** True for the link made from the venue and address, as opposed to an exact link an admin pasted. */
export const isDerivedMapLink = (url: string) => url.startsWith(searchUrlPrefix);

export function isGoogleMapsLink(value: string): boolean {
    let url: URL;
    try {
        url = new URL(value);
    } catch {
        return false;
    }
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    if (host === "maps.app.goo.gl" || host === "maps.google.com") return true;
    if (host === "goo.gl") return url.pathname.startsWith("/maps");
    return /^(www\.)?google\.(com|com\.sg)$/.test(host) && url.pathname.startsWith("/maps");
}

/** "7:00 PM" to "19:00". Returns "" for anything else. */
export function to24Hour(time: string): string {
    const match = /^(1[0-2]|[1-9]):([0-5]\d) (AM|PM)$/.exec(time.trim());
    if (!match) return "";
    const hour = (Number(match[1]) % 12) + (match[3] === "PM" ? 12 : 0);
    return `${String(hour).padStart(2, "0")}:${match[2]}`;
}

/** "19:00" to "7:00 PM". Returns "" for anything else. */
export function to12Hour(time: string): string {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
    if (!match) return "";
    const hour = Number(match[1]);
    return `${hour % 12 === 0 ? 12 : hour % 12}:${match[2]} ${hour >= 12 ? "PM" : "AM"}`;
}

export function draftFromEvent(event: EventDetails): EventDraft {
    return {
        label: event.label,
        title: event.title,
        date: event.date,
        start: to24Hour(event.startTime),
        end: to24Hour(event.endTime),
        venueName: event.venueName,
        address: event.address,
        mapLink: event.mapUrl && !isDerivedMapLink(event.mapUrl) ? event.mapUrl : "",
        attire: event.attire,
        description: event.description,
        rsvpNote: event.rsvpNote ?? "",
    };
}

/** The value sent to the server. It works out the map links the same way, so what is shown matches what is saved. */
export function valueFromDraft(draft: EventDraft, id: EventDetails["id"]): EventValue {
    const venueName = draft.venueName.trim();
    const address = draft.address.trim();
    const mapLink = draft.mapLink.trim();
    return {
        label: draft.label.trim(),
        title: draft.title.trim(),
        date: draft.date,
        startTime: to12Hour(draft.start),
        endTime: to12Hour(draft.end),
        venueName,
        address,
        attire: draft.attire.trim(),
        description: draft.description.trim(),
        mapUrl: mapLink || mapSearchUrl(venueName, address),
        mapEmbedUrl: mapEmbedUrl(venueName, address),
        ...(id === "dinner" ? { rsvpNote: draft.rsvpNote.trim() } : {}),
    };
}

export type EventDraftErrors = Partial<Record<"label" | "title" | "date" | "start" | "end" | "venueName" | "address" | "mapLink", string>>;

export function validateEventDraft(draft: EventDraft): EventDraftErrors {
    const errors: EventDraftErrors = {};
    if (!draft.label.trim()) errors.label = "Add a label.";
    if (!draft.title.trim()) errors.title = "Add a title.";
    if (!draft.date) errors.date = "Pick a date.";
    if (!draft.start) errors.start = "Pick a start time.";
    if (!draft.end) errors.end = "Pick an end time.";
    else if (draft.start && draft.end <= draft.start) errors.end = "The end must be after the start.";
    if (!draft.venueName.trim()) errors.venueName = "Add the venue.";
    if (!draft.address.trim()) errors.address = "Add the address.";
    if (draft.mapLink.trim() && !isGoogleMapsLink(draft.mapLink.trim())) {
        errors.mapLink = "Paste a link from Google Maps (maps.app.goo.gl or google.com/maps).";
    }
    return errors;
}

/** The weekday and date as guests will read them, worked out from the picked date (Singapore has no daylight saving). */
export function formatEventDate(date: string): string {
    const parsed = new Date(`${date}T00:00:00Z`);
    if (!date || Number.isNaN(parsed.getTime())) return "";
    return new Intl.DateTimeFormat("en-SG", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
    }).format(parsed);
}

export function formatEventWhen(draft: EventDraft): string {
    const day = formatEventDate(draft.date);
    const start = to12Hour(draft.start);
    const end = to12Hour(draft.end);
    if (!day) return "";
    return start && end ? `${day}, ${start} to ${end}` : day;
}

/** True when the venue or address changed while an exact map link (which may still point at the old place) is kept. */
export function isMapLinkStale(original: EventDraft, draft: EventDraft): boolean {
    const venueChanged =
        original.venueName.trim() !== draft.venueName.trim() || original.address.trim() !== draft.address.trim();
    return venueChanged && draft.mapLink.trim() !== "" && draft.mapLink.trim() === original.mapLink.trim();
}

export type FieldChange = { field: string; before: string; after: string };

const fields: { key: keyof EventDraft; label: string; dinnerOnly?: boolean; show?: (draft: EventDraft) => string }[] = [
    { key: "label", label: "Label" },
    { key: "title", label: "Title" },
    { key: "date", label: "Date", show: (draft) => formatEventDate(draft.date) },
    { key: "start", label: "Starts", show: (draft) => to12Hour(draft.start) },
    { key: "end", label: "Ends", show: (draft) => to12Hour(draft.end) },
    { key: "venueName", label: "Venue" },
    { key: "address", label: "Address" },
    { key: "mapLink", label: "Exact map link", show: (draft) => draft.mapLink.trim() || "None (searches by venue and address)" },
    { key: "attire", label: "Attire" },
    { key: "description", label: "Description" },
    { key: "rsvpNote", label: "RSVP note", dinnerOnly: true },
];

/** The changed fields between two drafts, in form order, for the review step. */
export function diffEventDrafts(before: EventDraft, after: EventDraft, id: EventDetails["id"]): FieldChange[] {
    return fields
        .filter((field) => (id === "dinner" || !field.dinnerOnly) && before[field.key].trim() !== after[field.key].trim())
        .map((field) => {
            const show = field.show ?? ((draft: EventDraft) => draft[field.key].trim());
            return { field: field.label, before: show(before) || "Empty", after: show(after) || "Empty" };
        });
}
