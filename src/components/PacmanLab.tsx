import { useEffect, useRef, useState } from 'react';
import { useActive, useReducedMotion } from '../lib/hooks';
import { Agent, GRID, newGame, pellets, type Game } from '../lib/qlearn';

const CELL = 60;
const SIZE = CELL * GRID.length;
const MOVE_MS = 190;

function drawGame(ctx: CanvasRenderingContext2D, from: Game, to: Game, t: number, time: number) {
  const at = (a: number, b: number) => (a + (b - a) * t + 0.5) * CELL;
  ctx.clearRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Trace only the edges between wall and floor.
  ctx.strokeStyle = '#5b86f7';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const wall = (x: number, y: number) => (GRID[y]?.[x] ?? '%') === '%';
  const inset = 9;
  GRID.forEach((row, y) =>
    [...row].forEach((_, x) => {
      if (wall(x, y)) return;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        if (!wall(x + dx, y + dy)) continue;
        const cx = (x + 0.5) * CELL + dx * (CELL / 2 + inset);
        const cy = (y + 0.5) * CELL + dy * (CELL / 2 + inset);
        // Lines grow to meet at inside corners and pull back at outside ones.
        for (const s of [-1, 1]) {
          const [px, py] = [dy * s, dx * s];
          const reach = CELL / 2 + (wall(x + px, y + py) ? inset : wall(x + px + dx, y + py + dy) ? 0 : -inset);
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + px * reach, cy + py * reach);
        }
      }
    }),
  );
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  pellets.forEach(([x, y], i) => {
    if (!(from.food & (1 << i))) return;
    ctx.beginPath();
    ctx.arc((x + 0.5) * CELL, (y + 0.5) * CELL, 7, 0, Math.PI * 2);
    ctx.fill();
  });

  const mouth = 0.08 + Math.abs(Math.sin(time / 90)) * 0.62;
  const turn = [-Math.PI / 2, 0, Math.PI / 2, Math.PI][to.facing];
  const px = at(from.x, to.x);
  const py = at(from.y, to.y);
  ctx.fillStyle = '#ffc629';
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.arc(px, py, 22, turn + mouth, turn - mouth + Math.PI * 2);
  ctx.fill();

  const gx = at(from.gx, to.gx);
  const gy = at(from.gy, to.gy);
  ctx.fillStyle = '#ff6b4a';
  ctx.beginPath();
  ctx.arc(gx, gy - 2, 20, Math.PI, 0);
  ctx.lineTo(gx + 20, gy + 20);
  for (let i = 0; i < 3; i++) {
    ctx.lineTo(gx + 20 - (i * 40) / 3 - 6.7, gy + 13);
    ctx.lineTo(gx + 20 - ((i + 1) * 40) / 3, gy + 20);
  }
  ctx.fill();
  for (const side of [-8, 8]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(gx + side, gy - 4, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b1020';
    ctx.beginPath();
    ctx.arc(gx + side + Math.sign(px - gx) * 2.4, gy - 4 + Math.sign(py - gy) * 2.4, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function PacmanLab() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const agent = useRef<Agent>(null);
  const pending = useRef(0);
  const [stats, setStats] = useState<{ games: number; history: boolean[] }>({ games: 0, history: [] });
  const [busy, setBusy] = useState(false);
  const active = useActive(canvas);
  const still = useReducedMotion();

  useEffect(() => {
    agent.current ??= new Agent();
    const learner = agent.current;
    const ctx = canvas.current!.getContext('2d')!;
    let from = newGame();
    let to = from;
    let since = performance.now();
    drawGame(ctx, from, to, 1, 400);
    if (!active) return;

    let frame = requestAnimationFrame(function loop(now) {
      frame = requestAnimationFrame(loop);
      if (pending.current > 0) {
        learner.practise(2);
        pending.current -= 2;
        setStats({ games: learner.games, history: [...learner.history] });
        if (pending.current <= 0) setBusy(false);
      }
      if (still) return;
      const pause = to.outcome === 'playing' ? 0 : 700;
      if (now - since > MOVE_MS + pause) {
        since = now;
        from = to.outcome === 'playing' && to.steps < 60 ? to : newGame();
        to = from === to ? learner.step(from, false) : from;
      }
      drawGame(ctx, from, to, Math.min(1, (now - since) / MOVE_MS), now);
    });
    return () => cancelAnimationFrame(frame);
  }, [active, still]);

  const practise = () => {
    pending.current = 100;
    setBusy(true);
  };
  const forget = () => {
    agent.current = new Agent();
    pending.current = 0;
    setBusy(false);
    setStats({ games: 0, history: [] });
  };

  const wins = stats.history.filter(Boolean).length;
  return (
    <div className="lab">
      <canvas
        ref={canvas}
        width={SIZE}
        height={SIZE}
        role="img"
        aria-label="Pacman playing on a small grid with one ghost"
      />
      <div className="lab__side">
        <p className="lab__score" aria-live={busy ? 'off' : 'polite'}>
          {stats.games ? (
            <>
              Won <b>{wins}</b> of its last {stats.history.length}
            </>
          ) : (
            'It hasn’t practised yet'
          )}
        </p>
        <div className="lab__form" aria-hidden="true">
          {Array.from({ length: 100 }, (_, i) => (
            <i key={i} data-r={i < stats.history.length ? (stats.history[i] ? 'w' : 'l') : undefined} />
          ))}
        </div>
        <div className="lab__buttons">
          <button type="button" className="button" onClick={practise} disabled={busy}>
            {busy ? 'Practising' : 'Practise 100 games'}
          </button>
          {stats.games > 0 && !busy && (
            <button type="button" className="button button--quiet" onClick={forget}>
              Start again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
