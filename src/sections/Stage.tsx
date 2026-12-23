import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollCue } from '../components/ScrollCue';
import { Segmented } from '../components/Segmented';
import { lineups, links, yearsOfExperience } from '../content';
import { setAnimate, useActive, useReducedMotion, useSystemReducedMotion } from '../lib/hooks';
import type { PitchScene } from '../scene/PitchScene';

type Status = 'loading' | 'ready' | 'failed';
/** The move starts this far into the scroll, in screens, and plays back this near the top. */
const GO = 0.08;
const BACK = 0.03;
/** How far through the move the pitch starts to turn blue, once the stands are down. */
const BLUE_FROM = 0.34;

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
  const lined = useRef(false);
  const [status, setStatus] = useState<Status>('loading');
  const [phase, setPhase] = useState<Phase>('match');
  const [blue, setBlue] = useState(false);
  const [lineup, setLineup] = useState(0);
  const [score, setScore] = useState({ home: 0, away: 0 });
  const [flicks, setFlicks] = useState(0);
  const [goals, setGoals] = useState(0);
  const [scrolledOn, setScrolledOn] = useState(false);
  const reducedMotion = useReducedMotion();
  const systemStill = useSystemReducedMotion();
  const active = useActive(section);
  const current = lineups[lineup];

  /** The text, links and Safari's bars all go by how far the move has got. */
  const follow = useCallback((p: number) => {
    setPhase(p < 0.12 ? 'match' : p < 0.86 ? 'moving' : 'lineup');
    setBlue(p >= BLUE_FROM);
    if (p >= 0.12) setScrolledOn(true);
  }, []);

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
          blueFrom: BLUE_FROM,
          onScore: (next) => {
            setScore(next);
            // The match also plays itself, so only count goals once someone has joined in.
            if (played.current) setGoals((n) => n + 1);
          },
          onProgress: follow,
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
  }, [reducedMotion, follow]);

  // Scroll only says which end. The scene plays the move on its own clock, so it always finishes.
  useEffect(() => {
    const onScroll = () => {
      const scrolled = -section.current!.getBoundingClientRect().top / view.current!.offsetHeight;
      if (scrolled > GO) lined.current = true;
      else if (scrolled < BACK) lined.current = arriving.current = false;
      const end = lined.current ? 1 : 0;
      if (scene.current) scene.current.goTo(end);
      else follow(end);
    };
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    return () => {
      removeEventListener('scroll', onScroll);
      removeEventListener('resize', onScroll);
    };
  }, [status, follow]);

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
    // The view is pinned, so an instant scroll goes unseen and the move plays. The next scroll moves the page.
    arriving.current = true;
    const el = section.current!;
    scrollTo({ top: el.offsetTop + el.offsetHeight - view.current!.offsetHeight, behavior: 'instant' });
  };

  return (
    <section
      ref={section}
      className="stage"
      data-status={status}
      data-phase={phase}
      data-turf={blue ? 'blue' : undefined}
      aria-label="Introduction"
    >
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
