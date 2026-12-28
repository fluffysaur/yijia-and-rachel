# Yi Jia & Rachel Wedding Website - Developer & Agent Guidelines

Read the linked file before working in its area. Rules below are the always-on core.

## Hard rules

- **Never commit, push, or open/update a PR until the user explicitly says so.** Each needs its own approval, except within one skill invocation given `--express` (see [docs/agent-workflow.md](docs/agent-workflow.md) §A). Never commit to `main`, never force-push, never merge PRs.
- Quality gate before proposing a commit: `pnpm run check` (lint 0 warnings, build, test). Add `pnpm run test:e2e` when UI flows changed. Never use `--no-verify` or disable tests.
- **PR screenshots are mandatory for any UI change** (components, pages, layouts, styles, copy, icons, badges, modals, or user-visible flows). Capture demo-data before/after screenshots, push them to `chore/pr-screenshots`, and embed the table in the PR body per [docs/agent-workflow.md](docs/agent-workflow.md) §G before opening or updating the PR.
- Don't install or upgrade dependencies without asking. Never commit `.env*` or build artifacts.
- The repo is public: no real guest names, phone numbers, emails, invite passwords, or live DB records in code, issues, PRs, or screenshots.
- GitGuardian scans every PR and flags a literal string with symbols (`#`, `%`, `&`) on the same line as a word like password, secret, token or key, even in tests. Keep such fixtures on lines without those words: name helpers and constants neutrally (`parseInviteLinkHash`, `hashFixture`) and prefer word-like demo values (`daniel-tan-maple`).

Full git, PR, migration, screenshot, and backlog rules: [docs/agent-workflow.md](docs/agent-workflow.md).

## Agent skills

Workflow skills (`pickup-issue`, `raise-issue`, `explore-ui`, `app-audit`) come from `@fluffysaur/agent-dna` ([agent-dna](https://github.com/fluffysaur/agent-dna)), installed automatically via `pnpm install` (`prepare` -> `agent-dna --auto`). If neither `~/.agent-dna` nor `.agent-dna` exists yet in a fresh session, run `pnpm install` before invoking workflow skills. They take this repo's rules from this file and [docs/agent-workflow.md](docs/agent-workflow.md), so repo-specific behaviour belongs here, not in the skills.

## Design System & UI (summary)

Full design invariants are in [GEMINI.md](GEMINI.md). Read it before touching UI, styles, or copy.

- **4px design grid:** all Tailwind spacing, sizing, and typography tokens must align to multiples of 4px (0, 1, 2px permitted for fine borders). One exception: the `text-table` token (14px) for admin tables and cards only; build those from the shared pieces in `src/components/admin/sections/tableStyles.ts`. Verify via `pnpm exec vitest run src/lib/designGrid.test.ts`.
- **Stationery geometry:** micro-radii (`rounded-xs` / `rounded-none`), fine hairlines (`border-taupe/15` to `border-taupe/20`), subtle double-hairline matting frames. Avoid `rounded-lg`/`rounded-xl`/`rounded-2xl`.
- **Shared `<Button>`:** always use `src/components/Button.tsx` with tracked uppercase styling (`text-control font-medium uppercase tracking-[0.14em]`). Match companion control heights (`size-11` / `min-h-11`, 44px). Admin controls use the constants in `src/components/admin/controlStyles.ts`, which drop to 36px on a desktop with a mouse (`admin-fine:`); touch keeps 44px.
- **Typography & contrast:** Alice (`font-display`) for guest headings and body text, Alex Brush (`font-script`) for the couple's names and short titles only, DM Sans (`font-sans`) for buttons, admin and check-in. `text-base leading-relaxed` body text, charcoal (`text-ink` / `text-ink/80`) over the paper colours. Olive for actions, apricot for labels, plum for errors.
- **Hero-scoped ambient animations:** keep particle/canvas effects inside Hero only (exceptions: a single petal fall on the `/invite` envelope, and the small winged-letter loader) and respect `prefers-reduced-motion`.

## Formatting & Code Style

- **Indentation**: 4 spaces (`tabWidth: 4`, `useTabs: false`).
- **Quotes**: Double quotes (`" "`) for TS/TSX imports, strings, and JSX attributes.
- **Semicolons**: Always included (`semi: true`).
- **Trailing Commas**: Multi-line trailing commas (`trailingComma: "all"`).
- Configured via `.prettierrc`, `.editorconfig`, `.markdownlint.json`, and `.vscode/settings.json`.

## React & Fast Refresh Hygiene

- **Component File Isolation**: In component files (`.tsx`), avoid exporting non-component helper functions unless annotated with `// eslint-disable-next-line react-refresh/only-export-components`, or extract them to dedicated files in `src/lib/`.
- **Zero ESLint Warnings Invariant**: Every code modification must keep `pnpm run lint` at 0 errors and 0 warnings.
- **Strict Rules of Hooks Invariant (`react-hooks/rules-of-hooks`)**:
    - **Never** declare hooks (`useState`, `useMemo`, `useEffect`, `useCallback`, `useRef`, or custom hooks) below or after any conditional early return statement.
    - Group all hooks unconditionally at the top of the component body before any branching or early returns.
- **Test Consumer Purity**: In mock test consumers, record context/props in `useEffect`, never mutating external test variables during render.

## Supabase MCP

Project `fsdpkbturqoyvrfkkvyi` is wired up as a **read-only** hosted MCP server for every agent: `.mcp.json` (Claude Code), `.vscode/mcp.json` (Copilot/VS Code), `.cursor/mcp.json` (Cursor), `.gemini/settings.json` (Gemini CLI). Antigravity reads only a user-level config (`~/.gemini/antigravity/mcp_config.json`, key `serverUrl`, same URL). Auth is browser OAuth on first use; no secrets are stored. Use it to inspect schema, logs and advisors. Schema changes still go through `supabase/migrations/`. Never read or paste real guest data into code, issues, or PRs.

## Subagents & model tiering

Use the cheapest model that can do the job; set `model` explicitly and never default to inheriting the parent's tier. A fork inherits the parent model, so prefer a typed agent.

- **Claude Code:** Haiku for searches, greps, and running checks. Sonnet for implementation with a clear spec. Opus only for planning, hard debugging, and final review.
- **Antigravity (Gemini):** `flash_lite` for trivial lookups. `flash` is the default workhorse. `pro`/`inherit` only for planning or heavily complex tasks, never routine implementation, testing, or research.
- Don't split small tasks across subagents; each one re-reads context.
