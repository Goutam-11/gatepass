# Phase 8 — SPA rest

**Objective:** the rest of the browser — the organizer console's edit, add-seats and delete actions, the ownership rules behind them, and one pagination bar instead of two — without changing an endpoint.

## Implemented

36 commits in `727d653..HEAD`, two slices built in parallel (the console and the pagination consolidation) plus the QA fixes. Every behaviour has a red commit whose body records the failure that was actually observed.

| Behaviour | Red | Green | Refactor |
| --- | --- | --- | --- |
| Console's three write calls (PUT / add-seats / DELETE) | `2564f9a` | `85adbe7` | `1318248` |
| Escape hook out of the booking feature | — | — | `8efa89b` |
| One shared pagination bar (D28/§7.6) | `bcdc838` | `be17081` | `7145a58`, `8c59a4e` |
| UTC → IST wall clock for the edit form | `4fe903a` | `8ee7fea` | `d5d2cd4` |
| Console table + `New event` jump link (§7.4) | `e444323` | `05d942a` | `21d060e` |
| Edit dialog: prefill, PUT, both lists | `400ce56` | `e043b5e` | `13d334c` |
| Edit refusals + dismissal + pending | `3211e0f` | `3d39daf` | `1c2938e` |
| Add seats behind a dialog | `407d250` | `a78e147` | `76fac48` |
| Delete behind a confirmation (D31) | `ffc3ffa` | `2e4da51` | `8e14e49` |
| Dead page-size lists | — | — | `a407916` |

QA fixes (see Issues): dirty-field PUT `d0790dd`/`5c49ba1`; in-flight dismissal + mobile dialog `b06b134`/`fdec3df`; seat-counter invalidation `ff37b13`/`c42c006`; feedback reset `6e81b82`/`ad8c9e2`; stronger DELETE/deferred assertions `74e1eca`.

Files: `apps/web/src/features/organizer/**` (DialogShell, EditEventDialog, AddSeatsDialog, DeleteEventDialog, Field, actionFailures, the table and `queries.ts`), `apps/web/src/components/Pagination.tsx` (+ test), `apps/web/src/api/gateway.ts` (+ its test), `apps/web/src/lib/useDialogDismiss.ts`, the two list pages and their tests. **No file under `apps/api/` changed** — the endpoint contract covered every action.

What the console does:

- **Table (§7.4):** Code, Name, Date, Seats (`37/240`), Price and Actions for `GET /api/events/mine`; three skeleton rows while loading, `No events yet.`, and the list error with `Retry`. `New event` jumps to the create section.
- **Edit:** opens prefilled from the row — including the stored instant rendered as an IST `datetime-local` — and sends **only the fields that changed** with `PUT /api/events/:id`. Rupees become integer paise, IST wall clock becomes a UTC instant, `seatsTotal` cannot be sent (D13). `409 EVENT_CODE_TAKEN`, `400 VALIDATION` (message + per-field copy), `403` → `You don't manage this event.`, `404` → `This event no longer exists.` + refetch. Save is disabled until something changes.
- **Add seats:** a labelled 1–10 000 input (default 10), client guard plus the API's own cap, `POST /api/events/:id/add-seats`, row refresh through `["my-events"]` and `["events"]`.
- **Delete:** confirmation first (`Delete <name>? This cannot be undone.` with `Keep event` focused), then `DELETE`. `204` removes the row, `409 EVENT_HAS_BOOKINGS` explains with the row kept, `403` is our copy, `404` is treated as already deleted.
- **Dialogs:** one at a time, `role="dialog"`, labelled, initial focus, Escape/Close/backdrop, body scroll locked, panel capped to the viewport with its own scroll. **While a write is in flight the dialog cannot be dismissed**, so the failure is always shown where it happened.

## Issues

**1. QA found three P2s; none was a P1, and all three were fixed test-first.**
An independent verifier (`qa`) reviewed the diff, ran the gates, exercised the deployed app and reported *ship with fixes*:

- **Dismissing a dialog while a write was in flight lost the failure.** Escape was wired unconditionally, so a slow `PUT` that answered `500` closed the dialog and showed nothing; for a delete, a `409 EVENT_HAS_BOOKINGS` explanation arrived behind a closed screen. `DialogShell` now takes `busy`; Escape, Close and the backdrop are inert until the request settles, and the safe button in the delete dialog is disabled too. Reproduced live with a delayed 500 and fixed: the dialog stays, Close is disabled, and the failure renders inline.
- **The edit dialog was unusable on small screens.** The shell had `inset-0` with no scroll and no height cap: at 375×568 the panel ran from −63 px to 632 px, and at 320×480 both Close and Save were off-screen; wheel scrolling moved the page behind it. The panel is now `max-h-[calc(100dvh-2rem)]` with its own scroll, the backdrop scrolls, and the body is locked while the dialog is open. Measured after the fix: 375×568 → box `y=16, h=536`; 320×480 → `y=16, h=448`; 667×375 landscape → `y=16, h=343`, with Save and Close reachable in all three.
- **A past event could not be edited at all.** The console renders past events (`/mine` includes them) but the edit form always resent `startsAt`, which the API refuses for a past instant — so a name-only fix on a started event returned `400`. `PUT` is PATCH-shaped by design, so the dialog now diffs the draft against the row: an untouched past start is never sent, and Save is disabled on a clean dialog. A non-zero-seconds instant also no longer gets "corrected" by a no-op save.

