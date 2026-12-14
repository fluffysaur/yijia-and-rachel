// Dinner details live only on the server. Login sends them to dinner invitees and admins,
// so lunch-only guests cannot find them in the site bundle or in any API response.
export const dinnerEvent = {
  id: "dinner",
  label: "Evening Celebration",
  title: "Dinner Banquet",
  date: "2027-06-19",
  startTime: "7:00 PM",
  endTime: "11:00 PM",
  venueName: "PARKROYAL on Beach Road",
  address: "7500 Beach Road, Singapore 199591",
  attire: "Semi-formal",
  description: "An evening banquet for dinner invitees. Dinner time is tentative and will be updated closer to the date.",
  mapUrl: "https://maps.google.com/?q=PARKROYAL+on+Beach+Road,+7500+Beach+Road,+Singapore+199591",
  mapEmbedUrl:
    "https://maps.google.com/maps?q=PARKROYAL+on+Beach+Road,+7500+Beach+Road,+Singapore+199591&output=embed",
  rsvpNote: "Dinner is served family-style Chinese banquet; individual Halal and Vegetarian sets are prepared upon request.",
};

// Only dinner-level roles get the event: the role comes from the signed invite, never the request.
export function sessionResponse(session) {
  return session.role === "lunch" ? session : { ...session, dinnerEvent };
}
