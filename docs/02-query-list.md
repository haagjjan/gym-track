# Query List (DB-Driven Spec)

In this document I list all the data questions the webapplication will have to anser.
The database schema, constraints, and indexes will be designed to support these queries.

---

## 1) Authentication & User

### Q1. Creation of an account
- Input: username, email, password - Complexity to be decided
- Output: user_id

### Q2. Login (verify credentials)
- Input: username, password
- Output: user_id, basic user profile

---

## 2) Workout Sessions (History & Detail)

### Q3. List recent sessions of (dashboard)
- Filter: user_id
- Output: last N sessions with:
  - session_id, date, time, (or duration), wourkout type (upper, lower ...), title/notes (optional)

### Q4. List workout contingency (history)
- Filter: user_id
- Output: ammount of workouts per week (for n weeks), set trend over n weaks, working sets per mouscle group per week

### Q5. List sessions by date range (history)
- Filter: user_id, start_date, end_date
- Output: session_id, started_at, ended_at/duration, total_exercises, total_sets

### Q6. Get session detail (open one workout)
- Filter: user_id, session_id
- Output:
  - session metadata (started_at, ended_at, notes)
  - ordered exercises in that session (1. ex, 2. ex, 3. ex, ...)
  - ordered sets per exercise including:
    - set_type (warmup/working)
    - weight, reps
    - RIR
    - rest_time_seconds
    - difference to last set
  - for each exercise, nullable previous performance from the latest earlier owned, non-deleted, completed workout containing a working set:
    - workout id/title/start time
    - highest-weight working set, then higher reps, then lower set order

---

## 3) Logging / Editing a Workout

### Q7. Create a new session (start workout)
- Input: Workout Type/Structure (upper, lower, push, pull, ...), user_id(automatically), started_at (default now), notes(optional)
- Output: session_id, exercise windows

### Q8. Add exercise to session (ordered)
- Input: session_id, exercise_id, required client_mutation_id UUID, and optional position/order for each staged selection.
- Output: session_exercise_id and whether the result replayed an earlier equivalent request; the web commits selections in click order.
- Lock the owned workout row before counting, shifting, compacting, or inserting positions. A client mutation ID is unique only within its parent workout.
- Replaying the same ID with the same exercise identity returns the existing row at its authoritative current position. The original requested position is mutable ordering metadata and is not reapplied; reusing the ID for a different exercise is an idempotency conflict.

### Q9. Add set to a session exercise (ordered)
- Input: session_exercise_id, required client_mutation_id UUID, set_order (auto), set_type, weight, reps, RIR, and optional rest_time_seconds/note.
- Output: set_id, input set fields, and whether the result replayed an earlier equivalent request.
- Lock the owned session-exercise row before calculating or compacting set order. A client mutation ID is unique only within its parent session exercise.
- Replaying the same ID and equivalent set values returns the existing row. Reusing it for different content is an idempotency conflict.

### Q10. Edit or delete a set
- Input: set_id, changed fields OR delete flag
- Output: updated set
- Updates are last-write-wins for the beta. Deletion and set-order compaction run under the parent session-exercise lock; the client refetches the authoritative workout after success or failure.

### Q11. Reorder exercises within a session
- Input: session_id, new ordering
- Output: updated ordering
- Reorders are last-write-wins for the beta and serialize on the owned workout row. Every active occurrence must appear once with compact positions; the client refetches the authoritative workout after success or failure.

---

## 4) Exercise Library (Shared Global)

### Q12. List selectable exercises
- Filter: shared global exercise library, excluding deleted exercises
- Output: exercise_id, name, primary muscle group, optional secondary muscle group, equipment(optional), exercise type (isolation/compound), and for exercises the user has done their set count and last date
- Order: name, muscle, equipment, type, or most done by this user

### Q13. Add exercise to shared library
- Input: user_id (for audit), name, one or more primary muscle groups, optional secondary muscle groups
- Output: exercise_id
- Rule: exercise names are globally unique, case-insensitively

### Region facets (2026-11-14)

