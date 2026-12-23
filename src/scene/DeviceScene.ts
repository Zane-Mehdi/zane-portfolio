import {
  DirectionalLight,
  Euler,
  Group,
  HalfFloatType,
  HemisphereLight,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Quaternion,
  Scene,
  SphereGeometry,
  Vector2,
  Vector3,
  type WebGLRenderer,
  type Material,
  WebGLRenderTarget,
  type ShapeGeometry,
  type Texture,
} from 'three';
import { CricketView } from './CricketView';
import { createSquad, type Kits } from './kit';
import { MatchView } from './MatchView';
import { DRIVERS, RaceView } from './RaceView';
import { createRenderer, isPhone, pause, prepare, roomLight } from './renderer';
import { BROWSER, drawBrowser, drawCricket, drawMatch, drawPlain, drawRace, ScreenTexture } from './screens';
import { clamp, mix, panel, slab, smooth } from './shapes';
import { StadiumView } from './StadiumView';
import { createTable } from './table';
import { markingsTexture } from './textures';

const FOV = 30;
const DISTANCE = 15;
const PHONE = { w: 2.76, h: 5.96, face: 0.171 };
const LAPTOP = { w: 6.06, h: 3.86, face: 0.068 };

interface Pose {
  position: Vector3;
  turn: Quaternion;
  scale: number;
  /** How far the laptop's lid leans back. */
  lid: number;
}
const pose = (at: [number, number, number], turn: [number, number, number], scale: number, lid = 0): Pose => ({
  position: new Vector3(...at),
  turn: new Quaternion().setFromEuler(new Euler(...turn)),
  scale,
  lid,
});

/**
 * Where each device sits in each chapter: Tottenham, Premier League, Formula E,
 * The Hundred, Barcelona. Apps get the phone, websites get the laptop.
 */
const PHONE_POSES = [
  pose([0, -0.4, 0], [-0.92, 0, -0.55], 1.14),
  pose([-1.5, -0.95, 1], [-0.98, 0, 0.42], 0.9),
  pose([-4.5, -9, 3], [-0.98, 0, 0.9], 0.94),
  pose([3.5, -9, 1], [-0.92, 0, -0.9], 0.94),
  pose([1.5, -0.95, 1], [-0.92, 0, -0.5], 0.9),
];
const LAPTOP_POSES = [
  pose([1.6, -10, -3], [0.2, -0.24, 0], 1, 0.14),
  pose([0.95, -0.4, -3], [0.2, -0.2, 0], 1, 0.14),
  pose([0.15, -1, 0], [0.5, 0.3, 0], 0.9, 1.2),
  pose([0, -1, 0], [0.5, -0.3, 0], 0.9, 1.2),
  pose([-0.75, -0.4, -3], [0.2, 0.2, 0], 1, 0.14),
];
const LAST = PHONE_POSES.length - 1;

/**
 * On narrow screens the text sits above and below, so nothing may come from
 * there. The phone uses the sides, and the laptop comes out from behind it.
 */
const NARROW_PHONE_POSES = [...PHONE_POSES];
NARROW_PHONE_POSES[2] = pose([-9, 0.6, 1], [-0.98, 0, 0.9], 0.94);
NARROW_PHONE_POSES[3] = pose([9, 0.6, 1], [-0.92, 0, -0.9], 0.94);
const NARROW_LAPTOP_POSES = [...LAPTOP_POSES];
NARROW_LAPTOP_POSES[0] = pose([-1.3, -0.8, -2], [0.2, -0.24, 0], 0.05, 0.14);

/** On narrow screens: how tall the devices are together, and where their middle is. */
const TALL = 6.8;
const MIDDLE = 0.2;

/** Which device carries each chapter's world, and which only plays along. */
type Device = 'phone' | 'laptop';
const CAST: { lead: Device; support?: Device }[] = [
  { lead: 'phone' },
  { lead: 'phone', support: 'laptop' },
  { lead: 'laptop' },
  { lead: 'laptop' },
  { lead: 'phone', support: 'laptop' },
];
const has = (chapter: number, device: Device) => CAST[chapter].lead === device || CAST[chapter].support === device;

/** Where the ball touches down on each screen: across, then up. */
const LANDING: [number, number][] = [
  [0, -0.12],
  [0, -0.62],
  [2.2, -0.2],
  [-0.68, -0.38],
  [0, -0.12],
];

