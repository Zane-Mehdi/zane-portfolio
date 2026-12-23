import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COLORS } from './kit';

const UP = new Vector3(0, 1, 0);
const SAMPLES = 320;
const WIDTH = 0.36;

/** x runs up the phone, z runs across it, y is height. One bend leaves the glass. */
const CIRCUIT: [number, number, number][] = [
  [1.25, 0.05, -0.85],
  [1.42, 0.05, 0],
  [1.2, 0.08, 0.85],
  [0.75, 0.34, 1.65],
  [0, 0.62, 2.1],
  [-0.8, 0.42, 1.75],
  [-1.2, 0.1, 0.95],
  [-0.75, 0.05, 0.25],
  [-1.3, 0.05, -0.05],
  [-1.85, 0.05, 0.55],
  [-2.45, 0.05, 0.45],
  [-2.55, 0.05, -0.5],
  [-1.85, 0.05, -1],
  [-0.8, 0.05, -0.8],
  [0.2, 0.05, -1],
];

export const DRIVERS = [
  { name: 'Volt', color: '#2f6bff' },
  { name: 'Amber', color: COLORS.yellow },
  { name: 'Coral', color: COLORS.coral },
  { name: 'Frost', color: '#ffffff' },
  { name: 'Mint', color: '#45d6a4' },
  { name: 'Violet', color: '#a98bff' },
];

function tint(g: BufferGeometry, color: string) {
  const flat = g.index ? g.toNonIndexed() : g;
  const c = new Color(color);
  const n = flat.getAttribute('position').count;
  const data = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(data, i * 3);
  flat.setAttribute('color', new BufferAttribute(data, 3));
  return flat;
}

/** A small open-wheel car pointing along +x. */
function carGeometry(color: string) {
  const dark = '#141a2b';
  const wheel = (x: number, z: number) =>
    tint(new CylinderGeometry(0.045, 0.045, 0.045, 18).rotateX(Math.PI / 2).translate(x, 0.045, z), dark);
  const nose = new CylinderGeometry(0.014, 0.05, 0.22, 4).rotateY(Math.PI / 4).rotateZ(-Math.PI / 2).translate(0.17, 0.055, 0);
  return mergeGeometries([
    tint(new BoxGeometry(0.26, 0.05, 0.1).translate(-0.05, 0.058, 0), color),
    tint(new BoxGeometry(0.17, 0.045, 0.19).translate(-0.05, 0.045, 0), color),
    tint(nose, color),
    tint(new BoxGeometry(0.05, 0.014, 0.23).translate(0.26, 0.03, 0), color),
    tint(new BoxGeometry(0.14, 0.07, 0.014).translate(-0.13, 0.11, 0), color),
    tint(new BoxGeometry(0.045, 0.014, 0.21).translate(-0.22, 0.145, 0), color),
    tint(new BoxGeometry(0.08, 0.04, 0.055).translate(-0.01, 0.098, 0), dark),
    wheel(0.14, 0.1),
    wheel(0.14, -0.1),
    wheel(-0.16, 0.105),
    wheel(-0.16, -0.105),
  ])!;
}

export interface RaceTheme {
  kerb: string;
  /** Building colours, picked at random. */
  city: string[];
}

interface Car {
  mesh: Mesh;
  travelled: number;
  pace: number;
  lane: number;
  phase: number;
}

export class RaceView extends Group {
  onOrder: () => void = () => {};
  order: number[] = DRIVERS.map((_, i) => i);
  lap = 12;
  private curve = new CatmullRomCurve3(
    CIRCUIT.map((p) => new Vector3(...p)),
    true,
    'centripetal',
  );
  private points: Vector3[] = [];
  private tangents: Vector3[] = [];
  private cars: Car[] = [];
  private buildings!: InstancedMesh;
  private lots: { x: number; z: number; w: number; d: number; h: number }[] = [];
  private track = new Group();
  private time = 0;
  private grow = 1;
  private readonly v = new Vector3();
  private readonly side = new Vector3();
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly s = new Vector3();

