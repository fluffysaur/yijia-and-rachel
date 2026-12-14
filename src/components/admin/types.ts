import type { DinnerMealOption, InviteGroup, RsvpResponse } from "../../types/rsvp";

export type AdminInviteRow = InviteGroup & { rsvp: RsvpResponse | null };

export type EditableGuestRow = {
    id: string;
    fullName: string;
    isPlusOne: boolean;
    customName: string;
    church: boolean;
    dinner: boolean;
    churchAttending: boolean;
    dinnerAttending: boolean;
    dinnerMeal: DinnerMealOption;
    dietaryPreference: string;
    remarks: string;
    churchCheckedIn: boolean;
    dinnerCheckedIn: boolean;
};

export type AdminRsvpEditState = AdminInviteRow & {
    rsvpStatus: "submitted" | "pending";
    hasExistingRsvp?: boolean;
    editGuests: EditableGuestRow[];
};
