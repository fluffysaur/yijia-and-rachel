# Yi Jia & Rachel - Git & Workflow

Loaded on demand from [AGENTS.md](../AGENTS.md) and [GEMINI.md](../GEMINI.md). Read before committing, branching, opening PRs, adding migrations, taking screenshots, or filing issues.

## Git & Workflow

### A. Approval Gates

- Editing files and running local checks is free. **Never commit, push, or open/update a PR until the user explicitly says so.**
- Each commit, push, and PR needs its own approval. Approval for one does not carry over to the next.
- History-altering or destructive git commands (`stash`, `reset`, `rebase`, `clean`, branch/worktree deletion) also need explicit approval.

#### `--express` (standing approval for one invocation)

Passing the literal `--express` flag to a skill (e.g. `pickup-issue --express`, `raise-issue --express`), or starting a message with "express", is the user's explicit approval for the steps that skill names. It removes the "may I?" prompts only.

- **Scope:** that one invocation (one issue, one branch). Later commits or pushes (e.g. after review comments) ask again unless `--express` is passed again.
- **Still enforced:** the quality gate (C), the branching rules (B: no `main`, no force-push, never merge, no `--no-verify`), the public-repo privacy audit, approval for destructive git commands, and the `needs-db` confirmation. Any failure stops the run and is reported.
- **Audit trail:** end with the PR/issue URL, a checks summary, and a list of what was done unprompted (commit message, branch pushed, screenshots).
- **Pickup:** the issue is confirmed once (naming an issue number counts as confirmation); the run then branches, implements, runs `pnpm run check`, commits, pushes, pushes PR screenshots to `chore/pr-screenshots` if UI changed, and opens the PR. It stops at the open PR.
- **Raise:** skips the "create this issue?" gate. The draft is still printed, the duplicate check and privacy audit still run, and a duplicate match stops and asks.

### B. Branching

- **Never commit or push directly to `main`.** Never force-push.
- Work on a branch cut from an up-to-date `main`, named `feat/<slug>`, `fix/<slug>`, `refactor/<slug>`, `docs/<slug>`, or `chore/<slug>`.
- Changes reach `main` only through a pull request. Agents never merge PRs.
- Do not create `subagent-*` branches. Remove any worktree you create once finished.

### C. Quality Gate (before proposing a commit or PR)

- `pnpm run lint` (0 errors, 0 warnings), `pnpm run build`, and `pnpm test` must pass (via `pnpm run check`). Run `pnpm run test:e2e` when UI flows changed.
- Unit tests named `.test.ts` run in plain Node; `.test.tsx` files get jsdom. A `.ts` test that needs browser features starts with `// @vitest-environment jsdom`.
- e2e tests run in Chromium and Mobile Safari. Tag desktop-only admin tests `@chromium-only`; never tag guest, phone or send-invite flows.
- If any UI changed (components, pages, layouts, styles, copy, icons, badges, modals, or user-visible flows), capture before/after screenshots on demo data per §G before proposing or opening a PR.
- Report failures as they are. Never use `--no-verify`, skip hooks, or delete/disable tests to get green.

### D. Commits & Pull Requests

- Conventional commits: `feat(rsvp): ...`, `fix(admin): ...`, `refactor: ...`, `chore(ci): ...`. Keep commits small and focused.
- PR descriptions state what changed, why, how it was verified, and include a `## Screenshots` before/after table whenever UI changed (per §G). If no UI changed, state `Screenshots: N/A — no UI changes` (or note why browser capture was blocked in the environment).

### E. Repo Hygiene

- Never commit secrets or `.env*` files (only `.env.example` is tracked), or build artifacts (`dist/`, `playwright-report/`, `test-results/`, `*.tsbuildinfo`).
- Do not install or upgrade dependencies without asking.
- Upgrading `@playwright/test` also means updating the e2e job's `mcr.microsoft.com/playwright:v<version>-noble` image tag in `.github/workflows/ci.yml` to the same version.
- Do not mix unrelated refactors or reformatting into a feature branch; keep diffs minimal without re-wrapping untouched code.
- Ask before destructive actions: deleting files, dropping data, resetting the DB.

### F. Supabase Migrations

- Keep migration filenames monotonic and descriptive in `supabase/migrations/` (use a full timestamp `YYYYMMDDHHMMSS_name.sql` for new migrations).
- Edit a migration in place only while it is unapplied and unpushed. Once applied, add a new migration instead.
- Do not squash migrations without asking.

### G. PR Screenshots