/** How many units of width each chapter needs in view. */
const SPANS = [6.9, 7.9, 7.8, 7.8, 7.9];

/** Lays a flat, y-up world onto a screen, with x running along its long side. */
const basis = (x: Vector3, y: Vector3, z: Vector3) =>
  new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
const ON_PHONE = basis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0));
const ON_LAPTOP = basis(new Vector3(1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, -1, 0));

const LEAGUE: Kits = {
  home: { shirt: '#ffffff', shorts: '#37003c', socks: '#ffffff', base: '#37003c', rim: '#ffffff' },
  away: { shirt: '#e90052', shorts: '#ffffff', socks: '#e90052', base: '#e90052', rim: '#ffffff' },
};
const BARCELONA: Kits = {
  home: { shirt: '#a50044', shorts: '#154284', socks: '#154284', base: '#a50044', rim: '#fdc52c' },
  away: { shirt: '#fdc52c', shorts: '#0c1f17', socks: '#fdc52c', base: '#fdc52c', rim: '#0c1f17' },
};

/** How far through a stretch of the transition we are, from 0 to 1. */
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const inCubic = (t: number) => t ** 3;
const outCubic = (t: number) => 1 - (1 - t) ** 3;
const inOutCubic = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

type World = Group & { setGrow(grow: number): void; update(dt: number): void };

/** A miniature world standing on a screen, along with the picture beneath it. */
interface Act {
  chapter: number;
  world: World;
  glass: Mesh<ShapeGeometry, MeshLambertMaterial>;
  masked: { value: number };
}

/** A match filmed for the screen of a device in the background. */
interface Film {
  chapter: number;
  scene: Scene;
  camera: PerspectiveCamera;
  target: WebGLRenderTarget;
  parts: Mesh<ShapeGeometry, MeshBasicMaterial>[];
  masked: { value: number };
  update: (dt: number) => void;
}

/** What the page needs to keep in step with the scene. */
export interface Move {
  from: number;
  to: number;
  /** 0 to 1 through the transition. */
  t: number;
  /** The circle of new colour, in CSS pixels. */
  x: number;
  y: number;
  r: number;
}

/**
 * A phone and a laptop that hand over to each other. Moving between chapters is
 * one flick: a ball leaves the old world, lands on the next screen, and the new
 * client's colour spreads from that spot. Scroll starts it, a clock plays it.
 */
export class DeviceScene {
  /** Fires when a transition starts, and again with `to` equal to `from` when it ends. */
  onChange: (from: number, to: number) => void = () => {};
  /** Fires on every frame of a transition. */
  onMove: (move: Move) => void = () => {};
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(FOV, 1, 1, 60);
  private phone = new Group();
  private laptop = new Group();
  private lid = new Group();
  private acts: Act[] = [];
  private films: Film[] = [];
  private from = 0;
  private to = 0;
  private t = 0;
  private rate = 1;
  private next?: number;
  private wind = 0;
  private wound = 0;
  private flick!: Mesh;
  private launch = new Vector3();
  private circle = { x: 0, y: 0, r: 0 };
  private readonly eye = { value: new Vector2() };
  private readonly reach = { value: 0 };
  private readonly v = new Vector3();
  private time = 0;
  private last = 0;
  private frame = 0;
  private tick = 0;
  private width = 1;
  private height = 1;
  private narrow = false;
  private clear = { top: 0, bottom: 0 };
  private disposed = false;
  private pointer = { x: 0, y: 0 };
  private look = { x: 0, y: 0 };
  private readonly q = new Quaternion();
  private readonly zAxis = new Vector3(0, 0, 1);
  private readonly xAxis = new Vector3(1, 0, 0);
  private readonly yAxis = new Vector3(0, 1, 0);

  private constructor(
    private canvas: HTMLCanvasElement,
    private still: boolean,
  ) {
    this.renderer = createRenderer(canvas);
    window.addEventListener('pointermove', this.onPointer, { passive: true });
  }

  static async create(canvas: HTMLCanvasElement, still: boolean) {
    await Promise.all([
      document.fonts.load("700 40px 'Archivo Variable'"),
      document.fonts.load("800 expanded 40px 'Archivo Variable'"),
    ]);
    const scene = new DeviceScene(canvas, still);
    await scene.build();
    await scene.warm();
    scene.resize();
    return scene;
  }

