import { useEffect, useRef } from 'react';
import { curve, mulberry32, sprayMarks, stepMarks, FLICK, type Mark } from '@/lib/graffiti';
import { INTRO_MS, introWillPlay } from '@/components/SiteIntro';

/**
 * A quick swipe of spray paint behind a heading, like the swoosh under
 * "SEASON 1" on the mailer bags. It fills its box: the paint sits in the top
 * part and the drips run down below. It paints itself in after `delay`
 * seconds, either when the page opens (`when="load"`, after the logo intro)
 * or when it scrolls into view (`when="view"`). Reduced motion: shown at once.
 */
export function SprayLine({
  color,
  seed = 1,
  delay = 0,
  when = 'view',
  drips = 3,
  className = '',
}: {
  color: string;
  seed?: number;
  delay?: number;
  when?: 'load' | 'view';
  drips?: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let marks: Mark[] = [];
    let ctx: CanvasRenderingContext2D | null = null;
    let t0 = 0;
    let raf = 0;
    let started = false;

    const frame = (now: number) => {
      raf = 0;
      if (!ctx) return;
      const c = ctx;
      const pending = stepMarks(marks, (now - t0) / 1000, (m, a, b) => {
        c.save();
        m.draw(c, a, b);
        c.restore();
      });
      if (pending) raf = requestAnimationFrame(frame);
    };

    const build = () => {
      const w = cv.clientWidth;
      const h = cv.clientHeight;
      if (!w || !h) return;
      const px = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(w * px);
      cv.height = Math.round(h * px);
      ctx = cv.getContext('2d')!;
      ctx.setTransform(px, 0, 0, px, 0, 0);
      const r = mulberry32(seed);
      const thick = Math.min(h * 0.42, w * 0.12);
      const y = thick * 0.7 + 2;
      const pts = curve(
        [
          { x: thick * 0.5, y: y + thick * 0.35 },
          { x: w * 0.38, y: y + thick * 0.05 },
          { x: w * 0.72, y: y - thick * 0.05 },
          { x: w - thick * 0.4, y: y - thick * 0.3 },
        ],
        2,
      );
      marks = sprayMarks(r, pts, color, thick, { profile: FLICK, dur: 0.5, drips, k: thick / 32 });
      if (reduced) for (const m of marks) ((m.start = 0), (m.dur = 0));
    };

    const start = (wait: number) => {
      if (started) return;
      started = true;
      build();
      t0 = performance.now() + wait * 1000;
      raf = requestAnimationFrame(frame);
    };

    let io: IntersectionObserver | null = null;
    if (when === 'load' || reduced) {
      start(reduced ? 0 : delay + (introWillPlay() ? INTRO_MS / 1000 : 0));
    } else {
      io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            io?.disconnect();
            start(delay);
          }
        },
        { threshold: 0.6 },
      );
      io.observe(cv);
    }

    // Repaint finished (no animation) if the box changes width
    let lastW = cv.clientWidth;
    const ro = new ResizeObserver(() => {
      if (!started || Math.abs(cv.clientWidth - lastW) < 2) return;
      lastW = cv.clientWidth;
      build();
      for (const m of marks) ((m.start = 0), (m.dur = 0));
      t0 = performance.now();
      if (!raf) raf = requestAnimationFrame(frame);
    });
    ro.observe(cv);

    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
      ro.disconnect();
    };
  }, [color, seed, delay, when, drips]);

  return <canvas ref={ref} aria-hidden="true" className={`pointer-events-none ${className}`} />;
}
