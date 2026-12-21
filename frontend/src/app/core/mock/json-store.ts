import { loadJson, saveJson } from './mock-utils';

/** Small localStorage-backed table for mock data (newest-first on add). */
export class JsonStore<T extends { id: string }> {
  private rows: T[];

  constructor(private readonly key: string, seed: () => T[]) {
    this.rows = loadJson<T[]>(key, seed);
  }

  all(): T[] { return this.rows; }
  find(id: string): T | undefined { return this.rows.find((r) => r.id === id); }

  add(row: T): T {
    this.rows = [row, ...this.rows];
    this.persist();
    return row;
  }

  update(id: string, patch: Partial<T>): T | undefined {
    const r = this.find(id);
    if (!r) return undefined;
    Object.assign(r, patch);
    this.persist();
    return r;
  }

  remove(id: string) {
    this.rows = this.rows.filter((r) => r.id !== id);
    this.persist();
  }

  persist() { saveJson(this.key, this.rows); }
}
