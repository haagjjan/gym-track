import type { ReactNode } from "react";
import type { Exercise } from "../../shared/api/types";
import { exerciseHistoryLabel } from "./exercise-sections";

export function ExerciseHistoryLine({ exercise }: { exercise: Exercise }): ReactNode {
  const label = exerciseHistoryLabel(exercise);
  return label ? <span className="num mt-0.5 block text-footnote font-semibold text-text">{label}</span> : null;
}
