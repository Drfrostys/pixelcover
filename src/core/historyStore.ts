import type { CoverColor, CoverRect } from './types';

export interface EditorSnapshot {
  readonly rects: readonly CoverRect[];
  readonly selectedId: string | null;
}

export class HistoryStore {
  private past: EditorSnapshot[] = [];
  private future: EditorSnapshot[] = [];
  private current: EditorSnapshot = { rects: [], selectedId: null };
  private nextIdCounter = 1;

  getState(): EditorSnapshot {
    return this.current;
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  createRectId(): string {
    const id = `cover-${this.nextIdCounter}`;
    this.nextIdCounter += 1;
    return id;
  }

  reset(): void {
    this.past = [];
    this.future = [];
    this.current = { rects: [], selectedId: null };
  }

  select(id: string | null): void {
    if (this.current.selectedId === id) {
      return;
    }
    this.current = {
      rects: this.current.rects,
      selectedId: id,
    };
  }

  commit(nextRects: readonly CoverRect[], nextSelectedId: string | null): void {
    this.past.push(this.current);
    this.future = [];
    this.current = {
      rects: [...nextRects],
      selectedId: nextSelectedId,
    };
  }

  addRect(rect: Omit<CoverRect, 'id'>): CoverRect {
    const fullRect: CoverRect = {
      ...rect,
      id: this.createRectId(),
    };
    this.commit([...this.current.rects, fullRect], fullRect.id);
    return fullRect;
  }

  updateRect(updated: CoverRect): void {
    const exists = this.current.rects.some((r) => r.id === updated.id);
    if (!exists) return;
    const next = this.current.rects.map((r) => (r.id === updated.id ? updated : r));
    this.commit(next, updated.id);
  }

  setRectColor(id: string, color: CoverColor): void {
    const target = this.current.rects.find((r) => r.id === id);
    if (!target || target.color === color) return;
    this.updateRect({ ...target, color });
  }

  deleteRect(id: string): void {
    const idx = this.current.rects.findIndex((r) => r.id === id);
    if (idx === -1) return;
    const next = this.current.rects.filter((r) => r.id !== id);
    const fallback = next[Math.min(idx, next.length - 1)]?.id ?? null;
    this.commit(next, this.current.selectedId === id ? fallback : this.current.selectedId);
  }

  undo(): boolean {
    const previous = this.past.pop();
    if (!previous) return false;
    this.future.push(this.current);
    this.current = previous;
    return true;
  }

  redo(): boolean {
    const next = this.future.pop();
    if (!next) return false;
    this.past.push(this.current);
    this.current = next;
    return true;
  }
}
