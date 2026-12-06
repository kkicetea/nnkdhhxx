import { countPeople, type GameState } from '../engine';
import { must } from './dom';

export interface HudActions {
  onRestart: () => void;
  onHint: () => void;
  onSelectLevel: (index: number) => void;
  onNextLevel: () => void;
}

export type OverlayKind = 'won' | 'lost';



export class Hud {
  private readonly people = must<HTMLElement>('#stat-people');
  private readonly moves = must<HTMLElement>('#stat-moves');
  private readonly level = must<HTMLElement>('#stat-level');
  private readonly tabs = must<HTMLElement>('#level-tabs');
  private readonly overlay = must<HTMLElement>('#overlay');
  private readonly kicker = must<HTMLElement>('#overlay-kicker');
  private readonly title = must<HTMLElement>('#overlay-title');
  private readonly sub = must<HTMLElement>('#overlay-sub');
  private readonly again = must<HTMLButtonElement>('#btn-again');
  private readonly next = must<HTMLButtonElement>('#btn-next');
  private readonly toastEl = must<HTMLElement>('#toast');
  private readonly hintBtn = must<HTMLButtonElement>('#btn-hint');
  private readonly restartBtn = must<HTMLButtonElement>('#btn-restart');

  private toastTimer = 0;
  private overlayOpen = false;
  private tabButtons: HTMLButtonElement[] = [];

  constructor(actions: HudActions) {
    this.restartBtn.addEventListener('click', actions.onRestart);
    this.hintBtn.addEventListener('click', actions.onHint);
    this.again.addEventListener('click', actions.onRestart);
    this.next.addEventListener('click', actions.onNextLevel);
    this.tabs.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const button = target.closest<HTMLButtonElement>('[data-level]');
      if (!button) return;
      actions.onSelectLevel(Number(button.dataset.level));
    });
  }

  buildTabs(names: string[], active: number): void {
    this.tabs.replaceChildren();
    this.tabButtons = names.map((name, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'level-tab';
      button.textContent = String(index + 1);
      button.title = name;
      button.dataset.level = String(index);
      button.setAttribute('aria-label', `第 ${index + 1} 关：${name}`);
      this.tabs.append(button);
      return button;
    });
    this.setActiveLevel(active);
  }

  setActiveLevel(active: number): void {
    this.tabButtons.forEach((button, index) => {
      button.setAttribute('aria-current', String(index === active));
    });
  }

  update(state: GameState): void {
    this.people.textContent = String(countPeople(state.grid));
    this.moves.textContent = String(state.moves);
    this.level.textContent = state.levelName;
  }

  setBusy(busy: boolean): void {
    this.hintBtn.disabled = busy;
    this.restartBtn.disabled = busy;
  }

  showOverlay(kind: OverlayKind, state: GameState, options: { hasNext: boolean }): void {
    if (this.overlayOpen) return;
    this.overlayOpen = true;

    if (kind === 'won') {
      this.kicker.textContent = 'LEVEL CLEAR';
      this.title.textContent = '通关！';
      this.sub.textContent = `《${state.levelName}》用了 ${state.moves} 步。${
        options.hasNext ? '下一关的小人更多了。' : '你已清空所有关卡，厉害。'
      }`;
      this.next.hidden = false;
      this.next.textContent = options.hasNext ? '下一关' : '重玩第一关';
    } else {
      this.kicker.textContent = 'DEADLOCK';
      this.title.textContent = '卡住了';
      this.sub.textContent = `棋盘上还剩 ${countPeople(state.grid)} 个小人，但没有一辆车能接到它们了。换一下接人的顺序试试。`;
      this.next.hidden = true;
    }

    this.overlay.hidden = false;
  }

  hideOverlay(): void {
    this.overlayOpen = false;
    this.overlay.hidden = true;
  }

  toast(message: string, ms = 2000): void {
    window.clearTimeout(this.toastTimer);
    this.toastEl.textContent = message;
    this.toastEl.classList.add('is-visible');
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('is-visible');
    }, ms);
  }
}
