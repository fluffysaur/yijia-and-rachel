import { getGuestDisplayName, getInviteName } from "../../types/rsvp";
import type { AdminInviteRow } from "./types";

export function exportCsv(rows: AdminInviteRow[]) {
    const headers = [
        "invite_name",
        "invite_password",
        "invited_at",
        "ceremony_invited",
        "dinner_invited",
        "rsvp_submitted",
        "ceremony_attending",
        "dinner_attending",
        "guests",
        "dinner_meals",
        "notes",
    ];
    const body = rows.map((row) => {
        const ceremonyInvited = row.guests.filter((g) => g.churchInvited).length;
        const dinnerInvited = row.guests.filter((g) => g.dinnerInvited).length;
        const ceremonyAttending = row.rsvp ? row.guests.filter((g) => g.churchAttending).length : 0;
        const dinnerAttending = row.rsvp ? row.guests.filter((g) => g.dinnerAttending).length : 0;
        const guestSummary = row.guests
            .map((g) => `${getGuestDisplayName(g)}${g.slotType === "child" ? " (child)" : g.isPlusOne ? " (+1)" : ""}`)
            .join("; ");
        const dinnerMeals = row.rsvp
            ? row.guests
                  .filter((g) => g.dinnerAttending)
                  .map((g) => `${getGuestDisplayName(g)}:${g.dinnerMeal}`)
                  .join("; ")
            : "";

        return [
            getInviteName(row),
            row.invitePassword ?? "",
            row.invitedAt ?? "",
            ceremonyInvited,
            dinnerInvited,
            row.rsvp ? "yes" : "no",
            ceremonyAttending,
            dinnerAttending,
            guestSummary,
            dinnerMeals,
            row.rsvp?.generalNotes || row.notes || "",
        ]
            .map((value) => `"${String(value).replaceAll('"', '""')}"`)
            .join(",");
    });

    const blob = new Blob([[headers.join(","), ...body].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "wedding-rsvp-export.csv";
    link.click();
    URL.revokeObjectURL(url);
}
