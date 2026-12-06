import { describe, expect, it } from 'vitest';
import {
  currentVehicle,
  findReachableSameColor,
  isDeadlock,
  isWin,
  parseLevel,
  planPickup,
  seatShortfall,
  type GameState,
} from '../src/engine';
import { GameController } from '../src/game/controller';
import type { GameView } from '../src/game/view';
import { applyPlan, makeLevel, makeState } from './helpers';

describe('exit rule / reachability', () => {
  it('picks people standing on the bottom row first, left to right', () => {
    const state = makeState(['...', 'RRR', 'RRR'], [{ color: 'R', count: 2 }], 2);
    const plan = planPickup(state, 0);
    expect(plan?.steps).toEqual([
      { r: 2, c: 0 },
      { r: 2, c: 1 },
    ]);
  });

  it('treats people as walls: an enclosed red is unreachable behind blue', () => {
    const state = makeState(
      ['R.R', 'BBB', 'B.B'],
      [
        { color: 'R', count: 1 },
        { color: 'B', count: 2 },
      ],
      3,
    );

    expect(findReachableSameColor(state.grid, 'R')).toHaveLength(0);
    expect(findReachableSameColor(state.grid, 'B').length).toBeGreaterThan(0);

    // clear every blue: the pocket above opens up
    applyPlan(state, 1);
    applyPlan(state, 1);

    expect(state.grid.flat().filter((cell) => cell.color === 'B')).toHaveLength(0);
    expect(findReachableSameColor(state.grid, 'R').length).toBeGreaterThan(0);
  });
});

describe('boarding plan', () => {
  it('chains unlocks inside a single click', () => {
    const state = makeState(['RRR', 'RRR', '.R.'], [{ color: 'R', count: 3 }], 3);

    const before = findReachableSameColor(state.grid, 'R');
    expect(before.some((pos) => pos.r === 1 && pos.c === 1)).toBe(false);

    const plan = planPickup(state, 0);
    expect(plan).not.toBeNull();
    expect(plan!.steps).toHaveLength(3);
    // the middle of the second row was walled in and got freed mid-run
    expect(plan!.steps).toContainEqual({ r: 1, c: 1 });
    expect(plan!.grid[1][1].color).toBeNull();
  });

  it('caps a run at the vehicle capacity', () => {
    const state = makeState(['...', 'RRR', 'RRR'], [{ color: 'R', count: 1 }], 4);
    const plan = planPickup(state, 0);
    expect(plan!.steps).toHaveLength(4);
    expect(plan!.fills).toBe(true);
  });

  it('returns null when the lane is out of vehicles', () => {
    const state = makeState(['...', '...', 'R..'], [{ color: 'R', count: 0 }], 3);
    expect(planPickup(state, 0)).toBeNull();
  });
});

describe('vehicle queue', () => {
  it('drives off when full and moves the next car to the stop', () => {
    const state = makeState(['...', '...', 'RRR'], [{ color: 'R', count: 2 }], 2);

    expect(applyPlan(state, 0)).toBe(true);
    const lane = state.lanes[0];
    expect(lane.currentIndex).toBe(1);
    expect(lane.vehicles[0].state).toBe('leaving');
    expect(lane.vehicles[0].passengers).toBe(2);
    expect(lane.vehicles[1].passengers).toBe(0);
  });

  it('waits with a partial load and keeps the seats', () => {
    const state = makeState(['...', '...', 'R.B'], [
      { color: 'R', count: 1 },
      { color: 'B', count: 1 },
    ]);
    state.capacity = 3;

    applyPlan(state, 0);
    const lane = state.lanes[0];
    expect(lane.currentIndex).toBe(0);
    const vehicle = currentVehicle(lane)!;
    expect(vehicle.passengers).toBe(1);
    expect(vehicle.state).toBe('waiting');

    // switching lanes does not lose the passenger
    applyPlan(state, 1);
    expect(lane.vehicles[0].passengers).toBe(1);
  });
});

describe('end of game', () => {
  it('loses when people remain and no vehicle can take them', () => {
    // one car for four people: after it drives off the rest are stranded
    const state = makeState(['RR.', 'RR.', '...'], [{ color: 'R', count: 1 }], 2);

    expect(isWin(state.grid)).toBe(false);
    expect(isDeadlock(state)).toBe(false);

    applyPlan(state, 0); // only reachable pair boards, lane is now empty
    expect(currentVehicle(state.lanes[0])).toBeNull();
    expect(state.status).toBe('lost');
    expect(isDeadlock(state)).toBe(true);
  });

  it('wins on the last tile, even when the lane just went empty', () => {
    const state = makeState(['R..', 'R..', 'R..'], [{ color: 'R', count: 1 }], 3);

    applyPlan(state, 0);
    expect(isWin(state.grid)).toBe(true);
    expect(state.status).toBe('won');
    expect(isDeadlock(state)).toBe(false);
  });
});

class StubView implements GameView {
  hops = 0;
  sync(): void {
    /* nothing to paint */
  }
  hopPerson(): Promise<void> {
    this.hops += 1;
    return new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  departVehicle(): Promise<void> {
    return Promise.resolve();
  }
  enterVehicle(): Promise<void> {
    return Promise.resolve();
  }
  flashLane(): void {
    /* no-op */
  }
  showHint(): void {
    /* no-op */
  }
}

describe('input lock', () => {
  it('ignores taps while a boarding run is animating', async () => {
    const view = new StubView();
    const controller = new GameController(
      makeLevel(['...', '...', 'RRR'], [{ color: 'R', count: 3 }], 3),
      view,
      () => undefined,
    );

    const first = controller.selectLane(0);
    const second = await controller.selectLane(0);

    expect(second).toBe(false);
    await first;
    expect(controller.state.moves).toBe(1);
    expect(view.hops).toBe(3);
  });
});

describe('level loading', () => {
  it('builds lane queues from the config', () => {
    const state = parseLevel(makeLevel(['...', '...', 'R..'], [{ color: 'R', count: 2 }], 3));
    expect(state.lanes[0].vehicles).toHaveLength(2);
    expect(state.lanes[0].vehicles[0].capacity).toBe(3);
    expect(state.lanes[0].vehicles[0].state).toBe('waiting');
  });

  it('rejects ragged grids', () => {
    expect(() => parseLevel(makeLevel(['RRR', 'RR', '...'], [{ color: 'R', count: 1 }]))).toThrow(
      /3 characters/,
    );
  });

  it('flags levels where a colour cannot fit in its lane', () => {
    const state = parseLevel(makeLevel(['RRR', 'RRR', '...'], [{ color: 'R', count: 1 }], 3));
    expect(seatShortfall(state)).toEqual(['R']);
  });

  it('reports no shortfall when every lane has enough seats', () => {
    const state = parseLevel(makeLevel(['RRR', 'RRR', '...'], [{ color: 'R', count: 2 }], 3));
    expect(seatShortfall(state)).toEqual([]);
  });

  it('rejects duplicate lane colours', () => {
    expect(() =>
      parseLevel(
        makeLevel(
          ['...', '...', 'R..'],
          [
            { color: 'R', count: 1 },
            { color: 'R', count: 1 },
          ],
          3,
        ),
      ),
    ).toThrow(/duplicate/);
  });
});

describe('immutable planning', () => {
  it('does not mutate the live state while planning', () => {
    const state: GameState = makeState(['...', '...', 'RRR'], [{ color: 'R', count: 1 }], 2);
    const snapshot = JSON.stringify(state.grid);
    planPickup(state, 0);
    expect(JSON.stringify(state.grid)).toBe(snapshot);
  });
});
