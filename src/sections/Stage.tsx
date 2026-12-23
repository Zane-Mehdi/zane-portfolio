import { useEffect, useRef, useState } from 'react';
import { ScrollCue } from '../components/ScrollCue';
import { Segmented } from '../components/Segmented';
import { lineups, links, yearsOfExperience } from '../content';
import { setAnimate, useActive, useReducedMotion, useSystemReducedMotion } from '../lib/hooks';
import { glideTo } from '../lib/scroll';
import type { PitchScene } from '../scene/PitchScene';

type Status = 'loading' | 'ready' | 'failed';
type Phase = 'match' | 'moving' | 'lineup';

interface StageProps {
  /** True once the loading screen is out of the way. */
  open: boolean;
  /** Fires once the pitch is ready, or is not coming. */
  onSettled: (how: 'ready' | 'failed') => void;
}

export function Stage({ open, onSettled }: StageProps) {
  const section = useRef<HTMLElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLOListElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const scene = useRef<PitchScene>(null);
  const played = useRef(false);
  const arriving = useRef(false);
  const stopGlide = useRef<() => void>(undefined);
  const [status, setStatus] = useState<Status>('loading');
  const [phase, setPhase] = useState<Phase>('match');
  const [lineup, setLineup] = useState(0);
  const [score, setScore] = useState({ home: 0, away: 0 });
  const [flicks, setFlicks] = useState(0);
  const [goals, setGoals] = useState(0);
  const [scrolledOn, setScrolledOn] = useState(false);
  const reducedMotion = useReducedMotion();
  const systemStill = useSystemReducedMotion();
  const active = useActive(section);
  const current = lineups[lineup];

  // Load three.js only once the page has painted.
  useEffect(() => {
    let cancelled = false;
    let instance: PitchScene | undefined;
    const observer = new ResizeObserver(() => void instance?.resize());

    import('../scene/PitchScene')
      .then(({ PitchScene }) =>
        PitchScene.create(canvas.current!, {
          reducedMotion,
          labels: [...labels.current!.children] as HTMLElement[],
          visibleHeight: () => hero.current!.clientHeight,
          onScore: (next) => {
            setScore(next);
            // The match also plays itself, so only count goals once someone has joined in.
            if (played.current) setGoals((n) => n + 1);
          },
          onFlick: () => {
            played.current = true;
            setFlicks((n) => n + 1);
          },
        }),
      )
      .then((created) => {
        if (cancelled) return created.dispose();
        instance = created;
        scene.current = created;
        observer.observe(canvas.current!);
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('failed');
      });

    return () => {
      cancelled = true;
      observer.disconnect();
      instance?.dispose();
      scene.current = null;
      setStatus('loading');
    };
  }, [reducedMotion]);

  // Scroll drives the camera. Values go straight to the scene, not through state.
  useEffect(() => {
    const el = section.current!;
    const onScroll = () => {
      const travel = el.offsetHeight - view.current!.offsetHeight;
      const scrolled = Math.max(0, Math.min(1, -el.getBoundingClientRect().top / travel));
      let p = Math.max(0, Math.min(1, (scrolled - 0.03) / 0.6));
      if (reducedMotion) p = p < 0.5 ? 0 : 1;
      scene.current?.setProgress(p);
      setPhase(p < 0.12 ? 'match' : p < 0.86 ? 'moving' : 'lineup');
      if (p >= 0.12) setScrolledOn(true);
    };
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    return () => {
      removeEventListener('scroll', onScroll);
      removeEventListener('resize', onScroll);
    };
  }, [reducedMotion, status]);

  useEffect(() => {
    scene.current?.setFormation(current.rows.map((row) => row.length));
  }, [current, status]);

  useEffect(() => {
    if (status !== 'loading') onSettled(status);
  }, [status, onSettled]);

  useEffect(() => {
    if (status !== 'ready') return;
    if (active && open) scene.current?.start();
    else scene.current?.stop();
  }, [active, open, status]);

  // The crowd greets the lights coming on.
  useEffect(() => {
    if (open) scene.current?.welcome();
  }, [open]);

  useEffect(() => () => stopGlide.current?.(), []);

  // Whoever pressed the button carries on from the heading it took them to.
  useEffect(() => {
    if (phase !== 'lineup' || !arriving.current) return;
    arriving.current = false;
    heading.current?.focus({ preventScroll: true });
  }, [phase]);

  const scrollOn = () => {
    if (status === 'failed') {
      heading.current?.scrollIntoView();
      heading.current?.focus({ preventScroll: true });
      return;
    }
    const el = section.current!;
    // Just past the point where the line-up is in place.
    const top = el.offsetTop + 0.66 * (el.offsetHeight - view.current!.offsetHeight);
    arriving.current = true;
    stopGlide.current?.();
    if (reducedMotion) scrollTo({ top, behavior: 'instant' });
    else stopGlide.current = glideTo(top, 1100, () => (arriving.current = false));
  };

  return (
    <section ref={section} className="stage" data-status={status} data-phase={phase} aria-label="Introduction">
      <div ref={view} className="stage__view">
        <canvas key={String(reducedMotion)} ref={canvas} aria-hidden="true" />

        <header className="nav">
          <a className="nav__home" href="#top">
            Zane Mehdi
          </a>
          <nav aria-label="Main">
            <a href="#work">Work</a>
            <a href="#projects">Projects</a>
            <a href="#contact">Contact</a>
            <a href={links.cv} target="_blank" rel="noreferrer">
              CV
            </a>
          </nav>
        </header>

        <div
          ref={hero}
          className="hero"
          data-played={flicks > 0 || undefined}
          inert={status !== 'failed' && phase !== 'match'}
        >
          <h1>
            <span>Zane</span> <span>Mehdi</span>
          </h1>
          <div className="hero__intro">
            <p>I’m a software engineer in London with {yearsOfExperience()}+ years building mobile and web apps.</p>
            {systemStill && status !== 'failed' && (
              <button type="button" className="button button--chalk" onClick={() => setAnimate(reducedMotion)}>
                {reducedMotion ? 'Turn on animations' : 'Turn off animations'}
              </button>
            )}
          </div>
          <div className="hero__game">
            <p className="score" aria-hidden="true">
              <i className="score__home" />
              <b key={`h${score.home}`}>{score.home}</b>
              <span />
              <b key={`a${score.away}`}>{score.away}</b>
              <i className="score__away" />
            </p>
            <p className="hero__hint">Pull back a blue player and let go</p>
          </div>
          <ScrollCue open={open} flicks={flicks} goals={goals} done={scrolledOn} onPress={scrollOn} />
        </div>

        <div className="lineup" inert={status === 'ready' && phase !== 'lineup'}>
          <div className="lineup__copy">
            <h2 ref={heading} tabIndex={-1}>
              What I work with
            </h2>
            <p className="lineup__note">
              {current.note} I also help teach agentic coding, and find better ways to build it into how my team works.
            </p>
            <Segmented
              label="Line-up"
              options={lineups.map((l) => l.name)}
              value={lineup}
              onChange={setLineup}
              onDark
            />
            <p className="lineup__formation" aria-hidden="true">
              {current.formation}
            </p>
          </div>
          <ol ref={labels} className="lineup__labels" aria-label={`${current.name} tools`}>
            {current.rows.flat().map((name, i) => (
              <li key={i}>
                <span key={name}>{name}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
