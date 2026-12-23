import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';

/**
 * Shows a Shopify product photo in full (never cropped): the photo is
 * "contained" inside the box, and a soft blurred copy of it fills the
 * leftover space. Optionally fades to a second photo on hover.
 */
export function ProductPhoto({
  src,
  hoverSrc,
  alt,
  className,
  priority = false,
  fit = 'contain',
  imgClassName,
  style,
}: {
  src: string;
  hoverSrc?: string | null;
  alt: string;
  className?: string;
  priority?: boolean;
  /** 'cover' fills the box edge to edge (use only where the shape already matches the photo). */
  fit?: 'contain' | 'cover';
  imgClassName?: string;
  style?: CSSProperties;
}) {
  const loading = priority ? 'eager' : 'lazy';
  const sized = (url: string, width: number) => shopifySized(url, width);
  return (
    <div className={cn('relative overflow-hidden bg-plum', className)} style={style}>
      {fit === 'contain' && (
        <img
          src={sized(src, 160)}
          alt=""
          aria-hidden="true"
          loading={loading}
          className="absolute inset-0 h-full w-full scale-125 object-cover opacity-70 blur-2xl saturate-150"
        />
      )}
      <img
        src={sized(src, 900)}
        alt={alt}
        loading={loading}
        decoding="async"
        className={cn(
          'absolute inset-0 h-full w-full transition-[opacity,transform] duration-500',
          fit === 'contain' ? 'object-contain' : 'object-cover',
          hoverSrc && 'group-hover:opacity-0',
          imgClassName,
        )}
      />
      {hoverSrc && (
        <img
          src={sized(hoverSrc, 900)}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          className={cn(
            'absolute inset-0 h-full w-full opacity-0 transition-[opacity,transform] duration-500 group-hover:scale-[1.03] group-hover:opacity-100',
            fit === 'contain' ? 'object-contain' : 'object-cover',
          )}
        />
      )}
    </div>
  );
}

/** Ask Shopify's image CDN for a smaller copy (much faster on phones). */
export function shopifySized(url: string, width: number): string {
  try {
    const u = new URL(url, window.location.href);
    if (!u.hostname.endsWith('shopify.com')) return url;
    u.searchParams.set('width', String(width));
    return u.toString();
  } catch {
    return url;
  }
}
