export type EventDetails = {
  id: "ceremony" | "dinner";
  // Small heading above the title, e.g. "Morning Celebration".
  label: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  venueName: string;
  address: string;
  attire: string;
  description: string;
  mapUrl: string;
  mapEmbedUrl: string;
  // Extra RSVP form guidance for guests invited to this event.
  rsvpNote?: string;
};

export type GalleryImage = {
  src: string;
  alt: string;
};

export type QuestionItem = {
  question: string;
  answer: string;
};

/** The editable public copy, as the site shows it. `dinner` is null for guests not invited to dinner. */
export type SiteContent = {
  hero: { headline: string; body: string };
  story: { title: string; paragraphs: string[] };
  ceremony: EventDetails;
  dinner: EventDetails | null;
  faq: QuestionItem[];
  qa: QuestionItem[];
  contact: { title: string; body: string };
};

export type SiteSectionKey = "hero" | "story" | "ceremony" | "dinner" | "faq" | "qa" | "contact";

/** Who last saved a section and when, passed through from the API. */
export type SiteSectionMeta = { updatedAt: string; updatedBy: string | null };
