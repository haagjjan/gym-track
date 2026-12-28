import { sql, type Kysely } from "kysely";
import type { AppDatabase } from "../../db/database.js";

/** Saves the user's one note for an exercise; null removes it. False when the exercise doesn't exist. */
export async function saveExerciseNote(
  db: Kysely<AppDatabase>,
  userId: string,
  exerciseId: string,
  note: string | null,
  now: Date
): Promise<boolean> {
  // Retired exercises count too: they still appear in earlier workouts.
  const exercise = await db.selectFrom("exercises").select("id").where("id", "=", exerciseId).executeTakeFirst();
  if (!exercise) return false;

  if (note === null) {
    await db.deleteFrom("exercise_notes").where("user_id", "=", userId).where("exercise_id", "=", exerciseId).execute();
    return true;
  }
  await db
    .insertInto("exercise_notes")
    .values({ user_id: userId, exercise_id: exerciseId, note, updated_at: now })
    .onConflict((conflict) => conflict.columns(["user_id", "exercise_id"]).doUpdateSet({ note, updated_at: now }))
    .execute();
  return true;
}

export async function findExerciseNotes(
  db: Kysely<AppDatabase>,
  userId: string,
  exerciseIds: string[]
): Promise<Map<string, string>> {
  if (exerciseIds.length === 0) return new Map();
  const rows = await db
    .selectFrom("exercise_notes")
    .select(["exercise_id as exerciseId", "note"])
    .where("user_id", "=", userId)
    .where("exercise_id", "in", exerciseIds)
    .execute();
  return new Map(rows.map((row) => [row.exerciseId, row.note]));
}

/** Moves the note along with a merge. Two different notes are kept, one below the other. */
export async function mergeExerciseNotes(
  db: Kysely<AppDatabase>,
  userId: string,
  sourceExerciseId: string,
  targetExerciseId: string,
  mergedAt: Date
): Promise<void> {
  await sql`
    insert into exercise_notes (user_id, exercise_id, note, updated_at)
    select user_id, ${targetExerciseId}::uuid, note, ${mergedAt}
    from exercise_notes
    where user_id = ${userId} and exercise_id = ${sourceExerciseId}
    on conflict (user_id, exercise_id) do update set
      note = case
        when exercise_notes.note = excluded.note then exercise_notes.note
        else exercise_notes.note || chr(10) || excluded.note
      end,
      updated_at = excluded.updated_at
  `.execute(db);
  await db.deleteFrom("exercise_notes").where("user_id", "=", userId).where("exercise_id", "=", sourceExerciseId).execute();
}
