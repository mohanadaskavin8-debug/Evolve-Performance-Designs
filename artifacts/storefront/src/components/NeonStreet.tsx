import { useEffect, useRef } from 'react';
import { useLocation } from 'wouter';
import { usePageHue } from '@/lib/pageTheme';
import { startNeonStreet, type NeonStreet as Street } from '@/lib/neonStreet';

/**
 * Animated background behind every page: a night drive down a neon street
 * (drawing code in lib/neonStreet.ts). It drives fastest at the top of the
 * home page, speeds up while you scroll, and dims and slows behind the rest
 * of the content. On product pages the glow takes the product's colour.
 * People who switch motion off get a still picture.
 */
export default function NeonStreet() {
  const ref = useRef<HTMLCanvasElement>(null);
  const street = useRef<Street | null>(null);
  const hue = usePageHue();
  const [location] = useLocation();
  const calm = location !== '/';

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    street.current = startNeonStreet(ref.current!, reduced);
    return () => street.current?.stop();
  }, []);
  useEffect(() => street.current?.setHue(hue), [hue]);
  useEffect(() => street.current?.setCalm(calm), [calm]);

  return <canvas ref={ref} aria-hidden="true" className="neon-street" />;
}
