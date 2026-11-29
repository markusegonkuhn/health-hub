import { Component, computed, input, signal } from '@angular/core';
import {
  areaPath,
  BandPoint,
  ChartPoint,
  Domain,
  linearScale,
  linePath,
  nearestPoint,
  niceDomain,
  ticksFor,
} from '../../../core/helpers/chart-scale.helper';

const VIEW_WIDTH = 340;
const VIEW_HEIGHT = 150;
const MARGIN = { top: 10, right: 8, bottom: 20, left: 34 };
const Y_TICK_COUNT = 3;
const TOOLTIP_WIDTH = 92;
const TOOLTIP_HEIGHT = 34;
const TOOLTIP_OFFSET = 8;

/**
 * Single-series line chart in plain SVG: recessive grid, 2 px line, optional
 * normal-range band and event marker, crosshair with tooltip on hover or touch.
 * One series per chart by design; the caller's heading names it.
 */
@Component({
  selector: 'app-line-chart',
  templateUrl: './line-chart.html',
})
export class LineChart {
  readonly points = input.required<ChartPoint[]>();
  /** Accessible name, e.g. "Puls der letzten 3 Minuten". */
  readonly label = input.required<string>();
  readonly unit = input('');
  /** Gridline step on the y axis, e.g. 10 for bpm. */
  readonly yStep = input(10);
  readonly xDomain = input<Domain | null>(null);
  readonly formatX = input<(x: number) => string>((x) => String(Math.round(x)));
  /** A gap on the x axis wider than this breaks the line (lost contact, pause). */
  readonly maxGap = input(Number.POSITIVE_INFINITY);
  /** Shaded personal normal range, which may change over time. */
  readonly band = input<BandPoint[]>([]);
  /** Formats values on the y axis and in the tooltip (decimals, sign). */
  readonly formatValue = input<(value: number) => string>((value) => String(Math.round(value)));
  /** Upper bound the axis never exceeds, e.g. 100 for a percentage. */
  readonly yMax = input<number | null>(null);
  /** Vertical marker, e.g. the end of exertion. */
  readonly markerX = input<number | null>(null);

  protected readonly viewBox = `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`;
  protected readonly plotLeft = MARGIN.left;
  protected readonly plotRight = VIEW_WIDTH - MARGIN.right;
  protected readonly plotTop = MARGIN.top;
  protected readonly plotBottom = VIEW_HEIGHT - MARGIN.bottom;
  protected readonly tooltipWidth = TOOLTIP_WIDTH;
  protected readonly tooltipHeight = TOOLTIP_HEIGHT;

  private readonly hoverX = signal<number | null>(null);

  private readonly yDomain = computed(() => {
    const values = this.points().map((point) => point.y);
    const bandValues = this.band().flatMap((point) => [point.low, point.high]);
    const domain = niceDomain([...values, ...bandValues], this.yStep());
    const cap = this.yMax();
    if (cap === null || domain.max <= cap) {
      return domain;
    }
    // Shift the whole window down so the step count, and with it the middle gridline, stays round.
    return { min: domain.min - (domain.max - cap), max: cap };
  });

  private readonly resolvedXDomain = computed<Domain>(() => {
    const fixed = this.xDomain();
    if (fixed) {
      return fixed;
    }
    const xs = this.points().map((point) => point.x);
    return xs.length > 1 ? { min: Math.min(...xs), max: Math.max(...xs) } : { min: 0, max: 1 };
  });

  private readonly scaleX = computed(() => linearScale(this.resolvedXDomain(), this.plotLeft, this.plotRight));
  private readonly scaleY = computed(() => linearScale(this.yDomain(), this.plotBottom, this.plotTop));

  protected readonly path = computed(() => linePath(this.points(), this.scaleX(), this.scaleY(), this.maxGap()));

  protected readonly yTicks = computed(() =>
    ticksFor(this.yDomain(), Y_TICK_COUNT).map((value) => ({ value, label: this.formatValue()(value), y: this.scaleY()(value) })),
  );

  protected readonly xLabels = computed(() => {
    const domain = this.resolvedXDomain();
    return [
      { x: this.plotLeft, text: this.formatX()(domain.min), anchor: 'start' },
      { x: this.plotRight, text: this.formatX()(domain.max), anchor: 'end' },
    ];
  });

  protected readonly bandPath = computed(() => areaPath(this.band(), this.scaleX(), this.scaleY(), this.maxGap()));

  protected readonly markerPosition = computed(() => {
    const marker = this.markerX();
    return marker === null ? null : this.scaleX()(marker);
  });

  protected readonly hovered = computed(() => {
    const hoverX = this.hoverX();
    if (hoverX === null) {
      return null;
    }
    const domain = this.resolvedXDomain();
    const dataX = domain.min + ((hoverX - this.plotLeft) / (this.plotRight - this.plotLeft)) * (domain.max - domain.min);
    const point = nearestPoint(this.points(), dataX);
    if (!point) {
      return null;
    }
    const x = this.scaleX()(point.x);
    const y = this.scaleY()(point.y);
    const flipLeft = x + TOOLTIP_OFFSET + TOOLTIP_WIDTH > this.plotRight;
    return {
      x,
      y,
      boxX: flipLeft ? x - TOOLTIP_OFFSET - TOOLTIP_WIDTH : x + TOOLTIP_OFFSET,
      boxY: this.plotTop,
      value: `${this.formatValue()(point.y)} ${this.unit()}`.trim(),
      at: this.formatX()(point.x),
    };
  });

  protected trackPointer(event: PointerEvent): void {
    const svg = event.currentTarget as SVGSVGElement;
    const bounds = svg.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width) * VIEW_WIDTH;
    this.hoverX.set(Math.min(this.plotRight, Math.max(this.plotLeft, x)));
  }

  protected clearPointer(): void {
    this.hoverX.set(null);
  }
}
