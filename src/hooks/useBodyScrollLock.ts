import { useEffect } from 'react';

interface SavedScrollStyles {
  htmlOverflow: string;
  htmlOverscrollBehavior: string;
  htmlScrollBehavior: string;
  bodyOverflow: string;
  bodyOverscrollBehavior: string;
  bodyPosition: string;
  bodyTop: string;
  bodyLeft: string;
  bodyRight: string;
  bodyWidth: string;
  scrollY: number;
}

let activeLocks = 0;
let savedStyles: SavedScrollStyles | null = null;

function acquireScrollLock(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  activeLocks += 1;
  if (activeLocks > 1) return;

  const html = document.documentElement;
  const body = document.body;
  const scrollY = window.scrollY || html.scrollTop || 0;

  savedStyles = {
    htmlOverflow: html.style.overflow,
    htmlOverscrollBehavior: html.style.overscrollBehavior,
    htmlScrollBehavior: html.style.scrollBehavior,
    bodyOverflow: body.style.overflow,
    bodyOverscrollBehavior: body.style.overscrollBehavior,
    bodyPosition: body.style.position,
    bodyTop: body.style.top,
    bodyLeft: body.style.left,
    bodyRight: body.style.right,
    bodyWidth: body.style.width,
    scrollY,
  };

  html.style.overflow = 'hidden';
  html.style.overscrollBehavior = 'none';
  body.style.overflow = 'hidden';
  body.style.overscrollBehavior = 'none';
  body.style.position = 'fixed';
  body.style.top = `-${scrollY}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';
}

function releaseScrollLock(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (activeLocks <= 0) return;
  activeLocks -= 1;
  if (activeLocks > 0 || !savedStyles) return;

  const html = document.documentElement;
  const body = document.body;
  const previous = savedStyles;
  savedStyles = null;

  html.style.overflow = previous.htmlOverflow;
  html.style.overscrollBehavior = previous.htmlOverscrollBehavior;
  html.style.scrollBehavior = 'auto';

  body.style.overflow = previous.bodyOverflow;
  body.style.overscrollBehavior = previous.bodyOverscrollBehavior;
  body.style.position = previous.bodyPosition;
  body.style.top = previous.bodyTop;
  body.style.left = previous.bodyLeft;
  body.style.right = previous.bodyRight;
  body.style.width = previous.bodyWidth;

  window.scrollTo(0, previous.scrollY);
  html.style.scrollBehavior = previous.htmlScrollBehavior;
}

/**
 * Locks background page scrolling while a modal/popup is open.
 * Uses a reference counter so nested/stacked modals never unlock early.
 */
export function useBodyScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked) return;
    acquireScrollLock();
    return () => {
      releaseScrollLock();
    };
  }, [locked]);
}
