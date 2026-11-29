import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PolarSessionDetail, PolarSessionInput, PolarSessionListItem } from '../models/api.models';

const API_PATH = '/api/polar-sessions';

@Injectable({ providedIn: 'root' })
export class PolarSessionService {
  private readonly http = inject(HttpClient);

  async listSessions(): Promise<PolarSessionListItem[]> {
    const response = await firstValueFrom(this.http.get<{ sessions: PolarSessionListItem[] }>(API_PATH));
    return response.sessions;
  }

  async getSession(sessionId: string): Promise<PolarSessionDetail> {
    const response = await firstValueFrom(this.http.get<{ session: PolarSessionDetail }>(`${API_PATH}/${sessionId}`));
    return response.session;
  }

  async saveSession(input: PolarSessionInput): Promise<PolarSessionListItem> {
    const response = await firstValueFrom(this.http.post<{ session: PolarSessionListItem }>(API_PATH, input));
    return response.session;
  }

  async deleteSession(sessionId: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${API_PATH}/${sessionId}`));
  }
}
