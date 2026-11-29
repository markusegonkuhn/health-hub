import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { HealthStatus } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class HealthStatusService {
  private readonly http = inject(HttpClient);

  getStatus(): Promise<HealthStatus> {
    return firstValueFrom(this.http.get<HealthStatus>('/api/status'));
  }
}
