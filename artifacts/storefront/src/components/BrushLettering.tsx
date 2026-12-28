import { useId, type CSSProperties } from 'react';
import { BRUSH_LABELS, EDITION_LETTERING, SEASON_ONE } from '@/lib/heroLettering';
import { EDITIONS, type EditionKey } from '@/content/editions';

/** Mixes a #rrggbb colour toward white (amount above 0) or black (below 0). */
function shade(hex: string, amount: number) {
  const n = parseInt(hex.replace('#', ''), 16);
  return (
    '#' +
    [n >> 16, (n >> 8) & 255, n & 255]
      .map((c) => Math.round(amount > 0 ? c + (255 - c) * amount : c * (1 + amount)))
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
  );
}

/** An id that is safe inside `url(#…)`. */
function useSvgId() {
  return 'l' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
}

/** Whether a category has a lettered label (ELBOW WRAPS, WRIST WRAPS). */
export function hasBrushLabel(slug: string) {
  return Boolean(BRUSH_LABELS[slug]);
}

/**
 * A hero box's category name in the owner's concept lettering, shaded from a
 * light top to the box's colour. Sized to the box (needs a size container):
 * one concept pixel is 0.2% of the box width, so both labels match in size.
 */
export function BrushLabel({
  slug,
  colour,
  className = '',
  style,
}: {
  slug: string;
  /** The box's colour, as #rrggbb. */
  colour: string;
  className?: string;
  style?: CSSProperties;
}) {
  const id = useSvgId();
  const word = BRUSH_LABELS[slug];
  if (!word) return null;
  return (
    <svg
      viewBox={`0 0 ${word.w} ${word.h}`}
      aria-hidden="true"
      overflow="visible"
      className={className}
      style={{ width: `${word.w * 0.2}cqw`, height: 'auto', ...style }}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={shade(colour, 0.55)} />
          <stop offset="0.55" stopColor={colour} />
          <stop offset="1" stopColor={shade(colour, -0.22)} />
        </linearGradient>
      </defs>
      <path d={word.d} fill={`url(#${id})`} fillRule="evenodd" />
    </svg>
  );
}

/**
 * "SEASON 1" in the owner's concept lettering: hot pink fading to purple with a
 * blue 1, outlined in black. Each character rises into place one after another (shown at once for
 * reduced motion). Its height is set in em, so it follows the heading's size.
 */
export function SeasonOneTitle({
  height = 0.92,
  startDelay = 450,
  stagger = 70,
  outline = 7,
  className = '',
}: {
  /** Height in em. */
  height?: number;
  /** Width of the black outline, in the lettering's units (the word is 97.5 tall); 0 for none. */
  outline?: number;
  startDelay?: number;
  stagger?: number;
  className?: string;
}) {
  const id = useSvgId();
  const { w, h, letters } = SEASON_ONE;
  const last = letters.length - 1;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
      overflow="visible"
      className={className}
      style={{
        width: `${(w / h) * height}em`,
        height: `${height}em`,
        filter: 'drop-shadow(0 0 0.18em rgba(236, 52, 200, 0.4))',
      }}
    >
      <defs>
        <linearGradient id={`${id}p`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={w * 0.84} y2="0">
          <stop offset="0" stopColor="#ff2e93" />
          <stop offset="0.5" stopColor="#ee35c9" />
          <stop offset="1" stopColor="#9440fb" />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#74b6ff" />
          <stop offset="0.5" stopColor="#3d8bff" />
          <stop offset="1" stopColor="#2a5cff" />
        </linearGradient>
      </defs>
      {/* Black outline (the owner's request): every letter drawn thick in black first, then the colours on top */}
      {letters.map((d, i) => (
        <path
          key={`o${i}`}
          d={d}
          fillRule="evenodd"
          fill="#000"
          stroke="#000"
          strokeWidth={outline}
          strokeLinejoin="round"
          className="rise-char rise-path"
          style={{ animationDelay: `${startDelay + i * stagger}ms` }}
        />
      ))}
      {letters.map((d, i) => (
        <path
          key={i}
          d={d}
          fillRule="evenodd"
          fill={`url(#${id}${i === last ? 'b' : 'p'})`}
          className="rise-char rise-path"
          style={{ animationDelay: `${startDelay + i * stagger}ms` }}
        />
      ))}
    </svg>
  );
}

/**
 * COMP or ADVANCED in the same lettering as the hero's ELBOW WRAPS / WRIST WRAPS,
 * shaded in the edition's colour and outlined in black so it reads over photos.
 * `size` is the letters' height in em, so it follows the surrounding font size;
 * both words share one scale, so COMP and ADVANCED letters are the same height.
 */
export function EditionLettering({
  edition,
  size = 1,
  outline = 7,
  className = '',
  style,
}: {
  edition: EditionKey;
  /** Height of the letters in em. */
  size?: number;
  /** Width of the black outline, in the lettering's units (letters are about 50 tall); 0 for none. */
  outline?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const id = useSvgId();
  const { w, h, d } = EDITION_LETTERING[edition];
  const colour = EDITIONS[edition].colour;
  const em = size / 50;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden="true"
      overflow="visible"
      className={className}
      style={{ width: `${w * em}em`, height: `${h * em}em`, ...style }}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={shade(colour, 0.55)} />
          <stop offset="0.55" stopColor={colour} />
          <stop offset="1" stopColor={shade(colour, -0.22)} />
        </linearGradient>
      </defs>
      {outline > 0 && (
        <path d={d} fillRule="evenodd" fill="#000" stroke="#000" strokeWidth={outline} strokeLinejoin="round" />
      )}
      <path d={d} fill={`url(#${id})`} fillRule="evenodd" />
    </svg>
  );
}
