import { jsonMethod, requireAdmin } from "./_lib/session.js";
import { listAdminInviteRows, normalizeDinnerMealOption } from "./_lib/supabase.js";

const dinnerMealOptions = [
  "Standard (Chinese Banquet)",
  "Halal",
  "Vegetarian",
];

export default async function handler(req, res) {
  if (!jsonMethod(req, res, ["GET"])) return;
  if (!requireAdmin(req, res)) return;

  try {
    const rows = await listAdminInviteRows();
    const mealCounts = Object.fromEntries(dinnerMealOptions.map((option) => [option, 0]));

    let ceremonyInvited = 0;
    let ceremonyAttending = 0;
    let dinnerInvited = 0;
    let dinnerAttending = 0;
    let pendingResponses = 0;

    rows.forEach((group) => {
      if (!group.rsvp) {
        pendingResponses += 1;
      }

      group.guests.forEach((guest) => {
        if (guest.churchInvited) ceremonyInvited += 1;
        if (guest.dinnerInvited) dinnerInvited += 1;

        if (group.rsvp) {
          if (guest.churchAttending) ceremonyAttending += 1;
          if (guest.dinnerAttending) {
            dinnerAttending += 1;
            const meal = normalizeDinnerMealOption(guest.dinnerMeal);
            mealCounts[meal] = (mealCounts[meal] || 0) + 1;
          }
        }
      });
    });

    res.status(200).json({
      summary: {
        totalInviteGroups: rows.length,
        ceremonyInvited,
        ceremonyAttending,
        dinnerInvited,
        dinnerAttending,
        pendingResponses,
        mealCounts,
      },
    });
  } catch (error) {
    console.error("Unable to load summary.", error);
    res.status(500).json({ error: error instanceof Error ? error.message : "Unable to load summary." });
  }
}
