import { Component, inject, signal } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { errorMessage, fieldErrors } from '../../core/http-errors';
import { NoticeService } from '../../core/notice.service';
import { ROLE_OPTIONS, Role } from '../../core/roles';
import { UserAccount } from '../../core/users/user.models';
import { UsersService } from '../../core/users/users.service';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';
import { Modal } from '../../shared/modal/modal';
import { Pager } from '../../shared/pager/pager';
import { pagedList } from '../../shared/paged-list';

/** Administrator: list accounts, change role / active flag, link a patient or doctor profile. */
@Component({
  selector: 'app-user-list',
  imports: [ReactiveFormsModule, CairoDatePipe, Modal, Pager],
  templateUrl: './user-list.html',
})
export class UserList {
  private readonly api = inject(UsersService);
  private readonly fb = inject(FormBuilder);
  private readonly notice = inject(NoticeService);
  protected readonly me = inject(AuthService).user;

  protected readonly roles = ROLE_OPTIONS;
  protected readonly list = pagedList((q) => this.api.list(q), {
    page: 1, pageSize: 10, search: '', role: '' as Role | '', active: '' as 'true' | 'false' | '',
  });
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly role = new FormControl<Role | ''>('', { nonNullable: true });
  protected readonly active = new FormControl<'true' | 'false' | ''>('', { nonNullable: true });

  /** null = closed, 'new' = create dialog, otherwise the account being edited. */
  protected readonly editing = signal<UserAccount | 'new' | null>(null);
  protected readonly saving = signal(false);
  protected readonly dialogError = signal<string | null>(null);
  protected readonly serverErrors = signal<Record<string, string[]>>({});
  protected readonly created = signal<{ email: string; password: string } | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.maxLength(200)]],
    email: ['', [Validators.required, Validators.email]],
    role: ['Staff' as Role, Validators.required],
    isActive: [true],
    patientId: [''],
    doctorId: [''],
  });

  constructor() {
    this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((v) => this.list.set({ search: v.trim() }));
    this.role.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.list.set({ role: v }));
    this.active.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.list.set({ active: v }));
  }

  protected isSelf(u: UserAccount) { return this.me()?.id === u.id; }

  protected openNew() {
    this.form.reset({ fullName: '', email: '', role: 'Staff', isActive: true, patientId: '', doctorId: '' });
    this.form.controls.email.enable();
    this.open('new');
  }

  protected openEdit(u: UserAccount) {
    this.form.reset({ fullName: u.fullName, email: u.email, role: u.role, isActive: u.isActive, patientId: u.patientId ?? '', doctorId: u.doctorId ?? '' });
    this.form.controls.email.disable();
    this.open(u);
  }

  private open(v: UserAccount | 'new') {
    this.dialogError.set(null);
    this.serverErrors.set({});
    this.editing.set(v);
  }

  protected err(name: string): string | null {
    const c = this.form.get(name);
    if (this.serverErrors()[name]?.[0]) return this.serverErrors()[name][0];
    if (!c?.touched || !c.errors) return null;
    if (c.errors['required']) return 'This field is required.';
    if (c.errors['email']) return 'Enter a valid email address.';
    return 'Invalid value.';
  }

  protected save() {
    const target = this.editing();
    if (!target) return;
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    const patientId = v.patientId.trim() || null;
    const doctorId = v.doctorId.trim() || null;
    this.saving.set(true);
    this.dialogError.set(null);
    this.serverErrors.set({});
    const done = (msg: string) => { this.saving.set(false); this.editing.set(null); this.notice.show(msg, 'success'); this.list.reload(); };
    const fail = (e: unknown) => {
      this.saving.set(false);
      this.serverErrors.set(fieldErrors(e));
      this.dialogError.set(errorMessage(e, 'Could not save the account.'));
    };
    if (target === 'new') {
      this.api.create({ fullName: v.fullName.trim(), email: v.email.trim(), role: v.role, patientId, doctorId }).subscribe({
        next: (r) => {
          done('Account created.');
          if (r.temporaryPassword) this.created.set({ email: r.user.email, password: r.temporaryPassword });
        },
        error: fail,
      });
    } else {
      this.api.update(target.id, { fullName: v.fullName.trim(), role: v.role, isActive: v.isActive, patientId, doctorId }).subscribe({
        next: () => done('Account updated.'), error: fail,
      });
    }
  }

  protected resetPassword(u: UserAccount) {
    this.api.resetPassword(u.id).subscribe({
      next: (r) => r.temporaryPassword ? this.created.set({ email: u.email, password: r.temporaryPassword }) : this.notice.show('A password reset email was sent.', 'success'),
      error: (e) => this.notice.error(errorMessage(e, 'Could not reset the password.')),
    });
  }
}
