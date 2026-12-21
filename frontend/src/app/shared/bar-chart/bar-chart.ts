import { Component, computed, input } from '@angular/core';

export interface Bar { label: string; value: number; }

/**
 * Small dependency-free SVG column chart. Scales to its container (viewBox), shows value labels,
 * and exposes the data as a visually hidden table for screen readers.
 */
@Component({
  selector: 'app-bar-chart',
  template: `
    <svg class="chart" [attr.viewBox]="'0 0 ' + w + ' ' + h" role="img" [attr.aria-label]="title()" preserveAspectRatio="xMidYMid meet">
      @for (t of ticks(); track t) {
        <line [attr.x1]="left" [attr.x2]="w - 8" [attr.y1]="y(t)" [attr.y2]="y(t)" class="grid" />
        <text [attr.x]="left - 6" [attr.y]="y(t) + 4" class="axis" text-anchor="end">{{ t }}</text>
      }
      @for (b of bars(); track b.label; let i = $index) {
        <rect [attr.x]="x(i)" [attr.y]="y(b.value)" [attr.width]="bw()" [attr.height]="Math.max(0, base - y(b.value))" rx="3" class="bar" />
        @if (b.value > 0) { <text [attr.x]="x(i) + bw() / 2" [attr.y]="y(b.value) - 5" class="val" text-anchor="middle">{{ b.value }}</text> }
        <text [attr.x]="x(i) + bw() / 2" [attr.y]="h - 8" class="axis" text-anchor="middle">{{ b.label }}</text>
      }
    </svg>
    <table class="sr-only">
      <caption>{{ title() }}</caption>
      <thead><tr><th>Category</th><th>Count</th></tr></thead>
      <tbody>@for (b of bars(); track b.label) { <tr><td>{{ b.label }}</td><td>{{ b.value }}</td></tr> }</tbody>
    </table>
  `,
  styles: [`
    :host { display: block; }
    .chart { width: 100%; height: auto; display: block; }
    .grid { stroke: var(--border); stroke-width: 1; }
    .axis { fill: var(--muted); font-size: 11px; }
    .val { fill: var(--text); font-size: 11px; font-weight: 600; }
    .bar { fill: var(--cyan); }
    .bar:hover { fill: var(--navy); }
  `],
})
export class BarChart {
  readonly bars = input.required<Bar[]>();
  readonly title = input('Chart');

  protected readonly Math = Math;
  protected readonly w = 480;
  protected readonly h = 220;
  protected readonly left = 32;
  protected readonly top = 22;
  protected readonly base = this.h - 28;

  private readonly max = computed(() => {
    const m = Math.max(0, ...this.bars().map((b) => b.value));
    // round the top of the axis up to a tidy number so ticks are integers
    return m <= 4 ? 4 : Math.ceil(m / 4) * 4;
  });
  protected readonly ticks = computed(() => [0, 1, 2, 3, 4].map((i) => (this.max() / 4) * i));
  protected readonly bw = computed(() => Math.min(48, ((this.w - this.left - 8) / Math.max(1, this.bars().length)) * 0.6));

  protected y(v: number): number { return this.base - (v / this.max()) * (this.base - this.top); }
  protected x(i: number): number {
    const slot = (this.w - this.left - 8) / Math.max(1, this.bars().length);
    return this.left + i * slot + (slot - this.bw()) / 2;
  }
}
