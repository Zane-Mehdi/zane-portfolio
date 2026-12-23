import { useEffect, useRef, useState } from 'react';
import { links } from '../content';
import { useActive, useReducedMotion } from '../lib/hooks';
import type { PenaltyScene } from '../scene/PenaltyScene';

export function Penalties() {
  const goal = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<PenaltyScene>(null);
  const near = useActive(goal, '60% 0px');
  const active = useActive(goal);
  const still = useReducedMotion();
  const [wanted, setWanted] = useState(false);
  const [status, setStatus] = useState<'waiting' | 'ready' | 'failed'>('waiting');
  const [tally, setTally] = useState({ taken: 0, scored: 0, last: false });
  const [call, setCall] = useState('');
  if (near && !wanted) setWanted(true);

  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    let instance: PenaltyScene | undefined;
    const observer = new ResizeObserver(() => instance?.resize());
    import('../scene/PenaltyScene')
      .then(({ PenaltyScene }) => PenaltyScene.create(canvas.current!, still))
      .then((created) => {
        if (cancelled) return created.dispose();
        instance = created;
        instance.onResult = (scored) => {
          setCall(scored ? 'Goal' : 'Saved');
          setTally((t) => ({ taken: t.taken + 1, scored: t.scored + (scored ? 1 : 0), last: scored }));
        };
        instance.onReady = () => setCall('');
        scene.current = instance;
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
      setStatus('waiting');
    };
  }, [wanted, still]);

  useEffect(() => {
    if (status !== 'ready') return;
    if (active) scene.current?.start();
    else scene.current?.stop();
  }, [active, status]);

  // Getting in touch works without the game, so there is nothing to put in its place.
  if (status === 'failed') return null;

  return (
    <div className="penalties" data-status={status}>
      <div ref={goal} className="penalties__goal">
        <canvas
          key={String(still)}
          ref={canvas}
          aria-hidden="true"
          onClick={(e) => scene.current?.shootAt(e.clientX, e.clientY)}
          onPointerMove={(e) => e.pointerType === 'mouse' && scene.current?.hover(e)}
          onPointerLeave={() => scene.current?.hover(null)}
        />
        <p className="penalties__call" aria-live="polite">
          {call && <span key={tally.taken}>{call}</span>}
        </p>
      </div>
      <div className="penalties__bar">
        <p>
          {tally.taken ? (
            <>
              Scored <b>{tally.scored}</b> of {tally.taken}
            </>
          ) : (
            'Pick a spot in the goal to shoot'
          )}
        </p>
        <div className="penalties__buttons">
          <button type="button" className="button button--chalk" onClick={() => scene.current?.shoot()}>
            Shoot for me
          </button>
          {tally.last && (
            <a className="button button--yellow" href={`mailto:${links.email}`}>
              Email me
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
