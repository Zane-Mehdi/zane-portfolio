import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Line,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Raycaster,
  RingGeometry,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { COLORS, createSquad } from './kit';
import { createRenderer, prepare, roomLight } from './renderer';
import { ballTexture } from './textures';

/** Metres, more or less. The goal line runs along x at z = 0. */
const HALF = 3.66;
const TALL = 2.44;
const BALL = 0.21;
const SPOT = 5.6;
const FLIGHT = 0.52;
const GRAVITY = 9.8;
const RUN_UP = 0.3;
const FIGURE = 1.75;
const REACH = 1.17 * FIGURE;
const COLS = 34;
const ROWS = 12;
const STRIKER = new Vector3(-1.5, 0, SPOT + 1.25);
const GOAL_LINE = new Plane(new Vector3(0, 0, 1), 0);

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The net hangs back from the bar, further out at the ground. */
const netZ = (y: number) => -1.9 + 0.95 * (y / TALL);

type Phase = 'ready' | 'run' | 'flight' | 'after';

/** A penalty against a flick-football keeper, with a net that gives. */
export class PenaltyScene {
  onResult: (scored: boolean) => void = () => {};
  onReady: () => void = () => {};
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(30, 1, 1, 60);
  private raycaster = new Raycaster();
  private keeper = new Group();
  private striker = new Group();
  private ball: Mesh;
  private ring: Mesh;
  private net!: BufferAttribute;
  private give = new Float32Array(COLS * ROWS);
  private giveV = new Float32Array(COLS * ROWS);
  private phase: Phase = 'ready';
  private clock = 0;
  private time = 0;
  private last = 0;
  private frame = 0;
  private judged = false;
  private velocity = new Vector3();
  private target = new Vector3();
  private dive = { x: 0, lean: 0, aim: 0, leanAim: 0 };
  private readonly v = new Vector3();
  private readonly pointer = new Vector2();

  static async create(canvas: HTMLCanvasElement, still: boolean) {
    const penalty = new PenaltyScene(canvas, still);
    penalty.scene.environment = await roomLight(penalty.renderer);
    penalty.scene.environmentIntensity = 0.5;
    await prepare(penalty.renderer, penalty.scene, penalty.camera);
    penalty.resize();
    return penalty;
  }

  private constructor(
    private canvas: HTMLCanvasElement,
    private still: boolean,
  ) {
    this.renderer = createRenderer(canvas);
    const { scene } = this;
    scene.add(new HemisphereLight('#ffffff', '#8fc3a8', 1.4));
    const sun = new DirectionalLight('#ffffff', 2.3);
    sun.position.set(-6, 10, 9);
    sun.target.position.set(0, 0, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 });
    sun.shadow.normalBias = 0.02;
    scene.add(sun, sun.target);

