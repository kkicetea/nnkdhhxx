import { findReachableSameColor } from './reachability';
import { planPickup } from './pickup';
import { currentVehicle, type Color, type GameState, type Pos } from './types';

export interface Hint {
  laneId: number;
  color: Color;
  /** The people this lane would take right now, in boarding order. */
  positions: Pos[];
  /** How many further people are already reachable but wait for a later seat. */
  waiting: number;
}

/**
 * Suggest a useful lane: prefer one that boards the most people immediately.
 * Returns `null` when no lane can do anything.
 */
export function findHint(state: GameState): Hint | null {
  let best: Hint | null = null;

  for (const lane of state.lanes) {
    const vehicle = currentVehicle(lane);
    if (!vehicle || vehicle.state === 'leaving') continue;

    const plan = planPickup(state, lane.id);
    if (!plan || plan.steps.length === 0) continue;

    const seen = new Set(plan.steps.map((p) => `${p.r},${p.c}`));
    const waiting = findReachableSameColor(plan.grid, lane.color).filter(
      (p) => !seen.has(`${p.r},${p.c}`),
    ).length;

    if (!best || plan.steps.length > best.positions.length) {
      best = {
        laneId: lane.id,
        color: lane.color,
        positions: plan.steps,
        waiting,
      };
    }
  }

  return best;
}
