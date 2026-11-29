import { Component, computed, input } from '@angular/core';
import { linearScale, niceDomain, ticksFor } from '../../../core/helpers/chart-scale.helper';

const VIEW_SIZE = 240;
/** The right margin leaves room for the centred label of the last x tick. */
const MARGIN = { top: 8, right: 16, bottom: 22, left: 38 };
const AXIS_STEP_MS = 100;
const TICK_COUNT = 3;

/**
 * Poincaré plot: every beat interval against the next one. A tight cloud along
 * the diagonal is a regular rhythm; its width is beat-to-beat variability;
 * isolated points far off the diagonal are ectopic beats or artefacts.
 */
@Component({
  selector: 'app-poincare-plot',
  templateUrl: './poincare-plot.html',
})
export class PoincarePlot {
  /** Cleaned RR intervals in ms. */
  readonly intervals = input.required<number[]>();
  readonly label = input.required<string>();

  protected readonly viewBox = `0 0 ${VIEW_SIZE} ${VIEW_SIZE}`;
  protected readonly plotMin = MARGIN.left;
  protected readonly plotMax = VIEW_SIZE - MARGIN.right;
  protected readonly plotTop = MARGIN.top;
  protected readonly plotBottom = VIEW_SIZE - MARGIN.bottom;

  private readonly domain = computed(() => niceDomain(this.intervals(), AXIS_STEP_MS));
  private readonly scaleX = computed(() => linearScale(this.domain(), this.plotMin, this.plotMax));
  private readonly scaleY = computed(() => linearScale(this.domain(), this.plotBottom, this.plotTop));

  protected readonly dots = computed(() => {
    const intervals = this.intervals();
    const scaleX = this.scaleX();
    const scaleY = this.scaleY();
    return intervals.slice(1).map((next, index) => ({ cx: scaleX(intervals[index]), cy: scaleY(next) }));
  });

  protected readonly ticks = computed(() =>
    ticksFor(this.domain(), TICK_COUNT).map((value) => ({ value, x: this.scaleX()(value), y: this.scaleY()(value) })),
  );

  protected readonly diagonal = computed(() => {
    const { min, max } = this.domain();
    return { x1: this.scaleX()(min), y1: this.scaleY()(min), x2: this.scaleX()(max), y2: this.scaleY()(max) };
  });
}
