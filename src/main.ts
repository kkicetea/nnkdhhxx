import './style.css';
import { COLOR_NAMES } from './engine';
import { GameController } from './game/controller';
import { LEVELS } from './levels';
import { Renderer } from './render/renderer';
import { must } from './ui/dom';
import { Hud } from './ui/hud';

const stage = must<HTMLElement>('#stage');
const canvas = must<HTMLCanvasElement>('#scene');

const STORAGE_KEY = 'color-people-car:level';

const renderer = new Renderer(canvas);
let controller: GameController | null = null;
let current = 0;
let overlayShown = false;

const hud = new Hud({
  onRestart: () => startLevel(current),
  onSelectLevel: (index) => startLevel(index),
  onNextLevel: () => startLevel((current + 1) % LEVELS.length),
  onHint: () => {
    if (!controller || controller.isBusy) return;
    const hint = controller.requestHint();
    if (!hint) {
      hud.toast('现在没有能接的小人');
      return;
    }
    hud.toast(`试试${COLOR_NAMES[hint.color]}色车道，一次能接 ${hint.positions.length} 个`);
  },
});

function resize(): void {
  const rect = stage.getBoundingClientRect();
  renderer.resize(Math.round(rect.width), Math.round(rect.height));
}

function startLevel(index: number): void {
  const safeIndex = Math.min(Math.max(0, index), LEVELS.length - 1);

  controller?.dispose();
  renderer.reset();
  hud.hideOverlay();
  overlayShown = false;
  current = safeIndex;

  const level = LEVELS[safeIndex];
  controller = new GameController(
    level,
    renderer,
    (state) => {
      hud.update(state);
      if (state.status !== 'playing' && !overlayShown) {
        overlayShown = true;
        hud.showOverlay(state.status, state, { hasNext: safeIndex + 1 < LEVELS.length });
      }
    },
    safeIndex,
  );

  hud.setActiveLevel(safeIndex);
  resize();
  saveProgress(safeIndex);
}

function laneFromEvent(event: PointerEvent): number {
  const rect = canvas.getBoundingClientRect();
  return renderer.laneAt(event.clientX - rect.left, event.clientY - rect.top);
}

canvas.addEventListener('pointermove', (event) => {
  const lane = laneFromEvent(event);
  renderer.setHover(lane);
  canvas.style.cursor = lane >= 0 ? 'pointer' : 'default';
});

canvas.addEventListener('pointerleave', () => {
  renderer.setHover(-1);
  canvas.style.cursor = 'default';
});

/** One lane tap: ignore it while busy, explain it when nothing can board. */
async function playLane(laneId: number): Promise<void> {
  if (!controller || controller.isBusy || controller.state.status !== 'playing') return;
  const started = await controller.selectLane(laneId);
  if (!started) hud.toast('这辆车暂时接不到同色小人', 1200);
}

canvas.addEventListener('pointerdown', (event) => {
  const lane = laneFromEvent(event);
  if (lane < 0) return;
  void playLane(lane).catch((error: unknown) => {
    console.error('[game] lane action failed', error);
  });
});

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  const lane = Number.parseInt(event.key, 10);
  if (lane >= 1 && lane <= 5) {
    void playLane(lane - 1).catch(() => undefined);
    return;
  }
  if (event.key === 'r' || event.key === 'R') startLevel(current);
  if (event.key === 'h' || event.key === 'H') {
    if (!controller || controller.isBusy) return;
    const hint = controller.requestHint();
    if (hint) hud.toast(`试试${COLOR_NAMES[hint.color]}色车道`);
  }
});

new ResizeObserver(resize).observe(stage);
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);

hud.buildTabs(LEVELS.map((level) => level.name ?? ''), loadProgress());
startLevel(loadProgress());

function saveProgress(index: number): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(index));
  } catch {
    /* private mode: progress simply is not remembered */
  }
}

function loadProgress(): number {
  try {
    const value = Number.parseInt(window.localStorage.getItem(STORAGE_KEY) ?? '', 10);
    if (Number.isInteger(value) && value >= 0 && value < LEVELS.length) return value;
  } catch {
    /* ignore */
  }
  return 0;
}
