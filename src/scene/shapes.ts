import { BufferAttribute, type BufferGeometry, Color, ExtrudeGeometry, Shape, ShapeGeometry, type Path } from 'three';

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const backOut = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2);

/** Gives every point one colour, so parts can be merged into a single mesh. */
export function paint(geometry: BufferGeometry, color: string) {
  const c = new Color(color);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
  return geometry.setAttribute('color', new BufferAttribute(colors, 3));
}

export function rounded<T extends Shape | Path>(path: T, w: number, h: number, r: number) {
  const x = w / 2;
  const y = h / 2;
  path.moveTo(-x + r, -y);
  path.lineTo(x - r, -y);
  path.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  path.lineTo(x, y - r);
  path.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  path.lineTo(-x + r, y);
  path.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(-x, -y + r);
  path.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

/** A flat rounded panel. `crop` picks a part of the picture: [left, bottom, width, height]. */
export function panel(w: number, h: number, r: number, crop = [0, 0, 1, 1]) {
  const g = new ShapeGeometry(rounded(new Shape(), w, h, r), 16);
  const p = g.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = crop[0] + (0.5 + p.getX(i) / w) * crop[2];
    uv[i * 2 + 1] = crop[1] + (0.5 + p.getY(i) / h) * crop[3];
  }
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  return g;
}

export function slab(w: number, h: number, depth: number, r: number) {
  const bevel = 0.04;
  const g = new ExtrudeGeometry(rounded(new Shape(), w - bevel * 2, h - bevel * 2, r), {
    depth: depth - bevel * 2,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 20,
  });
  return g.translate(0, 0, -depth / 2 + bevel);
}
