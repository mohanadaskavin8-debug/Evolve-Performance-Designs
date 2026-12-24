import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { SITE } from '@/content/site';
import { KanjiMark } from '@/components/KanjiMark';

export const INTRO_MS = 2500;

/** True when this page load will show the logo intro. */
export function introWillPlay(): boolean {
  if (typeof window === 'undefined') return false;
  const skipIntro = new URLSearchParams(window.location.search).get('intro') === '0';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return !skipIntro && !reducedMotion;
}

/**
 * ~2.5s logo intro on every full page load. Skipped with ?intro=0 (tests,
 * screenshots) and for visitors who prefer reduced motion.
 */
export function SiteIntro() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!introWillPlay()) return;

    // Lock scrolling and make the page behind the overlay inert while it plays.
    const appRoot = document.querySelector('[data-site-root]');
    document.body.style.overflow = 'hidden';
    appRoot?.setAttribute('inert', '');
    setShow(true);

    const release = () => {
      document.body.style.overflow = '';
      appRoot?.removeAttribute('inert');
    };
    const timer = setTimeout(() => {
      setShow(false);
      release();
    }, INTRO_MS);
    return () => {
      clearTimeout(timer);
      release();
    };
  }, []);

  const letters = [...SITE.businessName];

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          data-testid="site-intro"
          role="presentation"
          aria-hidden="true"
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-night"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.08, filter: 'blur(8px)' }}
          transition={{ duration: 0.45, ease: 'easeInOut' }}
        >
          {/* Neon haze */}
          <motion.div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(520px 380px at 50% 45%, rgba(255,79,163,0.35), transparent 70%), radial-gradient(420px 300px at 20% 90%, rgba(63,230,224,0.16), transparent 70%)',
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1.2 }}
          />

          <motion.div
            className="absolute right-[6vw] top-1/2 w-10 -translate-y-1/2 text-sakura/70 md:w-14"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: [0, 1, 0.4, 1], y: 0 }}
            transition={{ delay: 0.5, duration: 1.1 }}
          >
            <KanjiMark className="h-auto w-full" />
          </motion.div>

          <div className="relative flex flex-col items-center">
            <motion.img
              src={`${import.meta.env.BASE_URL}brand/ep-logo-white.png`}
              alt=""
              className="relative h-24 w-24 object-contain md:h-28 md:w-28"
              initial={{ scale: 0.6, opacity: 0, rotate: -25 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 160, damping: 14, delay: 0.15 }}
              style={{ filter: 'drop-shadow(0 0 24px rgba(255,79,163,0.65))' }}
            />
            <div
              className="mt-6 flex font-display text-4xl md:text-5xl"
              style={{ textShadow: '0 0 30px rgba(255,79,163,0.5)' }}
            >
              {letters.map((ch, i) => (
                <motion.span
                  key={i}
                  className="inline-block"
                  initial={{ opacity: 0, y: '0.5em', rotate: 6 }}
                  animate={{ opacity: 1, y: 0, rotate: 0 }}
                  transition={{ delay: 0.7 + i * 0.06, duration: 0.6, ease: [0.2, 0.9, 0.2, 1.2] }}
                >
                  {ch === ' ' ? '\u00a0' : ch}
                </motion.span>
              ))}
            </div>
            <motion.div
              className="mt-5 h-[3px] w-48 rounded-full bg-gradient-to-r from-sakura via-paper to-aqua"
              initial={{ scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: [0, 1, 0.6] }}
              transition={{ delay: 1.2, duration: 0.8, ease: 'easeOut' }}
              style={{ boxShadow: '0 0 18px rgba(255,79,163,0.7)' }}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
