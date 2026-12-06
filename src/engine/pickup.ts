import { findReachableSameColor } from './reachability';
import { cloneGrid, currentVehicle, type Color, type GameState, type Grid, type Pos } from './types';

/** A fully worked-out boarding run: what a lane click will do. */
export interface PickupPlan {
  laneId: number;
  vehicleId: number;
  color: Color;
  capacity: number;
  /** Passengers already aboard before the run starts. */
  startPassengers: number;
  /** Boarding order, one entry per person. */
  steps: Pos[];
  endPassengers: number;
  /** True when the run fills the vehicle and it will drive off. */
  fills: boolean;
  /** Grid after every step has been applied (handy for previews and tests). */
  grid: Grid;
}

/**
 * Compute — without touching the live state — everything that happens when the
 * player taps a lane:
 *
 *   find same-colour reachable people -> remove -> recompute -> repeat
 *
 * until the vehicle is full or nothing else can board.
 *
 * Returns `null` when the lane has no vehicle available.
 */
export function planPickup(state: GameState, laneId: number): PickupPlan | null {
  const lane = state.lanes[laneId];
  if (!lane) return null;

  const vehicle = currentVehicle(lane);
  if (!vehicle || vehicle.state === 'leaving') return null;
  if (vehicle.passengers >= vehicle.capacity) return null;

  const grid = cloneGrid(state.grid);
  const steps: Pos[] = [];
  let passengers = vehicle.passengers;

  while (passengers < vehicle.capacity) {
    const candidates = findReachableSameColor(grid, vehicle.color);
    if (candidates.length === 0) break;

    // Already sorted bottom-most first: peel the board from the outside in.
    const target = candidates[0];
    grid[target.r][target.c].color = null;
    steps.push(target);
    passengers += 1;
  }

  return {
    laneId,
    vehicleId: vehicle.id,
    color: vehicle.color,
    capacity: vehicle.capacity,
    startPassengers: vehicle.passengers,
    steps,
    endPassengers: passengers,
    fills: passengers >= vehicle.capacity,
    grid,
  };
}

/** Lanes that would board at least one person right now. */
export function pickableLanes(state: GameState): number[] {
  return state.lanes
    .filter((lane) => {
      const plan = planPickup(state, lane.id);
      return plan !== null && plan.steps.length > 0;
    })
    .map((lane) => lane.id);
}
