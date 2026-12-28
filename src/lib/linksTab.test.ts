import { describe, expect, it } from "vitest";
import type { InviteGuest } from "../types/rsvp";
import { buildWhatsAppChatUrl } from "./inviteSend";
import {
    decisionMessage,
    defaultLinkMessage,
    duplicateIntro,
    duplicateLines,
    forwardMessage,
    inviteStanding,
    linkStatus,
    linkSummary,
    partyLine,
    requestLines,
    seatsLeftLines,
    sharedNames,
    type LinkRow,
    type OverviewLink,
    type OverviewRequest,
} from "./linksTab";

const guest = (id: string, name: string, extra: Partial<InviteGuest> = {}): InviteGuest =>
    ({
        id,
        sortOrder: 0,
        name,
        isPlusOne: false,
        slotType: "guest",
        customName: null,
        churchInvited: false,
        churchAttending: false,
        dinnerInvited: false,
        dinnerAttending: false,
        ...extra,
    }) as InviteGuest;
const plusOne = (id: string, name: string, extra: Partial<InviteGuest> = {}) =>
    guest(id, "Plus One", { isPlusOne: true, slotType: "plus_one", customName: name, ...extra });
const kid = (id: string, name: string, childAge: number, extra: Partial<InviteGuest> = {}) =>
    guest(id, "Child", { isPlusOne: true, slotType: "child", customName: name, childAge, ...extra });

const lunch = { churchInvited: true, churchAttending: true };
const both = { ...lunch, dinnerInvited: true, dinnerAttending: true };
const askDinner = { ...lunch, dinnerRequest: "requested" as const };

const row = (guests: InviteGuest[], extra: Partial<LinkRow> = {}): LinkRow => ({
    id: "reply",
    groupName: guests[0].name,
    guests,
    rsvp: {
        id: "r",
        inviteGroupId: "reply",
        responderName: guests[0].name,
        generalNotes: "",
        lockedForGuestEdit: true,
        submittedAt: "",
        updatedAt: "",
    },
    generalInviteId: "link",
    ...extra,
});

const request = (items: [string, "church" | "dinner"][]): OverviewRequest => ({
    inviteGroupId: "reply",
    generalInviteId: "link",
    name: "Priya Nair",
    mobile: "+6580000000",
    note: "",
    submittedAt: null,
    items: items.map(([guestId, event]) => ({ guestId, event, name: "", childAge: null })),
});

const link = (extra: Partial<OverviewLink> = {}): OverviewLink => ({
    id: "link",
    name: "Demo circle",
    code: "abcd-efgh-jkmn-pqrs",
    category: "Friends",
    includesDinner: true,
    extraAdults: 1,
    churchChildren: "welcome",
    dinnerChildren: "ask",
    churchSeatLimit: null,
    dinnerSeatLimit: 4,
    message: "Come along: {link}",
    closedAt: null,
    createdAt: "",
    updatedAt: "",
    replies: 1,
    church: { limit: null, confirmed: 3, requested: 0, left: null },
    dinner: { limit: 4, confirmed: 2, requested: 1, left: 2 },
    ...extra,
});

const family = row([guest("a", "Priya Nair", both), plusOne("b", "Sam Lee", both), kid("c", "Noah", 6, askDinner)]);
const couple = row([guest("a", "Priya Nair", askDinner), plusOne("b", "Sam Lee", askDinner)]);

describe("request wording", () => {
    it("names one person, with a child's age, and counts a party", () => {
        expect(requestLines(request([["c", "dinner"]]), family)).toEqual(["Dinner seat for Noah, age 6"]);
        const two = request([["a", "dinner"], ["b", "dinner"]]);
        expect(requestLines(two, couple)).toEqual(["Dinner for 2 adults"]);
        expect(partyLine(two, couple)).toBe("Both are confirmed for lunch");
    });

    it("says who already has a place", () => {
        expect(partyLine(request([["c", "dinner"]]), family)).toBe(
            "2 adults and 1 child are confirmed for lunch; 2 adults for dinner",
        );
        expect(partyLine(request([["a", "church"]]), row([guest("a", "Priya Nair", { churchRequest: "requested" })]))).toBe(
            "Nothing is confirmed yet",
        );
    });

    it("counts the seats left and by how many approving goes over", () => {
        const two = request([["a", "dinner"], ["b", "dinner"]]);
        const seats = (left: number) => link({ dinner: { limit: 4, confirmed: 4 - left, requested: 2, left } });
        expect(seatsLeftLines(two, seats(3))).toEqual(["3 dinner seats left"]);
        expect(seatsLeftLines(two, seats(1))).toEqual(["1 dinner seat left. Approving goes 1 over"]);
        expect(seatsLeftLines(two, seats(0))).toEqual(["Dinner is full. Approving goes 2 over"]);
        expect(seatsLeftLines(two, seats(-1))).toEqual(["Dinner is full. Approving goes 3 over"]);
        expect(seatsLeftLines(request([["a", "church"]]), link())).toEqual(["No lunch seat limit"]);
    });

    it("writes the WhatsApp message without any link", () => {
        expect(decisionMessage(request([["c", "dinner"]]), family, true)).toBe(
            "Hi Priya Nair, good news: we’ve saved dinner for Noah. We look forward to seeing you!",
        );
        expect(decisionMessage(request([["a", "dinner"], ["b", "dinner"]]), couple, false)).toBe(
            "Hi Priya Nair, thank you for your reply. We’re sorry, we can’t fit 2 adults at dinner.",
        );
        expect(buildWhatsAppChatUrl("+6580000000", "Hi there")).toBe("https://wa.me/6580000000?text=Hi%20there");
    });
});

