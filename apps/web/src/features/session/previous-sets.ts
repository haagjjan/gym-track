import type { PreviousPerformanceSet, SessionExercise, SetType } from "../../shared/api/types";

interface LoggedSet {
  id: string;
  setType: SetType;
}

/** Working sets count 1, 2, 3; warm-ups have no number, so they don't shift them. */
export function workingSetNumbers(sets: readonly LoggedSet[]): Map<string, number> {
  const numbers = new Map<string, number>();
  for (const set of sets) if (set.setType === "working") numbers.set(set.id, numbers.size + 1);
  return numbers;
}

/** "set 2", or "warm-up" for a set without a number. */
export function setName(number: number | undefined): string {
  return number === undefined ? "warm-up" : `set ${number}`;
}

/** Last time's working sets, in order. */
export function previousWorkingSets(exercise: SessionExercise): PreviousPerformanceSet[] {
  const previous = exercise.previousPerformance;
  if (!previous) return [];
  return (previous.sets?.length ? previous.sets : [previous.bestSet]).filter((set) => set.setType === "working");
}
