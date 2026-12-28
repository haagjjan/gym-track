import type { ExerciseRecord } from "./exercise.repository.js";

export interface MuscleGroupShape {
  id: string;
  slug: string;
  name: string;
}

interface ExerciseMuscleGroupShape extends MuscleGroupShape {
  role: "PRIMARY" | "SECONDARY";
}

export interface ExerciseShape {
  trackingMode?: "time" | "cardio";
  id: string;
  name: string;
  equipment: string | null;
  exerciseType: string | null;
  primaryMuscleGroup: MuscleGroupShape;
  primaryMuscleGroups: MuscleGroupShape[];
  secondaryMuscleGroups: MuscleGroupShape[];
  muscleGroups: ExerciseMuscleGroupShape[];
  muscleRegions?: ExerciseMuscleGroupShape[];
  history?: { setCount: number; lastDoneAt: string };
  note?: string;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MuscleGroupList {
  regions?: MuscleGroupShape[];
  items: MuscleGroupShape[];
}

export interface ExerciseList {
  items: ExerciseShape[];
  pagination: {
    limit: number;
    offset: number;
    total: number;
  };
}

export function toExerciseShape(record: ExerciseRecord): ExerciseShape {
  return {
    id: record.id,
    ...(record.trackingMode && record.trackingMode !== "reps" ? { trackingMode: record.trackingMode } : {}),
    name: record.name,
    equipment: record.equipment,
    exerciseType: record.exerciseType,
    primaryMuscleGroup: toMuscleGroupShape(record.primaryMuscleGroup),
    primaryMuscleGroups: record.primaryMuscleGroups.map(toMuscleGroupShape),
    secondaryMuscleGroups: record.secondaryMuscleGroups.map(toMuscleGroupShape),
    ...(record.muscleRegions ? { muscleRegions: record.muscleRegions.map((region) => ({ ...toMuscleGroupShape(region), role: region.role })) } : {}),
    muscleGroups: [
      ...record.primaryMuscleGroups.map((muscle) => ({
        ...toMuscleGroupShape(muscle),
        role: "PRIMARY" as const
      })),
      ...record.secondaryMuscleGroups.map((muscle) => ({
        ...toMuscleGroupShape(muscle),
        role: "SECONDARY" as const
      }))
    ],
    ...(record.history ? { history: { setCount: record.history.setCount, lastDoneAt: record.history.lastDoneAt.toISOString() } } : {}),
    ...(record.note ? { note: record.note } : {}),
    createdByUserId: record.createdByUserId,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString()
  };
}

export function toMuscleGroupShape(record: MuscleGroupShape): MuscleGroupShape {
  return {
    id: record.id,
    slug: record.slug,
    name: record.name
  };
}
