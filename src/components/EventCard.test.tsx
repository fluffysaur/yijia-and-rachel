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

    it("closes after a row is chosen and keeps Directions as a link", () => {
        render(<EventCard event={event} />);
        const trigger = openMenu();

        fireEvent.click(screen.getByRole("link", { name: "Google Calendar" }));

        expect(trigger).toHaveAttribute("aria-expanded", "false");
        expect(screen.getByRole("link", { name: /directions/i })).toHaveAttribute("href", event.mapUrl);
    });
});

describe("EventCard map", () => {
    it("loads no map until Show map is pressed, and removes it again", () => {
        const { container } = render(<EventCard event={event} />);
        expect(container.querySelector("iframe")).toBeNull();

        const toggle = screen.getByRole("button", { name: "Show map" });
        expect(toggle).toHaveAttribute("aria-expanded", "false");
        fireEvent.click(toggle);

        expect(screen.getByTitle(`${event.title} map`)).toHaveAttribute("src", event.mapEmbedUrl);
        const hide = screen.getByRole("button", { name: "Hide map" });
        expect(hide).toHaveAttribute("aria-expanded", "true");
        expect(document.getElementById(hide.getAttribute("aria-controls")!)).not.toBeNull();

        fireEvent.click(hide);
        expect(container.querySelector("iframe")).toBeNull();
    });
});