This repo is **public**, so everything in a screenshot is public too.

- **When required (mandatory):** Every PR that changes any UI — `src/components/`, `src/pages/`, `src/styles.css`, layout, spacing, styles, copy, icons, badges, modals, or user-visible flows — must attach before/after screenshots before the PR is opened (or updated). Never silently omit them. If the environment genuinely cannot run a browser, explicitly state the blocker in `## Screenshots` and treat screenshot verification as unverified.
- **Demo data only.** Capture from the e2e dev server, which forces mock mode (`playwright.config.ts` sets empty Supabase env vars and dev passwords). Never capture from the live DB.
- **Nothing personal in the PR.** No real guest names, phone numbers, emails, or real invite passwords in images or in the PR body.
- **Sizes:**
    - 390×844 (mobile) and 1280×800 (desktop), in the site's light stationery theme.
- **Before and after:**
    - Capture "before" on the base branch (`main`) and "after" on the PR branch (use a temporary worktree on `main` if you are already on the PR branch).
- **Hosting:**
    - Screenshots live on the orphan branch `chore/pr-screenshots`. It is never merged and never deleted.
    - Use a separate worktree: `git worktree add --orphan -b chore/pr-screenshots ../yr-shots` the first time, or `git worktree add ../yr-shots chore/pr-screenshots` after that.
    - Put the images in a folder named after the PR branch, with `/` replaced by `-`, e.g. `fix-rsvp-modal/after-390-rsvp.png`. Commit, push, then remove the worktree.
    - Embed them in the PR body with `https://github.com/fluffysaur/yijia-and-rachel/blob/chore/pr-screenshots/<folder>/<file>.png?raw=true`, in a before/after table. The repo is private, so `raw.githubusercontent.com` links return 404; use this form (it renders for signed-in collaborators). If the repo becomes public again, either form works.
    - Verify the images are pushed to `origin/chore/pr-screenshots` and filenames match the PR body links before creating the PR.
- **Not test baselines.** Screenshots are never committed to feature branches or used as visual-regression baselines.

### H. Backlog (GitHub Issues)

Known, unscheduled fixes and improvements are GitHub issues labelled `backlog`. Each also carries one priority label:

- **`P0`:** RSVP/guest data or check-in state is wrong.
- **`P1`:** something is broken or blocks a flow.
- **`P2`:** friction or polish.
- **`P3`:** ideas.

Add `bug` or `enhancement` to every backlog issue. Add `needs-db` when the fix needs SQL the user runs on the live DB.

- **Adding:** If you find a bug or improvement outside your task's scope, open an issue rather than fixing it in the same PR. Use `gh issue create --label backlog --label P<n> --label bug|enhancement`. The body has these lines:
    - **Story:** As a <who>, I want <what>, so that <why>.
    - **Where:** file:line
    - **Done when:** acceptance criteria
    - **Refs:** plan, audit ID, or PR
    - **DB change:** none, or the SQL the user must run

    The repo is public, so never include real guest names, contact details, passwords, or other private data.

- **Clearing:** The PR that fixes an issue says `Closes #<n>` in its body.
- **Picking up:** Run `gh issue list --label backlog --label P0`, then P1 and so on, and take the highest unblocked issue. Issues labelled `needs-db` wait until the user confirms the SQL has run.

### I. Releases & Versioning

Releases are automated via **Release Please** (`.github/workflows/release-please.yml`, `release-please-config.json`, `.release-please-manifest.json`):

- **Scheme:** SemVer on `0.x.y` while pre-1.0 (`bump-minor-pre-major: true`).
    - `feat:` bumps minor (`0.1.0` → `0.2.0`).
    - `fix:` / `perf:` bumps patch (`0.1.0` → `0.1.1`).
    - Breaking changes stay pre-`1.0` until explicitly promoted.
- **Flow:** Every merge to `main` auto-deploys to Vercel and updates a single open Release PR (`chore(main): release X.Y.Z`) that bumps `package.json` and `CHANGELOG.md`. Merging that Release PR creates the `vX.Y.Z` git tag and GitHub Release.
- **Before merging a Release PR:** CI skips e2e on `main` and on Release PRs, so run it once on the merged code with `gh workflow run ci.yml --ref main` (or Actions → CI → Run workflow) and wait for it to pass.
- **Promoting to `1.0.0`:** Include a commit footer `Release-As: 1.0.0` when ready.
- **GitHub repo setting:** Requires `Settings → Actions → General → Workflow permissions → Allow GitHub Actions to create and approve pull requests`.
