import { useEffect, useRef, useState, type AnimationEvent, type CSSProperties, type ReactNode } from 'react';
import { clubs, type Club } from '../clubs';
import { useReducedMotion } from '../lib/hooks';

type Result = 'asking' | 'right' | 'wrong';
type Pair = [known: number, hidden: number];

const crests = import.meta.glob<string>('../assets/clubs/*.webp', { eager: true, import: 'default' });
const crest = (club: Club) => crests[`../assets/clubs/${club.id}.webp`];

function draw(except: number[]) {
  let i: number;
  do i = Math.floor(Math.random() * clubs.length);
  while (except.includes(i));
  return i;
}

function CountUp({ to, still }: { to: number; still: boolean }) {
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (still) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 700);
      if (el.current) el.current.textContent = String(Math.round(to * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [to, still]);
  return <span ref={el}>{to}</span>;
}

function Arrow({ down }: { down?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path
        d={down ? 'M10 3.5v13M4.5 11l5.5 5.5 5.5-5.5' : 'M10 16.5v-13M4.5 9 10 3.5 15.5 9'}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A club's shirt, with the crest on a counter at its hem. */
function Side({
  club,
  role,
  slot,
  note,
}: {
  club: Club;
  role: 'known' | 'hidden' | 'ghost';
  slot: ReactNode;
  note: ReactNode;
}) {
  const colours = { '--main': club.main, '--second': club.second, '--text': club.text, '--crest': club.crest };
  const className = { known: 'hl__side', hidden: 'hl__side hl__side--hidden', ghost: 'hl__ghost' }[role];
  return (
    <div
      className={className}
      data-shirt={club.shirt}
      style={colours as CSSProperties}
      aria-hidden={role === 'ghost' || undefined}
    >
      <span className="hl__disc">
        <img src={crest(club)} alt="" />
      </span>
      <strong>{club.name}</strong>
      <div className="hl__slot">{slot}</div>
      <div className="hl__note">{note}</div>
    </div>
  );
}

const SEASON = 'league goals in 2021/22';

export function HigherLower() {
  const still = useReducedMotion();
  const higher = useRef<HTMLButtonElement>(null);
  const [pair, setPair] = useState<Pair>([2, 5]);
  const [coming, setComing] = useState<Pair>(pair);
  const [result, setResult] = useState<Result>('asking');
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  /** While the next round slides in: how, and which club it covers. */
  const [deal, setDeal] = useState<{ how: 'slide' | 'both'; over: number }>();
  const [known, hidden] = pair.map((i) => clubs[i]);

  const guess = (up: boolean) => {
    if (result !== 'asking') return;
    const right = hidden.goals === known.goals || hidden.goals > known.goals === up;
    setResult(right ? 'right' : 'wrong');
    if (right) {
      setStreak(streak + 1);
      setBest(Math.max(best, streak + 1));
    }
    // Picked now, so the next crests have loaded by the time they are needed.
    const first = right ? pair[1] : draw(pair);
    const next: Pair = [first, draw([...pair, first])];
    for (const i of next) new Image().src = crest(clubs[i]);
    setComing(next);
  };

  const next = () => {
    if (result === 'wrong') setStreak(0);
    setDeal({ how: result === 'right' ? 'slide' : 'both', over: pair[0] });
    setPair(coming);
    setResult('asking');
  };

  // The button that was pressed has gone, so keyboard users carry on from here.
  useEffect(() => {
    if (deal) higher.current?.focus({ preventScroll: true });
  }, [deal]);

  const dealt = (e: AnimationEvent) => {
    if (e.animationName === 'hl-slide' && (e.target as Element).matches('.hl__side--hidden')) setDeal(undefined);
  };

  return (
    <div className="hl" data-result={result} data-deal={deal?.how} onAnimationEnd={dealt}>
      {deal && (
        <Side key="ghost" role="ghost" club={clubs[deal.over]} slot={<b>{clubs[deal.over].goals}</b>} note={SEASON} />
      )}
      {[
        <Side key={known.id} role="known" club={known} slot={<b>{known.goals}</b>} note={SEASON} />,
        <Side
          key={hidden.id}
          role="hidden"
          club={hidden}
          slot={
            result === 'asking' ? (
              <>
                <button ref={higher} type="button" onClick={() => guess(true)}>
                  <Arrow />
                  Higher
                </button>
                <button type="button" onClick={() => guess(false)}>
                  <Arrow down />
                  Lower
                </button>
              </>
            ) : (
              <b>
                <CountUp to={hidden.goals} still={still} />
              </b>
            )
          }
          note={
            result === 'asking' ? (
              'Did they score more or fewer?'
            ) : (
              <button type="button" onClick={next} autoFocus>
                <span>{result === 'right' ? 'Right.' : 'Wrong.'}</span>{' '}
                <span>{result === 'right' ? 'Next team' : 'Start again'}</span>
              </button>
            )
          }
        />,
      ]}
      <p className="hl__streak" aria-live="polite">
        Streak {streak}, best {best}
      </p>
    </div>
  );
}
