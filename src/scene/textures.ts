import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { PITCH } from './physics';

const CHALK = '#f4f7f1';
/** The size of the pitch markings, with room for the outer lines. */
export const MARKINGS = { w: PITCH.halfLength * 2 + 0.4, d: PITCH.halfWidth * 2 + 0.4 };

/** Small seeded generator so the chalk looks the same on every visit. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finish(canvas: HTMLCanvasElement, anisotropy: number) {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

/** Knocks specks out of whatever is drawn, the way chalk misses the dips in cloth. */
function wear(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, size: number) {
  const rnd = seeded(77);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < amount; i++) {
    ctx.globalAlpha = 0.08 + rnd() * 0.3;
    const s = (0.8 + rnd() * 1.8) * size;
    ctx.fillRect(rnd() * w, rnd() * h, s, s);
  }
  ctx.restore();
}

/** Tileable woven cloth, used for colour variation and as a bump map. */
export function clothTexture(anisotropy: number) {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(s, s);
  const rnd = seeded(5);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const weave = x % 4 < 2 === y % 4 < 2 ? 10 : -10;
      const v = 226 + weave + (rnd() - 0.5) * 34;
      const i = (y * s + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = finish(canvas, anisotropy);
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

/** Mown stripes and pitch markings, laid over the cloth. `px` is how many pixels one unit gets. */
export function markingsTexture(anisotropy: number, px: number) {
  const canvas = document.createElement('canvas');
  canvas.width = MARKINGS.w * px;
  canvas.height = MARKINGS.d * px;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(px, px);
  const { halfLength: L, halfWidth: W } = PITCH;

  ctx.fillStyle = 'rgba(255,255,255,0.055)';
  const bands = 12;
  for (let i = 0; i < bands; i += 2) ctx.fillRect(-L + (i * 2 * L) / bands, -W, (2 * L) / bands, 2 * W);

  ctx.strokeStyle = CHALK;
  ctx.fillStyle = CHALK;
  ctx.lineWidth = 0.055;
  ctx.globalAlpha = 0.8;
  ctx.strokeRect(-L, -W, 2 * L, 2 * W);
  ctx.beginPath();
  ctx.moveTo(0, -W);
  ctx.lineTo(0, W);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 1.4, 0, Math.PI * 2);
  ctx.stroke();
  dot(ctx, 0, 0);
  for (const s of [-1, 1]) {
    ctx.strokeRect(s === -1 ? -L : L - 2.5, -3.1, 2.5, 6.2);
    ctx.strokeRect(s === -1 ? -L : L - 0.85, -1.45, 0.85, 2.9);
    dot(ctx, s * (L - 1.7), 0);
    // Only the part outside the box. Safari can ignore a clip here and show the whole circle.
    const middle = s === -1 ? 0 : Math.PI;
    const reach = Math.acos((2.5 - 1.7) / 1.4);
    ctx.beginPath();
    ctx.arc(s * (L - 1.7), 0, 1.4, middle - reach, middle + reach);
    ctx.stroke();
    for (const t of [-1, 1]) {
      const from = s === -1 ? (t === -1 ? 0 : -Math.PI / 2) : t === -1 ? Math.PI / 2 : Math.PI;
      ctx.beginPath();
      ctx.arc(s * L, t * W, 0.3, from, from + Math.PI / 2);
      ctx.stroke();
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  wear(ctx, canvas.width, canvas.height, 26000, px / 200);
  return finish(canvas, anisotropy);
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.beginPath();
  ctx.arc(x, y, 0.075, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * The name in chalk. Letters are stretched away from the camera, the same trick
 * used for pitch-side adverts, so they look right from a low angle.
 */
export async function nameTexture(lines: string[], boxW: number, boxH: number, anisotropy: number, sharp: number) {
  const font = "800 expanded 400px 'Archivo Variable', sans-serif";
  await document.fonts.load(font, lines.join(''));
  const px = Math.min(sharp, 2600 / Math.max(boxW, boxH));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(boxW * px);
  canvas.height = Math.round(boxH * px);
  const ctx = canvas.getContext('2d')!;
  ctx.font = font;
  ctx.fillStyle = CHALK;
  ctx.textBaseline = 'alphabetic';
  const gap = canvas.height * 0.085;
  const lineH = (canvas.height - gap * (lines.length - 1)) / lines.length;
  lines.forEach((line, i) => {
    const m = ctx.measureText(line);
    const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    ctx.save();
    ctx.translate(0, i * (lineH + gap));
    ctx.scale(canvas.width / w, lineH / h);
    ctx.fillText(line, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
    ctx.restore();
  });
  wear(ctx, canvas.width, canvas.height, 42000, px / 190);
  return finish(canvas, anisotropy);
}

/** White ball with dark patches. */
export function ballTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#0c1f17';
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 5; i++) {
      const x = (i + (row % 2) * 0.5) * 51.2 + 12;
      const y = 26 + row * 38;
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
        ctx.lineTo(x + Math.cos(a) * 11, y + Math.sin(a) * 10);
      }
      ctx.fill();
    }
  }
  ctx.fillRect(0, 0, 256, 7);
  ctx.fillRect(0, 121, 256, 7);
  return finish(canvas, 4);
}
