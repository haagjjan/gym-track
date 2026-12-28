import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { sql, type Kysely } from "kysely";
import { createDatabase, type AppDatabase } from "../../db/database.js";
import { createUserAccountRepository } from "../users/user-account.repository.js";
import { findWorkoutDetail } from "../workouts/workout-detail.repository.js";
import { mergeExerciseNotes } from "./exercise-notes.repository.js";
import { createExerciseRepository } from "./exercise.repository.js";
import { createExerciseService } from "./exercise.service.js";

const databaseUrl = process.env.INTEGRATION_DATABASE_URL;

describe("exercise notes", { skip: databaseUrl ? false : "INTEGRATION_DATABASE_URL is not set" }, () => {
  const db = createDatabase(databaseUrl ?? "postgresql://unused");
  after(() => db.destroy());

  async function withRollback(run: (trx: Kysely<AppDatabase>) => Promise<void>): Promise<void> {
    const rollback = new Error("fixture rollback");
    try {
      await db.transaction().execute(async (trx) => { await run(trx); throw rollback; });
    } catch (error) { if (error !== rollback) throw error; }
  }

  it("shows each user only their own note, in lists, workouts and the export", () => withRollback(async (trx) => {
    const [me, other] = [await addUser(trx), await addUser(trx)];
    const [bench] = await exerciseIds(trx);
    const service = createExerciseService({ repository: createExerciseRepository(trx) });
    const listed = async (userId: string) =>
      (await service.listExercises(userId, { limit: 100, offset: 0, search: "Bench Press" })).items.find((item) => item.id === bench)?.note;
    const inWorkout = async (userId: string) =>
      (await findWorkoutDetail(trx, userId, await addWorkout(trx, userId, bench)))?.exercises[0]?.exercise.note;

    assert.equal(await service.saveNote(me, bench, "Seat height 3"), true);
    assert.equal(await service.saveNote(me, bench, "Seat height 4"), true);
    assert.equal(await service.saveNote(other, bench, "Wide grip"), true);
    assert.deepEqual([await listed(me), await listed(other)], ["Seat height 4", "Wide grip"]);
    assert.deepEqual([await inWorkout(me), await inWorkout(other)], ["Seat height 4", "Wide grip"]);
    const exported = await createUserAccountRepository(trx).exportAccount(me) as { exerciseNotes: { exerciseName: string; note: string }[] };
    assert.deepEqual(exported.exerciseNotes.map((item) => [item.exerciseName, item.note]), [["Bench Press", "Seat height 4"]]);

    await service.saveNote(me, bench, null);
    assert.deepEqual([await listed(me), await inWorkout(me), await listed(other)], [undefined, undefined, "Wide grip"]);
    assert.equal(await service.saveNote(me, randomUUID(), "Unknown exercise"), false);
  }));

  it("moves the note along with a merge and never loses one", () => withRollback(async (trx) => {
    const [me, other] = [await addUser(trx), await addUser(trx)];
    const [source, target] = await exerciseIds(trx);
    const repository = createExerciseRepository(trx);
    const notes = async (userId: string) =>
      (await trx.selectFrom("exercise_notes").select(["exercise_id", "note"]).where("user_id", "=", userId).execute()).map((row) => [row.exercise_id, row.note]);
    await repository.saveNote(other, source, "Untouched", new Date());

    await mergeExerciseNotes(trx, me, source, target, new Date());
    assert.deepEqual(await notes(me), []);
    await repository.saveNote(me, source, "Seat height 4", new Date());
    await mergeExerciseNotes(trx, me, source, target, new Date());
    assert.deepEqual(await notes(me), [[target, "Seat height 4"]]);
    await repository.saveNote(me, source, "Seat height 4", new Date());
    await mergeExerciseNotes(trx, me, source, target, new Date());
    assert.deepEqual(await notes(me), [[target, "Seat height 4"]]);
    await repository.saveNote(me, source, "Elbows in", new Date());
    await mergeExerciseNotes(trx, me, source, target, new Date());
    assert.deepEqual(await notes(me), [[target, "Seat height 4\nElbows in"]]);
    assert.deepEqual(await notes(other), [[source, "Untouched"]]);
  }));
});

async function addUser(db: Kysely<AppDatabase>): Promise<string> {
  const id = randomUUID();
  await sql`insert into users(id,email,username,password_hash) values (${id},${`${id}@example.test`},${id},'unused')`.execute(db);
  return id;
}

async function exerciseIds(db: Kysely<AppDatabase>): Promise<[string, string]> {
  const id = async (name: string): Promise<string> =>
    (await db.selectFrom("exercises").select("id").where("name", "=", name).where("deleted_at", "is", null).executeTakeFirstOrThrow()).id;
  return [await id("Bench Press"), await id("Arnold Press")];
}

async function addWorkout(db: Kysely<AppDatabase>, userId: string, exerciseId: string): Promise<string> {
  const id = randomUUID();
  await sql`insert into workout_sessions(id,user_id,started_at,ended_at) values (${id},${userId},now(),now())`.execute(db);
  await sql`insert into session_exercises(id,workout_session_id,exercise_id,position) values (${randomUUID()},${id},${exerciseId},1)`.execute(db);
  return id;
}
