import type { Color, Grid, Pos } from './types';

const DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;

/**
 * Flood fill the empty tiles that can be walked to from the bottom edge.
 *
 * Only empty tiles are traversed: people block the way. This is the "exit"
 * region of the board — the bottom row is the only door.
 */
export function reachableEmptyMask(grid: Grid): boolean[][] {
  const n = grid.length;
  const mask: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const queue: Pos[] = [];

  // 1. every empty tile on the bottom edge is an exit.
  const bottom = n - 1;
  for (let c = 0; c < n; c += 1) {
    if (grid[bottom][c].color === null) {
      mask[bottom][c] = true;
      queue.push({ r: bottom, c });
    }
  }

  // 2. BFS through the empty region (index walk instead of shift()).
  for (let head = 0; head < queue.length; head += 1) {
    const { r, c } = queue[head];
    for (const [dr, dc] of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
      if (mask[nr][nc] || grid[nr][nc].color !== null) continue;
      mask[nr][nc] = true;
      queue.push({ r: nr, c: nc });
    }
  }

  return mask;
}

/**
 * A person can board when it stands on the bottom row, or when one of its four
 * neighbours belongs to the reachable empty region.
 */
export function isPersonReachable(grid: Grid, pos: Pos, mask?: boolean[][]): boolean {
  const n = grid.length;
  const { r, c } = pos;
  if (r === n - 1) return true;

  const open = mask ?? reachableEmptyMask(grid);
  return (
    (r > 0 && open[r - 1][c]) ||
    (r < n - 1 && open[r + 1][c]) ||
    (c > 0 && open[r][c - 1]) ||
    (c < n - 1 && open[r][c + 1])
  );
}

/**
 * All people of `color` that could board right now, ordered bottom-most first
 * and then left-to-right so the board is cleared from the outside in.
 */
export function findReachableSameColor(grid: Grid, color: Color): Pos[] {
  const n = grid.length;
  const mask = reachableEmptyMask(grid);
  const result: Pos[] = [];

  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (grid[r][c].color !== color) continue;
      if (isPersonReachable(grid, { r, c }, mask)) result.push({ r, c });
    }
  }

  result.sort((a, b) => b.r - a.r || a.c - b.c);
  return result;
}

/** Every position that would become reachable for `color` after one boarding. */
export function reachableSetForColor(grid: Grid, color: Color): Pos[] {
  return findReachableSameColor(grid, color);
}
