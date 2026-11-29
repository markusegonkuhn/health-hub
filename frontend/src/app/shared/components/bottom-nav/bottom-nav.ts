import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

interface NavigationItem {
  route: string;
  labelKey: string;
  iconPath: string;
}

@Component({
  selector: 'app-bottom-nav',
  imports: [RouterLink, RouterLinkActive, TranslatePipe],
  templateUrl: './bottom-nav.html',
  styleUrl: './bottom-nav.scss',
})
export class BottomNav {
  protected readonly navigationItems: NavigationItem[] = [
    {
      route: '/today',
      labelKey: 'nav.today',
      iconPath: 'M4.5 11 12 4.5l7.5 6.5v8.5h-5v-5h-5v5h-5V11Z',
    },
    {
      route: '/blood-pressure',
      labelKey: 'nav.bloodPressure',
      iconPath: 'M5 12a7 7 0 1 0 14 0 7 7 0 0 0-14 0Zm7 0 3.5-3.5M12 5v1.5m7 5.5h-1.5M5 12h1.5',
    },
    {
      route: '/heart-rate',
      labelKey: 'nav.heartRate',
      iconPath: 'M3.5 12h4l2-4.5 4 9 2-4.5h5',
    },
    {
      route: '/history',
      labelKey: 'nav.history',
      iconPath: 'M4 19.5h16M6.5 15.5l4-5 3 3 4.5-6',
    },
    {
      route: '/connections',
      labelKey: 'nav.connections',
      iconPath: 'M10 14a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1 1M14 10a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1-1',
    },
  ];
}
