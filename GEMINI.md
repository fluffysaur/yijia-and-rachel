# Project Guidelines: Yi Jia & Rachel Wedding Website

This project follows specific design system invariants and verification rules.

## Core Rules

1. **4px Design Grid**:
   - All Tailwind spacing, sizing, and typography tokens must align strictly with a 4px grid (multiples of 4px; 0, 1, 2px permitted for fine borders).
   - Never introduce fractional classes like `py-1.5` or font-sizes like `0.875rem` (14px). One exception: the named `text-table` token (14px, 20px line height, `--text-table` in `src/styles.css`) for admin tables and cards only. Never use it on guest pages, summary cards, settings or the Content tab.
   - Prefer standard numeric scale utilities (e.g. `h-95`, `sm:h-115`, `lg:h-135` where token = px / 4) instead of arbitrary bracket syntax like `h-[380px]` or `sm:h-[460px]`.
   - Test suite: `npx vitest run src/lib/designGrid.test.ts`.

2. **Aesthetic & Stationery Styling**:
   - **Border Geometry**: Avoid bubbly SaaS-style rounded corners (`rounded-lg`, `rounded-xl`, `rounded-2xl`). Favor crisp luxury editorial geometry: micro-radii (`rounded-xs` / 2px or `rounded-none`), fine hairlines (`border-taupe/15` to `border-taupe/20`), and subtle letterpress/matting frame details.
   - **Palette**: Papers are `ivory`, `linen`, `blush`, `butter` and `lilac`. Text and accents are `olive` (buttons, headings, success), `olive-mid`, `ink`, `taupe`, `apricot` (labels, small accents, needs attention) and `plum` (errors, declined, destructive actions). The `bloom-*` colours are decoration only, never text on paper. Contrast is tested in `src/lib/colorContrast.test.ts`.
   - **Illustrations**: `src/assets/art-*.webp` sit on pure white; place them on paper with `mix-blend-multiply`.
   - **Invite envelope** (`/invite`): a light cream stage, ivory envelope with olive hairlines and an apricot wax seal. The blue toile is its lining only, so it stays hidden until the flap opens.
   - **Editorial Over Clichés**: Avoid generic decorative icons (e.g. heart icons in content sections). Favor editorial typography (Roman numerals, hairline dividers, italic serif quotes).
   - **Button Standardization**: Always prefer the shared `<Button>` component (`src/components/Button.tsx`) for primary and secondary actions. All buttons must conform to luxury stationery typography: tracked uppercase (`text-control font-medium uppercase tracking-[0.14em]`). Avoid authoring ad-hoc `<button>` elements with untracked sentence-case styling.
   - **Control Alignment**: Companion controls, icon buttons, and action buttons in the same container (e.g. navbar logout, hamburger, RSVP) must share identical height tokens (`size-11` / `min-h-11` = 44px on the 4px grid). On the admin page, a desktop with a mouse gets 36px controls (`h-9` / `size-9`) through the `admin-fine:` variant: use the constants in `src/components/admin/controlStyles.ts` (`controlHeightClass`, `iconControlClass`, `controlMinWidthClass`, `controlPadYClass`) instead of a bare `min-h-11` / `size-11`. Touch keeps 44px.

3. **Typography & Readability Standards**:
   - **Script**: Alex Brush (`font-script`) is for the greeting, the couple's names, "Will you join us?" and short section titles of about three words, with `leading-tight` to avoid clipping flourishes. Never use it for all capitals, guest names or long titles. The couple's names stay larger than section titles.
   - **Everything else on guest pages**: Alice (`font-display` / `font-serif`, also the page default) for event names, questions, labels, dates, guest names and body text. Alice has one weight and no italic, so `font-semibold` and `italic` do nothing there: show emphasis with size or colour.
   - **Buttons, admin and check-in**: DM Sans (`font-sans`). `:root[data-admin]` and `.admin-fonts` in `src/styles.css` switch the serif tokens to DM Sans; `.stationery-fonts` switches them back for guest-facing print.
   - **Changing a typeface**: edit the `--font-*` tokens in `src/styles.css` and the font links in `index.html` and `invite.html`.
   - **Body Text Standard**: All narrative body paragraphs, card details, FAQ answers, and Q&A text must be standardized to **16px (`text-base`)** with `leading-relaxed`.
   - **Text Contrast**: Maintain strong legibility against the paper backgrounds using deep charcoal (`text-ink/80` or `text-ink`) rather than light/muted taupe.

4. **Admin & Dashboard Stationery Suite**:
   - **Visual Language**: Administrative dashboards and management suites must match the wedding stationery aesthetic: DM Sans headings, double-hairline matting frames (`before:pointer-events-none before:absolute before:inset-2 before:border before:border-taupe/10`), micro-radii (`rounded-xs`), and subtle linen hover highlights.
   - **Editorial Ledger Tables**: Names are 16px semibold in full ink (`text-base font-semibold text-ink`); other cells are 14px (`text-table`). Column headers are 14px medium, sentence case, no tracking, darker than taupe (`text-table font-medium text-ink/80`). Numeric columns are right-aligned with `tabular-nums`. Keep hairline dividers and the pale dash for empty cells. Phone cards use 16px names, 14px sentence-case labels and 16px values. Tags are 14px sentence case and statuses carry a dot (colour is never the only cue). Use the shared pieces in `src/components/admin/sections/tableStyles.ts` and `inviteEditorParts.tsx` (`tableHeadClass`, `TableTag`, `SlotTag`, `StatusLabel`, `CardField`) instead of repeating class strings.
   - **Stationery Form Controls**: Inputs, selects, textareas, and modal cards use micro-radii (`rounded-xs`), hairline borders (`border-taupe/20`), and subtle linen matting (`bg-linen/30 border border-taupe/15`).

5. **Gallery & Media**:
   - Preview photos in the gallery sit in a cream mat (`border border-olive/15 bg-linen p-2`) and fill it with `object-cover`. Never add captions or tilt them.
   - Paired row items must have matching height classes across responsive breakpoints.
   - Button text should be "View gallery".

6. **Hero-Scoped Ambient Animations**:
   - Particle/canvas ambient animations (falling petals) are confined to the Hero section to keep reading sections legible.
   - One exception: the personal invite envelope (`/invite`) lets a few petals fall once as the card lifts, then stops (`BotanicalFallingLeaves` with `once`).
   - One more exception: the loader (`MonogramRing`), a fine line slowly drawing a ring around the couple's monogram. It is used on the `/invite` stage (where the ring becomes the wax seal), the full-page loader, beside "Loading your invite…" and in the gallery viewer while a photo loads. Keep loaders this quiet: nothing flies, bounces or spins.
   - Must respect `prefers-reduced-motion`: the ring stays still and complete, and the stage fades instead.

7. **Verification & Workflow**:
   - Always run `pnpm run check` (lint 0 warnings, build, unit tests) before completing work, and `pnpm run test:e2e` when UI flows changed.
   - Follow git, PR, screenshot, migration, and backlog conventions in [AGENTS.md](AGENTS.md) and [docs/agent-workflow.md](docs/agent-workflow.md).
