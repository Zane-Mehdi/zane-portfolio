import { useEffect, useState } from 'react';
import { Arrow } from './Arrow';

/** How long someone can do nothing before the button speaks up. */
const IDLE = 12000;
/** A goal is celebrated for 2.8 seconds before the players line up again. */
const CELEBRATION = 2800;

interface ScrollCueProps {
  /** True once the loading screen is out of the way. */
  open: boolean;
  /** Flicks the visitor has made. */
  flicks: number;
  /** Goals since the visitor's first flick. */
  goals: number;
  /** True once the visitor has scrolled on, so there is nothing left to tell them. */
  done: boolean;
  onPress: () => void;
}

/** Shows that the page carries on. Quiet at first, brighter once someone has played or stopped. */
export function ScrollCue({ open, flicks, goals, done, onPress }: ScrollCueProps) {
  const [idle, setIdle] = useState(false);
  const [celebrated, setCelebrated] = useState(0);
  const nudges = done ? 0 : Math.max(celebrated, idle || flicks >= 3 ? 1 : 0);
  const bright = nudges > 0;

  useEffect(() => {
    if (!open || bright || done) return;
    let timer = 0;
    const stop = () => clearTimeout(timer);
    const restart = () => {
      stop();
      timer = window.setTimeout(() => setIdle(true), IDLE);
    };
    restart();
    // Never changes while a player is being pulled back.
    addEventListener('pointerdown', stop);
    addEventListener('pointerup', restart);
    addEventListener('pointercancel', restart);
    addEventListener('keydown', restart);
    return () => {
      stop();
      removeEventListener('pointerdown', stop);
      removeEventListener('pointerup', restart);
      removeEventListener('pointercancel', restart);
      removeEventListener('keydown', restart);
    };
  }, [open, bright, done]);

  useEffect(() => {
    if (!goals) return;
    const timer = setTimeout(() => setCelebrated(goals), CELEBRATION);
    return () => clearTimeout(timer);
  }, [goals]);

  return (
    <button
      type="button"
      className="cue"
      aria-label="Scroll down to what I work with"
      data-bright={bright || undefined}
      onClick={onPress}
    >
      Scroll down
      <span key={nudges}>
        <Arrow size={18} turn={180} />
      </span>
    </button>
  );
}
