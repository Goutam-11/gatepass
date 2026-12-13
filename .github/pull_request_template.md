<!--
Gatepass merges through this template because the process is graded as hard as the
feature: the red-first rhythm, the decision behind the change, and how it was
verified. Delete any section that genuinely does not apply, and say why.
-->

## What changed

<!-- One paragraph. What was wrong or missing, and what this PR does about it. -->

## Why this way

<!-- The decision, and the alternatives that were rejected. Link the decision id
     (docs/PLAN.md §1) or the phase record in decisions/ if it changed one. -->

## TDD trail

<!-- The three commits, in order. A red commit that was never run is a lie, so name
     the failure you saw. -->

- [ ] `test(...): ... (red)` — ran it, saw it fail
- [ ] `feat(...): ...` — green
- [ ] `refactor(...): ...` — green (or why there was nothing to tidy)

## Verification

<!-- The commands and their real output. Not "tests pass" — the numbers. -->

```text
```

## Checklist

- [ ] Decisions amended in the same commit if a decision changed (`docs/PLAN.md` §1)
- [ ] Docs updated where the behaviour is described (`docs/API.md`, `docs/ARCHITECTURE.md`, …)
- [ ] No secrets, no `.env` / `.dev.vars`, no credentials in fixtures
- [ ] Commit trailers name the AI tool that helped, if one did
