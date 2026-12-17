import { describe, expect, it } from "vitest";
import { demoContent } from "../content/wedding";
import { demoDinnerEvent } from "../data/demo";
import {
    diffEventDrafts,
    draftFromEvent,
    formatEventDate,
    formatEventWhen,
    isGoogleMapsLink,
    isMapLinkStale,
    to12Hour,
    to24Hour,
    validateEventDraft,
    valueFromDraft,
} from "./eventForm";
import { googleCalendarUrl } from "./calendar";
import type { EventDetails } from "../types/wedding";

const ceremony = demoContent.ceremony as EventDetails;

describe("time conversion", () => {
    it.each([
        ["12:00 AM", "00:00"],
        ["12:30 PM", "12:30"],
        ["7:00 PM", "19:00"],
        ["11:05 AM", "11:05"],
    ])("%s <-> %s", (twelve, twentyFour) => {
        expect(to24Hour(twelve)).toBe(twentyFour);
        expect(to12Hour(twentyFour)).toBe(twelve);
    });

    it("returns empty for anything it cannot read", () => {
        expect(to24Hour("noon")).toBe("");
        expect(to12Hour("25:00")).toBe("");
        expect(to12Hour("")).toBe("");
    });
});

describe("event drafts", () => {
    it("round-trips an event, keeping an exact map link and dropping a derived one", () => {
        const draft = draftFromEvent(ceremony);
        expect(draft).toMatchObject({ start: "11:00", end: "14:00", mapLink: ceremony.mapUrl });

        const value = valueFromDraft(draft, "ceremony");
        expect(value).toMatchObject({ startTime: "11:00 AM", endTime: "2:00 PM", mapUrl: ceremony.mapUrl });
        expect(value).not.toHaveProperty("rsvpNote");

        const derived = valueFromDraft({ ...draft, mapLink: "" }, "ceremony");
        expect(draftFromEvent({ ...ceremony, mapUrl: derived.mapUrl }).mapLink).toBe("");
    });

    it("only the dinner carries an RSVP note", () => {
        expect(valueFromDraft(draftFromEvent(demoDinnerEvent), "dinner").rsvpNote).toBe(demoDinnerEvent.rsvpNote);
    });

    it("works out the weekday and date label, and the calendar link follows the picked times", () => {
        expect(formatEventDate("2027-06-19")).toBe("Saturday, 19 June 2027");
        const draft = { ...draftFromEvent(ceremony), start: "09:30", end: "12:00" };
        expect(formatEventWhen(draft)).toBe("Saturday, 19 June 2027, 9:30 AM to 12:00 PM");

        const url = googleCalendarUrl({ ...ceremony, ...valueFromDraft(draft, "ceremony"), id: "ceremony" });
        expect(new URL(url).searchParams.get("dates")).toBe("20270619T093000/20270619T120000");
    });

    it("rejects an end that is not after the start, and non-Google map links", () => {
        const draft = draftFromEvent(ceremony);
        expect(validateEventDraft(draft)).toEqual({});
        expect(validateEventDraft({ ...draft, end: draft.start }).end).toMatch(/after the start/);
        expect(validateEventDraft({ ...draft, mapLink: "https://example.com/x" }).mapLink).toMatch(/Google Maps/);
        expect(validateEventDraft({ ...draft, venueName: " " }).venueName).toBeDefined();
    });

    it("accepts the Google Maps link forms and refuses lookalikes", () => {
        for (const ok of [
            "https://maps.app.goo.gl/AbC123",
            "https://www.google.com/maps/place/Somewhere",
            "https://google.com/maps?q=x",
            "https://maps.google.com/?q=x",
            "https://goo.gl/maps/abc",
        ]) {
            expect(isGoogleMapsLink(ok), ok).toBe(true);
        }
        for (const bad of ["http://maps.app.goo.gl/x", "https://google.com.evil.test/maps", "https://example.com", "not a url", "https://google.com/search"]) {
            expect(isGoogleMapsLink(bad), bad).toBe(false);
        }
    });

    it("flags a kept exact link only when the venue or address changed", () => {
        const original = draftFromEvent(ceremony);
        expect(isMapLinkStale(original, original)).toBe(false);
        expect(isMapLinkStale(original, { ...original, venueName: "Elsewhere" })).toBe(true);
        expect(isMapLinkStale(original, { ...original, venueName: "Elsewhere", mapLink: "" })).toBe(false);
        expect(isMapLinkStale(original, { ...original, venueName: "Elsewhere", mapLink: "https://maps.app.goo.gl/new" })).toBe(false);
    });

    it("lists only the changed fields, with times and dates as guests read them", () => {
        const before = draftFromEvent(ceremony);
        const after = { ...before, title: "New title", end: "15:00" };
        expect(diffEventDrafts(before, after, "ceremony")).toEqual([
            { field: "Title", before: ceremony.title, after: "New title" },
            { field: "Ends", before: "2:00 PM", after: "3:00 PM" },
        ]);
        expect(diffEventDrafts(before, { ...after, rsvpNote: "x" }, "ceremony")).toHaveLength(2);
    });
});
