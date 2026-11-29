import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

/** Switch between the three views of the Verlauf screen. */
@Component({
  selector: 'app-history-tabs',
  imports: [RouterLink, RouterLinkActive, TranslatePipe],
  templateUrl: './history-tabs.html',
})
export class HistoryTabs {
  protected readonly tabs = [
    { route: '/history/trends', labelKey: 'history.tab.trends' },
    { route: '/history/day', labelKey: 'history.tab.day' },
    { route: '/history/workouts', labelKey: 'history.tab.workouts' },
    { route: '/history/load', labelKey: 'history.tab.load' },
    { route: '/history/effects', labelKey: 'history.tab.effects' },
  ];
}
