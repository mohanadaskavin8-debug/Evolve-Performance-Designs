import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export const INTRO_MS = 2500;

/** True when this page load will show the logo intro. */
export function introWillPlay(): boolean {
  if (typeof window === 'undefined') return false;
  const skipIntro = new URLSearchParams(window.location.search).get('intro') === '0';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return !skipIntro && !reducedMotion;
}

/**
 * ~2.5s intro on every full page load: just the EP logo, spinning in out of a
 * pink glow (the owner asked for the logo alone, no words). Skipped with
 * ?intro=0 (tests, screenshots) and for visitors who prefer reduced motion.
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

          <motion.img
            src={`${import.meta.env.BASE_URL}brand/ep-logo-white.png`}
            alt=""
            className="relative h-28 w-28 object-contain md:h-36 md:w-36"
            initial={{ scale: 0.6, opacity: 0, rotate: -25 }}
            animate={{ scale: [0.6, 1, 1.04], opacity: 1, rotate: 0 }}
            transition={{
              scale: { duration: 2, times: [0, 0.35, 1], ease: 'easeOut', delay: 0.15 },
              opacity: { duration: 0.4, delay: 0.15 },
              rotate: { type: 'spring', stiffness: 160, damping: 14, delay: 0.15 },
            }}
            style={{ filter: 'drop-shadow(0 0 28px rgba(255,79,163,0.7))' }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
