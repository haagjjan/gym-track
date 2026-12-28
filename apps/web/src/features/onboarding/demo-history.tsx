"use client";

import { useEffect, useState, type ReactNode } from "react";
import { HistoryRow } from "../history/history-row";
import { workingSetNumbers } from "../session/previous-sets";
import { formatKgValue } from "../../shared/format";
import { workoutSummary } from "./demo-data";
import { useDemo, useDemoWorkouts } from "./demo-provider";
import { demoWorkoutHref } from "../../shared/platform/routes";

export function DemoHistory({ workoutId, basePath = "/help/demo" }: { workoutId?: string | undefined; basePath?: string }): ReactNode {
  const { record } = useDemo();
  const workouts = useDemoWorkouts();
  const selected = workouts.find((workout) => workout.id === workoutId);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const workoutLink = (id: string): string => basePath === "/help/demo" ? demoWorkoutHref(id) : `${basePath}/history/${encodeURIComponent(id)}`;
  // Opening a detail is an action; a bare visit to History never completes a lesson.
  useEffect(() => { if (selected) record("opened"); }, [selected, record]);
  if (workoutId) return <div className="mx-auto max-w-3xl space-y-6 px-4 py-4 lg:px-6">
    {selected ? <>
      <h1 className="text-title-1 text-text">{selected.title}</h1>
      {selected.exercises.map((entry) => <section key={entry.id}>
        <h2 className="mb-2 px-4 text-headline text-text">{entry.exercise.name}</h2>
        {entry.sets.length ? <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] bg-surface">{entry.sets.map((set) => <li className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-body text-text" key={set.id}><span className="num">{set.setType === "warmup" ? "Warm-up" : `Set ${workingSetNumbers(entry.sets).get(set.id)}`}: {formatKgValue(set.weightKg)} kg × {set.reps}</span><span className="text-subhead text-text-secondary">RIR {set.rir}</span></li>)}</ul> : <p className="px-4 text-body text-text-secondary">No sets recorded.</p>}
      </section>)}
    </> : <>
      <h1 className="text-title-1 text-text">Example workout</h1>
      <p className="text-body text-text-secondary">This example was reset. Go back to the example history and choose a workout.</p>
    </>}
  </div>;
  return <div className="mx-auto max-w-3xl space-y-4 px-4 py-4 lg:px-6">
    <h1 className="text-title-1 text-text">Workout history</h1>
    <p className="text-body text-text-secondary">{workouts.length} example workouts. Tap one to see its sets.</p>
    <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] bg-surface">{workouts.map((workout) => <HistoryRow detail={workout} detailHref={workoutLink(workout.id)} isExpanded={expandedId === workout.id} key={workout.id}
      onToggle={() => { record("expanded"); setExpandedId((current) => current === workout.id ? null : workout.id); }} workout={workoutSummary(workout)} />)}</ul>
  </div>;
}
