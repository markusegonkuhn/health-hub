import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { LoadOverview } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class LoadService {
  private readonly http = inject(HttpClient);

  getOverview(days: number): Promise<LoadOverview> {
    return firstValueFrom(this.http.get<LoadOverview>('/api/load', { params: { days } }));
  }
}
