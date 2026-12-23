import { useEffect, useRef } from 'react';

/**
 * Safari on iPhone copies the colour of whatever is pinned to the top and bottom
 * of the screen onto its own bars. These strips give it the section behind each one.
 */
export function Edges({ open }: { open: boolean }) {
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const sections = [...document.querySelectorAll<HTMLElement>('main > section, #contact')];
    const paint = () => {
      const boxes = sections.map((s) => s.getBoundingClientRect());
      for (const [strip, y] of [
        [top.current!, 1],
        [bottom.current!, innerHeight - 1],
      ] as const) {
        const under = sections[boxes.findIndex((b) => b.top <= y && b.bottom > y)];
        if (!under) continue;
        const style = getComputedStyle(under);
        const color = (strip === top.current && style.getPropertyValue('--sky')) || style.backgroundColor;
        if (strip.style.backgroundColor !== color) strip.style.backgroundColor = color;
      }
    };
    paint();
    // Clients change colour on their own clock, after the scroll has stopped.
    const watcher = new MutationObserver(paint);
    for (const s of sections) watcher.observe(s, { attributeFilter: ['data-client', 'data-phase', 'data-turf'] });
    addEventListener('scroll', paint, { passive: true });
    addEventListener('resize', paint);
    return () => {
      watcher.disconnect();
      removeEventListener('scroll', paint);
      removeEventListener('resize', paint);
    };
  }, [open]);

  return (
    <>
      <div ref={top} className="edge edge--top" aria-hidden="true" />
      <div ref={bottom} className="edge edge--bottom" aria-hidden="true" />
    </>
  );
}
