import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
} from 'three';
import { COLORS } from './kit';
import { PITCH } from './physics';
import { clothTexture, markingsTexture } from './textures';

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function createTable(anisotropy: number) {
  const cloth = clothTexture(anisotropy);
  cloth.repeat.set(70, 70);
  const table = new Mesh(
    new PlaneGeometry(90, 90).rotateX(-Math.PI / 2),
    new MeshLambertMaterial({ color: COLORS.turf, map: cloth, bumpMap: cloth, bumpScale: 0.6, depthWrite: false }),
  );
  // Drawn first and without depth, so the flat layers above it can never flicker.
  table.renderOrder = -1;
  table.receiveShadow = true;
  return table;
}

export function createMarkings(anisotropy: number) {
  const w = PITCH.halfLength * 2 + 0.4;
  const d = PITCH.halfWidth * 2 + 0.4;
  const markings = new Mesh(
    new PlaneGeometry(w, d).rotateX(-Math.PI / 2),
    new MeshLambertMaterial({ map: markingsTexture(w, d, anisotropy), transparent: true, depthWrite: false }),
  );
  markings.receiveShadow = true;
  markings.renderOrder = 1;
  return markings;
}

export function createGoal(side: number) {
  const g = new Group();
  const white = new MeshStandardMaterial({ color: '#f8faf6', roughness: 0.35 });
  const { goalHalf: hw, goalDepth: depth } = PITCH;
  const h = 1.05;
  const post = new CylinderGeometry(0.045, 0.045, h, 14).translate(0, h / 2, 0);
  for (const z of [-hw, hw]) {
    const m = new Mesh(post, white);
    m.position.z = z;
    g.add(m);
  }
  const bar = new Mesh(new CylinderGeometry(0.045, 0.045, hw * 2 + 0.09, 14).rotateX(Math.PI / 2), white);
  bar.position.y = h;
  g.add(bar);
  const foot = new Mesh(new BoxGeometry(0.05, 0.05, hw * 2), white);
  foot.position.set(depth, 0.025, 0);
  g.add(foot);
  g.traverse((o) => (o.castShadow = true));

  const pts: number[] = [];
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const z = mix(-hw, hw, i / n);
    pts.push(0, h, z, depth, 0, z);
  }
  for (let j = 1; j <= 7; j++) {
    const t = j / 7;
    pts.push(depth * t, h * (1 - t), -hw, depth * t, h * (1 - t), hw);
    for (const z of [-hw, hw]) pts.push(0, h * (1 - t), z, depth * t, h * (1 - t), z, depth * t, h * (1 - t), z, depth * t, 0, z);
  }
  const net = new BufferGeometry();
  net.setAttribute('position', new Float32BufferAttribute(pts, 3));
  g.add(new LineSegments(net, new LineBasicMaterial({ color: '#f4f7f1', transparent: true, opacity: 0.42 })));
  g.position.x = side * PITCH.halfLength;
  g.rotation.y = side === 1 ? 0 : Math.PI;
  return g;
}
