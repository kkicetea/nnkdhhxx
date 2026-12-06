import { currentVehicle, remainingVehicles, type Color, type GameState, type Pos } from '../engine';
import type { Hint } from '../engine/hint';
import type { GameView } from '../game/view';
import {
  carRect,
  cellCenter,
  cellRect,
  computeLayout,
  laneAt as hitLane,
  laneRect,
  seatPoint,
  type Layout,
} from './layout';
import { drawCar, drawColorChip, drawPerson, roundRect } from './sprites';
import {
  clamp,
  easeOutBack,
  easeOutCubic,
  easeInCubic,
  FONT_STACK,
  lerp,
  PALETTES,
  UI,
} from './theme';

interface ActiveEffect {
  start: number;
  duration: number;
  draw: (ctx: CanvasRenderingContext2D, layout: Layout, t: number, now: number) => void;
  finish?: () => void;
  resolve: () => void;
}

interface LaneFx {
  offsetX: number;
  alpha: number;
  bumpAt: number;
  flashAt: number;
}

const IDLE_BOB = 620;
const HINT_MS = 2800;
const FLASH_MS = 340;

export class Renderer implements GameView {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private state: GameState | null = null;
  private layout: Layout | null = null;
  private effects: ActiveEffect[] = [];
  private laneFx: LaneFx[] = [];
  private hint: Hint | null = null;
  private hintUntil = 0;
  private hover = -1;
  private raf = 0;
  private dpr = 1;
  private width = 0;
  private height = 0;
  private readonly reduceMotion: boolean;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas 2d context unavailable');
    this.ctx = ctx;
    this.reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.effects.length = 0;
  }

  /** Drop all transient state when a different level is loaded. */
  reset(): void {
    for (const effect of this.effects) effect.resolve();
    this.effects.length = 0;
    this.laneFx = [];
    this.hint = null;
    this.hover = -1;
    this.state = null;
    this.layout = null;
  }

  resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.width = width;
    this.height = height;
    this.dpr = clamp(window.devicePixelRatio || 1, 1, 3);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.rebuildLayout();
  }

  sync(state: GameState): void {
    this.state = state;
    while (this.laneFx.length < state.lanes.length) {
      this.laneFx.push({ offsetX: 0, alpha: 1, bumpAt: -1, flashAt: -1 });
    }
    if (!this.layout || this.layout.n !== state.n) this.rebuildLayout();
  }

  laneAt(x: number, y: number): number {
    if (!this.layout) return -1;
    return hitLane(this.layout, x, y);
  }

  setHover(laneIndex: number): void {
    this.hover = laneIndex;
  }

  // ---------------------------------------------------------------- actions

  hopPerson(
    from: Pos,
    laneId: number,
    slot: number,
    color: Color,
    onArrive: () => void,
  ): Promise<void> {
    const palette = PALETTES[color];
    const capacity = this.vehicleCapacity(laneId);
    const duration = this.reduceMotion ? 40 : 170;
    this.hint = null;

    return this.play(
      duration,
      (ctx, layout, t) => {
        const start = cellCenter(layout, from.r, from.c);
        const end = seatPoint(layout, laneId, slot, capacity);
        const eased = easeOutCubic(t);
        const x = lerp(start.x, end.x, eased);
        const y = lerp(start.y, end.y, eased) - Math.sin(Math.PI * Math.min(1, t * 1.1)) * layout.cell * 0.9;

        // motion trail
        for (let i = 1; i <= 3; i += 1) {
          const tt = Math.max(0, t - i * 0.07);
          const te = easeOutCubic(tt);
          const tx = lerp(start.x, end.x, te);
          const ty = lerp(start.y, end.y, te) - Math.sin(Math.PI * Math.min(1, tt * 1.1)) * layout.cell * 0.9;
          ctx.fillStyle = palette.base;
          ctx.globalAlpha = 0.18 / i;
          ctx.beginPath();
          ctx.arc(tx, ty, layout.cell * 0.13, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        const scale = lerp(1, 0.55, eased);
        const alpha = t < 0.82 ? 1 : 1 - (t - 0.82) / 0.18;
        drawPerson(ctx, x, y, layout.cell * 0.96 * scale, palette, alpha);
      },
      () => {
        onArrive();
        this.bump(laneId);
        this.burst(laneId, color);
      },
    );
  }

  departVehicle(laneId: number): Promise<void> {
    const fx = this.laneFx[laneId];
    const duration = this.reduceMotion ? 50 : 380;
    return this.play(
      duration,
      (_ctx, layout, t) => {
        fx.offsetX = easeInCubic(t) * (layout.laneArea.w + layout.car.w);
        fx.alpha = 1;
      },
      () => {
        fx.offsetX = 0;
        fx.alpha = 1;
      },
    );
  }

  enterVehicle(laneId: number): Promise<void> {
    const fx = this.laneFx[laneId];
    const duration = this.reduceMotion ? 50 : 340;
    return this.play(duration, (_ctx, layout, t) => {
      const distance = layout.laneArea.w * 0.55 + layout.car.w;
      fx.offsetX = -distance * (1 - easeOutBack(t));
    });
  }

  flashLane(laneId: number): void {
    const fx = this.laneFx[laneId];
    if (fx) fx.flashAt = performance.now();
  }

  showHint(hint: Hint | null): void {
    this.hint = hint;
    this.hintUntil = performance.now() + HINT_MS;
  }

  // ------------------------------------------------------------- internals

  private vehicleCapacity(laneId: number): number {
    const lane = this.state?.lanes[laneId];
    const vehicle = lane ? currentVehicle(lane) : null;
    return vehicle?.capacity ?? this.state?.capacity ?? 3;
  }

  private bump(laneId: number): void {
    const fx = this.laneFx[laneId];
    if (fx) fx.bumpAt = performance.now();
  }

  private play(
    duration: number,
    draw: (ctx: CanvasRenderingContext2D, layout: Layout, t: number, now: number) => void,
    finish?: () => void,
  ): Promise<void> {
    return new Promise<void>((resolve) => {
      this.effects.push({ start: 0, duration, draw, finish, resolve });
    });
  }

  private burst(laneId: number, color: Color): void {
    const palette = PALETTES[color];
    const startedAt = performance.now();
    const duration = this.reduceMotion ? 0 : 260;
    if (duration === 0) return;

    this.effects.push({
      start: startedAt,
      duration,
      resolve: () => {
        /* fire and forget */
      },
      draw: (ctx, layout, t) => {
        const car = carRect(layout, laneId);
        const cx = car.x + car.w * 0.72;
        const cy = car.y + car.h * 0.5;
        const radius = layout.cell * (0.12 + 0.3 * easeOutCubic(t));
        ctx.save();
        ctx.strokeStyle = palette.base;
        ctx.globalAlpha = 0.7 * (1 - t);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      },
    });
  }

  private rebuildLayout(): void {
    if (!this.state || this.width <= 0 || this.height <= 0) return;
    this.layout = computeLayout(this.width, this.height, this.state.n, this.state.lanes.length);
  }

  private readonly loop = (now: number): void => {
    this.raf = requestAnimationFrame(this.loop);
    this.updateEffects(now);
    this.render(now);
  };

  private updateEffects(now: number): void {
    if (this.effects.length === 0) return;
    const finished: ActiveEffect[] = [];
    for (const effect of this.effects) {
      if (effect.start === 0) effect.start = now;
      if (now - effect.start >= effect.duration) finished.push(effect);
    }
    for (const effect of finished) {
      const index = this.effects.indexOf(effect);
      if (index >= 0) this.effects.splice(index, 1);
      effect.finish?.();
      effect.resolve();
    }
  }

  private render(now: number): void {
    const { ctx } = this;
    const { width, height, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (!this.layout || !this.state) return;

    ctx.imageSmoothingEnabled = false;
    this.drawBoard(now);
    this.drawLanes(now);
    this.drawEffects(now);
  }

  private drawBoard(now: number): void {
    const { ctx, layout, state } = this;
    if (!layout || !state) return;
    const { board, cell } = layout;

    ctx.fillStyle = UI.panel;
    roundRect(ctx, board.x - 10, board.y - 10, board.w + 20, board.h + 20, 20);
    ctx.fill();
    ctx.strokeStyle = UI.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();

    const hintActive = this.hint !== null && now < this.hintUntil;

    for (let r = 0; r < state.n; r += 1) {
      for (let c = 0; c < state.n; c += 1) {
        const rect = cellRect(layout, r, c);
        const inset = Math.max(1, cell * 0.045);
        ctx.fillStyle = (r + c) % 2 === 0 ? UI.tile : UI.tileAlt;
        roundRect(ctx, rect.x + inset, rect.y + inset, rect.w - inset * 2, rect.h - inset * 2, cell * 0.17);
        ctx.fill();

        const cellData = state.grid[r][c];
        if (!cellData.color) continue;

        const palette = PALETTES[cellData.color];
        const phase = r * 0.9 + c * 1.4;
        const bob = this.reduceMotion ? 0 : Math.sin(now / IDLE_BOB + phase) * cell * 0.016;
        drawPerson(ctx, rect.x + rect.w / 2, rect.y + rect.h / 2, cell, palette, 1, bob);
      }
    }

    // hint: ring the people this lane would take
    if (hintActive && this.hint) {
      const pulse = 0.55 + 0.45 * Math.sin(now / 140);
      ctx.save();
      ctx.strokeStyle = PALETTES[this.hint.color].base;
      ctx.lineWidth = 3;
      ctx.globalAlpha = pulse;
      ctx.shadowColor = PALETTES[this.hint.color].glow;
      ctx.shadowBlur = 14;
      for (const pos of this.hint.positions) {
        const rect = cellRect(layout, pos.r, pos.c);
        roundRect(ctx, rect.x + 1.5, rect.y + 1.5, rect.w - 3, rect.h - 3, cell * 0.17);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawLanes(now: number): void {
    const { ctx, layout, state } = this;
    if (!layout || !state) return;

    for (let i = 0; i < state.lanes.length; i += 1) {
      const lane = state.lanes[i];
      const rect = laneRect(layout, i);
      const fx = this.laneFx[i];
      const palette = PALETTES[lane.color];

      const flashAge = fx.flashAt >= 0 ? now - fx.flashAt : Infinity;
      const flashing = flashAge < FLASH_MS;
      const hintLane = this.hint?.laneId === i && now < this.hintUntil;

      ctx.fillStyle = this.hover === i ? UI.laneHover : UI.lane;
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, rect.h * 0.3);
      ctx.fill();

      ctx.save();
      if (hintLane) {
        const pulse = 0.5 + 0.5 * Math.sin(now / 130);
        ctx.strokeStyle = UI.accent;
        ctx.globalAlpha = 0.45 + 0.45 * pulse;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = 'rgba(255, 209, 102, 0.7)';
        ctx.shadowBlur = 14;
      } else {
        ctx.strokeStyle = UI.laneEdge;
        ctx.lineWidth = 1;
      }
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, rect.h * 0.3);
      ctx.stroke();
      ctx.restore();

      if (flashing) {
        ctx.save();
        ctx.globalAlpha = 0.3 * (1 - flashAge / FLASH_MS);
        ctx.fillStyle = UI.danger;
        roundRect(ctx, rect.x, rect.y, rect.w, rect.h, rect.h * 0.3);
        ctx.fill();
        ctx.restore();
      }

      const shake = flashing ? Math.sin(flashAge * 0.075) * 6 * (1 - flashAge / FLASH_MS) : 0;

      ctx.save();
      ctx.translate(shake, 0);

      // colour sign
      drawColorChip(ctx, rect.x + 14, rect.y + (rect.h - layout.chip) / 2, layout.chip, palette);

      const vehicle = currentVehicle(lane);
      if (vehicle) {
        const car = carRect(layout, i);
        const bumpAge = fx.bumpAt >= 0 ? now - fx.bumpAt : Infinity;
        const bump = bumpAge < 260 ? Math.sin((bumpAge / 260) * Math.PI) * layout.cell * 0.09 : 0;

        ctx.save();
        ctx.translate(fx.offsetX, -bump);
        drawCar(ctx, car.x, car.y, car.w, car.h, palette, vehicle.capacity, vehicle.passengers, fx.alpha);
        ctx.restore();

        const waiting = remainingVehicles(lane) - 1;
        this.drawQueue(rect, waiting, layout);
      } else {
        const car = carRect(layout, i);
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 2;
        roundRect(ctx, car.x, car.y, car.w, car.h, 10);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = UI.muted;
        ctx.font = `500 ${Math.round(layout.laneArea.laneH * 0.24)}px ${FONT_STACK}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('本车道已发车', car.x + 12, car.y + car.h / 2);
      }

      ctx.restore();
    }
  }

  private drawQueue(
    lane: { x: number; y: number; w: number; h: number },
    waiting: number,
    layout: Layout,
  ): void {
    const { ctx } = this;
    const fontSize = Math.round(clamp(layout.laneArea.laneH * 0.24, 10, 16));
    const label = waiting > 0 ? `\u00d7${waiting}` : '\u672b\u73ed\u8f66';
    const pillH = clamp(layout.laneArea.laneH * 0.38, 18, 28);

    ctx.save();
    ctx.font = `600 ${fontSize}px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const textWidth = ctx.measureText(label).width;
    const pillW = textWidth + 18;
    const x = lane.x + lane.w - 14 - pillW;
    const y = lane.y + lane.h / 2 - pillH / 2;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    roundRect(ctx, x, y, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = waiting > 0 ? UI.text : UI.muted;
    ctx.fillText(label, x + pillW / 2, lane.y + lane.h / 2 + 0.5);
    ctx.restore();
  }

  private drawEffects(now: number): void {
    const { ctx, layout } = this;
    if (!layout) return;
    for (const effect of this.effects) {
      if (effect.start === 0) continue;
      const t = clamp((now - effect.start) / Math.max(1, effect.duration), 0, 1);
      ctx.save();
      effect.draw(ctx, layout, t, now);
      ctx.restore();
    }
  }
}
