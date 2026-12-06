import type { LevelConfig } from '../engine';
import level1 from './level1.json';
import level2 from './level2.json';
import level3 from './level3.json';

/**
 * Bundled levels, easiest first. Add a JSON file here to ship a new level —
 * `vehicles` are derived from each lane's `vehicleCount` at parse time.
 */
export const LEVELS: LevelConfig[] = [level1, level2, level3] as unknown as LevelConfig[];
