import type { Color } from '../engine';

export interface Palette {
  base: string;
  light: string;
  dark: string;
  glow: string;
}

export const PALETTES: Record<Color, Palette> = {
  R: { base: '#ff5f6d', light: '#ff9aa4', dark: '#b53540', glow: 'rgba(255, 95, 109, 0.55)' },
  Y: { base: '#ffcf4d', light: '#ffe79a', dark: '#bb8611', glow: 'rgba(255, 207, 77, 0.55)' },
  B: { base: '#4aa8ff', light: '#9ed4ff', dark: '#2a63b5', glow: 'rgba(74, 168, 255, 0.55)' },
  G: { base: '#46d68a', light: '#9cf0c2', dark: '#1e8656', glow: 'rgba(70, 214, 138, 0.55)' },
  P: { base: '#b06bff', light: '#d8b2ff', dark: '#6a33b8', glow: 'rgba(176, 107, 255, 0.55)' },
};

export const UI = {
  ink: '#070b14',
  panel: 'rgba(10, 16, 29, 0.62)',
  panelEdge: 'rgba(255, 255, 255, 0.06)',
  tile: '#141d30',
  tileAlt: '#111a2b',
  tileEdge: 'rgba(255, 255, 255, 0.04)',
  lane: 'rgba(255, 255, 255, 0.035)',
  laneEdge: 'rgba(255, 255, 255, 0.07)',
  laneHover: 'rgba(255, 255, 255, 0.085)',
  text: '#e9eefc',
  muted: '#7d8aa8',
  accent: '#ffd166',
  danger: '#ff6b6b',
} as const;

export const FONT_STACK =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, -apple-system, sans-serif';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeOutCubic(t: number): number {
  const p = 1 - t;
  return 1 - p * p * p;
}

export function easeInCubic(t: number): number {
  return t * t * t;
}

export function easeOutBack(t: number): number {
  const c1 = 1.4;
  const c3 = c1 + 1;
  const p = t - 1;
  return 1 + c3 * p * p * p + c1 * p * p;
}

export function easeOutQuad(t: number): number {
  return 1 - (1 - t) * (1 - t);
}
