import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Invitation } from '../models/api.models';

type InvitationsResponse = { invitations: Invitation[] };

@Injectable({ providedIn: 'root' })
export class InvitationsService {
  private readonly http = inject(HttpClient);

  async list(): Promise<Invitation[]> {
    return (await firstValueFrom(this.http.get<InvitationsResponse>('/api/invitations'))).invitations;
  }

  async invite(email: string): Promise<Invitation[]> {
    return (await firstValueFrom(this.http.post<InvitationsResponse>('/api/invitations', { email }))).invitations;
  }

  async withdraw(invitationId: string): Promise<Invitation[]> {
    return (await firstValueFrom(this.http.delete<InvitationsResponse>(`/api/invitations/${invitationId}`))).invitations;
  }
}
