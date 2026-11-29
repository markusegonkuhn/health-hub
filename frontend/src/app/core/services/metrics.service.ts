import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MetricsOverview } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class MetricsService {
  private readonly http = inject(HttpClient);

  getOverview(): Promise<MetricsOverview> {
    return firstValueFrom(this.http.get<MetricsOverview>('/api/metrics/overview'));
  }
}
