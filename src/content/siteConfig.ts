import type { GalleryImage } from "../types/wedding";
import heroImage from "../assets/hero-image.jpg";
import homeHeroImage from "../assets/home-hero.jpg";
import homeHeroMobileImage from "../assets/home-hero-mobile.jpg";
import storyImage from "../assets/story-image.jpg";

// Text and images that are the same for everyone and not editable from the admin: the couple's
// details, navigation, the password page, images and the gallery. Editable copy comes from
// /api/content (see src/components/content/ContentContext.tsx); demo and test copy is in wedding.ts.
export const siteConfig = {
    couple: {
        names: "Yi Jia & Rachel",
        firstNames: "Yi Jia and Rachel",
        dateLabel: "19 June 2027",
        weekdayLabel: "Saturday",
        locationLabel: "Singapore",
    },
    navigation: [
        { href: "#story", label: "Story" },
        { href: "#events", label: "Details" },
        { href: "#gallery", label: "Gallery" },
        { href: "#qa", label: "Q&A" },
        { href: "#faq", label: "FAQ" },
    ],
    gate: {
        image: heroImage,
        imageAlt: "Yi Jia and Rachel holding hands with engagement ring in front of mountain landscape",
    },
    hero: {
        image: homeHeroImage,
        mobileImage: homeHeroMobileImage,
        imageAlt: "Yi Jia and Rachel embracing in front of mountain landscape",
    },
    story: {
        image: storyImage,
        imageAlt: "Yi Jia and Rachel smiling together in front of mountain landscape",
    },
    gallery: [
        { src: "/gallery/DSC05844.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC05854.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC05863.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC05897.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC05883.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC05974.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC05909.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC05910.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC05946.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC05998.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC05999.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06006.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06017.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06025.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06034.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06037.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06058.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06060.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06079.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06090.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06097.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06101.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06105.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06137.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06144.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06224.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06239.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06296.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC06310.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
    ] satisfies GalleryImage[],
    highlights: [
        { src: "/gallery/DSC05883.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
        { src: "/gallery/DSC05974.jpg", alt: "Yi Jia & Rachel pre-wedding photo" },
    ] satisfies GalleryImage[],
};
