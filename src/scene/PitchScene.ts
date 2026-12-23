import {
  DirectionalLight,
  HemisphereLight,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  RingGeometry,
  Scene,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { COLORS, createSquad, pickLook } from './kit';
import { Match, PITCH, type Disc, type Team } from './physics';
import { createRenderer, isPhone, pause, prepare, roomLight } from './renderer';
import { StandsView } from './StandsView';
import { Sweep } from './sweep';
import { createGoal, createMarkings, createTable } from './table';
import { ballTexture, markingsTexture, nameTexture } from './textures';

const FOV = 32;
const STEP = 1 / 120;
/** Seconds from the match to the line-up, or back. */
const MOVE = 1.3;
const FIGURE_SCALE = 1.14;

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

interface Figure {
  mesh: Mesh;
  disc: Disc;
  heading: number;
  tiltX: number;
  tiltZ: number;
  tiltVX: number;
  tiltVZ: number;
  lastVX: number;
  lastVZ: number;
  hop: number;
  spotX: number;
  spotZ: number;
}

export interface PitchOptions {
  reducedMotion: boolean;
  labels: HTMLElement[];
  /** How much of the canvas is always in view, whatever the browser's bars do. */
  visibleHeight: () => number;
  /** The progress at which the pitch starts to turn blue. */
  blueFrom: number;
  onScore: (score: { home: number; away: number }, by: Team) => void;
  onFlick: () => void;
  /** Fires as the move plays, from 0 at the match to 1 at the line-up. */
  onProgress: (p: number) => void;
}

export class PitchScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(FOV, 1, 0.5, 140);
  private match = new Match();
  private figures: Figure[] = [];
  private ball!: Mesh;
  private stands?: StandsView;
  private sweep = new Sweep();
  private rows?: number[];
  private name?: Mesh<PlaneGeometry, MeshLambertMaterial>;
  private nameIsPortrait?: boolean;
  private ring!: Mesh<RingGeometry, MeshBasicMaterial>;
  private arrow!: Mesh<ShapeGeometry, MeshBasicMaterial>;

  private width = 1;
  /** The part no browser bar can cover. The canvas carries on below it. */
  private height = 1;
  private canvasHeight = 1;
  private portrait = false;
  private progress = 0;
  /** The end it is at, or on its way to. */
  private end: 0 | 1 = 0;
  private pointer = new Vector2(0, 0);
  private look = new Vector2(0, 0);
  private hovered?: Figure;
  private dragging?: { figure: Figure; id: number; x: number; z: number };
  /** Where a finger landed on a player, and whether it turned out to be a pull. */
  private touch?: { x: number; y: number; pulling?: boolean };
  private frame = 0;
  private last = 0;
  private bank = 0;
  private time = 0;
  private nextFlick = 1.4;
  private turn: Team = 'home';
  private userActiveUntil = 0;
  private resetAt = 0;
  private flicks = 0;
  private disposed = false;

  private readonly ray = new Raycaster();
  private readonly ground = new Plane(new Vector3(0, 1, 0), 0);
  private readonly v = new Vector3();
  private readonly q = new Quaternion();
  private readonly axis = new Vector3();

  private constructor(
    private canvas: HTMLCanvasElement,
    private opts: PitchOptions,
  ) {
    this.renderer = createRenderer(canvas, false);
    this.renderer.setClearColor(COLORS.turf);
    this.match.onGoal = (team) => {
      opts.onScore({ ...this.match.score }, team);
      this.resetAt = this.time + 2.8;
      this.cheer(team);
    };
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointerleave', this.onLeave);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onCancel);
    canvas.addEventListener('touchstart', this.onTouchStart, { passive: true });
    canvas.addEventListener('touchmove', this.onTouchMove, { passive: false });
  }

  static async create(canvas: HTMLCanvasElement, opts: PitchOptions) {
    const stage = new PitchScene(canvas, opts);
    await stage.build();
    stage.measure();
    await stage.layName();
    await prepare(stage.renderer, stage.scene, stage.camera);
    stage.draw(0);
    return stage;
  }

  // ---------------------------------------------------------------- building

  private async build() {
    const { scene, renderer } = this;
    const anisotropy = renderer.capabilities.getMaxAnisotropy();

    scene.environment = await roomLight(renderer);
    scene.environmentIntensity = 0.42;
    scene.add(new HemisphereLight('#ffffff', '#4d8f6c', 1.15));
    const sun = new DirectionalLight('#fff6e6', 2.25);
    sun.position.set(-9, 13, -7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 10, bottom: -10, near: 1, far: 36 });
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 3;
    scene.add(sun);

    const table = createTable(anisotropy);
    this.sweep.turf(table.material);
    scene.add(table, createMarkings(markingsTexture(anisotropy, isPhone() ? 120 : 200)));
    for (const side of [-1, 1]) scene.add(createGoal(side));

    await pause();

    const plastic = new MeshStandardMaterial({ vertexColors: true, roughness: 0.38 });
    this.sweep.kit(plastic);
    const squad = createSquad();
    this.match.discs.forEach((disc, i) => {
      if (disc.team === 'ball') return;
      const mesh = new Mesh(pickLook(squad, disc.team, i), plastic);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      this.figures.push({
        mesh,
        disc,
        heading: disc.team === 'home' ? Math.PI / 2 : -Math.PI / 2,
        tiltX: 0,
        tiltZ: 0,
        tiltVX: 0,
        tiltVZ: 0,
        lastVX: 0,
        lastVZ: 0,
        hop: 1,
        spotX: disc.x,
        spotZ: disc.team === 'away' ? -PITCH.halfWidth - 1.6 : disc.z,
      });
    });

    await pause();

    this.ball = new Mesh(
      new SphereGeometry(this.match.ball.r, 28, 20),
      new MeshStandardMaterial({ map: ballTexture(), roughness: 0.35 }),
    );
    this.ball.castShadow = true;
    scene.add(this.ball);

    this.ring = new Mesh(
      new RingGeometry(0.42, 0.5, 48).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: COLORS.blue, transparent: true, opacity: 0, depthWrite: false }),
    );
    this.ring.position.y = 0.02;
    this.ring.renderOrder = 3;
    scene.add(this.ring);

    const s = new Shape();
    s.moveTo(0, -0.08);
    s.lineTo(0.84, -0.08);
    s.lineTo(0.84, -0.22);
    s.lineTo(1, 0);
    s.lineTo(0.84, 0.22);
    s.lineTo(0.84, 0.08);
    s.lineTo(0, 0.08);
    this.arrow = new Mesh(
      new ShapeGeometry(s).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: COLORS.blue, depthWrite: false, transparent: true }),
    );
    this.arrow.position.y = 0.03;
    this.arrow.renderOrder = 4;
    this.arrow.visible = false;
    const outline = new Mesh(
      this.arrow.geometry,
      new MeshBasicMaterial({ color: '#ffffff', depthWrite: false, transparent: true }),
    );
    outline.scale.set(1.05, 1, 1.75);
    outline.position.set(-0.02, -0.001, 0);
    outline.renderOrder = 3;
    this.arrow.add(outline);
    scene.add(this.arrow);
  }

  /** The stand nearest the viewer stays open, so the text below the pitch is clear. */
  private raiseStands() {
    if (this.stands) {
      this.scene.remove(this.stands);
      this.stands.traverse((o) => o instanceof Mesh && (o.geometry.dispose(), o.material.dispose()));
      this.stands.dispose();
    }
    this.stands = new StandsView({
      rows: 7,
      wall: '#083d26',
      boards: this.portrait ? COLORS.yellow : COLORS.blue,
      steps: ['#0e6440', '#0b5334'],
      home: ['#0f3fb4', '#0f3fb4', '#2a5ad0', '#dfe6e0'],
      away: ['#eab21c', '#eab21c', '#d79c10', '#dfe6e0'],
      open: this.portrait ? 'west' : 'south',
    });
    this.scene.add(this.stands);
  }

  private async layName() {
    if (this.nameIsPortrait === this.portrait) return;
    this.nameIsPortrait = this.portrait;
    this.raiseStands();
    const portrait = this.portrait;
    const [w, h] = portrait ? [9.3, 12.2] : [14.6, 8.9];
    const map = await nameTexture(
      ['ZANE', 'MEHDI'],
      w,
      h,
      this.renderer.capabilities.getMaxAnisotropy(),
      isPhone() ? 120 : 190,
    );
    if (this.disposed || portrait !== this.nameIsPortrait) return map.dispose();
    if (this.name) {
      this.scene.remove(this.name);
      this.name.geometry.dispose();
      this.name.material.map?.dispose();
      this.name.material.dispose();
    }
    this.name = new Mesh(
      new PlaneGeometry(w, h).rotateX(-Math.PI / 2).rotateY(portrait ? -Math.PI / 2 : 0),
      new MeshLambertMaterial({
        map,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.name.position.y = 0.004;
    this.name.receiveShadow = true;
    this.name.renderOrder = 2;
    this.scene.add(this.name);
  }

  // ---------------------------------------------------------------- controls

  private measure() {
    this.width = this.canvas.clientWidth || 1;
    this.canvasHeight = this.canvas.clientHeight || 1;
    this.height = this.opts.visibleHeight() || this.canvasHeight;
    this.portrait = this.width / this.height < 0.95;
    const cap = this.width < 700 ? 2 : 1.75;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, cap));
    this.renderer.setSize(this.width, this.canvasHeight, false);
  }

  async resize() {
    const { clientWidth, clientHeight } = this.canvas;
    if (clientWidth === this.width && clientHeight === this.canvasHeight) return;
    const { portrait } = this;
    this.measure();
    if (this.rows && portrait !== this.portrait) this.setFormation(this.rows);
    await this.layName();
    if (!this.disposed) this.draw(0);
  }

  /** Without a team, everyone cheers. */
  private cheer(team?: Team) {
    this.stands?.celebrate(team);
    for (const f of this.figures) if (!team || f.disc.team === team) f.hop = -Math.random() * 0.25;
  }

  /** The whole ground greets whoever has just arrived. */
  welcome() {
    if (!this.opts.reducedMotion && this.progress < 0.1) this.cheer();
  }

  /** 0 is the match, 1 is the overhead line-up. Without a running clock it goes straight there. */
  goTo(end: 0 | 1) {
    this.end = end;
    if (!this.frame || this.opts.reducedMotion) this.finish();
  }

  /** Nobody sees the rest of the move, so nothing waits half way. */
  private finish() {
    if (this.disposed || this.progress === this.end) return;
    this.progress = this.end;
    this.opts.onProgress(this.progress);
    this.draw(0);
  }

  /** Rows run from goalkeeper to attack, matching the content file. */
  setFormation(rows: number[]) {
    this.rows = rows;
    const home = this.figures.filter((f) => f.disc.team === 'home');
    let i = 0;
    rows.forEach((count, row) => {
      const x = mix(-6.9, 5.6, row / (rows.length - 1));
      const spread =
        count === 1 ? 0 : count === 2 ? 3.6 : count === 3 ? (this.portrait ? 7.6 : 6.4) : this.portrait ? 8.8 : 8;
      for (let k = 0; k < count; k++) {
        const f = home[i++];
        if (!f) return;
        // Defenders and midfielders curve forward at the edges. Attackers come to a point.
        const wide = count > 2 && (k === 0 || k === count - 1);
        // On a tall screen a midfield four stands in a zigzag, so its labels clear each other.
        const zigzag = this.portrait && count === 4 && row === 2;
        f.spotX = x + (zigzag ? (k % 2 ? -0.95 : 0.4) : wide ? (row === rows.length - 1 ? -0.7 : 0.45) : 0);
        f.spotZ = count === 1 ? 0 : mix(-spread / 2, spread / 2, k / (count - 1));
        if (this.progress > 0.5 && !this.opts.reducedMotion) f.hop = -k * 0.05;
      }
    });
    if (!this.frame) this.draw(0);
  }

  start() {
    if (this.frame || this.disposed) return;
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
    this.finish();
  }

  dispose() {
    this.disposed = true;
    this.stop();
    const { canvas } = this;
    canvas.removeEventListener('pointermove', this.onMove);
    canvas.removeEventListener('pointerdown', this.onDown);
    canvas.removeEventListener('pointerleave', this.onLeave);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onCancel);
    canvas.removeEventListener('touchstart', this.onTouchStart);
    canvas.removeEventListener('touchmove', this.onTouchMove);
    this.scene.traverse((o) => {
      if (o instanceof Mesh || o instanceof LineSegments) {
        o.geometry.dispose();
        o.material.map?.dispose();
        o.material.dispose();
      }
    });
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }

  // ----------------------------------------------------------------- pointer

  private groundPoint(e: { clientX: number; clientY: number }) {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.pointer, this.camera);
    return this.ray.ray.intersectPlane(this.ground, this.v);
  }

  /** Finds the home player under the pointer, with a forgiving radius for thumbs. */
  private pick(e: { clientX: number; clientY: number }, reach: number) {
    if (this.progress > 0.12) return undefined;
    const p = this.groundPoint(e);
    if (!p) return undefined;
    // Players stand up from the cloth, so also test the point behind their body.
    const back = this.portrait ? [1, 0] : [0, -1];
    let best: Figure | undefined;
    let bestD = reach;
    for (const f of this.figures) {
      if (f.disc.team !== 'home') continue;
      for (const k of [0, 0.4, 0.8]) {
        const d = Math.hypot(f.disc.x + back[0] * k - p.x, f.disc.z + back[1] * k - p.z);
        if (d < bestD) {
          bestD = d;
          best = f;
        }
      }
    }
    return best;
  }

  private onTouchStart = (e: TouchEvent) => {
    const { clientX, clientY } = e.touches[0];
    this.touch = e.touches.length === 1 && this.pick(e.touches[0], 0.75) ? { x: clientX, y: clientY } : undefined;
  };

  /** A swipe up scrolls the page, even from a player. Any other pull on a player is a flick. */
  private onTouchMove = (e: TouchEvent) => {
    const t = this.touch;
    if (!t) return;
    if (!t.pulling) {
      const across = Math.abs(e.touches[0].clientX - t.x);
      const up = t.y - e.touches[0].clientY;
      if (!across && !up) return;
      if (up > across) {
        // The browser takes the touch from here, and cancels the drag as it does.
        this.touch = undefined;
        return;
      }
      t.pulling = true;
    }
    e.preventDefault();
  };

  private onMove = (e: PointerEvent) => {
    const p = this.groundPoint(e);
    if (this.dragging) {
      if (p && e.pointerId === this.dragging.id) {
        this.dragging.x = p.x;
        this.dragging.z = p.z;
      }
      return;
    }
    if (e.pointerType !== 'mouse') return;
    this.hovered = this.pick(e, 0.5);
    this.canvas.style.cursor = this.hovered ? 'grab' : '';
  };

  private onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const figure = this.pick(e, e.pointerType === 'mouse' ? 0.5 : 0.75);
    if (!figure) return;
    this.dragging = { figure, id: e.pointerId, x: figure.disc.x, z: figure.disc.z };
    this.hovered = figure;
    this.canvas.setPointerCapture(e.pointerId);
    this.canvas.style.cursor = 'grabbing';
    this.userActiveUntil = this.time + 9;
  };

  private onUp = (e: PointerEvent) => {
    const d = this.dragging;
    if (!d || e.pointerId !== d.id) return;
    this.dragging = undefined;
    this.canvas.style.cursor = '';
    const px = d.figure.disc.x - d.x;
    const pz = d.figure.disc.z - d.z;
    if (Math.hypot(px, pz) > 0.25) {
      this.match.flick(d.figure.disc, px * 5.2, pz * 5.2);
      this.userActiveUntil = this.time + 9;
      this.turn = 'away';
      this.nextFlick = this.time + 1.7;
      this.opts.onFlick();
    }
  };

  private onCancel = () => {
    this.dragging = undefined;
    this.canvas.style.cursor = '';
  };

  private onLeave = () => {
    if (!this.dragging) this.hovered = undefined;
    this.pointer.set(0, 0);
  };

  // ------------------------------------------------------------------- frame

  private draw(dt: number) {
    this.time += dt;
    if (dt && this.progress !== this.end) {
      this.progress = clamp(this.progress + (this.end ? dt : -dt) / MOVE);
      this.opts.onProgress(this.progress);
    }
    if (this.progress < 0.3) this.play(dt);
    this.placeCamera(dt);
    this.sweep.set((this.progress - this.opts.blueFrom) / 0.48, this.portrait);
    this.placePieces(dt);
    this.stands?.setFold(ease(clamp((this.progress - 0.03) / 0.36)));
    if (this.progress < 0.6) this.stands?.update(this.opts.reducedMotion ? 0 : dt, this.match.ball.x);
    this.placeLabels();
    this.renderer.render(this.scene, this.camera);
  }

  private play(dt: number) {
    if (this.dragging) {
      this.bank = 0;
      return;
    }
    this.bank += dt;
    while (this.bank >= STEP) {
      this.match.step(STEP);
      this.bank -= STEP;
    }
    if (this.resetAt && this.time > this.resetAt) {
      this.resetAt = 0;
      this.flicks = 0;
      this.match.kickOff();
      this.nextFlick = this.time + 1.6;
      return;
    }
    if (this.opts.reducedMotion || this.resetAt || this.progress > 0.02) return;
    const userTurn = this.time < this.userActiveUntil && this.turn === 'home';
    if (this.time > this.nextFlick && this.match.settled && !userTurn) {
      if (++this.flicks > 14) {
        this.resetAt = this.time;
        return;
      }
      this.match.autoFlick(this.turn);
      this.turn = this.turn === 'home' ? 'away' : 'home';
      this.nextFlick = this.time + 1.5 + Math.random();
    }
  }

  private placeCamera(dt: number) {
    const { camera, width: w, height: h, portrait } = this;
    const t = ease(this.progress);
    const aspect = w / h;
    const tan = Math.tan((FOV * Math.PI) / 360);

    const k = 1 - Math.exp(-3 * dt);
    const canLook = !this.opts.reducedMotion && !this.dragging;
    this.look.x += ((canLook ? this.pointer.x : 0) - this.look.x) * k;
    this.look.y += ((canLook ? this.pointer.y : 0) - this.look.y) * k;

    // In portrait, the match has to fit between the navigation and the intro text.
    const share = portrait ? 1 : 0.66;
    const short = h < 480 ? 1 : 0;
    const heroD = portrait
      ? Math.max(11.3 / (2 * tan * aspect), (14.85 * h) / Math.max(200, h - (w > 600 ? 330 : 245)) / (2 * tan))
      : Math.max(20.4 / (2 * tan * aspect), (13.8 + short * 1.2) / (2 * tan));
    const topD = portrait
      ? Math.max(12 / (2 * tan * aspect), 17.6 / (2 * tan * 0.61))
      : Math.max(18.6 / (2 * tan * aspect * share), (12.6 + short * 1.4) / (2 * tan));
    const dist = mix(heroD, topD, t);
    const el = mix(portrait ? 0.98 : 0.86, portrait ? 0.98 : 1.02, t) - this.look.y * 0.035 * (1 - t);
    const az = (portrait ? -Math.PI / 2 : 0) + this.look.x * 0.07 * (1 - t);

    const fx = -Math.sin(az);
    const fz = -Math.cos(az);
    camera.aspect = aspect;
    camera.position.set(-fx * Math.cos(el) * dist, Math.sin(el) * dist, -fz * Math.cos(el) * dist);
    camera.up.set(fx, 0, fz);
    camera.lookAt(0, 0, 0);
    const sx = portrait ? 0 : -((1 - share) / 2) * t;
    const sy = portrait ? mix(0.029 + 57.5 / h, h < 720 ? -0.17 : -0.13, t) : mix(0.062, 0, t);
    camera.setViewOffset(w, h, sx * w, sy * h, w, this.canvasHeight);
  }

  private placePieces(dt: number) {
    const { progress: p } = this;
    const fade = clamp(1 - p / 0.35);
    if (this.name) {
      this.name.material.opacity = fade;
      this.name.visible = fade > 0;
    }
    const sub = Math.min(dt, 0.033);

    this.figures.forEach((f, i) => {
      const { disc, mesh } = f;
      const home = disc.team === 'home';
      const lag = ((i % 11) / 11) * 0.3;
      const t = ease(clamp((p - 0.12 - lag * 0.6) / 0.6));

      // The base is heavy, so sudden changes in speed rock the player.
      f.tiltVX += (disc.vx - f.lastVX) * 0.34;
      f.tiltVZ += (disc.vz - f.lastVZ) * 0.34;
      f.lastVX = disc.vx;
      f.lastVZ = disc.vz;
      f.tiltVX += (-130 * f.tiltX - 5 * f.tiltVX) * sub;
      f.tiltVZ += (-130 * f.tiltZ - 5 * f.tiltVZ) * sub;
      f.tiltX = clamp(f.tiltX + f.tiltVX * sub, -0.6, 0.6);
      f.tiltZ = clamp(f.tiltZ + f.tiltVZ * sub, -0.6, 0.6);

      if (f.hop < 1) f.hop = Math.min(1, f.hop + dt * 2.1);
      const jump = f.hop > 0 && f.hop < 1 ? Math.sin(f.hop * Math.PI) * 0.55 : 0;

      let x = mix(disc.x, f.spotX, t);
      let z = mix(disc.z, f.spotZ, t);
      if (this.progress > 0.5 && dt > 0 && t === 1) {
        // Line-up changes glide rather than jump.
        const k = 1 - Math.exp(-6 * dt);
        x = mesh.position.x + (f.spotX - mesh.position.x) * k;
        z = mesh.position.z + (f.spotZ - mesh.position.z) * k;
      }
      mesh.position.set(x, jump + Math.sin(t * Math.PI) * 0.7, z);

      const pull = this.dragging?.figure === f ? this.dragging : undefined;
      let lean = Math.hypot(f.tiltX, f.tiltZ);
      this.axis.set(f.tiltZ, 0, -f.tiltX);
      if (pull) {
        const dx = pull.x - disc.x;
        const dz = pull.z - disc.z;
        lean = Math.min(0.42, Math.hypot(dx, dz) * 0.16);
        this.axis.set(dz, 0, -dx);
      }
      if (this.axis.lengthSq() > 1e-8) this.axis.normalize();
      else this.axis.set(1, 0, 0);

      const { ball } = this.match;
      const face =
        disc.keeper || t > 0 ? (home ? Math.PI / 2 : -Math.PI / 2) : Math.atan2(ball.x - disc.x, ball.z - disc.z);
      let turn = face - f.heading;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      f.heading += dt ? turn * (1 - Math.exp(-3 * dt)) : turn;
      mesh.quaternion.setFromAxisAngle(this.axis, lean);
      mesh.quaternion.multiply(this.q.setFromAxisAngle(this.v.set(0, 1, 0), f.heading));

      if (home) mesh.scale.setScalar(FIGURE_SCALE * (1 + t * 0.3));
      else {
        const s = FIGURE_SCALE * (1 - t);
        mesh.scale.setScalar(Math.max(0.001, s));
        mesh.visible = s > 0.01;
      }
    });

    const { ball } = this.match;
    const bt = ease(clamp((p - 0.15) / 0.6));
    this.ball.position.set(mix(ball.x, 0, bt), ball.r, mix(ball.z, 0, bt));
    const speed = Math.hypot(ball.vx, ball.vz);
    if (speed > 0.01 && dt) {
      this.axis.set(ball.vz / speed, 0, -ball.vx / speed);
      this.ball.quaternion.premultiply(this.q.setFromAxisAngle(this.axis, (speed * dt) / ball.r));
    }

    const target = p < 0.12 ? this.hovered : undefined;
    this.ring.material.opacity += ((target ? 0.95 : 0) - this.ring.material.opacity) * Math.min(1, dt * 14);
    if (target) {
      this.ring.position.x = target.disc.x;
      this.ring.position.z = target.disc.z;
    }
    const d = this.dragging;
    this.arrow.visible = !!d;
    if (d) {
      const ax = d.figure.disc.x - d.x;
      const az = d.figure.disc.z - d.z;
      const len = Math.min(3.27, Math.hypot(ax, az));
      this.arrow.visible = len > 0.25;
      this.arrow.position.x = d.figure.disc.x;
      this.arrow.position.z = d.figure.disc.z;
      this.arrow.rotation.y = -Math.atan2(az, ax);
      this.arrow.scale.set(len * 1.1 + 0.4, 1, 1.2);
    }
  }

  private placeLabels() {
    if (this.progress < 0.4) return;
    this.camera.updateMatrixWorld();
    const home = this.figures.filter((f) => f.disc.team === 'home');
    this.opts.labels.forEach((el, i) => {
      const f = home[i];
      if (!f) return;
      const below = 0.62;
      this.v.set(f.mesh.position.x - (this.portrait ? below : 0), 0, f.mesh.position.z + (this.portrait ? 0 : below));
      this.v.project(this.camera);
      const x = (this.v.x * 0.5 + 0.5) * this.width;
      const y = (-this.v.y * 0.5 + 0.5) * this.canvasHeight;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translateX(-50%)`;
    });
  }
}
