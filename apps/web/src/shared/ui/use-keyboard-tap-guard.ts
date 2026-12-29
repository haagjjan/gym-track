"use client";

import { useEffect, type RefObject } from "react";

/** A finger that travels further than this is scrolling or dragging, not tapping. */
const TAP_SLOP_PX = 10;

const TEXT_FIELD = "input:not([type='checkbox']):not([type='radio']):not([type='button']):not([type='submit']), textarea";

/**
 * While a text field inside `rootRef` has the phone keyboard open, a tap anywhere
 * else only closes the keyboard. The sheet moves down as the keyboard leaves, so
 * without this the same tap lands on a button or on the scrim and closes the sheet.
 * Tapping another text field still moves straight to it. Mouse clicks are untouched.
 */
export function useKeyboardTapGuard(rootRef: RefObject<HTMLElement | null>, isActive: boolean): void {
  useEffect(() => {
    if (!isActive) return;
    let start: { field: HTMLElement; x: number; y: number } | null = null;

    function handleStart(event: TouchEvent): void {
      const touch = event.touches[0];
      const field = document.activeElement;
      start = event.touches.length === 1 && touch && field instanceof HTMLElement
        && field.matches(TEXT_FIELD) && rootRef.current?.contains(field) && !targetsTextField(event.target)
        ? { field, x: touch.clientX, y: touch.clientY }
        : null;
    }

    function handleMove(event: TouchEvent): void {
      const touch = event.touches[0];
      if (start && touch && Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > TAP_SLOP_PX) start = null;
    }

    function handleEnd(event: TouchEvent): void {
      const tap = start;
      start = null;
      if (!tap || !event.cancelable) return;
      // Cancelling the touch stops the browser from turning it into a click.
      event.preventDefault();
      event.stopPropagation();
      tap.field.blur();
    }

    function handleCancel(): void {
      start = null;
    }

    document.addEventListener("touchstart", handleStart, { capture: true, passive: true });
    document.addEventListener("touchmove", handleMove, { capture: true, passive: true });
    document.addEventListener("touchend", handleEnd, { capture: true, passive: false });
    document.addEventListener("touchcancel", handleCancel, { capture: true });
    return () => {
      document.removeEventListener("touchstart", handleStart, { capture: true });
      document.removeEventListener("touchmove", handleMove, { capture: true });
      document.removeEventListener("touchend", handleEnd, { capture: true });
      document.removeEventListener("touchcancel", handleCancel, { capture: true });
    };
  }, [isActive, rootRef]);
}

/** True for a text field and for the label around it, which focuses it. */
function targetsTextField(target: EventTarget | null): boolean {
  // WebKit can report the text inside an element as the touch target.
  const element = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
  if (!element) return false;
  return element.matches(TEXT_FIELD) || element.closest("label")?.control?.matches(TEXT_FIELD) === true;
}
