# StudyVis — Claude Code working agreement

Auto-loaded by Claude Code at the start of every session in this repo. It summarizes how to work here and points to the canonical docs. Read the relevant ones in full at the start of any non-trivial session — they are the source of truth, not training data.

StudyVis is **shipped and feature-complete** on macOS Apple Silicon and Windows x86_64: a peer-to-peer desktop study app for friends (body-doubling video + optional on-device AI focus detection). The next release candidate adds Linux x86_64 AppImage support, with CachyOS KDE Wayland as its mandatory physical sign-off desktop. The current line is **v1.x** (see `CHANGELOG.md`). Work is now **maintenance and new features**, not a from-scratch build. There are real installed builds and no public users. As of **v1.5.0** the app self-updates in-app (tauri-plugin-updater, tag X6): background download + signature-verified restart, defaults ON — only the *first* install is manual. macOS and Windows remain unsigned for commercial OS code-signing purposes, so friends still clear the Gatekeeper/SmartScreen warning on that first install; the Linux candidate uses the same updater minisign chain and requires a writable AppImage for in-place update.

## Canonical documents

The source of truth for their concern. Read the ones a task touches; don't work from memory of them.

1. **`PLAN.md`** — vision, scope, version boundaries (V0→V3), what running the app means, non-goals, known limitations.
2. **`ARCHITECTURE.md`** — tech stack + versions, identity model, P2P discovery, AI pipeline, file layout, threat model, state diagrams.
3. **`DESIGN-SYSTEM.md`** — design direction, tokens, component inventory, theme variants, the six consistency rules, ASCII wireframes, copy/voice.

Supporting references:

- **`CHANGELOG.md`** — release history by version era (V1 / V2 / V3). Keep it current when you ship a release.
- **`ISSUES.md`** — the audit ledger (Sev1–Sev4), one `###` section per finding. **`I9` (Pomodoro broadcaster takeover) and `I18` (sidecar model-path sandbox) are accepted deviations** under the friends-only threat model — do not "fix" them without an explicit request. Its **Archive** section decodes the retired `IMPROVEMENTS.md` item IDs; that backlog and `BUILD-PROMPTS.md` (the historical V0→V3 build plan) were deleted once nothing in them was open — git history holds both.
- **`README.md`** / **`INSTALL.md`** — user-facing entry point (plus a Developing section) and install walkthrough.

If a request conflicts with PLAN / ARCHITECTURE / DESIGN-SYSTEM, surface the conflict; don't silently deviate.

### Comment shorthand used throughout the code

Inline comments cite compact tags instead of restating history. Decode them as:

- **`V1-P4` / `V2-P7` / `V3-P3`** — build phases from the original V0→V3 build plan (provenance only; the referenced behavior is described where the tag appears).
- **`I9`, `I16`, …** — entries in the `ISSUES.md` audit ledger.
- **`F6`, `U4`, `S2`, `A2`, `D1`, `R7`, `X4`, `N5`, …** — items from the retired improvement backlog, letter = section (F friend-finding/connection, U UI/UX/a11y, S session robustness, A AI quality, D data/identity/recovery, R stats/report, X release/distribution, N new features/lifecycle). Titles are indexed in `ISSUES.md` § Archive.
- **`PR-27`** — a finding from that pull request's review, addressed in code.

The tag is a pointer to the fuller story; the comment beside it should already carry what you need to edit safely. When you fix something traceable to one of these, keep the tag convention.

## Working agreement

- **Reasoning budget is unlimited.** Think deeply when the task warrants it. There is no token concern.
- **Subagents are encouraged.** Use `Explore` for orientation and "where is X?" lookups, `Plan` for architectural trade-offs, `general-purpose` for parallel research.
- **Advisor is encouraged.** Call `advisor()` before committing to any non-obvious approach and once before declaring a task done. The advisor sees full conversation context.
- **Context7 over web search** for any library / API / framework documentation. Always verify the current state of an external library before depending on its API; do not rely on training-data memory.
- **Verify, don't assume.** When a fact about an external library, model, version, CLI flag, or platform behavior is load-bearing, look it up.

## Desktop testing capability

