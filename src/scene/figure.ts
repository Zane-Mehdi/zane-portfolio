import { CapsuleGeometry, CylinderGeometry, LatheGeometry, SphereGeometry, SplineCurve, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from './shapes';

export interface Kit {
  shirt: string;
  shorts: string;
  socks: string;
  base: string;
  rim: string;
  /** Long trousers. Bare legs when left out. */
  trousers?: string;
}

/**
 * A moulded flick-football player on a weighted, domed base. Origin sits on the cloth.
 * `detail` is 1 up close. Small players look the same with less, and there can be 44 of them.
 */
export function createFigure(kit: Kit, skin: string, hair: string, detail: number) {
  const n = (count: number) => Math.max(3, Math.round(count * detail));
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
  const profile = [dome[0], ...new SplineCurve(dome.slice(1)).getPoints(n(22))];

  const leg = (x: number) => new CapsuleGeometry(0.05, 0.22, n(4), n(10)).translate(x, 0.36, 0);
  const sock = (x: number) => new CapsuleGeometry(0.056, 0.09, n(4), n(10)).translate(x, 0.27, 0);
  const arm = (side: number) =>
    new CapsuleGeometry(0.042, 0.24, n(4), n(10)).rotateZ(side * 0.32).translate(side * 0.195, 0.74, 0);
  const sleeve = (side: number) =>
    new CapsuleGeometry(0.056, 0.08, n(4), n(10)).rotateZ(side * 0.32).translate(side * 0.172, 0.82, 0);

  const parts = [
    paint(new LatheGeometry(profile, n(48)), kit.base),
    paint(new CylinderGeometry(0.325, 0.325, 0.045, n(40), 1, true).translate(0, 0.075, 0), kit.rim),
    paint(leg(-0.068), kit.trousers ?? skin),
    paint(leg(0.068), kit.trousers ?? skin),
    paint(sock(-0.068), kit.socks),
    paint(sock(0.068), kit.socks),
    paint(new CapsuleGeometry(0.105, 0.06, n(6), n(16)).scale(1.18, 1, 0.82).translate(0, 0.55, 0), kit.shorts),
    paint(new CapsuleGeometry(0.115, 0.17, n(6), n(18)).scale(1.22, 1, 0.78).translate(0, 0.76, 0), kit.shirt),
    paint(arm(-1), skin),
    paint(arm(1), skin),
    paint(sleeve(-1), kit.shirt),
    paint(sleeve(1), kit.shirt),
    paint(new CylinderGeometry(0.045, 0.05, 0.08, n(12)).translate(0, 0.96, 0), skin),
    paint(new SphereGeometry(0.105, n(20), n(16)).scale(0.92, 1.08, 0.96).translate(0, 1.07, 0), skin),
    paint(
      new SphereGeometry(0.112, n(20), n(12), 0, Math.PI * 2, 0, Math.PI * 0.52)
        .scale(0.95, 1.06, 1)
        .rotateX(-0.28)
        .translate(0, 1.085, -0.008),
      hair,
    ),
  ];
  return mergeGeometries(parts)!;
}
