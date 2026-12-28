import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SessionExercise, SetType } from "../../shared/api/types";
import { previousWorkingSets, setName, workingSetNumbers } from "./previous-sets";
import { suggestedDraft } from "./set-draft-storage";

const previous = (setOrder: number, setType: SetType, weightKg: string, setId = `${setType}-${setOrder}`) =>
  ({ setId, setOrder, setType, weightKg, reps: 8, rir: 2 });

function exercise(sets: ReturnType<typeof previous>[] | null, id = "bench"): SessionExercise {
  return {
    id: `entry-${id}`, position: 1, exercise: { id }, sets: [],
    previousPerformance: sets && { workoutId: "w", workoutTitle: null, workoutStartedAt: "2026-12-01T10:00:00Z", bestSet: sets.at(-1), sets }
  } as unknown as SessionExercise;
}

describe("sets from last time", () => {
  it("numbers working sets only", () => {
    const numbers = workingSetNumbers([
      { id: "a", setType: "warmup" }, { id: "b", setType: "working" }, { id: "c", setType: "warmup" }, { id: "d", setType: "working" }
    ]);
    assert.deepEqual([...numbers], [["b", 1], ["d", 2]]);
    assert.deepEqual([setName(numbers.get("d")), setName(numbers.get("a"))], ["set 2", "warm-up"]);
  });

  it("lists last time's working sets in order", () => {
    const bench = exercise([previous(1, "warmup", "40"), previous(2, "working", "80.00"), previous(3, "working", "77.50")]);
    assert.deepEqual(previousWorkingSets(bench).map((set) => set.weightKg), ["80.00", "77.50"]);
  });

  it("falls back to the best set in an older stored answer", () => {
    const old = exercise([previous(2, "working", "80")]);
    delete old.previousPerformance!.sets;
    assert.deepEqual(previousWorkingSets(old).map((set) => set.weightKg), ["80"]);
    assert.equal(suggestedDraft(old).weightKg, "80");
  });

  it("has nothing to show for a first time", () => {
    assert.deepEqual(previousWorkingSets(exercise(null)), []);
  });
});
