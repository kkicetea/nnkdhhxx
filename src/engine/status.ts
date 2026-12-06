import { planPickup } from './pickup';
import { currentVehicle, type GameState, type Grid } from './types';

/** Win as soon as every tile is empty. */
export function isWin(grid: Grid): boolean {
  return grid.every((row) => row.every((cell) => cell.color === null));
}

export function hasLeavingVehicle(state: GameState): boolean {
  return state.lanes.some((lane) => currentVehicle(lane)?.state === 'leaving');
}

/**
 * Nobody can board any more while people remain on the board.
 *
 * Must be evaluated only after the boarding / drive-away animations settle,
 * otherwise a vehicle mid-exit could look like a dead end.
 */
export function isDeadlock(state: GameState): boolean {
  if (isWin(state.grid)) return false;
  if (hasLeavingVehicle(state)) return false;

  for (const lane of state.lanes) {
    const vehicle = currentVehicle(lane);
    if (!vehicle) continue; // lane exhausted: no seats left
    if (vehicle.passengers >= vehicle.capacity) continue; // full, about to leave
    if (planPickup(state, lane.id)?.steps.length) return false;
  }

  return true;
}

/** Win is checked first: clearing the last tile must never count as a loss. */
export function evaluateEnd(state: GameState): 'won' | 'lost' | null {
  if (isWin(state.grid)) return 'won';
  if (isDeadlock(state)) return 'lost';
  return null;
}
