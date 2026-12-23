/**
 * Scrolls to a point over time, and stops if the visitor takes over. The browser's own smooth
 * scroll jumps when the device asks for less motion, even if they turned animations on here.
 */
export function glideTo(top: number, duration: number, onInterrupt: () => void) {
  const from = scrollY;
  const start = performance.now();
  let frame = 0;

  const stop = () => {
    cancelAnimationFrame(frame);
    removeEventListener('wheel', interrupt);
    removeEventListener('touchstart', interrupt);
    removeEventListener('keydown', interrupt);
  };
  const interrupt = (e: Event) => {
    // Holding Enter on the button repeats the key.
    if (e instanceof KeyboardEvent && e.repeat) return;
    stop();
    onInterrupt();
  };
  const step = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - start) / duration));
    const eased = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
    scrollTo({ top: from + (top - from) * eased, behavior: 'instant' });
    if (t < 1) frame = requestAnimationFrame(step);
    else stop();
  };

  addEventListener('wheel', interrupt, { passive: true });
  addEventListener('touchstart', interrupt, { passive: true });
  addEventListener('keydown', interrupt);
  frame = requestAnimationFrame(step);
  return stop;
}