A user-scoped MCP server (`windows-mcp`, registered in `~/.claude.json`) exposes desktop control on the user's Windows host. When Claude Code runs on that machine, tools matching `mcp__windows-mcp__*` — mouse, keyboard, screenshots, window enumeration — load at session start. Use them when a task benefits from observing the live app: verifying a visual change, walking a flow, catching a UI/UX regression. Don't ask the user to screenshot manually when you can capture it yourself. Declare in the PR's manual-test section what was machine-walked vs. user-walked.

- **Confirm before destructive on-screen actions** — closing apps with unsaved work, file deletion via Explorer, anything inside a signed-in browser session. The blast radius is "anything the user could do at the keyboard."
- **Platform note.** Windows-MCP is Windows-only. macOS / Linux developer machines need an analogous setup; if it's missing on the current host, fall back to user-driven screenshots and say so in the summary.

## House rules (apply to all code in this repo)

- **Single source of truth for design tokens.** Every color, spacing, font, radius, shadow, motion, and z-index value comes from `src/design/tokens.ts`. No raw hex, no arbitrary `px`, no inline `cubic-bezier` outside `tokens.ts`. Enforced by `scripts/check-tokens.ts` in pre-commit.
- **Single source of truth for user-facing strings.** Toast and notification copy lives in `src/strings.ts`, guarded by `scripts/check-strings.ts`. JSX text and `aria-label` literals are not yet exhaustively guarded — keep them in voice (see `DESIGN-SYSTEM.md` §14) and prefer `strings.ts`.
- **Component layering wall.** `src/components/ui/` is the only place Radix / shadcn primitives may be imported. `src/components/` composes from `ui/`, `src/design/`, and shared utils. Reverse imports are an ESLint error.
- **Accessibility is a gate, not a nicety.** WCAG AA on every text/background pairing in both themes (`scripts/check-contrast.ts`); axe-core over every Storybook story (`npm run check-a11y`); no information by color alone; reduced-motion is a global kill switch. New motion sites are gated by default.
- **Compatibility surfaces are real now.** Local data persists across automatic and manual updates: SQLite schema migrations must be **forward-only and tested** (see `src-tauri/src/db/migrations/`), and peer **wire formats** + **identity derivation** are cross-version contracts — coordinate changes, don't break a friend's stored data or strand a peer on an older build. We still don't need web-scale compat shims for things never released.
- **The Linux runtime is a product-owned supply-chain surface.** Official distro WebKitGTK builds in the maintained path compile the `ENABLE_WEB_RTC` peer-connection binding out while retaining `navigator.mediaDevices`; do not “fix” Linux by linking the AppImage back to the host copy. Keep `scripts/linux-webkit-runtime.env`, `scripts/build-linux-webkit-runtime.sh`, `scripts/patches/webkitgtk-2.54.2-appimage-sandbox.patch`, its AppImage-relative WebKit-process/injected-bundle/sandbox-helper layout, the vendored wry constructor delta, `BUILD-MANIFEST.txt`, the 64-file readable/hash-addressed WebKit license inventory, the generated librice transitive notice pair, deterministic corresponding-source archive + checksum, and AppImage checks coherent. Keep the separate source-built AppImage type-2 runtime revision 3 tuple and its system-source evidence coherent too: exact type2/musl/zlib/decompression-only-zstd/libfuse/squashfuse/Meson sources and licenses, Noble compiler/linker/CRT provenance, build metadata, link map, and link-input hashes. It must remain an `x86_64-linux-musl` static PIE with no interpreter or dynamic dependencies, using musl mallocng and no mimalloc. A runtime bump means new verified hashes, license/source review, rebuilt source provision, packaged validation, and the PLAN §8 exact-AppImage physical matrix. The Linux leg remains on Ubuntu 24.04 with a glibc 2.39 floor. Its private runtime now builds matched GStreamer 1.28.8 core/base/good/bad plus libnice 0.1.24 libraries and curated plugins before librice/WebKit: Noble's 1.24.2 accepts WebKit's configure checks but has incompatible transceiver, incoming-track and SDP behavior (#312), and the former 1.26 runtime is outside the maintained security branch. Keep those five source hashes, the pinned Meson source, license inventory, source-built scanner/PTP helpers, and source archives coherent. Only the PipeWire plugin remains distro-provided. The portal patch requests the legacy linear BGRA format understood by Noble's PipeWire 1.0.5 plugin. The output wrapper leaves Wayland's client library to the host EGL driver; it preserves the verified AppRun and output-tool binaries. Pre-merge and preview compiles use a hash-pinned `sccache`; never add a compiler cache — or any other restored build state — to the tagged release leg, which must reconstruct the runtime from its verified tuple. Those two compiling legs are `ci.yml`'s `Linux AppImage startup smoke` and `deploy.yml`'s Linux installer, and they share one cache entry per family (see the CI section's **Linux build caching**); bumping the tuple here edits `scripts/linux-webkit-runtime.env` or `scripts/patches/*.patch`, which is the *first* hash of both WebKit cache keys, so both legs correctly recompile once — widening `restore-keys` across that first hash to avoid the wait is precisely what the manifest-boundary split exists to forbid, because it would reuse a runtime built from a different tuple. The mutable Noble baseline is not bit-reproducible, the evidence is not legal sign-off, and distro security updates do not service the bundle.
- **Third-party notices are generated release inputs.** Keep `package-lock.json`, `Cargo.lock`, `scripts/third-party-notices-overrides.json`, `THIRD-PARTY-NOTICES.{txt,json}`, their `src-tauri/resources/` copies, and the base Tauri resource list coherent. Run `npm run generate-notices` only after reviewing dependency/license deltas, then `npm run check-notices`; do not hand-edit generated outputs or treat `cargo-deny`'s compatibility allowlist as notice/source delivery. The Linux WebKit builder separately runs `scripts/generate-librice-third-party-notices.mjs` against librice's own locked `rice-proto`/`rice-io` `capi` closure and packages its text/JSON pair. The explicit Wry/llama/font/victory-vendor and librice missing-file exceptions are version/hash bound, and the outputs are review evidence—not legal sign-off.
- **No telemetry, ever.** Local-only. Never instruct the user to paste a model file or BIP39 mnemonic into a chat with any AI service.
- **No new documentation files unless asked.** Updating a canonical doc, `CHANGELOG.md`, or `ISSUES.md` when justified is fine. Sprawling extra `.md` files are not. Prefer concise commits and PR descriptions.
- **No comments unless the *why* is non-obvious.** Identifiers carry the meaning; code reads top-to-bottom.
- **Scope discipline.** Don't refactor adjacent code while implementing a feature. Don't add abstractions for hypothetical future needs. A bug fix is a bug fix; a feature is a feature.
- **One focused change per commit.** Conventional-commit subject (`feat:`, `fix:`, `chore:`, `docs:`, `ci:`); PRs squash-merge.

## Quality gates (run before committing / opening a PR)

```
npm run build          # tsc -b && vite build (TypeScript strict must pass)
npm run lint           # eslint (includes the layering-wall rule)
npm run test           # vitest (node-env; see the test-harness note below)
npm run check-tokens   # design-token guard
npm run check-strings  # strings-module guard
npm run check-migrations # forward-only SQLite migrations (hash manifest + registration)
npm run check-stories  # no new uncovered components; frozen baseline may only shrink
npm run check-notices  # locked Cargo/npm/llama notices + exact bundle-resource copies
npm run check-contrast # WCAG AA over both themes
npm run check-a11y     # axe-core over Storybook (needs `npm run build-storybook` first)
cargo test && cargo fmt --check && cargo clippy   # in src-tauri/, for Rust changes
cargo deny check       # in src-tauri/, supply chain (advisories/licenses/bans/sources)
```

Pre-commit (husky) enforces a subset automatically — `lint`, `check-tokens`, `check-strings`, `check-migrations`, `check-stories`, `format:check` (prettier repo-wide), `tsc --noEmit` (tsconfig.app.json), and the `cargo fmt --check` gate. The rest above (`build`, `test`, `check-contrast`, `check-a11y`, `cargo test`/`clippy`, `cargo deny`) are **not** in the hook — run them yourself before opening a PR. Before committing multi-file or subagent work, run `npm run format` (prettier --write .) so the whole tree is clean — `format:check` rejects files you didn't touch.

### What CI adds on top (pull requests)

Everything above runs in `.github/workflows/ci.yml`, plus checks that only make sense with a repository around them. Pull-request checks, title validation, and CodeQL run for every base branch so stacked PRs receive the same coverage; push-triggered runs remain limited to `main`. Installer previews are requested manually for the branch or tag to test. Branch protection requires two checks: **`All pre-merge checks`** (the aggregator in `ci.yml`) and **`PR title`**. They are the only things a merge waits for — `Deployed` (`deploy.yml`) runs only when an installer preview is requested and remains an indicator, never a requirement. Adding a job to `ci.yml` means adding it to the aggregator's `needs:` list too — the part you never have to touch again is the branch-protection rule, not the list. **`Linux AppImage startup smoke` is the one deliberate exception:** it compiles WebKitGTK from source, so it is excluded from the aggregator and reports its own advisory check rather than making every merge wait behind it. It still runs on every PR — read it, and do not merge Linux changes while it is red — and the release path is unaffected, since `release.yml` builds and smokes the exact AppImage before a draft can be published and PLAN §8's physical matrix remains the standard for full Linux sign-off. `PR title` is a separate workflow because it must listen for the `edited` activity type; putting that on `ci.yml` re-ran the whole suite against an unchanged commit and left a cancelled aggregator beside a successful one on the same SHA, which blocks the merge.

- **Browser lab** — the required `Browser lab` job runs the nine smoke scenarios against the production frontend with real browser media and local signaling, explicitly selecting the lockfile's downloaded Chromium. Unexpected page exceptions, unhandled native commands, external egress, nonzero exits and deadlines fail closed. Every scenario retains its detailed verdict and raw logs; owned browser process groups are stopped on cancellation or timeout. The three transport-fault scenarios run separately in `runtime-canaries.yml`.
- **Rendered accessibility** — every Storybook story runs explicitly in dark and light at the supported 1024×640 minimum. The runner verifies the resolved theme and a completed zero-violation axe report; Dialog and Sheet play tests open the portal, check keyboard containment/Escape/focus restoration, and leave it open for axe.
- **CI contracts and scripts** — `scripts/check-ci-contracts.py` (PyYAML 6.0.3) checks aggregator exhaustiveness with the explicit advisory Linux exception, shared native cache identities/paths/fallbacks, cold tagged builds, pinned source/patch coherence, and the registered IPC commands plus each window's deliberate capability grants. Mutation fixtures exercise failed contracts. Standalone Bash/Python/JavaScript/PowerShell tools receive correctness checks in addition to actionlint's inline workflow checks.
- **Workflow lint** — `actionlint` (+ shellcheck over inline `run:` blocks) and `zizmor`. `.github/zizmor.yml` encodes the pinning policy: GitHub-owned actions may float on a major tag, every third-party action must be hash-pinned. That is now enforced, not just documented.
- **Supply chain** — `dependency-review` fails on vulnerabilities *this PR adds* (the pre-existing backlog stays out of the way); `cargo-deny` runs advisories/licenses/bans/sources against `src-tauri/deny.toml`; the third-party-notice job fetches the three locked Cargo target caches and then regenerates the Cargo/npm/llama inventory offline; `npm audit` is advisory-only into the job summary, because it is red today (`ISSUES.md` I19).
- **Linux packaged runtime/startup** — Ubuntu 24.04, Rust 1.97.1, and
  `cargo-c` 0.10.24 build the hash-pinned WebKitGTK 2.54.2 + librice 0.4.3
  runtime with matched GStreamer 1.28.8, libnice 0.1.24, and the x86_64 AppImage. CI validates the exact artifact's native
  libraries/subprocesses, sandbox + build-manifest/license inventory, ELF links,
  packaged-only GStreamer WebRTC/SCTP elements, codec/SRTP/GL pipelines, source-build identities, llama runtime, and a gnome-keyring Secret
  Service round-trip, then launches it under Xvfb and requires the first
  document's `runtime.webrtc ready` data-channel-offer record. The job is
  advisory on pull requests (excluded from the aggregator, since a merge should
  not wait an hour behind a WebKitGTK compile) and its steps are ordered so the
  cheap ones fail before that compile; `release.yml` repeats the whole thing
  against the exact shipped AppImage. This catches a
  missing or inert packaged backend. CI also builds the complete Linux
  system-source bundle from its exact AppImage after startup, so missing Ubuntu
  source versions fail the pre-tag gate. A separate finite native WebKit probe bundles the installed patched peer core, forces simultaneous camera/microphone offers, and requires decoded video and remote microphone PCM after rollback. It also retains serialized camera/screen/audio renegotiation and stop/restart checks. These checks do not
  exercise a physical CachyOS KDE portal/media device, prove in-app identity
  custody, mount through FUSE, or apply an update.
- **Linux build caching** — **two** jobs compile WebKitGTK: `ci.yml`'s `Linux
  AppImage startup smoke` and `deploy.yml`'s Linux installer leg. Both install
  to `${RUNNER_TEMP}/studyvis-webkit-runtime`, and the `studyvis-webkitgtk-`,
  `studyvis-cargo-c-`, and `studyvis-sccache-webkit-` keys are **byte-identical
  across the two files on purpose** — one entry per family serves both jobs.
  Edit such a key in both workflows or in neither, and move a restore key and
  its save key together; a save key that drifts from its own restore key writes
  the entry where nothing looks for it. The `CI and native boundary contracts` job now checks this, including
  restore/save paths and the manifest-boundary fallbacks. For a quick local view: `grep -n 'studyvis-webkitgtk-\|studyvis-cargo-c-' .github/workflows/{ci,deploy}.yml`.
  `studyvis-linuxdeploy-` is the deliberate exception — `ci.yml` carries a `-ci`
  infix because the two jobs stage into different absolute paths and an archive
  of one cannot be unpacked over the other. **Key on what the validator keys
  on.** The WebKit key splits at the manifest boundary: first hash
  `linux-webkit-runtime.env` + `patches/*.patch` (what `expected_manifest` is
  derived from), second hash `build-linux-webkit-runtime.sh` +
  `generate-librice-third-party-notices.mjs` (which move the key but not the
  manifest), and `restore-keys` falls back across the second only — safe because
  `runtime_is_complete` byte-compares `BUILD-MANIFEST.txt`, re-checks the
  patch/notice SHAs and every packaged ELF, then `rm -rf`s and rebuilds on
  drift. The linuxdeploy and cargo-c entries take **no** `restore-keys` for the
  mirror-image reason: `prepare-linuxdeploy-tools.sh` runs
  `verify-linux-appimage-runtime.sh` over a reused tree and *aborts* rather than
  rebuilding, so a prefix fallback could only hand it a runtime it dies on. That
  same key is what makes editing `linux-appimage-runtime-sources.tsv` or
  `build-linux-appimage-runtime.sh` safe — both are byte-compared by `verify`,
  and hashing them into the key is what forces the clean rebuild. Restore/save
  is split rather than combined `actions/cache` because that action's post step
  is `post-if: success()`, so a packaging or Xvfb failure hours later discarded
  an already-validated multi-hour compile; save immediately after the step that
  validates, under the condition the entry records — `success()` for the three
  prefix caches, `!cancelled()` for sccache, because a *failed* compile still
  leaves object files worth keeping while a failed build must never be recorded
  as a complete runtime. Do not normalize those two conditions to each other.
  A cold compile is ~3.5h and a warm one is ~1s, so when a hit stops paying off
  suspect eviction from the 10 GB per-repository budget the rust-cache entries
  already crowd — the `du -sh` line in the build step exists to diagnose that
  from the log — before touching any key.
- **Docs & copy hygiene** — `typos` (blocking, configured in `_typos.toml`) and a link check (advisory).
- **PR title** — conventional-commit shape, since PRs squash-merge into main's history. Own workflow (`pr-title.yml`); re-runs when the title is edited.
- **CodeQL** — `javascript-typescript`, `rust`, and `actions`, all build-mode `none`; it reports to the Security tab but is not one of the two required merge checks.
- **Weekly** (`maintenance.yml`) — OSV over both lockfiles, relay health, OpenSSF Scorecard, production-only npm high-severity advisories, native upstream advisory/freshness monitoring, and an unauthenticated public updater canary. Native monitoring records its exact coverage and excludes unbundled GStreamer modules; version-range candidates require reachability review, while freshness alone is informational. Reviewed advisory exceptions must pin the component/version/advisory with a reason and expiry. Network/parse errors stay visible. Production-only npm high-severity advisories also gate release preparation. The public updater check verifies all three exact release asset sizes/digests/minisign signatures and stable-versus-prerelease selection; it runs after publication too, so its failure detects a distribution problem after publication rather than preventing it. Never a PR gate: these go red without anyone committing anything.
- **Deployments** — `deploy.yml` runs on Saturday and through `workflow_dispatch`: select a branch or tag in Actions, or use `gh workflow run deploy.yml --ref <branch>`. The `platforms` input selects `all` (default), `macos-windows`, or an individual `macos`, `windows`, or `linux` leg; scheduled builds select all. It builds real macOS arm64, Windows x86_64, and Linux x86_64 installers/AppImage from that ref's exact SHA, attached to the run for seven days with its run ID in the artifact name. Checks are `Deploy scope`, one `Installer (…)` check per platform, and the `Deployed` rollup. **One GitHub Deployment per platform** — `preview-macos`, `preview-windows`, and `preview-linux` — is minted by the matrix job itself, because a matrix job's aggregate result cannot identify which platform failed. **`Deployed` is an indicator, not a gate**; merges wait on the two branch-protection checks above. PR updates, merges, and release-version bumps do not automatically build previews; the weekly main build exercises packaging between releases. CI retains its independent Linux AppImage/runtime/source audit, including on the version-bump main push; `release-prep.yml` starts one production installer matrix through the new tag, and `release.yml` still cold-builds the runtime and verifies its exact signed artifacts before publication. Preview bundles carry no updater manifest and can never be consumed as an update. Storybook separately publishes to GitHub Pages from main (`pages.yml`) and rides along as a PR artifact from `ci.yml`.

`deploy.yml` and `release.yml` now launch the exact macOS app with fresh native PID/renderer-version/window evidence and packaged Mach-O/dylib/engine checks. Windows runs the actual NSIS install, installed-app startup, per-user/protocol registration, updater-mode replacement and uninstall with retained-data sentinels on a fresh hosted account. Ordinary macOS/Windows Rust CI explicitly exercises isolated native credential-store CRUD; Linux retains its private Secret Service test.

`runtime-canaries.yml` runs weekly, after successful publication, on manual dispatch, and on PRs changing its native/AI/protocol/harness surfaces. These are advisory qualification jobs, outside the merge aggregator: transport faults; independently built current/immutable last-stable frontend interoperability (real media, signed messages, timer, screen frames and outage recovery); a genuine public signed N-1 AppImage update with private credentials/data, actual restart and preservation checks; and actual CPU focus inference plus generated timeline persistence. The inference canary uses synthetic images, exact registry model/projector hashes and production sidecar/request/parser/timeline adapters. It proves integration, not model accuracy. Its roughly 3 GB model pair is deliberately not added to the repository cache budget. Native qualification uses disposable private XDG state, terminates owned processes and uploads log/verdict evidence without keys, user databases or model files. These jobs do not replace PLAN §8's physical desktop/media/GPU matrix. PR Storybook remains a downloadable fixture artifact; no additional hosting service is required.

Dependency bumps arrive via `.github/dependabot.yml` (npm, cargo, actions). It rewrites a SHA pin's trailing `# vX.Y.Z` comment only when the version is the **last** thing in the comment — keep it that way.

> If the pre-commit hook isn't firing (commits succeed with no gate output), `git config core.hooksPath` has drifted — run `npm run prepare` to reset husky to `.husky/_`.

> **Test-harness caveat.** Vitest runs in node-env with no RTL/jsdom; there are no `*.test.tsx` component tests. Storybook + axe cover static rendered accessibility for existing stories, not interaction behavior. Three older component-level exceptions (one UI primitive and two composed components) plus 33 older feature components remain an explicit frozen no-story baseline in `scripts/check-stories.ts`; new uncovered modules fail CI.

## Running the app

- `npm run tauri dev` — full desktop app (real surfaces). The npm script is `tauri`; there is no `tauri:dev` alias.
- `npm run dev` — Vite frontend only (fast UI iteration; Tauri APIs stubbed/absent).
- `npm run storybook` — component preview at http://localhost:6006. A dev-only primitive gallery is at `/style`.

On CachyOS/Arch, install the compiler/WebKit build prerequisites plus the Secret
Service and KDE portal/PipeWire runtime described in `INSTALL.md` before using
the full desktop loop. Host `webkit2gtk-4.1` is a development/link dependency,
not the production WebRTC runtime. Before `npm run build:linux`, run
`bash scripts/build-linux-webkit-runtime.sh`; the AppImage staging step rejects
a missing or stale runtime marker. A successful Linux compile is not evidence
that a data channel, camera, screen capture, key custody, or AppImage update
works in a physical desktop session.

## Stack at a glance

- **Tauri 2** + **React 19** + **Vite 8** + **Tailwind v4** + **shadcn/ui** + **TypeScript strict**.
- **trystero** (Nostr default) for P2P discovery; **@noble/ed25519** + **@scure/bip39** + **@noble/curves** + **@noble/ciphers** for crypto.
- **rusqlite** under Rust commands for the local DB.
- **llama-server** sidecar (llama.cpp build) for on-device AI inference, bundled per-platform via Tauri `externalBin`, started on demand.
- **WebKitGTK 2.54.2 + librice 0.4.3** private runtime for the Linux candidate,
  built from the exact hash tuple in `INSTALL.md`; Wry sets the WebRTC/media
  preference during native construction, and Rust handles only user-media
  requests while the current top-level URI is allowlisted. WebKitGTK does not
  expose the request's own origins here, so the self-only frame CSP is part of
  that boundary.
- **Trusted top-level navigation** is a Rust plugin shared by every desktop
  webview: only the exact platform app origin (plus port-1420 loopback in debug)
  may load in-app, while intended external links stay in the system opener.
- **Storybook** is mandatory for new primitive and feature components; the
  explicit legacy baseline in `scripts/check-stories.ts` may only shrink.

Versions and full justifications are in `ARCHITECTURE.md` §2.

## Repo layout (high level)

```
PLAN.md, ARCHITECTURE.md, DESIGN-SYSTEM.md   ← canonical specs
CHANGELOG.md, ISSUES.md, README.md, INSTALL.md
.github/     ← workflows, issue templates, SECURITY.md
src-tauri/   ← Rust + Tauri config + capabilities + db/migrations + bundled binaries
src/         ← React frontend
  design/      ← tokens.ts, index.css
  components/ui/   ← vendored shadcn primitives (only place primitives are imported)
  components/      ← app-composed components
  features/        ← identity, onboarding, friends, session, call, settings, stats, ai, system
  lib/             ← crypto, db, trystero, webrtc, media, encoding, keybindings, …
  stores/          ← Zustand stores (identity, friends, session, settings, audit, pomodoro, ptt)
  routes/          ← minimal routing (Home + dev-only /style)
  stories/         ← Storybook
  strings.ts       ← user-facing copy   types/   App.tsx   main.tsx
scripts/     ← check-tokens / check-strings / check-contrast / check-migrations / check-stories, fetch/build-llama-server, generate-*
tests/       ← unit / integration / ai-eval (eval dataset + RESULTS.md)
```

Full layout in `ARCHITECTURE.md` §11.

## Releases

Releasing bumps the version in **five tracked files** (kept in lockstep): `package.json`, `package-lock.json` (two entries), `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` (the `studyvis` entry), `src-tauri/tauri.conf.json`. Two ways to cut one:

- **One-click:** the `Release prep` workflow (Actions tab, `.github/workflows/release-prep.yml`) bumps all five files, commits + atomically pushes `main` and a `vX.Y.Z` tag; that PAT-authenticated tag push triggers the release build. A cheap `Release request preflight` job runs first — shared version arithmetic (`scripts/next-version.sh`, the same script the bump itself uses), the tag still being free, a non-empty CHANGELOG section for the new version, and the PAT's presence — so a forgotten `## Unreleased` rename fails in seconds instead of after the ~20-minute quality gate. Its `auto_publish` input (**default on**) queues **Publish verified release** for the new tag as soon as the tag's release build exists; that dispatch waits on the shared `release-<tag>` concurrency group rather than racing the build, and queuing is not approving — every gate in `publish-release.yml` still runs and still fails closed. Untick it to keep the older dispatch-it-yourself flow. It needs the **`RELEASE_PAT`** secret — a fine-grained PAT scoped to this repo with Contents: read+write. `main` is protected by a ruleset requiring a PR plus the `All pre-merge checks` status check, and `GITHUB_TOKEN` cannot bypass that on a user-owned repo (Integration bypass actors are organization-only), so the bump commit is pushed with an owner PAT — the ruleset's one bypass actor is RepositoryRole 5 (admin). The gate job fails fast with that explanation if the secret is missing.
- **Manual:** bump the five files yourself, commit `chore(release): vX.Y.Z`, and push a `v*.*.*` tag — `release.yml` builds the macOS arm64, Windows x86_64, and Linux x86_64 artifacts as a **draft** GitHub Release to review and publish.
- **Publish:** unless `auto_publish` already queued it, run **Publish verified
  release** (`publish-release.yml`) with the tag alone once the draft verifier is green — it derives the AppImage
  digest itself and needs no approval, so publishing is unattended. Do not use
  the release-page publish button. The job queues behind the tag build and
  fails closed unless
  the tag is on `main`, exact-commit CI succeeded, and the latest `release.yml`
  run with `head_branch` equal to that tag and `head_sha` equal to its commit
  completed successfully after the exact-AppImage runtime smoke. It also checks
  that the draft and release notes are intact and contains exactly the expected
  twelve assets. It downloads those exact assets, compares updater sidecars with
  `latest.json`, verifies their GitHub attestations against `release.yml` at the
  exact tag/commit, pins the AppImage digest it computed during validation, and
  re-downloads that AppImage for one final hash check immediately before
  publication, so the bytes cannot change underneath a validated draft. The
  tagged Linux leg creates and uploads both corresponding/system-source pairs only after
  its freshly built AppImage passes native inspection and the Xvfb
  data-channel-offer smoke; the final manifest is attested after aggregation.
  **Repository controls:** the active `v*` tag rule restricts
  creation/update/deletion and immutable releases are enabled. The `release`
  environment's reviewer gate was removed when publication became unattended —
  on a sole-owner repository permitting self-review it was never a two-person
  boundary, only a click to wait on. Its sole `Always`
  bypass entry must be
  `RepositoryRole 5` (admin), so the owner-scoped `RELEASE_PAT` can create the
  tag; do not add Write, Maintain, team, or integration bypasses. GitHub hides
  `bypass_actors` from the workflow's read-only ruleset response, so the gate
  verifies scope and rule types but an admin must verify the actor list.
  Workflow YAML cannot create these controls; re-verify them before any
  production publish.

Update `CHANGELOG.md` as part of the release. `package.json#version` flows through `__APP_VERSION__` into Settings → About automatically. Do not publish a draft unless `latest.json` contains `darwin-aarch64`, `windows-x86_64`, and `linux-x86_64`, both Linux source archives and checksum sidecars are present and verify, and the draft verifier is green. PLAN §8's physical CachyOS KDE Wayland matrix is the standard for a complete Linux sign-off and should be run whenever the hardware is free, but it no longer gates publication. That matrix requires an exchanged bidirectional data channel, Linux media send/receive, Linux AI capture, and physical same-draft Linux↔Linux, Linux↔macOS, and Linux↔Windows artifact pairs—not merely CI's local offer probe. It also covers FUSE/extraction launch, Secret Service, N-1 updater/relaunch with preserved data, packaged Vulkan and CPU-fallback inference, Linux `studyvis://` registration/import, KDE notification-settings launch, custom-chrome drag/window controls, the in-session Wayland hold-to-talk control, and the Settings Talk-to-AI fallback. Record the AppImage SHA-256, artifact/OS versions, direction, and result for every row. The external `release` environment/tag-ruleset/immutable-release blockers above remain independent gates.

### Manual Windows packaging revision

The user-authorized v1.12.8.1 interim release is an exception to the full-release
workflow above. Its four-part number identifies a packaging revision; all five
app version files stay at 1.12.8. Dispatch `windows-interim-build.yml` on the exact
main commit after CI passes. It builds, verifies, and attests Windows only and
uploads reviewable artifacts; it creates no tag or release. Manually assemble
the new Windows installer/signature with the exact nine non-Windows v1.12.8
assets, preserving their names, signatures, and Linux source/checksum pairs.
Verify new files against the selected interim build's main-ref/commit provenance
and reused files against the original v1.12.8 tag/commit/release run. Publish
with `make_latest=false` and verify the stable latest release stays v1.12.8.
The full release workflow excludes four-part numeric tags. Keep the interim
manifest's version at valid SemVer 1.12.8; never advertise unchanged macOS/Linux
binaries under a newer global updater version.

## When in doubt

- Ask the user if the task is genuinely ambiguous.
- Otherwise: re-read the relevant canonical docs, call `advisor()`, then proceed.
