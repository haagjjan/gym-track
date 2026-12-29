"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Long enough to read and reach mid-workout. */
const VISIBLE_MS = 7_000;

/** A short "removed" message with Undo. Give each removal its own `key`, so the time starts over. */
export function UndoNotice({ message, onDismiss, onUndo }: { message: string; onDismiss: () => void; onUndo: () => void }): ReactNode {
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;

  useEffect(() => {
    const timer = window.setTimeout(() => dismissRef.current(), VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="flex min-h-12 items-center gap-3 rounded-[var(--radius-control)] border border-line bg-surface-raised pl-4 pr-1" role="status">
      <p className="min-w-0 flex-1 truncate text-subhead text-text">{message}</p>
      <button className="min-h-11 flex-none px-3 text-subhead font-semibold text-accent active:opacity-70" onClick={onUndo} type="button">Undo</button>
    </div>
  );
}
