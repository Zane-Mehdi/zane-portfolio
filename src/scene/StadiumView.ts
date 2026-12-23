import {
  BoxGeometry,
  Color,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Path,
  Quaternion,
  Shape,
  SphereGeometry,
  Vector3,
  type Texture,
} from 'three';
import { COLORS } from './kit';
import { backOut, clamp, mix, panel, rounded, smooth } from './shapes';
import { createMarkings } from './table';

const AROUND = 40;
const UP = new Vector3(0, 1, 0);

export interface StadiumTheme {
  /** Stand colours from the pitch outwards. */
  tiers: [string, string, string];
  /** Open to the sky when left out. */
  roof?: string;
  /** The chosen block and its pin. */
  pin: string;
}

interface Block {
  x: number;
  z: number;
  turn: number;
  wide: number;
  height: number;
  order: number;
}

/** A stadium with a pin hopping from block to block. Its long side runs along x, y is height. */
export class StadiumView extends Group {
  private stands: InstancedMesh;
  private blocks: Block[] = [];
  private roof?: Mesh<ExtrudeGeometry, MeshStandardMaterial>;
  private pin = new Group();
  private pinHead: Mesh;
  private pinStem: Mesh;
  private picked = 7;
  private pickAt = 2.4;
  private time = 0;
  private grow = 1;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly v = new Vector3();
  private readonly s = new Vector3();

  constructor(
    markings: Texture,
    private theme: StadiumTheme,
  ) {
    super();
    // A rounded rectangle, so the stands follow the pitch.
    const at = (a: number, rx: number, rz: number) => {
      const c = Math.cos(a);
      const s = Math.sin(a);
      return [Math.sign(c) * Math.abs(c) ** 0.62 * rx, Math.sign(s) * Math.abs(s) ** 0.62 * rz];
    };
    for (let tier = 0; tier < 3; tier++) {
      const rx = 1.1 + tier * 0.2;
      const rz = 0.76 + tier * 0.2;
      for (let i = 0; i < AROUND; i++) {
        const turn = (n: number) => (n / AROUND) * Math.PI * 2;
        const [x, z] = at(turn(i + 0.5), rx, rz);
        const [x0, z0] = at(turn(i), rx, rz);
        const [x1, z1] = at(turn(i + 1), rx, rz);
        this.blocks.push({
          x,
          z,
          turn: -Math.atan2(z1 - z0, x1 - x0),
          wide: Math.max(0.05, Math.hypot(x1 - x0, z1 - z0) * 0.92),
          height: 0.2 + tier * 0.24,
          order: i / AROUND,
        });
      }
    }
    this.stands = new InstancedMesh(
      new BoxGeometry(1, 1, 0.19).translate(0, 0.5, 0),
      new MeshStandardMaterial({ roughness: 0.5 }),
      this.blocks.length,
    );
    this.stands.castShadow = this.stands.receiveShadow = true;
    this.stands.frustumCulled = false;
    this.paint();

    const turf = new Mesh(
      panel(2.02, 1.36, 0.05).rotateX(-Math.PI / 2),
      new MeshLambertMaterial({ color: COLORS.turf }),
    );
    turf.position.y = 0.012;
    turf.receiveShadow = true;
    const lines = createMarkings(markings);
    lines.scale.setScalar(0.118);
    lines.position.y = 0.02;

    if (theme.roof) {
      const shape = rounded(new Shape(), 3.34, 2.66, 0.7);
      shape.holes.push(rounded(new Path(), 2.98, 2.3, 0.56));
      this.roof = new Mesh(
        new ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false, curveSegments: 20 }).rotateX(-Math.PI / 2),
        new MeshStandardMaterial({ color: theme.roof, roughness: 0.35, transparent: true }),
      );
      this.roof.castShadow = true;
      this.add(this.roof);
    }

    this.pinHead = new Mesh(
      new SphereGeometry(0.13, 24, 16),
      new MeshStandardMaterial({ color: theme.pin, roughness: 0.3, emissive: theme.pin, emissiveIntensity: 0.25 }),
    );
    this.pinStem = new Mesh(
      new BoxGeometry(0.03, 1, 0.03).translate(0, 0.5, 0),
      new MeshStandardMaterial({ color: theme.pin }),
    );
    this.pin.add(this.pinHead, this.pinStem);
    this.add(turf, lines, this.stands, this.pin);
  }

  setGrow(grow: number) {
    this.grow = grow;
  }

  update(dt: number) {
    this.time += dt;
    if (this.time > this.pickAt) {
      this.pickAt = this.time + 2.4;
      this.picked = (this.picked + 47) % this.blocks.length;
      this.paint();
    }
    const { grow } = this;
    this.blocks.forEach((b, i) => {
      const t = backOut(clamp(grow * 1.8 - b.order * 0.5 - Math.floor(i / AROUND) * 0.13));
      const lift = i === this.picked ? 1.15 : 1;
      this.m.compose(
        this.v.set(b.x, 0, b.z),
        this.q.setFromAxisAngle(UP, b.turn),
        this.s.set(b.wide, Math.max(0.001, b.height * t * lift), 1),
      );
      this.stands.setMatrixAt(i, this.m);
    });
    this.stands.instanceMatrix.needsUpdate = true;

    const roof = smooth(clamp((grow - 0.55) / 0.45));
    if (this.roof) {
      this.roof.position.y = mix(2.4, 0.92, roof);
      this.roof.material.opacity = roof * 0.94;
      this.roof.visible = roof > 0.01;
    }
    const b = this.blocks[this.picked];
    const top = b.height * 1.15;
    const height = 1.34 - top + Math.abs(Math.sin(this.time * 2.6)) * 0.1;
    this.pin.position.set(b.x, top, b.z);
    this.pin.scale.setScalar(Math.max(0.001, roof));
    this.pinHead.position.y = height;
    this.pinStem.scale.y = height;
  }

  private paint() {
    const tints = this.theme.tiers.map((c) => new Color(c));
    const on = new Color(this.theme.pin);
    this.blocks.forEach((_, i) => this.stands.setColorAt(i, i === this.picked ? on : tints[Math.floor(i / AROUND)]));
    if (this.stands.instanceColor) this.stands.instanceColor.needsUpdate = true;
  }
}
