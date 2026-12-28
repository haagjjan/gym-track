export interface MuscleGroup {
  id: string;
  slug: string;
  name: string;
}

export interface ExerciseMuscleGroup extends MuscleGroup {
  role: "PRIMARY" | "SECONDARY";
}

export type TrackingMode = "time" | "cardio";

export interface Exercise {
  /** Absent for weight-and-reps exercises. */
  trackingMode?: TrackingMode;
  id: string;
  name: string;
  equipment: string | null;
  exerciseType: string | null;
  primaryMuscleGroup: MuscleGroup;
  primaryMuscleGroups: MuscleGroup[];
  secondaryMuscleGroups: MuscleGroup[];
  muscleGroups: ExerciseMuscleGroup[];
  muscleRegions?: ExerciseMuscleGroup[];
  /** In exercise lists only: working sets (or cardio entries) this user has logged. */
  history?: { setCount: number; lastDoneAt: string };
  /** This user's own note, such as "Seat height 4". In lists and workouts; absent when empty. */
  note?: string;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type SetType = "working" | "warmup";

export interface WorkoutSet {
  id: string;
  setOrder: number;
  setType: SetType;
  weightKg: string;
  reps: number;
  rir: number;
  restTimeSeconds: number | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PreviousPerformanceSet {
  setId: string;
  setOrder: number;
  weightKg: string;
  reps: number;
  rir: number;
  setType: SetType;
}

export interface SessionExercise {
  id: string;
  position: number;
  exercise: Exercise;
  sets: WorkoutSet[];
  previousPerformance: {
    workoutId: string;
    workoutTitle: string | null;
    workoutStartedAt: string;
    bestSet: PreviousPerformanceSet & { setType: "working" };
    sets?: PreviousPerformanceSet[];
  } | null;
}

export interface WorkoutSummary {
  cardioEntries?: number;
  id: string;
  title: string | null;
  workoutType: string | null;
  startedAt: string;
  endedAt: string | null;
  isOpen: boolean;
  totalExercises: number;
  totalSets: number;
  tonnageKg: string;
  exercisePreview: Array<Pick<Exercise, "id" | "name" | "equipment" | "exerciseType">>;
  sourceTemplateId: string | null;
}

export interface WorkoutDetail extends Omit<WorkoutSummary, "totalExercises" | "totalSets" | "tonnageKg" | "exercisePreview"> {
  exercises: SessionExercise[];
}

export interface Pagination {
  total: number;
  limit: number;
  offset: number;
}

export interface ListWorkoutsPayload {
  items: WorkoutSummary[];
  pagination: Pagination;
  allTimeSummary: {
    totalSessions: number;
    completedSessions: number;
    cumulativeTonnageKg: string;
    averageCompletedDurationSeconds: number | null;
    completionRate: number;
  };
}

export interface CompletedExercise extends Exercise {
  lastDoneAt: string;
  plottedSetCount: number;
  totalSets: number;
}

export interface ExerciseProgressItem {
  workoutId: string;
  sessionExerciseId: string;
  setId: string;
  sessionDate: string;
  setOrder: number;
  setType: SetType;
  weightKg: string;
  reps: number;
  rir: number;
  estimatedOneRepMaxKg: string;
}

export interface ExerciseSummaryPayload {
  exerciseId: string;
  totalSets: number;
  totalReps: number;
  totalVolumeKg: string;
  averageRir: number | null;
  bestTopSet: {
    workoutId: string;
    setId: string;
    sessionDate: string;
    weightKg: string;
    reps: number;
    rir: number;
    estimatedOneRepMaxKg: string;
  } | null;
}

export interface WeeklyVolumeWeekItem {
  muscleGroup: MuscleGroup;
  /** Weighted muscle sets: primary 1, secondary 0.5 per working set. */
  workingSets: number;
  exercises: { id: string; name: string; workingSets: number }[];
  recentSessions: { workoutId: string; sessionDate: string; workingSets: number }[];
}

export interface WeeklyVolumeWeekRegionItem extends Omit<WeeklyVolumeWeekItem, "muscleGroup"> {
  muscleRegion: { id: string; slug: string; name: string; muscleGroupSlug: string };
}

export interface WeeklyVolumePayload {
  weeks: {
    weekStart: string;
    weekEnd: string;
    items: WeeklyVolumeWeekItem[];
    /** The same sets by finer muscle region. Absent in example data. */
    regionItems?: WeeklyVolumeWeekRegionItem[];
  }[];
}

export interface SetInput {
  setType: SetType;
  weightKg: string;
  reps: number;
  rir: number;
  restTimeSeconds: number | null;
  note: string | null;
}

export interface UpdateWorkoutInput {
  startedAt?: string;
  endedAt?: string;
  title?: string | null;
}

export interface MergeExercisesResult {
  source: { id: string; name: string; retired: boolean };
  target: { id: string; name: string };
  reassignedSessionExercises: number;
  reassignedTemplateExercises: number;
  affectedWorkouts: number;
  affectedTemplates: number;
  affectedSets: number;
}

export interface CreateExerciseInput {
  name: string;
  equipment: string | null;
  exerciseType: string | null;
  primaryMuscleGroupIds: string[];
  secondaryMuscleGroupIds: string[];
  confirmNameWarning?: boolean;
  trackingMode?: "reps" | TrackingMode;
}

export type UpdateExerciseInput = CreateExerciseInput;

export interface WorkoutTemplateExercise {
  id: string;
  position: number;
  exercise: Pick<Exercise, "id" | "name" | "equipment" | "exerciseType" | "muscleGroups" | "muscleRegions">;
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  exercises: WorkoutTemplateExercise[];
  createdAt: string;
  updatedAt: string;
  lastUsedAt: string | null;
}

export interface ExerciseOptions {
  equipment: string[];
  exerciseTypes: string[];
}

export interface UserPreferences {
  volumeHeatCeiling: number;
}

export interface ExerciseNameReviewDetails {
  normalizedName: string;
  reasons: { code: string; message: string }[];
  suggestions: string[];
}
