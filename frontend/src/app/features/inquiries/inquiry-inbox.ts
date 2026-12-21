import { Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { errorMessage } from '../../core/http-errors';
import { InquiriesService } from '../../core/inquiries/inquiries.service';
import { INQUIRY_STATUSES, InquiryRecord, InquiryStatus } from '../../core/inquiries/inquiry.models';
import { NoticeService } from '../../core/notice.service';
import { humanize } from '../../core/format';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';
import { Modal } from '../../shared/modal/modal';
import { Pager } from '../../shared/pager/pager';
import { StatusBadge } from '../../shared/status-badge/status-badge';
import { pagedList } from '../../shared/paged-list';

/** Administrator / Staff inbox for contact-form messages. */
@Component({
  selector: 'app-inquiry-inbox',
  imports: [ReactiveFormsModule, CairoDatePipe, Modal, Pager, StatusBadge],
  templateUrl: './inquiry-inbox.html',
})
export class InquiryInbox {
  private readonly api = inject(InquiriesService);
  private readonly notice = inject(NoticeService);

  protected readonly statuses = INQUIRY_STATUSES;
  protected readonly humanize = humanize;
  protected readonly list = pagedList((q) => this.api.list(q), { page: 1, pageSize: 10, status: '' as InquiryStatus | '', search: '' });

  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly status = new FormControl<InquiryStatus | ''>('', { nonNullable: true });

  protected readonly open = signal<InquiryRecord | null>(null);
  protected readonly note = new FormControl('', { nonNullable: true });
  protected readonly nextStatus = new FormControl<InquiryStatus>('New', { nonNullable: true });
  protected readonly saving = signal(false);
  protected readonly dialogError = signal<string | null>(null);

  constructor() {
    this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((v) => this.list.set({ search: v.trim() }));
    this.status.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.list.set({ status: v }));
  }

  protected view(i: InquiryRecord) {
    this.open.set(i);
    this.note.setValue(i.internalNote ?? '');
    this.nextStatus.setValue(i.status === 'New' ? 'InProgress' : i.status);
    this.dialogError.set(null);
  }

  protected save() {
    const i = this.open();
    if (!i) return;
    this.saving.set(true);
    this.dialogError.set(null);
    this.api.update(i.id, { status: this.nextStatus.value, internalNote: this.note.value.trim() || null }).subscribe({
      next: () => {
        this.saving.set(false);
        this.open.set(null);
        this.notice.show('Inquiry updated.', 'success');
        this.list.reload();
      },
      error: (e) => { this.saving.set(false); this.dialogError.set(errorMessage(e, 'Could not update the inquiry.')); },
    });
  }
}
