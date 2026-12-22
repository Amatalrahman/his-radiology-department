import { Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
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

/** Administrator inbox for contact-form messages. */
@Component({
  selector: 'app-inquiry-inbox',
  imports: [ReactiveFormsModule, CairoDatePipe, Modal, Pager, StatusBadge],
  templateUrl: './inquiry-inbox.html',
  styleUrl: './inquiry-inbox.css',
})
export class InquiryInbox {
  private readonly api = inject(InquiriesService);
  private readonly notice = inject(NoticeService);

  protected readonly statuses = INQUIRY_STATUSES;
  protected readonly humanize = humanize;
  protected readonly list = pagedList((q) => this.api.list(q), { page: 1, pageSize: 10, status: '' as InquiryStatus | '', search: '', searchField: 'subject' as 'subject' | 'fullName' | 'email' | 'message' });

  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly status = new FormControl<InquiryStatus | ''>('', { nonNullable: true });
  protected readonly searchField = new FormControl<'subject' | 'fullName' | 'email' | 'message'>('subject', { nonNullable: true });

  protected readonly open = signal<InquiryRecord | null>(null);
  protected readonly response = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(2000)] });
  protected readonly nextStatus = new FormControl<InquiryStatus>('Pending', { nonNullable: true });
  protected readonly detailLoading = signal(false);
  private detailRequest = 0;
  protected readonly saving = signal(false);
  protected readonly dialogError = signal<string | null>(null);

  constructor() {
    this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((v) => this.list.set({ search: v.trim() }));
    this.status.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => this.list.set({ status: v }));
    this.searchField.valueChanges.pipe(takeUntilDestroyed()).subscribe(value => this.list.set({ searchField: value }));
  }

  protected view(i: InquiryRecord) {
    this.open.set(i);
    this.response.setValue('');
    this.nextStatus.setValue(i.status);
    this.dialogError.set(null);
    this.detailLoading.set(true);
    const request = ++this.detailRequest;
    this.api.get(i.id).subscribe({
      next: detail => {
        if (request !== this.detailRequest || this.open()?.id !== i.id) return;
        this.open.set(detail); this.nextStatus.setValue(detail.status); this.response.setValue(detail.adminResponse ?? ''); this.detailLoading.set(false);
      },
      error: error => { if (request === this.detailRequest) { this.detailLoading.set(false); this.dialogError.set(errorMessage(error, 'Could not load this message.')); } },
    });
  }

  protected save() {
    const i = this.open();
    if (!i) return;
    this.saving.set(true);
    this.dialogError.set(null);
    this.api.update(i.id, { status: this.nextStatus.value }).subscribe({
      next: () => {
        this.saving.set(false);
        this.open.set(null);
        this.notice.show('Inquiry updated.', 'success');
        this.list.reload();
      },
      error: (e) => { this.saving.set(false); this.dialogError.set(errorMessage(e, 'Could not update the inquiry.')); },
    });
  }

  protected saveResponse() {
    const inquiry = this.open();
    if (!inquiry || !this.response.value.trim() || this.response.invalid) { this.response.markAsTouched(); return; }
    this.saving.set(true); this.dialogError.set(null);
    this.api.respond(inquiry.id, this.response.value).subscribe({
      next: detail => {
        this.open.set(detail); this.nextStatus.setValue(detail.status); this.saving.set(false);
        this.notice.show('Response recorded and inquiry resolved.', 'success'); this.list.reload();
      },
      error: error => { this.saving.set(false); this.dialogError.set(errorMessage(error, 'Could not record the response.')); },
    });
  }
}
