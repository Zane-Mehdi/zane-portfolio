import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../lib/hooks';
import { Arrow } from './Arrow';

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Appears when you scroll back up, or reach the end of the page. */
export function BackToTop() {
  const [shown, setShown] = useState(false);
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
      // Not before the clients are done with, whose buttons sit where this one goes.
      const started = document.getElementById('work')!.getBoundingClientRect().bottom < innerHeight / 2;
      const end = document.documentElement.scrollHeight - innerHeight - y < 120;
      if (!started) setShown(false);
      else if (end || up > 24) setShown(true);
      else if (down) setShown(false);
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
        onClick={() => void go()}
      >
        <Arrow size={22} />
      </button>
      <div ref={curtain} className="curtain" aria-hidden="true" />
    </>
  );
}
