import type { CSSProperties } from 'react';

/**
 * Headline whose letters rise into place one after another (CSS animation;
 * shown instantly for visitors who prefer reduced motion). Words never break
 * in the middle.
 */
export function RisingText({
  lines,
  stagger = 45,
  startDelay = 0,
  charStyle,
}: {
  lines: string[];
  stagger?: number;
  startDelay?: number;
  /** Extra style per letter, e.g. a colour that changes along the word. */
  charStyle?: (index: number, char: string) => CSSProperties;
}) {
  let i = 0;
  const label = lines.join(' ');
  return (
    <span aria-label={label} role="text">
      {lines.map((line, li) => (
        <span key={li} className="block" aria-hidden="true">
          {line.split(' ').map((word, wi) => (
            <span key={wi} className="inline-block whitespace-nowrap">
              {wi > 0 && '\u00a0'}
              {[...word].map((ch, ci) => {
                const n = i++;
                return (
                  <span
                    key={ci}
                    className="rise-char"
                    style={{ ...charStyle?.(n, ch), animationDelay: `${startDelay + n * stagger}ms` }}
                  >
                    {ch}
                  </span>
                );
              })}
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}
