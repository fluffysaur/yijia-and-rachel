import { formatEventDate } from "../../../lib/eventForm";
import type { EventDetails, SiteContent, SiteSectionKey, SiteSectionMeta } from "../../../types/wedding";

export type ContentSectionInfo = {
    key: SiteSectionKey;
    numeral: string;
    label: string;
};

export const contentSections: ContentSectionInfo[] = [
    { key: "hero", numeral: "I", label: "Hero" },
    { key: "story", numeral: "II", label: "Our story" },
    { key: "ceremony", numeral: "III", label: "Ceremony" },
    { key: "dinner", numeral: "IV", label: "Dinner" },
    { key: "faq", numeral: "V", label: "FAQ" },
    { key: "qa", numeral: "VI", label: "Q&A" },
    { key: "contact", numeral: "VII", label: "Contact" },
];

const count = (total: number, noun: string) => (total === 0 ? `No ${noun}s yet` : `${total} ${noun}${total === 1 ? "" : "s"}`);

function eventSummary(event: EventDetails) {
    const date = formatEventDate(event.date).split(",").slice(0, 2).join(",");
    return [date, event.startTime, event.venueName].filter(Boolean).join(" · ");
}

/** The one-line summary under a section's name in the list. */
export function summarySection(key: SiteSectionKey, content: SiteContent): string {
    switch (key) {
        case "hero":
            return content.hero.headline;
        case "story":
            return count(content.story.paragraphs.length, "paragraph");
        case "ceremony":
            return eventSummary(content.ceremony);
        case "dinner":
            return content.dinner ? eventSummary(content.dinner) : "";
        case "faq":
            return count(content.faq.length, "question");
        case "qa":
            return content.qa.length === 0 ? "No entries yet" : `${content.qa.length} ${content.qa.length === 1 ? "entry" : "entries"}`;
        case "contact":
            return content.contact.body || "No note yet";
    }
}

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function timeAgo(iso: string, now = Date.now()): string {
    const minutes = Math.round((new Date(iso).getTime() - now) / 60_000);
    if (Number.isNaN(minutes)) return "";
    if (Math.abs(minutes) < 1) return "just now";
    if (Math.abs(minutes) < 60) return rtf.format(minutes, "minute");
    const hours = Math.round(minutes / 60);
    if (Math.abs(hours) < 24) return rtf.format(hours, "hour");
    return rtf.format(Math.round(hours / 24), "day");
}

/** "Edited by Rachel, 2 hours ago", or "Original text" for a section nobody has saved a name against. */
export function editedLine(meta: SiteSectionMeta | undefined): string {
    if (!meta?.updatedBy) return "Original text";
    return `Edited by ${meta.updatedBy}, ${timeAgo(meta.updatedAt)}`;
}