The verifier also strengthened two assertions: the DELETE contract test now pins the method and URL (it previously only resolved), and the delete-in-flight spec settles its promise inside the test.

**2. The console still shows at most 48 of the caller's events.**
`/mine` is read with `pageSize: 48` and the table has no pagination. D28's page vocabulary exists on the endpoint and the shared bar exists in `components/`, but wiring it to the console is Phase 9 work. An organizer with 49 events would silently lose the tail. Recorded here rather than discovered later.

**3. The QA pass found no way to make the booked-event 409 real without polluting the demo.**
D31 makes a booked event permanently undeletable, so the live `409 EVENT_HAS_BOOKINGS` path was deliberately left to the API and UI unit tests (three layers: routes, service, `DeleteEventDialog`). The console smoke created, edited, added seats to and deleted a disposable event instead; the catalogue stayed at six.

**4. Process notes, stated rather than buried.**
`pagination-dev` used a no-op `git reset -q -- <path>` while recovering from a shell-quoting error; nothing was staged, no file changed, and the commit that followed was normal — recorded because the brief forbids `reset`. One console commit subject contains a literal `\x27` where an apostrophe was meant (a shell-escaping slip; not amended). The two slices had disjoint scopes, so no shared-index collision occurred this phase.

**5. Deferred on purpose.**
Focus trap and focus return, `aria-describedby`/`aria-invalid` on field errors, closing a dialog when a concurrent 404 removes the row, and the `Sept` month abbreviation are Phase 9/design-pass items. `packages/shared` and `react-hook-form` + zod were promised to Phase 8 in the Phase 7 hand-off; the console shipped controlled forms instead, and the extraction is a Phase 9 refactor. PLAN §10 and the Phase 7 record now say so.

## Decisions

- **PUT sends a diff, not a snapshot.** The API is PATCH-shaped; resending an unchanged past `startsAt` was a real bug, and a clean save is not a write. This is also why the edit form's Save is disabled when nothing changed.
- **The dialog owns its request.** `busy` is a property of the shell, not of each button, so Escape/backdrop/Close cannot disagree about whether the write is still running.
- **One pagination bar, two labels.** `noun` and `pageSizeLabel` are props; the 12/24/48 choices and the copy live once in `components/Pagination.tsx`. The URL parsing stays in each page, because the state that decides a request belongs with the page.
- **The console is a page, not a wizard.** Create, list and the three actions live on `/organizer`; `New event` is a jump link to the form. The design pass may restructure this, but the behaviour is complete.
- **Ownership is enforced by the API and explained by the UI.** The console lists only `mine`; every action maps a 403 to `You don't manage this event.` rather than echoing the server's wording.
- **A booking is a seat write for the console too.** Booking and cancelling now invalidate `["my-events"]` alongside `["events"]`/`["bookings"]`, so the organizer's seat counters cannot lag by the 30-second stale window.
- **Deferred, not forgotten:** console pagination beyond 48, packages/shared + RHF/zod, dialog focus management, and the 404-dismisses-the-dialog polish.

## Verification

Local:

```
npm test -w @gatepass/web                 → 120 passed (11 files)
npx tsc -p apps/web/tsconfig.json --noEmit → clean
npm run build -w @gatepass/web            → JS 343.21 kB (gzip 104.03), CSS 30.49 kB (gzip 6.16)
cd apps/api && npx vitest run             → 323 passed (26 files)
```

Deploy `b19086a3-31e5-4c62-a8fc-a89575963936`, bundle 5.27 MB / 1615 kB gzip, startup 48 ms. The deployed asset hash matched the local build.

Console journey on the deployed Worker, as the seeded organizer, no page/console errors:

```
6 rows → create GP-QA8-1989543 (QA8 Console Check, 30 seats, ₹450)
→ edit prefill 2027-09-01T18:00 IST; rename/date/price → row updated
→ add 10 seats → seats 40/40
→ delete (confirmation) → row gone, public catalogue back to 6
```

The independent verifier's smoke was a second, independent pass with its own event (`GP-QA-7072474456`, ₹1,499.50, 50 seats): create → edit (name/date/price; the dashboard reflected it) → add 25 seats (`75/75`) → delete; 6 events afterwards, code absent, second DELETE `404`, asset hashes matched. It also re-checked the Phase 7 paths: a USER sees the promotion and no console; signed-out `/bookings` and a garbage token both redirect to `/login?returnTo=%2Fbookings`; dashboard `?category=concert` narrows to one card; `?page=99&pageSize=24` clamps to `Showing 1–6 of 6`; empty states render.

QA's P2 reproductions were re-run against the fixed deploy: the mobile boxes above, and the delayed-500 Escape probe (`dialog stays open`, `Close disabled`, `Something went wrong. Try again.` inline).

## Next

**Phase 9 — finish, in a separate session.** The `opendesign` + design skills pass owns the visual direction (D22): tokens, spacing, card/table composition, the month abbreviation, dialog chrome. Alongside it: console pagination past 48, packages/shared + zod/RHF, focus trap + focus return + `aria-describedby`, a 404 closing its dialog, README with the setup and AI-usage table, screenshots from the clean six-event catalogue, `prompts/` audit, test report, and the CI integration suite for parallel booking.
