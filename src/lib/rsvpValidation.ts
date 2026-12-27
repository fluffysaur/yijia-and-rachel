import type { DinnerMealOption, InviteGroup, RsvpDraft, RsvpValidationResult } from "../types/rsvp";
import { dinnerMealOptions, getGuestDisplayName } from "../types/rsvp";

export function normalizeDinnerMealOption(meal: unknown): DinnerMealOption {
  if (meal === "Halal" || meal === "Vegetarian") {
    return meal;
  }
  return "Standard (Chinese Banquet)";
}

export function validateRsvpDraft(inviteGroup: InviteGroup, draft: RsvpDraft): RsvpValidationResult {
  const errors: string[] = [];

  if (!draft.responderName.trim()) {
    errors.push("Please enter the name of the person submitting this RSVP.");
  }

  const guestsById = new Map(inviteGroup.guests.map((guest) => [guest.id, guest]));

  for (const guestDraft of draft.guests) {
    const invitedGuest = guestsById.get(guestDraft.guestId);
    if (!invitedGuest) {
      errors.push("An unrecognized guest was included in this RSVP.");
      continue;
    }

    if (guestDraft.churchAttending && !invitedGuest.churchInvited) {
      errors.push(`${getGuestDisplayName(invitedGuest)} is not invited to the church ceremony.`);
    }

    if (guestDraft.dinnerAttending && !invitedGuest.dinnerInvited) {
      errors.push(`${getGuestDisplayName(invitedGuest)} is not invited to the dinner banquet.`);
    }

    if (invitedGuest.isPlusOne && (guestDraft.churchAttending || guestDraft.dinnerAttending)) {
      if (!guestDraft.customName.trim()) {
        errors.push(
          invitedGuest.slotType === "child"
            ? "Please enter a name for each child who is coming."
            : `Please enter a name for ${invitedGuest.name.trim() || "your +1 guest"}.`,
        );
      }
    }

    if (guestDraft.dinnerAttending && !dinnerMealOptions.includes(guestDraft.dinnerMeal)) {
      errors.push(`Please select a valid dinner meal for ${getGuestDisplayName(invitedGuest)}.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function isGuestReadOnly(hasSubmitted: boolean) {
  return hasSubmitted;
}
