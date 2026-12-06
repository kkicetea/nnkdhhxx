import {
  currentVehicle,
  evaluateEnd,
  findHint,
  parseLevel,
  planPickup,
  type GameState,
  type LevelConfig,
} from '../engine';
import type { Hint } from '../engine/hint';
import type { GameView } from './view';

export type StateListener = (state: GameState) => void;

/**
 * Drives one level: turns a lane tap into an animated boarding run, then checks
 * win / deadlock. All board mutations go through here so the renderer only ever
 * has to read state.
 */
export class GameController {
  readonly level: LevelConfig;
  readonly state: GameState;
  private readonly view: GameView;
  private readonly listener: StateListener;
  private busy = false;
  private disposed = false;

  constructor(level: LevelConfig, view: GameView, listener: StateListener, levelIndex = 0) {
    this.level = level;
    this.view = view;
    this.listener = listener;
    this.state = parseLevel(level, levelIndex);
    this.view.sync(this.state);
    this.listener(this.state);
  }

  get isBusy(): boolean {
    return this.busy;
  }

  /**
   * Stop the controller when the player jumps to another level mid-animation.
   * Pending view promises may still resolve; every await below re-checks this.
   */
  dispose(): void {
    this.disposed = true;
  }

  /** Returns true when a boarding run actually started. */
  async selectLane(laneId: number): Promise<boolean> {
    // Input lock: ignores taps while an animation is playing.
    if (this.disposed || this.busy || this.state.status !== 'playing') return false;

    const plan = planPickup(this.state, laneId);
    if (!plan) return false;

    if (plan.steps.length === 0) {
      this.view.flashLane(laneId);
      return false;
    }

    this.busy = true;
    this.state.moves += 1;
    this.emit();

    try {
      const lane = this.state.lanes[laneId];
      const vehicle = lane.vehicles[lane.currentIndex];

      for (let i = 0; i < plan.steps.length; i += 1) {
        const pos = plan.steps[i];
        const seat = plan.startPassengers + i;

        // The tile empties the moment the person leaves it.
        this.state.grid[pos.r][pos.c].color = null;
        this.emit();

        await this.view.hopPerson(pos, laneId, seat, plan.color, () => {
          vehicle.passengers += 1;
          this.emit();
        });
        if (this.disposed) return false;
      }

      // Full bus drives away, the queue shuffles forward.
      if (vehicle.passengers >= vehicle.capacity) {
        vehicle.state = 'leaving';
        this.emit();
        await this.view.departVehicle(laneId);
        if (this.disposed) return false;

        lane.currentIndex += 1;
        this.emit();

        if (currentVehicle(lane)) {
          await this.view.enterVehicle(laneId);
          if (this.disposed) return false;
        }
      }
    } finally {
      this.busy = false;
    }

    this.settle();
    return true;
  }

  /** Run the end-of-turn checks once animations are done. */
  private settle(): void {
    const result = evaluateEnd(this.state);
    if (result === 'won') this.state.status = 'won';
    else if (result === 'lost') this.state.status = 'lost';
    this.emit();
  }

  /** Ask for a nudge; returns the hint that was highlighted. */
  requestHint(): Hint | null {
    if (this.busy || this.state.status !== 'playing') return null;
    const hint = findHint(this.state);
    this.view.showHint(hint);
    return hint;
  }

  private emit(): void {
    if (this.disposed) return;
    this.view.sync(this.state);
    this.listener(this.state);
  }
}
