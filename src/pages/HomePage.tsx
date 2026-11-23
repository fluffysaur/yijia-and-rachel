import { useLayoutEffect, useState } from "react";
import { GalleryModal } from "../components/GalleryModal";
import { BotanicalDivider } from "../components/decorations/BotanicalDivider";
import {
    HomeContactSection,
    HomeEventsSection,
    HomeFaqSection,
    HomeGallerySection,
    HomeHeroSection,
    HomeQaSection,
    HomeRsvpCtaSection,
    HomeStorySection,
} from "../components/home";
import { Layout } from "../components/Layout";
import { useRsvpModal } from "../components/RsvpModalContext";
import { siteContent } from "../content/wedding";

export function HomePage() {
    const { openRsvp } = useRsvpModal();
    const galleryImages = siteContent.gallery;
    const [activeGalleryIndex, setActiveGalleryIndex] = useState<number | null>(null);
    const [openFaqItems, setOpenFaqItems] = useState<Set<string>>(new Set());

    const toggleFaq = (question: string) => {
        setOpenFaqItems((current) => {
            const next = new Set(current);
            if (next.has(question)) {
                next.delete(question);
            } else {
                next.add(question);
            }
            return next;
        });
    };

    // Layout effect so content is hidden before first paint, not flashed then hidden.
    useLayoutEffect(() => {
        const selector = ".reveal, .hero-background-fade";
        const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        if (prefersReducedMotion || !("IntersectionObserver" in window)) {
            return;
        }

        const root = document.documentElement;
        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) {
                        return;
                    }

                    entry.target.classList.add("reveal-visible");
                    observer.unobserve(entry.target);
                });
            },
            {
                rootMargin: "0px 0px -12% 0px",
                threshold: 0.1,
            },
        );
        const observeAll = (scope: ParentNode) => {
            scope.querySelectorAll<HTMLElement>(selector).forEach((element) => {
                if (!element.classList.contains("reveal-visible")) observer.observe(element);
            });
        };

        // Sections that render later (e.g. the dinner card after signing in from another tab) are observed too.
        const mutationObserver = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                mutation.addedNodes.forEach((node) => {
                    if (!(node instanceof HTMLElement)) return;
                    if (node.matches(selector)) observer.observe(node);
                    observeAll(node);
                });
            });
        });

        observeAll(document);
        mutationObserver.observe(document.body, { childList: true, subtree: true });
        root.classList.add("reveal-enabled");

        return () => {
            root.classList.remove("reveal-enabled");
            mutationObserver.disconnect();
            observer.disconnect();
        };
    }, []);

    return (
        <Layout>
            <main className="bg-white">
                <HomeHeroSection onOpenRsvp={openRsvp} />
                <BotanicalDivider />
                <HomeStorySection />
                <BotanicalDivider />
                <HomeEventsSection />
                <BotanicalDivider />
                <HomeGallerySection onOpenImage={setActiveGalleryIndex} />
                <BotanicalDivider />
                <HomeQaSection />
                <HomeFaqSection
                    openFaqItems={openFaqItems}
                    onToggleFaq={toggleFaq}
                />
                <HomeRsvpCtaSection onOpenRsvp={openRsvp} />
                <HomeContactSection />

                {activeGalleryIndex !== null ? (
                    <GalleryModal
                        images={galleryImages}
                        activeIndex={activeGalleryIndex}
                        onChange={setActiveGalleryIndex}
                        onClose={() => setActiveGalleryIndex(null)}
                    />
                ) : null}
            </main>
        </Layout>
    );
}
