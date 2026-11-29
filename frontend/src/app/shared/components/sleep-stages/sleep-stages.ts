import { Component, computed, inject, input } from '@angular/core';
import { linearScale } from '../../../core/helpers/chart-scale.helper';
import { I18nService } from '../../../core/i18n/i18n.service';
import { SleepStage } from '../../../core/models/api.models';

const VIEW_WIDTH = 340;
const VIEW_HEIGHT = 120;
const MARGIN = { top: 8, right: 8, bottom: 20, left: 46 };
/** Top to bottom, as in a clinical hypnogram. */
const STAGE_ORDER = ['AWAKE', 'REM', 'LIGHT', 'DEEP'];

/** Hypnogram: the night's sleep stages as a step line, awake at the top, deep sleep at the bottom. */
@Component({
  selector: 'app-sleep-stages',
  templateUrl: './sleep-stages.html',
})
export class SleepStages {
  private readonly i18n = inject(I18nService);

  readonly stages = input.required<SleepStage[]>();
  readonly start = input.required<number>();
  readonly end = input.required<number>();
  readonly label = input.required<string>();

  protected readonly viewBox = `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`;
  protected readonly plotLeft = MARGIN.left;
  protected readonly plotRight = VIEW_WIDTH - MARGIN.right;
  protected readonly plotBottom = VIEW_HEIGHT - MARGIN.bottom;

  private readonly rowHeight = (VIEW_HEIGHT - MARGIN.top - MARGIN.bottom) / STAGE_ORDER.length;
  private readonly scaleX = computed(() => linearScale({ min: this.start(), max: this.end() }, this.plotLeft, this.plotRight));

  private rowCenter(type: string): number {
    const row = Math.max(0, STAGE_ORDER.indexOf(type));
    return MARGIN.top + row * this.rowHeight + this.rowHeight / 2;
  }

  protected readonly rows = computed(() =>
    STAGE_ORDER.map((type) => ({ type, y: this.rowCenter(type), label: this.i18n.translate(`sleep.stage.${type}`) })),
  );

  /** One horizontal segment per stage plus the vertical jumps between them. */
  protected readonly path = computed(() => {
    const scaleX = this.scaleX();
    const sorted = [...this.stages()].sort((left, right) => left.start - right.start);
    return sorted
      .map((stage, index) => {
        const y = this.rowCenter(stage.type);
        const move = index === 0 ? 'M' : 'L';
        return `${move}${scaleX(stage.start).toFixed(1)},${y.toFixed(1)}L${scaleX(stage.end).toFixed(1)},${y.toFixed(1)}`;
      })
      .join('');
  });

  protected readonly deepBlocks = computed(() => {
    const scaleX = this.scaleX();
    return this.stages()
      .filter((stage) => stage.type === 'DEEP')
      .map((stage) => ({
        x: scaleX(stage.start),
        width: Math.max(1, scaleX(stage.end) - scaleX(stage.start)),
        y: this.rowCenter('DEEP') - this.rowHeight / 2 + 2,
        height: this.rowHeight - 4,
      }));
  });

  protected readonly timeLabels = computed(() => [
    { x: this.plotLeft, text: this.i18n.formatTime(this.start()), anchor: 'start' },
    { x: this.plotRight, text: this.i18n.formatTime(this.end()), anchor: 'end' },
  ]);
}
