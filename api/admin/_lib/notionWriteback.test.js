import { describe, expect, it } from "vitest";
import { dietaryOptions } from "../../../src/lib/dietary";
import {
    attendanceStatus,
    buildNotionUpdate,
    buildPlusOneNameUpdate,
    buildTableUpdate,
    dietaryFromNotion,
    mergeNotes,
    needsInvitedStatus,
    notionDietaryOptions,
    parseDietary,
    sameDietary,
} from "./notionWriteback.js";

function page({ status = null, notes = "" } = {}) {
    return {
        properties: {
            RSVP: { status: status ? { name: status } : null },
            Notes: { rich_text: notes ? [{ plain_text: notes }] : [] },
        },
    };
}

describe("attendanceStatus", () => {
    it.each([
        [true, true, "Attending Both"],
        [true, false, "Church Only"],
        [false, true, "Dinner Only"],
        [false, false, "Not Attending"],
    ])("church=%s dinner=%s -> %s", (churchAttending, dinnerAttending, expected) => {
        expect(attendanceStatus({ churchAttending, dinnerAttending })).toBe(expected);
    });
});

describe("parseDietary", () => {
    it("splits known options from free text, case-insensitively", () => {
        expect(parseDietary("vegan, Halal; no shellfish")).toEqual({ chips: ["Vegan", "Halal"], other: "no shellfish" });
    });

    it("treats legacy free text as other", () => {
        expect(parseDietary("no pork please")).toEqual({ chips: [], other: "no pork please" });
    });

    it("handles empty input and duplicates", () => {
        expect(parseDietary("")).toEqual({ chips: [], other: "" });
        expect(parseDietary("Vegan, vegan")).toEqual({ chips: ["Vegan"], other: "" });
    });

    it("matches the client-side option list", () => {
        expect(notionDietaryOptions).toEqual([...dietaryOptions]);
    });
});

describe("mergeNotes", () => {
    it("appends the website line to existing notes", () => {
        expect(mergeNotes("Seat near exit", "no shellfish")).toBe("Seat near exit\nWebsite dietary: no shellfish");
    });

    it("replaces a previous website line instead of stacking", () => {
        const first = mergeNotes("Seat near exit", "no shellfish");
        expect(mergeNotes(first, "no prawns")).toBe("Seat near exit\nWebsite dietary: no prawns");
    });

    it("removes the website line when other text is cleared", () => {
        expect(mergeNotes("Seat near exit\nWebsite dietary: no shellfish", "")).toBe("Seat near exit");
    });
});

describe("buildNotionUpdate", () => {
    const guest = { churchAttending: true, dinnerAttending: false, dietaryPreference: "Vegan; no shellfish" };

    it("writes status, dietary chips and notes for an RSVP", () => {
        expect(buildNotionUpdate({ guest, hasRsvp: true, invited: true, page: page({ status: "Invited" }) })).toEqual({
            RSVP: { status: { name: "Church Only" } },
            "Dietary Restrictions": { multi_select: [{ name: "Vegan" }] },
            Notes: { rich_text: [{ type: "text", text: { content: "Website dietary: no shellfish" } }] },
        });
    });

    it("writes None and leaves notes alone when there is no dietary info", () => {
        const update = buildNotionUpdate({
            guest: { churchAttending: false, dinnerAttending: false, dietaryPreference: "" },
            hasRsvp: true,
            invited: true,
            page: page({ notes: "Seat near exit" }),
        });
        expect(update).toEqual({
            RSVP: { status: { name: "Not Attending" } },
            "Dietary Restrictions": { multi_select: [{ name: "None" }] },
        });
    });

    it("marks invited guests Invited from blank, Not Sent and Save-The-Date", () => {
        for (const status of [null, "Not Sent", "Save-The-Date"]) {
            expect(buildNotionUpdate({ guest, hasRsvp: false, invited: true, page: page({ status }) })).toEqual({
                RSVP: { status: { name: "Invited" } },
            });
        }
    });

    it("skips a row that is already Invited", () => {
        expect(buildNotionUpdate({ guest, hasRsvp: false, invited: true, page: page({ status: "Invited" }) })).toBeNull();
    });

    it("never overwrites a recorded reply", () => {
        for (const status of ["Attending Both", "Church Only", "Dinner Only", "Not Attending", "RSVPed"]) {
            expect(buildNotionUpdate({ guest, hasRsvp: false, invited: true, page: page({ status }) })).toBeNull();
        }
    });

    it("writes nothing when the group is not invited", () => {
        for (const status of [null, "Not Sent", "Save-The-Date", "Invited"]) {
            expect(buildNotionUpdate({ guest, hasRsvp: false, invited: false, page: page({ status }) })).toBeNull();
        }
    });

    it("never overwrites a padded recorded reply", () => {
        expect(
            buildNotionUpdate({ guest, hasRsvp: false, invited: true, page: page({ status: " Attending Both " }) }),
        ).toBeNull();
    });
});

