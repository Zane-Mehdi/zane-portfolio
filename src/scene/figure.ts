import {
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  LatheGeometry,
  SphereGeometry,
  SplineCurve,
  Vector2,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface Kit {
  shirt: string;
  shorts: string;
  socks: string;
  base: string;
  rim: string;
  /** Long trousers. Bare legs when left out. */
  trousers?: string;
}

function paint(geometry: BufferGeometry, color: string) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const c = new Color(color);
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
  g.setAttribute('color', new BufferAttribute(colors, 3));
  return g;
}

/** A moulded flick-football player on a weighted, domed base. Origin sits on the cloth. */
export function createFigure(kit: Kit, skin: string, hair: string) {
  const dome = [
    [0, 0],
    [0.24, 0],
    [0.305, 0.035],
    [0.32, 0.075],
    [0.3, 0.12],
    [0.22, 0.17],
    [0.1, 0.2],
    [0, 0.205],
  ].map(([x, y]) => new Vector2(x, y));
  const profile = [dome[0], ...new SplineCurve(dome.slice(1)).getPoints(22)];

  const leg = (x: number) => new CapsuleGeometry(0.05, 0.22, 4, 10).translate(x, 0.36, 0);
  const sock = (x: number) => new CapsuleGeometry(0.056, 0.09, 4, 10).translate(x, 0.27, 0);
  const arm = (side: number) =>
    new CapsuleGeometry(0.042, 0.24, 4, 10).rotateZ(side * 0.32).translate(side * 0.195, 0.74, 0);
  const sleeve = (side: number) =>
    new CapsuleGeometry(0.056, 0.08, 4, 10).rotateZ(side * 0.32).translate(side * 0.172, 0.82, 0);

  const parts = [
    paint(new LatheGeometry(profile, 48), kit.base),
    paint(new CylinderGeometry(0.325, 0.325, 0.045, 40, 1, true).translate(0, 0.075, 0), kit.rim),
    paint(leg(-0.068), kit.trousers ?? skin),
    paint(leg(0.068), kit.trousers ?? skin),
    paint(sock(-0.068), kit.socks),
    paint(sock(0.068), kit.socks),
    paint(new CapsuleGeometry(0.105, 0.06, 6, 16).scale(1.18, 1, 0.82).translate(0, 0.55, 0), kit.shorts),
    paint(new CapsuleGeometry(0.115, 0.17, 6, 18).scale(1.22, 1, 0.78).translate(0, 0.76, 0), kit.shirt),
    paint(arm(-1), skin),
    paint(arm(1), skin),
    paint(sleeve(-1), kit.shirt),
    paint(sleeve(1), kit.shirt),
    paint(new CylinderGeometry(0.045, 0.05, 0.08, 12).translate(0, 0.96, 0), skin),
    paint(new SphereGeometry(0.105, 20, 16).scale(0.92, 1.08, 0.96).translate(0, 1.07, 0), skin),
    paint(
      new SphereGeometry(0.112, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52)
        .scale(0.95, 1.06, 1)
        .rotateX(-0.28)
        .translate(0, 1.085, -0.008),
      hair,
    ),
  ];
  return mergeGeometries(parts)!;
}
