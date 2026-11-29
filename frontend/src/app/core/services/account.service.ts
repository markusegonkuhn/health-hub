import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AccountProfile, InstanceInfo } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly http = inject(HttpClient);
  private instanceInfo: Promise<InstanceInfo> | null = null;

  /** Registration mode and legal links; read once per app start. */
  getInstanceInfo(): Promise<InstanceInfo> {
    this.instanceInfo ??= firstValueFrom(this.http.get<InstanceInfo>('/api/account/instance'));
    return this.instanceInfo;
  }

  async getAccount(): Promise<AccountProfile> {
    return (await firstValueFrom(this.http.get<{ account: AccountProfile }>('/api/account'))).account;
  }

  async updateBirthYear(birthYear: number | null): Promise<AccountProfile> {
    return (await firstValueFrom(this.http.patch<{ account: AccountProfile }>('/api/account', { birthYear }))).account;
  }

  async acceptConsent(version: string): Promise<void> {
    await firstValueFrom(this.http.post('/api/account/consent', { version }));
  }

  /** The export needs the auth header, so it is fetched here and handed to the browser as a file. */
  async downloadExport(): Promise<void> {
    const response = await firstValueFrom(this.http.get('/api/account/export', { observe: 'response', responseType: 'blob' }));
    const fileName = /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? 'health-hub-export.json';
    const url = URL.createObjectURL(response.body!);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  async deleteAccount(): Promise<void> {
    await firstValueFrom(this.http.delete('/api/account'));
  }
}
