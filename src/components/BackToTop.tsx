import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../lib/hooks';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Appears when you scroll back up, or reach the end of the page. */
export function BackToTop() {
  const [shown, setShown] = useState(false);
  const [raise, setRaise] = useState(0);
  const curtain = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();

  useEffect(() => {
    let last = scrollY;
    let up = 0;
    const onScroll = () => {
      const y = scrollY;
      up = y < last ? up + last - y : 0;
      const down = y > last;
      last = y;
      const work = document.getElementById('work')!.getBoundingClientRect();
      const started = work.top < innerHeight / 2;
      const end = document.documentElement.scrollHeight - innerHeight - y < 120;
      if (!started) setShown(false);
      else if (end || up > 24) setShown(true);
      else if (down) setShown(false);

      // On phones the client's name sits at the bottom, so stay above it.
      const text = document.querySelector('.chapters')!.getBoundingClientRect();
      const inWay = text.right > innerWidth - 80 && work.top <= 0 && work.bottom > innerHeight * 0.6;
      setRaise(inWay ? innerHeight - text.top + 12 : 0);
    };
    addEventListener('scroll', onScroll, { passive: true });
    return () => removeEventListener('scroll', onScroll);
  }, []);

  // Scrolling all the way would play every transition backwards, so cut to the top instead.
  const go = async () => {
    const el = curtain.current!;
    if (!still) await el.animate({ opacity: [0, 1] }, { duration: 200, fill: 'forwards' }).finished;
    scrollTo({ top: 0, behavior: 'instant' });
    document.querySelector<HTMLElement>('.nav__home')?.focus({ preventScroll: true });
    if (still) return;
    await wait(80);
    await el.animate({ opacity: [1, 0] }, { duration: 300, fill: 'forwards' }).finished;
  };

  return (
    <>
      <button
        type="button"
        className="top"
        aria-label="Back to top"
        data-shown={shown || undefined}
        inert={!shown}
        style={raise ? { bottom: raise } : undefined}
        onClick={() => void go()}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path
            d="M12 20V5M5 11.5 12 4.5l7 7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      <div ref={curtain} className="curtain" aria-hidden="true" />
    </>
  );
}
