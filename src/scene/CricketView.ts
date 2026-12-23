import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Path,
  Shape,
  ShapeGeometry,
  SphereGeometry,
} from 'three';
import { COLORS, createCricketer } from './kit';

const FIGURE = 0.42;
const CENTRE = -0.4;
const BAT_END = CENTRE - 0.62;
const BOWL_END = CENTRE + 0.62;
const CYCLE = 3.5;
const RELEASE = 1;
const CONTACT = 1.36;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Fielders around the ground: [x, z]. */
const FIELD: [number, number][] = [
  [-1.75, 0.62],
  [-1.7, -0.7],
  [-0.85, 1.05],
  [-0.2, -1.08],
  [0.55, 0.92],
  [1.0, -0.62],
  [1.2, 0.35],
];

/** Runs, and where the ball goes: [runs, x, z]. Sixes leave the screen. */
const SHOTS: [number, number, number][] = [
  [6, 2.6, 1.9],
  [4, 1.35, -1],
  [6, 1.4, -2.7],
  [1, -0.2, 0.7],
  [6, 3.2, 0.4],
  [4, -0.6, 1.25],
];

/** A cricket ground. x runs along the phone, z across it, y is height. */
export class CricketView extends Group {
  onBall: () => void = () => {};
  runs = 112;
  balls = 73;
  private figures: { mesh: Mesh; x: number; z: number }[] = [];
  private batter: Mesh;
  private bowler: Mesh;
  private bat: Group = new Group();
  private ball: Mesh;
  private time = 0;
  private shot = 0;
  private counted = false;
  private grow = 1;

