// Keep in sync with src/lib/adminSummary.ts (a test asserts they match).
import { normalizeDinnerMealOption } from "./supabase.js";

const dinnerMealOptions = ["Standard (Chinese Banquet)", "Halal", "Vegetarian"];

const emptyEvent = () => ({ invited: 0, attending: 0, declined: 0, awaiting: 0 });

function countEvent(event, invited, answered, attending, isSlot) {
  if (!invited) return;
  event.invited += 1;
  if (!answered) event.awaiting += 1;
  else if (attending) event.attending += 1;
  // An unused +1/kid slot is spare capacity, not a no.
  else if (!isSlot) event.declined += 1;
}

/**
 * Admin overview counts. A guest's answer is known when their group has an RSVP or when Notion
 * holds a reply for them (a group that replied only in part), so every known yes and no counts.
 */
export function buildAdminSummary(rows) {
  const church = emptyEvent();
  const dinner = emptyEvent();
  const mealCounts = Object.fromEntries(dinnerMealOptions.map((option) => [option, 0]));
  let repliedGroups = 0;
  let declinedGroups = 0;
  let nameFixes = 0;

  rows.forEach((row) => {
    if (row.rsvp) {
      repliedGroups += 1;
      if (!row.guests.some((guest) => guest.churchAttending || guest.dinnerAttending)) declinedGroups += 1;
    }

    row.guests.forEach((guest) => {
      if (guest.suggestedName) nameFixes += 1;
      const answered = Boolean(row.rsvp || guest.notionRsvpStatus);
      countEvent(church, guest.churchInvited, answered, guest.churchAttending, guest.isPlusOne);
      countEvent(dinner, guest.dinnerInvited, answered, guest.dinnerAttending, guest.isPlusOne);
      if (answered && guest.dinnerInvited && guest.dinnerAttending) {
        mealCounts[normalizeDinnerMealOption(guest.dinnerMeal)] += 1;
      }
    });
  });

  return { totalInviteGroups: rows.length, repliedGroups, declinedGroups, church, dinner, mealCounts, nameFixes };
}
