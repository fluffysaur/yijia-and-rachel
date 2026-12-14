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
