# Spec — Advisor role policy, conditional ПИ note, protected-answer projection (#491)

Issue: #491. Base: `dd576250e9fe2891b7c0230c24ada72779c13d02`.
Contours: userscript (`src/**`) only. No VPS, no game mutation.

## Problem and decision

Three coupled defects make the tactical advice speak about the wrong team and
surface prose the local engine cannot vouch for:

1. **Preset vector too extreme.** `Mourinho_CleanCounter_v11` used
   `def_line=1`, `build_long=3`, `build_fast=3`. The owner wants a softer,
   still-counter shape: `def_line=2`, `build_long=2`, `build_fast=2`. Every
   other field (`press_line`, `def_width`, `press_intense`, `build_type`,
   `build_temp`, `style`, `pass_risk`, `dribble`, `cross`, `corner`, `shot`,
   `priority`, ID, aliases, `pressure_counter` role contract and formation)
   stays byte-identical.
2. **Unconditional ПИ note.** The registry currently appends «Для высокого
   прессинга назначьте 1–3 ПИ…» to every high-press preset's `use` text, so it
   leaks into the owner's own-team recommendation reason and the LLM catalog
   even when the target is the owner's own club. The note must appear only for
   an explicitly foreign (non-owner) target.
3. **Raw model prose on protected targets.** For the owner's own matches the
   LLM answer's free-form `reason` is displayed in the panel and stored as the
   assistant chat turn (then resent). Arbitrary model text must be replaced by a
   locally composed explanation derived from the validated situation/change
   data, before it reaches the panel and the history.

### Ownership predicate (single source of truth)

Read from the **request snapshot** (not the team selected after a network
await):

- **protected** when the identity is an own team, missing, or contradictory;
- **foreign** only when `matchOwnership === 'foreign'` **and** the resolved
  `myTeam` target is a finite positive id that is **not** one of the seven
  `CONFIG.MY_TEAMS` ids.

Known own ID always wins (protection). A missing `CONFIG.MY_TEAMS` or an
unresolved/ambiguous id is treated as protected. The seven ids live only in
`src/core/config.js`; no second team list is introduced.

## Acceptance

```gherkin
Feature: Advice speaks about the target the request actually concerns

  Rule: R1 — The softened Mourinho preset changes exactly three controls
    Scenario: Apply the new Mourinho vector
      Given the active preset registry is loaded
      When Mourinho_CleanCounter_v11 is read
      Then def_line, build_long and build_fast equal "2"
      And press_line, def_width, press_intense, build_type, build_temp, style,
          pass_risk, dribble, cross, corner, shot are unchanged
      And priority is [] and the preset id, aliases and pressure_counter role contract are unchanged

    Scenario: The preset inventory is regenerated, never hand-edited
      Given the Mourinho vector changed
      When `node tools/sync-active-preset-inventory.mjs --write` runs
      Then `--check` reports the inventory in sync with the registry

  Rule: R2 — The ПИ role note is shown only for a foreign target

    Scenario Outline: High-press note for own, foreign and ambiguous targets
      Given a high-press preset whose use text carries the base sentence
      When the contextual use accessor is asked for the preset
      Then the high-press ПИ note is <present>

      Examples:
        | target                                        | present |
        | owner's own team (myTeam in CONFIG.MY_TEAMS)  | no      |
        | explicit foreign match, resolved non-owner id | yes     |
        | no ownership marker / unresolved id           | no      |
        | foreign marker but target equals an own id    | no      |

    Scenario: The same accessor feeds both surfaces
      Given the deterministic recommendation reason and the LLM preset catalog
      When each builds text for a high-press preset
      Then both use the identical contextual use text for the same snapshot

  Rule: R3 — Protected answers are projected before panel and history

    Scenario: A valid switch answer on an own-team match
      Given the request snapshot is a protected own-team target
      And the advisor returns a valid switch with adviceId, preset and prose
      When the answer is projected
      Then the reason is a locally composed explanation, not the model prose
      And the answer is marked as a local explanation
      And adviceId, preset and the explicit-click apply remain intact

    Scenario: A valid adjust answer on an own-team match
      Given the request snapshot is a protected own-team target
      And the advisor returns 1–3 valid, in-domain changes
      When the answer is projected
      Then the reason names the validated changes locally
      And the changes remain actionable only by explicit click

    Scenario: A malformed action is rejected, never echoed
      Given the advisor returns an unknown control, an out-of-range value or a wrong-variant preset
      When the answer is projected for a protected target
      Then the answer carries a fixed non-actionable local message
      And the rejected field value does not appear in the reason
      And no apply control remains

    Scenario: A foreign target keeps the model prose
      Given the request snapshot is a positively identified foreign target
      When the answer is projected
      Then the model reason is preserved unchanged

    Scenario: The projected answer is what is stored and resent
      Given a successful chat turn on a protected target
      When the assistant turn is remembered and the next request is sent
      Then the stored and resent assistant text is the projected explanation
```

## Out of scope

- No scoring, veto, candidate-selection or request-schema change.
- No change to `build_temp`, `corner`, `priority`, preset ID/aliases, the
  `pressure_counter` contract or the fixed 4-2-3-1 formation.
- Historical `Compact_Counter` controls stay untouched.
- Manual row 7 is a canon association, not a player-role assignment.
- A valid `corner:"2"` remains a legal tactical control.
- No POST/network call to slf.fm, no commit/push/merge/release/deploy.
