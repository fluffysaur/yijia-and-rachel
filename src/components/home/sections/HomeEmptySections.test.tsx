import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { demoContent } from "../../../content/wedding";
import type { SiteContent } from "../../../types/wedding";
import { HomeFaqSection } from "./HomeFaqSection";
import { HomeQaSection } from "./HomeQaSection";

const state = vi.hoisted(() => ({ content: null as unknown as SiteContent }));
vi.mock("../../content/ContentContext", () => ({ useReadyContent: () => ({ content: state.content }) }));

describe("empty FAQ and Q&A", () => {
    it("hides both sections from guests while they have no items", () => {
        state.content = { ...(demoContent as unknown as SiteContent), faq: [], qa: [] };
        const { container } = render(
            <>
                <HomeQaSection />
                <HomeFaqSection openFaqItems={new Set()} onToggleFaq={() => undefined} />
            </>,
        );
        expect(container).toBeEmptyDOMElement();
    });

    it("shows them once they have items", () => {
        state.content = demoContent as unknown as SiteContent;
        render(
            <>
                <HomeQaSection />
                <HomeFaqSection openFaqItems={new Set()} onToggleFaq={() => undefined} />
            </>,
        );
        expect(screen.getByRole("heading", { name: "Good to know" })).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Q&A" })).toBeInTheDocument();
    });
});
