// Dinner details are only sent to dinner invitees and admins in the login response,
// so lunch-only guests can't find them in the site bundle.
export const dinnerEvent = {
  id: "dinner",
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
};

export function sessionResponse(session) {
  return session.role === "lunch" ? session : { ...session, dinnerEvent };
}