Exercise, History and Template queries accept `muscleRegionIds` alongside the
existing group filters. Every selected region must match the same exercise, in
primary or secondary role, together with the other facets. Explicit region rows
win within their group; other groups fall back to their default region and role.
Filter predicates and result hydration share this effective-region definition.
Counts apply these predicates before pagination. Muscle sorting uses the lowest
primary region sort order, then exercise name. Exercise, workout-detail, template
and completed-exercise results expose current `muscleRegions` without replacing
group fields. The group lookup additionally returns the 20 region options.
Browser filters persist region IDs; legacy stored group selections are dropped
while valid equipment/type/ownership and sort selections survive.

The catalog repair audits 840 names from the migrations (820 imported names plus
20 later additions), joins names case-insensitively and excludes user exercises.
Only missing or differing region rows are replaced. Five alternating-raise and
upright-row variants additionally receive primary Side delts. Down restores the
classification from earlier migrations, including absent rows on older IDs.

### Q17. Search and filter selectable exercises
- Input: current user, optional search, multiple muscle IDs, equipment, type, ownership (`editable` or `readOnly`), entity-specific sort, limit, and offset.
- Output: unique selectable exercises with structured primary and secondary assignments and matching pagination totals.
- Search: exact exercise name, approved local aliases, prefix/substring, PostgreSQL trigram typo similarity, then primary/secondary muscle names and equipment. Short unrelated input must not create broad false positives.
- Filter: every selected muscle must match the same exercise in either role; equipment/type compose with those AND conditions.
- Ownership: `editable` requires `created_by_user_id = current user`; `readOnly` includes system exercises and exercises created by another user. Omitted ownership returns all selectable exercises.
- Pagination is required for the full system catalog; clients must not assume the first 100 rows are complete.

### Q18. Manage workout templates
- Input: current user, template name, ordered exercise IDs
- Output: user-owned templates with ordered exercise occurrences and current muscle classifications
- Actions: create, rename, staged multi-add, remove, reorder, duplicate, and delete. Template rows do not expose a per-exercise Replace action.

### Q19. Start or save a template workout
- Start: copy the template exercise occurrences into a new open session in one transaction
- Save: copy a completed session's current exercise IDs/order into a new or existing template
- Output: independent session/template records; no sets or performance values are copied

### Q20. Search, facet, sort, and summarize complete workout history

- Input: user, search text, time zone, optional multiple muscle IDs, equipment, exercise type, sort, limit, offset.
- Search title/type, displayed local dates, exercise names, muscles, and equipment before pagination.
- Facets require one contained exercise to satisfy every active exercise-level condition.
- Output rows include tonnage and an exercise preview. `allTimeSummary` is unfiltered and includes total/completed sessions, total tonnage, average completed duration, and completion rate.
- The History portability UI exposes the canonical row-per-set CSV headers, validation rules, accepted classifications, one complete row, and a downloadable sample without adding another database query.
- CSV export escapes spreadsheet-formula prefixes so user-authored cells are safe to open in spreadsheet software; the escaped text remains valid CSV data.

### Q21. Search and rank workout templates

- Search template name or contained exercise data and apply the shared facets.
- Derive `lastUsedAt` from completed workouts with the exact same exercise multiset: order ignored, duplicate counts preserved, extra/missing occurrences rejected.
- Sort by last used, name, or last edited.

### Q22. Canonical exercise discovery and preferences

- List exercises by search, multiple muscle IDs, equipment, type, ownership/editability, and entity-specific sort.
- Return the canonical equipment/type options and up to five existing-name suggestions.
- Read and update the current user's 5–50 volume heat ceiling.
- Merge user-scoped workout and template references and report both affected record types.
- History, Template, and Exercise List filter/sort state is browser-tab-local and user-scoped; it does not add a database query. Search text is intentionally excluded from persistence.
- Active new-set drafts are user/workout/exercise-scoped browser-local values, not database rows. Their versioned envelope holds `savedAt`, `clientMutationId`, and the draft for at most 24 hours after the last edit.

---

## 5) Progress & Analytics

### Q14. Exercise progress over time (sets)
- Filter: user_id, exercise_id, time range, optionally set_type=working, set_id
- Progress navigation also accepts the user's IANA time zone and returns the number of unique local days with working-set data for each exercise. This is the number of points eligible for the plot.
- Output (time series), illustrated graphically:
  - session_date
  - weight, reps, RIR
- or 
  - session_date
  - weight, reps + RIR added
