import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoContent } from "../../../content/wedding";
import type { AccessRole } from "../../../lib/access";
import type { SiteContent } from "../../../types/wedding";
import { HomeEventsSection } from "./HomeEventsSection";

const dinner = { ...demoContent.ceremony, id: "dinner", title: "Demo Dinner", venueName: "Demo Banquet Hall" } as const;
const state = vi.hoisted(() => ({ role: null as unknown }));

vi.mock("../../content/ContentContext", () => ({
    useReadyContent: () => ({ content: { ...demoContent, dinner } as unknown as SiteContent }),
}));
vi.mock("../../admin/AdminSiteViewContext", () => ({ useViewRole: () => state.role as AccessRole }));

describe("The Celebration", () => {
    beforeEach(() => {
        state.role = "full";
    });

    it("shows dinner guests both events under the date, each with its own drawing", () => {
        const { container } = render(<HomeEventsSection />);

        expect(screen.getByRole("heading", { level: 2, name: "The Celebration" })).toBeInTheDocument();
        expect(screen.getByText("Saturday, 19 June 2027")).toBeInTheDocument();
        expect(screen.getAllByRole("article")).toHaveLength(2);
        const art = [...container.querySelectorAll("article img")].map((img) => img.getAttribute("src"));
        expect(art[0]).toContain("art-chapel");
        expect(art[1]).toContain("art-cake");
    });

    it("shows church-only guests one event and no hint of a dinner", () => {
        state.role = "lunch";
        const { container } = render(<HomeEventsSection />);

        expect(screen.getAllByRole("article")).toHaveLength(1);
        expect(container.innerHTML).not.toMatch(/dinner|banquet|evening|art-cake|lg:grid-cols-2/i);
    });
});
