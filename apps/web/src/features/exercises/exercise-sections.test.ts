import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Exercise } from "../../shared/api/types";
import { exerciseHistoryLabel, historySections } from "./exercise-sections";

const now = new Date("2026-12-28T12:00:00");
const exercise = (name: string, setCount?: number): Exercise => ({
  id: name, name, ...(setCount ? { history: { setCount, lastDoneAt: "2026-12-02T10:00:00" } } : {})
}) as Exercise;

describe("exercise sections", () => {
  it("puts done exercises first and keeps the order within each section", () => {
    const sections = historySections([exercise("Row", 9), exercise("Curl", 3), exercise("Ab wheel")]);
    assert.deepEqual(sections.map(({ title, items }) => [title, items.map((item) => item.name)]), [
      ["Your exercises", ["Row", "Curl"]],
      ["Other exercises", ["Ab wheel"]]
    ]);
  });

  it("has no headings before anything was done, and no empty section", () => {
    assert.deepEqual(historySections([exercise("Ab wheel")]).map((section) => section.title), [""]);
    assert.deepEqual(historySections([exercise("Row", 1)]).map((section) => section.title), ["Your exercises"]);
  });

  it("words the history of an exercise", () => {
    assert.equal(exerciseHistoryLabel(exercise("Row", 42), now), "42 sets, last done Wed 2 Dec");
    assert.equal(exerciseHistoryLabel({ history: { setCount: 1, lastDoneAt: "2026-12-28T08:00:00" } }, now), "1 set, last done today");
    assert.equal(exerciseHistoryLabel({ trackingMode: "cardio", history: { setCount: 2, lastDoneAt: "2026-12-27T08:00:00" } }, now), "2 entries, last done yesterday");
    assert.equal(exerciseHistoryLabel(exercise("Ab wheel"), now), null);
  });
});
