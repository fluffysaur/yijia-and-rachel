import type { NewInviteGuestRow } from "./types";

export function createNewInviteGuestRow(options?: { isPlusOne?: boolean; church?: boolean; dinner?: boolean }): NewInviteGuestRow {
    const isPlusOne = Boolean(options?.isPlusOne);
    return {
        id: crypto.randomUUID(),
        fullName: isPlusOne ? "Plus One" : "",
        isPlusOne,
        customName: "",
        church: options?.church ?? true,
        dinner: options?.dinner ?? false,
        churchAttending: false,
        dinnerAttending: false,
        dinnerMeal: "Standard (Chinese Banquet)",
        dietaryPreference: "",
        remarks: "",
        churchCheckedIn: false,
        dinnerCheckedIn: false,
    };
}
