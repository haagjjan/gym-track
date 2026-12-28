"use client";

import { useId, useState, type ReactNode } from "react";
import { useSaveExerciseNote } from "../../shared/api/catalog-hooks";
import { errorMessage } from "../../shared/api/client";
import type { Exercise } from "../../shared/api/types";
import { Button } from "../../shared/ui/button";
import { IconPencil } from "../../shared/ui/icons";
import { SessionEditorDock } from "./session-editor-dock";

/** The lasting note for an exercise ("Seat height 4"), shown each time it's done. */
export function ExerciseNote({ canEdit, exercise }: { canEdit: boolean; exercise: Exercise }): ReactNode {
  const [isOpen, setIsOpen] = useState(false);
  const { note } = exercise;

  if (!canEdit) return note ? <p className="mt-2 whitespace-pre-line break-words text-body text-text">{note}</p> : null;

  return (
    <>
      {note ? (
        <button
          aria-label={`Edit exercise note: ${note}`}
          className="mt-1 flex min-h-11 w-full items-center gap-2 text-left text-body text-text active:opacity-70"
          onClick={() => setIsOpen(true)}
          type="button"
        >
          <span className="min-w-0 whitespace-pre-line break-words">{note}</span>
          <IconPencil className="shrink-0 text-text-muted" />
        </button>
      ) : (
        <button className="mt-1 min-h-11 text-subhead font-semibold text-accent active:opacity-70" onClick={() => setIsOpen(true)} type="button">
          Add exercise note
        </button>
      )}
      {isOpen ? (
        <SessionEditorDock label="Exercise note" onClose={() => setIsOpen(false)}>
          <NoteEditor exercise={exercise} onClose={() => setIsOpen(false)} />
        </SessionEditorDock>
      ) : null}
    </>
  );
}

function NoteEditor({ exercise, onClose }: { exercise: Exercise; onClose: () => void }): ReactNode {
  const [text, setText] = useState(exercise.note ?? "");
  const save = useSaveExerciseNote();
  const hintId = useId();

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({ exerciseId: exercise.id, note: text }, { onSuccess: onClose });
      }}
    >
      <h2 className="text-title-3 text-text">Exercise note</h2>
      <p className="mt-1 text-subhead text-text-secondary" id={hintId}>Shown every time you do {exercise.name}.</p>
      <textarea
        aria-describedby={hintId}
        aria-label="Exercise note"
        className="mt-3 min-h-24 w-full rounded-[var(--radius-control)] border border-control-line bg-surface p-3 text-body text-text placeholder:text-text-muted"
        maxLength={2_000}
        onChange={(event) => setText(event.currentTarget.value)}
        placeholder="Seat height, grip, a cue to remember"
        value={text}
      />
      {save.isError ? (
        <p className="mt-2 text-subhead text-danger" role="alert">
          {errorMessage(save.error, "Couldn't save this note. Check your connection and try again.")}
        </p>
      ) : null}
      <div className="mt-4 grid grid-cols-[1fr_auto] gap-2" data-sheet-actions>
        <Button disabled={save.isPending} type="submit">{save.isPending ? "Saving…" : "Save note"}</Button>
        <Button onClick={onClose} variant="secondary">Cancel</Button>
      </div>
    </form>
  );
}
