import type { DinnerMealOption, InviteGroup, RsvpResponse } from "../../types/rsvp";

export type AdminInviteRow = InviteGroup & { rsvp: RsvpResponse | null };

export type NewInviteGuestRow = {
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
    notionPageId?: string | null;
};

export type NewInviteFormState = {
    groupName: string;
    invitePassword: string;
    guests: NewInviteGuestRow[];
    notes: string;
};

export type AdminRsvpEditState = AdminInviteRow & {
    rsvpStatus: "submitted" | "pending";
    editGuests: NewInviteGuestRow[];
};
