/**
 * Грязь форм админки — крошечный стор без реакта внутри.
 *
 * ЗАЧЕМ: разделы настроек/кастомизации живут в разных компонентах со своим
 * стейтом, а спрашивать «уйти без сохранения?» надо из трёх мест сразу:
 * перезагрузка/закрытие (beforeunload), клики по ссылкам и переключение
 * разделов. Общий стор — единственная истина о грязи.
 *
 * - `setSectionDirty(key, dirty)` — зовут формы при каждом изменении данных.
 * - `setGuard(on)` — тумблер из настроек (дефолт true — безопаснее).
 * - `isBlocked()` — синхронно для обработчиков кликов.
 * - `subscribe/snapshot` — для useSyncExternalStore в UnsavedGuard.
 */

interface DirtyState {
  dirty: Record<string, boolean>;
  guard: boolean;
  /** Открыто ли окно подтверждения ухода */
  confirmOpen: boolean;
}

/** Начальное состояние (оно же серверный снапшот для useSyncExternalStore) */
export const INITIAL_DIRTY: DirtyState = { dirty: {}, guard: true, confirmOpen: false };

export type { DirtyState };

let state: DirtyState = { dirty: {}, guard: true, confirmOpen: false };
const listeners = new Set<() => void>();

/** Отложенное действие (переход), ждёт ответа в модалке */
let pendingAction: (() => void) | null = null;
/** Разовый пропуск confirm для повторного клика по той же ссылке */
let bypassOnce = false;

function emit(): void {
  for (const l of listeners) {
    try {
      l();
    } catch {
      /* слушатель умер — остальных не роняем */
    }
  }
}

export function setSectionDirty(key: string, dirty: boolean): void {
  if (!!state.dirty[key] === dirty) return;
  state = { ...state, dirty: { ...state.dirty, [key]: dirty } };
  emit();
}

export function setGuard(on: boolean): void {
  if (state.guard === on) return;
  state = { ...state, guard: on };
  emit();
}

/** Можно ли уходить молча: false = сторож либо выключен, либо всё чисто */
export function isBlocked(): boolean {
  return state.guard && Object.values(state.dirty).some(Boolean);
}

/**
 * Попросить подтверждения: открывает красивую модалку (см. UnsavedGuard),
 * действие выполнится только при «Уйти».
 */
export function requestConfirm(action: () => void): void {
  pendingAction = action;
  if (!state.confirmOpen) {
    state = { ...state, confirmOpen: true };
    emit();
  }
}

/** Ответ из модалки: true — выполнить отложенное, false — забыть */
export function resolveConfirm(ok: boolean): void {
  const action = pendingAction;
  pendingAction = null;
  if (state.confirmOpen) {
    state = { ...state, confirmOpen: false };
    emit();
  }
  if (ok && action) {
    try {
      action();
    } catch {
      /* переход не удался — остаёмся где были */
    }
  }
}

/** Разовый пропуск: повторный клик по той же ссылке идёт без вопросов */
export function bypassConfirmOnce(): void {
  bypassOnce = true;
}

export function consumeBypass(): boolean {
  const v = bypassOnce;
  bypassOnce = false;
  return v;
}

export function subscribeDirty(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Снапшот для useSyncExternalStore (стабильная ссылка между изменениями) */
export function snapshotDirty(): DirtyState {
  return state;
}