  constructor(batting: string, fielding: string) {
    super();
    const oval = (rx: number, rz: number, hole?: [number, number]) => {
      const s = new Shape();
      s.absellipse(CENTRE, 0, rx, rz, 0, Math.PI * 2);
      if (hole) s.holes.push(new Path().absellipse(CENTRE, 0, hole[0], hole[1], 0, Math.PI * 2));
      return new ShapeGeometry(s, 72).rotateX(-Math.PI / 2);
    };
    const flat = (g: ShapeGeometry | BoxGeometry, color: string, y: number) => {
      const m = new Mesh(g, new MeshLambertMaterial({ color }));
      m.position.y = y;
      m.receiveShadow = true;
      this.add(m);
      return m;
    };
    flat(oval(2, 1.3), '#1a8154', 0.004);
    flat(oval(1.45, 0.92), '#23925f', 0.008);
    flat(oval(0.9, 0.55), '#1a8154', 0.012);
    flat(oval(1.95, 1.25, [1.915, 1.215]), '#ffffff', 0.016);
    flat(new BoxGeometry(1.42, 0.004, 0.26), '#e3cf9f', 0.018);

    const white = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
    const stump = new CylinderGeometry(0.009, 0.009, 0.2, 8).translate(0, 0.1, 0);
    for (const x of [BAT_END - 0.06, BOWL_END + 0.06]) {
      for (const z of [-0.035, 0, 0.035]) {
        const m = new Mesh(stump, white);
        m.position.set(x, 0.02, z);
        m.castShadow = true;
        this.add(m);
      }
    }

    const plastic = new MeshStandardMaterial({ vertexColors: true, roughness: 0.38 });
    const person = (color: string, look: number, x: number, z: number) => {
      const mesh = new Mesh(createCricketer(color, look), plastic);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.position.set(x, 0.01, z);
      this.add(mesh);
      this.figures.push({ mesh, x, z });
      return mesh;
    };
    this.batter = person(batting, 1, BAT_END + 0.1, -0.13);
    this.bowler = person(fielding, 0, BOWL_END + 0.6, 0.12);
    person(batting, 2, BOWL_END - 0.05, -0.24);
    person(fielding, 3, BAT_END - 0.42, 0);
    FIELD.forEach(([x, z], i) => person(fielding, i, x, z));

    const blade = new Mesh(
      new BoxGeometry(0.11, 0.5, 0.05).translate(0, -0.42, 0),
      new MeshStandardMaterial({ color: '#e8c98d', roughness: 0.5 }),
    );
    const handle = new Mesh(
      new CylinderGeometry(0.022, 0.022, 0.2, 8).translate(0, -0.08, 0),
      new MeshStandardMaterial({ color: COLORS.ink }),
    );
    blade.castShadow = true;
    this.bat.add(blade, handle);
    this.bat.position.set(0.22, 0.66, 0.16);
    this.batter.add(this.bat);

    this.ball = new Mesh(
      new SphereGeometry(0.052, 20, 14),
      new MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }),
    );
    this.ball.castShadow = true;
    this.add(this.ball);
    this.place();
  }

  setGrow(grow: number) {
    this.grow = grow;
  }

  update(dt: number) {
    this.time += dt;
    if (this.time > CONTACT && !this.counted) {
      this.counted = true;
      this.runs += SHOTS[this.shot][0];
      this.balls++;
      if (this.balls > 100) {
        this.runs = 0;
        this.balls = 1;
      }
      this.onBall();
    }
    if (this.time > CYCLE) {
      this.time = 0;
      this.counted = false;
      this.shot = (this.shot + 1) % SHOTS.length;
    }
    this.place();
  }

  private place() {
    const t = this.time;
    const [runs, tx, tz] = SHOTS[this.shot];
    const { ball } = this;

    const run = clamp(t / RELEASE);
    this.bowler.position.x = mix(BOWL_END + 0.62, BOWL_END + 0.06, run * run * (3 - 2 * run));
    this.bowler.position.y = 0.01 + (run > 0 && run < 1 ? Math.abs(Math.sin(run * Math.PI * 4)) * 0.06 : 0);

    ball.visible = this.grow > 0.6 && t > RELEASE - 0.35;
    if (t < RELEASE) ball.position.set(this.bowler.position.x - 0.05, 0.46, 0.05);
    else if (t < CONTACT) {
      const k = (t - RELEASE) / (CONTACT - RELEASE);
      // One bounce on the way through.
      const y = k < 0.62 ? mix(0.46, 0.06, (k / 0.62) ** 1.6) : mix(0.06, 0.2, (k - 0.62) / 0.38);
      ball.position.set(mix(BOWL_END - 0.05, BAT_END + 0.2, k), y, mix(0.05, 0, k));
    } else {
      const k = clamp((t - CONTACT) / (runs === 6 ? 1.35 : 1.1));
      const out = 1 - (1 - k) ** (runs === 6 ? 1.15 : 2);
      const height =
        runs === 6 ? 0.2 + k * 3.1 - k * k * 0.9 : 0.06 + Math.abs(Math.sin(k * Math.PI * 3)) * 0.2 * (1 - k);
      ball.position.set(mix(BAT_END + 0.2, tx, out), height, mix(0, tz, out));
    }
    const leaving = runs === 6 && t > CONTACT ? clamp((t - CONTACT) / 1.35) : 0;
    ball.scale.setScalar(
      Math.max(0.001, (1 + leaving * 2.6) * (1 - clamp((leaving - 0.86) / 0.14)) * (t > 2.9 ? 0 : 1)),
    );

    const swing = t < CONTACT - 0.14 ? 0 : clamp((t - CONTACT + 0.14) / 0.24);
    const back = 1 - clamp((t - 2.4) / 0.6);
    this.bat.rotation.x = mix(0.5, -2.1, swing * back);
    this.bat.rotation.z = 0.25;

    this.figures.forEach(({ mesh, x, z }, i) => {
      const g = clamp(this.grow * 1.8 - i * 0.06);
      const pop = g === 0 ? 0.001 : 1 + 2.7 * (g - 1) ** 3 + 1.7 * (g - 1) ** 2;
      mesh.scale.setScalar(Math.max(0.001, pop * FIGURE));
      if (mesh === this.bowler) mesh.rotation.y = -Math.PI / 2;
      else if (mesh === this.batter) mesh.rotation.y = Math.PI / 2 - 0.5 + swing * back * 0.7;
      else {
        const watch = t > CONTACT ? ball.position : this.bowler.position;
        mesh.rotation.y = i === 3 ? Math.PI / 2 : Math.atan2(watch.x - x, watch.z - z);
      }
    });
  }
}