  // ---------------------------------------------------------------- building

  /** Built in steps, because this happens while people are already scrolling. */
  private async build() {
    const { scene, renderer, phone, laptop } = this;
    const anisotropy = renderer.capabilities.getMaxAnisotropy();
    const environment = await roomLight(renderer);
    scene.environment = environment;
    scene.environmentIntensity = 0.5;
    scene.add(new HemisphereLight('#ffffff', '#9aa3b8', 1.5));

    const sun = new DirectionalLight('#ffffff', 2.3);
    sun.position.set(-5, 8, 11);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
    sun.shadow.normalBias = 0.015;
    scene.add(sun);

    phone.add(this.body(3, 6.2, 0.32, 0.46));
    this.buildLaptop();
    scene.add(phone, laptop);

    await pause();

    const markings = markingsTexture(anisotropy, 110);
    await pause();
    await this.buildPhoneActs(anisotropy, markings);
    await this.buildLaptopActs(anisotropy);
    this.flick = new Mesh(
      new SphereGeometry(0.17, 32, 20),
      new MeshStandardMaterial({ color: '#ffc629', roughness: 0.3, emissive: '#ffc629', emissiveIntensity: 0.2 }),
    );
    this.flick.castShadow = true;
    scene.add(this.flick);
    for (const [chapter, kits] of [
      [1, LEAGUE],
      [LAST, BARCELONA],
    ] as const) {
      const film = this.filmMatch(chapter, kits, anisotropy, markings);
      film.scene.environment = environment;
      film.scene.environmentIntensity = 0.5;
      this.films.push(film);
      await pause();
    }
  }

  /**
   * Draws every world and screen once, before anyone sees them. Otherwise the
   * graphics card would stop to prepare each one in the middle of its entrance.
   */
  private async warm() {
    this.renderer.setSize(64, 64, false);
    for (const [device, poses] of [
      [this.phone, PHONE_POSES],
      [this.laptop, LAPTOP_POSES],
    ] as const) {
      device.position.copy(poses[1].position);
      device.quaternion.copy(poses[1].turn);
    }
    this.camera.position.set(0, 0, 30);
    for (const film of this.films) {
      await prepare(this.renderer, film.scene, film.camera, film.target);
      film.update(0);
      this.shoot(film);
      await pause();
    }
    await prepare(this.renderer, this.scene, this.camera);
    for (const { world, glass } of this.acts) {
      for (const act of this.acts) act.world.visible = act.glass.visible = false;
      world.visible = glass.visible = true;
      world.setGrow(1);
      world.update(0);
      this.renderer.render(this.scene, this.camera);
      await pause();
    }
  }

  /** Puts the next frame of a film on its screen. */
  private shoot(film: Film) {
    this.renderer.setRenderTarget(film.target);
    this.renderer.render(film.scene, film.camera);
    this.renderer.setRenderTarget(null);
  }

  private body(w: number, h: number, depth: number, r: number) {
    const body = new Mesh(slab(w, h, depth, r), [
      new MeshStandardMaterial({ color: '#0b1020', roughness: 0.25, metalness: 0.2 }),
      new MeshStandardMaterial({ color: '#c3cede', roughness: 0.28, metalness: 0.85 }),
    ]);
    body.castShadow = true;
    return body;
  }

