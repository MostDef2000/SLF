# Plan — Manual one-click form training (#499)

Issue: #499. Base: `241b2fad0a0720829209f639005b6d1c086e3a69`. Contour: userscript.

## 1. Recommended design

**1. `weekly-form-training.js` stays the single owner of the captured site contracts.** Its logic
is not forked into the new module. A frozen facade is added at the end of the existing closure:

```js
const read = Object.freeze({
    identityOkFromHtml, isNewDarkDesign, readActiveTeam, parseSwitcher,
    readMatchDayFromText, matchGuard,
    parseDateHeader, parseDateText, expiryIsFuture,
    parseEligibility, parseLineupPids,
    readFormValues,            // NEW: {formMap, formReason, expiry, expireText} only
    extractGameIds, parseTtdRows, rankCandidates   // parseTtdRows is NEW
});
return { start, read };
```

`readFormValues(doc)` delegates to the existing `parseFormDocument` and returns only the ПОСЛЕ
projection (no checked state, no submit-control decision). `parseTtdRows(text)` is the pure parsing
half of the existing `fetchTtd`; `fetchTtd` now calls it and keeps byte-identical behavior. The
facade has no fetch helper, no `gotoTeam`, no storage, no scheduler and no save capability.

**2. `manual-form-training.js` (new) owns the interaction.** Bundle-local
`const SLFManualFormTraining = (() => { ... })();` with `requestFill(event)`,
`requestRecovery(event)`, `describeState()`. No `window` export.

**3. `team4-form-saved-choice-notice.js` renders the controls.** Inside the existing replaceable
notice root: a `<button type="button">` and a `role="status"` line. Binding happens after every
render; the notice listens to the two document events and keeps its link/date/mount/API behavior.

**4. `build-latest-userscript.mjs` emits the helper-frame guard** right after `'use strict';` and
before the first runtime block:

```js
if (window.top !== window && String(window.name).indexOf('slf-manual-form-run-') === 0) return;
```

**5. Manifest/budget/audit** register the new module (96), the dependency edges
(manual → WFT `SLFWeeklyFormTraining`, notice → manual `SLFManualFormTraining`, both runtime), the
exact host capabilities, and one ACTIVE review entry. The reliability budget becomes 96.

## 2. Implementation algorithm

```text
requestFill(event):
  validate: trusted, top, origin, team4 main, dark design, owner, strict switcher,
            active agreement, match guard
  reject if busy or a marker exists (ok/malformed/unavailable)
  runExclusive(runFill)

runFill:
  run = {runId, homeId, targetId: home, phase: discovered, startedAt, rev}
  withLock:
    marker must still be missing
    fresh TRAIN read: identity, active == home, match guard with server Date
    persist marker (write + read back)          # before the first switch
    for each club (home first, then switcher order):
      stop? -> unsettled
      if club != current: marker switchPending; human wait;
                          GET goto; fresh TRAIN read proves target (else stop)
      fresh TRAIN read: identity, active, match guard
      eligibility: blocked -> blocked + stop | capacity != 3 -> skipped
      fresh LINEUP read: identity, active, XI = 11 unique
      visible iframe: name before src; load/error/timeout before navigation;
                      generation counter; verify origin/identity/team/need_base/forms
      readFormValues: all 11 finite
      TTD chain (GET, GET, POST gamechoice[]) -> parseTtdRows -> rankCandidates
                      blocked -> blocked, continue
      marker editing
      uncheck non-targets, check winners, verify trio
      pre-submit assertions (fresh TRAIN + live DOM + form contract)
      marker submitPending (write + read back)
      register frame load wait -> ONE humanized submit activation
      await new document -> fresh FORM GET verification
      uncertain -> stop further saves
    finally (INSIDE the held lock, so a recovery in another tab cannot interleave):
      explicit restoring marker; fresh TRAIN read; only if active is home or the
      expected target: one switch home and verify; clear the marker only after
      verification. Otherwise keep the marker and warn.
  finally (after the lock is released):
    remove the work area; emit the final status; restore scrollY.
```

```text
requestRecovery(event):
  trusted + page guards; lock; re-read and validate the marker;
  fresh owner/team evidence; active must be the marker target or home;
  restore home and verify; clear the marker on success;
  otherwise keep it and show "Исходный клуб: <id>" with the reason.
  Never rank, never save.

requestResetMarker(event):        # malformed marker only
  trusted click + page guards; lock; re-read the marker;
  ok -> refuse (recovery owns it) | missing -> no-op |
  malformed -> clear + warn that the active notice shows only the current page club
  Never switches, ranks or saves.
```

## 3. Risk profile

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Synthetic click does not trigger the site default action | medium | medium | One cancelable child-realm click with native default; no fallback path; post-click state/navigation check; uncertain + marker + restore otherwise. |
| Site form DOM drifts from the contract | medium | high | Structural assertions (one form, one submitter, action/method/encoding/target, exact successful field set); anomaly blocks, never guesses. |
| A submit is dispatched but unverifiable | low | high | Marker `submitPending` before the click; no retry; guarded restore; separate uncertain/home-restored report. |
| Blind switch on restore | low | high | Restore reads the active club first; switches only from the expected target; ambiguous state keeps the marker. |
| Two tabs mutate the same session | low | high | Same `slf:weekly-form-training:v1` lock for fill and recovery; losing tab never touches the marker. |
| Helper iframe boots a second bundle | high without guard | high | Build-level guard keyed by the browsing-context name set before `src`. |
| Hidden/covered control is activated | low | medium | Both-realm hit-test, visibility check, block on failure. |
| Work-order metadata vs enforced audit | certain | low | `public` for the manual module includes `SLFManualFormTraining` because the dependency-audit checker rejects a notice dependency on a non-public symbol; recorded in findings. |

## 4. Test design

- **Static/syntax:** `node --check` on every changed/new JS file.
- **Bundle contract:** `node tools/check-bundle-order.mjs` (96 modules; declares/public/host
  capabilities/requires must match source).
- **Artifact build:** `TARGET_VERSION=4.4.404 node tools/build-latest-userscript.mjs`, then
  `node tools/audit-runtime-reachability.mjs --validate-review` on the rebuilt artifact; generated
  files are restored byte-exactly with `git show HEAD:<path> > <path>` afterwards.
- **Telemetry inventory:** `node tools/test-telemetry-properties-and-mutations.mjs` must stay at
  9 `setInterval` / 10 `MutationObserver` (the new module adds neither).
- **Facade regression:** `node tests/test-weekly-form-training.mjs` must stay 53/53.
- **Browser-case syntax:** `python3 -c "import ast; ast.parse(open('tests/browser/test_exact_userscript.py').read())"`.
- **Diff hygiene:** `git status --short` shows only allowed paths.
- **Test-worker scope:** unit/browser coverage of the manual module (guards, marker schema, lock
  loss, switcher ambiguity, activation hit-tests, one-shot submit, verification, restore and
  recovery) is owned by the test worker; this task ships production code only.
