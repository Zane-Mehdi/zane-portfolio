import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Team } from './physics';

/** The rounded edge the stands follow, measured from the centre spot. */
const EDGE = { x: 9.15, z: 6.35, corner: 1.6 };
const ROW = { deep: 0.6, rise: 0.38 };
const WALL = 0.42;
const SEAT = 0.46;

export interface StandsTheme {
  rows: number;
  wall: string;
  boards: string;
  steps: [string, string];
  /** Shirt colours for each end. */
  home: string[];
  away: string[];
  /** Leave out the stand at the bottom of the screen, so text can sit there. */
  open?: 'south' | 'west';
}

interface Station {
  x: number;
  z: number;
  nx: number;
  nz: number;
}

/** Points along the edge. Moving out by any distance keeps the corners round. */
function stations(): Station[] {
  const cx = EDGE.x - EDGE.corner;
  const cz = EDGE.z - EDGE.corner;
  const list: Station[] = [];
  const corners = [
    [cx, cz, 0],
    [-cx, cz, 1],
    [-cx, -cz, 2],
    [cx, -cz, 3],
  ];
  for (const [x, z, turn] of corners) {
    for (let i = 0; i <= 10; i++) {
      const a = (turn + i / 10) * (Math.PI / 2);
      list.push({ x, z, nx: Math.cos(a), nz: Math.sin(a) });
    }
  }
  list.push(list[0]);
  return list;
}

const SKIN = ['#8d5a3b', '#e0ac83', '#5b3825', '#c98f63', '#f0c6a2'];

function paint(geometry: BufferGeometry, shirt: number) {
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute('shirt', new BufferAttribute(new Float32Array(count).fill(shirt), 1));
  return geometry.deleteAttribute('uv');
}

/** Raked stands around the pitch, filled with fans who move on the graphics card. */
export class StandsView extends Group {
  private fans: InstancedMesh;
  private terrace: Mesh<BufferGeometry, MeshLambertMaterial>;
  private uniforms = {
    time: { value: 0 },
    /** Seconds since the last goal, and which end is celebrating (-1 home, 1 away). */
    cheer: { value: 99 },
    side: { value: -1 },
    fold: { value: 0 },
    /** Which goal the ball is close to, from -1 to 1. */
    tense: { value: 0 },
  };

  constructor(private theme: StandsTheme) {
    super();
    const line = stations();
    this.terrace = this.buildTerrace(line);
    this.fans = this.buildFans(line);
    this.add(this.terrace, this.fans);
  }

  private closed(s: Station) {
    const { open } = this.theme;
    if (open === 'south') return s.nz < 0.35;
    if (open === 'west') return s.nx > -0.35;
    return true;
  }

