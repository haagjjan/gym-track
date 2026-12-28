import { sql, type RawBuilder } from "kysely";

/** What one user has logged for an exercise, from their finished workouts. */
export interface ExerciseHistory {
  setCount: number;
  lastDoneAt: Date;
}

interface ExerciseHistoryRow extends ExerciseHistory {
  exerciseId: string;
}

/**
 * One row per exercise the user has done: working sets and cardio entries.
 * Without a user it has no rows, so callers can always join it.
 */
export function exerciseHistoryFor(userId: string | undefined): RawBuilder<ExerciseHistoryRow> {
  const finishedWorkouts = sql`
    workout_sessions.user_id = ${userId ?? null}::uuid
    and workout_sessions.ended_at is not null
    and workout_sessions.deleted_at is null
  `;

  return sql<ExerciseHistoryRow>`(
    select
      logged.exercise_id as "exerciseId",
      count(*)::int as "setCount",
      max(logged.started_at) as "lastDoneAt"
    from (
      select session_exercises.exercise_id, workout_sessions.started_at
      from workout_sessions
      join session_exercises
        on session_exercises.workout_session_id = workout_sessions.id
       and session_exercises.deleted_at is null
      join sets
        on sets.session_exercise_id = session_exercises.id
       and sets.deleted_at is null
       and sets.set_type = 'working'
      where ${finishedWorkouts}
      union all
      select timed_sets.exercise_id, workout_sessions.started_at
      from workout_sessions
      join timed_sets
        on timed_sets.workout_session_id = workout_sessions.id
       and timed_sets.deleted_at is null
       and timed_sets.set_type = 'working'
      where ${finishedWorkouts}
      union all
      select cardio_entries.exercise_id, workout_sessions.started_at
      from workout_sessions
      join cardio_entries
        on cardio_entries.workout_session_id = workout_sessions.id
       and cardio_entries.deleted_at is null
       and cardio_entries.exercise_id is not null
      where ${finishedWorkouts}
    ) logged
    group by logged.exercise_id
  )`;
}
