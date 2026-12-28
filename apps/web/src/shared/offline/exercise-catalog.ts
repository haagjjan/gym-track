import { apiFetch } from "../api/client";
import type { Exercise } from "../api/types";
import { outboxUser } from "./outbox-store";

/**
 * A copy of the whole exercise list on the phone, so exercises can be searched
 * and added to a workout without a connection (ADR 0025).
 */
export interface CatalogFilters {
  search?: string;
  muscleGroupIds?: string[];
  muscleRegionIds?: string[];
  equipment?: string;
  exerciseType?: string;
  ownership?: string;
  trackingMode?: string;
  sort?: string;
}

export interface CatalogStorage {
  read(): string | null;
  write(value: string): void;
}

const STORAGE_KEY = "gymtrack.exercise-catalog.v1";
const PAGE_SIZE = 100;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

const browserStorage: CatalogStorage = {
  read() {
    try {
      return globalThis.localStorage?.getItem(STORAGE_KEY) ?? null;
    } catch {
      return null;
    }
  },
  write(value) {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, value);
    } catch {
      // No room: adding exercises then needs a connection.
    }
  }
};

let storage: CatalogStorage = browserStorage;
interface CatalogCopy {
  items: Exercise[] | null;
  savedAt: number;
  /** Whose set counts and notes the copy holds. */
  userId: string | null;
}

let cached: (CatalogCopy & { raw: string | null }) | null = null;

export function setCatalogStorage(next: CatalogStorage): void {
  storage = next;
  cached = null;
}

function load(): CatalogCopy {
  const raw = storage.read();

  if (cached?.raw === raw) return cached;

  try {
    const parsed = JSON.parse(raw ?? "null") as { items?: Exercise[]; savedAt?: number; userId?: string } | null;
    cached = { raw, items: Array.isArray(parsed?.items) ? parsed.items : null, savedAt: parsed?.savedAt ?? 0, userId: parsed?.userId ?? null };
  } catch {
    cached = { raw, items: null, savedAt: 0, userId: null };
  }

  return cached;
}

/** The phone's copy. Another person's set counts and notes are left out. */
export function readCatalog(userId: string | null): Exercise[] | null {
  const copy = load();
  if (!copy.items || (userId !== null && copy.userId === userId)) return copy.items;
  return copy.items.map((exercise) => {
    const shared = { ...exercise };
    delete shared.history;
    delete shared.note;
    return shared;
  });
}

/** Keeps the phone's copy in step with a note that was just saved. */
export function setCatalogNote(userId: string | null, exerciseId: string, note: string | null): void {
  const copy = load();
  if (!copy.items || userId === null || copy.userId !== userId) return;
  const items = copy.items.map((exercise) => exercise.id === exerciseId ? withNote(exercise, note) : exercise);
  storage.write(JSON.stringify({ savedAt: copy.savedAt, userId, items }));
}

export function withNote(exercise: Exercise, note: string | null): Exercise {
  const changed = { ...exercise };
  delete changed.note;
  return note ? { ...changed, note } : changed;
}

/** Downloads the full list when the copy is missing, older than a day or someone else's. */
export async function refreshCatalog(userId: string, now = Date.now()): Promise<void> {
  const copy = load();
  if (copy.userId === userId && now - copy.savedAt < MAX_AGE_MS) return;

  const items: Exercise[] = [];

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await apiFetch<{ items: Exercise[]; pagination: { total: number } }>(`/api/exercises?limit=${PAGE_SIZE}&offset=${offset}`);
    // Someone else signed in meanwhile: these counts could be theirs.
    if (outboxUser() !== userId) return;
    items.push(...page.items);

    if (page.items.length === 0 || items.length >= page.pagination.total) break;
  }

  storage.write(JSON.stringify({ savedAt: now, userId, items }));
}

function matchesMode(exercise: Exercise, mode: string | undefined): boolean {
  const own = exercise.trackingMode ?? "reps";

  if (!mode) return true;
  return mode === "strength" ? own !== "cardio" : own === mode;
}

type Rank = (exercise: Exercise) => number | string;

/** The same filters the API applies, on the phone's copy. */
export function filterCatalog(items: readonly Exercise[], filters: CatalogFilters, userId: string | null = null): Exercise[] {
  const search = filters.search?.trim().toLowerCase() ?? "";
  const groups = new Set(filters.muscleGroupIds ?? []);
  const regions = filters.muscleRegionIds ?? [];
  const field = (value: string | null, wanted: string | undefined): boolean =>
    !wanted || (wanted === "unspecified" ? value === null : value === wanted);
  const ranks = sortRanks(filters.sort, search, regions);

  return items
    .filter((exercise) => !search || exercise.name.toLowerCase().includes(search) || (exercise.equipment ?? "").toLowerCase().includes(search) || matchesMuscleName(exercise, search))
    .filter((exercise) => groups.size === 0 || exercise.muscleGroups.some((muscle) => groups.has(muscle.id)))
    .filter((exercise) => regions.every((id) => (exercise.muscleRegions ?? []).some((region) => region.id === id)))
    .filter((exercise) => field(exercise.equipment, filters.equipment) && field(exercise.exerciseType, filters.exerciseType))
    .filter((exercise) => matchesMode(exercise, filters.trackingMode))
    .filter((exercise) => !filters.ownership || (filters.ownership === "editable") === (exercise.createdByUserId !== null && exercise.createdByUserId === userId))
    .sort((left, right) => compareRanks(ranks, left, right) || left.name.localeCompare(right.name));
}

function sortRanks(sort: string | undefined, search: string, regions: readonly string[]): Rank[] {
  if (sort === "muscle") return [(exercise) => exercise.primaryMuscleGroup?.name ?? ""];
  if (sort === "equipment") return [(exercise) => exercise.equipment ?? "~"];
  if (sort === "type") return [(exercise) => exercise.exerciseType ?? "~"];
  if (sort !== "history") return [];

  // Same order as the API: how well it matches, done or not, then most sets and latest.
  const strength: Rank = (exercise) => {
    const name = exercise.name.toLowerCase();
    if (!search || name === search) return 0;
    return name.includes(search) || matchesMuscleName(exercise, search, true) ? 1 : 2;
  };
  return [
    strength,
    (exercise) => exercise.history ? 0 : 1,
    (exercise) => regions.length === 0 || (exercise.muscleRegions ?? []).some((region) => region.role === "PRIMARY" && regions.includes(region.id)) ? 0 : 1,
    (exercise) => -(exercise.history?.setCount ?? 0),
    (exercise) => -Date.parse(exercise.history?.lastDoneAt ?? "1970-01-01")
  ];
}

function compareRanks(ranks: readonly Rank[], left: Exercise, right: Exercise): number {
  for (const rank of ranks) {
    const [a, b] = [rank(left), rank(right)];
    const order = typeof a === "string" ? a.localeCompare(String(b)) : a - Number(b);
    if (order !== 0) return order;
  }
  return 0;
}

/** Muscle groups by name; finer regions also without spaces, so "sidedelts" works. */
function matchesMuscleName(exercise: Exercise, search: string, primaryOnly = false): boolean {
  const counts = (muscle: { role: string }): boolean => !primaryOnly || muscle.role === "PRIMARY";
  if (exercise.muscleGroups.some((muscle) => counts(muscle) && muscle.name.toLowerCase().includes(search))) return true;
  const compact = search.replace(/[^a-z0-9]/g, "");
  return compact.length >= 3 && (exercise.muscleRegions ?? []).some((region) =>
    counts(region) && region.name.toLowerCase().replace(/[^a-z0-9]/g, "").includes(compact));
}
