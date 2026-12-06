import { describe, expect, it } from 'vitest';
import { countColor, currentVehicle, parseLevel } from '../src/engine';
import { LEVELS } from '../src/levels';
import { isSolvable } from './helpers';

describe('bundled levels', () => {
  it('ships at least three levels with unique names', () => {
    expect(LEVELS.length).toBeGreaterThanOrEqual(3);
    const names = new Set(LEVELS.map((level) => level.name));
    expect(names.size).toBe(LEVELS.length);
  });

  for (const [index, level] of LEVELS.entries()) {
    describe(`level ${index + 1} · ${level.name}`, () => {
      const board = parseLevel(level, index);

      it('parses every row to the declared width', () => {
        expect(board.grid).toHaveLength(level.n);
        for (const row of board.grid) expect(row).toHaveLength(level.n);
      });

      it('offers enough seats for every colour', () => {
        for (const lane of board.lanes) {
          const people = countColor(board.grid, lane.color);
          const seats = lane.vehicles.length * level.capacity;
          expect(people).toBeLessThanOrEqual(seats);
          expect(people).toBeGreaterThan(0);
        }
      });

      it('starts with every lane ready to board', () => {
        for (const lane of board.lanes) {
          const vehicle = currentVehicle(lane);
          expect(vehicle).not.toBeNull();
          expect(vehicle!.passengers).toBe(0);
        }
      });

      it('can actually be cleared by a player', () => {
        const attempts = index === LEVELS.length - 1 ? 60 : 200;
        expect(isSolvable(board, attempts)).toBe(true);
      });
    });
  }
});
