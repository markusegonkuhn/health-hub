import { Component, computed, input, signal } from '@angular/core';
import { ChartPoint, linearScale, niceDomain, ticksFor } from '../../../core/helpers/chart-scale.helper';

const VIEW_WIDTH = 340;
const VIEW_HEIGHT = 130;
const MARGIN = { top: 10, right: 8, bottom: 20, left: 40 };
const BAR_GAP = 2;
const BAR_RADIUS = 2;
const Y_TICK_COUNT = 3;
const TOOLTIP_WIDTH = 92;
const TOOLTIP_HEIGHT = 34;

/** Single-series bar chart for evenly spaced buckets (e.g. steps per hour). */
@Component({
  selector: 'app-bar-chart',
  templateUrl: './bar-chart.html',
})
export class BarChart {
  /** x = bucket start, y = value; buckets are `bucketWidth` apart. */
  readonly points = input.required<ChartPoint[]>();
  readonly label = input.required<string>();
  readonly unit = input('');
  readonly yStep = input(500);
  readonly xMin = input.required<number>();
  readonly xMax = input.required<number>();
  readonly bucketWidth = input.required<number>();
  readonly formatX = input<(x: number) => string>((x) => String(x));
  readonly formatValue = input<(value: number) => string>((value) => String(Math.round(value)));

  protected readonly viewBox = `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`;
  protected readonly plotLeft = MARGIN.left;
  protected readonly plotRight = VIEW_WIDTH - MARGIN.right;
  protected readonly plotTop = MARGIN.top;
  protected readonly plotBottom = VIEW_HEIGHT - MARGIN.bottom;
  protected readonly tooltipWidth = TOOLTIP_WIDTH;
  protected readonly tooltipHeight = TOOLTIP_HEIGHT;
  protected readonly radius = BAR_RADIUS;

  protected readonly activeIndex = signal<number | null>(null);

  private readonly yDomain = computed(() => {
    const domain = niceDomain([0, ...this.points().map((point) => point.y)], this.yStep());
    return { min: 0, max: domain.max };
  });
  private readonly scaleX = computed(() => linearScale({ min: this.xMin(), max: this.xMax() }, this.plotLeft, this.plotRight));
  private readonly scaleY = computed(() => linearScale(this.yDomain(), this.plotBottom, this.plotTop));

  protected readonly bars = computed(() => {
    const scaleX = this.scaleX();
    const scaleY = this.scaleY();
    const width = Math.max(1, scaleX(this.xMin() + this.bucketWidth()) - scaleX(this.xMin()) - BAR_GAP);
    return this.points().map((point) => {
      const top = scaleY(point.y);
      return { x: scaleX(point.x) + BAR_GAP / 2, y: top, width, height: Math.max(0, this.plotBottom - top), point };
    });
  });

  protected readonly yTicks = computed(() =>
    ticksFor(this.yDomain(), Y_TICK_COUNT).map((value) => ({ value, label: this.formatValue()(value), y: this.scaleY()(value) })),
  );

  /** The right label names the last bucket, not the instant after it. */
  protected readonly xLabels = computed(() => [
    { x: this.plotLeft, text: this.formatX()(this.xMin()), anchor: 'start' },
    { x: this.plotRight, text: this.formatX()(this.xMax() - this.bucketWidth()), anchor: 'end' },
  ]);

  protected readonly tooltip = computed(() => {
    const index = this.activeIndex();
    const bar = index === null ? null : this.bars()[index];
    if (!bar) {
      return null;
    }
    const flipLeft = bar.x + bar.width + TOOLTIP_WIDTH > this.plotRight;
    return {
      boxX: flipLeft ? bar.x - TOOLTIP_WIDTH - BAR_GAP : bar.x + bar.width + BAR_GAP,
      boxY: this.plotTop,
      value: `${this.formatValue()(bar.point.y)} ${this.unit()}`.trim(),
      at: this.formatX()(bar.point.x),
    };
  });

  protected activate(index: number): void {
    this.activeIndex.set(index);
  }

  protected clear(): void {
    this.activeIndex.set(null);
  }
}
