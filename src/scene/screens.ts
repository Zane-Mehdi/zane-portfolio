import { CanvasTexture, SRGBColorSpace } from 'three';
import { COLORS } from './kit';

type Draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

/** A canvas-backed interface that can be redrawn when its content changes. */
export class ScreenTexture extends CanvasTexture {
  private ctx: CanvasRenderingContext2D;

  constructor(
    private w: number,
    private h: number,
    anisotropy: number,
    private paint: Draw,
  ) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    super(canvas);
    this.ctx = canvas.getContext('2d')!;
    this.colorSpace = SRGBColorSpace;
    this.anisotropy = anisotropy;
    this.redraw();
  }

  redraw() {
    this.ctx.clearRect(0, 0, this.w, this.h);
    this.paint(this.ctx, this.w, this.h);
    this.needsUpdate = true;
  }
}

function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  { color = COLORS.ink as string, weight = 700, wide = false, align = 'left' as CanvasTextAlign } = {},
) {
  ctx.font = `${weight} ${wide ? 'expanded ' : ''}${size}px 'Archivo Variable', sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function statusBar(ctx: CanvasRenderingContext2D, w: number, time: string, color: string) {
  text(ctx, time, w * 0.1, 58, 34, { color, weight: 650 });
  box(ctx, w * 0.82, 44, 62, 30, 8, color);
}

export const drawMatch =
  (score: { home: number; away: number }): Draw =>
  (ctx, w, h) => {
    const purple = '#37003c';
    box(ctx, 0, 0, w, h, 0, COLORS.turf);
    box(ctx, 0, 0, w, h * 0.205, 0, '#00ff85');
    statusBar(ctx, w, '15:42', purple);
    const y = h * 0.118;
    box(ctx, w * 0.12, y - 44, 88, 88, 44, purple);
    box(ctx, w * 0.12 + 12, y - 32, 64, 64, 32, '#ffffff');
    box(ctx, w * 0.88 - 88, y - 44, 88, 88, 44, '#e90052');
    text(ctx, `${score.home} – ${score.away}`, w / 2, y, 128, {
      wide: true,
      weight: 800,
      align: 'center',
      color: purple,
    });
    text(ctx, 'Live, second half', w / 2, y + 100, 40, { align: 'center', weight: 650, color: purple });
  };

/** An empty phone screen, for worlds that need no words. */
export const drawPlain =
  (background: string, ink: string): Draw =>
  (ctx, w, h) => {
    box(ctx, 0, 0, w, h, 0, background);
    statusBar(ctx, w, '14:20', ink);
  };

/** The share of a laptop screen taken by the browser's own bar. */
export const BROWSER = 0.062;

export const drawBrowser: Draw = (ctx, w, h) => {
  const bar = h * BROWSER;
  box(ctx, 0, 0, w, bar, 0, '#e4e8ef');
  ['#ff6b5e', '#ffc542', '#35c56a'].forEach((c, i) => box(ctx, 30 + i * 32, bar / 2 - 9, 18, 18, 9, c));
  box(ctx, w * 0.24, bar * 0.2, w * 0.52, bar * 0.6, bar * 0.3, '#ffffff');
};

export const drawRace =
  (lap: () => number, order: () => { name: string; color: string }[]): Draw =>
  (ctx, w, h) => {
    box(ctx, 0, 0, w, h, 0, '#070a2e');
    drawBrowser(ctx, w, h);
    const y = h * 0.13;
    text(ctx, `Lap ${lap()}`, w * 0.04, y, 66, { color: '#ffffff', wide: true, weight: 800 });
    order()
      .slice(0, 4)
      .forEach((driver, i) => {
        const x = w * (0.31 + i * 0.165);
        box(ctx, x, y - 32, w * 0.153, 64, 18, i ? '#1b2060' : '#ffffff');
        box(ctx, x + 14, y - 17, 34, 34, 10, driver.color === '#ffffff' && !i ? '#c3cede' : driver.color);
        text(ctx, driver.name, x + 62, y + 2, 38, { color: i ? '#ffffff' : '#070a2e' });
      });
  };

export const drawCricket =
  (state: () => { runs: number; balls: number }): Draw =>
  (ctx, w, h) => {
    const { runs, balls } = state();
    box(ctx, 0, 0, w, h, 0, '#0f6540');
    box(ctx, 0, 0, w, h * 0.2, 0, '#242424');
    drawBrowser(ctx, w, h);
    const y = h * 0.132;
    text(ctx, `${runs} for 3`, w * 0.04, y, 70, { wide: true, weight: 800, color: '#ffffff' });
    text(ctx, `Ball ${balls} of 100`, w * 0.96, y, 42, { weight: 650, color: '#ffffff', align: 'right' });
    box(ctx, w * 0.42, y - 11, w * 0.32, 22, 11, '#4d4d4d');
    box(ctx, w * 0.42, y - 11, w * 0.32 * (balls / 100), 22, 11, '#ff0082');
  };
