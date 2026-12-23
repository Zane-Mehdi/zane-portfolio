/** Flick-football rules and movement. Knows nothing about rendering. */

export const PITCH = { halfLength: 8, halfWidth: 5.2, goalHalf: 1.05, goalDepth: 0.75 };

export type Team = 'home' | 'away';

export interface Disc {
  team: Team | 'ball';
  keeper: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  mass: number;
}

const PLAYER_R = 0.36;
const BALL_R = 0.21;
const DRAG = 1.5;
const RUNOFF = 0.4;
const MAX_SPEED = 17;

/** Kick-off spots for the home side, which attacks +x. The away side mirrors them. */
const KICKOFF: [number, number][] = [
  [-7.5, 0],
  [-5.4, -3.6],
  [-5.9, -1.2],
  [-5.9, 1.5],
  [-5.2, 3.7],
  [-3.1, -2.3],
  [-3.6, 0.5],
  [-2.8, 2.9],
  [-1.1, -3.7],
  [-1.3, -0.5],
  [-0.9, 4.1],
];

export class Match {
  readonly discs: Disc[] = [];
  readonly ball: Disc;
  score = { home: 0, away: 0 };
  onGoal: (team: Team) => void = () => {};

  constructor() {
    for (const team of ['home', 'away'] as const) {
      KICKOFF.forEach((_, i) =>
        this.discs.push({ team, keeper: i === 0, x: 0, z: 0, vx: 0, vz: 0, r: PLAYER_R, mass: 1 }),
      );
    }
    this.ball = { team: 'ball', keeper: false, x: 0, z: 0, vx: 0, vz: 0, r: BALL_R, mass: 0.22 };
    this.discs.push(this.ball);
    this.kickOff();
  }

  kickOff() {
    this.discs.forEach((d, i) => {
      d.vx = d.vz = 0;
      if (d.team === 'ball') {
        d.x = 0;
        d.z = 0;
        return;
      }
      const [x, z] = KICKOFF[i % 11];
      const side = d.team === 'home' ? 1 : -1;
      d.x = x * side;
      d.z = z * side;
    });
  }

  get settled() {
    return this.discs.every((d) => d.vx * d.vx + d.vz * d.vz < 0.02);
  }

  flick(d: Disc, vx: number, vz: number) {
    const k = Math.min(1, MAX_SPEED / (Math.hypot(vx, vz) || 1));
    d.vx = vx * k;
    d.vz = vz * k;
  }

  /** The computer picks whoever has the best line through the ball towards goal. */
  autoFlick(team: Team) {
    const dir = team === 'home' ? 1 : -1;
    const { ball } = this;
    const goalX = dir * (PITCH.halfLength + 0.3);
    const goalZ = (Math.random() - 0.5) * 1.5;
    const gx = goalX - ball.x;
    const gz = goalZ - ball.z;
    const gl = Math.hypot(gx, gz) || 1;
    const contact = PLAYER_R + BALL_R;
    const tx = ball.x - (gx / gl) * contact;
    const tz = ball.z - (gz / gl) * contact;

    let best: Disc | undefined;
    let bestCost = Infinity;
    for (const d of this.discs) {
      if (d.team !== team || d.keeper) continue;
      const dx = tx - d.x;
      const dz = tz - d.z;
      const dist = Math.hypot(dx, dz) || 1;
      const alignment = (dx * gx + dz * gz) / (dist * gl);
      const cost = dist + (1 - alignment) * 4;
      if (cost < bestCost) {
        bestCost = cost;
        best = d;
      }
    }
    if (!best) return;
    const dx = tx - best.x;
    const dz = tz - best.z;
    const dist = Math.hypot(dx, dz) || 1;
    const speed = dist * DRAG + 3.4 + Math.random() * 2.4;
    this.flick(best, (dx / dist) * speed, (dz / dist) * speed);
  }

  step(dt: number) {
    const damp = Math.exp(-DRAG * dt);
    for (const d of this.discs) {
      d.x += d.vx * dt;
      d.z += d.vz * dt;
      d.vx *= damp;
      d.vz *= damp;
      if (Math.abs(d.vx) + Math.abs(d.vz) < 0.05) d.vx = d.vz = 0;
      if (d.keeper) this.guardGoal(d, dt);
      this.contain(d);
    }
    for (let i = 0; i < this.discs.length; i++) {
      for (let j = i + 1; j < this.discs.length; j++) collide(this.discs[i], this.discs[j]);
    }
    const { ball } = this;
    if (Math.abs(ball.x) > PITCH.halfLength + BALL_R && Math.abs(ball.z) < PITCH.goalHalf && !this.scored) {
      const team: Team = ball.x > 0 ? 'home' : 'away';
      this.scored = true;
      this.score[team]++;
      this.onGoal(team);
    }
    if (Math.abs(ball.x) < PITCH.halfLength - 1) this.scored = false;
  }

  private scored = false;

  private guardGoal(d: Disc, dt: number) {
    const side = d.team === 'home' ? -1 : 1;
    const k = 1 - Math.exp(-1.4 * dt);
    d.x += (side * 7.5 - d.x) * k;
    d.z += (Math.max(-0.7, Math.min(0.7, this.ball.z * 0.28)) - d.z) * k;
  }

  private contain(d: Disc) {
    const maxZ = PITCH.halfWidth + RUNOFF - d.r;
    const inGoalMouth = d.team === 'ball' && Math.abs(d.z) < PITCH.goalHalf - d.r * 0.5;
    const maxX = PITCH.halfLength + (inGoalMouth ? PITCH.goalDepth : RUNOFF) - d.r;
    if (Math.abs(d.x) > PITCH.halfLength + RUNOFF && d.team === 'ball') {
      d.z = Math.max(-PITCH.goalHalf + d.r, Math.min(PITCH.goalHalf - d.r, d.z));
    }
    if (Math.abs(d.x) > maxX) {
      d.x = Math.sign(d.x) * maxX;
      d.vx *= inGoalMouth ? -0.1 : -0.6;
    }
    if (Math.abs(d.z) > maxZ) {
      d.z = Math.sign(d.z) * maxZ;
      d.vz *= -0.6;
    }
  }
}

function collide(a: Disc, b: Disc) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const min = a.r + b.r;
  const d2 = dx * dx + dz * dz;
  if (d2 >= min * min || d2 === 0) return;
  const dist = Math.sqrt(d2);
  const nx = dx / dist;
  const nz = dz / dist;
  const total = a.mass + b.mass;
  const push = min - dist;
  a.x -= nx * push * (b.mass / total);
  a.z -= nz * push * (b.mass / total);
  b.x += nx * push * (a.mass / total);
  b.z += nz * push * (a.mass / total);
  const closing = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
  if (closing > 0) return;
  const impulse = (-1.75 * closing) / (1 / a.mass + 1 / b.mass);
  a.vx -= (impulse / a.mass) * nx;
  a.vz -= (impulse / a.mass) * nz;
  b.vx += (impulse / b.mass) * nx;
  b.vz += (impulse / b.mass) * nz;
}
