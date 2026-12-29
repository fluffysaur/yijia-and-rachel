import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { siteConfig } from "../../../content/siteConfig";
import { demoContent } from "../../../content/wedding";
import type { SiteContent } from "../../../types/wedding";
import type { AccessRole } from "../../../lib/access";
import { HomeEventsSection } from "./HomeEventsSection";
import { HomeGallerySection } from "./HomeGallerySection";
import { HomeHeroSection } from "./HomeHeroSection";
import { HomeQaSection } from "./HomeQaSection";
import { HomeRsvpCtaSection } from "./HomeRsvpCtaSection";
import { HomeStorySection } from "./HomeStorySection";

const demoDinner = {
    ...demoContent.ceremony,
    id: "dinner" as const,
    label: "Demo Evening",
    title: "Demo Dinner",
};
const fullMockContent: SiteContent = {
    ...demoContent,
    dinner: demoDinner,
};
const contentState = { value: fullMockContent };
const roleState = { value: "full" as AccessRole };

vi.mock("../../admin/AdminSiteViewContext", () => ({
    useViewRole: () => roleState.value,
}));

vi.mock("../../content/ContentContext", () => ({
    useReadyContent: () => ({ content: contentState.value }),
}));
vi.mock("../../effects/BotanicalFallingLeaves", () => ({ BotanicalFallingLeaves: () => null }));

describe("home page sections", () => {
    it("greets guests as invited with the couple drawing, date, and names (no venue or location)", () => {
        const { container } = render(<HomeHeroSection onOpenRsvp={() => undefined} />);

        expect(screen.getByText("You’re invited")).toBeInTheDocument();
        expect(screen.getByText("Saturday, 19 June 2027")).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 1, name: demoContent.hero.headline })).toBeInTheDocument();
        expect(screen.queryByText(demoContent.ceremony.venueName)).toBeNull();
        expect(screen.queryByText(siteConfig.couple.locationLabel)).toBeNull();
        const drawing = container.querySelector("img");
        expect(drawing?.getAttribute("src")).toContain("art-couple");
        expect(drawing).toHaveAttribute("width");
        expect(drawing).toHaveAttribute("height");
        expect(container).not.toHaveTextContent(/save the date|·/i);
    });

    it("keeps navigation in the same order as the home page sections", () => {
        expect(siteConfig.navigation.map((item) => item.href)).toEqual([
            "#story",
            "#events",
            "#faq",
            "#gallery",
            "#qa",
        ]);
    });

    it("opens the story with the DSC06090 banner photo and DSC05909 portrait", () => {
        const { container } = render(<HomeStorySection />);

        const story = container.querySelector("#story")!;
        const images = [...story.querySelectorAll("img")];
        expect(images[0]).toHaveAttribute("src", "/gallery/DSC06090.jpg");
        expect(images[0]).toHaveAttribute("alt", expect.stringContaining("kissing"));
        expect(images[1]).toHaveAttribute("src", "/gallery/DSC05909.jpg");
        expect(within(story as HTMLElement).getByRole("heading", { name: demoContent.story.title })).toBeInTheDocument();
    });

    it("chapters Morning and Evening with Part I / II and a divider when both events show", () => {
        contentState.value = fullMockContent;
        roleState.value = "full";
        const { container } = render(<HomeEventsSection />);

        expect(screen.getByText(`Part I · ${demoContent.ceremony.label}`)).toBeInTheDocument();
        expect(screen.getByText(`Part II · ${demoDinner.label}`)).toBeInTheDocument();
        expect(container.querySelector('[aria-hidden="true"].bg-olive\\/30')).not.toBeNull();
    });

    it("omits Part I and the divider when only one event shows", () => {
        contentState.value = demoContent as unknown as SiteContent;
        roleState.value = "lunch";
        const { container } = render(<HomeEventsSection />);

        expect(screen.getByText(demoContent.ceremony.label)).toBeInTheDocument();
        expect(screen.queryByText(/Part I/)).toBeNull();
        expect(container.querySelector('[aria-hidden="true"].bg-olive\\/30')).toBeNull();
    });

    it("opens the photo that was clicked with no mat or captions", () => {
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
        expect(photos[0].className).not.toMatch(/\bborder\b/);
    });

    it("shows DSC06137 above Q&A", () => {
        const { container } = render(<HomeQaSection />);
        const photos = [...container.querySelectorAll("img")].map((img) => img.getAttribute("src"));
        expect(photos).toContain("/gallery/DSC06137.jpg");
    });

    it("asks guests to reply with DSC05998 and Need help? note under Open RSVP", () => {
        const { container } = render(<HomeRsvpCtaSection onOpenRsvp={() => undefined} />);

        expect(screen.getByText("Kindly Reply")).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 2, name: "Will you join us?" })).toBeInTheDocument();
        const photos = [...container.querySelectorAll("img")].map((img) => img.getAttribute("src"));
        expect(photos).toContain("/gallery/DSC05998.jpg");
        expect(screen.getByText("Need help?")).toBeInTheDocument();
        expect(screen.getByText(demoContent.contact.body)).toBeInTheDocument();
    });
});
