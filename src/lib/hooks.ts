import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react';

const reduced = '(prefers-reduced-motion: reduce)';

const root = document.documentElement;
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  const query = matchMedia(reduced);
  query.addEventListener('change', onChange);
  listeners.add(onChange);
  return () => {
    query.removeEventListener('change', onChange);
    listeners.delete(onChange);
  };
}

const systemIsStill = () => matchMedia(reduced).matches;
const isStill = () => systemIsStill() && !('animate' in root.dataset);

try {
  if (localStorage.getItem('animate')) root.dataset.animate = '';
} catch {
  // Storage is blocked, so there is nothing to restore.
}

/** Lets people whose device asks for less motion turn it on for this site. */
export function setAnimate(on: boolean) {
  if (on) root.dataset.animate = '';
  else delete root.dataset.animate;
  try {
    if (on) localStorage.setItem('animate', '1');
    else localStorage.removeItem('animate');
  } catch {
    // Storage is blocked. The choice lasts until the page is closed.
  }
  listeners.forEach((tell) => tell());
}

/** What the device asks for, whatever the visitor has chosen here. */
export function useSystemReducedMotion() {
  return useSyncExternalStore(subscribe, systemIsStill);
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribe, isStill);
}

/** True while the element is on screen and the tab is visible. */
export function useActive(ref: RefObject<HTMLElement | null>, rootMargin = '0px') {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let onScreen = false;
    const update = () => setActive(onScreen && !document.hidden);
    const observer = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting;
        update();
      },
      { rootMargin },
    );
    observer.observe(el);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [ref, rootMargin]);
  return active;
}
