"use client";

import { useRef, useState } from "react";
import { errorMessage } from "../../shared/api/client";
import type { useSessionMutations } from "../../shared/api/hooks";
import type { SessionExercise } from "../../shared/api/types";
import { haptic } from "../../shared/platform/native";

interface Removed {
  exercise: SessionExercise;
  index: number;
}

/**
 * Removing an exercise from the workout's list. Nothing logged: it goes at once
 * and can be undone. Something logged: it asks first, because the sets go too.
 */
export function useExerciseRemoval({ countLogged, exercises, mutations, onError, onStatus }: {
  /** Logged sets or entries, or `null` while that isn't known yet. */
  countLogged: (exercise: SessionExercise) => number | null;
  exercises: SessionExercise[];
  mutations: ReturnType<typeof useSessionMutations>;
  onError: (message: string | null) => void;
  onStatus: (message: string) => void;
}): {
  cancel: () => void;
  confirm: () => void;
  confirming: SessionExercise | null;
  dismissUndo: () => void;
  hiddenId: string | null;
  isBusy: boolean;
  request: (id: string) => void;
  undo: () => void;
  undoable: Removed | null;
} {
  const [confirming, setConfirming] = useState<SessionExercise | null>(null);
  const [hiddenId, setHiddenId] = useState<string | null>(null);
  const [undoable, setUndoable] = useState<Removed | null>(null);
  const [isWorking, setIsWorking] = useState(false);
  // Set before the next render, so a fast second tap can't start the same thing twice.
  const working = useRef(false);
  // One list change at a time: the server only takes an order that names every exercise.
  const isBusy = isWorking || mutations.addExercise.isPending || mutations.removeExercise.isPending || mutations.reorderExercises.isPending;
  const latest = useRef(exercises);
  latest.current = exercises;

  function setBusy(next: boolean): void {
    working.current = next;
    setIsWorking(next);
  }

  function request(id: string): void {
    const exercise = exercises.find((item) => item.id === id);
    if (!exercise || isBusy || working.current) return;
    if (countLogged(exercise) === 0) void remove(exercise, true);
    else setConfirming(exercise);
  }

  async function remove(exercise: SessionExercise, canUndo: boolean): Promise<void> {
    if (working.current) return;
    const index = latest.current.findIndex((item) => item.id === exercise.id);
    haptic("warning");
    onError(null);
    setUndoable(null);
    setBusy(true);
    if (canUndo) setHiddenId(exercise.id);
    try {
      await mutations.removeExercise.mutateAsync({ sessionExerciseId: exercise.id });
      if (canUndo) setUndoable({ exercise, index });
      onStatus(`${exercise.exercise.name} removed.`);
    } catch (caught) {
      onError(errorMessage(caught, "Couldn't remove this exercise. Check your connection and try again."));
    } finally {
      setConfirming(null);
      setHiddenId(null);
      setBusy(false);
    }
  }

  /** Adds the exercise again and moves it back to its old place. */
  async function undo(): Promise<void> {
    if (!undoable || isBusy || working.current) return;
    const { exercise, index } = undoable;
    onError(null);
    setUndoable(null);
    setBusy(true);
    try {
      const added = await mutations.addExercise.mutateAsync({
        clientMutationId: globalThis.crypto.randomUUID(), exercise: exercise.exercise, exerciseId: exercise.exercise.id
      });
      const order = latest.current.map((item) => item.id).filter((id) => id !== added.id && id !== exercise.id);
      if (index < order.length) {
        order.splice(index, 0, added.id);
        try {
          await mutations.reorderExercises.mutateAsync({ items: order.map((id, position) => ({ sessionExerciseId: id, position: position + 1 })) });
        } catch {
          onError(`${exercise.exercise.name} is back, but at the end of the list. Drag it to its place.`);
          return;
        }
      }
      onStatus(`${exercise.exercise.name} is back.`);
    } catch (caught) {
      onError(errorMessage(caught, "Couldn't bring the exercise back. Check your connection and add it again."));
    } finally {
      setBusy(false);
    }
  }

  return {
    cancel: () => { if (!isBusy) setConfirming(null); },
    confirm: () => { if (confirming && !isBusy) void remove(confirming, false); },
    confirming,
    dismissUndo: () => setUndoable(null),
    hiddenId,
    isBusy,
    request,
    undo: () => void undo(),
    undoable
  };
}
