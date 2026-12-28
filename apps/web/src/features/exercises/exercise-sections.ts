import type { Exercise } from "../../shared/api/types";
import { formatDay } from "../../shared/format";

export const exerciseSortOptions = [
  { value: "history", label: "Most done" },
  { value: "name", label: "Name A–Z" },
  { value: "muscle", label: "Muscle" },
  { value: "equipment", label: "Equipment" },
  { value: "type", label: "Type" }
];

export const exerciseSortValues = ["history", "name", "muscle", "equipment", "type"] as const;
export type ExerciseSort = (typeof exerciseSortValues)[number];

export interface ExerciseSection {
  title: string;
  items: Exercise[];
}

/** Splits a "most done" list; one untitled section while nothing was done yet. */
export function historySections(exercises: readonly Exercise[]): ExerciseSection[] {
  const done = exercises.filter((exercise) => exercise.history);
  const rest = exercises.filter((exercise) => !exercise.history);
  if (done.length === 0) return [{ title: "", items: rest }];
  return [
    { title: "Your exercises", items: done },
    ...(rest.length > 0 ? [{ title: "Other exercises", items: rest }] : [])
  ];
}

/** "42 sets, last done Wed 3 Dec"; null for an exercise that was never done. */
export function exerciseHistoryLabel(exercise: Pick<Exercise, "history" | "trackingMode">, now: Date = new Date()): string | null {
  if (!exercise.history) return null;
  const { lastDoneAt, setCount } = exercise.history;
  const [one, many] = exercise.trackingMode === "cardio" ? ["entry", "entries"] : ["set", "sets"];
  const day = formatDay(lastDoneAt, now);
  const lastDone = day === "Today" || day === "Yesterday" ? day.toLowerCase() : day;
  return `${setCount} ${setCount === 1 ? one : many}, last done ${lastDone}`;
}
