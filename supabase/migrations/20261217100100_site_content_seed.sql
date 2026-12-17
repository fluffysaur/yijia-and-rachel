-- Seeds the public site copy (issue #96). Idempotent: existing rows are never overwritten.
-- Copied from src/content/wedding.ts and the former api/admin/_lib/dinnerEvent.js.
-- Keep the JSON in sync with src/content/wedding.ts: src/lib/siteContentSeed.test.ts checks it.

insert into public.site_content (key, value, updated_by)
values (
    'hero',
    $json$
    {
      "headline": "Yi Jia & Rachel",
      "body": "A gentle celebration of faith, family, and the people who have walked with us."
    }
    $json$::jsonb,
    null
)
on conflict (key) do nothing;

insert into public.site_content (key, value, updated_by)
values (
    'story',
    $json$
    {
      "title": "Our Story",
      "paragraphs": [
        "From a green-tinted drawing of a nurse sparked a love that blossomed to what it is today.",
        "After the very first night they met, Yi Jia had already decided that Rachel was one worth pursuing, as he wrote in his journal.",
        "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
        "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
        "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur."
      ]
    }
    $json$::jsonb,
    null
)
on conflict (key) do nothing;

insert into public.site_content (key, value, updated_by)
values (
    'ceremony',
    $json$
    {
      "label": "Morning Celebration",
      "title": "Church Wedding Ceremony & Lunch Buffet",
      "date": "2027-06-19",
      "startTime": "11:00 AM",
      "endTime": "2:00 PM",
      "venueName": "Paya Lebar Methodist Church",
      "address": "5 Boundary Rd, Singapore 549954",
      "attire": "Smart casual, Sunday best",
      "description": "A church wedding ceremony followed by a lunch buffet. All invited attendees are invited for this portion.",
      "mapUrl": "https://maps.app.goo.gl/ULs7t9s9KTgipg4f8",
      "mapEmbedUrl": "https://maps.google.com/maps?q=Paya+Lebar+Methodist+Church,+5+Boundary+Rd,+Singapore+549954&output=embed"
    }
    $json$::jsonb,
    null
)
on conflict (key) do nothing;

insert into public.site_content (key, value, updated_by)
values (
    'dinner',
    $json$
    {
      "label": "Evening Celebration",
      "title": "Dinner Banquet",
      "date": "2027-06-19",
      "startTime": "7:00 PM",
      "endTime": "11:00 PM",
      "venueName": "PARKROYAL on Beach Road",
      "address": "7500 Beach Road, Singapore 199591",
      "attire": "Semi-formal",
      "description": "An evening banquet for dinner invitees. Dinner time is tentative and will be updated closer to the date.",
      "mapUrl": "https://maps.google.com/?q=PARKROYAL+on+Beach+Road,+7500+Beach+Road,+Singapore+199591",
      "mapEmbedUrl": "https://maps.google.com/maps?q=PARKROYAL+on+Beach+Road,+7500+Beach+Road,+Singapore+199591&output=embed",
      "rsvpNote": "Dinner is served family-style Chinese banquet; individual Halal and Vegetarian sets are prepared upon request."
    }
    $json$::jsonb,
    null
)
on conflict (key) do nothing;

insert into public.site_content (key, value, updated_by)
values (
    'faq',
    $json$
    {
      "items": [
        {
          "question": "What should I wear?",
          "answer": "Look under details for the dress code! But it's not strict - we'll be glad you came either way :)"
        },
        {
          "question": "Can I change my RSVP after submitting?",
          "answer": "You can edit your submitted RSVP with your invite password until the RSVP deadline. Please contact us if you need changes after the deadline."
        },
        {
          "question": "How do I share dietary preferences?",
          "answer": "The RSVP form asks for dietary preferences and meal choices for each event you are invited to."
        }
      ]
    }
    $json$::jsonb,
    null
)
on conflict (key) do nothing;

insert into public.site_content (key, value, updated_by)
values (
    'qa',
    $json$
    {
      "items": [
        {
          "question": "Who said I love you first?",
          "answer": "Placeholder answer. Add something fun and true here."
        },
        {
          "question": "What is our ideal date?",
          "answer": "Good food, an unhurried walk, and time to talk."
        },
        {
          "question": "What are we most excited for?",
          "answer": "Celebrating with the people who have shaped our lives."
        }
      ]
    }
    $json$::jsonb,
    null
)
on conflict (key) do nothing;

insert into public.site_content (key, value, updated_by)
values (
    'contact',
    $json$
    {
      "title": "Contact Us",
      "body": "Questions or RSVP changes? Reach out to either one of us directly."
    }
    $json$::jsonb,
    null
)
on conflict (key) do nothing;
