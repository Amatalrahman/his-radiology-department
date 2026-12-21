import { Component, computed, input } from '@angular/core';
import { humanize } from '../../core/format';

/** Coloured pill for any status string (appointment, exam, inquiry, sync). Colour comes from a CSS class `st-<value>`. */
@Component({
  selector: 'app-status-badge',
  template: `<span class="pill" [class]="'pill st-' + value().toLowerCase()">{{ label() }}</span>`,
})
export class StatusBadge {
  readonly value = input.required<string>();
  protected readonly label = computed(() => humanize(this.value()));
}
