/**
 * The Q-learning agent from my Pacman coursework, ported from Python.
 * Same settings: alpha 0.2, epsilon 0.05, gamma 0.8. Same small grid.
 */
export const GRID = ['%%%%%%%', '% P   %', '% %%% %', '% %.  %', '% %%% %', '%. G  %', '%%%%%%%'];
const ALPHA = 0.2;
const EPSILON = 0.05;
const GAMMA = 0.8;
const MOVES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export type Outcome = 'playing' | 'won' | 'lost';

export interface Game {
  x: number;
  y: number;
  facing: number;
  gx: number;
  gy: number;
  ghostFacing: number;
  /** One bit per pellet. */
  food: number;
  outcome: Outcome;
  steps: number;
}

const find = (mark: string) =>
  GRID.flatMap((row, y) => [...row].flatMap((c, x) => (c === mark ? [[x, y] as const] : [])));
export const pellets = find('.');
const [pacStart] = find('P');
const [ghostStart] = find('G');
const open = (x: number, y: number) => GRID[y][x] !== '%';
const legal = (x: number, y: number) => [0, 1, 2, 3].filter((d) => open(x + MOVES[d][0], y + MOVES[d][1]));
const any = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

export const newGame = (): Game => ({
  x: pacStart[0],
  y: pacStart[1],
  facing: 1,
  gx: ghostStart[0],
  gy: ghostStart[1],
  ghostFacing: -1,
  food: 2 ** pellets.length - 1,
  outcome: 'playing',
  steps: 0,
});

export class Agent {
  private values = new Map<string, number[]>();
  games = 0;
  history: boolean[] = [];

  private row(g: Game) {
    const key = `${g.x},${g.y},${g.gx},${g.gy},${g.ghostFacing},${g.food}`;
    let row = this.values.get(key);
    if (!row) this.values.set(key, (row = [0, 0, 0, 0]));
    return row;
  }

  private best(g: Game) {
    const row = this.row(g);
    const options = legal(g.x, g.y);
    const top = Math.max(...options.map((d) => row[d]));
    return any(options.filter((d) => row[d] === top));
  }

  /** Plays one move and learns from it. Pass `false` to play without exploring. */
  step(g: Game, explore = true): Game {
    const action = explore && Math.random() < EPSILON ? any(legal(g.x, g.y)) : this.best(g);
    const next = { ...g, facing: action, steps: g.steps + 1 };
    let reward = -1;
    next.x += MOVES[action][0];
    next.y += MOVES[action][1];
    const caught = () => next.x === next.gx && next.y === next.gy;

    pellets.forEach(([px, py], i) => {
      if (next.food & (1 << i) && next.x === px && next.y === py) {
        next.food &= ~(1 << i);
        reward += 10;
      }
    });
    if (caught()) next.outcome = 'lost';
    else if (!next.food) next.outcome = 'won';
    else {
      // The ghost wanders, and only turns back at a dead end.
      const ways = legal(g.gx, g.gy);
      const onward = ways.filter((d) => d !== (g.ghostFacing + 2) % 4);
      next.ghostFacing = any(g.ghostFacing >= 0 && onward.length ? onward : ways);
      next.gx += MOVES[next.ghostFacing][0];
      next.gy += MOVES[next.ghostFacing][1];
      if (caught()) next.outcome = 'lost';
    }
    if (next.outcome === 'won') reward += 500;
    if (next.outcome === 'lost') reward -= 500;

    const row = this.row(g);
    const future = next.outcome === 'playing' ? Math.max(...legal(next.x, next.y).map((d) => this.row(next)[d])) : 0;
    row[action] += ALPHA * (reward + GAMMA * future - row[action]);
    return next;
  }

  practise(count: number) {
    for (let i = 0; i < count; i++) {
      let g = newGame();
      while (g.outcome === 'playing' && g.steps < 400) g = this.step(g);
      this.games++;
      this.history.push(g.outcome === 'won');
    }
    this.history = this.history.slice(-100);
  }
}