    // The page's own green shows through, so the grass has no edge.
    const ground = new Mesh(new PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.3 }));
    ground.receiveShadow = true;
    scene.add(ground);
    this.buildLines();
    this.buildGoal();

    const squad = createSquad(undefined, 1);
    const plastic = new MeshStandardMaterial({ vertexColors: true, roughness: 0.38 });
    for (const [group, geometry] of [
      [this.keeper, squad.away[1]],
      [this.striker, squad.home[0]],
    ] as const) {
      const mesh = new Mesh(geometry, plastic);
      mesh.scale.setScalar(FIGURE);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      scene.add(group);
    }
    this.striker.rotation.y = Math.PI - 0.5;

    this.ball = new Mesh(
      new SphereGeometry(BALL, 32, 20),
      new MeshStandardMaterial({ map: ballTexture(), roughness: 0.35 }),
    );
    this.ball.castShadow = true;
    this.ring = new Mesh(
      new RingGeometry(0.2, 0.25, 40),
      new MeshBasicMaterial({ color: COLORS.yellow, transparent: true, depthTest: false }),
    );
    this.ring.visible = false;
    this.ring.renderOrder = 3;
    scene.add(this.ball, this.ring);
    this.reset();
  }

  private buildLines() {
    const paint = new MeshBasicMaterial({ color: COLORS.chalk, transparent: true, opacity: 0.9, depthWrite: false });
    const line = (w: number, d: number, x: number, z: number) => {
      const m = new Mesh(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), paint);
      m.position.set(x, 0.004, z);
      this.scene.add(m);
    };
    line(24, 0.09, 0, 0);
    line(9.6, 0.09, 0, 2.6);
    for (const x of [-4.755, 4.755]) line(0.09, 2.6, x, 1.3);
    const spot = new Mesh(new RingGeometry(0, 0.13, 28).rotateX(-Math.PI / 2), paint);
    spot.position.set(0, 0.005, SPOT);
    this.scene.add(spot);
  }

  private buildGoal() {
    const white = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });
    const bar = (from: Vector3, to: Vector3, r: number) => {
      const m = new Mesh(new CylinderGeometry(r, r, from.distanceTo(to), 16), white);
      m.position.copy(from).add(to).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize());
      m.castShadow = true;
      this.scene.add(m);
    };
    const edge = HALF + 0.07;
    const p = (x: number, y: number, z: number) => new Vector3(x, y, z);
    for (const s of [-1, 1]) {
      bar(p(s * edge, 0, 0), p(s * edge, TALL + 0.07, 0), 0.07);
      bar(p(s * edge, 0.03, 0), p(s * edge, 0.03, netZ(0)), 0.035);
    }
    bar(p(-edge - 0.07, TALL + 0.07, 0), p(edge + 0.07, TALL + 0.07, 0), 0.07);
    bar(p(-edge, 0.03, netZ(0)), p(edge, 0.03, netZ(0)), 0.035);

    const string = new LineBasicMaterial({ color: COLORS.chalk, transparent: true, opacity: 0.5 });
    const points = new Float32Array(COLS * ROWS * 3);
    const index: number[] = [];
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const k = j * COLS + i;
        const y = (j / (ROWS - 1)) * TALL;
        points.set([mix(-HALF, HALF, i / (COLS - 1)), y, netZ(y)], k * 3);
        if (i) index.push(k - 1, k);
        if (j) index.push(k - COLS, k);
      }
    }
    const back = new BufferGeometry();
    this.net = new BufferAttribute(points, 3);
    back.setAttribute('position', this.net);
    back.setIndex(index);
    const netting = new LineSegments(back, string);
    netting.frustumCulled = false;

    const rest: number[] = [];
    for (let i = 0; i < COLS; i++) {
      const x = mix(-HALF, HALF, i / (COLS - 1));
      rest.push(x, TALL, 0, x, TALL, netZ(TALL));
    }
    for (let n = 1; n < 4; n++) rest.push(-HALF, TALL, (netZ(TALL) * n) / 4, HALF, TALL, (netZ(TALL) * n) / 4);
    for (const x of [-HALF, HALF]) {
      for (let j = 0; j < ROWS; j++) {
        const y = (j / (ROWS - 1)) * TALL;
        rest.push(x, y, 0, x, y, netZ(y));
      }
      for (let n = 1; n < 8; n++) {
        const t = n / 8;
        rest.push(x, 0, netZ(0) * t, x, TALL, netZ(TALL) * t);
      }
    }
    const sides = new BufferGeometry();
    sides.setAttribute('position', new BufferAttribute(new Float32Array(rest), 3));
    this.scene.add(netting, new LineSegments(sides, string));
  }

  // ------------------------------------------------------------------- input

  private aim(clientX: number, clientY: number) {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.set(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.ray.intersectPlane(GOAL_LINE, this.v);
    if (!hit) return null;
    return {
      x: clamp(hit.x, -HALF + 0.3, HALF - 0.3),
      y: clamp(hit.y, BALL, TALL - 0.28),
      inside: Math.abs(hit.x) < HALF + 0.4 && hit.y < TALL + 0.4 && hit.y > -0.3,
    };
  }

  hover(at: { clientX: number; clientY: number } | null) {
    const spot = at && this.phase === 'ready' ? this.aim(at.clientX, at.clientY) : null;
    this.ring.visible = !!spot?.inside;
    if (spot) this.ring.position.set(spot.x, spot.y, 0.02);
    if (!this.frame) this.render();
  }

  shootAt(clientX: number, clientY: number) {
    const spot = this.aim(clientX, clientY);
    if (spot) this.shoot(spot.x, spot.y);
  }

  shoot(x = (Math.random() * 2 - 1) * (HALF - 0.4), y = mix(BALL, TALL - 0.4, Math.random())) {
    if (this.phase !== 'ready') return;
    this.target.set(x, y, 0);
    this.phase = 'run';
    this.clock = 0;
    this.judged = false;
    this.ring.visible = false;
  }

  // ------------------------------------------------------------------ motion

  private reset() {
    this.phase = 'ready';
    this.clock = 0;
    this.ball.position.set(0, BALL, SPOT);
    this.velocity.set(0, 0, 0);
    Object.assign(this.dive, { aim: 0, leanAim: 0 });
    this.onReady();
  }

  private kick() {
    const { target, velocity, ball, dive } = this;
    velocity.set(
      (target.x - ball.position.x) / FLIGHT,
      (target.y - ball.position.y) / FLIGHT + (GRAVITY / 2) * FLIGHT,
      -SPOT / FLIGHT,
    );
    // The keeper guesses right more often than not, but can't cover the corners.
    const reads = Math.random() < 0.6;
    const side = (Math.sign(target.x) || 1) * (reads ? 1 : -1);
    const reach = reads ? Math.min(Math.abs(target.x), 2.75) : 2.4;
    const low = 1 - clamp((target.y - 0.3) / 1.6);
    dive.leanAim = -side * (reach < 0.5 ? 0.12 : mix(0.6, 1.3, low));
    dive.aim = side * Math.max(0, reach - Math.sin(Math.abs(dive.leanAim)) * REACH * 0.75);
    this.phase = 'flight';
    this.clock = 0;
  }

  /** How far the ball is from the keeper's body, treated as a line from base to head. */
  private miss() {
    const { x, lean } = this.dive;
    const lift = Math.abs(Math.sin(lean)) * 0.5;
    const dx = -Math.sin(lean) * REACH;
    const dy = Math.cos(lean) * REACH;
    const p = this.ball.position;
    const t = clamp(((p.x - x) * dx + (p.y - lift) * dy) / (REACH * REACH));
    return { gap: Math.hypot(p.x - x - dx * t, p.y - lift - dy * t), side: p.x - x - dx * t };
  }

  private step(dt: number) {
    this.time += dt;
    this.clock += dt;
    this.stepNet(dt);

    const { dive, ball, velocity: vel } = this;
    const quick = 1 - Math.exp(-(this.phase === 'flight' ? 7.5 : 4.5) * dt);
    dive.x += (dive.aim - dive.x) * quick;
    dive.lean += (dive.leanAim - dive.lean) * quick;

    if (this.phase === 'run' && this.clock > RUN_UP) this.kick();
    if (this.phase === 'after' && this.clock > 1.7) this.reset();
    if (this.phase === 'ready' || this.phase === 'run') return;

    const p = ball.position;
    vel.y -= GRAVITY * dt;
    p.addScaledVector(vel, dt);
    ball.rotation.x -= (Math.abs(vel.z) + 1) * dt * 1.6;
    ball.rotation.z -= vel.x * dt * 1.6;

    if (!this.judged && p.z <= 0.1) {
      this.judged = true;
      const { gap, side } = this.miss();
      const saved = gap < BALL + 0.3;
      if (saved) vel.set(side * 7, 2.4, 5);
      this.phase = 'after';
      this.clock = 0;
      this.onResult(!saved);
    }
    if (p.z < 0) this.pushNet(dt);
    if (p.y < BALL && vel.y < 0) {
      p.y = BALL;
      vel.y = vel.y > -0.9 ? 0 : vel.y * -0.45;
      vel.x *= 0.9;
      vel.z *= 0.9;
    }
  }

  private stepNet(dt: number) {
    const { give: z, giveV: v } = this;
    for (let j = 1; j < ROWS - 1; j++) {
      for (let i = 1; i < COLS - 1; i++) {
        const k = j * COLS + i;
        const pull = (z[k - 1] + z[k + 1] + z[k - COLS] + z[k + COLS]) / 4 - z[k];
        v[k] = (v[k] + (pull * 900 - z[k] * 14) * dt) * (1 - 2.6 * dt);
      }
    }
    for (let k = 0; k < z.length; k++) z[k] = clamp(z[k] + v[k] * dt, -0.25, 1.4);
  }

  /** The ball stretches the net, and the net slows the ball. */
  private pushNet(dt: number) {
    const { velocity: vel, give, giveV } = this;
    const p = this.ball.position;
    p.x = clamp(p.x, -HALF + BALL, HALF - BALL);
    p.y = Math.min(p.y, TALL - BALL);
    const reach = BALL * 1.9;
    const deep = netZ(p.y) - p.z;
    let touching = false;
    for (let j = 1; j < ROWS - 1; j++) {
      for (let i = 1; i < COLS - 1; i++) {
        const k = j * COLS + i;
        const d2 = (this.net.getX(k) - p.x) ** 2 + (this.net.getY(k) - p.y) ** 2;
        if (d2 > reach * reach) continue;
        const surface = deep + Math.sqrt(reach * reach - d2) * 0.6;
        if (surface <= give[k]) continue;
        give[k] = surface;
        giveV[k] = Math.max(giveV[k], -vel.z);
        touching = true;
      }
    }
    if (!touching) return;
    vel.z += (Math.max(0, deep + 0.15) * 95 - vel.z * 5) * dt;
    vel.z = Math.min(1.2, vel.z);
    vel.x *= 1 - 10 * dt;
    vel.y *= 1 - 6 * dt;
  }

  private render() {
    const { keeper, striker, dive, clock, phase } = this;
    const sway = phase === 'ready' && !this.still ? Math.sin(this.time * 2.2) : 0;
    keeper.position.set(dive.x + sway * 0.16, Math.abs(Math.sin(dive.lean)) * 0.5, 0);
    keeper.rotation.z = dive.lean - sway * 0.04;

    // The striker hops to the ball, then settles back.
    const near =
      phase === 'ready'
        ? 0
        : phase === 'run'
          ? (clock / RUN_UP) ** 2
          : phase === 'flight'
            ? 1
            : 1 - clamp((clock - 0.7) / 0.8);
    const eased = phase === 'after' ? near * near * (3 - 2 * near) : near;
    striker.position.set(
      mix(STRIKER.x, -0.55, eased),
      phase === 'run' ? Math.sin(near * Math.PI) * 0.22 : 0,
      mix(STRIKER.z, SPOT + 0.55, eased),
    );
    striker.rotation.x = phase === 'run' ? -0.16 * near : 0;
    this.ball.scale.setScalar(phase === 'ready' && !this.still ? clamp(0.3 + clock * 4) : 1);

    for (let k = 0; k < this.give.length; k++) this.net.setZ(k, netZ(this.net.getY(k)) - this.give[k]);
    this.net.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }

  // --------------------------------------------------------------- lifecycle

  resize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.renderer.setSize(w, h, false);
    const { camera } = this;
    camera.aspect = w / h;
    camera.position.set(0, 3.7, 15);
    // Wide enough for both posts, whatever the shape of the canvas.
    camera.fov = (Math.atan(Math.max(4.35 / 15 / camera.aspect, 0.215)) * 360) / Math.PI;
    camera.lookAt(0, 0.2, 0);
    camera.updateProjectionMatrix();
    this.render();
  }

  start() {
    if (this.frame) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      let dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      if (this.still && this.phase === 'ready' && Math.abs(this.dive.lean) < 0.001) return;
      for (; dt > 0; dt -= 1 / 120) this.step(Math.min(dt, 1 / 120));
      this.render();
    };
    this.frame = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  dispose() {
    this.stop();
    this.scene.traverse((o) => {
      if (!(o instanceof Mesh || o instanceof Line)) return;
      o.geometry.dispose();
      const { material } = o as Mesh<BufferGeometry, MeshStandardMaterial>;
      material.map?.dispose();
      material.dispose();
    });
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