- or
  - (optional) estimated_1RM
- UI selection: choose one strongest working set per user-local calendar day. If more than one session exists on that day, all eligible sets compete for the single plotted point.

### Q15. Exercise summary stats for a time range
- Filter: user_id, exercise_id, date range
- Output:
  - total_sets, total_reps
  - total_volume (sum weight*reps)
  - average RIR
  - total time of doing this exercise
  - best_top_set (by weight or by estimated 1RM)
- Range-aware `total_sets` and `total_volume` include both working and warmup sets. Progress requests the active 1W/1M/3M range for these widgets and uses the unbounded summary for all-time best-set and estimated-1RM widgets; MAX reuses the unbounded summary.

### Q16. Weekly sets per muscle group
- Filter: user_id, time range
- Output:
  - average weekly weighted muscle sets for each muscle group (primary 1, secondary 0.5 per working set)
  - muscle_group
  - total weighted muscle sets per group, with matching fractional exercise/workout breakdowns

---

## 6) Cardio (deferred / vNext)

Public MVP: deferred. The optional next-feature batch supports owned workout-linked cardio, edit/delete by revision, completed-workout progress and separate CSV import/export (ADR 0026). Standalone cardio remains deferred.

## 7) Account Lifecycle

- Q23–Q25 (waitlist request, invitation issue, invitation consume) were removed with the beta admission flow (ADR 0022). Signup now records the adult/residence attestation and policy versions on `users`. The numbers stay reserved so older references remain unambiguous.
- Q26 export every user-owned profile/workout/template/exercise/preference/onboarding/event/message record without secrets or other-user security data.
- Q27 lock an account for deletion, revoke all sessions, cancel by token/admin, select due accounts and hard-delete the complete ownership graph idempotently. Scheduling is committed only after provider acceptance of its cancellation link; on delivery failure reactivate the account and invalidate the pending token. Finalization continues across individual deletion or notification failures.
- Q28 get/update privacy and onboarding state; increment reliable login/workout counters independently of optional analytics.
- Q29 materialize campaign recipients and select the next eligible message from immutable trigger/audience state; save only a validated configured response.
- Q30 list applicant/user/campaign state for an explicit administrator; list ordinary users with active-session counts; lock, suspend/reactivate, and revoke sessions transactionally; and append every privileged mutation to the audit log.
- Q31 read recent administrator audit events in descending `(created_at, id)` order with an opaque cursor and a maximum page size of 100. Expose only bounded allowlisted detail fields.

Goal 1 workout mutation rows keep nullable mutation IDs so historical data remains valid. The API requires IDs only for new exercise/set creates; there is no generic idempotency table or revision field.

### C1. Log cardio entry in a session OR standalone
- Input: distance, duration, optional notes
- Output: cardio_log_id

### C2. Cardio history
- Filter: user_id, date range
- Output: distance, duration, pace

## Public project activity aggregates

The status feature computes these queries directly from PostgreSQL; no historical public counter
or new telemetry collection is involved:

- Count all `users` with `account_status = 'ACTIVE'`, and retain the existing filtered `USER`
  count separately. Both public account counts use the five-account disclosure threshold.
- Retain the unfiltered `COUNT(*)` of `workout_sessions` as the broad current record total.
- Count sessions with `deleted_at IS NULL`, non-null `ended_at`, and
  `generatedAt - 30 days <= ended_at < generatedAt`.
- Group the same eligible completed sessions by Monday-based UTC completion week, from the
  earliest of eight week starts through the exclusive generation cutoff. Zero-fill missing
  weeks in the status service and identify the current week as partial in the page.

Recent workout queries include administrators and retained sessions regardless of account status.
Imported sessions use `ended_at`, never import/creation time. All windows share one captured clock
value. Existing indexes and direct aggregate scans are sufficient for the small beta; no migration
or speculative aggregate index is introduced. Query-boundary and database tests cover UTC weeks,
rolling boundaries, imports, deleted/open/future sessions, account status and physical erasure.

## Optional time tracking

Time sets are fetched by owned workout or completed exercise history. Working sets join current primary muscle assignments for volume; warmups are excluded. All new writes lock the parent workout and compare revisions. Cardio never joins the muscle-volume query.
