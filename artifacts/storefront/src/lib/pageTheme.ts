import { useEffect, useSyncExternalStore } from 'react';

/**
 * Product pages colour the whole page background in the product's own hue.
 * A page calls usePageTheme(hue); AppShell's background layer reads it with
 * usePageHue() and fades in (or out when the page goes away).
 */

let current: number | null = null;
const listeners = new Set<() => void>();

function setPageHue(hue: number | null) {
  if (hue === current) return;
  current = hue;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePageHue(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}

/** Tint the page background with this hue while the calling page is shown. */
export function usePageTheme(hue: number | null) {
  useEffect(() => {
    if (hue != null) setPageHue(hue);
  }, [hue]);
  useEffect(() => () => setPageHue(null), []);
}
