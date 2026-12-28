"use client";

import { primaryMuscleName } from "../../shared/exercise-muscles";

import { useExtendedTracking } from "../../shared/extended-tracking";
import type { TrackingModeFilterValue } from "../../shared/api/catalog-hooks";
import { TrackingModeFilter } from "./tracking-mode-filter";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "../../shared/ui/button";
import { ErrorState, Skeleton } from "../../shared/ui/ui";
import { errorMessage } from "../../shared/api/client";
import { useExerciseMutations, useExercisesInfinite } from "../../shared/api/hooks";
import type { Exercise } from "../../shared/api/types";
import { FacetFilters } from "../workouts/facet-filters";
import { usePersistentFilters } from "../workouts/filter-persistence";
import { ExerciseEditorDialog } from "./exercise-editor-dialog";
import { ExerciseHistoryLine } from "./exercise-history-line";
import { ExerciseMuscleBadges } from "./exercise-muscle-badges";
import { exerciseSortOptions, exerciseSortValues, historySections, type ExerciseSection } from "./exercise-sections";

export function ExercisesScreen({ userId }: { userId: string }): ReactNode {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const { clear, filters, setFilters, setSort, sort } = usePersistentFilters({
    allowedSorts: exerciseSortValues,
    defaultSort: "history",
    surface: "exercises",
    userId
  });
  const [editing, setEditing] = useState<Exercise | "new" | null>(null);
  const trackingEnabled = useExtendedTracking();
  const [trackingMode, setTrackingMode] = useState<TrackingModeFilterValue>("");
  const exercises = useExercisesInfinite({ search, ...filters, sort, ...(trackingEnabled && trackingMode ? { trackingMode } : {}) });
  const exerciseItems = exercises.data?.pages.flatMap((page) => page.items) ?? [];
  const mutations = useExerciseMutations();

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-4 pb-6 pt-4 lg:px-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-title-1 text-text">Exercise library</h1>
        <Button className="-mr-4 shrink-0" onClick={() => setEditing("new")} size="compact" variant="plain">New exercise</Button>
      </div>
      <input aria-label="Search exercises" className="min-h-[3.125rem] w-full rounded-[var(--radius-control)] border border-control-line bg-surface-raised px-3 text-body text-text placeholder:text-text-muted" onChange={(event) => setSearchInput(event.currentTarget.value)} placeholder="Search by exercise, muscle or equipment" type="search" value={searchInput} />
      {trackingEnabled ? <TrackingModeFilter onChange={setTrackingMode} value={trackingMode} /> : null}
      <FacetFilters filters={filters} onChange={setFilters} onClear={clear} onSortChange={(value) => setSort(value as typeof sort)} showEditability sort={sort} sortOptions={exerciseSortOptions} />

      {exercises.isLoading ? <ExerciseSkeleton /> : exercises.isError ? (
        <ErrorState message={errorMessage(exercises.error, "Couldn't load exercises. Check your connection and try again.")} retry={() => void exercises.refetch()} />
      ) : exerciseItems.length === 0 ? (
        <p className="rounded-[var(--radius-card)] bg-surface p-4 text-subhead text-text-secondary">No exercises match this search and these filters.</p>
      ) : (
        <>
          <ExerciseList exercises={exerciseItems} isSearching={search.length > 0} onEdit={setEditing} sort={sort} userId={userId} />
          {exercises.hasNextPage ? <Button className="w-full" disabled={exercises.isFetchingNextPage || exercises.isPlaceholderData} onClick={() => void exercises.fetchNextPage()} size="compact" variant="secondary">{exercises.isFetchingNextPage ? "Loading…" : "Load more exercises"}</Button> : null}
        </>
      )}
      <ExerciseEditorDialog
        exercise={editing}
        isSaving={mutations.create.isPending || mutations.update.isPending}
        onClose={() => setEditing(null)}
        onSave={async (input) => {
          if (editing === "new") await mutations.create.mutateAsync(input);
          else if (editing) await mutations.update.mutateAsync({ exerciseId: editing.id, input });
          setEditing(null);
        }}
        onSelectExisting={() => setEditing(null)}
      />
    </div>
  );
}

function ExerciseList({ exercises, isSearching, onEdit, sort, userId }: { exercises: Exercise[]; isSearching: boolean; onEdit: (exercise: Exercise) => void; sort: string; userId: string }): ReactNode {
  const sections = sort === "history" && !isSearching ? historySections(exercises) : groupedSections(exercises, sort);
  return (
    <div className="space-y-4">
      {sections.map((section, index) => (
        <section key={`${section.title}-${index}`}>
          {section.title ? <h2 className="px-1 pb-1 text-subhead text-text-secondary">{section.title}</h2> : null}
          <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] bg-surface">
            {section.items.map((exercise) => {
              const editable = exercise.createdByUserId === userId;
              return (
                <li className="flex min-h-[3.75rem] items-center justify-between gap-2 py-2 pl-4 pr-2" key={exercise.id}>
                  <div className="min-w-0">
                    <h3 className="line-clamp-2 break-words text-headline text-text" title={exercise.name}>{exercise.name}</h3>
                    <ExerciseHistoryLine exercise={exercise} />
                    <p className="mt-0.5 line-clamp-2 break-words text-subhead text-text-secondary">{[exercise.equipment, exercise.exerciseType].filter(Boolean).map((value) => displayLabel(value as string)).join(", ") || "Not classified"}</p>
                    <ExerciseMuscleBadges exercise={exercise} />
                  </div>
                  {editable ? <Button aria-label={`Edit ${exercise.name}`} className="shrink-0" onClick={() => onEdit(exercise)} size="compact" variant="plain">Edit</Button> : <ReadOnlyInfo exerciseId={exercise.id} system={exercise.createdByUserId === null} />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

// Plain text instead of a tooltip: there is no hover on phones.
function ReadOnlyInfo({ exerciseId, system }: { exerciseId: string; system: boolean }): ReactNode {
  return <span className="shrink-0 px-3 text-footnote text-text-muted" id={`read-only-help-${exerciseId}`}>{system ? "Built in" : "Shared"}</span>;
}

/** One section per run of equal groups, in list order. */
function groupedSections(exercises: Exercise[], sort: string): ExerciseSection[] {
  const sections: ExerciseSection[] = [];
  for (const exercise of exercises) {
    const title = sortGroup(exercise, sort);
    const last = sections[sections.length - 1];
    if (last && last.title === title) last.items.push(exercise);
    else sections.push({ title, items: [exercise] });
  }
  return sections;
}

function sortGroup(exercise: Exercise, sort: string): string { if (sort === "muscle") return primaryMuscleName(exercise); if (sort === "equipment") return exercise.equipment ?? "Unspecified"; if (sort === "type") return exercise.exerciseType ?? "Unspecified"; return ""; }
function displayLabel(value: string): string { return value.charAt(0).toUpperCase() + value.slice(1); }
function ExerciseSkeleton(): ReactNode { return <div className="space-y-2"><Skeleton className="h-[3.75rem]" /><Skeleton className="h-[3.75rem]" /><Skeleton className="h-[3.75rem]" /></div>; }