  private buildTerrace(line: Station[]) {
    const { rows, wall, boards, steps } = this.theme;
    const profile: [number, number, string][] = [[0, 0, boards]];
    for (let r = 0; r < rows; r++) {
      profile.push([r * ROW.deep, WALL + r * ROW.rise, steps[r % 2]]);
      profile.push([(r + 1) * ROW.deep, WALL + r * ROW.rise, wall]);
    }
    profile.push([rows * ROW.deep, WALL + rows * ROW.rise, wall]);
    profile.push([rows * ROW.deep + 0.25, WALL + rows * ROW.rise, wall]);
    profile.push([rows * ROW.deep + 0.25, 0, wall]);

    const position: number[] = [];
    const color: number[] = [];
    const c = new Color();
    const at = (s: Station, [out, y]: [number, number, string]) => [
      s.x + s.nx * (EDGE.corner + out),
      y,
      s.z + s.nz * (EDGE.corner + out),
    ];
    for (let i = 0; i < line.length - 1; i++) {
      if (!this.closed(line[i]) || !this.closed(line[i + 1])) continue;
      for (let k = 0; k < profile.length - 1; k++) {
        const a = at(line[i], profile[k]);
        const b = at(line[i + 1], profile[k]);
        const d = at(line[i], profile[k + 1]);
        const e = at(line[i + 1], profile[k + 1]);
        position.push(...a, ...d, ...b, ...b, ...d, ...e);
        c.set(profile[k][2]);
        for (let n = 0; n < 6; n++) color.push(c.r, c.g, c.b);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
    g.computeVertexNormals();
    const mesh = new Mesh(g, new MeshLambertMaterial({ vertexColors: true, side: 2 }));
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildFans(line: Station[]) {
    const { rows, home, away } = this.theme;
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const spots: { p: Vector3; turn: number; shirt: string; skin: string; phase: number }[] = [];
    for (let r = 0; r < rows; r++) {
      const out = EDGE.corner + (r + 0.55) * ROW.deep;
      let carry = rnd() * SEAT;
      for (let i = 0; i < line.length - 1; i++) {
        const [a, b] = [line[i], line[i + 1]];
        if (!this.closed(a) || !this.closed(b)) continue;
        const ax = a.x + a.nx * out;
        const az = a.z + a.nz * out;
        const bx = b.x + b.nx * out;
        const bz = b.z + b.nz * out;
        const length = Math.hypot(bx - ax, bz - az);
        for (; carry < length; carry += SEAT) {
          // A few empty seats keep it from looking like wallpaper.
          if (rnd() < 0.06) continue;
          const t = carry / length;
          const nx = a.nx + (b.nx - a.nx) * t;
          const nz = a.nz + (b.nz - a.nz) * t;
          const x = ax + (bx - ax) * t;
          const colors = x < 0 ? home : away;
          spots.push({
            p: new Vector3(x + (rnd() - 0.5) * 0.08, WALL + r * ROW.rise, az + (bz - az) * t + (rnd() - 0.5) * 0.08),
            turn: Math.atan2(-nx, -nz) + (rnd() - 0.5) * 0.5,
            shirt: colors[Math.floor(rnd() * colors.length)],
            skin: SKIN[Math.floor(rnd() * SKIN.length)],
            phase: rnd(),
          });
        }
        carry -= length;
      }
    }

    const arm = (side: number) =>
      new CylinderGeometry(0.03, 0.035, 0.26, 4, 1, true)
        .translate(0, 0.13, 0)
        .rotateZ(side * -0.35)
        .translate(side * 0.12, 0.36, 0);
    const geometry = mergeGeometries([
      paint(new CylinderGeometry(0.115, 0.14, 0.42, 7).translate(0, 0.21, 0), 1),
      paint(new SphereGeometry(0.1, 7, 5).translate(0, 0.54, 0), 0),
      paint(arm(-1), 2),
      paint(arm(1), 2),
    ])!;
    const phases = new Float32Array(spots.length);
    const skins = new Float32Array(spots.length * 3);
    const material = new MeshLambertMaterial();
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float shirt;
          attribute float phase;
          attribute vec3 skin;
          varying vec3 vSkin;
          uniform float time, cheer, side, fold, tense;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec3 seat = instanceMatrix[3].xyz;
          float mine = step(0.0, seat.x * side);
          float joy = mine * smoothstep(0.0, 0.25, cheer - phase * 0.35) * (1.0 - smoothstep(2.4, 3.6, cheer - phase * 0.6));
          // A slow wave of people standing up goes round while nothing else is happening.
          float around = atan(seat.z, seat.x) / 6.28318 + 0.5;
          float gap = abs(fract(around - time * 0.07 + 0.5) - 0.5);
          float wave = (1.0 - smoothstep(0.0, 0.05, gap)) * (1.0 - joy);
          float lean = step(6.5, seat.x * sign(tense)) * abs(tense) * (1.0 - joy);
          float up = max(joy, wave);
          transformed.y += abs(sin(time * (8.0 + phase * 3.0) + phase * 20.0)) * 0.24 * joy + wave * 0.16 + lean * 0.13;
          transformed.y += sin(time * 1.6 + phase * 40.0) * 0.012;
          transformed.x += sin(time * 1.1 + phase * 30.0) * 0.015 * position.y;
          // Arms stay by the body until there is something to celebrate.
          if (shirt > 1.5) transformed = mix(vec3(position.x * 0.3, 0.2, position.z * 0.3), transformed, up);
          transformed *= max(0.0, 1.0 - fold * 1.25);
          vSkin = mix(vec3(1.0), skin / max(instanceColor, vec3(0.001)), step(shirt, 0.5) + step(1.5, shirt));`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSkin;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vSkin;');
    };

    const fans = new InstancedMesh(geometry, material, spots.length);
    const m = new Matrix4();
    const q = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const size = new Vector3();
    const c = new Color();
    spots.forEach((s, i) => {
      q.setFromAxisAngle(up, s.turn);
      fans.setMatrixAt(i, m.compose(s.p, q, size.setScalar(0.94 + s.phase * 0.18)));
      fans.setColorAt(i, c.set(s.shirt));
      c.set(s.skin).toArray(skins, i * 3);
      phases[i] = s.phase;
    });
    geometry.setAttribute('phase', new InstancedBufferAttribute(phases, 1));
    geometry.setAttribute('skin', new InstancedBufferAttribute(skins, 3));
    fans.frustumCulled = false;
    return fans;
  }

  /** Without a team, the whole ground celebrates. */
  celebrate(team?: Team) {
    this.uniforms.cheer.value = 0;
    this.uniforms.side.value = !team ? 0 : team === 'home' ? -1 : 1;
  }

  /** 0 is a full stadium, 1 has folded away into the grass. */
  setFold(t: number) {
    this.uniforms.fold.value = t;
    this.visible = t < 0.995;
    this.scale.set(1 + t * 0.35, Math.max(0.001, 1 - t), 1 + t * 0.35);
  }

  /** `ball` is how far along the pitch the ball is. */
  update(dt: number, ball: number) {
    const near = Math.max(0, Math.min(1, (Math.abs(ball) - 4.6) / 1.2)) * Math.sign(ball);
    this.uniforms.tense.value += (near - this.uniforms.tense.value) * (1 - Math.exp(-5 * dt));
    this.uniforms.time.value += dt;
    this.uniforms.cheer.value += dt;
  }

  dispose() {
    this.fans.dispose();
  }
}
