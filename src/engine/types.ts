/**
 * Core data model for the 颜色小人上车 puzzle.
 *
 * The engine layer is deliberately free of any DOM / canvas dependency so that
 * it can be unit-tested in isolation and reused by another front-end.
 */

export type Color = 'R' | 'Y' | 'B' | 'G' | 'P';

/** Lane order is fixed: red, yellow, blue, green, purple. */
export const COLORS: readonly Color[] = ['R', 'Y', 'B', 'G', 'P'] as const;

export const COLOR_NAMES: Record<Color, string> = {
  R: '红',
  Y: '黄',
  B: '蓝',
  G: '绿',
  P: '紫',
};

export interface Pos {
  r: number;
  c: number;
}

export interface Cell {
  /** `null` means the tile is empty. */
  color: Color | null;
  /** Stable identity, handy for animation bookkeeping. */
  id?: number;
}

export type Grid = Cell[][];

export interface Vehicle {
  id: number;
  color: Color;
  capacity: number;
  passengers: number;
  state: 'waiting' | 'leaving';
}

export interface Lane {
  id: number;
  color: Color;
  /** Vehicles queue in order; `currentIndex` points at the one at the stop. */
  vehicles: Vehicle[];
  currentIndex: number;
}

export type GameStatus = 'playing' | 'won' | 'lost';

export interface GameState {
  levelIndex: number;
  levelName: string;
  n: number;
  grid: Grid;
  lanes: Lane[];
  capacity: number;
  moves: number;
  status: GameStatus;
}

export function createGrid(n: number): Grid {
  return Array.from({ length: n }, () => Array.from({ length: n }, () => ({ color: null }) as Cell));
}

export function cloneGrid(grid: Grid): Grid {
  return grid.map((row) => row.map((cell) => ({ ...cell })));
}

export function currentVehicle(lane: Lane): Vehicle | null {
  return lane.vehicles[lane.currentIndex] ?? null;
}

export function countPeople(grid: Grid): number {
  let total = 0;
  for (const row of grid) {
    for (const cell of row) {
      if (cell.color !== null) total += 1;
    }
  }
  return total;
}

export function countColor(grid: Grid, color: Color): number {
  let total = 0;
  for (const row of grid) {
    for (const cell of row) {
      if (cell.color === color) total += 1;
    }
  }
  return total;
}

export function remainingVehicles(lane: Lane): number {
  return Math.max(0, lane.vehicles.length - lane.currentIndex);
}

export function isColor(value: string): value is Color {
  return (COLORS as readonly string[]).includes(value);
}
