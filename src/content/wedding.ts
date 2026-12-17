import type { SiteContent } from "../types/wedding";

const weddingDate = "2027-06-19";

// Demo mode and tests only. The live site reads this copy from the site_content table (seeded from
// the same text by supabase/migrations/*_site_content_seed.sql; src/lib/siteContentSeed.test.ts keeps them equal).
// Dinner details are never bundled: demo mode uses demoDinnerEvent in src/data/demo.ts.
export const demoContent = {
    hero: {
        headline: "Yi Jia & Rachel",
        body: "A gentle celebration of faith, family, and the people who have walked with us.",
    },
    story: {
        title: "Our Story",
        paragraphs: [
            "From a green-tinted drawing of a nurse sparked a love that blossomed to what it is today.",
            "After the very first night they met, Yi Jia had already decided that Rachel was one worth pursuing, as he wrote in his journal.",
            "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
            "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
            "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.",
        ],
    },
    ceremony: {
        id: "ceremony",
        label: "Morning Celebration",
        title: "Church Wedding Ceremony & Lunch Buffet",
        date: weddingDate,
        startTime: "11:00 AM",
        endTime: "2:00 PM",
        venueName: "Paya Lebar Methodist Church",
        address: "5 Boundary Rd, Singapore 549954",
        attire: "Smart casual, Sunday best",
        description:
            "A church wedding ceremony followed by a lunch buffet. All invited attendees are invited for this portion.",
        mapUrl: "https://maps.app.goo.gl/ULs7t9s9KTgipg4f8",
        mapEmbedUrl:
            "https://maps.google.com/maps?q=Paya+Lebar+Methodist+Church,+5+Boundary+Rd,+Singapore+549954&output=embed",
    },
    qa: [
        {
            question: "Who said I love you first?",
            answer: "Placeholder answer. Add something fun and true here.",
        },
        {
            question: "What is our ideal date?",
            answer: "Good food, an unhurried walk, and time to talk.",
        },
        {
            question: "What are we most excited for?",
            answer: "Celebrating with the people who have shaped our lives.",
        },
    ],
    faq: [
        {
            question: "What should I wear?",
            answer: "Look under details for the dress code! But it's not strict - we'll be glad you came either way :)",
        },
        {
            question: "Can I change my RSVP after submitting?",
            answer: "You can edit your submitted RSVP with your invite password until the RSVP deadline. Please contact us if you need changes after the deadline.",
        },
        {
            question: "How do I share dietary preferences?",
            answer: "The RSVP form asks for dietary preferences and meal choices for each event you are invited to.",
        },
    ],
    contact: {
        title: "Contact Us",
        body: "Questions or RSVP changes? Reach out to either one of us directly.",
    },
} satisfies Omit<SiteContent, "dinner">;
