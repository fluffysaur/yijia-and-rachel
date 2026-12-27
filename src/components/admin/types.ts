import type { DinnerMealOption, GuestSlotType, InviteGroup, RsvpResponse } from "../../types/rsvp";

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
    slotType?: GuestSlotType;
    /** A +1 or child added in this edit that has not been saved yet. */
    isNew?: boolean;
    /** A +1 or child marked for removal; applied when the invite is saved. */
    removed?: boolean;
};

export type AdminRsvpEditState = AdminInviteRow & {
    rsvpStatus: "submitted" | "pending";
    hasExistingRsvp?: boolean;
    editGuests: EditableGuestRow[];
    /** What is typed in the Kids' names box, kept only while typing or while it has more names than children. */
    kidsNamesDraft?: string;
};
