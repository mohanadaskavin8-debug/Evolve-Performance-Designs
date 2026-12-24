import { useEffect, useRef, type CSSProperties } from 'react';
import { useLocation } from 'wouter';
import { usePageHue } from '@/lib/pageTheme';
import { startGraffitiWall, type GraffitiWall as Wall } from '@/lib/graffiti';
import { INTRO_MS, introWillPlay } from '@/components/SiteIntro';

/**
 * Background behind every page: a black wall of neon spray paint and white
 * marker scribbles, in the style of the EP GEAR mailer bags (drawing code in
 * lib/graffiti.ts). It paints itself in when the site opens, drifts gently as
 * you scroll and dims behind the rest of the content. On product pages a
 * glow in the product's own colour shines through.
 */
export default function GraffitiWall() {
  const art = useRef<HTMLDivElement>(null);
  const wall = useRef<Wall | null>(null);
  const hue = usePageHue();
  const lastHue = useRef(330);
  if (hue != null) lastHue.current = hue;
  const [location] = useLocation();
  const calm = location !== '/';

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Start painting as the logo intro fades away
    const delay = introWillPlay() ? (INTRO_MS - 250) / 1000 : 0.1;
    wall.current = startGraffitiWall(art.current!, { reducedMotion, delay });
    return () => wall.current?.stop();
  }, []);
  useEffect(() => wall.current?.setCalm(calm), [calm]);

  return (
    <div aria-hidden="true" className="graffiti-wall">
      <div
        className="graffiti-wall__wash"
        style={{ '--wash-hue': lastHue.current, opacity: hue == null ? 0 : 1 } as CSSProperties}
      />
      <div ref={art} className="graffiti-wall__art" />
    </div>
  );
}
