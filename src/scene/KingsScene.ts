import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Euler,
  HemisphereLight,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FIRST } from './first';

const STEP = { x: 0.62, z: 0.74 };
const HEAD = 0.99;
const GRAVITY = 7;
const LOW = (50 * Math.PI) / 180;
const HIGH = (89.5 * Math.PI) / 180;
const TILT = 1.1;
const FIRST_THROW = 0.7;
const SKIN = ['#8d5a3b', '#e0ac83', '#5b3825', '#c98f63', '#f0c6a2'];
const INK = '#15171c';
/** Bluer than it looks on screen, because skin colours tint this mesh. */
const GOWN = '#0f1830';

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const inOutCubic = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

function paint(geometry: BufferGeometry, color: string) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const c = new Color(color);
  const n = g.getAttribute('position').count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
  g.setAttribute('color', new BufferAttribute(colors, 3));
  return g;
}

interface Graduate {
  x: number;
  z: number;
  delay: number;
  speed: number;
  turns: number;
  spin: number;
  driftX: number;
  driftZ: number;
  yaw: number;
  hop: number;
}

export class KingsScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(26, 1, 1, 80);
  private crowd: Graduate[] = [];
  private bases: InstancedMesh;
  private bodies: InstancedMesh;
  private arms: InstancedMesh;
  private caps: InstancedMesh;
  private frame = 0;
  private last = 0;
  private thrown = 99;
  private tilt: number;
  private wait = -1;
  private queued = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private still: boolean,
    /** Pixels at the bottom of the canvas that the text covers. */
    private covered: () => number,
  ) {
    this.tilt = still ? 1 : 0;
    const renderer = (this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true }));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    const { scene } = this;
    scene.add(new HemisphereLight('#ffffff', '#ffb9a8', 1.9));
    const sun = new DirectionalLight('#ffffff', 2.6);
    sun.position.set(-7, 14, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 8, bottom: -8, near: 1, far: 32 });
    sun.shadow.normalBias = 0.02;
    scene.add(sun);
    // The section's own red shows through, so the floor matches the logo exactly and has no edge.
    const floor = new Mesh(new PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.32 }));
    floor.receiveShadow = true;
    scene.add(floor);

    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const me = { x: 10.6 * STEP.x + 0.1, z: 4 * STEP.z };
    const add = (x: number, z: number) => {
      const far = Math.hypot(x - me.x, z - me.z);
      this.crowd.push({
        x,
        z,
        delay: far * 0.055 + (far ? 0.12 + rnd() * 0.12 : 0),
        speed: far ? 5.4 + rnd() * 1.6 : 7.4,
        turns: 1 + Math.floor(rnd() * 2),
        spin: rnd() * Math.PI,
        driftX: (rnd() - 0.5) * 0.9,
        driftZ: (rnd() - 0.5) * 0.7,
        yaw: (rnd() - 0.5) * 0.22,
        hop: rnd(),
      });
    };
    add(me.x, me.z);
    FIRST.forEach((row, r) =>
      [...row].forEach((c, i) => c === '#' && add((i - 9.5) * STEP.x - 0.35, (r - 4) * STEP.z)),
    );

    const plastic = new MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
    const dome = [
      [0, 0],
      [0.2, 0],
      [0.27, 0.035],
      [0.27, 0.075],
      [0.2, 0.12],
      [0, 0.14],
    ].map(([x, y]) => new Vector2(x, y));
    // Tinted per person by the base colour. The stole is drawn here too, so it stays the same colour as the base.
    const stole = (s: number) =>
      paint(
        new BoxGeometry(0.05, 0.36, 0.014)
          .rotateZ(s * 0.1)
          .rotateX(-0.16)
          .translate(s * 0.062, 0.56, 0.168),
        '#ffffff',
      );
    const base = mergeGeometries([paint(new LatheGeometry(dome, 24), '#ffffff'), stole(-1), stole(1)])!;
    // Tinted per person by skin. The gown is so dark that the tint does not show.
    const body = mergeGeometries([
      paint(new CylinderGeometry(0.115, 0.215, 0.62, 14).translate(0, 0.44, 0), GOWN),
      paint(new SphereGeometry(0.125, 14, 10).scale(1, 0.5, 0.8).translate(0, 0.745, 0), GOWN),
      paint(new SphereGeometry(0.115, 14, 12).scale(0.94, 1.06, 0.96).translate(0, 0.9, 0), '#ffffff'),
    ])!;
    const arm = (s: number) => [
      paint(
        new CylinderGeometry(0.075, 0.045, 0.26, 8)
          .translate(0, -0.13, 0)
          .rotateZ(s * 0.22)
          .translate(s * 0.13, 0, 0),
        GOWN,
      ),
      paint(
        new CapsuleGeometry(0.034, 0.05, 3, 8)
          .translate(0, -0.3, 0)
          .rotateZ(s * 0.22)
          .translate(s * 0.13, 0, 0),
        '#ffffff',
      ),
    ];
    const arms = mergeGeometries([...arm(-1), ...arm(1)])!;
    const cap = mergeGeometries([
      paint(new CylinderGeometry(0.112, 0.118, 0.09, 14).translate(0, -0.03, 0), INK),
      paint(new BoxGeometry(0.42, 0.024, 0.42).rotateY(Math.PI / 4).translate(0, 0.025, 0), INK),
      paint(new CylinderGeometry(0.024, 0.024, 0.022, 8).translate(0, 0.045, 0), '#ffc629'),
      paint(new BoxGeometry(0.21, 0.014, 0.022).translate(0.105, 0.043, 0.0), '#ffc629'),
      paint(new CylinderGeometry(0.014, 0.03, 0.13, 6).translate(0.22, -0.03, 0.0), '#ffc629'),
    ])!;
    const n = this.crowd.length;
    const make = (g: BufferGeometry) => {
      const m = new InstancedMesh(g, plastic, n);
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      scene.add(m);
      return m;
    };
    this.bases = make(base);
    this.bodies = make(body);
    this.arms = make(arms);
    this.caps = make(cap);
    const c = new Color();
    for (let i = 0; i < n; i++) {
      this.bases.setColorAt(i, c.set(i ? '#ffffff' : '#1043c0'));
      const skin = c.set(i ? SKIN[(i * 7 + 2) % SKIN.length] : SKIN[0]);
      this.bodies.setColorAt(i, skin);
      this.arms.setColorAt(i, skin);
    }
    this.resize();
  }

  /** Plays the arrival once: the camera drops from overhead, then the caps go up. */
  arrive() {
    if (this.still || this.wait >= 0) return;
    this.wait = 0;
    this.queued = true;
  }

  throwCaps() {
    if (this.thrown < 3.4) return;
    this.thrown = 0;
    this.queued = false;
  }

  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly p = new Vector3();
  private readonly one = new Vector3(1, 1, 1);

  private pose() {
    const { m, q, e, p, one } = this;
    this.crowd.forEach((g, i) => {
      const t = this.thrown - g.delay;
      const air = (2 * g.speed) / GRAVITY;
      const up = smooth(clamp((t + 0.16) / 0.16)) * (1 - smooth(clamp((t - air - 0.05) / 0.35)));
      const cheering = t > 0 && t < air;
      const hop = cheering ? Math.abs(Math.sin(t * 7.5 + g.hop)) * 0.13 * (1 - t / air) : 0;
      const dip = t > -0.16 && t <= 0 ? Math.sin(((t + 0.16) / 0.16) * Math.PI) * 0.05 : 0;
      const nod = t > air && t < air + 0.25 ? Math.sin(((t - air) / 0.25) * Math.PI) * 0.05 : 0;
      const y = hop - dip - nod;
      q.setFromEuler(e.set(0, g.yaw, 0));
      this.bases.setMatrixAt(i, m.compose(p.set(g.x, hop, g.z), q, one));
      this.bodies.setMatrixAt(i, m.compose(p.set(g.x, y, g.z), q, one));
      q.setFromEuler(e.set(-2.75 * up, g.yaw, 0, 'YXZ'));
      this.arms.setMatrixAt(i, m.compose(p.set(g.x, y + 0.72, g.z), q, one));
      const f = clamp(t / air);
      const flying = f > 0 && f < 1;
      const h = flying ? g.speed * t - (GRAVITY / 2) * t * t : 0;
      const spin = g.turns * Math.PI * 2 * f;
      // Whole turns about one flat axis, so every cap comes down the right way up.
      q.setFromAxisAngle(this.axis.set(Math.cos(g.spin), 0, Math.sin(g.spin)), spin).multiply(
        this.flat.setFromEuler(e.set(0, g.yaw, 0)),
      );
      const d = Math.sin(f * Math.PI);
      this.caps.setMatrixAt(
        i,
        m.compose(p.set(g.x + g.driftX * d, HEAD + (flying ? Math.max(h, 0) : y), g.z + g.driftZ * d), q, one),
      );
    });
    for (const mesh of [this.bases, this.bodies, this.arms, this.caps]) mesh.instanceMatrix.needsUpdate = true;
  }
  private readonly flat = new Quaternion();
  private readonly axis = new Vector3();

  private aim() {
    const { camera } = this;
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight;
    const room = h - this.covered();
    const a = HIGH + (LOW - HIGH) * inOutCubic(this.tilt);
    // Big enough to fill the free part of the canvas, whichever way that is tight.
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const wide = 8.2 / (half * (w / h));
    const tall = (4.4 * h) / (half * room);
    const far = Math.max(wide, tall);
    camera.position.set(0.2, Math.sin(a) * far, Math.cos(a) * far);
    camera.up.set(0, Math.cos(a), -Math.sin(a)).normalize();
    camera.lookAt(0.2, 0, 0);
    camera.setViewOffset(w, h, 0, (h - room) / 2 - h * 0.012, w, h);
  }

  render() {
    this.pose();
    this.aim();
    this.renderer.render(this.scene, this.camera);
  }

  step(dt: number) {
    this.thrown += dt;
    if (this.wait < 0) return;
    this.wait += dt;
    this.tilt = clamp(this.wait / TILT);
    if (this.queued && this.wait > FIRST_THROW) this.throwCaps();
  }

  resize() {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.render();
  }

  start() {
    if (this.frame) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      // Nothing moves between throws, so nothing is drawn.
      if (this.thrown > 5 && (this.wait < 0 || this.tilt === 1)) {
        this.thrown = 99;
        return;
      }
      this.step(dt);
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
      if (o instanceof Mesh) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    this.renderer.dispose();
  }
}
