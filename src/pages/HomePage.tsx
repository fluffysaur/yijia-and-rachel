import { useEffect, useState } from "react";
import { useLocation } from "react-router";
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
import { ContentGate } from "../components/content/ContentGate";
import { siteConfig } from "../content/siteConfig";

function HomeContent() {
    const { openRsvp } = useRsvpModal();
    const location = useLocation();
    // The invite card fades to white before coming here; the home page fades in from it.
    const [arrivedFromInvite] = useState(() => Boolean((location.state as { fromInvite?: boolean } | null)?.fromInvite));
    const galleryImages = siteConfig.gallery;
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

    useEffect(() => {
        const revealElements = Array.from(document.querySelectorAll<HTMLElement>(".reveal, .hero-background-fade"));

        if (!revealElements.length) {
            return;
        }

        const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        if (prefersReducedMotion || !("IntersectionObserver" in window)) {
            revealElements.forEach((element) => element.classList.add("reveal-visible"));
            return;
        }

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

        revealElements.forEach((element) => observer.observe(element));

        return () => observer.disconnect();
    }, []);

    return (
        <Layout>
            {arrivedFromInvite && (
                <div
                    aria-hidden="true"
                    className="page-arrive pointer-events-none fixed inset-0 z-[60] bg-white"
                />
            )}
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

/** The reveal animations look for their elements on mount, so they only start once the content is on screen. */
export function HomePage() {
    return (
        <ContentGate>
            <HomeContent />
        </ContentGate>
    );
}
