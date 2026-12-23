import { useEffect, useRef, useState } from 'react';
import logo from '../assets/logos/kings.svg';
import { useActive, useReducedMotion } from '../lib/hooks';
import { FIRST } from '../scene/first';
import type { KingsScene } from '../scene/KingsScene';

/** The same caps, drawn flat for browsers without WebGL. */
function Drawing() {
  return (
    <svg className="kings__drawing" viewBox="0 0 200 104" aria-hidden="true">
      {FIRST.flatMap((row, y) =>
        [...row].map(
          (spot, x) =>
            spot === '#' && (
              <g key={`${x} ${y}`} transform={`translate(${x * 10 + 5} ${y * 11.6 + 5.4})`}>
                <path d="M0-4.6 4.6 0 0 4.6-4.6 0z" fill="#15171c" />
                <path d="M0 0h3.4v2" fill="none" stroke="#ffc629" strokeWidth="0.7" />
              </g>
            ),
        ),
      )}
    </svg>
  );
}

export function Kings() {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLElement>(null);
  const scene = useRef<KingsScene>(null);
  const near = useActive(section, '60% 0px');
  const active = useActive(section);
  const centred = useActive(mark, '0px 0px -45% 0px');
  const still = useReducedMotion();
  const [wanted, setWanted] = useState(false);
  const [status, setStatus] = useState<'waiting' | 'ready' | 'failed'>('waiting');
  if (near && !wanted) setWanted(true);

  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    let instance: KingsScene | undefined;
    const observer = new ResizeObserver(() => instance?.resize());
    // The caps stand clear of the text, unless the two are side by side.
    const covered = () => {
      const beside = canvas.current!.offsetLeft > 0;
      return beside ? 0 : section.current!.offsetHeight - text.current!.offsetTop;
    };
    import('../scene/KingsScene')
      .then(({ KingsScene }) => KingsScene.create(canvas.current!, still, covered))
      .then((created) => {
        if (cancelled) return created.dispose();
        instance = created;
        scene.current = created;
        observer.observe(canvas.current!);
        observer.observe(text.current!);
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

  useEffect(() => {
    if (status === 'ready' && centred) scene.current?.arrive();
  }, [centred, status]);

  const throwCaps = () => scene.current?.throwCaps();

  return (
    <section ref={section} id="kings" className="kings" data-status={status} aria-labelledby="kings-title">
      <i ref={mark} className="kings__mark" />
      <canvas key={String(still)} ref={canvas} aria-hidden="true" onClick={throwCaps} />
      <Drawing />
      <div ref={text} className="kings__text">
        <img className="kings__logo" src={logo} alt="King’s College London" width="923" height="703" />
        <div>
          <h2 id="kings-title">I studied Computer Science at King’s</h2>
          <p>
            BSc with First-Class Honours, 2020{'\u00a0'}to{'\u00a0'}2023.
          </p>
        </div>
        <button type="button" className="button button--chalk" onClick={throwCaps}>
          Throw the caps
        </button>
      </div>
    </section>
  );
}