describe("needsInvitedStatus", () => {
    it("is true for blank, Not Sent, and Save-The-Date and false for replies or Invited", () => {
        for (const status of [null, "", "  ", "Not Sent", "Save-The-Date"]) {
            expect(needsInvitedStatus(status)).toBe(true);
        }
        for (const status of ["Invited", "Attending Both", "Church Only", "Dinner Only", "Not Attending", "RSVPed"]) {
            expect(needsInvitedStatus(status)).toBe(false);
        }
    });
});

describe("buildTableUpdate", () => {
    const page = (name) => ({ properties: { Table: { select: name ? { name } : null } } });

    it("sets the Table select when it differs from Notion", () => {
        expect(buildTableUpdate("Table 4", page("Table 2"))).toEqual({ Table: { select: { name: "Table 4" } } });
        expect(buildTableUpdate("Table 4", page(null))).toEqual({ Table: { select: { name: "Table 4" } } });
    });

    it("clears the Table select for a blank table", () => {
        expect(buildTableUpdate("  ", page("Table 2"))).toEqual({ Table: { select: null } });
    });

    it("returns null when Notion already matches", () => {
        expect(buildTableUpdate("Table 2", page("Table 2"))).toBeNull();
        expect(buildTableUpdate(null, page(null))).toBeNull();
    });

    it("strips commas, which Notion select names cannot contain", () => {
        expect(buildTableUpdate("Table 1, VIP", page(null))).toEqual({ Table: { select: { name: "Table 1 VIP" } } });
    });
});

describe("buildPlusOneNameUpdate", () => {
    const namePage = (name) => ({
        properties: { "Plus One Name": { rich_text: name ? [{ plain_text: name }] : [] } },
    });

    it("writes a guest-entered name that Notion does not have", () => {
        expect(buildPlusOneNameUpdate(" Sam  Tan ", namePage(""))).toEqual({
            "Plus One Name": { rich_text: [{ type: "text", text: { content: "Sam Tan" } }] },
        });
    });

    it("overwrites a different Notion name with the newer website one", () => {
        expect(buildPlusOneNameUpdate("Sam Tan", namePage("Pat Lee"))?.["Plus One Name"].rich_text[0].text.content).toBe(
            "Sam Tan",
        );
    });

    it("skips a blank website name, a matching name, and pages without the column", () => {
        expect(buildPlusOneNameUpdate("", namePage("Pat Lee"))).toBeNull();
        expect(buildPlusOneNameUpdate(null, namePage(""))).toBeNull();
        expect(buildPlusOneNameUpdate("Pat Lee", namePage("Pat Lee"))).toBeNull();
        expect(buildPlusOneNameUpdate("Pat Lee", { properties: {} })).toBeNull();
    });
});

describe("dietaryFromNotion", () => {
    it("reads chips (dropping None) and the website's Notes line back into dietary text", () => {
        const notionPage = {
            properties: {
                "Dietary Restrictions": { multi_select: [{ name: "Halal" }, { name: "None" }] },
                Notes: { rich_text: [{ plain_text: "Seat near the door\nWebsite dietary: no shellfish" }] },
            },
        };
        expect(dietaryFromNotion(notionPage)).toBe("Halal, no shellfish");
    });

    it("round-trips what buildNotionUpdate writes", () => {
        const update = buildNotionUpdate({
            guest: { churchAttending: true, dinnerAttending: false, dietaryPreference: "Vegan, no nuts please" },
            hasRsvp: true,
            invited: true,
            page: page(),
        });
        const written = { properties: { "Dietary Restrictions": update["Dietary Restrictions"], Notes: update.Notes } };
        expect(sameDietary(dietaryFromNotion(written), "Vegan, no nuts please")).toBe(true);
    });

    it("is empty when Notion says None", () => {
        expect(dietaryFromNotion({ properties: { "Dietary Restrictions": { multi_select: [{ name: "None" }] } } })).toBe("");
    });
});

describe("sameDietary", () => {
    it("ignores chip order, case and spacing", () => {
        expect(sameDietary("Vegan, Halal", "halal ,  vegan")).toBe(true);
        expect(sameDietary("", "  ")).toBe(true);
        expect(sameDietary("Vegan", "Vegetarian")).toBe(false);
    });
});
