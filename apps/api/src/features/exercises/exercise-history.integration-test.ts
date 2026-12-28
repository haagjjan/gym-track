import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { sql, type Kysely } from "kysely";
import { createDatabase, type AppDatabase } from "../../db/database.js";
import { createExerciseRepository } from "./exercise.repository.js";
import { createExerciseService } from "./exercise.service.js";

const databaseUrl = process.env.INTEGRATION_DATABASE_URL;

describe("exercises by personal history", { skip: databaseUrl ? false : "INTEGRATION_DATABASE_URL is not set" }, () => {
  const db = createDatabase(databaseUrl ?? "postgresql://unused");
  after(() => db.destroy());

  it("ranks by the user's own finished working sets, also in searches and region filters", async () => {
    const rollback = new Error("fixture rollback");
    try {
      await db.transaction().execute(async (trx) => {
        const [me, other] = [await addUser(trx), await addUser(trx)];
        const id = await catalogIds(trx, ["Cable Lateral Raise", "Dumbbell Lateral Raise", "Side Lateral Raise", "Arnold Press"]);
        const side = (await trx.selectFrom("muscle_regions").select("id").where("slug", "=", "delts_side").executeTakeFirstOrThrow()).id;
        // Arnold Press trains the side delts only as a secondary muscle in this fixture.
        await sql`delete from exercise_muscle_regions where exercise_id = ${id("Arnold Press")}`.execute(trx);
        await trx.insertInto("exercise_muscle_regions").values({ exercise_id: id("Arnold Press"), muscle_region_id: side, role: "SECONDARY" }).execute();

        await addWorkout(trx, me, "2026-12-01", { [id("Cable Lateral Raise")]: ["working", "working", "warmup"], [id("Arnold Press")]: Array(9).fill("working") });
        await addWorkout(trx, me, "2026-12-08", { [id("Cable Lateral Raise")]: ["working"], [id("Side Lateral Raise")]: ["warmup"] });
        await addWorkout(trx, me, null, { [id("Dumbbell Lateral Raise")]: ["working"] });
        await addWorkout(trx, other, "2026-12-09", { [id("Dumbbell Lateral Raise")]: Array(20).fill("working") });

        const service = createExerciseService({ repository: createExerciseRepository(trx) });
        const list = async (query: { search?: string; muscleRegionIds?: string[]; limit?: number; offset?: number }) =>
          (await service.listExercises(me, { sort: "history", limit: 100, offset: 0, ...query })).items;

        const all = await list({ limit: 3 });
        assert.deepEqual(all.slice(0, 2).map((item) => [item.name, item.history?.setCount]), [["Arnold Press", 9], ["Cable Lateral Raise", 3]]);
        assert.equal(all[1]!.history!.lastDoneAt, "2026-12-08T10:00:00.000Z");
        assert.equal(all[2]!.history, undefined, "warm-ups, open workouts and other users do not count");

        for (const search of ["side delts", "sidedelts", "Side-Delts"]) {
          const found = await list({ search });
          assert.equal(found[0]!.name, "Cable Lateral Raise", `${search}: a done primary match leads`);
          assert.ok(found.findIndex((item) => item.name === "Side Lateral Raise") < found.findIndex((item) => item.name === "Arnold Press"));
        }
        assert.deepEqual((await list({ muscleRegionIds: [side] })).slice(0, 2).map((item) => item.name), ["Cable Lateral Raise", "Arnold Press"]);
        assert.equal((await list({ search: "Side Lateral Raise" }))[0]!.name, "Side Lateral Raise", "an exact name stays first");
        assert.equal((await list({ search: "lateral raise" }))[0]!.name, "Cable Lateral Raise");

        const paged = [...await list({ limit: 100 }), ...await list({ limit: 100, offset: 100 })].map((item) => item.id);
        assert.equal(new Set(paged).size, 200, "pages do not overlap");
        throw rollback;
      });
    } catch (error) { if (error !== rollback) throw error; }
  });

  it("counts time sets and cardio, skips deleted data, and breaks ties by the last date", async () => {
    const rollback = new Error("fixture rollback");
    try {
      await db.transaction().execute(async (trx) => {
        const me = await addUser(trx);
        const id = await catalogIds(trx, ["Copenhagen Plank", "Elliptical", "Cable Lateral Raise", "Arnold Press", "Bench Press"]);
        const workout = await addWorkout(trx, me, "2026-12-01", { [id("Arnold Press")]: ["working", "working"] });
        await addWorkout(trx, me, "2026-12-05", { [id("Cable Lateral Raise")]: ["working", "working"] });
        const deleted = await addWorkout(trx, me, "2026-12-06", { [id("Bench Press")]: ["working"] });
        await sql`update workout_sessions set deleted_at = now() where id = ${deleted}`.execute(trx);
        for (const type of ["working", "working", "working", "warmup"]) {
          await sql`insert into timed_sets(id,workout_session_id,exercise_id,set_type,duration_seconds,create_fingerprint) values (${randomUUID()},${workout},${id("Copenhagen Plank")},${type},60,'fixture')`.execute(trx);
        }
        for (const [exerciseId, deletedAt] of [[id("Elliptical"), null], [id("Elliptical"), "2026-12-02"], [null, null]]) {
          await sql`insert into cardio_entries(id,workout_session_id,exercise_id,activity,duration_seconds,create_fingerprint,deleted_at) values (${randomUUID()},${workout},${exerciseId},'Fixture',600,'fixture',${deletedAt})`.execute(trx);
        }

        const list = async (extendedTracking: boolean) =>
          (await createExerciseService({ repository: createExerciseRepository(trx), extendedTracking }).listExercises(me, { sort: "history", limit: 20, offset: 0 }))
            .items.filter((item) => item.history).map((item) => [item.name, item.history!.setCount]);
        assert.deepEqual(await list(true), [["Copenhagen Plank", 3], ["Cable Lateral Raise", 2], ["Arnold Press", 2], ["Elliptical", 1]]);
        assert.deepEqual(await list(false), [["Cable Lateral Raise", 2], ["Arnold Press", 2]]);
        throw rollback;
      });
    } catch (error) { if (error !== rollback) throw error; }
  });
});

