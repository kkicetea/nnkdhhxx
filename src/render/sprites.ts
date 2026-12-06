import { PALETTES, UI, type Palette } from './theme';

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

interface Part {
  x: number;
  y: number;
  w: number;
  h: number;
  tone: 'light' | 'base' | 'dark';
  /** Outline expansion towards left / top / right / bottom, in sprite units. */
  outline: [number, number, number, number];
}

/** The little person is a 12×13 "pixel" sprite; `size` is the tile size. */
const SPRITE_W = 12;
const SPRITE_H = 13;

const PARTS: Part[] = [
  { x: 3, y: 1, w: 6, h: 3, tone: 'light', outline: [1, 1, 1, 1] }, // head
  { x: 3, y: 5, w: 6, h: 4, tone: 'base', outline: [1, 1, 1, 1] }, // torso (neck gap above)
  { x: 2, y: 6, w: 1, h: 3, tone: 'dark', outline: [1, 1, 1, 1] }, // left arm
  { x: 9, y: 6, w: 1, h: 3, tone: 'dark', outline: [1, 1, 1, 1] }, // right arm
  { x: 3, y: 9, w: 2, h: 3, tone: 'dark', outline: [1, 1, 0, 1] }, // left leg
  { x: 7, y: 9, w: 2, h: 3, tone: 'dark', outline: [0, 1, 1, 1] }, // right leg
];

const EYES = [
  [4, 2],
  [7, 2],
] as const;

export function drawPerson(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  palette: Palette,
  alpha = 1,
  bob = 0,
): void {
  const unit = Math.max(1, Math.floor(size / 14));
  const ox = Math.round(cx - (unit * SPRITE_W) / 2);
  const oy = Math.round(cy - (unit * SPRITE_H) / 2 + bob);

  ctx.save();
  ctx.globalAlpha *= alpha;

  // 1px silhouette so the sprite reads on any tile colour.
  ctx.fillStyle = UI.ink;
  for (const part of PARTS) {
    const [l, t, r, b] = part.outline;
    ctx.fillRect(
      ox + (part.x - l) * unit,
      oy + (part.y - t) * unit,
      (part.w + l + r) * unit,
      (part.h + t + b) * unit,
    );
  }

  for (const part of PARTS) {
    ctx.fillStyle = palette[part.tone];
    ctx.fillRect(ox + part.x * unit, oy + part.y * unit, part.w * unit, part.h * unit);
  }

  ctx.fillStyle = UI.ink;
  for (const [ex, ey] of EYES) {
    ctx.fillRect(ox + ex * unit, oy + ey * unit, unit, unit);
  }

  ctx.restore();
}

export const PALETTE_LIST = PALETTES;

/** Side-view pixel bus/van painted in the lane colour. */
export function drawCar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  palette: Palette,
  capacity: number,
  passengers: number,
  alpha = 1,
): void {
  const bodyY = y + h * 0.3;
  const bodyH = h * 0.5;
  const line = Math.max(1.5, h * 0.05);

  ctx.save();
  ctx.globalAlpha *= alpha;

  // ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h * 0.9, w * 0.44, h * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();

  // cabin
  ctx.fillStyle = palette.dark;
  ctx.strokeStyle = UI.ink;
  ctx.lineWidth = line;
  roundRect(ctx, x + w * 0.07, y + h * 0.04, w * 0.52, h * 0.36, h * 0.12);
  ctx.fill();
  ctx.stroke();

  // windows
  ctx.fillStyle = 'rgba(207, 230, 255, 0.86)';
  roundRect(ctx, x + w * 0.11, y + h * 0.1, w * 0.2, h * 0.2, h * 0.05);
  ctx.fill();
  roundRect(ctx, x + w * 0.36, y + h * 0.1, w * 0.18, h * 0.2, h * 0.05);
  ctx.fill();

  // body
  ctx.fillStyle = palette.base;
  roundRect(ctx, x, bodyY, w, bodyH, h * 0.14);
  ctx.fill();
  ctx.stroke();

  // body highlight strip
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  roundRect(ctx, x + w * 0.03, bodyY + h * 0.05, w * 0.94, h * 0.06, h * 0.03);
  ctx.fill();

  // headlight
  ctx.fillStyle = '#ffe9a8';
  roundRect(ctx, x + w * 0.925, bodyY + bodyH * 0.18, w * 0.05, bodyH * 0.24, h * 0.03);
  ctx.fill();

  // wheels
  for (const wx of [0.24, 0.76]) {
    ctx.fillStyle = UI.ink;
    ctx.beginPath();
    ctx.arc(x + w * wx, y + h * 0.82, h * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#33405e';
    ctx.beginPath();
    ctx.arc(x + w * wx, y + h * 0.82, h * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }

  // seat pips
  const gap = Math.max(2, h * 0.035);
  const areaX = x + w * 0.56;
  const areaW = w * 0.38;
  const maxPip = Math.min(h * 0.19, (areaW - gap * Math.max(0, capacity - 1)) / Math.max(1, capacity));
  const pip = Math.max(4, maxPip);
  const totalW = pip * capacity + gap * Math.max(0, capacity - 1);
  let px = areaX + (areaW - totalW) / 2;
  const py = bodyY + bodyH * 0.52;
  for (let i = 0; i < capacity; i += 1) {
    const filled = i < passengers;
    ctx.fillStyle = filled ? '#ffffff' : 'rgba(0, 0, 0, 0.38)';
    roundRect(ctx, px, py, pip, pip, pip * 0.28);
    ctx.fill();
    px += pip + gap;
  }

  ctx.restore();
}

export function drawColorChip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  palette: Palette,
): void {
  ctx.save();
  ctx.fillStyle = palette.base;
  roundRect(ctx, x, y, size, size, size * 0.28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  roundRect(ctx, x + size * 0.18, y + size * 0.16, size * 0.64, size * 0.16, size * 0.08);
  ctx.fill();
  ctx.restore();
}