  constructor(private theme: RaceTheme) {
    super();
    for (let i = 0; i <= SAMPLES; i++) {
      this.points.push(this.curve.getPointAt((i % SAMPLES) / SAMPLES));
      this.tangents.push(this.curve.getTangentAt((i % SAMPLES) / SAMPLES));
    }
    this.track.add(
      this.ribbon(-WIDTH / 2, WIDTH / 2, 0, 0.05, () => '#3a4258'),
      this.ribbon(-WIDTH / 2 - 0.045, -WIDTH / 2, 0.012, 0.07, (i) => (Math.floor(i / 4) % 2 ? '#ffffff' : this.theme.kerb)),
      this.ribbon(WIDTH / 2, WIDTH / 2 + 0.045, 0.012, 0.07, (i) => (Math.floor(i / 4) % 2 ? '#ffffff' : this.theme.kerb)),
      this.ribbon(-0.007, 0.007, 0.003, 0.003, (i) => (i % 8 < 4 ? '#8c96b0' : '#3a4258')),
    );
    this.add(this.track);
    this.buildCity();

    const paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.1 });
    DRIVERS.forEach((d, i) => {
      const mesh = new Mesh(carGeometry(d.color), paint);
      mesh.castShadow = true;
      this.add(mesh);
      this.cars.push({ mesh, travelled: 1 - i * 0.05, pace: 1 - i * 0.004, lane: i % 2 ? 0.07 : -0.07, phase: i * 1.7 });
    });
    this.place();
  }

  /** A strip of road following the circuit, with a skirt so it has thickness. */
  private ribbon(from: number, to: number, lift: number, thick: number, color: (i: number) => string) {
    const position: number[] = [];
    const colors: number[] = [];
    const index: number[] = [];
    const c = new Color();
    for (let i = 0; i <= SAMPLES; i++) {
      const p = this.points[i];
      this.side.crossVectors(this.tangents[i], UP).normalize();
      c.set(color(i % SAMPLES));
      for (const [across, down] of [
        [from, 0],
        [to, 0],
        [to, thick],
        [from, thick],
      ]) {
        position.push(p.x + this.side.x * across, p.y + lift - down, p.z + this.side.z * across);
        colors.push(c.r, c.g, c.b);
      }
      if (i === SAMPLES) break;
      const a = i * 4;
      for (let k = 0; k < 4; k++) {
        const n = (k + 1) % 4;
        index.push(a + k, a + n, a + k + 4, a + n, a + n + 4, a + k + 4);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
    g.setIndex(index);
    const flat = g.toNonIndexed();
    flat.computeVertexNormals();
    const mesh = new Mesh(flat, new MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: 2 }));
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  /** City blocks fill whatever ground the road leaves free. */
  private buildCity() {
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let x = -1.99; x <= 1.5; x += 0.33) {
      for (let z = -1.15; z <= 1.16; z += 0.33) {
        const clear = Math.min(...this.points.map((p) => (p.y < 0.3 ? Math.hypot(p.x - x, p.z - z) : 9)));
        if (clear < 0.38) continue;
        this.lots.push({ x, z, w: 0.19 + rnd() * 0.08, d: 0.19 + rnd() * 0.08, h: 0.16 + rnd() ** 2 * 0.62 });
      }
    }
    this.buildings = new InstancedMesh(
      new BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      new MeshStandardMaterial({ roughness: 0.55 }),
      this.lots.length,
    );
    const tones = this.theme.city.map((c) => new Color(c));
    this.lots.forEach((_, i) => this.buildings.setColorAt(i, tones[Math.floor(rnd() * tones.length)]));
    this.buildings.castShadow = this.buildings.receiveShadow = true;
    this.buildings.frustumCulled = false;
    this.add(this.buildings);
  }

  setGrow(grow: number) {
    this.grow = grow;
  }

  update(dt: number) {
    this.time += dt;
    for (const car of this.cars) {
      // Drivers push and fade, which keeps the order changing.
      car.travelled += dt * 0.088 * (car.pace + Math.sin(this.time * 0.45 + car.phase) * 0.05);
    }
    const order = this.cars.map((_, i) => i).sort((a, b) => this.cars[b].travelled - this.cars[a].travelled);
    const lap = 11 + Math.floor(this.cars[order[0]].travelled);
    if (lap !== this.lap || order.some((n, i) => n !== this.order[i])) {
      this.order = order;
      this.lap = lap;
      this.onOrder();
    }
    this.place();
  }

  private sample(u: number, target: Vector3) {
    const at = (((u % 1) + 1) % 1) * SAMPLES;
    const i = Math.floor(at);
    return target.lerpVectors(this.points[i], this.points[i + 1], at - i);
  }

  private place() {
    // The road draws itself round the lap, then the cars drop in.
    const laid = Math.min(1, this.grow * 1.35);
    for (const strip of this.track.children as Mesh[]) {
      const count = strip.geometry.getAttribute('position').count;
      strip.geometry.setDrawRange(0, Math.floor((count * laid) / 24) * 24);
    }
    const rise = Math.max(0, Math.min(1, this.grow * 2.4 - 1.4));
    this.lots.forEach((lot, i) => {
      const t = Math.max(0, Math.min(1, this.grow * 1.9 - 0.5 - ((i * 7) % this.lots.length) / this.lots.length * 0.4));
      const pop = t === 0 ? 0.001 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
      this.m.compose(this.v.set(lot.x, 0, lot.z), this.q.identity(), this.s.set(lot.w, Math.max(0.001, lot.h * pop), lot.d));
      this.buildings.setMatrixAt(i, this.m);
    });
    this.buildings.instanceMatrix.needsUpdate = true;
    for (const car of this.cars) {
      const at = (((car.travelled % 1) + 1) % 1) * SAMPLES;
      const i = Math.floor(at);
      const t = this.tangents[i];
      const u = this.tangents[i + 1];
      this.sample(car.travelled, car.mesh.position);
      this.v.lerpVectors(t, u, at - i).normalize();
      this.side.crossVectors(this.v, UP).normalize();
      car.mesh.position.addScaledVector(this.side, car.lane);
      car.mesh.position.y += 0.004;
      car.mesh.position.y += (1 - rise) * 0.9;
      car.mesh.rotation.set(0, Math.atan2(-this.v.z, this.v.x), Math.asin(this.v.y), 'YZX');
      car.mesh.scale.setScalar(Math.max(0.001, rise));
    }
  }
}
