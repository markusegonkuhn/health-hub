import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class BodyWeightService {
  private readonly http = inject(HttpClient);

  saveWeight(weightKg: number): Promise<{ day: string; weightKg: number }> {
    return firstValueFrom(this.http.post<{ day: string; weightKg: number }>('/api/body-weight', { weightKg }));
  }
}
