# Spec — Manual one-click form training (#499)

Issue: #499. Base: `241b2fad0a0720829209f639005b6d1c086e3a69`. Status: Active.
Contour: userscript (`src/**`) only. No VPS, no release artifact edit, no game mutation by tests.

## Problem and decision

The owner must periodically open `team4.php?action=form` and re-pick up to three players for
«Тренировки формы игроков» in every club. The weekly background automation was disabled by owner
decision (#495) because the site form on the main page is sufficient; the owner now wants an
explicit, one-click manual action instead of a background sweep.

Owner decisions for #499:

1. **Owner-initiated only.** One trusted click on the Team4 notice starts the run; nothing runs
   automatically, on a timer, or after a reload.
2. **All eligible clubs in one run.** Level-2 training base, form-training capacity 3.
3. **Visible work area.** The run drives a visible same-origin iframe with human-paced synthetic
   clicks on the live form controls and the site's native form submit.
4. **No fetch-based save.** The save is the site's own form submission; network reads are only
   evidence and verification.
5. **Verified, not assumed.** Every save is independently verified by a fresh authenticated form
   GET (body + server `Date`); the original active club is restored and verified.
6. **No new permissions and no top-level navigation.**

## Scope

- `src/modules/team-management/weekly-form-training.js`: frozen read-only facade
  `SLFWeeklyFormTraining.read` (parsers/projections only) plus the pure `parseTtdRows` extraction.
  `start()` and all existing behavior are unchanged.
- `src/modules/team-management/manual-form-training.js` (new): bundle-local
  `SLFManualFormTraining` with `requestFill(event)`, `requestRecovery(event)`, `describeState()`.
- `src/modules/team-management/team4-form-saved-choice-notice.js`: «Заполнить» / «Вернуть исходный
  клуб» button and a `role="status"` line inside the existing notice root; existing link/date/mount
  behavior and the `window.SLFTeam4FormSavedChoiceNotice` API are kept.
- `tools/build-latest-userscript.mjs`: helper-frame guard emitted after `'use strict';`.
- `src/app/bundle-order.json`: module registration, dependency audit, 95 → 96 modules.
- `data/quality/reliability-budget-v1.json`: `bundle.expectedModules` 95 → 96.
- `data/audit/runtime-reachability-review-v1.json`: review entry for the new module.
- This spec set.

Out of scope: tests (owned by the test worker), generated outputs, release workflow, `vps/**`,
bootstrap and userscript header (no new grant), and any change to historical WFT behavior.

## Binding architecture

```
notice (team4.php main page)
  └─ trusted click ──> SLFManualFormTraining.requestFill(event)
        ├─ guards: trusted, top-level, https://slf.fm, team4 main, new dark design,
        │          foot_login_id 6945, strict switcher, match guard
        ├─ navigator.locks "slf:weekly-form-training:v1" {ifAvailable:true} (whole run)
        ├─ durable marker slf_manual_form_fill_v1:6945 (GM storage, write+read-back)
        ├─ per club: switch (GET /ajax/userset.php?action=goto&idteam=<id>&todo=0,
        │            X-Requested-With) → fresh TRAIN read proves the active club
        │            → eligibility → XI → visible iframe form → ranking
        ├─ pre-submit assertions → humanized checkbox clicks → submitPending
        │            → ONE native submit activation → NEW document in the same frame
        │            → fresh FORM GET verification (owner/team/trio/site date)
        └─ restore home (explicit restoring marker, fresh read, one switch, verify)
              → clear the marker only after home is verified
```

The facade is the only shared surface with the disabled weekly module. The manual module never
calls `start()`, never uses its storage/scheduler, and never exposes a page-global.

## Behavior clauses

- **R1 Lock and marker.** One cross-tab lock (`slf:weekly-form-training:v1`) is held for the whole
  run, including the final restore and marker clear; recovery and marker reset acquire it too. The
  marker `{v:1, userId, runId, phase, homeId, targetId, startedAt, rev}` is validated strictly and
  written+read-back before the first switch and before submit. A marker never authorizes a submit
  or a new run; a stale valid marker offers guarded restore, a malformed one offers only a reset.
- **R2 Admission guards.** Trusted click, top-level window, `https://slf.fm`, team4 main page
  (pathname `/team4.php`, no action query), new dark design, `foot_login_id === '6945'`, exactly
  one active switcher entry agreeing with `#globalcontent`/nav club, match guard safe. Duplicate
  switcher IDs, ambiguous active state and `data-team` vs `setgo` argument mismatch stop the run.
- **R3 Switching.** The switch is the existing same-origin AJAX GET with
  `X-Requested-With: XMLHttpRequest` and credentials. JSON success is not team proof: a fresh
  `TRAIN_TEAM_URL` read with `readActiveTeam === target` is required; mismatch/timeout stops the
  run as unsettled with no retry.
- **R4 Eligibility and ranking.** Capacity ≠ 3 is proven ineligible (skipped); unknown or
  contradictory training schema is blocked and stops the sweep without a save. XI must be exactly
  11 unique starters from a fresh lineup read of the active club. ПОСЛЕ must be finite for all 11.
  The ТТД chain is read-only (GET, GET, POST `gamechoice[]`) and ranked by the shared facade.
  Ranking-blocked clubs are recorded and skipped without a save.
- **R5 Work area.** A visible fixed-position panel holds the status line, the stop button and a
  real-size same-origin iframe. The frame name is set before `src`; load/error/timeout handlers are
  registered before navigation; about:blank and stale loads are ignored by generation counter;
  the document must prove same origin, identity, active club, `need_base[data-base="1"]`,
  exactly one `#player_form`; unrelated page forms are allowed, but no other form may carry
  `coach[]`/`coach_set` controls.
- **R6 Pre-submit assertions.** Immediately before the single activation: same run/frame/document,
  owner, fresh active-club evidence, match guard, fresh eligibility, no stop request, document
  visible, exactly one enabled `input[type=submit][name="coach_set"]`, same-origin
  `https://slf.fm/team4.php...` action, POST, urlencoded, empty/`_self` target (no `<base target>`),
  one enabled checkbox per winner checked, and a browser-successful field set of exactly three
  distinct intended `coach[]` values plus one matching `coach_set` and nothing else.
  `submitPending` is persisted and read back before the click; at most one activation happens.
- **R7 Humanized activation.** Serialized; scroll into view inside the frame; independent uniform
  waits (350–900 ms after scroll, 450–1200 ms between controls, 900–2200 ms between page steps,
  60–140 ms down→up, `Math.random`, never catching up); child and parent hit-tests; no activation
  when hidden or covered; child-realm pointer/mouse events and exactly one cancelable `click` with
  native default activation; no second `.click()`, no fetch save, no direct assignment fallback.
  State change (checkbox property or expected navigation) is re-checked after each activation.
- **R8 Submit and verification.** One click on the real submitter; a NEW document in the same
  frame is awaited (stale/about:blank ignored, bounded timeout). Verification is a fresh
  `fetch(FORM_URL, {credentials:'include', cache:'no-store'})`: ok response, server `Date`,
  owner and active club correct, exactly the intended trio checked, valid site date strictly after
  the server date. The report says «state verified», never «expiry extended».
  Mismatch/timeout/prevented submit is uncertain: no further saves, guarded restore.
- **R9 Restore.** Explicit `restoring` marker. If the active club is already home it is verified
  independently; otherwise exactly one switch home followed by a fresh verification. An unsettled
  switch, an active club that is neither the expected target nor home, or drifted identity keeps
  the marker and a visible warning instead of a blind switch. The marker is cleared only after
  home is verified. Save-uncertain and home-restored outcomes are reported separately.
- **R10 Stop.** A visible «Остановить» button sets a stop flag; no activation starts after it;
  guarded restore always runs.
- **R11 UI/status.** The work area shows the current club, progress (N of M) and the
  verified/skipped/blocked/uncertain totals. Transitions dispatch
  `slf:manual-form-fill-status` `{text, busy, pendingRecovery, done}` on `document`; the notice
  renders progress and re-reads the site date on `slf:manual-form-fill-done`. No new
  `MutationObserver`, no new `setInterval`.
- **R12 Recovery.** Trusted click only; lock; strict marker validation; fresh owner/team evidence
  (reads only). If the active club is the known target or home, restore home and verify; if
  ambiguous, keep the marker and show the original club ID with a warning. Recovery never ranks
  and never saves. `describeState()` reports `busy`, `pendingRecovery` (valid marker only),
  `malformedMarker` and `storageUnavailable`; a malformed marker can only be cleared by the
  bundle-local `requestResetMarker(event)` (trusted click, lock, re-read: refuses a valid marker,
  never switches, ranks or saves, and warns that the active club is whatever the page shows).
- **R13 Helper frame.** The built bundle returns immediately when it runs in a non-top window whose
  `name` starts with `slf-manual-form-run-`, so the visible work iframe never boots a second copy.

## Acceptance

```gherkin
Feature: Manual one-click form training from the Team4 notice

  Rule: R1 — One owner-initiated run at a time
    Scenario: A second click or a second tab cannot run concurrently
      Given a run holds "slf:weekly-form-training:v1"
      When another trusted click arrives or another tab tries to start
      Then no second run starts
      And the losing tab never overwrites the run marker

    Scenario: A pending marker blocks a new run
      Given a valid marker slf_manual_form_fill_v1:6945 exists
      When the owner clicks «Заполнить»
      Then no new run starts
      And the notice offers «Вернуть исходный клуб»

  Rule: R2 — Admission is fail-closed
    Scenario: Untrusted or out-of-page click is ignored
      Given a click that is not trusted, or a page that is not top-level https://slf.fm/team4.php main
      When requestFill receives it
      Then nothing is switched, saved or written

    Scenario: Ambiguous switcher evidence stops before acting
      Given the switcher has a duplicate club, two active entries, or a data-team/setgo mismatch
      When the owner clicks «Заполнить»
      Then the run is rejected before any request

    Scenario: Match day is not safe
      Given fm_md_today is not final, or fm_md_next is online or due
      When the run evaluates the guard
      Then no save is attempted and home is restored

  Rule: R3 — Switches are proven, not assumed
    Scenario: JSON success without team evidence
      Given the goto request returned a JSON success
      And a fresh training-page read still shows another club
      Then the run stops unsettled
      And no retry switch is sent

  Rule: R4 — Eligibility and ranking
    Scenario: Capacity other than 3
      Given the form-training capacity is 0 or 2
      Then the club is skipped as proven ineligible and no save happens

    Scenario: Unknown training schema
      Given the training page does not expose the expected table/column
      Then the club is blocked, the sweep stops and no save happens

    Scenario: XI and form values
      Given the lineup read of the active club has not exactly 11 unique starters
      Or the ПОСЛЕ column has no finite value for a starter
      Then no submit is attempted for that club

    Scenario: Ranking is blocked
      Given the ТТД chain is incomplete, duplicated or invalid
      Then the club is blocked without a save and the sweep continues

  Rule: R5 — The work area is visible and same-origin
    Scenario: Helper frame content is verified
      Given the iframe loaded a document
      When the document is evaluated
      Then it must be https://slf.fm with foot_login_id 6945, the target active club,
           need_base[data-base="1"], exactly one #player_form and no other form carrying coach[]/coach_set controls
      And otherwise no click is performed

    Scenario: Hidden tab or covered control
      Given document.hidden is true or a hit-test does not reach the control
      Then the activation is not performed

  Rule: R6/R7 — Exactly one real submit
    Scenario: Successful field set
      Given exactly three distinct intended coach[] checkboxes are checked
      And exactly one coach_set submitter with a matching value
      When the pre-submit assertions pass
      Then submitPending is persisted and read back
      And exactly one cancelable click activates the native submit
      And no extra successful field is sent

    Scenario: Any assertion fails
      Given a target, action, method, encoding, duplicate or extra-field anomaly
      Then no submit click is performed

  Rule: R8 — A save is verified by state
    Scenario: Fresh form read proves the trio and the site date
      Given the submit navigated the frame to a new document
      When a fresh authenticated form GET returns ok with a server Date
      Then owner and active club must match, the intended trio must be checked,
           and the site date must be strictly after the server date
      And the result is reported as «state verified»

    Scenario: Verification is lost
      Given the click was dispatched but the new document, response or verification is lost
      Then the club is uncertain, no further save is attempted, and guarded restore runs

  Rule: R9 — Restore is never blind
    Scenario: Active club is home
      When restore runs
      Then a fresh read verifies home and the marker is cleared

    Scenario: Active club is the expected target
      When restore runs
      Then exactly one switch home is sent and verified by a fresh read

    Scenario: Active club is unknown
      Given the active club is neither the marker target nor home, or identity drifted
      Then no switch is sent, the marker stays, and a warning shows the original club ID

  Rule: R10/R11 — Stop and progress
    Scenario: Owner stops the run
      Given the run is in progress
      When the owner clicks «Остановить»
      Then no further activation starts and guarded restore runs

    Scenario: Status is rendered
      When a transition happens
      Then document receives slf:manual-form-fill-status with text, busy, pendingRecovery, done
      And the notice disables the button while busy

  Rule: R12 — Recovery only restores
    Scenario: Recovery from a stale marker
      Given a valid marker and the owner clicks «Вернуть исходный клуб»
      When recovery inspects fresh evidence
      Then it restores home and verifies it, or keeps the marker with a warning
      And it never ranks or saves

  Rule: R13 — Helper frame does not boot the bundle
    Scenario: The work iframe loads the form page
      Given window.top !== window and window.name starts with "slf-manual-form-run-"
      When the bundle executes in that frame
      Then it returns immediately
```

## NFR assessment

- **Safety:** fail-closed on untrusted events, wrong page/owner/design, switcher ambiguity, match
  guard, unknown schema, hidden/covered controls, unverifiable submits. No retry submit, no
  compensating save, no TTL takeover.
- **Privacy:** no HTML, cookies or tokens are stored or logged; the marker contains only IDs,
  phase, timestamps and a run id.
- **Performance:** no background work; human-paced serial actions; no new intervals or observers.
- **Compatibility:** new dark design only; same origin; no new `@grant`; no page-global.
- **Observability:** bounded `console.warn` reason codes and the document status events.
- **Testability:** the facade exposes pure projections so the parsers can be tested without a
  browser; the manual module keeps its decisions in named functions.

## Risks

- The site form DOM may differ from the captured contract → all checks are structural and
  fail-closed; an anomaly blocks instead of guessing.
- A site handler may cancel or re-render during activation → the click is never repeated; the
  result becomes uncertain with a recovery marker.
- Synthetic events are untrusted by the browser → the site's native default activation is used
  (no fetch save), and the outcome is verified by a fresh read.
- The main-page match-day globals may be absent → the fill is rejected at admission; the run also
  re-checks with the server clock before any switch or save.
