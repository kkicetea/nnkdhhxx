import { clamp } from './theme';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Layout {
  width: number;
  height: number;
  n: number;
  cell: number;
  board: Rect;
  laneArea: { x: number; y: number; w: number; h: number; laneH: number; gap: number; count: number };
  car: { w: number; h: number };
  chip: number;
}

/**
 * Fit the board plus the vehicle lanes into the available box.
 *
 * The board is square and as large as possible; the five lanes below it shrink
 * together with the cells so the whole scene always fits without scrolling.
 */
export function computeLayout(width: number, height: number, n: number, count: number): Layout {
  const padX = clamp(width * 0.04, 10, 26);
  const padY = clamp(height * 0.02, 8, 18);
  const availW = Math.max(160, width - padX * 2);
  const availH = Math.max(220, height - padY * 2);

  let cell = availW / n;
  let laneH = clamp(cell * 1.04, 30, 76);
  let laneGap = clamp(laneH * 0.15, 4, 12);
  let laneTotal = count * laneH + Math.max(0, count - 1) * laneGap;

  // Fixed point: a smaller board means shorter lanes, which frees height for a
  // bigger board again. Iterate (the map is contractive) instead of only
  // shrinking, otherwise wide screens end up with a postage-stamp board.
  for (let pass = 0; pass < 10; pass += 1) {
    const boardGap = clamp(cell * 0.55, 12, 26);
    const maxCell = (availH - laneTotal - boardGap) / n;
    const next = Math.max(10, Math.min(availW / n, maxCell));
    if (Math.abs(next - cell) < 0.4) {
      cell = next;
      break;
    }
    cell = next;
    laneH = clamp(cell * 1.04, 30, 76);
    laneGap = clamp(laneH * 0.15, 4, 12);
    laneTotal = count * laneH + Math.max(0, count - 1) * laneGap;
  }

  laneH = clamp(cell * 1.04, 30, 76);
  laneGap = clamp(laneH * 0.15, 4, 12);
  laneTotal = count * laneH + Math.max(0, count - 1) * laneGap;

  const boardSize = cell * n;
  const boardGap = clamp(cell * 0.55, 12, 26);
  const totalH = boardSize + boardGap + laneTotal;

  const originX = (width - boardSize) / 2;
  const originY = padY + Math.max(0, (availH - totalH) / 2);

  return {
    width,
    height,
    n,
    cell,
    board: { x: originX, y: originY, w: boardSize, h: boardSize },
    laneArea: {
      x: originX,
      y: originY + boardSize + boardGap,
      w: boardSize,
      h: laneTotal,
      laneH,
      gap: laneGap,
      count,
    },
    car: {
      w: Math.min(boardSize * 0.46, laneH * 2.7),
      h: laneH * 0.68,
    },
    chip: Math.min(laneH * 0.56, 34),
  };
}

export function cellRect(layout: Layout, r: number, c: number): Rect {
  return {
    x: layout.board.x + c * layout.cell,
    y: layout.board.y + r * layout.cell,
    w: layout.cell,
    h: layout.cell,
  };
}

export function cellCenter(layout: Layout, r: number, c: number): { x: number; y: number } {
  const rect = cellRect(layout, r, c);
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

export function laneRect(layout: Layout, index: number): Rect {
  const { laneArea } = layout;
  return {
    x: laneArea.x,
    y: laneArea.y + index * (laneArea.laneH + laneArea.gap),
    w: laneArea.w,
    h: laneArea.laneH,
  };
}

export function carRect(layout: Layout, index: number): Rect {
  const lane = laneRect(layout, index);
  const left = lane.x + 14 + layout.chip + 16;
  const right = lane.x + lane.w - 104;
  const w = Math.max(40, Math.min(layout.car.w, right - left));
  const x = left + Math.max(0, (right - left - w) / 2);
  return {
    x,
    y: lane.y + (lane.h - layout.car.h) / 2,
    w,
    h: layout.car.h,
  };
}

/** Rough landing spot inside the current vehicle. */
export function seatPoint(
  layout: Layout,
  index: number,
  slot: number,
  capacity: number,
): { x: number; y: number } {
  const car = carRect(layout, index);
  const t = capacity <= 1 ? 0.5 : slot / Math.max(1, capacity - 1);
  return {
    x: car.x + car.w * (0.6 + 0.3 * t),
    y: car.y + car.h * 0.52,
  };
}

export function laneAt(layout: Layout, x: number, y: number): number {
  const { laneArea } = layout;
  if (x < laneArea.x || x > laneArea.x + laneArea.w) return -1;
  for (let i = 0; i < laneArea.count; i += 1) {
    const rect = laneRect(layout, i);
    if (y >= rect.y && y <= rect.y + rect.h) return i;
  }
  return -1;
}
