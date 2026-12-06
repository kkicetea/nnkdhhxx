import type { Color, GameState, Pos } from '../engine';
import type { Hint } from '../engine/hint';

/**
 * Everything the controller needs from the presentation layer.
 *
 * Keeping this narrow means the game loop can be unit-tested with a stub view
 * that resolves instantly — no canvas, no timers.
 */
export interface GameView {
  /** Re-read the state (mutated in place) and repaint. */
  sync(state: GameState): void;
  /** Fly one person from a board tile into a seat of the current vehicle. */
  hopPerson(
    from: Pos,
    laneId: number,
    slot: number,
    color: Color,
    onArrive: () => void,
  ): Promise<void>;
  /** Current vehicle drives off to the right. */
  departVehicle(laneId: number): Promise<void>;
  /** The next vehicle rolls in from the left. */
  enterVehicle(laneId: number): Promise<void>;
  /** Lane has nothing to pick up: nudge it. */
  flashLane(laneId: number): void;
  /** Highlight the lane and the people a hint would take (null clears it). */
  showHint(hint: Hint | null): void;
}