  /** The hinge is at the origin, so the lid can open and close. */
  private buildLaptop() {
    const screen = this.body(6.3, 4.1, 0.12, 0.2);
    screen.position.y = 2.05;
    this.lid.add(screen);
    const metal = new MeshStandardMaterial({ color: '#c3cede', roughness: 0.32, metalness: 0.7 });
    const base = new Mesh(slab(6.3, 2.9, 0.16, 0.2), metal);
    base.rotation.x = -Math.PI / 2;
    base.position.set(0, -0.06, 1.45);
    base.castShadow = base.receiveShadow = true;
    const keys = new Mesh(panel(5.6, 1.3, 0.08), new MeshStandardMaterial({ color: '#1a2338', roughness: 0.6 }));
    keys.rotation.x = -Math.PI / 2;
    keys.position.set(0, 0.026, 0.95);
    keys.receiveShadow = true;
    const pad = new Mesh(
      panel(1.9, 0.92, 0.08),
      new MeshStandardMaterial({ color: '#aab6c8', roughness: 0.4, metalness: 0.5 }),
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(0, 0.026, 2.18);
    pad.receiveShadow = true;
    this.laptop.add(this.lid, base, keys, pad);
  }

  /** Lets a screen appear only inside the circle, in step with the page behind it. */
  private mask(material: Material, masked: { value: number }) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { eye: this.eye, reach: this.reach, masked });
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec2 eye;\nuniform float reach, masked;')
        .replace(
          '#include <clipping_planes_fragment>',
          '#include <clipping_planes_fragment>\nif (masked > 0.5 && distance(gl_FragCoord.xy, eye) > reach) discard;',
        );
    };
  }

  /** Puts a world on a device. `x` and `y` place it on the glass. */
  private stage(
    chapter: number,
    device: 'phone' | 'laptop',
    world: World,
    map: ScreenTexture,
    scale: number,
    x: number,
    y: number,
  ) {
    const { w, h, face } = device === 'phone' ? PHONE : LAPTOP;
    const glass = new Mesh(
      panel(w, h, device === 'phone' ? 0.36 : 0.1),
      new MeshLambertMaterial({ map, color: '#cdd3dc', transparent: true, depthWrite: false }),
    );
    const masked = { value: 0 };
    this.mask(glass.material, masked);
    glass.receiveShadow = true;
    const group = new Group();
    group.position.set(0, device === 'phone' ? 0 : 2.05, face);
    world.quaternion.copy(device === 'phone' ? ON_PHONE : ON_LAPTOP);
    world.position.set(x, y, 0.006);
    world.scale.setScalar(scale);
    group.add(glass, world);
    (device === 'phone' ? this.phone : this.lid).add(group);
    this.acts.push({ chapter, world, glass, masked });
  }

  private async buildPhoneActs(anisotropy: number, markings: Texture) {
    const screen = (paint: ConstructorParameters<typeof ScreenTexture>[3]) =>
      new ScreenTexture(828, 1788, anisotropy, paint);

    const spurs = new StadiumView(markings, {
      tiers: ['#8390ba', '#3a4a85', '#132257'],
      roof: '#ffffff',
      pin: '#ffc629',
    });
    this.stage(0, 'phone', spurs, screen(drawPlain('#e6e6f0', '#132257')), 1, 0, -0.12);
    await pause();

    const score = { home: 1, away: 1 };
    const matchTexture = screen(drawMatch(score));
    const match = new MatchView(markings, 1.45, createSquad(LEAGUE));
    match.onGoal = () => {
      Object.assign(score, { home: 1 + match.match.score.home, away: 1 + match.match.score.away });
      matchTexture.redraw();
    };
    this.stage(1, 'phone', match, matchTexture, 0.248, 0, -0.62);
    await pause();

    const barcelona = new StadiumView(markings, {
      tiers: ['#a50044', '#2a63b8', '#a50044'],
      pin: '#fdc52c',
    });
    this.stage(LAST, 'phone', barcelona, screen(drawPlain('#181733', '#ffffff')), 1, 0, -0.12);
    await pause();
  }

  private async buildLaptopActs(anisotropy: number) {
    const screen = (paint: ConstructorParameters<typeof ScreenTexture>[3]) =>
      new ScreenTexture(1600, 1019, anisotropy, paint);

    const race = new RaceView({ kerb: '#00c8ff', city: ['#ffffff', '#dfe1ff', '#b7bbff', '#8f95ff'] });
    const raceTexture = screen(
      drawRace(
        () => race.lap,
        () => race.order.map((i) => DRIVERS[i]),
      ),
    );
    race.onOrder = () => raceTexture.redraw();
    this.stage(2, 'laptop', race, raceTexture, 1.12, 0.63, -0.24);
    await pause();

    const cricket = new CricketView('#ff0082', '#ffffff');
    const cricketTexture = screen(drawCricket(() => cricket));
    cricket.onBall = () => cricketTexture.redraw();
    this.stage(3, 'laptop', cricket, cricketTexture, 1.12, 0.45, -0.38);
    await pause();
  }

  private filmMatch(chapter: number, kits: Kits, anisotropy: number, markings: Texture): Film {
    const scene = new Scene();
    scene.add(new HemisphereLight('#ffffff', '#8fa3c8', 1.5));
    const sun = new DirectionalLight('#ffffff', 2.2);
    sun.position.set(-8, 14, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 0.1, far: 48 });
    sun.shadow.normalBias = 0.02;
    const view = new MatchView(markings, 1.3, createSquad(kits, 0.4));
    scene.add(sun, createTable(anisotropy), view);

    const height = LAPTOP.h * (1 - BROWSER);
    const camera = new PerspectiveCamera(30, LAPTOP.w / height, 0.1, 80);
    const wide = isPhone() ? 800 : 1280;
    const target = new WebGLRenderTarget(wide, Math.round((wide * height) / LAPTOP.w), {
      type: HalfFloatType,
      samples: 4,
    });
    const chrome = new Mesh(
      panel(LAPTOP.w, LAPTOP.h, 0.1),
      new MeshBasicMaterial({
        map: new ScreenTexture(1600, 1019, anisotropy, drawBrowser),
        transparent: true,
        depthWrite: false,
      }),
    );
    const picture = new Mesh(
      panel(LAPTOP.w, height, 0.02),
      new MeshBasicMaterial({ map: target.texture, transparent: true, depthWrite: false }),
    );
    chrome.position.set(0, 2.05, LAPTOP.face);
    picture.position.set(0, 2.05 - (LAPTOP.h * BROWSER) / 2, LAPTOP.face + 0.004);
    const masked = { value: 0 };
    for (const part of [chrome, picture]) this.mask(part.material, masked);
    this.lid.add(chrome, picture);

    const look = new Vector3();
    const wanted = new Vector3();
    return {
      chapter,
      scene,
      camera,
      target,
      parts: [chrome, picture],
      masked,
      update: (dt) => {
        view.update(dt);
        const { ball } = view.match;
        wanted.set(clamp(ball.x * 0.75, -4.5, 4.5), 0, ball.z * 0.35);
        look.lerp(wanted, dt ? 1 - Math.exp(-2.2 * dt) : 1);
        camera.position.set(look.x * 0.85, 6.2, look.z + 11.5);
        camera.lookAt(look.x, 0.3, look.z);
      },
    };
  }

  // ---------------------------------------------------------------- controls

  resize() {
    const { clientWidth, clientHeight } = this.canvas;
    if (clientWidth === this.width && clientHeight === this.height) return;
    this.width = clientWidth || 1;
    this.height = clientHeight || 1;
    this.narrow = this.width < 900 && this.width < this.height;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.narrow ? 2 : 1.75));
    this.renderer.setSize(this.width, this.height, false);
    this.draw(0);
  }

  /** Says how many pixels of text there are above and below, for narrow screens. */
  setClear(top: number, bottom: number) {
    if (top === this.clear.top && bottom === this.clear.bottom) return;
    this.clear = { top, bottom };
    if (this.narrow) this.draw(0);
  }

  /** Moves to a chapter. Without a running clock it goes straight there. */
  goTo(chapter: number) {
    this.wind = 0;
    if (!this.frame) {
      this.settle(chapter);
      return this.draw(0);
    }
    if (this.from === this.to) {
      if (chapter !== this.from) this.begin(chapter);
    } else if (chapter === this.to) {
      this.next = undefined;
      this.rate = 1;
    } else if (chapter === this.from) {
      // Changed their mind part way: play it back.
      this.next = undefined;
      this.rate = -1.5;
    } else {
      this.next = chapter;
      this.rate = 2.5;
    }
  }

  /** 0 to 1: how far the device leans back before it lets go. */
  setWind(amount: number) {
    if (this.from === this.to) this.wind = amount;
  }

  private begin(chapter: number) {
    this.to = chapter;
    this.t = 0;
    this.rate = 1;
    this.next = undefined;
    this.launch.copy(this.flick.position);
    this.onChange(this.from, this.to);
  }

  private settle(chapter: number) {
    this.from = this.to = chapter;
    this.t = 0;
    this.wound = 0;
    const { next } = this;
    this.next = undefined;
    this.onChange(chapter, chapter);
    if (next !== undefined && next !== chapter && this.frame) this.begin(next);
  }

  start() {
    if (this.frame || this.disposed || this.still) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.draw(dt);
    };
    this.frame = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  dispose() {
    this.disposed = true;
    this.stop();
    window.removeEventListener('pointermove', this.onPointer);
    for (const s of [this.scene, ...this.films.map((f) => f.scene)]) {
      s.traverse((o) => {
        if (!(o instanceof Mesh || o instanceof LineSegments)) return;
        o.geometry.dispose();
        for (const m of [o.material].flat()) {
          m.map?.dispose();
          m.dispose();
        }
      });
    }
    this.scene.environment?.dispose();
    for (const film of this.films) film.target.dispose();
    this.renderer.dispose();
  }

  private onPointer = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    this.pointer.x = (e.clientX / innerWidth) * 2 - 1;
    this.pointer.y = (e.clientY / innerHeight) * 2 - 1;
  };

  // ------------------------------------------------------------------- frame

  private draw(dt: number) {
    if (this.disposed) return;
    this.time += dt;
    if (this.from !== this.to) {
      this.t += (dt * this.rate) / (this.narrow ? 1 : 1.2);
      if (this.t >= 1) this.settle(this.to);
      else if (this.t < 0) this.settle(this.from);
    }
    const { from, to, t } = this;
    const moving = from !== to;
    this.wound += (this.wind - this.wound) * (1 - Math.exp(-10 * dt));

    this.placeCamera(dt, mix(SPANS[from], SPANS[to], inOutCubic(span(t, 0.05, 0.48))));
    this.placeDevice('phone', this.phone, this.narrow ? NARROW_PHONE_POSES : PHONE_POSES);
    this.placeDevice('laptop', this.laptop, this.narrow ? NARROW_LAPTOP_POSES : LAPTOP_POSES);
    const a = LAPTOP_POSES[from].lid;
    this.lid.rotation.x = -mix(a, LAPTOP_POSES[to].lid, inOutCubic(span(t, 0.05, 0.48)));
    // On its own the phone leans off centre, which narrow screens have no room for.
    if (this.narrow) {
      const alone = mix(from === 0 ? 1 : 0, to === 0 ? 1 : 0, inOutCubic(span(t, 0.05, 0.48)));
      this.phone.position.x += 0.3 * alone;
    }
    this.placeBall();

    for (const act of this.acts) {
      const { chapter, world, glass } = act;
      const old = chapter === from;
      const fresh = moving && chapter === to;
      glass.visible = old || fresh;
      world.visible = false;
      if (!glass.visible) continue;
      const { lead } = CAST[chapter];
      act.masked.value = fresh && has(from, lead) ? 1 : 0;
      glass.renderOrder = fresh ? 3 : 1;
      // A device on its way out keeps its world. One that stays folds it away first.
      const leaving = moving && !has(to, lead);
      const grow = fresh ? span(t, 0.56, 0.98) : moving && !leaving ? 1 - inCubic(span(t, 0.05, 0.42)) : 1;
      world.visible = grow > 0.001;
      if (!world.visible) continue;
      world.setGrow(grow);
      // Cars leave the line at a sprint.
      world.update(chapter === 2 && fresh && t > 0.52 ? dt * 3 : dt);
    }
    for (const film of this.films) {
      const fresh = moving && film.chapter === to;
      const on = film.chapter === from || fresh;
      film.masked.value = fresh && has(from, 'laptop') ? 1 : 0;
      film.parts.forEach((part, i) => {
        part.visible = on;
        part.renderOrder = (fresh ? 3 : 1) + i;
      });
      if (!on) continue;
      film.update(dt);
      this.tick++;
      // On a phone the film is tiny, so half the frames are enough.
      if (!this.narrow || !dt || this.tick % 2) this.shoot(film);
    }
    this.renderer.render(this.scene, this.camera);
    if (moving) this.onMove({ from, to, t, ...this.circle });
  }

  private placeDevice(name: Device, device: Group, poses: Pose[]) {
    const { from, to, t } = this;
    const was = has(from, name);
    const will = has(to, name);
    device.visible = was || will;
    if (!device.visible) return;
    // When one device leaves, the other waits for it to clear.
    const crowded = has(from, 'phone') && !has(to, 'phone');
    const k =
      was && will
        ? inOutCubic(span(t, crowded ? 0.16 : 0.05, 0.5))
        : was
          ? inOutCubic(span(t, 0, 0.42))
          : CAST[to].lead === name
            ? outCubic(span(t, 0.05, 0.48))
            : outCubic(span(t, 0.55, 0.95));
    // One that has yet to set off would be left behind when the other moves.
    if (this.narrow && !was && k === 0) device.visible = false;
    const a = poses[from];
    const b = poses[to];
    device.position.lerpVectors(a.position, b.position, k);
    device.scale.setScalar(mix(a.scale, b.scale, k));
    device.quaternion.slerpQuaternions(a.turn, b.turn, k);
    // Changing places takes the device through a small arc towards the viewer.
    if (was && will) device.position.z += Math.sin(k * Math.PI) * 0.8;

    const sway = Math.sin(this.time * 0.5) * 0.06 + this.look.x * 0.12;
    if (name === 'phone') {
      device.quaternion.multiply(this.q.setFromAxisAngle(this.zAxis, sway));
      device.position.y += Math.sin(this.time * 0.9) * 0.05;
    } else device.quaternion.multiply(this.q.setFromAxisAngle(this.yAxis, sway * 0.7));

    // Leaning back before the flick, then giving a little as the ball lands.
    const lands = t >= 0.5 && CAST[to].lead === name && from !== to ? span(t, 0.5, 0.8) : 0;
    const give = Math.sin(lands * Math.PI * 2.5) * (1 - lands) ** 2;
    const lean = CAST[from].lead === name ? this.wound * 0.1 * (1 - span(t, 0, 0.2)) : 0;
    device.position.y -= give * 0.16;
    device.quaternion.premultiply(this.q.setFromAxisAngle(this.xAxis, -lean - give * 0.09));
    device.updateMatrixWorld();
  }

  /** The point on a chapter's screen where the ball lands and takes off. */
  private touch(chapter: number, height: number, target: Vector3) {
    const [x, y] = LANDING[chapter];
    const phone = CAST[chapter].lead === 'phone';
    target.set(x, y + (phone ? 0 : 2.05), (phone ? PHONE.face : LAPTOP.face) + height);
    return (phone ? this.phone : this.lid).localToWorld(target);
  }

  private placeBall() {
    const { from, to, t, flick, wound } = this;
    if (from === to) {
      // It surfaces as the scroll winds up.
      this.touch(from, 0.2 + wound * 0.75, flick.position);
      flick.scale.setScalar(Math.max(0.001, smooth(clamp(wound * 1.6))));
      flick.visible = wound > 0.01;
      return;
    }
    const k = span(t, 0.05, 0.5);
    this.touch(to, 0.17, this.v);
    const arc = 4 * k * (1 - k);
    flick.position.lerpVectors(this.launch, this.v, k);
    flick.position.y += arc * 2.4;
    flick.position.z += arc * 1.6;
    flick.scale.setScalar(Math.max(0.001, smooth(span(t, 0, 0.08)) * (1 - span(t, 0.5, 0.58))));
    flick.visible = t < 0.58;

    this.v.project(this.camera);
    const x = (this.v.x * 0.5 + 0.5) * this.width;
    const y = (0.5 - this.v.y * 0.5) * this.height;
    const far = Math.hypot(Math.max(x, this.width - x), Math.max(y, this.height - y)) + 24;
    const r = inOutCubic(span(t, 0.48, 0.9)) * far;
    this.circle = { x, y, r };
    const ratio = this.renderer.getPixelRatio();
    this.eye.value.set(x * ratio, (this.height - y) * ratio);
    this.reach.value = r * ratio;
  }

  private placeCamera(dt: number, units: number) {
    const { camera, width: w, height: h, narrow } = this;
    const k = 1 - Math.exp(-3 * dt);
    this.look.x += (this.pointer.x - this.look.x) * k;
    this.look.y += (this.pointer.y - this.look.y) * k;
    camera.aspect = w / h;
    const room = narrow ? camera.aspect : camera.aspect * 0.6;
    const tan = Math.tan((FOV * Math.PI) / 360);
    const { top, bottom } = this.clear;
    const free = Math.max(120, h - top - bottom);
    // Narrow screens also leave a little room for the marker down the right edge.
    let distance = Math.max(DISTANCE, (units * (narrow ? 1.07 : 1)) / (2 * tan * room));
    if (narrow) distance = Math.max(distance, (TALL * h) / (2 * tan * free));
    const pixels = h / (2 * tan * distance);
    const up = narrow ? h / 2 - (top + free / 2) - MIDDLE * pixels : 0;
    camera.position.set(this.look.x * 0.9, -this.look.y * 0.6, distance);
    camera.lookAt(0, 0, 0);
    camera.setViewOffset(w, h, narrow ? 0 : -w * 0.2, up, w, h);
    camera.updateMatrixWorld();
  }
}
