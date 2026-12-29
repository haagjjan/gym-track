"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { haptic } from "../platform/native";

/** Width of the revealed button; matches `w-24` below. */
const REVEAL_PX = 96;
/** Movement before a touch counts as a swipe rather than a tap or a scroll. */
const SLOP_PX = 10;

/**
 * Swipe a list row from right to left to reveal "Remove". Touch only and always
 * an extra: every row also needs a visible way to remove it. Holding the drag
 * handle still reorders, and vertical scrolling stays native (`touch-pan-y`).
 */
export function SwipeToRemove({
  children,
  disabled = false,
  label,
  onRemove
}: {
  children: ReactNode;
  /** Set while the row is being dragged or saved. */
  disabled?: boolean;
  label: string;
  onRemove: () => void;
}): ReactNode {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ base: number; id: number; isSwipe: boolean; x: number; y: number } | null>(null);
  const suppressClick = useRef(false);

  // Reordering or saving takes over: put the row back.
  useEffect(() => {
    if (!disabled) return;
    gesture.current = null;
    if (contentRef.current) contentRef.current.style.cssText = "";
    setIsOpen(false);
  }, [disabled]);

  // One open row at a time: touching anything else closes it.
  useEffect(() => {
    if (!isOpen) return;
    const close = (event: globalThis.PointerEvent): void => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", close, true);
    return () => document.removeEventListener("pointerdown", close, true);
  }, [isOpen]);

  function handleDown(event: PointerEvent<HTMLDivElement>): void {
    if (!event.isPrimary) return;
    suppressClick.current = false;
    if (disabled || event.pointerType === "mouse") return;
    gesture.current = { base: isOpen ? -REVEAL_PX : 0, id: event.pointerId, isSwipe: false, x: event.clientX, y: event.clientY };
  }

  function handleMove(event: PointerEvent<HTMLDivElement>): void {
    const current = gesture.current;
    const content = contentRef.current;
    if (!current || current.id !== event.pointerId || !content) return;
    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;
    if (!current.isSwipe) {
      if (Math.hypot(dx, dy) < SLOP_PX) return;
      // Vertical is scrolling; a closed row has nothing to the right.
      if (Math.abs(dx) <= Math.abs(dy) || (current.base === 0 && dx > 0)) {
        gesture.current = null;
        return;
      }
      current.isSwipe = true;
      suppressClick.current = true;
      content.setPointerCapture(event.pointerId);
      content.style.transition = "none";
    }
    content.style.transform = `translateX(${offsetFor(current.base, dx)}px)`;
  }

  function finish(event: PointerEvent<HTMLDivElement>): void {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    gesture.current = null;
    if (!current.isSwipe) return;
    const open = event.type === "pointerup" && offsetFor(current.base, event.clientX - current.x) < -REVEAL_PX / 2;
    // Hand the position back to the classes, which animate to the end state.
    if (contentRef.current) contentRef.current.style.cssText = "";
    if (open && !isOpen) haptic("light");
    setIsOpen(open);
  }

  return (
    <div className="relative overflow-hidden" ref={rootRef}>
      <button
        aria-hidden={!isOpen}
        aria-label={`Remove ${label} from the list`}
        className="absolute inset-y-0 right-0 w-24 bg-danger text-subhead font-semibold text-bg active:opacity-80"
        // Behind the row until it is swiped open: not tappable and not read out.
        inert={!isOpen}
        onClick={() => { setIsOpen(false); onRemove(); }}
        type="button"
      >
        Remove
      </button>
      <div
        className={`relative touch-pan-y bg-surface transition-transform duration-200 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none ${isOpen ? "-translate-x-24" : ""}`}
        onClickCapture={(event) => {
          // detail 0: pressed from a keyboard or screen reader, never the end of a swipe.
          if (event.detail === 0 || (!suppressClick.current && !isOpen)) return;
          // The end of a swipe, or a tap on an open row: close it, don't open the exercise.
          event.preventDefault();
          event.stopPropagation();
          if (!suppressClick.current) setIsOpen(false);
          suppressClick.current = false;
        }}
        onPointerCancel={finish}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={finish}
        ref={contentRef}
      >
        {children}
      </div>
    </div>
  );
}

function offsetFor(base: number, dx: number): number {
  const offset = Math.min(0, base + dx);
  // Past the button the row follows more slowly, which shows there is nothing more to reveal.
  return offset < -REVEAL_PX ? -REVEAL_PX + (offset + REVEAL_PX) / 4 : offset;
}
