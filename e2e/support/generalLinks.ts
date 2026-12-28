import type { Page } from "@playwright/test";

/** Made-up general links and replies for demo mode. */
const link = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
    id,
    name,
    code: `demo-${id}-abcd-efgh`,
    category: name,
    includesDinner: true,
    extraAdults: 1,
    churchChildren: "welcome",
    dinnerChildren: "ask",
    churchSeatLimit: null,
    dinnerSeatLimit: 40,
    message: "",
    closedAt: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...extra,
});

export const demoLinks = [
    link("uncle", "Uncle Tan’s friends"),
    link("church", "Church friends and fellowship group", { includesDinner: false, churchSeatLimit: 80, dinnerSeatLimit: null }),
    link("office", "Office colleagues", { dinnerSeatLimit: 2, dinnerChildren: "adults_only" }),
];

type Person = { name: string; child?: number; dinner?: "yes" | "asked" | "no"; lunch?: boolean };

function invite(
    id: string,
    people: Person[],
    { linkId = null as string | null, category = null as string | null, mobile = null as string | null } = {},
) {
    return {
        id,
        groupName: people[0].name,
        category: category ?? demoLinks.find((item) => item.id === linkId)?.name ?? null,
        sortOrder: 0,
        generalInviteId: linkId,
        mobile,
        guests: people.map((person, index) => {
            const lunch = person.lunch ?? true;
            return {
                id: `${id}-${index}`,
                sortOrder: index,
                name: index === 0 ? person.name : person.child === undefined ? "Plus One" : "Child",
                customName: index === 0 ? null : person.name,
                isPlusOne: index > 0,
                slotType: index === 0 ? "guest" : person.child === undefined ? "plus_one" : "child",
                childAge: person.child ?? null,
                churchInvited: true,
                churchAttending: lunch,
                dinnerInvited: person.dinner === "yes" || !linkId,
                dinnerAttending: person.dinner === "yes",
                dinnerRequest: person.dinner === "asked" ? "requested" : null,
            };
        }),
    };
}

export const demoInvites = [
    invite(
        "noah",
        [
            { name: "Christopher Alexander Tan-O’Sullivan", dinner: "yes" },
            { name: "Grace Lim", dinner: "yes" },
            { name: "Noah", child: 6, dinner: "asked" },
        ],
        { linkId: "uncle", mobile: "+6580000000" },
    ),
    invite("mei", [{ name: "Goh Mei Ling", dinner: "asked" }, { name: "Tan Wei", dinner: "asked" }], { linkId: "office" }),
    invite("wong", [{ name: "Daniel Wong", dinner: "yes" }, { name: "Farah Idris", dinner: "yes" }], { linkId: "office" }),
    invite("marcus-reply", [{ name: "Marcus Lee", dinner: "yes" }, { name: "Sarah Lee", dinner: "yes" }], { linkId: "uncle" }),
    invite("marcus", [{ name: "Marcus Lee", lunch: false }], { category: "Friends" }),
    invite("jasmine", [{ name: "Jasmine Teo", lunch: false }], { linkId: "uncle" }),
    invite("priya", [{ name: "Priya Nair" }, { name: "Meera", child: 4 }], { linkId: "church" }),
];

const responses = demoInvites
    .filter((item) => item.generalInviteId)
    .map((item, index) => ({
        id: `response-${item.id}`,
        inviteGroupId: item.id,
        responderName: item.groupName,
        generalNotes: item.id === "noah" ? "He eats very little and can share our seats." : "",
        lockedForGuestEdit: true,
        submittedAt: `2026-12-2${index}T00:00:00.000Z`,
        updatedAt: `2026-12-2${index}T00:00:00.000Z`,
    }));

/** Seeds demo storage once per tab, and records what gets copied in `window.copied`. */
export async function seedGeneralLinks(page: Page, { links = demoLinks, invites = demoInvites } = {}) {
    await page.addInitScript(
        (seed) => {
            Object.defineProperty(navigator, "clipboard", {
                configurable: true,
                value: {
                    writeText: (text: string) => {
                        (window as unknown as { copied: string }).copied = text;
                        return Promise.resolve();
                    },
                },
            });
            if (sessionStorage.getItem("e2e-links-seeded")) return;
            sessionStorage.setItem("e2e-links-seeded", "1");
            localStorage.setItem("wedding-demo-general-invites", JSON.stringify(seed.links));
            localStorage.setItem("wedding-demo-invite-groups-v3", JSON.stringify(seed.invites));
            localStorage.setItem("wedding-demo-rsvp-responses-v3", JSON.stringify(seed.responses));
            localStorage.setItem(
                "wedding-demo-rsvp-settings",
                JSON.stringify({ rsvpDeadline: "2027-05-01T15:59:00.000Z" }),
            );
        },
        { links, invites, responses },
    );
}
