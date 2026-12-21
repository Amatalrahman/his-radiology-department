import type { PagedResult } from './models';

/** Slice an in-memory list into the same envelope the API returns. */
export function paginate<T>(rows: readonly T[], page: number, pageSize: number): PagedResult<T> {
  const start = (page - 1) * pageSize;
  return {
    items: rows.slice(start, start + pageSize), page, pageSize,
    totalCount: rows.length, totalPages: Math.ceil(rows.length / pageSize),
  };
}

/** Query-string object: skips null / undefined / blank values, stringifies the rest. */
export function queryRecord(q: object): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(q)) {
    if (v === null || v === undefined) continue;
    const s = String(v).trim();
    if (s !== '') out[k] = s;
  }
  return out;
}
