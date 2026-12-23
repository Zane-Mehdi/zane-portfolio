import { useCallback, useEffect, useRef, useState } from 'react';
import { chapters } from '../content';
import { useActive, useReducedMotion } from '../lib/hooks';
import type { DeviceScene, Move } from '../scene/DeviceScene';

/** Share of each chapter's scroll that holds still before the wind-up starts. */
const HOLD = 0.65;
/** How far back you have to scroll before it returns to the chapter before. */
const STICK = 0.08;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const outCubic = (t: number) => 1 - (1 - t) ** 3;
const inOutCubic = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const outBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

interface LayerProps {
  current: number;
  /** The copy in the next client's colours, revealed by the circle. */
  incoming?: boolean;
  /** Without 3D every client is shown at once. */
  open?: boolean;
  onPick?: (i: number) => void;
  ref: React.Ref<HTMLDivElement>;
}

function Layer({ current, incoming, open, onPick, ref }: LayerProps) {
  return (
    <div
      ref={ref}
      className="work__layer"
      data-client={chapters[current].id}
      data-incoming={incoming || undefined}
      aria-hidden={incoming}
      inert={incoming}
    >
      <div className="work__copy">
        <header className="work__intro">
          <h2 id={incoming ? undefined : 'work-title'}>
            <span>What I build at</span> <span className="work__employer" role="img" aria-label="Beyond Sports" />{' '}
            <span className="work__formerly">
              2023 to present <span>formerly Pulselive</span>
            </span>
          </h2>
          <p>
            I build mobile and web features, and new campaigns from the ground up. I’m regularly trusted as the main
            frontend engineer.
          </p>
        </header>
        <p className="work__note">3D illustrations, not the real products</p>
        <ol className="chapters">
          {chapters.map((c, i) => (
            <li key={c.id} data-on={i === current || undefined}>
              <h3>
                <button type="button" aria-current={i === current || undefined} onClick={() => onPick?.(i)}>
                  <span className="chapters__disc">
                    <img src={c.logo} alt="" data-logo={c.id} />
                  </span>
                  {c.title}
                </button>
              </h3>
              <div className="chapters__body">
                <div className="chapters__clip">
                  <p>
                    <b>{c.kind}.</b> {c.body}
                  </p>
                  {/* Not a list: follow() counts every li in here as a client. */}
                  <div className="chapters__links" inert={i !== current && !open}>
                    {c.links?.map(({ label, href }) => (
                      <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={`${c.title}: ${label}`}>
                        {label}
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="work__rail" aria-hidden="true">
        {chapters.map((c, i) => (
          <i key={c.id} data-on={i === current || undefined} />
        ))}
      </div>
    </div>
  );
}

interface WorkProps {
  /** True when the page has time to get the devices ready, before anyone scrolls to them. */
  go: boolean;
  /** Fires once the devices are ready, or are not coming. */
  onSettled: (how: 'ready' | 'failed') => void;
}

export function Work({ go, onSettled }: WorkProps) {
  const section = useRef<HTMLElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const base = useRef<HTMLDivElement>(null);
  const edge = useRef<HTMLDivElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const scene = useRef<DeviceScene>(null);
  const chapter = useRef(0);
  const [status, setStatus] = useState<'waiting' | 'ready' | 'failed'>('waiting');
  const [pair, setPair] = useState({ from: 0, to: 0 });
  const near = useActive(section, '100% 0px');
  const active = useActive(section);
  const still = useReducedMotion();
  const [wanted, setWanted] = useState(false);
  if ((near || go) && !wanted) setWanted(true);

  /** Moves the page in step with the scene. Runs every frame, so it skips React. */
  const follow = useCallback(({ from, to, t, x, y, r }: Move) => {
    const circle = (radius: number) => `circle(${radius.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`;
    if (over.current) over.current.style.clipPath = circle(r);
    if (edge.current) edge.current.style.clipPath = circle(r ? r + 14 : 0);
    const swap = inOutCubic(span(t, 0.35, 0.75));
    for (const layer of [base.current, over.current]) {
      layer?.querySelectorAll<HTMLElement>('.chapters li').forEach((row, i) => {
        // Both copies share these numbers, so names line up across the edge.
        const open = i === to ? swap : i === from ? 1 - swap : 0;
        row.style.setProperty('--pop', String(i === to ? outBack(span(t, 0.7, 0.94)) : i === from ? 1 - swap : 0));
        row.style.setProperty(
          '--say',
          String(i === to ? outCubic(span(t, 0.72, 1)) : i === from ? 1 - span(t, 0, 0.15) : 0),
        );
        row.querySelector<HTMLElement>('.chapters__body')!.style.gridTemplateRows = `${open}fr`;
      });
    }
  }, []);

  // At rest, the stylesheet is in charge again.
  useEffect(() => {
    if (pair.from !== pair.to) return;
    base.current
      ?.querySelectorAll<HTMLElement>('.chapters li, .chapters__body')
      .forEach((el) => el.removeAttribute('style'));
  }, [pair]);

  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    let instance: DeviceScene | undefined;
    // On phones the devices fit between the introduction and the note.
    const fit = () => {
      const area = canvas.current!.getBoundingClientRect();
      const edge = (part: string) => base.current!.querySelector(part)!.getBoundingClientRect();
      instance?.setClear(edge('.work__intro').bottom - area.top, area.bottom - edge('.work__note').top);
    };
    const observer = new ResizeObserver(() => {
      instance?.resize();
      fit();
    });
    const text = new ResizeObserver(fit);
    import('../scene/DeviceScene')
      .then(({ DeviceScene }) => DeviceScene.create(canvas.current!, still))
      .then((created) => {
        if (cancelled) return created.dispose();
        instance = created;
        scene.current = created;
        created.onChange = (from, to) => setPair({ from, to });
        created.onMove = follow;
        created.goTo(chapter.current);
        observer.observe(canvas.current!);
        for (const part of base.current!.querySelectorAll('.work__intro, .chapters')) text.observe(part);
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('failed');
      });
    return () => {
      cancelled = true;
      observer.disconnect();
      text.disconnect();
      instance?.dispose();
      scene.current = null;
      setStatus('waiting');
    };
  }, [wanted, still, follow]);

  // Scroll decides which chapter it is. The scene plays the move on its own clock.
  useEffect(() => {
    const el = section.current!;
    const onScroll = () => {
      const travel = el.offsetHeight - view.current!.offsetHeight;
      const raw = Math.max(0, Math.min(0.9999, -el.getBoundingClientRect().top / travel)) * chapters.length;
      const now = chapter.current;
      if (raw >= now + 1 || raw < now - STICK) {
        chapter.current = Math.floor(raw);
        if (scene.current) scene.current.goTo(chapter.current);
        else setPair({ from: chapter.current, to: chapter.current });
      }
      const last = chapter.current === chapters.length - 1;
      scene.current?.setWind(last || still ? 0 : clamp((raw - chapter.current - HOLD) / (1 - HOLD)));
    };
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    return () => {
      removeEventListener('scroll', onScroll);
      removeEventListener('resize', onScroll);
    };
  }, [status, still]);

  useEffect(() => {
    if (status !== 'waiting') onSettled(status);
  }, [status, onSettled]);

  useEffect(() => {
    if (status !== 'ready') return;
    if (active) scene.current?.start();
    else scene.current?.stop();
  }, [active, status]);

  // The view is pinned, so an instant scroll goes unseen and one direct move plays.
  const jump = (i: number) => {
    const el = section.current!;
    const travel = el.offsetHeight - view.current!.offsetHeight;
    scrollTo({ top: el.offsetTop + ((i + 0.3) / chapters.length) * travel, behavior: 'instant' });
  };

  const moving = pair.from !== pair.to;
  return (
    <section
      ref={section}
      id="work"
      className="work"
      data-status={status}
      data-client={chapters[pair.from].id}
      aria-labelledby="work-title"
    >
      <div ref={view} className="work__view">
        <Layer ref={base} current={pair.from} open={status === 'failed'} onPick={jump} />
        {moving && (
          <>
            <div
              ref={edge}
              className="work__edge"
              data-client={chapters[pair.to].id}
              style={{ clipPath: 'circle(0)' }}
            />
            <Layer ref={over} current={pair.to} incoming />
          </>
        )}
        <canvas key={String(still)} ref={canvas} aria-hidden="true" />
      </div>
    </section>
  );
}
