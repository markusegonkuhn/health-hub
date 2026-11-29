import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { LabResult } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class LabResultsService {
  private readonly http = inject(HttpClient);

  async getLatest(): Promise<LabResult | null> {
    const response = await firstValueFrom(this.http.get<{ labResult: LabResult | null }>('/api/lab-results/latest'));
    return response.labResult;
  }
}