async function addUser(db: Kysely<AppDatabase>): Promise<string> {
  const id = randomUUID();
  await sql`insert into users(id,email,username,password_hash) values (${id},${`${id}@example.test`},${id},'unused')`.execute(db);
  return id;
}

async function catalogIds(db: Kysely<AppDatabase>, names: string[]): Promise<(name: string) => string> {
  const rows = await db.selectFrom("exercises").select(["id", "name"]).where("name", "in", names).execute();
  return (name) => {
    const row = rows.find((item) => item.name === name);
    assert.ok(row, `${name} is in the catalog`);
    return row.id;
  };
}

/** A workout with the given sets per exercise; `day` null leaves it open. */
async function addWorkout(db: Kysely<AppDatabase>, userId: string, day: string | null, exercises: Record<string, string[]>): Promise<string> {
  const workoutId = randomUUID();
  const start = `${day ?? "2026-12-10"}T10:00:00Z`;
  await sql`insert into workout_sessions(id,user_id,started_at,ended_at) values (${workoutId},${userId},${start},${day ? `${day}T11:00:00Z` : null})`.execute(db);
  for (const [index, [exerciseId, setTypes]] of Object.entries(exercises).entries()) {
    const sessionExerciseId = randomUUID();
    await sql`insert into session_exercises(id,workout_session_id,exercise_id,position) values (${sessionExerciseId},${workoutId},${exerciseId},${index + 1})`.execute(db);
    for (const [order, setType] of setTypes.entries()) {
      await sql`insert into sets(id,session_exercise_id,set_order,set_type,weight_kg,reps,rir) values (${randomUUID()},${sessionExerciseId},${order + 1},${setType},10,10,2)`.execute(db);
    }
  }
  return workoutId;
}
