import type { ReactNode } from "react";

export type AdminHeaderTab = "overview" | "links" | "check-in" | "content" | "settings";

const headerCopy: Record<AdminHeaderTab, { title: string; subtitle: string }> = {
    overview: {
        title: "Overview",
        subtitle: "Manage invites, track RSVP counts, and review meal selections.",
    },
    links: {
        title: "Links",
        subtitle: "Share one link with a group, and answer the requests that come from their replies.",
    },
    "check-in": {
        title: "Check-In",
        subtitle: "Switch the active event, mark guest arrivals, and manage the reception QR code.",
    },
    content: {
        title: "Content",
        subtitle: "Edit the wedding details guests read on the site. Plain text only. Saving publishes straight away.",
    },
    settings: {
        title: "Settings",
        subtitle: "Configure the RSVP deadline, shared guest passwords, and invite message templates.",
    },
};

export function AdminHeader({
    activeTab = "overview",
    rightSlot,
}: {
    activeTab?: AdminHeaderTab;
    rightSlot?: ReactNode;
}) {
    const copy = headerCopy[activeTab];

    return (
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
                <p className="text-label font-medium uppercase tracking-[0.24em] text-apricot">Administration</p>
                <h1 className="mt-2 font-display text-5xl text-ink md:text-6xl">{copy.title}</h1>
                <p className="mt-4 text-base leading-relaxed text-ink/80">{copy.subtitle}</p>
            </div>
            {rightSlot ? <div className="shrink-0">{rightSlot}</div> : null}
        </div>
    );
}
