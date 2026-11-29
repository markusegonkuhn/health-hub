import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { GoogleHealthStatus } from '../models/api.models';

const API_PATH = '/api/google-health';

@Injectable({ providedIn: 'root' })
export class GoogleHealthService {
  private readonly http = inject(HttpClient);

  getStatus(): Promise<GoogleHealthStatus> {
    return firstValueFrom(this.http.get<GoogleHealthStatus>(`${API_PATH}/status`));
  }

  /** Leaves the PWA for Google's consent screen; the callback brings the browser back. */
  async startConnection(): Promise<void> {
    const response = await firstValueFrom(this.http.get<{ url: string }>(`${API_PATH}/connect-url`));
    window.location.assign(response.url);
  }

  /** Starts a sync on the server; progress is read from the status. */
  async startSync(): Promise<void> {
    await firstValueFrom(this.http.post(`${API_PATH}/sync`, {}));
  }

  async disconnect(): Promise<void> {
    await firstValueFrom(this.http.delete(API_PATH));
  }
}
