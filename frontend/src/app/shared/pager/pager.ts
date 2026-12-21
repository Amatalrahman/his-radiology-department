import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-pager',
  template: `
    <div class="pager">
      <span>{{ totalCount() }} {{ noun() }}</span>
      <div class="pager-controls">
        <button type="button" class="btn btn-light btn-small" [disabled]="page() <= 1" (click)="pageChange.emit(page() - 1)">Previous</button>
        <span>Page {{ page() }} of {{ totalPages() || 1 }}</span>
        <button type="button" class="btn btn-light btn-small" [disabled]="page() >= totalPages()" (click)="pageChange.emit(page() + 1)">Next</button>
      </div>
    </div>
  `,
  styles: [`
    .pager { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 16px; }
    .pager-controls { display: flex; align-items: center; gap: 12px; }
  `],
})
export class Pager {
  readonly page = input.required<number>();
  readonly totalPages = input.required<number>();
  readonly totalCount = input(0);
  readonly noun = input('items');
  readonly pageChange = output<number>();
}
