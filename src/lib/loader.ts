import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from './hooks';

/** Lives in index.html, so it shows before any script has loaded. */
const loader = document.getElementById('loader');
const root = document.getElementById('root')!;

/** When to stop waiting, in milliseconds. */
const WITHOUT_CLIENTS = 4500;
const WITHOUT_PITCH = 6000;

/** How loading a part of the page ended. */
export type Settled = 'ready' | 'failed' | undefined;

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const began = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? performance.now();
/** Waits until this long after the first paint. */
const at = (ms: number) => wait(Math.max(0, began + ms - performance.now()));

function signal() {
  let send!: (value: Settled) => void;
  const heard = new Promise<Settled>((done) => (send = done));
  return { send, heard, before: (ms: number) => Promise.race([heard, at(ms).then(() => undefined)]) };
}
const pitchSignal = signal();
const clientsSignal = signal();

if (loader) {
  root.inert = true;
  // Scrolling now would skip past the opening.
  loader.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
}

/** One floodlight comes on for each part that loads. The last one opens the page. */
async function run(el: HTMLElement, open: () => void) {
  const banks = [...el.querySelectorAll<HTMLElement>('.loader__bank')];
  const strike = (i: number) => {
    delete banks[i].dataset.trying;
    banks[i].dataset.on = '';
    if (banks[i + 1]) banks[i + 1].dataset.trying = '';
  };
  await at(600);
  strike(1);
  await Promise.all([wait(400), at(1000), pitchSignal.before(WITHOUT_PITCH)]);
  strike(2);
  // The stadium can just be made out in the dark, if there is one.
  const pitch = await pitchSignal.before(0);
  if (pitch === 'ready') el.dataset.dim = '';
  await Promise.all([wait(600), clientsSignal.before(pitch ? WITHOUT_CLIENTS : 0)]);
  delete banks[3].dataset.trying;
  await wait(400);
  strike(3);
  el.dataset.open = '';
  open();
  await wait(700);
}

async function runStill(el: HTMLElement, open: () => void) {
  const pitch = await pitchSignal.before(WITHOUT_PITCH);
  await Promise.all([at(800), clientsSignal.before(pitch ? WITHOUT_CLIENTS : 0)]);
  open();
  await el.animate({ opacity: [1, 0] }, { duration: 250, fill: 'forwards' }).finished;
}

/** Runs the loading screen. Returns true once the page is on show. */
export function useLoader(pitch: Settled, clients: Settled) {
  const [open, setOpen] = useState(!loader);
  const begun = useRef(false);
  const still = useReducedMotion();

  useEffect(() => {
    if (pitch) pitchSignal.send(pitch);
    if (clients) clientsSignal.send(clients);
  }, [pitch, clients]);

  useEffect(() => {
    if (!loader || begun.current) return;
    begun.current = true;
    const show = () => {
      root.inert = false;
      setOpen(true);
      // A link such as /#work. The browser looked for it before the page was here.
      if (!scrollY) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
    };
    void (still ? runStill : run)(loader, show).then(() => loader.remove());
  }, [still]);

  return open;
}
