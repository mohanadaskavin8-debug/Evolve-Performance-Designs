import { useEffect, useState } from 'react';

/**
 * Each product card glows in its own artwork's colour, and product pages take
 * on that colour as their background. We read a tiny (24px) copy of the
 * product photo and find its strongest hue (0–360). Shopify's image CDN allows
 * this (it sends CORS headers). If anything fails we return null and the
 * default pink is used.
 */

const cache = new Map<string, number | null>();
const inflight = new Map<string, Promise<number | null>>();

function tinyUrl(url: string): string {
  try {
    const u = new URL(url, window.location.href);
    if (u.hostname.endsWith('shopify.com')) u.searchParams.set('width', '24');
    return u.toString();
  } catch {
    return url;
  }
}

function strongestHue(data: Uint8ClampedArray): number | null {
  let x = 0;
  let y = 0;
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]! / 255;
    const g = data[i + 1]! / 255;
    const b = data[i + 2]! / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const chroma = max - min;
    if (chroma < 0.12) continue; // greys and near-blacks say nothing about colour
    let h: number;
    if (max === r) h = ((g - b) / chroma) % 6;
    else if (max === g) h = (b - r) / chroma + 2;
    else h = (r - g) / chroma + 4;
    const angle = (h / 6) * Math.PI * 2;
    const weight = chroma * chroma * max; // vivid, bright pixels count most
    x += Math.cos(angle) * weight;
    y += Math.sin(angle) * weight;
    total += weight;
  }
  if (total < 0.5) return null;
  const deg = (Math.atan2(y, x) * 180) / Math.PI;
  return (deg + 360) % 360;
}

function computeHue(url: string): Promise<number | null> {
  const existing = inflight.get(url);
  if (existing) return existing;
  const p = new Promise<number | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, size, size);
        const hue = strongestHue(ctx.getImageData(0, 0, size, size).data);
        resolve(hue == null ? null : Math.round(hue));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = tinyUrl(url);
  }).then((hue) => {
    cache.set(url, hue);
    inflight.delete(url);
    return hue;
  });
  inflight.set(url, p);
  return p;
}

/** The strongest hue (0–360) in a photo, or null while loading or if it has none. */
export function useImageHue(url: string | null | undefined): number | null {
  const [hue, setHue] = useState<number | null>(() => (url ? (cache.get(url) ?? null) : null));
  useEffect(() => {
    if (!url) return;
    if (cache.has(url)) {
      setHue(cache.get(url) ?? null);
      return;
    }
    let alive = true;
    computeHue(url).then((h) => alive && setHue(h));
    return () => {
      alive = false;
    };
  }, [url]);
  return hue;
}

/** A bright neon colour in the photo's own hue, for glows. */
export function useImageTint(url: string | null | undefined): string | null {
  const hue = useImageHue(url);
  return hue == null ? null : `hsl(${hue} 95% 64%)`;
}
