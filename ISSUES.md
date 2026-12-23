# StudyVis audit ledger

Baseline before audit: `tsc -b`, `eslint`, `vitest`, `cargo test/fmt/clippy`, `vite build`, `cargo check --locked` all green. All findings are logic / correctness / security, not build failures.

Severity: Sev1 = data loss / security hole / crash / broken core flow. Sev2 = incorrect behavior or spec violation with real user impact. Sev3 = minor. Sev4 = nit.

Round 1 (`audit/sev1-sev2-fixes`, PR #29): every Sev1/Sev2 fixed. Round 2 (`audit/sev3-sev4-fixes`): every actionable Sev3/Sev4 fixed; three items surfaced as conflicting with a canonical doc and left deferred per the CLAUDE.md "surface the conflict, don't silently deviate" house rule. Rows from I19 onward are ongoing-maintenance triage entries appended after those two rounds (from the maintenance/feature line, not either audit round), kept here so a finding isn't re-investigated each time it resurfaces.

**Production-readiness round (v1.3.1, `claude/production-readiness-yg17gr`).** A 13-subsystem multi-agent audit with adversarial verification, run because the v1.2.2 Nostr+MQTT pairing race and the entire v1.3.1 offline ContactCard feature had never been audited. Rows I20+ record its confirmed fixes and its deferrals. Deferrals fall in two buckets: (a) **accepted under the friends-only threat model** — now documented in ARCHITECTURE §14 (I46 invite delivery false-positive, I47 presence spoofing); (b) **deferred with a clear reason** — an upstream trystero leak (I48), a wire-sensitive refactor not worth bundling into a broad sweep (I49), and a defense-in-depth config change that needs a desktop smoke-test to land safely (I50).

**Improvement wave 3 (post-v1.6.0, `feat/improvements-wave3`).** A 12-subsystem multi-agent survey with per-finding adversarial verification, then a multi-lens review of the branch (the three low-severity findings it confirmed were fixed on-branch). Rows I51+ record the confirmed fixes; each shipped as its own commit with tests where the harness allows. Test-only and doc-only outcomes (rendezvous-derivation vectors, signed-hello gate coverage, inbox replay coverage, and the DESIGN-SYSTEM §4 / ARCHITECTURE §11–§12 / README true-ups) are not ledgered separately.

**v1.12.0-era survey (`audit/v1.12-findings`).** A six-lane read of the code that had never been audited as a whole: the #236 session write-up shipped in v1.12.0, the push-to-talk state machine after two consecutive fixes to it (#286, #287), the AI sample loop and session lifecycle, the TypeScript↔Rust IPC contract and Rust command handlers, and identity/crypto/pairing/P2P. Rows I99+ record what it found. Every entry was verified against the cited lines before it was written, and all seventeen were then fixed on the same branch, each as its own commit with tests where the harness allows. Where a test could only pass by accident it was confirmed to FAIL with its fix reverted; the two behaviours the node-env harness cannot reach (a React effect's gating, and the tray probe) say so in their rows. Four areas came back clean and are recorded here rather than re-hunted: the identity/crypto/pairing/P2P wire (key derivation, nonce use, inbound verification, replay guards and encoding all hold), the IPC contract (argument casing, serde shapes, capability grants and command registration are byte-consistent across `build.rs`, `generate_handler!` and `permissions/window-commands.toml`), the pomodoro controller, and session images. Three hand-maintained lockstep invariants that nothing in CI checks were also verified by hand and are intact: the Linux WebKit cache keys across `ci.yml` and `deploy.yml`, that command-registration triple, and the five release-tracked version files.

Format: one `###` section per finding, ordered by ID. Entries are appended, never renumbered — an ID is a permanent handle cited from code comments, commits and CI config. This file is in `.prettierignore`: it was a five-column table whose cells grew to 5 KB, and Prettier's column alignment padded every row to the widest one (631 KB of the 707 KB was trailing spaces).

## Findings

### I1 — Sev1

`src/features/session/pomodoro.ts`

**Evidence.** `stop()` sent no wire signal; receivers' 10 s silence timer resurrected the timer under a new broadcaster ~10 s after Stop.

**Status.** **fixed** (R1) — explicit `stopped:true` message; receivers reset to idle. ARCHITECTURE §7 updated.

### I2 — Sev2

`src/features/friends/presence.ts`

**Evidence.** Online state compared sender wall clock to receiver's; backward sender clock step wedged presence permanently.

**Status.** **fixed** (R1) — stamp receiver-local time on receive.

### I3 — Sev2

`src/features/session/lifecycle.ts` + `sessionStore.ts`

**Evidence.** Everyone-else-leaves auto-end lost `sessions.peer_pubkeys` + `markStudied` because `peerLeft` pruned `peers` first.

**Status.** **fixed** (R1) — cumulative `seenPeerEdPubkeys` set.

### I4 — Sev2

`src/features/ai/benchmark.ts`

**Evidence.** p95 included the cold-start warmup sample, inflating the sample floor 5–10× with no user recourse.

**Status.** **fixed** (R1) — run + discard one warmup sample.

### I5 — Sev2

`src-tauri/src/commands/models.rs`

**Evidence.** Resume fast-path hashed a multi-GB GGUF synchronously on the async runtime, stalling concurrent IPC.

**Status.** **fixed** (R1) — moved to `spawn_blocking`.

### I6 — Sev3

`src/features/ai/sampleLoop.ts`

**Evidence.** Battery-pause branch omitted the §8 "thermal-aware notice" and rescheduled at the sample interval, not 60 s.

**Status.** **fixed** (R2) — `onBatteryPause`/`onBatteryResume` callbacks (fire once each) wired to SessionView toasts; paused branch now reschedules at `BATTERY_POLL_INTERVAL_MS`. Regression test added.

### I7 — Sev4

`src/features/session/invite.ts`

**Evidence.** Auditor flagged idle-invite `hostSession()` as bypassing the topic gate.

**Status.** **not a bug** — `Home.tsx` enforces `TopicGateModal` (sets `pendingInitialTopic`) before `inviteToCurrentSession`; no other caller. No change.

### I8 — Sev3

`src/features/session/SessionView.tsx`

**Evidence.** Audit receive did not check `session_topic` (the ai-alert path does).

**Status.** **fixed** (R2) — added `verified.session_topic !== sessionTopic` drop, mirroring `aiAlerts.ts`.

### I9 — Sev3

`src/features/session/pomodoro.ts`

**Evidence.** Any peer sending a valid signed `pomodoro` msg is accepted as broadcaster, even mid-broadcast by another.

**Status.** **deferred — conflicts with canonical doc.** ARCHITECTURE §14 explicitly: "Friend disables their own AI / fakes score — **Not defended. Social trust. Accepted.**" The "most recent sender becomes broadcaster" behavior is a deliberate, code-documented reconnection-robustness choice; hardening it would silently deviate from the accepted friends-only threat model and risk regressing the documented original-broadcaster-returns path. Surfaced per house rule; user can override to request the hardening explicitly.

### I10 — Sev3

`ARCHITECTURE.md §7`

**Evidence.** `score_final` wire type has no producer/consumer.

**Status.** **fixed (doc)** (R2) — §7 annotated: `score_final` is reserved/not-implemented in V2; the report is local-SQLite by V2-P8 design; type kept so a future phase avoids a breaking wire change. Not removed (removal would be a forward-compat break).

### I11 — Sev3

`src/features/ai/sampleLoop.ts`

**Evidence.** Declared topic interpolated into the focus prompt without injection delimiters.

**Status.** **fixed** (R2) — topic wrapped in `<declared_topic>` + labelled as data; system-prompt rule added; `FOCUS_SYSTEM_PROMPT_VERSION` → 2; `tests/ai-eval/run.ts` kept byte-identical; ARCHITECTURE §8 prompt updated.

### I12 — Sev3

`src/features/ai/aiAgent.ts`

**Evidence.** Total JSON-parse failure echoed ≤200 chars of raw model output into the dialog.

**Status.** **fixed** (R2) — fixed safe string to the user; raw logged to console only. Test updated.

### I13 — Sev3

`src-tauri/capabilities/default.json`

**Evidence.** `ai-dialog` window granted `notification`/`store`; §12 says permissions are main-window-scoped.

**Status.** **fixed** (R2) — `default.json` restricted to `["main"]`; new `ai-dialog.json` capability scoped to the dialog window with `core:default` only (it uses only core event/window IPC).

### I14 — Sev3

`src-tauri/src/db/migrations.rs` + `001_initial.sql`

**Evidence.** Bare `CREATE TABLE` + no single-instance ⇒ two simultaneous first-launches could panic the second.

**Status.** **fixed** (R2) — `IMMEDIATE` transaction with the version read moved inside the tx (locks before reading); `IF NOT EXISTS` on 001's DDL; `INSERT OR IGNORE` on `schema_version`. Sequential-upgrade tests preserved.

### I15 — Sev3

`src/stores/identityStore.ts` / `identity.rs`

**Evidence.** Identity commit (keychain then file) had no rollback; a failed file write + re-onboard overwrites the keychain entry.

**Status.** **mitigated** (R2, #380) — the file write is atomic (see I16), but keys are saved first: a later file-write/rename failure can leave the old public record beside replacement private keys. Boot now derives and checks both public keys against the credential before marking identity ready and offers backup recovery for malformed or mismatched keys. An unavailable credential store still offers retry without overwrite. Full two-store transactionality remains out of scope; BIP39 recovery repairs the partial commit (PLAN §7).

### I16 — Sev3

`src-tauri/src/commands/identity.rs`

**Evidence.** `fs::write` non-atomic; a crash mid-write truncates `identity.json`.

**Status.** **fixed** (R2) — write to `*.json.tmp` then `fs::rename` over the target (atomic on same FS); temp cleaned on rename failure.

### I17 — Sev3

`src-tauri/src/db/sessions.rs`

**Evidence.** `started_at`/`ended_at`/`total_minutes` overwritten while the comment claimed additive upserts.

**Status.** **fixed (comment)** (R2) — comment rewritten to state these three are deliberately authoritative-overwrite (a re-summarize must be able to correct them; COALESCE would swallow it) while the report columns are additive. No behavior change, by design.

### I18 — Sev4

`pair.ts` / `lib/trystero/index.ts` / `sidecar.rs`

**Evidence.** `verifyHello` didn't reject self-pubkey; stale `selfId` comment; `sidecar_start` trusts JS `model_path`.

**Status.** **partially fixed** (R2). `verifyHello` now rejects a hello whose `ed_pubkey` equals the local identity (passed `ctx.edPubHex` from `runPair`). `trystero/index.ts` comment corrected to describe the actual module-global-`selfId` mechanism. The `sidecar_start` model-path sandbox is **deferred — conflicts with canonical doc**: PLAN §5 explicitly promises "Advanced users can point at any local GGUF", so constraining `model_path` to `data_dir/models` would break a documented feature. Surfaced per house rule.

### I19 — Sev4

`package.json` devDependencies

**Evidence.** `npm audit` flags ~20 dev-chain advisories across critical/high/moderate (criticals: `concurrently@9` → `shell-quote`; highs/moderates span the `@storybook/*` and `esbuild`/`tsx` chains). Re-flagged on every scan.

**Status.** **triaged — no runtime exposure** (2026-06-13). Every one is a **devDependency**; none reaches the installed desktop app — `npm audit --omit=dev` is clean (0) and no advisory package appears in `dependencies`. Bump `concurrently` and the `@storybook/*` chain when convenient; do **not** rush a major Storybook upgrade for a dev-only advisory. Recorded so the scan result isn't re-investigated each time. (Exact counts shift with the lockfile; the load-bearing fact is the clean prod audit.)

**Rechecked 2026-10-11.** Compatible development-tool patches, including
`concurrently`/`shell-quote`, remove all critical findings and fix eight open
Dependabot alerts in PR #368. The full npm audit falls from 38 to 29 findings
(4 high, 25 moderate); the production audit remains zero. The remaining direct
advisories concern `braces` and `sprintf-js`, which have no patched release,
and `uuid`, whose fix requires a major toolchain dependency update. Its observed
test/report callers use default v1/v4 without buffer arguments. These are
accepted development-only risks; preserve that scope and revisit when upstream
patches or compatible toolchain updates become available.
Dependabot's retained `sprintf-js` and `uuid` alerts are dismissed as tolerable
risk with those reasons; alerts fixed only by this PR remain open on `main`
until the patched lockfile lands there.

### I20 — Sev1

`src-tauri/src/db/mod.rs`

**Evidence.** `is_definitely_corrupt` only treated a non-"ok" `integrity_check` verdict as corruption; a truncated file (SQLITE_CORRUPT) or damaged header (SQLITE_NOTADB) makes the pragma ERROR, so recovery never fired and the app bricked on every launch after a power-loss/force-kill.

**Status.** **fixed** — classify by SQLite error code; also clean up `-journal`/`-wal`/`-shm` on rename. Corruption-signature tests added.

### I21 — Sev2

`src-tauri/capabilities/ai-dialog.json`

**Evidence.** The scoped ai-dialog capability lacked `core:window:allow-close`, so the floating AI dialog's Esc/blur/X all silently failed (regression from the I13 scope-down).

**Status.** **fixed** — grant `core:window:allow-close`.

### I22 — Sev2

`src/features/session/reportData.ts` + `stats/statsInsights.ts`

**Evidence.** Report topic-timeline / top-distractions and cross-session insights walked every audit event; peers' broadcast `topic_set`/`ai_alert` (persisted locally) were misattributed to the local user.

**Status.** **fixed** — thread the local ed_pubkey and filter to it (matches the self-only score gauge / trend).

### I23 — Sev3

`src/features/ai/sampleLoop.ts`

**Evidence.** `onScreenTrackEnded` latched `captureDenied` and tore down ALL AI capture when ANY screen track ended; unplugging a secondary display in "All displays" mode killed focus detection with a misleading permission overlay.

**Status.** **fixed** — discriminate: drop the dead display, latch only when the last live one ends.

### I24 — Sev2

`src-tauri/src/commands/models.rs`

**Evidence.** No read/idle timeout on downloads; a mid-stream stall hung `bytes_stream().next()` forever, freezing the UI and permanently locking the `model_id`.

**Status.** **fixed** — 60s `read_timeout`.

### I25 — Sev2

`src-tauri/src/commands/system.rs`

**Evidence.** `system_relaunch_app`'s `app.restart()` skips `RunEvent::Exit` (the only sidecar kill), orphaning a running llama-server on Window-Style relaunch.

**Status.** **fixed** — `kill_blocking` before restart.

### I26 — Sev2

`src-tauri/src/lib.rs`

**Evidence.** A boot-time global-shortcut OS conflict propagated out of `setup()` into `build().expect()`, panicking before first paint.

**Status.** **fixed** — register best-effort; a failed binding is inert until rebound in Settings.

### I27 — Sev3

`src/features/friends/invite.ts` + `inviteRetry.ts`

**Evidence.** An invite retry queued after the 15s send timeout escaped `cancelAll` if the session ended during the window, later pulling the friend into a dead room.

**Status.** **fixed** — injected `isSessionLive` guard: a retry never fires for a session that isn't the host's current live one.

### I28 — Sev3

`src/lib/fileExport.ts`

**Evidence.** CSV export didn't neutralize spreadsheet formula injection; a peer-chosen display name beginning with `= + - @` executed on open (=HYPERLINK exfil / DDE).

**Status.** **fixed** — quote-prefix string cells starting with a trigger; numeric cells untouched.

### I29 — Sev2

`src/features/friends/AddFriendDialog.tsx`

**Evidence.** A programmatic close (contact-card deep link) during an in-flight legacy pairing never aborted it — Radix doesn't fire `onOpenChange` on a parent-driven close — leaking the trystero room + relay sockets.

**Status.** **fixed** — tear down on any `open` transition.

### I30 — Sev3

`src/features/friends/inbox.ts`

**Evidence.** No replay/dedup on the inbox receive path; a stranger on the pubkey-derived inbox topic could re-broadcast a captured envelope to re-fire the invite toast/notification.

**Status.** **fixed** — dedup on `(from_ed_pubkey, box nonce)`, TTL-bounded. §14 row added.

### I31 — Sev3

`src/features/friends/AddFriendDialog.tsx` + `lib/relayDiagnostics.ts`

**Evidence.** Pairing's "network trouble" hint read only the Nostr socket map, so it wrongly blamed the user's network in the exact MQTT-fallback case the v1.2.2 race was built to survive.

**Status.** **fixed** — transport-aware `pairingRelaysUnreachable()` judging both socket maps; Nostr-only signal kept for the invite path.

### I32 — Sev3

`src/routes/Home.tsx`

**Evidence.** `PairDeepLinkBoot` rendered only in the non-session tail, so a `studyvis://` link clicked mid-session reached zero listeners and was dropped.

**Status.** **fixed** — render the full tail in the active-session branch.

### I33 — Sev3

`src/strings.ts`

**Evidence.** In-app AI copy promised screen access is requested "when you start your first session", but enabling AI requests it immediately.

**Status.** **fixed (copy)** — reword to match the shipped enable-time prompt.

### I34 — Sev3

`src-tauri/src/lib.rs`

**Evidence.** With minimize-to-tray off, closing the main window while the AI dialog was open stranded the app: process alive, main window gone, tray "Open" a no-op.

**Status.** **fixed** — destroy the AI dialog on that close path so the runtime exits.

### I35 — Sev3

`src-tauri/src/commands/sidecar.rs`

**Evidence.** The crash-restart watcher could spawn a fresh llama-server after `kill_blocking` already ran at quit (during the backoff window), orphaning it.

**Status.** **fixed** — `shutting_down` flag re-checked after backoff, before respawn.

### I36 — Sev3

`src/design/theme.tsx`

**Evidence.** `ThemeProvider` wrote the pre-hydration fallback `dark` class, stripping the boot-cache `light` class and flashing dark for light/auto users.

**Status.** **fixed** — defer to the boot script until an authoritative mode exists.

### I37 — Sev4

`src/features/friends/pair.ts`

**Evidence.** The legacy pairing hello's (unsigned) `display_name` was stored/rendered raw, unlike the ContactCard path's cap + bidi/zero-width sanitize.

**Status.** **fixed** — shared `normalizeUntrustedName` applied on both paths.

### I38 — Sev3

`src/features/ai/sidecar.ts`

**Evidence.** `useSidecarStore.start()` unconditionally set `running` after its await, clobbering an interleaved `stop()` and leaving the store `running` on a killed process.

**Status.** **fixed** — bail if a stop intervened.

### I39 — Sev3

`src/App.tsx` + `src/components/ErrorBoundary.tsx`

**Evidence.** No React error boundary anywhere; any render throw blanked the whole window and killed the always-on inbox/presence + live session.

**Status.** **fixed** — top-level `ErrorBoundary` around the routed content with a calm "Try again".

### I40 — Sev4

`src-tauri/src/commands/system.rs`

**Evidence.** Changing one PTT shortcut when both shared a combo (hand-edited settings.json) unregistered the other.

**Status.** **fixed** — only unregister the old combo when the other action isn't still using it.

### I41 — Sev4

`src/lib/encoding.ts`

**Evidence.** `hexToBytes` used `parseInt` per byte, silently mis-decoding malformed hex ('1g'→0x01, '-a'→wraps) instead of rejecting.

**Status.** **fixed** — validate the whole string against `/^[0-9a-fA-F]*$/` first. Adversarial-input tests added.

### I42 — Sev3

`src/features/session/SessionView.tsx`

**Evidence.** The local session camera/mic stream had no `ended` listener, so a mid-session device loss (unplug / OS-revoke / another app grabbing the camera) left peers on a frozen tile and silently killed the AI face path.

**Status.** **fixed** — attach an `ended` listener that surfaces the existing "Try again" recovery banner.

### I43 — Sev3

`.github/workflows/ci.yml`

**Evidence.** CI compiled only aarch64-apple-darwin, so `#[cfg(target_os="windows")]` code first built inside `release.yml` AFTER the tag was pushed.

**Status.** **fixed** — the two shipped Rust hosts (macOS arm64 and Windows
x86_64) plus the Linux x86_64 release-candidate host compile/test on every
push/PR; CI also builds and starts the packaged AppImage under an isolated
desktop/session bus.

### I44 — Sev3

`.github/workflows/release-prep.yml`

**Evidence.** The one-click gate skipped `check-a11y` and all Rust compilation, so a release could be cut over an axe-core / clippy regression.

**Status.** **fixed** — add the a11y gate; require the exact main SHA's CI run to be green before bump/tag/push.

### I45 — Sev3

`README.md` / `PLAN.md` / `ARCHITECTURE.md` / `CHANGELOG.md`

**Evidence.** User-facing doc drift: first-run described the retired 12-word flow as primary; "one WebSocket" (really ~8 relays); "three tiers" (four models); "v1.2.0 is current" (v1.3.1); §6 "MQTT not yet wired" (raced since v1.2.2); changelog x86_64 DMG claim (aarch64-only).

**Status.** **fixed** — brought each in line with the shipped code.

### I46 — Sev3

`src/features/friends/invite.ts`

**Evidence.** `sendInviteEnvelope` treats any peer joining the recipient's inbox topic as delivery, so an eavesdropper on that shared pubkey-derived topic can appear as "delivered" or drop the invite.

**Status.** **accepted — friends-only threat model.** Envelope is still NaCl-box-sealed to the recipient; worst case is a suppressed offline-retry (re-click Invite). Documented in §14. The flagged signed invite-ACK shipped in #47 C2 (new `invite-ack` action, v1.2.x-wire-compatible: no ACK within the window → honest "unconfirmed" copy) — for UX legibility, not as a defense; the eavesdropper acceptance above stands.

### I47 — Sev3

`src/features/friends/presence.ts`

**Evidence.** Presence heartbeats/goodbyes are unauthenticated on a pubkey-derived topic, so a stranger with a friend's public pubkey can forge that friend's online/offline state.

**Status.** **accepted — friends-only threat model.** Presence is soft UX state, not a data/session compromise. Signing would break cross-version presence (older peers send unsigned), so enforcement is deferred, not shipped. Documented in §14.

### I48 — Sev3

`src/features/friends/pair.ts` (upstream `@trystero-p2p/mqtt`)

**Evidence.** Each pairing's MQTT room open→leave orphans ~4 broker connections: trystero-core sets `didInit=false` on last-room-leave but never `.end()`s the MQTT clients.

**Status.** **deferred — upstream trystero bug.** Bounded (a handful of pairings per session, cleared on process exit) under the friends-only 4-peer model. Fix is upstream (or an app-side always-on MQTT room, which trades the leak for a persistent idle broker connection — not worth it).

### I49 — Sev3

`src/features/friends/InboxBoot.tsx` + `presence.ts`

**Evidence.** The presence effect keys on the whole friend set, so adding/removing any friend tears down + rebuilds the own presence room, broadcasting a goodbye that flickers your presence offline→online on every other friend's screen (and can fire a spurious "came online" notification).

**Status.** **fixed** (#47 C6, the recorded dedicated pass) — `startPresence` gained `updateFriends`: friend list edits diff rooms in place (join added / leave removed), the own room and heartbeat cadence never churn, and `leave()`'s tested goodbye semantics are untouched. InboxBoot keys the subscription on identity only and drives list edits through the diff; removed friends' notify baselines are pruned so a re-add starts fresh. Unit tests cover added/removed/no-op churn including a watcher asserting no goodbye flicker.

### I50 — Sev4

`src-tauri/tauri.conf.json`

**Evidence.** Both webview windows shipped with CSP disabled (`"csp": null` since the scaffold) — defense-in-depth only, as there was no reachable XSS sink: React auto-escapes and there is no `innerHTML`/`eval`.

**Status.** **fixed** — landed in the Linux AppImage pipeline work, released in **v1.11.3** and described in that version's notes. `app.security.csp` in `src-tauri/tauri.conf.json` now carries a full policy, and the deferral's own precondition is met: CI's `Linux AppImage startup smoke` launches the exact packaged artifact under Xvfb and requires the first document to reach `runtime.webrtc ready` with a data-channel offer, which is script execution and Tauri IPC exercised under the policy. macOS and Windows have shipped it in every release since.

The shipped policy is the one recommended here, adjusted where Tauri's own protocols require it and tightened elsewhere: `base-uri 'self'`, `frame-ancestors 'none'` and `worker-src`/`font-src` were added; `img-src`/`media-src` also allow `asset:` + `http://asset.localhost` and `connect-src` also allows `ipc:` + `http://ipc.localhost`, without which the asset protocol and IPC do not load; and `style-src` carries `'unsafe-inline'`, which the recommendation did not account for and which inline styles need.

**This entry is no longer only defense-in-depth, and the policy must not be loosened casually.** [I87](#i87--sev1) records why: WebKitGTK 2.52.5's public user-media request wrapper does not expose the requesting `SecurityOrigin`, so the Linux boundary is the allowlisted current top-level URI *together with* this CSP keeping child frames self-only. `frame-ancestors`/`default-src 'self'` are load-bearing there, not decoration. Same note in CLAUDE.md's stack summary.

### I51 — Sev2

`src/routes/Home.tsx`

**Evidence.** The `tail` fragment (InboxBoot + deep-link + import dialog + topic gate) rendered at a different unkeyed child index per view branch, so React reconciled by index and re-mounted the always-on presence/inbox room on every view switch — re-triggering the I49 goodbye flicker, blanking the friends list for up to a heartbeat, and dropping an invite that arrived in the teardown window.

**Status.** **fixed** — `<Fragment key="app-tail">` pins the tail fiber across branches of differing child arity. The load-bearing key is documented at the site; `pairDeepLink.ts`'s stale "view switches re-mount the boot" comment corrected (the `launchConsumed` guard kept). Not statically checkable and not node-testable without RTL, so protected by the site comment.

### I52 — Sev2

`src/features/session/lifecycle.ts` + `stores/sessionStore.ts`

**Evidence.** `total_minutes` was pure wall-clock `endedAt − startedAt`, counting OS-sleep/suspend as study time; a session slept on persisted the whole span (a free streak day and inflated totals).

**Status.** **fixed** — elapsed is `min(wallMs, monoMs)` off a `performance.now()` origin captured at start, mirrored in the live footer. Not retroactive (old rows stand); degrades to prior behavior on a platform whose monotonic clock happens to include suspend, never undercounts. Unit-tested via an injectable `monotonicNow` seam (awake / slept-through / backward wall clock / no-mono fallback / slept-through rejoin).

### I53 — Sev3

`src/features/session/lifecycle.ts` + `SessionView.tsx`

**Evidence.** A peer's deliberate `left` (signed, on the wire since V1-P9) still armed the 20 s reconnect grace and offered a Rejoin into a dead room.

**Status.** **superseded first by #190 and finally by #210** — #190 gave every empty-room departure the same 20-second recovery window; #210 removes peer-count-driven local teardown entirely. A signed `left` remains useful audit evidence, but neither it nor unexplained transport loss ends the survivor's session. Rejoin is now a deadline-guarded option only for the client that chose Leave, preserving its prior host/guest role; anyone who stayed remains active indefinitely.

### I54 — Sev3

`src/features/friends/InboxBoot.tsx` + `friendOnlineNotify.ts`

**Evidence.** The friend-online baseline suppressed every friend's _first_ online resolution after mount (not just boot's initial sweep), so a genuine later arrival never notified — the one event the feature exists for.

**Status.** **fixed** — per-friend watch-start map with a settle bound. The bound is a dedicated `NOTIFY_SETTLE_MS` (3 min, sized above realistic presence-handshake latency), not the 60 s heartbeat window: reusing the latter let a slow-connecting already-online friend re-read as an arrival (review finding). Only the settle window is suppressed. Unit-tested.

### I55 — Sev3

`src/features/session/hello.ts`

**Evidence.** The signed session-hello `display_name` was stored/rendered without the cap + bidi/zero-width sanitize every other untrusted-name path applies; on `main` it was unbounded.

**Status.** **fixed** — `normalizeUntrustedName(name, HELLO_NAME_CAP)`. Cap is 192 UTF-8 bytes — the worst case for the 64-UTF-16-unit `maxLength` our own inputs enforce — so a legitimate multibyte name (CJK/emoji) survives intact rather than being byte-truncated (review finding), while a hand-modified sender is still bounded. Unit-tested incl. multibyte + bidi.

### I56 — Sev3

`src/features/ai/sampleLoop.ts`

**Evidence.** `onCaptureError` fired per tick (contract says once/lifetime) and the face-track guard never checked `readyState`, so a dead webcam threw `track_ended` every tick and toast-stormed the session over the MediaErrorBanner already saying the same thing.

**Status.** **fixed** — the ended-track guard skips the tick without counting a sample; a `captureErrorReported` latch mirrors `sidecarErrorReported`, reporting once and clearing on the next successful verdict. Unit-tested.

### I57 — Sev3

`src/design/tokens.ts` + `src/design/index.css`

**Evidence.** The focus ring (`accent.ring`, 40 % alpha) measured ~2.6:1 dark / ~1.8:1 light against the surfaces it is drawn on — below WCAG 1.4.11 — because the UA outline is globally reset; the gate missed it by measuring the opaque accent. `shadow.glow` had also drifted 3px/4px.

**Status.** **fixed** — raised alpha (60 % dark / 80 % light), mirrored in both hand-kept files; `check-contrast` now measures the ring in the bg-stack at its real per-theme alpha; `shadow.glow` reconciled to the tokens.ts value (3px). The ring's inner edge on `bg-accent-default` buttons intentionally stays below 3:1 — the outer edge against the canvas carries identification.

### I58 — Sev3

`src/components/ui/dropdown-menu.tsx`

**Evidence.** Menu items declared `focus:bg-bg-raised` on a `bg-bg-raised` surface — a 1.00:1 no-op — so keyboard/mouse navigation showed no highlight (worst in the in-session audio pickers, where two identically-named devices are indistinguishable).

**Status.** **fixed** — an inset accent ring highlight (keeps `focus:` so Radix pointer-move still lights it). The byte-identical Button/Badge `secondary` hover was fixed the same way (`hover:bg-bg-surface`).

### I59 — Sev3

`src/components/AuditLogPanel.tsx` + `SessionNotesPanel.tsx`

**Evidence.** The session-log and notes scroll containers had no focusable descendant and no `tabIndex`, so a keyboard-only user couldn't scroll them (WCAG 2.1.1). macOS/WKWebView only; Windows WebView2 auto-focuses scrollers.

**Status.** **fixed** — `tabIndex={0}` + a focus-visible inset ring on both. Overflowing Storybook stories added so the axe `scrollable-region-focusable` gate has something to assert on.

### I60 — Sev3

`src/strings.ts` (`searchKeywords`) + `Settings.tsx`

**Evidence.** v1.6.0 settings search routed "tray"/"minimize"/"capture displays"/"auto-update" to Advanced (which owns none of them) and left Advanced's own settings ("launch at login", "clear history", "onboarding") unfindable.

**Status.** **fixed** — keywords moved to the panes that own each setting; Advanced keywords added; a `Record<SettingsCategoryId, …>` guard in `Settings.tsx` pins the bucket↔pane mapping without a strings→features import cycle.

### I61 — Sev3

`src/stores/settingsStore.ts` + `ShortcutsCategory.tsx`

**Evidence.** `resetShortcutsToDefaults` rethrew on the first setter's combo collision and never ran the second; the rejection was swallowed to `console.error`, so the button was a silent no-op.

**Status.** **fixed** — #394 replaces the sequential reset with a native pair registration transaction, including fully swapped bindings. Both targets are OS-validated before the feature/session registration windows are restored; registration failure restores the previous held pair. The settings reset writes both keys with one save and rolls back native and persisted state on failure. Refusals and rollback failures surface through `toast.error` (copy in strings.ts). No `is_registered` shortcut bypasses target validation (#47 B5). Stateful frontend and native registration tests cover swap, rollback and inactive owners.

### I62 — Sev3

`src/features/updater/updaterStore.ts` + `AboutCategory.tsx`

**Evidence.** Settings → About offered a live Restart-now / Check-now during a session (unguarded, unlike the update banner), and its help text asserted "you're on X, the latest" from the initial `idle` state and after a silent background-check failure.

**Status.** **fixed** — session-active guards in `installAndRestart`/`checkNow` (the `userInitiated` exemption, made false by the in-session settings overlay, removed); About disables the buttons in-session and derives its help from an explicit `upToDate` branch rather than a fallthrough. Store tests flipped to assert deferral.

### I63 — Sev3

`src/features/identity/recoverLogic.ts`

**Evidence.** A failed 24-word restore pointed at all 24 words equally, with no way to narrow a single typo on the highest-stakes screen in the app.

**Status.** **fixed** — name the words that aren't in the wordlist (`unknownWords` on `MnemonicClass`, populated only on the 24-word path); copy in strings.ts. Kept in `recoverLogic.ts`, not the cross-version crypto module. Unit-tested.

### I64 — Sev3

`src/features/stats/FocusInsights.tsx`

**Evidence.** The focus-over-time trend tooltip had no date, so a dip couldn't be anchored to a day.

**Status.** **fixed** — carry each point's `startedAt`; the tooltip renders the `dayKey` day, byte-identical to the bar chart's day format.

### I65 — Sev4

`src/features/stats/statsData.ts`

**Evidence.** The stats CSV omitted the two headline tiles (total sessions, streak, average) — the numbers the pane is built around.

**Status.** **fixed (summary)** — prepend summary rows, preserving the null-average ("AI off" vs "scored 0") distinction. Per-session detail left out of scope. Test extended.

### I66 — Sev3

`src-tauri/src/commands/sidecar.rs`

**Evidence.** `sidecar_start` spawned llama-server then opened the log file; an `open_log_file` failure after a successful spawn dropped the `CommandChild` without `kill()`, orphaning a multi-GB process past app exit (same class as I25/I35).

**Status.** **fixed** — open the log before spawning, so no fallible `?` sits between the spawn and `guard.child`. Reviewed by reading (CI is the first Rust compiler on this dev box).

### I67 — Sev3

`src-tauri/src/commands/sidecar.rs`

**Evidence.** The respawn budget was a 30 s sliding window, so any crash spaced >30 s reset the counter and the watcher respawned llama-server forever without ever setting `errored` — no recovery affordance surfaced and the D7 log cap was defeated.

**Status.** **fixed** — the budget now counts consecutive respawns that each died before `MIN_HEALTHY_UPTIME` (120 s); a durable child resets the streak (`next_attempts` pure fn, unit-tested). Once the budget is exceeded `errored` is set as before.

### I68 — Sev4

`src-tauri/src/db/audit_events.rs`

**Evidence.** The cross-session insights read shipped the entire `audit_events` table over IPC though only `ai_warning`/`ai_alert` rows are consumed.

**Status.** **fixed** — `WHERE kind IN ('ai_warning','ai_alert')` narrows the query (~4× less JSON at 10k rows); `list_all` → `list_ai_distractions_all`, but the Tauri command name is unchanged so the IPC/TS contract is untouched. The SQL twin of TS `isDistraction` is commented at the query.

### I69 — Sev3

`src-tauri/src/lib.rs`

**Evidence.** The corrupt-DB recovery dialog asserted re-pairing was required and never mentioned the friends-backup import — wrong at the exact moment a friend loses their list.

**Status.** **fixed (copy)** — the dialog now names Settings → Identity → Import friends as the restore path if a backup exists, otherwise re-pair.

### I70 — Sev4

`.github/workflows/release.yml`

**Evidence.** A half-built draft (one platform's artifact missing from `latest.json`) could be published, stranding every friend on the missing platform with no update path and a false "you're on the latest".

**Status.** **fixed** — the draft verifier fails closed unless `latest.json`
contains signed `darwin-aarch64`, `windows-x86_64`, and `linux-x86_64` entries
whose URLs resolve to assets on that draft, and unless the release also carries
a DMG, NSIS setup EXE, and AppImage. On failure it stamps the draft title
"INCOMPLETE, DO NOT PUBLISH" (the job needs `contents: write` to read/edit a
draft). The dedicated publish workflow repeats those checks, also requires
successful CI for the exact tag commit on `main` and a successful latest
`release.yml` run whose `head_branch` is the exact tag and whose `head_sha` is
that commit (so an upload followed by a failed exact-AppImage smoke cannot
publish), and is the documented path that changes the draft to published.
**Operational controls:** on 2026-08-15, the repository configured its
`release` environment with `scotej` as required reviewer, enabled immutable
releases, and added an active `v*` tag rule restricting creation/update/deletion.
Its sole `Always` bypass entry is
`RepositoryRole 5` (admin), used by the owner-scoped `RELEASE_PAT`; no Write,
Maintain, team, or integration bypass may be added. GitHub hides
`bypass_actors` from the workflow's read-only ruleset response, so the gate
verifies scope and rule types while an admin must periodically verify the actor
list. This sole-owner configuration is not independent two-person approval.

### I71 — Sev2

`src/features/updater/updaterStore.ts` + `src-tauri/src/commands/system.rs`

**Evidence.** Issue #77: an app opened straight from the mounted `.dmg` runs under macOS App Translocation (read-only bundle), where `update.install()`'s rename-into-place can never succeed — every launch re-downloaded the installer, offered "Restart now", and failed with the generic install toast. The one documented install step (drag to Applications) is exactly the one this path skipped, and the updater had no idea.

**Status.** **fixed** — new `system_install_context` command (translocation via exe-path component, read-only volume via `statfs`; fail-open) consulted after a check finds an update: an unswappable bundle sets a new process-permanent `blocked` status _before_ any bytes move, and the banner + Settings → About replace the doomed Restart with move-to-Applications guidance. Verified live: dev binary on a read-only DMG against the real v1.7.0 release showed the blocked row. Windows/NSIS unaffected (always updatable).

### I72 — Sev1

`src-tauri/src/commands/models.rs`

**Evidence.** Every model download failed at the picker's preflight with "…The model manifest may be stale." for every catalog entry. `model_head_check` populated `content_length` from `reqwest::Response::content_length()`, which is the body's size hint — an HTTP/1.1 HEAD response body is always empty (hyper decodes it as zero-length regardless of headers), so every probe reported 0 bytes and the size gate rejected all six entries. The manifest itself is current: the raw `Content-Length` (and `x-linked-etag` = pinned sha256) at every pinned revision still matches.

**Status.** **fixed** — read the `Content-Length` response header instead; in-module regression test against a local HEAD server; live-verified that all 10 catalog files (6 model + 4 mmproj — the three Gemma quants share one projector) report header sizes byte-identical to the manifest. Git history dates the break to the picker's birth: the size gate, the `content_length()` call, and the no-http2 reqwest dep all landed in one commit (af2987d, V2-P2) and never changed, and the zero-length HEAD decode is server-independent — so no catalog download has ever passed this preflight, and the downstream GET/verify/resume path has never run end-to-end in a shipped build (first real install is its true test). First user report 2026-07-26.

### I73 — Sev1

`src-tauri/src/commands/sidecar.rs` + `src-tauri/src/commands/engine.rs`

**Evidence.** In-app llama-server spawn has never worked in any build. `shell().sidecar("binaries/llama-server")` resolves `<exe_dir>/binaries/llama-server` (tauri-plugin-shell 2.3.5 joins the full configured string against the exe dir), but tauri-build (dev) and the bundler (release) both strip the directory prefix and the triple, placing the file at `<exe_dir>/llama-server` — verified in `target/debug/` and in the installed `StudyVis.app/Contents/MacOS/`. Every `sidecar_start` failed with `spawn llama-server: No such file or directory`, surfaced as "AI failed to start:" / "AI model crashed". The plugin has been pinned at 2.3.5 since V1-P1, so this is a day-one bug, not a regression; it sat behind I72 (downloads never completed), which is why the first user report of both landed the same day (2026-07-26 — the on-disk `llama-server.log` from that attempt is a 0-byte file: the child never ran).

**Status.** **fixed** — sidecar binaries now resolve to absolute paths and spawn via `shell().command()`: bundled probe at `<exe_dir>/llama-server(.exe)` (size-gated), then a managed install under `data_dir/engine/<tag>-<triple>/`. When neither resolves, `sidecar_start` auto-installs the pinned llama.cpp b9095 release asset (SHA-256-verified; pins lockstep-tested against `scripts/fetch-llama-server.sh`; tar.gz/zip unpacked flattened + filtered), gated by the new `engine_auto_install` setting (default ON) with `engine_info`/`engine_install` commands and a Settings → AI "AI engine" row (status/progress/Reinstall). `build.rs` writes a debug-profile-only placeholder so fresh checkouts compile without the fetch script; release-profile builds still hard-fail. Windows spawn failures name the VC++ redistributable when `vcruntime140.dll` is absent. Verified live on macOS: the installed bundle's binary spawns via the exact fixed resolution (`--version`, Metal init, exit 0), the placeholder build compiles and launches, and the pinned archives download, hash-match, extract, and run on this machine. The in-app GUI walk (Settings row + session start) is user-walked — the dev binary's keychain prompt blocks machine-driving it.

### I74 — Sev2

`src/features/friends/presence.ts` + `presenceRelay.ts` + `src/lib/nostr/`

**Evidence.** A mutually added friend showed permanently offline on BOTH ends whenever a STUN-only WebRTC datachannel could not form between the two networks (symmetric NAT / CGNAT / strict firewall — no TURN ships, ARCHITECTURE §4). Heartbeats only rode datachannels; trystero fires no callback on a failed ICE attempt (it silently re-offers forever), and offline ContactCard pairing (§5.1) removed the last step that ever proved the P2P path worked — so the failure was invisible end to end, with every relay reachable and both apps running. Presence, invites, and sessions all share the broken leg; presence was just the visible symptom.

**Status.** **fixed** — relay-carried presence: sealed ephemeral Nostr events (kind 20001, new `studyvis:presence-relay:v1` tag/key derivations pinned in topics.test.ts) published every 30 s to the pinned relays over an owned reconnecting socket pool; no `since` filter and `limit: 0` (the #47 C1 clock-skew lesson). The datachannel leg stays and now stamps `lastP2pAt`, so `presenceState()` distinguishes direct-online from relay-only "limited" (120 s settle, I54 lesson) — surfaced in the friends list as an amber "Available · limited connection" row plus a one-line hint deep-linking Settings → Network (TURN). Goodbyes keep `lastSeenAt` for "seen … ago". Sessions/invites behind the same NAT still need TURN — the UI now says so instead of lying "Offline". Old builds interop unchanged (they never see this leg). ARCHITECTURE §4/§7/§11/§14 + PLAN §2 updated; `offchain.pub` dropped from the relay pin (now rejects anonymous publishes).

### I75 — Sev1

`src-tauri/src/commands/sidecar.rs`

**Evidence.** After 1.8.0 shipped I73's spawn-path fix, on-device AI still failed to start on a real Windows install: `llama-server.exe` spawned, printed its banner (`Running without SSL`, `loading model`), then exited with `no backends are loaded` / `failed to load model` / `giving up after 4 restart attempts` (friend's `llama-server.log`, 2026-07-26 — the same day 1.8.0 shipped, the very next link in the same chain). Root cause: the pinned llama.cpp b9095 release assets are `GGML_BACKEND_DL` builds — 15 `ggml-cpu-*.dll` variants on Windows (haswell/zen4/sse42/…), `libggml-cpu.dylib`/`libggml-metal.dylib`/`libggml-blas.dylib` on macOS — that ggml `dlopen()`s at startup rather than linking. `ggml_backend_load_best` (`ggml/src/ggml-backend-reg.cpp`) globs exactly two places for those: the executable's own directory and the process's current working directory — never `PATH`/`DYLD_FALLBACK_LIBRARY_PATH`/`LD_LIBRARY_PATH`. I73's env-var prepend only satisfies the binary's _linked_ imports (`llama.dll`/`ggml-base.dll`/…), which is why the process starts at all; it never reaches the dlopen glob, so `ggml_backend_reg_count()` stays 0, `common_init_from_params` fails, and the crash-restart watcher gives up after `RESTART_BUDGET` (4) identical failures — on every bundled Windows and macOS install, not an edge case. Verified against the pinned llama.cpp b9095 source (`ggml-backend-reg.cpp:479-489`) and the actual release archives (`llama-b9095-bin-win-cpu-x64.zip`, `llama-b9095-bin-macos-arm64.tar.gz`).

**Status.** **fixed** — `spawn_llama` now also sets the child's working directory to the same runtime dir already resolved for the `PATH`/`DYLD_FALLBACK_LIBRARY_PATH`/`LD_LIBRARY_PATH` prepend (`Command::current_dir`, tauri-plugin-shell 2.3.5), since `fs::current_path()` is in ggml's search list. One code path covers both engine sources (bundled, and the managed install where `runtime_dir` already equals the exe's own directory) and all three platforms. Not runnable on this box — no cargo/node toolchain and `src-tauri/binaries/` has no fetched engine on this Linux dev host; gated by CI and the `Release prep` workflow's gate job instead.

### I76 — Sev1

`src/features/ai/sampleLoop.ts` + `captureScreen.ts` + `src/routes/Home.tsx` + `AiCategory.tsx` + `SessionView.tsx`

**Evidence.** User report: "AI capture error: getDisplayMedia must be called from a user gesture handler" firing on ordinary session starts with AI already enabled, and — because the fallout from this same failure kept killing the just-started sidecar — a separate, misleading "AI isn't running yet. Turn it on in Settings → AI" from the Ctrl+] chat dialog even though AI genuinely was on. Root cause: `sampleLoop.ts`'s `boot()` acquires the session's long-lived screen `MediaStream` via `navigator.mediaDevices.getDisplayMedia()`, but `boot()` runs from a React `useEffect` fired by state changes (session active + AI on + model chosen + camera up), never from inside a click handler. WebView2 (Windows) and WKWebView (macOS) require `getDisplayMedia()` to run inside live transient user activation on _every_ call, not just the first — the same reason the OS picker itself fires on every acquire (documented in `src/features/ai/README.md`'s "Acquire strategy", which is why V2-P9 already moved to one long-lived stream instead of a per-tick acquire) — so with no gesture in `boot()`'s call stack the call was rejected outright. Because the rejection's `DOMException` name fell outside `mapDisplayMediaError`'s handled set, it surfaced as the generic `screen_capture_unavailable` code and a raw toast instead of the intended `screen_capture_denied` recovery overlay, and `boot()`'s existing failure path tore down the sidecar it had just started. A second, compounding gap: `onCaptureError` never updated `AiStatusChip`'s runtime status, so the chip kept reading "active" after AI had silently died underneath it — matching the reporter's "I can't tell if it's on or if it's errored."

**Status.** **fixed** — a gesture-context handoff: callers that DO have a real user gesture (`TopicGateModal`'s submit when starting a session with AI already enabled; `AiCategory`'s "enable AI" toggle when a session is already active; `SessionView`'s permission-overlay retry) call the new `preacquireScreenStream()` synchronously (no `await` before it), which starts `getDisplayMedia()` inside that click and stashes the in-flight promise; `sampleLoop.ts`'s default `acquireScreenStream` runtime hook consumes that stash instead of calling `getDisplayMedia()` itself outside gesture context. An unconsumed stash (a rapid re-toggle, or a session that never reaches `boot()`) is released via `discardPendingScreenStream()`, including on `SessionView` unmount, so it never leaks a live stream or leaves the OS recording indicator lit. Separately, `onCaptureError` now carries a `fatal` flag — true for a `boot()`-time acquire failure (the loop really did tear itself and the sidecar down) vs. false for a `tick()`-time transient one (the loop keeps running) — so `SessionView` only flips the status chip to "error" on the former. Unit-tested (pending-stream stash/discard, default-runtime consumption of the stash, the `fatal` flag on both call sites); `npm run build`/`lint`/`test` all green (878 tests).

### I77 — Sev1

`src/features/session/lifecycle.ts` + `SessionView.tsx` + `tests/integration/session.test.ts`

**Evidence.** User report: "on my device I can't see the other person's camera but they can see mine" — a guest joining a friend's session never received the host's camera **or** mic, in either direction of the pair, while the host saw the guest fine. Root cause: `SessionView`'s media-acquire effect published the local `MediaStream` with a single untargeted `room.addStream(stream)`, and trystero 0.24 delivers a stream only to the peers that are active **at that instant** — `addStream` → `applyMediaOp` → `iterate` enumerates `keys(activePeerMap)` right then (`@trystero-p2p/core` `room.mjs:83`, `:494`) and queues nothing; peer activation (`room.mjs:306-314`) sets `activePeerMap` and fires `onPeerJoin` but replays no previously added local stream. The host is structurally guaranteed to lose that race: `hostSession()` derives a session topic from 32 fresh random bytes and `begin()`s the room **before** the invite is even sent, so the host's camera opens while it is provably alone and its one broadcast reaches nobody, forever. The guest normally wins it, because the session peer activates over trystero's already-open shared connection to that same friend in roughly one RTT — faster than a cold camera opens — so the guest's `addStream` lands and the host sees the guest. Two stale comments asserted the opposite of the library's actual behavior and are what preserved the bug: `SessionView.tsx` claimed `addStream` "forwards new tracks to all current peers **and to peers who join later**", and the stream-binding effect claimed "trystero replays existing peers when we register the stream callback" (`onPeerStream` is a bare assignment at `room.mjs:511`; only `onPeerJoin` sweeps, at `:506-509`, a replay our own `wrapRoom` consumes at construction). CI could not catch it: the integration bus mock hard-coded both false beliefs — its `addStream` ignored `targetPeers` and fanned out to every room, and its join + `onPeerStream` paths both replayed existing streams. Day-one defect; `trystero` has been pinned `^0.24.0` since the media path was introduced, so host→guest video has never worked in any shipped build.

**Status.** **fixed** — publishing moved into `publishLocalStream(room, stream)` in `lifecycle.ts`, which broadcasts to the currently-active peers and, in the immediately adjacent statement, subscribes `onPeerJoin` to re-send the same stream targeted at each later joiner (the pattern trystero's own README prescribes). The two calls live in one function so the "no `await` in the seam" invariant is structural: the broadcast covers who is active now, the subscriber covers who arrives later, and JS's single thread means no peer is missed or served twice — a double-add would desync trystero's FIFO pairing of stream metadata to incoming tracks. `SessionView`'s effect cleanup unsubscribes **before** `stopTracks`, so a "Try again" re-acquire can't hand a later joiner a dead stream. Both false comments replaced with the verified semantics + `room.mjs` line refs. The integration bus mock now models `activePeerMap` honestly (targeted sends honored, no join replay, no `onPeerStream` replay), and `tests/unit/session-publish-stream.test.ts` pins the contract — 2 of its 4 cases fail against the pre-fix code. **Both friends must update:** a patched host reaches an unpatched guest, but a patched guest still receives nothing from an unpatched host.

### I78 — Sev2

`src-tauri/Cargo.toml` (`tauri 2.11.0`)

**Evidence.** GHSA-7gmj-67g7-phm9 — "Tauri has an Origin Confusion Issue that Allows Remote Pages to Invoke Local-Only IPC Commands" (CVSS 8.8), affecting `tauri >= 2.0.0, <= 2.11.0`; fixed upstream in 2.11.1. StudyVis exposes a wide IPC surface (SQLite, keychain-backed identity, sidecar spawn, filesystem paths), so origin confusion is the class that matters most here rather than a theoretical one. Not found by `cargo deny`: the advisory is GitHub-Advisory-Database-only and RustSec does not carry it — it surfaced when OSV-Scanner was run over `Cargo.lock` while building the #102 supply-chain gates.

**Status.** **fixed** — `cargo update -p tauri --precise 2.11.1` (lockfile-only; `Cargo.toml` already requires `"2"`, so no manifest change). Pulled tauri-build/codegen/macros/runtime/runtime-wry/utils forward with it. Verified: OSV over `Cargo.lock` no longer reports the advisory, and `cargo deny check advisories licenses bans sources` stays green. Shipped as its own PR rather than bundled into the #102 CI branch: a Tauri bump is a Rust change that this box cannot compile, so it wants its own PR and its own full CI run. The new `.github/dependabot.yml` opens the 2.11.0 → 2.11.1 bump automatically (cargo ecosystem; `tauri*` is excluded from the routine grouping precisely so it lands as its own reviewable PR), and `maintenance.yml`'s weekly OSV scan keeps reporting it until the bump lands. Nothing in the pinned-ignore list of `src-tauri/deny.toml` suppresses it.

### I79 — Sev1

`src-tauri/src/macos_display_capture.rs` (new) + `src-tauri/src/lib.rs` + `src/features/ai/sampleLoop.ts`

**Evidence.** User report (issue #94): "AI does not work on macOS when it's enabled, model does not load into machine." AI is dead on macOS end-to-end, and the diagnostic log makes it look like the engine is at fault: `llama-server.log` shows a clean model load and four successful `/v1/chat/completions` (that run is the V2-P2 **benchmark**, which never touches screen capture) followed by bare `[event] terminated code=None` lines with no stderr at all — a child killed within milliseconds of spawn, before it could print its banner. Root cause is upstream and not the sidecar: since macOS 13, WebKit resolves `getDisplayMedia()` either by its own default action (when the app implements **no** capture delegate) or by the private `_webView:requestDisplayCapturePermissionForOrigin:initiatedByFrame:withSystemAudio:decisionHandler:` delegate — and it **denies the request outright** when the app implements the public `webView:requestMediaCapturePermissionForOrigin:…:type:decisionHandler:` (which wry does, to grant camera/mic) but not the private one (which wry does not: tauri-apps/wry#1195 open, #1196 unmerged, an earlier attempt #1111 reverted by #1186). So every `getDisplayMedia()` in a Tauri app is rejected with `NotAllowedError` on macOS regardless of user gesture or the app's Screen Recording grant. `mapDisplayMediaError` reads that as `screen_capture_denied` and `SessionView` mounts `ScreenCapturePermissionOverlay`, sending the user to System Settings for a grant that cannot help. **I76 is superseded, not wrong** — the gesture handoff it added is a real fix and remains correct on Windows; it shipped in v1.8.1, which is the build that failed here, which is what rules it out as the cause. Compounding it, `sampleLoop.ts`'s `boot()` spawned llama-server BEFORE acquiring the screen stream, so each attempt loaded a multi-GB model and killed it on the failed acquire — the literal "model does not load into machine" the reporter saw.

**Status.** **fixed** — `macos_display_capture::install()` adds the missing private method to wry's already-registered UI-delegate class at setup (`class_addMethod`, macOS only), answering `WKDisplayCapturePermissionDecisionScreenPrompt` so WebKit shows the OS picker — the behaviour the capture path was always written against. wry keeps owning every selector it already implements; the class just gains one more, process-wide, so the V2-P7 AI dialog window is covered too. Fail-safe: a renamed selector, an unreachable delegate or a failed `class_addMethod` logs and leaves the pre-fix behaviour rather than breaking anything. The method's type encoding is built from objc2's own `Encode` impls (BOOL is `B` on arm64, `c` on x86_64) with a test pinning the shipped arm64 signature, and a second test pins the selector spelling — the earlier upstream attempt shipped `ForSecurityOrigin` and silently did nothing. Separately `boot()` now acquires every screen stream BEFORE starting the sidecar, so a denied or cancelled capture costs nothing and a failed spawn releases the streams; two unit tests cover both directions. Not machine-walked: this repo has no macOS GUI-automation host.

### I80 — Sev4

`src/lib/nostr/pool.ts` + `tests/unit/nostr-pool.test.ts`

**Evidence.** CodeQL `js/log-injection` (alerts 51/52, medium) on the two `console.warn` calls that surface relay complaints — the OK-false reason (`frame[3]`) and the NOTICE body (`frame[1]`). Both strings are authored by the relay, and I74 added them deliberately so the relay-presence leg could not fail silently. The console is not a throwaway here: README points a friend at Settings → Advanced → Open data folder when something goes wrong, so a newline in relay text forges log lines that read as ours, and a bidi override (`‮`) reorders what a human sees without changing the bytes. No security decision is made on log content, which is what keeps this Sev4 rather than higher; a hostile pinned relay is also already outside the friends-only threat model. Found by the CI gate rather than by a report.

**Status.** **fixed** — a module-local `forLog()` replaces the `Cc`/`Cf` Unicode classes with spaces and clamps to 200 characters with an ellipsis, applied to both sinks. Deliberately not silent swallowing: the text still reaches the log, which is the whole point of I74's diagnostic. Two tests pin it — one asserts the message survives while no control character does, one asserts the clamp — and both were confirmed to FAIL with the fix reverted. `slot.url` in the third `console.warn` is ours (the pinned relay list), not relay-authored, so it is untouched and CodeQL does not flag it.

### I81 — Sev3

`src-tauri/src/commands/ai_dialog.rs`

**Evidence.** User report (issue #97): on macOS the `Ctrl+]` AI panel renders a phantom rounded-rect outline floating around it. Measured off the reported screenshot (2x capture; panel 428x102 pt): the outline is a 1 pt black hairline over a 1 pt grey one — AppKit's two-tone window rim — tracing a rect that hugs the panel's top edge and top corners, then swings ~10 pt outside its left and right edges and ~22 pt below its bottom, with a ~23 pt corner radius against the panel's 12 pt. Those offsets are the panel's own `shadow-lg` (`0 12px 32px`): the union of the opaque panel and the outer contour where that shadow's alpha still survives 8-bit quantization (~10 pt of the 16 pt blur reach, offset 12 pt down) — which is exactly the alpha silhouette AppKit shapes a borderless transparent window from. The dialog is `transparent: true` + `decorations: false` and tao defaults `has_shadow: true`, so the window server drew its rim around the shadow halo instead of around the panel. Cosmetic only; nothing is mispositioned or unclickable. Windows is unaffected because it does not derive window shape from content alpha.

**Status.** **fixed** — the macOS branch of `toggle_ai_dialog` now calls `builder.shadow(false)`, which tao maps straight onto `NSWindow::setHasShadow` at window creation (`tao-0.35.2` `platform_impl/macos/window.rs:328`), turning off the shadow-and-rim pass that draws the phantom outline. Scoped to macOS deliberately: on Windows that same flag is what gives an undecorated window its 1 px border and Windows 11 rounded corners, and Windows shows no artifact. The panel keeps its `shadow-lg`, so the depth cue is unchanged on both platforms. ARCHITECTURE §12's flag list updated to match. Not machine-walked — this repo has no macOS GUI-automation host and the Linux dev box cannot render the app; the macOS leg of CI's `Rust` job compiles the cfg-gated line, and `deploy.yml`'s macOS installer gives the reporter a build to confirm against.

### I82 — Sev2

`src/features/ai/sampleLoop.ts` + `SessionView.tsx` + `src/lib/audit-types.ts`

**Evidence.** Issue #92: a Windows session ran 10:38 with AI features on — the report's `topic_set` row proves it, since the topic gate only runs when AI is enabled — and ended with "No focus score was recorded for this session", an em-dash for focused-time, and not one word anywhere about why. The sample loop has six branches that end a tick without a sample and say nothing: the sidecar never reaching `running`+`healthy` (it refreshes status and reschedules forever; only the crash-budget `errored` transition toasts), an inference aborting at `REQUEST_TIMEOUT_MS` (a `console.warn` and nothing else — the likeliest one here, since macOS arm64 offloads to Metal with `N_GPU_LAYERS=99` while the Windows and Linux prebuilds run `--n-gpu-layers 0`, so a vision model that fits macOS's 90 s budget on GPU can blow it on CPU every single tick), a non-2xx sidecar response, a capture error after `captureErrorReported` latched the first toast, an absent/ended face track, and every screen track gone. None of them move `AiStatusChip` off "AI watching", none write an audit row, and the focus store never sees a judgment — so `snapshotFocusForReport()` persists null score, null `focused_pct`, and null sample counts, which the report renders identically to "AI was switched off". Whatever the underlying blocker was on that machine, the app knew and discarded it.

**Status.** **fixed** — a stall watchdog in the sample loop. Every one of those branches now classifies itself as a `SampleBlockReason` (`engine_warming` / `inference_timeout` / `inference_failed` / `capture_failing` / `camera_missing` / `screen_lost`), which arms the watchdog; a standalone timer (`STALL_CHECK_INTERVAL_MS`, 15 s) — not the sample tick — then decides. The timer is the load-bearing part: an `inference_timeout` tick burns the whole `REQUEST_TIMEOUT_MS` (90 s) before it fails, so evaluating only at tick boundaries pushed the first notice to 285 s, 2.4x the two minutes the constant and the CHANGELOG promise, on precisely the CPU-only case this exists for. The window runs from the last moment the loop was demonstrably fine — boot, a resolved sample, or a deliberate pause — so break / camera-off / pomodoro-rest / battery / AI-toggled-off count as progress rather than tripping it, and an already-surfaced `errored` sidecar or a latched `screen_capture_denied` is never double-reported. `onSamplesStalled(reason)` then fires exactly once, `onSamplesResumed` re-arms it on the first sample that lands, and both are guarded on `state.stopped` so `stop()` aborting its own in-flight request is never reported as a timeout. SessionView answers on three surfaces because one was never enough: the status chip stops claiming to watch ('AI error' for the engine-side reasons, 'AI paused' for the input-side ones, which are genuinely input-absent rather than broken), a toast names the blocker (with a Settings -> AI action for the three engine-side reasons) while the session is still live and fixable, and a new LOCAL-ONLY `ai_stalled` audit row carries the short reason into the session log — which is what the post-session report reads, so the report finally distinguishes 'AI was off' from 'AI was on and never got a reading'. Two consumer-side traps found in review and closed: an outstanding stall is tracked in a ref so the battery-pause resume can't flip the chip back to 'AI watching' without a sample, and the chip resets when the effect builds a NEW loop — otherwise following the toast's own advice (switch to a lighter model) left it reading 'AI paused' for the rest of the session while samples landed every few seconds. Local-only keeps the new kind off the wire, so a peer on 1.9.x or earlier is unaffected; `deriveTopDistractions` / `statsInsights` filter on `ai_warning`+`ai_alert` and so ignore it. 12 unit tests, three of them mutation-verified to fail against the pre-fix behaviour; a `Report` story pins the reported screenshot with its explanation. Not machine-walked — no Windows host, no Rust toolchain and no GUI automation on this box.

### I83 — Sev1

`src/features/ai/modelStore.ts` + `src/routes/Home.tsx` + `src/features/session/SessionView.tsx` + `sampleLoop.ts` + `Report.tsx`

**Evidence.** Issue #92: a real 10-minute two-person session on Windows rendered a report with `Focused-time —`, "No focus score was recorded for this session.", zero `ai_*` timeline rows — and, directly beside all that, "No distractions detected. Nice work." **Root cause: `useModelStore` is never hydrated outside Settings → AI.** `hydrate()` had exactly one caller, `ModelPickerContainer`'s mount effect (`ModelPickerContainer.tsx:85`), and that component mounts only inside the Settings → AI pane. `useSettingsStore` is hydrated at boot by `ThemeProvider` (`src/design/theme.tsx:52`), so `aiFeaturesEnabled` was correctly `true` while `activeModelId` sat at its `null` initial value — and `activeModelId` gates everything: `SessionView.tsx`'s sample-loop effect returns early on `if (!activeModelId)`, so `startSampleLoop` is never called and its `onStartFail('no_active_model')` toast — the one surface that names this — can never fire; `Home.tsx`'s `handleTopicSubmit` skips the V2-P9 gesture-context `preacquireScreenStream()` on the same condition, which on WebView2 is separately fatal. So any launch where the user didn't happen to open Settings → AI ran a whole session with AI silently dead: no loop, no toast, no audit row, no log line, and an unscored `sessions` row. Cross-platform and present at HEAD — it also explains #94 ("Ai does not work on macos when its enabled"). The report then made the silence permanent: `score`/`focused_pct`/`confident_samples`/`skipped_samples` all read NULL for an AI-off session, an AI-on-but-dead session, AND a pre-003 row, so no surface could tell a deliberate choice from a malfunction, and the distractions empty state asserted a clean measurement that never happened. Five further silent-death paths found alongside it: a sidecar that spawns but never reports healthy, an HTTP error from the sidecar, a per-tick abort, and any other tick throw were each `console.warn`-only (no devtools in release builds); the live 90 s per-tick timeout was 3.3× tighter than benchmark.ts's 300 s bound, so a model could benchmark successfully — the only thing that sets `activeModelId` — and then abort every live inference forever; an unanswered screen-share picker wedged `boot()` with no timeout, and `stop()` awaits `bootPromise`, so the sidecar was never killed; the Rejoin path and the camera/mic "Try again" path both re-`boot()` with no gesture pre-acquire; `mapDisplayMediaError` had no `InvalidStateError`/`InvalidAccessError` case, so a missing-transient-activation refusal was filed as `unavailable` (a dead-end toast) instead of reaching the recovery overlay whose retry button IS a gesture; `resolve_runtime_dir`'s `_ => Ok(None)` still degraded to a spawn with no CWD and no PATH prepend — the exact lethal-on-Windows state I75 fixed; and a child that dies in the Windows loader spawns Ok, so it crash-loops to the restart budget without ever reaching the VC++-redist hint.

**Status.** **fixed** — (1) hydrate `useModelStore` in `Home.tsx`'s boot effect, so the persisted model is the truth from launch rather than from a Settings visit; (2) `handleTopicSubmit` + `handleRejoin` + `handleMediaRetry` all pre-acquire the screen stream inside their real user gesture, and a store still mid-hydration counts as "maybe active" (an unconsumed stream is discarded on unmount; a missed pre-acquire is fatal on WebView2); (3) a once-per-session toast when AI is on, the model store is `ready`, and no model is active — the gap where `onStartFail` could never fire; (4) `onStalled` fires once per loop lifetime after `STALL_TICKS` (3) consecutive unproductive ticks, with a distinct reason per cause (`engine_unavailable` / `engine_error` / `inference_timeout` / `unknown`) and actionable copy; paused states (break, camera off, pomodoro rest, battery) are deliberately not stalls — **superseded by I82's wall-clock watchdog before release**: a consecutive-tick count also counted the cold-start ticks that `boot()` itself documents as "gracefully skip" while llama-server loads the model, so a healthy CPU-only session toasted "the engine isn't responding" ~15-30 s in and had no resume path to take it back, and under (5)'s p95-derived bound three consecutive timeouts could run 270-900 s before the user heard anything. `STALL_TICKS` / `SampleLoopStallReason` / `onStalled` are gone; the reasons live on as `SampleBlockReason`; (5) the per-tick timeout is derived from the model's benchmarked p95 (`effectiveRequestTimeoutMs`: 3× p95, floored at 90 s, capped at benchmark.ts's 300 s); (6) `SCREEN_ACQUIRE_TIMEOUT_MS` (120 s) bounds the acquire so an unanswered picker becomes a visible retryable error instead of a permanent wedge, and a late-arriving stream is stopped rather than leaked; (7) `InvalidStateError` / `InvalidAccessError` → `screen_capture_denied`, routing to the overlay whose retry is itself the missing gesture; (8) migration **004** adds `sessions.ai_enabled` (1/0, NULL = pre-004), written from live settings at teardown, and the new `aiCoverage()` derivation gives the report five honest states — `ran` keeps the earned "Nice work", `noConfident` covers checks that ran but couldn't be read, `noChecks` names the malfunction and points at Settings → AI, `off` says AI was off, `unknown` stays cause-neutral for pre-004 rows — shared by the rendered report and the text export so a pasted copy can never disagree; (9) Rust: `resolve_runtime_dir` falls back to the binary's own directory (one of the two places ggml globs anyway) instead of `None`, and the crash-loop give-up path now carries `append_windows_dll_hint`. Tests: `aiCoverage` (8 cases incl. the pre-003 scored row and the NULL-is-not-0 rule), serializer honesty (5), `snapshotFocusForReport.aiEnabled` (3), stall notice (4 incl. streak-reset and camera-off-is-not-a-stall), `effectiveRequestTimeoutMs` boundaries (4), and a Rust 003→004 upgrade test asserting old rows read NULL. Stories: `AiOnButNoChecks`, `AiOffForSession`. **Round 2** (a 65-agent adversarial sweep over the first draft found six more): (10) `hydrate()`'s `status: 'error'` was terminal — `ModelPickerContainer` only retried on `'loading'`, so one failed models.json read (AV lock, partial write) killed AI for the whole process and reopened this very issue through a narrower door; the gate is now `status !== 'ready'` and the session notice distinguishes it (`modelListUnreadable`). (11) the footer chip read **"AI off" while AI was ON** with no model — the single on-screen signal during #92, pointing at exactly the wrong setting; new `'unconfigured'` status via a pure, unit-tested `deriveAiChipStatus()`, with `'loading'` deliberately reading `'off'` so no launch flashes it. (12) `aiCoverage`'s first cut returned `'ran'` for `confident_samples: 0, skipped_samples: k`, defended on the grounds that the #47 D5 line caveats it — it does not below `SKIPPED_SAMPLES_MIN` (3), so k of 1–2 rendered a fabricated all-clear with no caveat at all; fifth state `'noConfident'` added and the two tests asserting the old behavior **edited**, not appended. (13) `append_windows_dll_hint` probed only `vcruntime140.dll`, staying silent on a box with the C runtime but not the C++ one; now requires both. (14) `next_attempts` resets the streak on any child clearing `MIN_HEALTHY_UPTIME` (120 s), so a sidecar dying every ~2.5 min crash-looped **forever** without ever setting `errored` — the stall notice fired once and the session then ran for an hour on a dying engine; `TOTAL_RESTART_BUDGET` (12 per generation) closes it, sized so an 8-hour session dying hourly never trips while a 121 s cycle trips at ~24 min. (15) Settings → Sessions now marks an unmeasured row `not measured` when `ai_enabled === 1`. One round-2 finding was **rejected**: "`onSidecarErrored` re-arms every tick, so a flapping sidecar re-toasts forever" — `errored` is cleared only by `sidecar_start`/`sidecar_stop` (`sidecar.rs:233`/`:270`) and the watcher `return`s after setting it, so errored→running requires deliberate user action and re-notifying then is correct, as the existing test documents.

### I84 — Sev1

`src-tauri/src/db/schema_repair.rs` (new) + `src-tauri/src/db/mod.rs` + `migrations.rs` (header)

**Evidence.** User report (issue #99): "Session history and stats show blank when exiting a new session" — Settings → Sessions shows its load error, Settings → Stats the same, no session is ever recorded and no post-session report renders, while friends / identity / pairing / AI are unaffected. **Root cause: a version-keyed migration cannot reach a database whose recorded version already covers a file that was later edited in place.** `001_initial.sql` created `sessions` on 2026-05-09 (1329305, V1-P4) without `focused_pct` / `generated_at`; V2-P8 added both by amending that same file on 2026-05-11 (4caa546). A database created in that window records `schema_version = 1`, so 001 never re-runs — 002/003/004 apply on top and leave it at the current version with those two columns permanently absent. `sessions::list`, `get` and `insert` all name every column, so every one of them fails with `no such column: focused_pct`; the `friends` amendment in the same window only REMOVED a column, which SQLite tolerates, which is why nothing else broke. The 2026-07 `shipped_migrations_are_immutable` test stops the NEXT in-place edit but cannot repair the disks the two before it already diverged.

**Status.** **fixed** — `db::schema_repair::reconcile_schema` runs after `run_migrations` at every boot and `ALTER TABLE ADD COLUMN`s whatever `EXPECTED_SCHEMA` names and the disk lacks: additive only, never a drop / rewrite / type change, so it cannot lose data and is a no-op on a healthy database. Failure is logged, not fatal — a repair that can't run leaves the database exactly as it was found. Tests reconstruct the real 2026-05-09 `sessions` DDL and assert the un-repaired database fails `list` (the defect), then that insert + list + get round-trip after the repair, that pre-existing rows keep their values while the new columns read NULL, and idempotence. A drift guard compares `EXPECTED_SCHEMA` against a freshly-migrated database in both directions, so a future migration that adds a column without listing it here fails the suite.

### I85 — Sev1

`src/stores/pttStore.ts`

**Evidence.** User report (issue #156): push-to-talk latched on macOS and pressing the shortcut again could not stop it. A missing `ptt-friends-released` event leaves `active` true, which keeps the local microphone track enabled and broadcasts the transmitting state. The existing two-minute failsafe limited the eventual exposure, but every further `press()` cleared and restarted that timer while deliberately remaining active, so the user's recovery attempts extended the hot-mic window. The supplied logs contain no PTT events and cannot identify whether the release was lost in Carbon, the Rust-to-webview emit, or the frontend listener; the app-level non-recoverability is deterministic regardless of which best-effort edge failed.

**Status.** **fixed** — a second Pressed event while PTT is already active now clears the failsafe and mutes immediately. This does not turn ordinary hold-to-talk into a toggle: the supported global-hotkey backends suppress repeat Pressed events during one physical hold, so the second event denotes a new press after the previous release edge was lost. The original 120-second guard and per-session reset remain as independent fallbacks. Unit tests pin immediate recovery, stale-timer cancellation, a clean subsequent hold, ordinary press/release, and the continuous-hold window.

### I86 — Sev2

`src/features/session/lifecycle.ts` + `src/stores/sessionStore.ts` + `src/lib/db/sessions.ts` + `src-tauri/src/db/sessions.rs` + `src/features/stats/statsData.ts` + `src/stores/friendsStore.ts`

**Evidence.** User report (issue #210): after the other person left, the participant who stayed could not continue studying alone or use the existing Leave control. The room lifecycle treated zero remote peers as a local termination condition: it armed the #190 20-second disconnect timer and eventually invoked the survivor's own teardown, unmounting the active view and generating a report. Removing only that timer exposed a second correctness defect: `sessions.peer_pubkeys` is cumulative, so a 30-minute shared interval followed by a 90-minute solo tail would credit the departed friend with the whole 120 minutes and update `last_studied_with` 90 minutes late.

**Status.** **fixed** — remote membership now changes membership only; deliberate departure and transport loss both leave the survivor in the same active session until a local Leave, confirmed quit, or forced rejection. The 20-second deadline belongs only to a client that chose Leave and wants to rejoin. New session rows persist canonical per-pubkey overlap milliseconds in nullable `peer_presence_ms` (`{}` for a known-solo row), accumulated on a monotonic clock across leave/rejoin intervals and same-topic stints. `peer_pubkeys` remains the participant/session-count source. NULL, missing, malformed, partial, or invalid presence data is legacy/unknown and falls back for the whole row to the previous whole-session partner-duration interpretation; an unknown earlier stint remains unknown after merging. `friends.last_studied_with` advances monotonically when real overlap ends, using the receiver's local observation rather than the survivor's later teardown or a remote timestamp. Pomodoro hands an active timer to a sole survivor when needed and never freezes or resets merely because the remote count reached zero.

### I87 — Sev1

`scripts/linux-webkit-runtime.env` + `scripts/build-linux-webkit-runtime.sh` + `scripts/patches/webkitgtk-2.52.5-appimage-sandbox.patch` + `src-tauri/vendor/wry/src/webkitgtk/mod.rs` + `src-tauri/src/linux_media_permissions.rs` + Linux AppImage build/check paths

**Evidence.** The Linux candidate could compile and open a window while its core peer session was structurally unavailable. WebKitGTK's GTK release configuration makes `ENABLE_WEB_RTC` follow the experimental-feature umbrella but defaults `ENABLE_MEDIA_STREAM` on independently. Official distro production builds in the maintained CachyOS/Arch path leave the umbrella off, so the native probe exposed `navigator.mediaDevices` while the code behind `RTCPeerConnection` was compiled out. A Wry preference cannot restore that compile-time binding. Supplying it during construction is still the strongest boundary because it places the preference in the initial page configuration; the same compile-gated-off probe could not prove whether a later native-handle mutation would otherwise have been early enough. A live process or rendered frontend therefore was not evidence that Trystero could construct its data channel, much less exchange media with a peer. Leaving WebKit's `permission-request` signal unanswered separately denied capture, while a broad allow handler would have granted navigated external pages more authority than the app needs. WebKitGTK 2.52.5's public user-media request wrapper does not expose the requesting `SecurityOrigin` values, so the available boundary is the allowlisted current top-level WebView URI together with the app's self-only frame CSP, not independent authentication of each request origin.

**Status.** **fixed at the implementation/package level; release validation remains open** — the x86_64 AppImage now owns a private runtime revision 5: WebKitGTK 2.52.5 source SHA-256 `8a531a9abd2215936e8a8a914c077b586c0228b31d652f205286a8ec90f3364b`, librice 0.4.3 tag archive SHA-256 `4671e1835f9ab0f8d87e8d9e22b6bfb06f928aeae442841ab81881dff61e3f4b`, and the AppImage runtime portability patch SHA-256 `12a6cf019e883c9f13c84a904e7410247678dca094289124fc6b76fc4a66bb0b`. The patch resolves the packaged Web/Network/GPU subprocesses and injected bundle from `studyvis-webkit-runtime/` beside the executable, and packaged `bwrap`/`xdg-dbus-proxy` directly beside it, before native fallbacks. The build keeps the general experimental umbrella off while asserting `ENABLE_WEB_RTC`, `ENABLE_MEDIA_STREAM`, GStreamer WebRTC, librice, and bubblewrap on; packages WebKit's processes, media/sandbox helpers, exact `BUILD-MANIFEST.txt`, readable/hash-addressed inventory of all 59 upstream WebKit license/notice files, librice licenses, and applied patch; and verifies the exact AppImage's dependencies/elements. Tagged builds also emit the deterministic `StudyVis_X.Y.Z_linux-webkit-sources.tar.gz` corresponding-source archive and checksum sidecar after the exact-AppImage smoke, and both must verify before publication. The companion system-source pair carries StudyVis's source-built AppImage type-2 runtime revision 2, including exact hash-pinned type2/musl/zlib/decompression-only-zstd/libfuse/squashfuse/Meson sources and licenses, Noble toolchain/CRT provenance, build metadata, link map, and link-input hashes. Verification requires an `x86_64-linux-musl` static PIE with no interpreter or dynamic dependencies, using musl mallocng and no mimalloc; this completes the pre-SquashFS runtime's static source/notice/link closure but is not legal sign-off or a bit-reproducibility claim for the mutable Noble baseline. The entire Linux leg builds on Ubuntu 24.04: WebKit's librice ICE agent subclasses GStreamer's `GstWebRTCICE`, which exists only from GStreamer 1.22, so Ubuntu 22.04's 1.20.3 configured cleanly and then failed inside the unified build. Noble's own GStreamer 1.24.2 then broke the final link: its `gst/webrtc/webrtc_fwd.h` carries no `G_BEGIN_DECLS`, so every C++ translation unit declared `gst_webrtc_error_quark()` with C++ linkage and emitted a mangled reference that `libgstwebrtc-1.0`'s C symbol cannot satisfy. Upstream added the guard before 1.24.12 and Noble ships 1.24.2 in every pocket, so the portability patch resolves that error domain by its documented quark name instead of through the symbol. The AppImage's glibc floor is therefore 2.39, and `webrtcdsp` — absent from Ubuntu 24.04 and never loaded by WebKitGTK — is no longer in the curated GStreamer set. Vendored wry passes WebRTC/media settings into `WebView::builder()` before construction. The Rust bridge handles only `WebKitUserMediaPermissionRequest`, allowing it when the current top-level WebView URI exactly matches the app URI (plus the fixed debug URI in debug builds), denying it after external top-level navigation, and leaving other request classes untouched; because the wrapper does not expose requesting origins, the CSP's self-only frame policy is part of this boundary. CI additionally requires the first document to create a local data-channel offer and log `runtime.webrtc ready`, but that is intentionally not called a peer pass. Linux remains a release candidate until PLAN §8 records the exact draft AppImage's physical Linux↔Linux/macOS/Windows data-channel/media matrix; the external GitHub release environment, tag ruleset, and immutable-release controls remain separate publication blockers. Bundling also transfers WebKitGTK/librice advisory response and license/corresponding-source obligations from the distro to StudyVis.

**Update (2026-08-15).** The `release` environment, active `v*` lifecycle rule,
and immutable releases are now configured. The exact-draft physical Linux
candidate matrix remains the outstanding release gate.

### I88 — Sev3

`scripts/build-linux-appimage-runtime.sh` + `scripts/prepare-linuxdeploy-tools.sh` + `scripts/build-linux-system-sources.sh` + `scripts/linux-appimage-runtime-sources.tsv`

**Evidence.** A cold Linux build could abort at random on a pinned source archive that every signal curl reports said had downloaded cleanly. `--retry`'s transient set covers connection failures and 408/429/5xx; a 200 whose body arrives truncated is `CURLE_PARTIAL_FILE` (18), outside that set, so curl exited 0 without re-fetching, the short archive reached the `sha256sum` gate, mismatched its pinned hash, and killed the build. Fail-closed, so a corrupt runtime could never be packaged — but the failure wears the exact shape of a supply-chain event, which is expensive to re-triage each time it resurfaces. Observed twice on `zlib` within one PR, returning a *different* wrong digest each time (`cdab9112…`, then `298a5335…`) from a URL whose bytes still hashed to the pinned `9a93b2b7…` when fetched by hand; two digests from one immutable URL is a truncated transfer, not upstream drift. Every one of the seven pinned components is a draw from the same loop. The preview and pre-merge legs cache the built runtime, so a cache hit hides this; the tagged release leg is cache-free by policy and therefore always cold-downloads with no fallback.

**Status.** **fixed** — `zlib` now resolves from its GitHub release asset, which is byte-identical (same pinned `9a93b2b7…`) and removes `zlib.net` as the last outlier host in a manifest otherwise served by codeload, `musl.libc.org`, and GitHub releases. The three lagging fetch sites adopted the retry shape `build-linux-webkit-runtime.sh:272` already proves out (`--retry 3 --retry-all-errors --connect-timeout 30`; `fetch-llama-server.sh` uses the same idea), so a truncated transfer is re-fetched rather than hash-failed. The SHA gate is untouched and remains the authority: a retry that still mismatches aborts exactly as before, so this changes only how many transport faults reach the gate, never what the gate accepts. No pinned tuple changed, so no runtime revision bump and no license/source review. Editing `linux-appimage-runtime-sources.tsv` or `build-linux-appimage-runtime.sh` is safe against a stale cached tree only because the `studyvis-linuxdeploy-` key hashes both — `verify-linux-appimage-runtime.sh` byte-compares them and aborts rather than rebuilds, so the cache key is what forces the clean rebuild.

### I89 — Sev1

`scripts/stage-linux-appimage-webkit.sh` + `scripts/linux-pipewire-payload.txt` + `src-tauri/tauri.linux.conf.json` + `src-tauri/src/linux_pipewire_runtime.rs` + `scripts/check-linux-appimage.sh` + `scripts/linux-appimage-external-sonames.txt`

**Evidence.** The published v1.11.3 AppImage segfaulted its web process about three seconds after launch on CachyOS — the PLAN §8 reference desktop — leaving the window blank while `studyvis` stayed alive (issue #261). `libgstpipewire.so` and `libpipewire-0.3.so.0` reached the bundle through linuxdeploy's DT_NEEDED walk, but PipeWire opens its SPA plugins, its context modules, and its client configuration by name at runtime, and no dependency walk can see a `dlopen` by name. Nothing staged them and nothing pointed the packaged library anywhere, so it fell back to the paths compiled in on the Ubuntu builder — `/usr/lib/x86_64-linux-gnu/{spa-0.2,pipewire-0.3}` — which exist on no distribution that is not Debian-derived and which an AppImage never remaps. `pw_loop_new()` then returned NULL (`can't make support.system handle`), and `make_core()` in PipeWire's own GStreamer element passes it straight into `pw_thread_loop_get_loop()` without a null check. Confirmed by probing the exact shipped `libpipewire-0.3.so.0`: NULL with the bundle as-is, a valid loop with the payload present. Pointing the overrides at the *host* directories is not a fix — a 1.0.5 client loading 1.6.8 SPA plugins moved the crash from 3s to 40s. Two properties made this survivable all the way to a non-prerelease publish: `check-linux-appimage.sh` proved `pipewiresrc` resolves via `gst-inspect-1.0`, whose `plugin_init` calls `pw_init()` and never reads the plugin directory, and the Ubuntu runner supplies the very paths the bundle forgot to carry, so the artifact validates against the host it was built on. This is the failure class PLAN §8's physical matrix exists to catch, and publication no longer gates on it.

**Status.** **fixed** — the payload is staged from `linux-pipewire-payload.txt`, an explicit allowlist holding exactly the factories named by `context.spa-libs` and the modules named by `context.modules` in the packaged `client.conf`; a short list is not a degraded bundle but a broken one, because `pw_context_new()` treats every module entry as mandatory and returns a NULL that `pw_context_connect()` also dereferences. `linux_pipewire_runtime.rs` points `SPA_PLUGIN_DIR`, `PIPEWIRE_MODULE_DIR`, and `PIPEWIRE_CONFIG_DIR` at that payload relative to the running executable — the same AppImage-relative discipline the WebKit portability patch uses for its subprocesses — before any webview exists, since the web process inherits it and is what loads the plugin. A dev build has no payload beside its executable and is left alone, as is anything the user set. The overrides are set unconditionally rather than only when unset: the updater relaunches through the `APPIMAGE` path, the relaunched process inherits this environment while mounting at a *new* `/tmp/.mount_*`, and honouring the inherited value would leave it pointed at the previous mount as that unmounts — reinstating this bug after every automatic update. No extra libraries and no ABI-boundary change were needed: protocol-native's non-libc dependencies (libsystemd, libselinux, and libselinux's own libpcre2) are already packaged, and AppRun prepends the packaged libdir to `LD_LIBRARY_PATH`, so the module resolves them from the bundle on every host. Only `client.conf` is packaged — the packaged GStreamer element builds its context with NULL properties, so that is the only configuration it loads, and upstream dropped `client-rt.conf` after 1.0.x, so requiring it would pin the manifest to the builder's PipeWire version. An earlier revision of this fix packaged libselinux/libpcre2, required `client-rt.conf`, and added `libsystemd.so.0` to the external soname allowlist; adversarial review established that the allowlist entry was unreachable (the ELF audit resolves a bundled provider before consulting it) and that both extra staging requirements hard-failed `npm run build:linux` on the reference desktop, which ships neither file. The modules are packaged beside libpipewire rather than in a `pipewire-0.3/` directory of their own: `client-node` declares `protocol-native` in DT_NEEDED, the loader never searches a consumer's own directory, and Ubuntu's build carries an absolute `/usr/lib/x86_64-linux-gnu/pipewire-0.3` RUNPATH that exists nowhere on the target — so a nested layout resolves only by the accident of client.conf's load order, and `audit-linux-appimage-elf-closure.sh` rejects it outright. The validator now exercises `pw_loop_new()` and `pw_context_new()` against the packaged library with the overrides aimed at the packaged directories, which is what makes a missing payload fail on a Debian-derived builder. `pw_context_connect()` was verified against a live daemon on the reference desktop from the extracted bundle; the portal capture path itself is still a §8 row, not a CI claim.

### I90 — Sev2

`src/components/PttIndicator.tsx`

**Evidence.** User report (issue #265, macOS arm64, v1.11.3): the microphone badge on the reporter's own tile stayed lit after the push-to-talk key came back up, while the Windows peer correctly saw them go silent and could no longer hear them. Both exported archives contradict every app-level explanation. Across the whole session the store's `active` returns to false on every one of the 40 press/release pairs, `enabledTracks` drops to 0 on every release, `broadcast.sent` carries `want:false`, the watchdog's `render.selfLit` reads `false` at each heartbeat, `openViolations` stays 0, and `render.committed` — which only records a disagreement — never fires. The committed `data-ptt-active` attribute was therefore correct while the user watched a lit dot, which leaves only the one layer no record can reach: what the compositor actually painted. The badge was hidden by `opacity-0` alone, so an idle badge stayed in the paint tree as a fully transparent layer whose visible state is whatever the engine's last frame left there. The archives also show the trigger: 13 seconds of holds at roughly 7 Hz, each 16–150 ms against a 150 ms `transition-opacity`, so the accelerated opacity animation was interrupted and restarted on every edge. The exact WKWebView mechanism is not identifiable from an archive, and no in-page instrumentation can settle it — `getComputedStyle` reads the style system, not the layer.

**Status.** **fixed** — an idle badge is now `invisible opacity-0` rather than `opacity-0`. `visibility: hidden` removes the element from painting outright, so "off" stops being a transparency the compositor is free to get wrong, and no interrupted opacity transition can leave it drawn. It keeps the box, so the caption row does not reflow, and both the self and peer badges get it from the one shared component. The `data-ptt-indicator` / `data-ptt-active` / `data-ptt-scope` contract the #226 render probe reads is unchanged, as is the DESIGN-SYSTEM §6 fade. The fix is structural rather than a bet on one engine bug: it makes the reported symptom unreachable regardless of which paint path produced it. It was not reproduced locally — headless WebKit rasterizes each screenshot fresh and so cannot show a stale layer — and the reporter's confirmation on a build carrying this change is the remaining evidence. See I91 for why the archive could not name this itself.

### I91 — Sev3

`src/features/system/pttInvariants.ts` + `src/features/system/pttWatchdog.ts`

**Evidence.** Found while reading the I90 archives. `indicator.disagrees_with_store` has two clauses, and the `render.opacityLit` one can never fire. Computed style is read only when `wantStyle` is true, which `pttWatchdog` sets on one tick in ten to avoid a style recalculation every second; on the other nine `opacityLit` is `null`, so the clause is false. The invariant requires `dwellTicks: 2` **consecutive** violating ticks, and `createPttInvariantMonitor` resets `state.ticks` to 0 on any non-violating tick — so two style ticks are always nine silent ticks apart and the streak can never reach two. The attribute clause (`selfLit`) is unaffected and is what has always been doing the work. The practical cost is small, because the gap is between the store and the computed style, and I90's fault was below both; but the module documents coverage it does not have, which is the exact failure mode `pttInvariants.ts` exists to prevent.

**Status.** **fixed** — the second of the three options: the opacity check is its own invariant (`indicator.opacity_disagrees_with_store`) and dwells on *its own samples* rather than on watchdog ticks. `Invariant` gained an optional `samplesOn`, and a tick where it returns false neither counts toward the dwell nor clears it, so `dwellTicks: 2` now means two consecutive style reads — about 10 s apart under `PTT_WATCHDOG_STYLE_EVERY` — which is the right shape anyway, since a stuck-lit badge is a steady state rather than a transition. `samplesOn` is deliberately checked *after* applicability, so leaving the session still clears an open violation instead of stranding it until the next sample. The style cadence is untouched: no extra recalculation per second.

The suite is the other half of the story, because it is why this survived: the existing badge test fed a style reading on **every** tick, so it proved the predicate and never its reachability. It now asserts the new id, and three cases sit beside it — the stuck badge driven at the real 1-in-10 cadence (which fails without `samplesOn`, checked by reverting the guard), an agreeing badge staying silent across the same cadence, and the session-exit clear. `indicator.disagrees_with_store` keeps the `selfLit` clause it always ran on and is unchanged in behaviour.

### I92 — Sev4

`src/features/system/PttListener.tsx`

**Evidence.** Also found while reading the I90 archives, which contain one `store.changed` record with `cause:"reset"` in the middle of a live 4.2-second hold — a teardown that never happened. `classifyPttStoreChange` cannot tell an ordinary last-holder release from a `reset()`; the two produce an identical store transition, and the comment says so. The caller discriminates them with a wall-clock window: `handleLocalEdge` stamps `nativeEdgeAtMs` before the mutation, and the store subscriber suppresses a `reset` only if it runs within 50 ms of that stamp. Here it ran 51 ms after — the two records agree it was the release, because the edge's `heldMs` of 4164 precedes the subscriber's `holdMs` of 4215 and the edge itself recorded `activeBefore:true` — so the record survived and named a cause that did not occur. The subscriber fires synchronously inside zustand's `set`, so 51 ms is main-thread stall, and this machine was stalling: the same run carries two `timeline.gap` warnings of over five seconds while llama inference ran on battery. The window is therefore least reliable exactly when an archive matters most.

**Status.** **fixed** — the discriminator no longer uses a clock. `PttListener` holds a boolean across the `press()`/`release()` call in a `try`/`finally` and the store subscriber reads that instead of comparing timestamps, which is exact rather than heuristic: the subscriber runs synchronously *inside* the mutation, so the latch is true for precisely the changes a native edge is already recording and false for every other one, however long the main thread stalls. That synchronous-notification contract is what the latch rests on, so `tests/unit/ptt-store.test.ts` now pins it directly — `press()` and `release()` each assert the subscriber ran before the call returned. Without it a future zustand change would reintroduce the phantom `reset` silently, which is how this was found in the first place.

### I93 — Sev2

`node_modules/@trystero-p2p/core/dist/shared-peer.mjs` (upstream), worked around in `src/features/session/lifecycle.ts`

**Evidence.** Root cause of GitHub #264. When a peer's `RTCPeerConnection` reports `disconnected`, trystero's `peer.mjs` emits close 5 s later, and the handler `SharedPeerManager.register` installed is `close: () => this.clear(appId, peerId, {destroyPeer: false})`. `clear()` therefore never calls `peer.destroy()` — the only caller of `pc.close()` — and it sets `shared.bindings = {}` *before* firing each binding's close handler, so the `detachBinding` reached via the room's `proxy.destroy()` early-returns on `if (!shared.bindings[roomId]) return` and `pruneRoomOwnership`, the only code that removes our senders, never runs. The connection is abandoned open with its media senders attached and no owner. Confirmed by driving the real vendored modules in Node: after the close, `pc.closed === false`, senders attached 1 / removed 0, data channel still `open`; the idle timer is reset and never rearmed, and no offer-pool, answering-expiry, offer-expiry, `room.leave` or `onSelfLeave` path reaches it, so it survives until process exit. Two user-visible consequences: camera and screen keep transmitting to a peer the UI has reported gone (measured in `lab/scenarios/reconnect.ts`'s control — the far side decoded 31 fresh frames in 4 s while the local session sat empty), and the far side's `state.connectedPeer` keeps reading `"live"` on that still-open connection, so `createSignalHandler` drops every offer we send and the session cannot re-form.

**Status.** **fixed locally** — the pinned Trystero patch now destroys the physical peer before clearing all room bindings on a close notification (#403). That notification can follow a nonterminal disconnect, so neither recovered ICE nor presence/inbox-only usage leaves an ownerless channel blocking fresh offers. Deliberately leaving one healthy room still detaches only that binding and preserves other legitimate rooms. The session departure closer remains defensive. Integration regressions exercise the installed peer/manager/signal handler, repeated abandonment, fresh-offer processing, terminal failure and the unchanged 20 s transient hold; native-browser coverage controls the connection-state boundary rather than claiming a physical network roam. Not reported upstream yet. Related: #269 tracks AI-inference starvation that produces stalls.

### I94 — Sev3

`src/features/ai/sampleLoop.ts` (`boot()`'s extra-display acquires), `src/features/ai/captureScreen.ts`, `src/features/ai/README.md` §Multi-monitor capture

**Evidence.** Settings → AI offers "All displays", and `boot()` implements it by calling `runtime.acquireScreenStream()` once per monitor `availableMonitors()` reports. Only the FIRST of those is safe: I76 established that WebView2 and WKWebView require live transient user activation on *every* `getDisplayMedia()` call, which is why `preacquireScreenStream()` exists and why the primary acquire is made synchronously inside a click and merely awaited at boot. The extra acquires call `getDisplayMedia()` fresh, from a `useEffect` continuation, several awaits and a camera prompt after the one gesture the flow had — and that gesture was already spent on the primary stream. So on macOS and Windows, "All displays" is expected to acquire exactly one. The README's own note concedes the mechanism ("adding streams mid-session would require another picker outside the original user gesture") without applying it to the boot-time loop the paragraph above it describes.

It was also invisible. The extra-display `catch` suppressed its log line for `screen_capture_denied` — correct when that code meant only a cancelled picker, but I83 later folded "no transient activation" (`InvalidStateError` on WebView2, `InvalidAccessError` on WebKit) into the same code. From then on the expected outcome on both shipped platforms wrote nothing to the structured log, so a diagnostics bundle could not distinguish it from a single-monitor machine.

**Status.** **partly fixed; the capture behaviour is open.** The diagnostic half is closed: every extra-display outcome now records `display.acquire_stopped` keyed on the underlying DOMException name rather than the mapped code, at `warn` when the webview refused the call and `info` when the user dismissed the picker, with the target and achieved display counts beside it. The capture half is deliberately not attempted here — a second synchronous `getDisplayMedia()` inside the same click cannot work either, because the Screen Capture spec's algorithm both requires transient activation ("If the relevant global object of this does not have transient activation, return a promise rejected with a DOMException object whose name attribute has the value `InvalidStateError`") and then performs "Consume user activation with this's relevant global object" before prompting, so the first call in a gesture spends the only activation there is. Honouring the setting therefore needs a design decision (a native multi-surface capture path, or withdrawing the option and saying so) rather than a fix. Nothing regresses meanwhile: the primary stream is unaffected, the session continues, and a machine that *does* grant a second surface still composites it.

### I95 — Sev2

`src/features/session/useWrittenTimeline.ts`

**Evidence.** The #236 write-up effect depends on `timeline`, and a finished pass hands a brand-new record back through it — `onWritten` → `Report` stores it → the prop is a fresh object → the effect re-runs. Its cleanup releases the once-only latch on every such run (that release exists so React 19 Strict Mode, which tears the first effect down mid-probe, cannot strand the latch and stop the write-up happening in dev at all), and the completion guard covered only the first attempt: `if (timeline && attempt === 0) return`. So a rewrite re-triggered itself on its own output and never stopped — a full local-model pass over the whole session (up to five 120-second chunk requests), a sidecar start/stop, and a `session_timelines` upsert, on repeat for as long as the report stayed open. Reachable from the button rather than a corner: "Write it up again" renders exactly when `source` is `'mixed'` or `'observations'`, which is what a session gets whenever the model could not narrate every window — an unreachable sidecar being the common way there — and from Retry-then-success on the failed state.

**Status.** **fixed** — `createWriteUpLatch` replaces the two conventions maintained across three call sites with one object holding both: an in-flight `claim` the cleanup still `release`s (Strict Mode unchanged) and a `complete` that is permanent for its key and is set before `onWritten` fires, so the re-run that record triggers reads the key as done. Unit-tested as a sequence rather than as a claim about React scheduling — the exact replay that used to loop is a test.

### I96 — Sev2

`src/features/session/sessionTimeline.ts`

**Evidence.** `ensureSidecar` starts llama-server and only then awaits `waitForSidecarReady`, but the caller learns it owns that engine from the function's RETURN value. A readiness failure throws instead — `SIDECAR_HEALTH_TIMEOUT_MS` is 90 s, which a cold CPU start of a multi-GB vision model plus projector can outrun, and an errored child rejects immediately — so `generateSessionTimeline`'s `sidecar` local stayed null, its `finally`'s `sidecar?.startedHere` guard skipped the stop, and the engine stayed resident with the model loaded and no consumer for the rest of the process. The report itself was unaffected (an unreachable engine already falls back to the deterministic digest and labels it), so nothing surfaced. The module's own header says ownership follows `benchmark.ts`, whose `finally` is explicit about exactly this case: stop "even on startSidecar / waitForHealthy / chat-completion failures, so a partially-initialised sidecar can't leak past benchmark exit". A resident engine also makes the updater's install worse — the reason `sampleLoop`'s `stop()` logs a failed sidecar stop at all.

**Status.** **fixed** — released where ownership is known, inside `ensureSidecar` on the way out, sharing one `releaseSidecar` with the success path so the session-active guard cannot drift between them. Regression-tested both ways: an engine this pass started is stopped, one that was already running is not.

### I97 — Sev3

`src/features/updater/updaterStore.ts`

**Evidence.** `check()` returns a plugin `Update`, which extends `Resource` — a handle on a Rust-side resource, and after a download on the staged bytes too. `checkNow` has four exits once it holds one and only two treated it as owned: `ready` keeps it as `pending` for `install()`, and the I71 blocked path closes it with a comment saying why. A failed download (a dropped connection on the six-hourly background check) and a session starting during the check both returned without closing, while the store set `pending: null` and called that "nothing staged". Neither freed until process exit.

**Status.** **fixed** — one `discard()` for all three abandonment paths, so a later exit added here inherits the release rather than having to remember it. Both existing tests already asserted `pending` was null and now also assert the handle behind it was closed.

### I98 — Sev3

`src-tauri/deny.toml`

**Evidence.** Three open Dependabot alerts on `src-tauri/Cargo.lock` that the repo's own `Supply chain` job stayed green on. Chasing the discrepancy turned up two separate causes, one benign and one a real hole in the gate:

- **`nix 0.19.1`** (GHSA-wgrg-5h56-jg27 high, GHSA-76w9-p8mg-j927 / CVE-2021-45707 medium; `getgrouplist` out-of-bounds write, fixed in 0.20.2) is a **false positive against the shipped product**. It is reached only through `battery 0.7.8`, on the BSD targets `battery` uses `nix` for: `cargo tree --locked -i nix@0.19.1 --target <t>` prints nothing for any of `x86_64-unknown-linux-gnu`, `aarch64-apple-darwin` or `x86_64-pc-windows-msvc`, and resolves only under `--target all`. cargo-deny is right to stay quiet — `[graph].targets` scopes it to the three release triples for exactly this reason. Dependabot reads the lockfile with no target filter and cannot draw that distinction.
- **`glib 0.18.5`** (RUSTSEC-2024-0429, alias GHSA-wrw7-89jp-8q8g) **is** in the Linux artifact, via `tauri 2.11.5 → tray-icon → libappindicator → gtk 0.18.2 → atk → glib`, and it was passing the gate for the wrong reason. The advisory is `informational = "unsound"`: an out-pointer passed as `&p` instead of `&mut p` to a variadic C function, which recent rustc versions optimise away entirely, so `VariantStrIter`'s `Iterator` impls dereference NULL. cargo-deny's `[advisories].unsound` field was never set here, and its default is `workspace` — unsound advisories fail **only** for direct workspace dependencies. In a Tauri graph, where all but a handful of 629 packages are transitive, that silently exempted nearly the whole dependency tree. The file's own stated policy ("everything else fails the build … so a NEW advisory still turns the build red") was therefore untrue for the one advisory class that describes memory unsoundness in shipped code.

**Status.** **fixed** (2026-08-28) — `unsound = "all"` is now set explicitly beside the deliberate `unmaintained = "workspace"`, with a comment on why the two get different scoping: an unmaintained transitive crate is a fact about someone's release cadence, while an unsound one can crash the binary regardless of where it sits.

Turning it on immediately proved the point — the gate caught **two further unsound advisories nobody knew were in the shipped graph**, both trivially fixable:

- **RUSTSEC-2026-0190**, `anyhow 1.0.102` (beneath `tauri`): `Error::context` followed by `Error::downcast_mut` builds a `&mut` from a borrow chain containing a shared reference, which Miri rejects as UB. Fixed by `cargo update -p anyhow --precise 1.0.103`.
- **RUSTSEC-2026-0221**, `event-listener 5.4.1` (via `notify-rust`/`zbus`/`async-broadcast`, i.e. the notification plugin): `StackSlot` lets `!Send` tags cross thread boundaries. Fixed by `cargo update -p event-listener --precise 5.4.2`.

Both are semver-compatible patch bumps, lockfile-only, and `THIRD-PARTY-NOTICES.{txt,json}` plus the `src-tauri/resources/` copies were regenerated for them (same licenses, same license-file hashes — only the version, download URL and source checksum move).

Only **RUSTSEC-2024-0429** (glib) is pinned in `ignore`, with a reason, in the same style as the quick-xml pair: glib 0.20 cannot be reached from this repo because the whole gtk-rs 0.18 stack is pinned beneath tauri's tray-icon. Drop the entry when tauri moves its GTK stack; cargo-deny flags a non-matching entry, so it cannot rot there.

`nix` needs nothing. `battery` is a real dependency (V2-P5 battery awareness, ARCHITECTURE §8) and replacing it would be a cross-platform swap, not a security fix. Same recording purpose as [I19](#i19--sev4) on the npm side: the scan result should not have to be re-derived each time the security tab is opened.

**Rechecked 2026-10-11.** The three release-target graphs still exclude the
affected `nix`; `glib` remains a real Linux advisory under the existing pinned
exception. The `quick-xml` exceptions also remain, but their exposure is not
solely build-time: Windows notifications use XML escaping without the vulnerable
parser, and macOS restart reads the trusted app bundle's `Info.plist`. Bundling
also parses local XML. No peer-supplied XML reaches those parsers. Keep
`unsound = "all"` and the exact advisory exceptions so new findings still fail.
Dependabot's `nix` alerts are dismissed as unused by the release targets;
its `glib` alert is dismissed as tolerable risk with the actual unsoundness
recorded, not as a false positive.

### I99 — Sev2

`src/features/session/useWrittenTimeline.ts` + `src/features/session/Report.tsx`

**Evidence.** `if (hasStoredWriteUp(timeline) && attempt === 0) return` (`useWrittenTimeline.ts:174`) treats any stored row as final, but a rejoin reuses the session topic — `join.ts:81` computes `continuesEndedSession` from `previousSession.sessionTopic === sessionTopic`, and the explicit Rejoin button inside `REJOIN_WINDOW_MS` (`lifecycle.ts:885`) does the same — so stint 2 appends to the same journal file and the same `session_timelines.session_id`. The row written for stint 1 therefore suppresses regeneration forever, while the summary, score and audit timeline beside it merge both stints. `db/session_timelines.rs:48-49` documents the opposite intent verbatim: "a rejoined session ends twice, and the second write-up spans both stints." The upsert supports it; nothing calls it.

There is no UI recovery on the path where it matters most. `Report.tsx:854` gates "Write it up again" on `sourceNote && onRewrite`, and `writtenSourceNote` (`reportSerialize.ts:76`) returns `null` for `source: 'model'` — a fully model-written stint 1 gets no button at all. The guest path has no 20 s bound either: accepting a fresh invite to the same room from the report is the same `continuesEndedSession` branch.

**Status.** **fixed** — a stored write-up whose `generated_at` predates the session's own `ended_at` is stale by construction, so the guard regenerates instead of standing down. An ordinary write-up runs after the session ended and is never stale; a regenerated one is stamped later than the end that made it stale, so this cannot loop, and the completion latch is a second stop either way. `Report` now passes `started_at` and `ended_at` down for this and for [I101](#i101--sev2). Pinned as the pure predicate it is.

### I100 — Sev2

`src-tauri/src/commands/sessions.rs` + `src/features/session/useWrittenTimeline.ts`

**Evidence.** `sessions_delete` removes the rows and unlinks the journal, and its comment is explicit that ordering the two that way means "a failure can only ever leave an orphaned journal … never a narrative whose evidence is already gone." A write-up already in flight breaks that guarantee from the other side. `session_timeline_save` (`commands/sessions.rs:172`) upserts with no existence check, `008_session_timelines.sql` declares no foreign key, and the pass is deliberately detached on unmount (`useWrittenTimeline.ts:249`, "an in-flight write-up keeps running and still persists") holding the parsed journal in memory (`sessionTimeline.ts:437`, `input.journal ?? await readObservations(...)`), so unlinking the file does not stop it.

Open a report, leave while the section reads `generating` — a sidecar start plus up to five 120 s chunk requests, so minutes — then delete that session from Settings → Sessions. Tens of seconds later the detached pass writes the model's account of it back. The row is unreachable from any report (`sessionsGet` returns null and the page renders `strings.report.notFound`) and removable only by clear-all. Same class for `sessions_clear_all`.

**Status.** **fixed** — the upsert is now `INSERT … SELECT … WHERE EXISTS (SELECT 1 FROM sessions WHERE id = ?1)` and returns whether a row was written. The `WHERE` is also what makes it parse: SQLite cannot tell an UPSERT's `ON` from a join's after a bare `INSERT … SELECT` and documents a WHERE clause as the disambiguator. The command discards the outcome deliberately — the user asked for the session to be forgotten and the write-up lost the race, which is the direction that race should go. Mirrored verbatim into the lab's SQLite layer per its fidelity rule, and covered by two Rust cases including a delete landing mid-write-up.

### I101 — Sev2

`src/features/session/sessionJournal.ts` + `src/strings.ts` + `src/features/session/Report.tsx`

**Evidence.** `windowObservations` anchors minute 0 on the first recorded check — `const anchor = sorted[0].ts` (`sessionJournal.ts:262`) — while the section's own help line says "Times are counted from the start of the session" (`strings.ts:946`) and the audit timeline directly beneath it anchors on `sessions.started_at` (`Report.tsx:504`). Two adjacent sections of one report therefore give the same wall-clock instant two different origins, and "Copy report" reproduces both (`reportSerialize.ts:205-222`).

The offset is not hypothetical. The sample loop is paused while the camera is off and during a synced pomodoro rest phase (`SessionView.tsx:1321-1324`), recording is re-read per check so enabling it mid-session starts the clock there (`sessionJournal.ts:197`), and on a CPU-only machine the first *resolved* check is minutes after the session actually started. A session begun with the camera off for twenty minutes labels its first entry "0 min" against an audit row reading 20:00.

**Status.** **fixed** — `windowObservations` takes the session start and anchors on it, plumbed through `SessionTimelineInput`. A missing or impossible value (no row, or clock skew putting the start after the first check) falls back to the old anchor rather than emitting negative minutes. Pinned end to end through `generateSessionTimeline`, control included, and confirmed to fail without the fix.

### I102 — Sev3

`src/features/session/SessionView.tsx` + `src/features/session/sessionJournal.ts`

**Evidence.** `recordSampleObservation` is called with `useSessionStore.getState().sessionTopic` and `...declaredStudyTopic` read at callback time (`SessionView.tsx:1332-1335`), and stamps the entry with `activeRuntime.now()` rather than the sample's own time (`sessionJournal.ts:191-202`). The call sits deliberately ahead of the `context.signal.aborted` gate — "a teardown that has already aborted must not cost the account of what happened" — so it runs for a sample that resolved after the loop stopped, which is the intended behaviour.

`sessionStore` keeps `sessionTopic` through `status: 'ended'` and only replaces it in `begin()`, so the ordinary late sample still files correctly. If a new session has already begun, though — accepting an invite from the report needs one click — the observation lands in the new session's journal carrying a timestamp inside the new session's window, and the write-up narrates the previous session's screen as part of this one. It also drags the I101 anchor backwards for that session.

**Status.** **fixed** — `ScoreEventsDispatchContext` now carries the `atMs` and `topic` the tick was ISSUED with, and `SessionView` captures the session topic once when the loop is constructed rather than reading the live store from inside a callback that deliberately outlives teardown.

### I103 — Sev3

`src/features/session/useWrittenTimeline.ts`

**Evidence.** The generation gate is `if (!settings.aiFeaturesEnabled || !modelId)` (`useWrittenTimeline.ts:212`). `sessionTimelineEnabled` has exactly one non-settings reader in the tree — the recording path at `sessionJournal.ts:197` — so the half of the feature the toggle names second still runs when it is off. Its help text covers both halves ("Records … then turns it into a minute-by-minute account in the session report") and the v1.12.0 CHANGELOG promises only that existing write-ups stay readable.

Reachable whenever a journal exists with no stored row: a write-up that failed because the engine was unreachable leaves exactly that. The user then turns the feature off, later opens that session from Settings → Sessions, and the report starts llama-server, loads a multi-GB model into RAM and runs up to five chunk requests on an explicitly disabled feature.

**Status.** **fixed** — `sessionTimelineEnabled` gates generation as well as recording, with its own blocked message: the setting to change is not the AI toggle, so the copy says which one. Existing write-ups stay readable either way, which is what the release notes promise.

### I104 — Sev3

`src/features/session/sessionTimeline.ts`

**Evidence.** `mergeWithFallback` (`:336-351`) counts a window uncovered unless a written entry fully contains it, then concatenates the written entries with the fallback digests and sorts — without re-applying the overlap trim `normalizeSegments` performs at `:218-229`, whose own comment is "Overlaps read as contradictory time ranges in the report." The model's response schema constrains the integers, not the window boundaries, so a clamped entry need not be boundary-aligned.

A 90-minute session gives `windowMinutesFor` a width of 2, so windows are [0,2), [2,4) and so on. A model entry of [0,3) leaves [2,4) uncovered, and the report renders "0–3 min" immediately above "2–4 min", double-counting minute 2. Unreachable below 60 minutes, where the width is 1 and every clamped entry is boundary-aligned (`MAX_WINDOWS` is 60, so width exceeds 1 only once the span reaches an hour).

**Status.** **fixed** — the trim is extracted as `sortedWithoutOverlap` and run over the merged list as well as the normalized one, so the two producers cannot contradict each other. Pinned with a model entry that straddles a window boundary on a session long enough to widen the windows, and confirmed to fail without the fix.

### I105 — Sev3

`src/features/system/pttInvariants.ts` + `src/features/system/pttWatchdog.ts`

**Evidence.** `resetDwell` is implemented as `states.clear()` (`pttInvariants.ts:511-513`). That deletes the whole `InvariantState`, including `emitCount` and `lastEmitAtMs` — the two fields the ordinary clear path at `:431-435` says must survive: "the backoff ladder is per-invariant-per-session, not per-episode. Resetting them let a flapping predicate re-enter at full rate." `resetDwell`'s own comment two lines above is careful that the *budget* is untouched, which is exactly the outcome the ladder reset then defeats. `pttWatchdog.run` calls it on every recorded `timeline.gap` (`pttWatchdog.ts:174`), so every main-thread stall drops every invariant back to rung 0.

Measured against the real `createPttInvariantMonitor`, one simulated hour of 2 s ticks with a single continuously stuck hold:

| run | violations | budget left |
| --- | --- | --- |
| no stalls | 14 | 26 |
| one `resetDwell` per minute | 40 | 0 |

The stalling profile is the one the I92 archive describes: two `timeline.gap` warnings of over five seconds while llama inference ran on battery. Once `PTT_INVARIANT_BUDGET` is spent the monitor emits `budget-exhausted` once and is silent for the rest of the session, including every `cleared` — so the machine most likely to have a real PTT fault is the one whose archive stops carrying evidence, which is the failure #226 built this module to end.

**Status.** **fixed** — `resetDwell` zeroes `ticks`, `firstAtMs` and `open` per state, exactly as the ordinary clear path does, so `emitCount` and `lastEmitAtMs` survive it. The regression test measures the budget across a simulated hour of one stuck hold rather than asserting an implementation detail: a healthy run leaves most of the budget, and one reset a minute used to exhaust it.

### I106 — Sev3

`src/features/system/pttWatchdog.ts`

**Evidence.** `gap` is constructed only when `overdue && gapCount < PTT_WATCHDOG_GAP_MAX_RECORDS` (`:154`), and `resetDwell()` is gated on `if (gap)` (`:174`). One constant therefore serves two unrelated jobs: capping log volume, and enforcing the correctness rule stated at `:170-173` — "a gap means the ticks either side are not consecutive, so dwell streaks built across it would be fiction." `gapCount` is zeroed only by `resetSession()` on a room change, so past the twentieth gap in a session the guard stops permanently.

From then on the monitor can emit an `error` reading `ticks: 2, dwellMs: 6000` for two samples six seconds apart with the app frozen in between and nothing observed. Worse, the same condition suppressed the `timeline.gap` record, which is the one signal this module's own reading guide requires before a reader may treat a window as unattributable ("Claim NOTHING about that window"). The archive states a conclusion it cannot support, on a stalling machine.

**Status.** **fixed** — the dwell restart is keyed on a tick being overdue, never on whether its `timeline.gap` was recorded. The record cap keeps its own job. Pinned by driving the real watchdog past `PTT_WATCHDOG_GAP_MAX_RECORDS` gaps and asserting both that the records stop and that the violations do not start.

### I107 — Sev3

`src/stores/pttStore.ts`

**Evidence.** `press()`'s second-source branch appends to `heldSources` and returns without setting `active: true` (`:92-95`). That is right while a hold is live, but `MAX_HOLD_MS` deliberately leaves `awaitingRelease` latched with `active: false` (`:98-106`), and in that state a joining source is added to a hold that transmits nothing. `release()` clears the latch only when the last source goes (`:117-121`), so releasing the joiner leaves the original held.

On Linux the on-screen hold-to-talk control renders for every session (`SessionView.tsx:255`, `showLinuxHoldFallback` keys on the platform alone) and the native global shortcut also registers there — `apply_ptt_friends_registration` (`system.rs:443`) carries no platform gate — so X11 has both. A native hold whose release edge is lost (I85's premise) or held past 120 s latches the failsafe state; every subsequent click of the button then joins and leaves a dead hold. Nothing transmits, and because `data-ptt-hold` and `aria-pressed` both read `active` (`SessionView.tsx:2263-2265`) the button renders un-pressed with the label still "Hold to talk", so there is no feedback either. Only pressing the native key again recovers it. Wayland, where the button is the sole source, is unaffected.

**Status.** **fixed** — a press joins an existing hold only while it is LIVE. After the failsafe it starts a fresh hold owned by the new source and drops the expired ones, so their own release no-ops and releasing this one ends the hold for good. Three cases pinned: the revival, the late release from the expired source, and a second source still joining a genuinely live hold.

### I108 — Sev3

`src/features/system/pttWatchdog.ts` + `src/features/system/PttListener.tsx`

**Evidence.** I92 replaced a 50 ms wall-clock discriminator with a latch, and the latch is exact — for native edges. `classifyPttStoreChange`'s `reset` branch matches any last-holder release and returns before the `touchedButton` branch at `:269-272` can be reached (`:256-267`), and `PttListener.tsx:726` suppresses that only when `inNativeEdgeMutation`, which is set true solely inside `handleLocalEdge` (`:475`, cleared `:495`). The session button calls the store directly (`SessionView.tsx:1966`, `:1977`), so nothing suppresses it.

One press and release of the Linux button therefore writes `ptt/store.changed {"cause":"reset"}` every time — a teardown record for a teardown that did not happen. That is I92's symptom made deterministic rather than stall-dependent, on the platform in release sign-off, and the emitted fields carry `previousHeldSourceCount` but not the previous sources, so the record cannot be told apart from a real `reset()`. The `touchedButton` clause is dead code for releases.

**Status.** **fixed** — the latch, since the other option misclassifies a genuine `reset()` that happens to run while the button is held. `withPttButtonMutation` lives beside the mutations it brackets in `pttStore`, is a depth counter rather than a boolean, and `classifyPttStoreChange` takes it as an explicit argument so the function stays pure and testable. The failsafe signature still wins over it.

### I109 — Sev3

`src/features/session/lifecycle.ts` + `src/features/session/SessionView.tsx`

**Evidence.** `buildLeaveHandler` awaits `useAuditStore.flushPending()` (`lifecycle.ts:608`) and then performs four more IPC round-trips before `markEnded()` — `sessionsGet` (`:657`), `sessionsInsert` (`:696`), `sessionsInsertIfAbsent` (`:718`), `markStudiedAt` (`:742`), `flushLog` (`:772`), `markEnded` (`:784`). Nothing stops the AI sample loop in that window: its handle lives in the `SessionView` effect whose cleanup runs `stop()` at `:1465-1469`, released only when `markEnded()` unmounts the view, and `lifecycle.ts` holds no reference to it.

A tick resolving in that window with an off-task verdict crossing the alert threshold reaches `useAuditStore.append` (`auditStore.ts:87-110`), a fire-and-forget `audit_event_insert` with no second flush; the `ai_stalled` watchdog path is the same. `reportLoader.ts:36` then reads `auditEventsListForSession` exactly once. The user watches an alert fire and the report's timeline does not have it, while reopening the same session later from Settings → Sessions does — so the report contradicts itself between viewings. The *during*-flush window was closed by PR #27 (`auditStore.ts:114-119`); this is the after-flush one.

**Status.** **fixed** — re-flushed immediately before `markEnded()`, which is cheap when nothing is pending. Stopping the loop first would mean the leave path reaching into ownership that belongs to `SessionView`'s effect. Pinned as an ordering rather than a microtask race: the incidental awaits after the insert were enough to hide the defect from a timing-based test.

### I110 — Sev3

`src/features/friends/contactCard.ts`

**Evidence.** `truncateUtf8` (`:53-70`) walks grapheme clusters and `break`s on the first that does not fit, so when cluster 1 alone exceeds `NAME_CAP` (32 UTF-8 bytes) it returns zero bytes and `buildContactCard` writes `name_len = 0`. Proven with a failing test against the real module: the emoji sequence "man light skin, ZWJ, heart, ZWJ, kiss, ZWJ, man dark skin" is a single 35-byte cluster and truncates to the empty string, while a 60-character ASCII name truncates to 32 as intended.

The user picks a name the app accepts — `DisplayNameStep` only requires a non-empty trim — and their offline `studyvis://add` card carries no name at all. The import side degrades rather than breaks (`ContactImportDialog.tsx:95` falls back to `copy.fallbackName`, `FriendsListView.tsx:149` to a short pubkey), so the friend is added nameless rather than wrongly named. The session hello is unaffected by construction: its cap is 192 bytes and a 64-UTF-16-unit input cannot exceed that.

**Status.** **fixed** — an empty grapheme pass falls back to code points, so the cap shortens a name instead of deleting it, and a cut inside a ZWJ sequence no longer leaves a dangling joiner or variation selector. Pinned end to end through build and parse with the 35-byte cluster above.

### I111 — Sev2

`src-tauri/src/commands/system.rs` + `src/stores/settingsStore.ts`

**Evidence.** `system_relaunch_app` (`system.rs:1015-1023`) kills the sidecar and calls `app.restart()` without consulting `SessionActiveFlag`, and its JS caller has no guard either (`settingsStore.ts:528-531`). Settings is reachable over a live session by design (`routes/Home.tsx:627` passes `onOpenSettings` into `SessionView`; `:631` mounts the overlay), and Appearance → Window style renders "Relaunch now" as soon as the style changes (`AppearanceCategory.tsx:139-147`).

Pressing it mid-session replaces the process with no confirm. `leaveBeforeQuit` never runs, so per `quitLeave.ts:1-4` the session is "silently lost: no sessions row, no report, no stats credit" — the exact loss `app_quit`, the tray Quit item and the `CloseRequested` handler are all routed around. The sibling caller settles where the guard belongs: `updaterStore.ts:268` refuses to install mid-session with a comment naming this same consequence.

**Status.** **fixed** — the command refuses while a session is active, and `Settings → Appearance` checks too so the user gets the reason rather than a rejected promise nobody handled. Both halves matter: the Rust guard is the boundary, the UI check is the explanation.

### I112 — Sev2

`src-tauri/src/lib.rs` + `src-tauri/src/commands/system.rs`

**Evidence.** `initial_ptt_ai` is registered unconditionally at boot (`lib.rs:772-775`) and is never unregistered — `system_ai_features_set_enabled` (`system.rs:848-862`) only flips the flag and destroys an open dialog, and the three other `manager.register` sites in the tree all belong to the friends combo or the rebind command. The `AiFeaturesFlag` gate lives inside the handler (`lib.rs:746`), where it stops the dialog opening but cannot un-grab an OS-level hotkey. AI is off by default on both sides (`settingsStore.ts:251`; `lib.rs:351` reads `unwrap_or(false)`).

So on a fresh install that never enables AI, `Cmd+]` / `Ctrl+]` stops reaching Safari, Finder or an editor for as long as StudyVis is running, including while it merely sits in the tray. This is the #47 B5 defect: the comment at `lib.rs:754-757` records that fix being applied to the friends combo — "a tray-idle StudyVis no longer swallows Cmd+[ system-wide" — and in the same breath justifies keeping the AI combo lifetime-registered on the handler gate, which is not the layer that does the swallowing.

**Status.** **fixed** — `apply_ptt_ai_registration` mirrors `apply_ptt_friends_registration`, applied at boot and again from `system_ai_features_set_enabled`, and the rebind path releases a combo the feature does not want. The shared-accelerator case is now symmetric in both directions: the friends side no longer assumes an AI registration exists to preserve, and the AI side declines to release a combo a live session is holding.

### I113 — Sev2

`src-tauri/src/db/sessions.rs`

**Evidence.** Crash-recovery adoption derives the recovered peer set from `kind = 'joined'` rows only (`:315-319`) and writes `local_ed_pubkey: None` (`:369`). The `joined` event is emitted exactly once per session (`SessionView.tsx:1196`) and broadcast only to the peers connected at that instant; nothing replays it. Hellos, by contrast, *are* re-sent to every late joiner (`hello.ts:175-185`), which is why the live leave path's `seenPeerEdPubkeys` is symmetric — only recovery uses the asymmetric proxy.

The later joiner is always the guest, since the host waits in the room. A crashed guest therefore holds no `joined` row for anyone but itself, so after the self-filter at `:329-331` `peer_pubkeys` is NULL and the `friends.last_studied_with` loop at `:339-346` never runs — even though the peer's identity is in the same database, under the `left`, `ai_alert` and `pomodoro_*` rows `auditStore.ts:87-106` persists with the real signer. The NULL owner is then permanent, because the upsert pins `local_ed_pubkey = sessions.local_ed_pubkey` (`:233`), which is correct and unit-tested for legacy rows: the session contributes nothing to Settings → Stats focus insights (`statsInsights.ts:170` requires a non-empty owner) and a second crash on the same topic is not reconciled (`:389` requires `local_ed_pubkey IS NOT NULL`).

**Status.** **fixed** — the peer set comes from every distinct signer in the session's audit rows, and ownership is recorded when our own signature is among them. Every row there was verified against the signed-hello binding before it was stored, so no kind is weaker evidence of presence than another. Ownership stays NULL when nothing in the session is ours — an identity restored onto another device's database — because then it genuinely cannot be proven. One existing assertion changed deliberately: it encoded the missing provenance as intended behaviour.

### I114 — Sev3

`src-tauri/src/lib.rs` + `src-tauri/src/commands/system.rs`

**Evidence.** `TrayAvailableFlag` is written only at `lib.rs:349`, `:858` and `:865`, all inside `setup_desktop`, and read at `system.rs:837`. It is therefore a boot-only latch.

On a desktop with no tray host the user hits the #263 refusal — "tray unavailable: enable a tray/AppIndicator extension before using close-to-tray" — installs the extension, watches the StudyVis tray icon appear, and finds close-to-tray still refused for the rest of the process. The refusal text names the prerequisite but never says the app has to be relaunched before the fix takes effect; the code comment anticipates the next launch restoring the stored preference, which is the behaviour, just not what the message says.

**Status.** **fixed** — the probe runs again on the enable attempt. Linux is the only platform whose answer can change while the app runs, since the AppIndicator is registered either way and only becomes visible once a StatusNotifier host is on the bus; elsewhere the flag is false only because tray creation itself failed, which a re-probe cannot undo. The refusal message is now true whenever it appears.

### I115 — Sev3

`src-tauri/src/window_layout.rs`

**Evidence.** On Windows and Linux the saved layout is sanitized against `layout.physical_rect()` with `min_scale = layout.scale` (`:262-271`), and `:302-319` applies that size unconditionally in both branches. `clamp_size` (`:167-172`) is a floor only, and `position_is_reachable` guards the position alone — the centred fallback exists precisely so a window cannot open off-screen — so nothing checks the *size* against the monitors actually present.

A 1280x800 window on a 200 % display persists as 2560x1600 physical. Drop that display to 100 %, or unplug the 2x external and boot on the laptop panel, and the next launch sets 2560x1600 on a 1920x1080 screen with the floor raised to 2048x1280 as well. Centring then puts the left edge at -320, and under the opt-in custom chrome the window-control cluster is off the right edge, which is the recovery affordance the module's reachability rule exists to protect. `rememberWindowLayout` defaults to true (`settingsStore.ts:270`).

**Status.** **fixed** — capped to the monitor it will land on, applied before the existing floor so the OS minimum still wins on a screen too small to hold it. With no reachable position the window is centred on a monitor this pure function cannot identify, so the largest present one bounds it: exact for the single-monitor and removed-external cases, and never shrinking a window that already fits.

### I116 — Sev2

`scripts/linuxdeploy-tools.env` + `scripts/prepare-linuxdeploy-tools.sh`

**Evidence.** Every Linux build began failing at `Prepare the pinned linuxdeploy toolchain`:

```
error: linuxdeploy-plugin-appimage.AppImage SHA256 mismatch:
expected a45d3e227bc7f397e9cf6bfa4c9507494efa2293357b6e86690a3de2ca992e79
got      0441769ab38009504d2678c38cd7e526955388dd30a215b4a20afaa5471652f2
```

Not a regression from any commit here — it is latent on `main` and was simply not exercised, because the installer job's steps are guarded and a docs-only commit builds nothing. The last real Linux build was 2026-08-28.

`STUDYVIS_APPIMAGE_PLUGIN_URL` points at upstream's `continuous` release, which is the only release they publish and which they rebuild on a schedule. Its assets were replaced on 2026-09-01 with no source change: the repo's last push is 2026-06-07, and `..._COMMIT` (`536b0687`) is still HEAD. The plugin's CI re-ran against an unchanged tree and re-squashed the AppImage, which moves the outer container's bytes on its own. So a hash pinned to that URL goes stale by itself, and will again. The two sibling entries do not share the problem: `linuxdeploy` and `AppRun` come from `tauri-apps/binary-releases` under fixed tags, and tauri-apps does not mirror this plugin.

The trap is the second-order one. The plugin's `ci/build-bundle.sh` fetches appimagetool from *its* rolling `continuous` tag at build time, so a rebuild can silently swap the appimagetool this project bundles and ships source for — which would leave `STUDYVIS_APPIMAGETOOL_COMMIT` describing a binary no longer in the artifact. Pasting in the observed hash would have accepted an unreviewed binary AND quietly falsified the corresponding-source delivery.

Blast radius while broken: `deploy.yml`'s Linux installer, `ci.yml`'s advisory AppImage startup smoke, and — the one that matters — `release.yml`'s Linux leg, so the next release could not be cut.

**Status.** **fixed** — re-pinned to the artifact now served, after establishing that nothing about the SOURCE moved: `..._COMMIT` is still upstream HEAD, the tarball at `..._SOURCE_URL` still hashes to `..._SOURCE_SHA256`, and the bundled appimagetool is still `8c8c91f`, read out of the artifact rather than assumed (split the squashfs off at the end of the ELF headers, `unsquashfs`, and the git version is a plain string in `appimagetool-prefix/usr/bin/appimagetool`). Only the outer container was rebuilt. Every other binary and source pin in the file was re-verified against its URL at the same time, so the next Linux build does not stop four minutes later on a different stale entry.

The same gate caught a recurrence on 2026-10-05: upstream replaced the asset
on 2026-10-01, changing `0441769a…` to `49d6a171…`. The plugin remains at
`536b0687`; its source archive and the pinned appimagetool source archive retain
their hashes. Static extraction confirms the bundled appimagetool still reports
`8c8c91f`. The pin was refreshed after that review; runtime/source revisions
and cache-key expressions remain unchanged.

`STUDYVIS_LINUXDEPLOY_TOOLSET_REVISION` deliberately did not move for those two: every source tuple the file delivers is byte-identical to r3, and relabelling unchanged corresponding source would make the archive say something untrue.

The third recurrence, on 2026-12-23, was the second-order trap. Upstream's
2026-12-01 rebuild changed `49d6a171…` to `31e9f25d…` with the plugin still at
`536b0687`, but the bundled appimagetool now reports `11d54c9`. All 18 commits
since `8c8c91f` were read (AppDir permission and `.DirIcon` checks, a logging
rewrite, ELF byte-order fixes; no new network access or executed commands; the
license file is unchanged) and the owner accepted the new version. The artifact
hash and the appimagetool source tuple moved together, and the toolset is
revision 4.

The recurrence is not fixed, because it cannot be from here — upstream publishes no immutable tag for this plugin, their newest fixed release is sixteen months older and would drag the bundled appimagetool back with it, and mirroring the artifact ourselves is a repository-owned decision rather than a build fix. What is fixed is the cost of the next one: the entry now carries the rolling-tag hazard and the three-step re-verification beside it, and the mismatch prints the procedure and says plainly not to paste the observed hash in. The gate refusing an unreviewed binary is the control working; `prepare-linuxdeploy-tools.sh`'s own header already says a mutable URL is acceptable *only* because its bytes are checked first.

### I117 — Sev2

`scripts/build-linux-webkit-runtime.sh`, `scripts/stage-linux-appimage-webkit.sh`,
`scripts/patches/webkitgtk-2.52.5-appimage-sandbox.patch`, and
`patches/@trystero-p2p+core+0.25.3.patch`

**Evidence.** In [#312](https://github.com/scotej/studyvis/issues/312), the
reporter confirmed the screenshot was taken on Linux: its local camera was
live, while the peer camera and local shared screen were blank. The uploaded
September 12 logs show a WebProcess crash on the first session, then a joined
peer and a bound screen stream in the next session. Those records establish
capture and data activity, but contain no evidence of decoded remote frames.

Native reproduction against the released AppImage identified separate failures:
Noble GStreamer 1.24.2 misassigns sending pads and delays incoming transceiver
creation, and its incoming caps omit SDP attributes required by WebKit's track
binding. Matching newer GStreamer restores receive-only and bidirectional video
and independently negotiated screen streams. WebKit's recycled-sender path also
drops the outgoing source instead of retaining and linking it after negotiation;
the expanded regression exercises a camera added after receiving remote media.

The curated payload omitted WebKit's black/silence source factories, GPU frame
conversion, and NSS's lazily loaded SRTP modules. Separately, the bundled
PipeWire 1.0.5 plugin rejects WebKit's `DMA_DRM` request: its exact upstream
format converter fails SPA negotiation, while legacy linear BGRA negotiates and
round-trips correctly. Host EGL drivers can also fail loading newer Wayland
symbols when the AppImage shadows their client library with Noble's copy.

At the JavaScript boundary, Trystero consumed one stream announcement per native
track event. A camera's audio and video could therefore consume the screen's
metadata, preventing correct delivery even with working native media. Both
released Trystero versions already include the native stream ID, so matching
that ID preserves the existing wire contract.

The first rebuilt regression reached the reverse-offer path and failed with
`Could not reuse transceiver`. Its receive-only transceiver had no codec
preferences, so the first patch substituted WebKit's unassigned VP8/Opus
capability caps; GStreamer cannot form an SDP media section from dynamic codecs
without RTP payload numbers. The recycled sender now derives preferences from
the negotiated remote m-line, replaces only its MSID, and then uses WebKit's
normal deferred link/start lifecycle.

**Status.** **in review** — runtime revision 7 pins matched GStreamer 1.28.7 and
libnice 0.1.24 sources, restores the required curated payload, fixes portal caps
and recycled sender ownership, and matches Trystero announcements by stream ID.
The maintained runtime also includes the DTLS fingerprint/certificate, Opus,
RTP, and TURN fixes absent from 1.26.11 (including CVE-2026-14935,
CVE-2026-59692, and CVE-2026-18297). Exact AppImage checks process native media
and exercise peer rendering and renegotiation. The output wrapper leaves the
Wayland client to the host EGL driver before the unchanged verified output tool
packages the artifact. Source/license/build-ID checks cover GStreamer and
libnice; only PipeWire remains distro-provided. The rebuilt WebKit regression
and PLAN §8's physical KDE matrix remain validation requirements.

### I118 — Sev2

`src/features/session/sessionOverlayRuntime.ts`, `src-tauri/src/commands/session_overlay.rs`,
`src-tauri/src/macos_floating_window.rs`, `src-tauri/capabilities/default.json`

**Evidence.** [#317](https://github.com/scotej/studyvis/issues/317): a macOS
(Apple Silicon, v1.11.3) host in a 51-minute two-person session could read
every chat message in the panel but never saw the floating notification card
while working in another app. The attached diagnostics archive holds no
`session.overlay` records at all — the runtime logged nothing on any branch, so
the archive cannot say whether a window was created, prepared or shown. By
source: the overlay is a `WebviewWindow` created from the main webview with
`alwaysOnTop` + `visibleOnAllWorkspaces`, which tao maps to
`NSFloatingWindowLevel` + `canJoinAllSpaces` only. A macOS window may not join
another app's full-screen Space without `fullScreenAuxiliary` — the exact bit
`ai_dialog.rs` applies natively for the Ctrl+] dialog (ARCHITECTURE §12) and
that Tauri's window config cannot express — so the JS-created overlay never
received it and was absent whenever the reporter's other app was full-screen.
Two smaller macOS defects sit on the same path: tao's `set_inner_size` is
`setContentSize:`, which keeps the bottom-left corner fixed, so the #228
grow-to-fit resize slid the card's top edge up under the menu bar; and every
failure branch in the runtime was a silent `catch`. Nothing in the overlay
changed between the reporter's 1.11.3 and HEAD.

**Status.** **in review** — `session_overlay_prepare` (a command hard-wired to the
overlay label, granted only to `main-commands`) applies
`canJoinAllSpaces | fullScreenAuxiliary` through the helper now shared with the
AI dialog (`macos_floating_window.rs`), awaited inside the serialized creation
step so READY/PRESENT cannot reveal an unprepared window; the runtime
re-asserts the top-left corner after every resize
(`core:window:allow-set-position`); and a `session.overlay` log scope records
creation/preparation/presentation failures, a READY watchdog and each reveal
(revision and height only, never text). Unit-tested in
`session-overlay-runtime.test.ts` (prepare ordering, prepare failure still
reveals, re-anchor after each resize, watchdog); the Rust label is locked to the
capability file by a test. Verified by source and by CI compile only — neither
CI nor this Linux host can exercise the macOS behaviour, so the reporter's
confirmation with the new log scope is the remaining check. The non-full-screen
macOS path reads correct by source and is unchanged apart from the logging.

### I119 — Sev2

`src/lib/webrtc/resilientPeerConnection.ts`, `src/features/friends/invite.ts`,
`src/features/session/SessionInviteDialog.tsx`, `src/lib/trystero/relayUrls.ts`

**Evidence.** [#325](https://github.com/scotej/studyvis/issues/325) includes
macOS and Windows diagnostics from a group whose apps showed online but whose
invites never produced a joined session peer. Both devices repeatedly logged
that an SDP exchange could not establish a WebRTC connection without TURN.
Windows later logged over 10,000 coalesced `RTCPeerConnection` constructor
failures. A reproduction using Trystero 0.25.3's real answer handler created 50
failed connections and closed none: its failure callback clears the answering
peer and cancels its expiry timer without destroying the native connection.
One pinned Nostr relay also rejected publishes because its disk was full, and
two others failed the live publish/receive check. The in-session picker marked
a failed send "Invited" and disabled retry until reopened.

**Status.** **in review** — the existing `rtcPolyfill` closes a peer after a
terminal failure, preserving the transient-disconnect hold; a real-core
regression covers repeated failures and a same-turn state change. Pending
invites retry on a recovered direct heartbeat, the picker exposes send progress
and keeps failed rows retryable, and the failing Nostr pins were replaced with
three that passed the signed ephemeral-event round-trip. The issue's observed
network still needs TURN to complete a session: both logs show no configured
TURN server, and the old public no-account endpoint failed live probes. A
physical retest with working TURN on both devices is needed to verify the
original two-device symptom end to end.

### I120 — Sev3

`src/features/system/WindowLayoutListener.tsx`, `src-tauri/capabilities/default.json`

**Evidence.** The same Windows diagnostics contain an unhandled
`plugin:window|destroy not allowed by ACL` rejection after a close request.
The main window's layout listener registers Tauri's `onCloseRequested`, whose
JS helper invokes `destroy()` after the flush callback, but the main-window
capability grants only `close`. Granting `destroy` would let that helper bypass
the Rust close handler's tray-hide and mid-session quit-confirmation decisions.

**Status.** **in review** — the layout listener no longer subscribes to the
close request, so Tauri's JavaScript helper never calls `destroy()` and Rust
remains the sole owner of the close decision. Move/resize capture remains
debounced; the removed close flush was fire-and-forget and could not guarantee
a final write during a real quit. Source-verified against the installed Tauri
API; requires a Windows packaged-app close and tray check.

### I121 — Sev3

`src/features/session/sessionOverlay.ts`, `src/features/session/useSessionOverlayBridge.ts`

**Evidence.** GitHub #351 reports that successive messages leave an older
floating chat notification visible. Each incoming note or image previously
added another item to the FIFO queue, waiting behind the older card until its
original expiry.

**Status.** **fixed on branch** — incoming notes and images share a chat
category. A newer chat replaces the previous chat in its queue position and
receives a fresh expiry. Other alerts retain their order. Queue and runtime
tests cover immediate replacement, renewed expiry, and stale layout/dismiss
events; the regressions fail with the change reverted.

### I122 — Sev2

`src/features/ai/sampleLoop.ts`

**Evidence.** GitHub #350's Windows archive records a 20,990 ms capture
overlapping 7,680 ms and 12,124 ms main-thread gaps and the peers' ICE failure.
The sample nevertheless reports only 228 ms starvation and no cadence
backoff: its overload probe starts after capture. The session remains live
until both clients explicitly leave with reason `user`; the archives do not
show a forced session end.

**Status.** **mitigated on branch** — the starvation probe spans capture and
inference, including failed captures and engine-warming exits. Inference
duration still measures the POST separately. Regression tests cover frozen
successful/failed capture, a responsive slow capture, and stopping during
capture. The frozen-capture cases fail with the fix reverted.

Slow capture operations now persist numeric stage timings for extraction,
encoding, compositing, and disposal without frame content or device identifiers.
Browser probes did not reproduce the reported 21 s stall: a 21 s JavaScript
busy loop preserved ICE/session peers, while whole-renderer suspension caused
ICE failure followed by automatic rejoin after resumption. Elapsed capture
and zero clock skew cannot establish the original cause. The reported stall
occurred while both computers stayed active on the same networks, according to
the reporter; sleep, lock, and network changes were not observed. The stall
and two-device recovery remain under investigation; these mitigations and
diagnostics alone do not prove #350 resolved.

### I123 — Sev2

`patches/@trystero-p2p+core+0.25.3.patch`

**Evidence.** A rejecting native `setLocalDescription` can fail before a pooled
peer receives its error handler. The core consumes the error but never settles
`offerPromise`; `OfferPool.checkout` and `ensureOffer` remain pending with no
offer expiry, so relay placeholders suppress subsequent announcements. Tests
execute the installed patched peer, pool, and signal-handler modules; reverting
the change reproduces the hang.

**Status.** **fixed on branch** — reject initial offer creation so checkout
closes/retries failed peers. Exhausted initialization releases its own
placeholders; late cleanup cannot clear a replacement promise or peer state.
Announcement-initialization rejections are consumed and reported through
`onJoinError`.
This is a reproduced recovery defect found while investigating #350; the
reporter's original cause remains unproven.

### I124 — Sev2

`patches/@trystero-p2p+core+0.25.3.patch`

**Evidence.** Real Chromium tests using the installed core reproduce unused
offer renewal losing every data-channel SDP section and ICE credential after
rollback. Both aged warm checkout and young returned-offer recycling can take
that path, leaving later signaling attempts unable to establish a channel.
The strategy's separate age check also reintroduces renewal if the clock crosses
the TTL after pool selection.

**Status.** **fixed on branch** — retire expired warm peers and replace returned
unused peers with fresh connections. The pool owns age rotation; encryption no
longer restarts an unused offer. Replacement-allocation failure leaves an empty
slot so owner cleanup can finish and the next checkout can retry. Claimed leases
and connected/shared peers stay
owned by their existing path. Real-browser controls produce empty offers;
patched aged/recycled cases establish connections and exchange data. Actual
module regressions cover both paths and the TTL boundary. These defects are
relevant to #350's recovery attempts, but the attached archives do not establish
that either caused the reported loss.

### I125 — Sev2

`scripts/patches/webkitgtk-2.52.5-appimage-sandbox.patch`,
`scripts/patches/gst-plugins-bad-1.28.7-webrtc-rollback.patch`,
`scripts/check-linux-webkit-media.html`,
`patches/@trystero-p2p+core+0.25.3.patch`

**Evidence.** GitHub #349's released v1.12.5 AppImage connects a data channel
but rejects the installed peer core's empty-SDP rollback when both peers publish
camera/microphone media together. The old serialized native probe misses that
collision. Accepting rollback alone leaves provisional transceiver MIDs,
generated SDP, payload numbers and outgoing sources configured prematurely.

**Status.** **candidate on branch** — runtime revision 9 restores stable
transceiver ownership and generated SDP after rollback. Sources start only when
their committed sender pads and accepted codecs exist; removed pending tracks
stay stopped. Answers retain supported offered RTP extension IDs and compatible
configuration, and later sources preserve committed per-MID mappings. Local
codec preferences exclude remote transport/SSRC identity and raw feedback while
retaining the sender's own identity and structured codec feedback.
Track removal forwards the owning transceiver's desired direction to GStreamer.
Recycled senders retain their input/FEC pad; explicit replacement identity
retires old SSRC/MSID constraints. Inactive transceivers end all owned receive
pads. EOS-gated decoder rebinding retains incoming track clients and rejects
callbacks from retired generations. Bundle-only sources require the receiving
MID in both committed BUNDLE groups. Accepted SCTP m-lines survive re-offers
before remote DCEP, and RTX maps require a known SSRC. The peer core queues
candidates with MIDs absent from the winning remote SDP while preserving native
errors for eligible candidates.

Exact AppImage rebuilds pass native compile and package
identity/license/provenance checks. Retained negative controls isolate each
follow-up rather than treating packet arrival as decoded media. The exact
`b473044` build passes camera/microphone publication, screen removal and
same-track restart but fails fresh capture: the prior restart exposes another
owned SRC pad whose decoder never receives EOS. Ending every owned pad corrects
that path. Exact `779f787` then passes the complete balanced collision/screen
sequence through a fresh 400×224 capture and legacy bundled microphones, but a
later serialized restart advertises an RTP CNAME as its stream ID. Committed
pad synchronization now prefers standard media-level MSID. A fresh unmapped
SSRC is associated through a received caps MID only when one active transceiver
accepts its payload on the same committed transport; bundle-only media must
also resolve both BUNDLE masters to that transport.

The final private identity/caps overlay on exact `779f787` WebKit passes the
complete native probe in 17.70 s without preloads. It passes 33 extracted
ownership/MSID controls and 119 real committed-pad assertions; the original
plugin fails the conflicting-CNAME negative control. Earlier combined native
pad/codec/extension/RTX controls pass 914 assertions. The permanent probe uses
the actual installed core, default balanced policy and forced opposite-order
camera/microphone offers. It retains strict video, PCM, silence/restoration,
late-screen, removal, same-track and fresh-stream assertions while both cameras
and tones continue. The even raster retains exact dimensions without VP8's
odd-height padding. Its separate VP9-preference case adds video before audio
and rejects bundled payload/codec collisions; the pinned public codec-preference
API's audio-first allocator limitation is outside the app's API usage.

Cross-engine controls expose a separate candidate-admission problem in the
reverse role: new media candidates can reach Rice before their accepted
credentials are installed. Native admission now requires the captured MID and
full credential generation to match committed SDP and successful backend
setters on the actual transport. Unbundled answers generate distinct per-media
credentials. Native local candidates are cached and restored to later SDP only
for live libnice sockets or the pinned Rice stream's retained sockets; other
opaque backends keep their original behavior. A restored candidate attribute
then exposes a codec intersection failure: the retained pad has a TCP candidate
while its preferences have UDP. Both WebKit producer filters now exclude
candidate metadata while preserving actual SDP. Captured-cap execution proves
the narrow correction and keeps codec, payload, clock, extension and explicit
MSID conflict negatives intact; rebuilt C++ execution is a separate gate.

The final private GStreamer on exact `779f787` libraries passes 914 native
pad/codec/extension/RTX assertions. Corresponding actual-source helper builds
pass 37 candidate-admission contracts and 29 local-cache contracts. Both clean GTK/Chromium roles pass all nine strict
checks per peer: advancing decoded cameras, 440/660 Hz PCM, original sender
reuse and post-media data, with app-equivalent HTML audio activation and no
preload, candidate replay or signaling barrier. The existing complete native
media sequence also passes a diagnostic WebKit caps-converter exclusion; that
preload verifies causality rather than executing the rebuilt producer C++.
The combined tuple requires its complete exact-AppImage native gate and the
physical CachyOS KDE Wayland / Linux-to-macOS/Windows matrix before sign-off.
The exact v1.12.6 commit `3e6741a` passes that native media gate in Deploy but
fails CI at the legacy fresh-screen restart: new 480×270 RTP arrives while the
receiver retains the old 640×360 decoder. Three logging-only runs on the captured
runtime pass and show input-to-terminal EOS delays of 118–193 ms. A single
controlled 500 ms delay before the old receiver's terminal EOS callback
reproduces the failure: genuine EOS enters its own decoder, a fresh binding is
rejected, then the old retirement callback runs. The incoming source now marks
its captured generation ended at its own input EOS, before terminal queue drain.
Only same-generation terminal EOS remains eligible; clients stay live, retired
samples/events are discarded, and active decoder replacement remains rejected.
This narrow C++ correction still requires a rebuilt exact-AppImage gate and the
controlled old-negative/new-positive comparison. The immutable, unpublished
v1.12.6 tag is retained; the release notes move forward to v1.12.7.
The optional native `max-compat` declined-BUNDLE control exposes a separate
local-credential/gather transition limit; it remains private and does not
weaken the app's permanent balanced probe. Constant-SSRC receiver resume and
synthetic `track.enabled` re-enable limits also remain outside the demonstrated
correction. This does not yet prove #349 resolved.

### I126 — Sev2

`src-tauri/src/commands/sidecar.rs`, `src/features/ai/benchmark.ts`

**Evidence.** GitHub #350's retained engine log shows eight historical prompt
states occupying 1,878.597 MiB before the stalled capture, with no observed
historical-state loads. The previous inference had completed and all slots were
idle. StudyVis inherits the pinned engine's 8 GiB RAM archive default. An exact
b9095 public text-model CPU A/B over 25 requests retains 303.064 MiB of archived
states by default, with RSS growth of about 306 MiB, versus no archive and about
3 MiB growth with `--cache-ram 0`.

**Status.** **fixed on branch** — the common initial/fallback/restart spawn
disables historical RAM archives while preserving active-slot KV reuse and
request-level `cache_prompt`, including cold benchmark requests. The benchmark
fingerprint invalidates timings measured under the old policy. All 25 A/B output
hashes match and current-prompt reuse remains intact; a historical-prompt revisit
requires more prefill (about 2.35 s versus 0.24 s in this small-model control).
The field archive has no host RAM/paging measurements, so the resource fix does
not establish the original stall's cause or prove #350 resolved.

### I127 — Sev3

`src/features/session/sessionOverlay.ts`, `src/features/session/sessionOverlayRuntime.ts`

**Evidence.** Renewing the visible chat also renews the queue's next expiry
timer, while queued alerts keep their original expiry. A chat at 0 s, an alert
at 5 s, and another chat at 10 s leave the chat visible until 25 s; the alert
expires at 20 s without appearing. v1.12.5 presents that alert at 15 s.

**Status.** **fixed on branch** — a renewed visible chat yields to queued
alerts while retaining its own fresh expiry. Queued chat updates stay in place
and preserve alert order. Queue tests cover multiple alerts, full capacity,
subsequent chat replacement, stale dismissal and expired alerts. A clock-driven
runtime regression verifies alert presentation, timer handoff and the latest
chat's eventual presentation/expiry; the two regressions fail without the fix.

### I128 — Sev1

`scripts/stage-windows-vc-runtime.ps1`, `src-tauri/tauri.windows.conf.json`,
`scripts/check-windows-runtime.ts`, `scripts/check-windows-runtime.ps1`

**Evidence.** The published v1.12.8 Windows NSIS installer contains the pinned
b9095 engine and all 22 upstream companion DLLs, but its PE imports require
`MSVCP140.dll`, `VCRUNTIME140.dll`, and `VCRUNTIME140_1.dll`, none of which is
bundled or installed. A clean Windows installation cannot start llama-server.
The existing error hint checks only the first two files; installer checks cover
notices without exercising the engine.

**Status.** **fixed on branch** — stage verified official Microsoft x64
redistributable files, preserve their license/provenance, and install copies
beside the engine so older system runtimes cannot take precedence. Required
Windows CI validates the dependency closure and engine/CPU-backend startup.
Preview, full release, and manual interim builds repeat those checks against
the exact extracted NSIS payload. Regression tests reject missing/wrong-arch
DLLs, incomplete provenance, changed hashes, and broken resource mappings.

### I129 — Sev3

`src/features/session/SessionView.tsx`

**Evidence.** Session note/image send callbacks await peer transport or image
validation, then update the currently mounted store. Ending the original session
and starting another during that await can insert the old message or image into
the new session's chat history.

**Status.** **fixed on branch** — capture the originating session topic and check
it again after asynchronous work before touching history. Browser permission and
file requests likewise bind their originating connection and session; stale
capture results release their tracks instead of crossing into a new pairing.

### I130 — Sev3

`src/features/ai/sampleLoop.ts`

**Evidence.** The focus request's deadline was cleared only in the request's
`finally`. A hung fetch that ignores abort retains its timer after sample-loop
teardown. The regression surfaced when mirroring kept the sidecar running for
text AI after visual capture stopped.

**Status.** **fixed on branch** — sample-loop teardown explicitly clears the
owned inference deadline. A clock-driven test holds the inference unresolved,
stops capture, and verifies released media and zero remaining timers while the
text AI engine stays available.

### I131 — Sev4

`src-tauri/src/mirror.rs` — CodeQL alerts #376 and #377

**Evidence.** CodeQL traces private certificate material from
`load_certificates` through the aggregate server result into two test GET URLs.
Both URLs are constructed solely from an IPv4 address and listener port. The
first uses HTTPS; the second downloads the public CA certificate from the
intentional HTTP bootstrap. Neither request sends a body, credentials or private
keys. The leaf private key goes only to rustls; the CA signing key stays local.

**Status.** **false positives dismissed** (2026-10-11) — independently reviewed
the complete source-to-sink paths and recorded the rationale on both GitHub
alerts. Keep the real TLS/certificate download tests and security scanning;
the desktop fingerprint comparison remains required before trusting the CA.

### I132 — Sev4

`src-tauri/src/commands/identity.rs`, vendored Wry cookie readers,
`lab/src/backend/index.ts` — CodeQL alerts #53, #268–#270, #276 and #277

**Evidence.** The nonce buffer is filled by `OsRng` before encryption; the
constant-nonce alert omits that in-place overwrite. Wry's cookie readers copy
the existing engine cookie's Secure flag into a returned representation, rather
than issuing a session cookie. Forcing the flag would misrepresent engine state.
The lab journal's existence checks can race external filesystem mutations,
but its validated hex filenames stay in lab-owned directories and its
synchronous operations cross no privilege boundary. The harness is not shipped.

**Status.** **triaged** (2026-10-11) — independently reviewed and dismissed
alerts #53 and #268–#270 as false positives. #276 and #277 are **accepted, won't fix**:
a local actor already able to mutate the harness directory can disrupt a lab
run; this does not expose the installed app. Production crypto and cookie
semantics remain unchanged, and scans still cover these files.

### I133 — Sev4

`.github/workflows/`, `.github/SECURITY.md` — zizmor and OpenSSF Scorecard

**Evidence.** The template-injection paths use literal platform matrices,
the fixed repository name or a Git-validated commit hash. The flagged token
permissions are job-scoped and required by their uploads, attestations,
publication or dispatch operations. Third-party actions are immutable hash
pins; GitHub-owned action major tags are explicitly allowed by the canonical
pinning policy. The Rust helper now pins upstream's `v1` commit with safer input
handling, retaining the explicit `1.97.1` toolchain and existing targets/components.
Scorecard's badge, fuzzing, licensing and independent-approval findings describe
deliberate friends-only, private, sole-owner policies rather than an exploit.

**Status.** **triaged** (2026-10-11) — retain scanning and record per-alert
false-positive or accepted, won't-fix reasons after checking each source and
operation. The tagged installer build now disables npm cache restore/save, and
the private-reporting policy gains its direct reporting link. Findings fixed
only by this PR stay open on `main` until merge and a real scanner refresh.
The refreshed dependency scan's retained risks are covered by I19 and I98;
the real Linux `glib` advisory remains an accepted risk, not a false positive.

### I134 — Sev3

`.storybook/preview.tsx`, `.storybook/test-runner.ts`, canvas-stream stories

**Evidence.** The installed accessibility addon rejects the removed `element`
parameter. The test runner checks reported violations but ignores addon errors
and missing results, so a configuration exception could produce a passing test
without running axe.
Canvas fixtures also stopped tracks inside a state updater ignored after
unmount, accumulating live captures across story transitions.

**Status.** **fixed on branch** — use the supported `context.include` scope
over the preview iframe body, including portaled menus and dialogs.
The runner requires a successful axe report for the matching story, with actual
result arrays and zero violations; addon errors and missing audits fail the
gate. Keep the existing timeout, rule configuration and every story covered.
Fixture cleanup stops the effect's owned stream directly, independently of
React state updates.
Verified all 370 stories with actual axe reports; injected addon errors and
an unnamed button fail the gate. A native capture sequence retires all 26
previous tracks, leaving zero live tracks after navigation.

### I135 — Sev3

Session/log components, scroll and input primitives, settings and onboarding

**Evidence.** Once I134 enabled actual axe audits, covered stories exposed
invalid live-log/list and conversation-tab ownership, a nested complementary
session-log landmark, keyboard-inaccessible
scroll regions, unnamed slider thumbs, ignored progress values, modal-menu
background focus, skipped tutorial headings and opacity-reduced text contrast.
Some primitive demos also lacked labels or the list/document context required
by their components.

**Status.** **fixed on branch** — preserve semantic lists inside named log
sections and live regions,
own only conversation tabs in the tablist, give scroll viewports keyboard
access and token focus rings, forward slider names and progress values, and
keep small action menus nonmodal. Heading and text fixes preserve the existing
tokens and layout. Demo fixtures supply their actual labels/context; no rules,
timeouts, story variants or zero-violation assertions are removed.
The native accessibility tree owns only the conversation tabs and exposes
their close buttons separately. Active keyboard/menu checks and all 370
body-scoped story audits pass.

## Archive — retired backlogs

Two documents used to sit beside this ledger and were deleted once their implementation backlog had no open code work left: `BUILD-PROMPTS.md` (the sequenced V0→V3 build plan) and `IMPROVEMENTS.md` (the v1.2.0-era improvement backlog). Git history holds both in full — `git log --diff-filter=D -- BUILD-PROMPTS.md IMPROVEMENTS.md`, then `git show <sha>^:<file>`. Linux's implementation checklist is complete, but its operational release sign-off remains pending. What survives here is the part still cited from code.

### Improvement backlog (2026-06, v1.2.0-era)

**Retired, not live.** The original code-level audit on 2026-07-10 found 55 of 56 items shipped and P1 partial. The Linux production-support pass completes P1's implementation checklist, so the code tally is **56 of 56 implemented**, **0 partial**, **0 open**; operational sign-off on the exact release candidate remains a publication gate, not an archived code item. The IDs below appear as comment tags at the exact code sites that implemented them; the letter-to-section legend is in `CLAUDE.md`. Item text described the **v1.2.0-era gap** it was written against, not today's code — which is why only the titles are kept here, as a decoder for those tags rather than as a backlog.

Exceptions and judgment calls, so nobody re-litigates them from an item title alone:

- **P1 (Linux deferral checklist) — implementation complete, release-blocked.** The trigger fired and the
  checklist is now the maintained release gate rather than deferred work:
  Secret Service key custody, Linux CI, x86_64 AppImage preview/release jobs,
  three-platform updater-manifest validation, and a physical CachyOS KDE
  Wayland smoke-test matrix are documented in PLAN §8 and ARCHITECTURE §2/§12.
  The exact candidate must still pass that matrix before this becomes shipped.
- **X2** shipped via its sanctioned alternative: the Intel-Mac claim was dropped from the docs rather than adding an `x64.dmg` build.
- **X7** shipped as the documented triage (ISSUES.md I19); the "when convenient" dev-dep bumps remain untaken by design.
- **S2** closed the privacy defect with a stuck-key guard (120 s, not ~30 s) + per-session reset; the suggested blur-release was considered and deliberately rejected (`PttListener.tsx`) because the PTT shortcut is system-wide.
- **N3** shipped as a global toggle only (no per-friend mute). **S4**'s output picker is inoperative on macOS WKWebView (`setSinkId` unsupported — documented in code); per-peer volume works everywhere.

#### Item index

**F — Friend-finding & connection**

- `F1` — Wire trystero `onJoinError` so silent relay/network failures become visible
- `F2` — Connection-diagnostics panel via trystero `getRelaySockets`
- `F3` — Let users add a relay URL / TURN server without a new build
- `F4` — Surface per-peer WebRTC connection state in the session grid
- `F5` — Post-peer-arrival stall timer for the pairing dialog
- `F6` — Make invite delivery honest about offline friends + retry on presence
- `F7` — Goodbye heartbeat so presence flips offline near-instantly on quit
- `F8` — Align docs and in-app copy to the STUN-only reality
- `F9` — Raise QR error-correction level and surface code freshness
- `F10` — Register `studyvis://` as a real OS deep link

**U — UI / UX & accessibility**

- `U1` — Give online friend rows a persistent invite affordance
- `U2` — Show a "waiting for your friend" state when alone in a session
- `U3` — Add Back navigation to the onboarding step sequence
- `U4` — Collapse the redundant second "Add friend" button
- `U5` — Make the WCAG contrast gate detect token pairings not in its allowlist
- `U6` — Replace the raw radio input in SessionTimer with the RadioGroup primitive
- `U7` — Update the stale BipBackupPanel note in DESIGN-SYSTEM.md

**S — Session robustness**

- `S1` — Grace window before auto-ending on transient disconnect (later superseded by #210; see I86)
- `S2` — Make a missed PTT key-release recoverable
- `S3` — Camera on/off toggle for the live session
- `S4` — Audio output device + per-peer volume control

**A — AI focus-detection quality**

- `A1` — Make the benchmark request shape-identical to the real focus request
- `A2` — Treat malformed/empty model responses as uncertain, not `on_task`
- `A3` — Consume `on_topic_confidence` in the score machine
- `A4` — Add HTTP Range resume to model downloads
- `A5` — Re-read the sidecar port after the capture await before POSTing
- `A6` — Resolve the dangling "thermal-aware notice" in ARCHITECTURE §8

**D — Data, identity & recovery**

- `D1` — Don't steer a corrupt-identity load into new-identity onboarding
- `D2` — Recover gracefully from a corrupt `app.db` instead of crashing at startup
- `D3` — Local friends-list backup/restore, encrypted to the user's own key
- `D4` — Turn the dead "Recovery phrase" settings row into an honest, actionable one
- `D5` — Detect SAME vs DIFFERENT backup before the recovery overwrite warning
- `D6` — Refuse to open a DB created by a newer app version
- `D7` — Document the plaintext-at-rest boundary in the threat model

**R — Stats, report & focus history**

- `R1` — Stop persisting `score=100` for AI-off sessions
- `R2` — Disambiguate "Focused minutes" (stats) from "Focused-time %" (report)
- `R3` — File export for the report and a stats CSV
- `R4` — Session delete / clear-history affordance
- `R5` — Match the copy-report section order to the on-screen order
- `R6` — Surface how many sessions are unscored in the average-score tile
- `R7` — Local focus-insights view across sessions

**X — Release & distribution**

- `X1` — Gate the release on CI-green before tagging `main`
- `X2` — Build the Intel Mac `x64.dmg` the docs promise (or drop the claim)
- `X3` — Run `check-strings` in CI
- `X4` — Opt-in, OFF-by-default new-version notification
- `X5` — Reduce macOS Gatekeeper friction via ad-hoc signing
- `X6` — Resolve the dormant `tauri-plugin-updater` dependency
- `X7` — Document the npm audit triage (9 vulns are dev-only)

**N — New features & cross-cutting lifecycle**

- `N1` — Single-instance guard so relaunch focuses the existing window
- `N2` — OS notification on pomodoro work↔rest transitions
- `N3` — Optional "friend came online" notification
- `N4` — Confirm before quitting during an active session
- `N5` — Custom pomodoro durations (wire-compat aware)
- `N6` — Optional audio cue on break / phase transitions

**P — Strategic / credential-gated**

- `P1` — Turn the Linux deferral into a concrete unblock checklist
- `P2` — Record signing / notarization / auto-install as one credential-gated roadmap item