describe("links", () => {
    it("shows open, full or closed, the deadline included", () => {
        const full = { limit: 2, confirmed: 2, requested: 0, left: 0 };
        expect(linkStatus(link(), null).label).toBe("Open");
        expect(linkStatus(link({ dinner: full }), null).label).toBe("Dinner full");
        expect(linkStatus(link({ church: full }), null).label).toBe("Lunch full");
        expect(linkStatus(link({ dinner: full, closedAt: "2026-01-01" }), null).label).toBe("Closed");
        expect(linkStatus(link(), "2020-01-01T00:00:00Z").label).toBe("Closed");
    });

    it("puts the real link in the message, adding it when the text has none", () => {
        expect(forwardMessage(link(), "https://demo.test", null)).toBe(
            "Come along: https://demo.test/invite#abcd-efgh-jkmn-pqrs",
        );
        expect(forwardMessage(link({ message: "Join us" }), "https://demo.test", null)).toBe(
            "Join us\nhttps://demo.test/invite#abcd-efgh-jkmn-pqrs",
        );
        expect(forwardMessage(link({ message: "" }), "https://demo.test", "2027-05-01T04:00:00Z")).toContain(
            "by 1 May 2027: https://demo.test/invite#",
        );
        expect(defaultLinkMessage(null)).toContain("Please reply here: {link}");
    });

    it("lists names and totals, leaving out numbers and unapproved requests", () => {
        const rows = [
            family,
            row([guest("d", "Jasmine Teo")], { id: "no", mobile: "+6580000001" }),
            row([guest("e", "Goh Mei Ling", { dinnerRequest: "requested" })], { id: "asked" }),
            row([guest("f", "Not On This Link", both)], { id: "other", generalInviteId: null }),
        ];
        expect(linkSummary(link(), rows)).toBe(
            "Demo circle\n3 replies\nLunch: 3 coming\nDinner: 2 coming\n\nComing\nPriya Nair, with Sam Lee and 1 child\n\nCan’t make it\nJasmine Teo",
        );
    });
});

describe("duplicates", () => {
    const invited = row([guest("x", "Marcus Lee", { churchInvited: true }), plusOne("y", "")], {
        generalInviteId: null,
        category: "Friends",
        rsvp: null,
    });

    it("says what matched and where each invite stands", () => {
        const pair = { inviteGroupId: "reply", otherInviteGroupId: "x", sameName: true, sameMobile: false };
        expect(duplicateLines(pair, row([guest("a", "Marcus Lee")]), invited, [link()])).toEqual({
            what: "May already have a personal invite",
            party: "Same name as an invite in Friends",
        });
        expect(duplicateLines({ ...pair, sameMobile: true }, family, family, [link()]).party).toBe(
            "Same name and mobile number as a reply on Demo circle",
        );
        expect(inviteStanding(invited)).toBe("No reply yet. Lunch only, with a guest");
        expect(inviteStanding(family)).toBe(
            "Coming to lunch and dinner, with Sam Lee and Noah. Waiting for you: dinner",
        );
    });
});

describe("duplicates through a companion", () => {
    const pair = { inviteGroupId: "reply", otherInviteGroupId: "x", sameName: true, sameMobile: false };
    const personal = (name: string, extra: InviteGuest[] = []) =>
        row([guest("x", name, { churchInvited: true }), ...extra], { generalInviteId: null, category: "Friends", rsvp: null });

    it("names the person on both, not the one replying", () => {
        const reply = row([guest("a", "Alice Tan", lunch), plusOne("b", "Marcus Lee", lunch)]);
        const other = personal("Marcus Lee");
        expect(sharedNames(reply, other)).toEqual(["Marcus Lee"]);
        expect(duplicateIntro(pair, reply, other)).toBe("Marcus Lee is on both invites.");
        expect(duplicateLines(pair, reply, other, []).what).toBe("Marcus Lee may already have a personal invite");
        expect(inviteStanding(reply)).toBe("Coming to lunch, with Marcus Lee");
    });

    it("says both are for one person only when they head both invites", () => {
        const reply = row([guest("a", "Marcus Lee", lunch)]);
        expect(duplicateIntro(pair, reply, personal("lee, marcus"))).toBe("Both invites are for Marcus Lee.");
        expect(duplicateIntro(pair, reply, personal("Alice Tan", [plusOne("b", "Marcus Lee")]))).toBe(
            "Marcus Lee is on both invites.",
        );
        expect(duplicateIntro({ ...pair, sameName: false, sameMobile: true }, reply, personal("Alice Tan"))).toBe(
            "These two invites share a mobile number.",
        );
    });

    it("matches as the duplicate check does, and ignores children", () => {
        const reply = row([guest("a", "Zoë Lim", lunch), plusOne("b", "王 小明", lunch), kid("c", "Ben Ong", 4, lunch)]);
        const other = personal("Lim Zoe", [plusOne("d", "小明 王"), kid("e", "Ben Ong", 4)]);
        expect(sharedNames(reply, other)).toEqual(["Zoë Lim", "王 小明"]);
        expect(duplicateIntro(pair, reply, other)).toBe("Zoë Lim and 王 小明 are on both invites.");
    });
});
