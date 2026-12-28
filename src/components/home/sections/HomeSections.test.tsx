import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { demoContent } from "../../../content/wedding";
import type { SiteContent } from "../../../types/wedding";
import { HomeGallerySection } from "./HomeGallerySection";
import { HomeHeroSection } from "./HomeHeroSection";
import { HomeRsvpCtaSection } from "./HomeRsvpCtaSection";
import { HomeStorySection } from "./HomeStorySection";

vi.mock("../../content/ContentContext", () => ({
    useReadyContent: () => ({ content: demoContent as unknown as SiteContent }),
}));
vi.mock("../../effects/BotanicalFallingLeaves", () => ({ BotanicalFallingLeaves: () => null }));

describe("home page sections", () => {
    it("greets guests as invited, with the date, names and venue in the hero", () => {
        const { container } = render(<HomeHeroSection onOpenRsvp={() => undefined} />);

        expect(screen.getByText("You’re invited")).toBeInTheDocument();
        expect(screen.getByText("Saturday, 19 June 2027")).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 1, name: demoContent.hero.headline })).toBeInTheDocument();
        expect(screen.getByText(demoContent.ceremony.venueName)).toBeInTheDocument();
        expect(container).not.toHaveTextContent(/save the date|·/i);
    });

    it("opens the story with the couple photo", () => {
        const { container } = render(<HomeStorySection />);

        const story = container.querySelector("#story")!;
        expect(story.querySelector("img")).toHaveAttribute("alt", expect.stringContaining("embracing"));
        expect(within(story as HTMLElement).getByRole("heading", { name: demoContent.story.title })).toBeInTheDocument();
    });

    it("opens the photo that was clicked and adds no captions", () => {
        const onOpenImage = vi.fn();
        const { container } = render(<HomeGallerySection onOpenImage={onOpenImage} />);

        // The grid mixes portraits and landscapes, so photo 5 comes second.
        const photos = screen.getAllByRole("button", { name: /^Open photo/ });
        expect(photos.map((photo) => photo.getAttribute("aria-label"))).toEqual(
            [1, 5, 2, 3, 6, 4].map((number) => `Open photo ${number}`),
        );
        photos[1].click();
        expect(onOpenImage).toHaveBeenCalledWith(4);
        expect(container.querySelector("figcaption")).toBeNull();
    });

    it("asks guests to reply", () => {
        render(<HomeRsvpCtaSection onOpenRsvp={() => undefined} />);

        expect(screen.getByText("Kindly Reply")).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 2, name: "Will you join us?" })).toBeInTheDocument();
    });
});
