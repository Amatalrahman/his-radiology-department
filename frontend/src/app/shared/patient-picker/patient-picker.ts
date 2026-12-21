import { Component, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { Patient } from '../../core/models';
import { PatientAccess } from '../../core/patients/patient-access.service';

/** Type-ahead patient selector (GET /patients?search=). Emits the chosen patient. */
@Component({
  selector: 'app-patient-picker',
  imports: [ReactiveFormsModule],
  template: `
    <div class="picker">
      @if (selected(); as s) {
        <div class="chosen"><strong>{{ s.fullName }}</strong>
          <span class="muted">{{ s.phone }}</span>
          <button type="button" class="btn btn-light btn-small" (click)="clear()">Change</button></div>
      } @else {
        <input name="search-patients" type="search" [formControl]="term" [placeholder]="placeholder()" autocomplete="off" aria-label="Search patients" />
        @if (term.value.trim().length >= 2) {
          <ul class="results" role="listbox">
            @for (p of results() ?? []; track p.id) {
              <li><button type="button" role="option" (click)="choose(p)">{{ p.fullName }} <span class="muted">· {{ p.phone }}</span></button></li>
            } @empty { <li class="muted pad">{{ failed() ? 'Could not search patients.' : 'No patients found.' }}</li> }
          </ul>
        }
      }
    </div>
  `,
  styles: [`
    .picker { position: relative; }
    input { width: 100%; padding: 10px 12px; font: inherit; border: 1px solid var(--line); border-radius: var(--r-md); background: var(--glass-strong); }
    .chosen { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 8px 12px; border: 1px solid var(--line); border-radius: var(--r-md); background: var(--glass-strong); }
    .results { list-style: none; margin: 4px 0 0; padding: 4px; border: 1px solid var(--line); border-radius: var(--r-md); background: var(--glass-strong); box-shadow: var(--shadow-2); max-height: 220px; overflow: auto; }
    .results button { width: 100%; text-align: left; padding: 8px 10px; border: 0; background: transparent; font: inherit; cursor: pointer; border-radius: 6px; }
    .results button:hover { background: var(--info-soft); }
    .pad { padding: 8px 10px; }
  `],
})
export class PatientPicker {
  private readonly access = inject(PatientAccess);
  readonly placeholder = input('Search patient by name or phone');
  readonly initial = input<{ id: string; fullName: string; phone?: string } | null>(null);
  readonly picked = output<Patient | null>();

  protected readonly term = new FormControl('', { nonNullable: true });
  protected readonly chosen = signal<Patient | null>(null);
  protected readonly failed = signal(false);
  protected selected() {
    const c = this.chosen();
    if (c) return c;
    const i = this.initial();
    return i ? { phone: '', ...i } : null;
  }

  protected readonly results = toSignal(
    this.term.valueChanges.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      switchMap((v) => {
        const q = v.trim();
        this.failed.set(false);
        if (q.length < 2) return of(null);
        return this.access.list({ page: 1, pageSize: 8, search: q }).pipe(
          switchMap((r) => of(r.items)),
          catchError(() => { this.failed.set(true); return of([] as Patient[]); }),
        );
      }),
    ),
    { initialValue: null },
  );

  protected choose(p: Patient) {
    this.chosen.set(p);
    this.picked.emit(p);
  }

  protected clear() {
    this.chosen.set(null);
    this.term.setValue('');
    this.picked.emit(null);
  }
}
