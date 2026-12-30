# Repo Standards

A shared baseline for Miles's own repositories (homelab-docs, trade-trace,
veta-trading-platform, and others going forward). Framework-specific
detail belongs in each repo's own `CLAUDE.md`/`AGENTS.md` — this file is
the stack-agnostic contract every repo should meet, regardless of
whether it's Astro, React/Vite, a Deno script collection, or something
else.

Individual repos may already exceed this (e.g. trade-trace's
`VETA_STANDARDS.md` documents a more detailed React/Vite-specific
implementation of the same principles) — this doc is the floor, not a
replacement for repo-specific detail.

## 1. Testing: full coverage where it makes sense

"Full coverage" does not mean 100% line coverage everywhere, or testing
things that can't meaningfully be tested in CI. It means:

- **Pure logic gets unit tests.** Parsing, data transforms, status
  computation, anything with inputs/outputs and no external
  dependency — e.g. `computeUptime()`/`lastOnline()` in
  `homelab-docs/src/pages/api/status.ts`, or `flatten()` in
  `network-topology.ts`. Target ~80%+ coverage on this class of code,
  matching the existing target in `VETA_STANDARDS.md`.
- **Components with real logic get component tests.** Not "does this
  div render" — Vitest/Testing-Library or equivalent for things with
  actual branching, state, or user interaction.
- **Build/render gets a smoke test**, minimum: does the project build,
  does the app boot, do the main routes/pages return 200 with no
  console errors. `homelab-docs/.github/workflows/build-check.yml`
  already does the build half of this.
- **Live infrastructure is not unit-tested.** Pi-hole, Caddy, step-ca,
  Proxmox, physical hosts — these get documentation (service docs,
  incident logs, the `backups/` convention already used in
  homelab-docs), not CI assertions. Don't try to mock a homelab.
  Where it's valuable, a _manual_ smoke-test script (like
  `zoo-stability-smoke-test.sh`) is the right tool, run by hand or on
  a schedule against real hardware — not part of `npm test`.
- **No coverage theater.** A test that always passes regardless of the
  code under test is worse than no test — it's actively reviewed and
  removed on sight, same standard as a code review would apply to
  any other repo.

## 2. CI: minimum bar per repo

Every repo gets, at minimum:

1. **Build check** — the project builds cleanly on push/PR to main.
2. **Lint** — whatever linter the stack uses (Biome, ESLint, etc.),
   recommended rules enabled at minimum.
3. **Typecheck**, if the language has one (TypeScript `strict: true`).
4. **Unit tests**, once any exist for the repo (see §1) — CI should
   fail the build on a failing test, not just report it.
5. **Secret scanning** (gitleaks or equivalent) — cheap, high value,
   add to every repo regardless of size.

Beyond that (CodeQL, E2E/Playwright, release-please, Pages
deploy) — add per-repo as the repo's risk profile and size justify it.
trade-trace's five-workflow setup is a good reference for a
higher-stakes repo; a scratch/docs repo like homelab-docs doesn't need
all five on day one.

## 3. Issues: GitHub is the system of record for problems

Anything that's a defect, a gap, or a "this should be fixed" — not a
vague idea or open design question — gets filed as a GitHub issue on
the relevant repo, not just left in chat, a memory file, or a TODO
comment buried in code.

- **File the issue as soon as the problem is identified**, even if the
  fix isn't happening in the same session. A memory file
  (`homelab_docs_todo.md` etc.) can track _planning_ context and
  cross-session handoff notes, but the issue itself is the durable,
  shareable, closeable record — memory is not a substitute for it.
- **Use labels** consistently: at minimum `bug` / `enhancement` /
  `chore`, plus a `homelab` label on infra-only repos to distinguish
  "the docs site has a bug" from "a physical host needs attention."
- **Link commits/PRs to issues** (`Fixes #12`, `Closes #12`) so closure
  is automatic and traceable.
- **A memory TODO item that names a concrete actionable problem should
  become a GitHub issue**, with the memory entry updated to point at
  the issue number rather than duplicating the description.

## 4. Commits: Conventional Commits

Same format across all repos, matching what's already established in
trade-trace:

```
<type>(<scope>): <subject>

<body>

<footer>
```

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`,
`chore`.

## 5. Backups for anything with a config that can't be `git clone`'d back

Established in homelab-docs this session (`backups/opnsense/`,
`backups/pihole/`, `backups/caddy-home/`, `backups/step-ca/`) — any
repo that documents/manages real infrastructure should have a
`scripts/backup-<service>-config.sh` + `backups/<service>/` pair for
every service whose config lives outside git (router, DNS, CA,
reverse proxy, etc.). Timestamped snapshots plus a `-latest` pointer,
committed raw into the private repo (small, low-value secrets like
hashed passwords are acceptable per-repo judgment call — document the
reasoning once, as `opnsense.md` does, rather than re-litigating it
per file).

## 6. Documentation

- `README.md`: overview, status, quick start.
- `CLAUDE.md` (or `AGENTS.md`): the thing this file complements —
  repo-specific conventions, stack, and any deviation from this
  standards doc (with a one-line reason).
- For infra-documentation repos specifically (homelab-docs): a service
  doc per component, following the existing pattern (`Where it runs`,
  `How it was built`, `Known issues`, `Incident log`) — this is
  already working well, keep it.

## Rollout status

| Repo                  | Status                                                                                                                                                    |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| trade-trace           | Ahead of this baseline — see `VETA_STANDARDS.md` for its fuller React/Vite-specific implementation                                                        |
| homelab-docs          | Baseline applied 2026-09-23 — see its own `CLAUDE.md`/issues for current state                                                                            |
| veta-trading-platform | Reviewed 2026-12-13 — CI exceeds baseline; open gaps: CLAUDE.md (#1388), gitleaks (#1389), raw fetch in components (#1386), news source CRUD auth (#1385) |

Adopting this in a new repo: copy this file in, add a repo-specific
`## Deviations` section at the bottom naming anything that doesn't
apply and why, and open the first-pass CI/testing/issues work as
tracked GitHub issues rather than doing it silently.

## Deviations

- There is no hosted copy yet. The repository is private and nothing is published until Miles says so.
- `src/view/` is checked by browser tests and by looking at screenshots, not by unit test coverage.
