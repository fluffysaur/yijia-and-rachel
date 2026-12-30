import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { demoContent } from "../content/wedding";
import { googleCalendarUrl } from "../lib/calendar";
import { EventCard } from "./EventCard";

const event = demoContent.ceremony;

function openMenu() {
    const trigger = screen.getByRole("button", { name: /add to calendar/i });
    fireEvent.click(trigger);
    return trigger;
}

describe("EventCard calendar menu", () => {
    it("keeps the menu closed until the Add to calendar button is pressed", () => {
        render(<EventCard event={event} />);

        const trigger = screen.getByRole("button", { name: /add to calendar/i });
        expect(trigger).toHaveAttribute("aria-expanded", "false");
        expect(screen.queryByRole("link", { name: "Google Calendar" })).toBeNull();

        fireEvent.click(trigger);

        expect(trigger).toHaveAttribute("aria-expanded", "true");
        const menuId = trigger.getAttribute("aria-controls");
        expect(menuId).toBeTruthy();
        expect(document.getElementById(menuId!)).not.toBeNull();
    });

    it("offers the Google Calendar link in a new tab", () => {
        render(<EventCard event={event} />);
        openMenu();

        const link = screen.getByRole("link", { name: "Google Calendar" });
        expect(link).toHaveAttribute("href", googleCalendarUrl(event));
        expect(link).toHaveAttribute("target", "_blank");
    });

    it("offers the .ics file as a download", () => {
        render(<EventCard event={event} />);
        openMenu();

        const link = screen.getByRole("link", { name: /Apple, Outlook & others/ });
        expect(link.getAttribute("href")).toMatch(/^data:text\/calendar/);
        expect(link).toHaveAttribute("download", `yijia-rachel-${event.id}.ics`);
    });

    it("closes on Escape and returns focus to the button", () => {
        render(<EventCard event={event} />);
        const trigger = openMenu();

        fireEvent.keyDown(document, { key: "Escape" });

        expect(trigger).toHaveAttribute("aria-expanded", "false");
        expect(screen.queryByRole("link", { name: "Google Calendar" })).toBeNull();
        expect(trigger).toHaveFocus();
    });

    it("closes on an outside click", () => {
        render(<EventCard event={event} />);
        const trigger = openMenu();

        fireEvent.mouseDown(document.body);

        expect(trigger).toHaveAttribute("aria-expanded", "false");
    });

    it("closes after a row is chosen, keeps Directions below Add to calendar, and removes Show map", () => {
        const { container } = render(<EventCard event={event} />);
        const trigger = openMenu();

        fireEvent.click(screen.getByRole("link", { name: "Google Calendar" }));

        expect(trigger).toHaveAttribute("aria-expanded", "false");
        const directions = screen.getByRole("link", { name: /directions/i });
        expect(directions).toHaveAttribute("href", event.mapUrl);
        expect(Boolean(trigger.compareDocumentPosition(directions) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
        expect(screen.queryByRole("button", { name: /show map/i })).toBeNull();
        expect(container.querySelector("iframe")).toBeNull();
    });
});
