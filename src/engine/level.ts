import {
  isColor,
  type Cell,
  type Color,
  type GameState,
  type Grid,
  type Lane,
} from './types';

/** JSON shape of a level file (see `src/levels/*.json`). */
export interface LevelConfig {
  name?: string;
  n: number;
  /** Rows of `n` characters. `.` or space = empty, R/Y/B/G/P = person. */
  grid: string[];
  capacity: number;
  /** One entry per lane, in bottom-bar order. */
  lanes: Array<{ color: Color; vehicleCount: number }>;
}

const EMPTY_CHARS = new Set(['.', ' ', '·']);

function toGrid(rows: string[], n: number, label: string): Grid {
  if (rows.length !== n) {
    throw new Error(`${label}: expected ${n} grid rows, got ${rows.length}`);
  }

  return rows.map((row, r) => {
    const cells: Cell[] = [];
    const chars = [...row.replace(/\s+$/u, '')];
    if (chars.length !== n) {
      throw new Error(`${label}: row ${r} must be ${n} characters wide, got ${chars.length} ("${row}")`);
    }
    chars.forEach((char, c) => {
      if (EMPTY_CHARS.has(char)) {
        cells.push({ color: null });
        return;
      }
      if (!isColor(char)) {
        throw new Error(`${label}: unknown tile "${char}" at row ${r}, column ${c}`);
      }
      cells.push({ color: char });
    });
    return cells;
  });
}

/**
 * Turn a level description into a playable state.
 * Throws with a readable message when the level is malformed.
 *
 * Note: a level whose lanes cannot seat all of its people is *valid* but
 * guaranteed to end in a deadlock — use `seatShortfall` (or the level tests)
 * to catch that before shipping it.
 */
export function parseLevel(config: LevelConfig, levelIndex = 0): GameState {
  const label = `level ${config.name ?? levelIndex + 1}`;
  const n = config.n;

  if (!Number.isInteger(n) || n < 3 || n > 16) {
    throw new Error(`${label}: n must be an integer between 3 and 16`);
  }
  if (!Number.isInteger(config.capacity) || config.capacity < 1 || config.capacity > 8) {
    throw new Error(`${label}: capacity must be an integer between 1 and 8`);
  }
  if (!Array.isArray(config.lanes) || config.lanes.length === 0) {
    throw new Error(`${label}: at least one lane is required`);
  }

  const grid = toGrid(config.grid, n, label);
  const seen = new Set<Color>();
  for (const lane of config.lanes) {
    if (!isColor(lane.color)) throw new Error(`${label}: invalid lane colour "${lane.color}"`);
    if (seen.has(lane.color)) throw new Error(`${label}: duplicate lane colour "${lane.color}"`);
    if (!Number.isInteger(lane.vehicleCount) || lane.vehicleCount < 0) {
      throw new Error(`${label}: vehicleCount for ${lane.color} must be a non-negative integer`);
    }
    seen.add(lane.color);
  }

  let vehicleId = 1;
  const lanes: Lane[] = config.lanes.map((entry, index) => {
    const vehicles = Array.from({ length: entry.vehicleCount }, () => ({
      id: vehicleId++,
      color: entry.color,
      capacity: config.capacity,
      passengers: 0,
      state: 'waiting' as const,
    }));
    return { id: index, color: entry.color, vehicles, currentIndex: 0 };
  });

  return {
    levelIndex,
    levelName: config.name ?? `关卡 ${levelIndex + 1}`,
    n,
    grid,
    lanes,
    capacity: config.capacity,
    moves: 0,
    status: 'playing',
  };
}

/** Colours with more people than their lane can ever carry. */
export function seatShortfall(state: GameState): Color[] {
  const counts = countColors(state.grid);
  return state.lanes
    .filter((lane) => counts[lane.color] > lane.vehicles.length * state.capacity)
    .map((lane) => lane.color);
}

export function countColors(grid: Grid): Record<Color, number> {
  const counts = { R: 0, Y: 0, B: 0, G: 0, P: 0 } as Record<Color, number>;
  for (const row of grid) {
    for (const cell of row) {
      if (cell.color) counts[cell.color] += 1;
    }
  }
  return counts;
}
