import { computed, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, catchError, switchMap, tap } from 'rxjs';
import { errorMessage } from '../core/http-errors';
import { PagedResult } from '../core/models';

/**
 * Query signal -> API call -> result signal, with latest-request-wins and a reload hook.
 * Call from an injection context (a component field initializer).
 */
export function pagedList<Q extends { page: number; pageSize: number }, T>(
  fetch: (q: Q) => Observable<PagedResult<T>>,
  initial: Q,
  failMessage = 'Could not load the list. Try again.',
) {
  const query = signal<Q>(initial);
  const bump = signal(0);
  const loading = signal(true);
  const error = signal<string | null>(null);
  const result = signal<PagedResult<T> | null>(null);

  toObservable(computed(() => ({ q: query(), n: bump() })))
    .pipe(
      tap(() => { loading.set(true); error.set(null); }),
      switchMap(({ q }) =>
        fetch(q).pipe(
          catchError((err) => {
            error.set(errorMessage(err, failMessage));
            loading.set(false);
            return EMPTY;
          }),
        ),
      ),
      takeUntilDestroyed(),
    )
    .subscribe((r) => { result.set(r); loading.set(false); });

  return {
    query, result, loading, error,
    items: computed(() => result()?.items ?? []),
    /** Change filters; resets to page 1. */
    set: (patch: Partial<Q>) => query.update((q) => ({ ...q, ...patch, page: 1 })),
    goto: (page: number) => query.update((q) => ({ ...q, page })),
    reload: () => bump.update((n) => n + 1),
  };
}
