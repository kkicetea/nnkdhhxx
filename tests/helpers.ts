import {
  currentVehicle,
  evaluateEnd,
  parseLevel,
  pickableLanes,
  planPickup,
  type Color,
  type GameState,
  type LevelConfig,
} from '../src/engine';

/** Small helper for building a throwaway level in tests. */
export function makeLevel(
  rows: string[],
  lanes: Array<{ color: Color; count: number }>,
  capacity = 3,
): LevelConfig {
  return {
    name: 'test',
    n: rows.length,
    capacity,
    grid: rows,
    lanes: lanes.map((lane) => ({ color: lane.color, vehicleCount: lane.count })),
  };
}

export function makeState(
  rows: string[],
  lanes: Array<{ color: Color; count: number }>,
  capacity = 3,
): GameState {
  return parseLevel(makeLevel(rows, lanes, capacity));
}

/**
 * Synchronous twin of `GameController.selectLane`: applies a boarding run and
 * advances the queue without any animation. Keeps engine tests timer-free.
 */
export function applyPlan(state: GameState, laneId: number): boolean {
  if (state.status !== 'playing') return false;

  const plan = planPickup(state, laneId);
  if (!plan || plan.steps.length === 0) return false;

  const lane = state.lanes[laneId];
  const vehicle = lane.vehicles[lane.currentIndex];

  for (const pos of plan.steps) {
    state.grid[pos.r][pos.c].color = null;
    vehicle.passengers += 1;
  }

  state.moves += 1;

  if (vehicle.passengers >= vehicle.capacity) {
    vehicle.state = 'leaving';
    lane.currentIndex += 1;
    const next = currentVehicle(lane);
    if (next) next.state = 'waiting';
  }

  const result = evaluateEnd(state);
  if (result) state.status = result;

  return true;
}

/** Tiny deterministic PRNG so level solvability checks are reproducible. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Try to clear a level with random lane choices.
 * Finding one winning line is enough to prove the level is solvable.
 */
export function randomSolve(original: GameState, seed: number): boolean {
  const rng = mulberry32(seed);
  const state = structuredClone(original);

  for (let step = 0; step < 600; step += 1) {
    if (state.status === 'won') return true;
    if (state.status !== 'playing') return false;

    const options = pickableLanes(state);
    if (options.length === 0) return false;

    const laneId = options[Math.floor(rng() * options.length)];
    if (!applyPlan(state, laneId)) return false;
  }

  return state.status === 'won';
}

export function isSolvable(state: GameState, attempts = 200): boolean {
  for (let i = 0; i < attempts; i += 1) {
    if (randomSolve(state, 0x9e3779b9 ^ (i * 2654435761))) return true;
  }
  return false;
}
