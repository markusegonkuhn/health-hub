import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AccessRequest } from '../models/api.models';

const API_PATH = '/api/access-requests';
type AccessRequestsResponse = { accessRequests: AccessRequest[] };

@Injectable({ providedIn: 'root' })
export class AccessRequestsService {
  private readonly http = inject(HttpClient);

  /** Public: the landing page form. `website` is the honeypot and stays empty for people. */
  async submit(email: string, message: string, website: string): Promise<void> {
    await firstValueFrom(this.http.post(API_PATH, { email, message: message || undefined, website: website || undefined }));
  }

  async list(): Promise<AccessRequest[]> {
    return (await firstValueFrom(this.http.get<AccessRequestsResponse>(API_PATH))).accessRequests;
  }

  async invite(requestId: string): Promise<AccessRequest[]> {
    return (await firstValueFrom(this.http.post<AccessRequestsResponse>(`${API_PATH}/${requestId}/invite`, {}))).accessRequests;
  }

  async decline(requestId: string): Promise<AccessRequest[]> {
    return (await firstValueFrom(this.http.delete<AccessRequestsResponse>(`${API_PATH}/${requestId}`))).accessRequests;
  }
}
