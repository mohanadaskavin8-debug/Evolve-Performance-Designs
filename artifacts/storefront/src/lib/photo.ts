import { useEffect, useState } from 'react';
import { shopifySized } from '@/components/ProductPhoto';

/**
 * Photo shape (width ÷ height) measured in the browser, so a frame can be
 * given exactly the photo's shape. Returns `fallback` until the photo loads.
 * It loads the same 900px copy that ProductPhoto shows, so nothing extra is
 * downloaded.
 */

const cache = new Map<string, number>();

export function useImageAspect(url: string | null | undefined, fallback = 4 / 5): number {
  const [aspect, setAspect] = useState(() => (url && cache.get(url)) || fallback);
  useEffect(() => {
    if (!url) return;
    const known = cache.get(url);
    if (known) {
      setAspect(known);
      return;
    }
    let alive = true;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) return;
      const value = img.naturalWidth / img.naturalHeight;
      cache.set(url, value);
      if (alive) setAspect(value);
    };
    img.src = shopifySized(url, 900);
    return () => {
      alive = false;
    };
  }, [url]);
  return aspect;
}

/** Shapes for several photos at once (same rules as useImageAspect). */
export function useImageAspects(urls: string[], fallback = 4 / 5): number[] {
  const [, force] = useState(0);
  const key = urls.join('|');
  useEffect(() => {
    let alive = true;
    for (const url of urls) {
      if (cache.has(url)) continue;
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (!img.naturalWidth || !img.naturalHeight) return;
        cache.set(url, img.naturalWidth / img.naturalHeight);
        if (alive) force((n) => n + 1);
      };
      img.src = shopifySized(url, 900);
    }
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return urls.map((u) => cache.get(u) ?? fallback);
}
