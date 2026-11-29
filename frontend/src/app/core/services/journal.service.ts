import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { DayNote, DayTag, TagEffect } from '../models/api.models';

const API_PATH = '/api/journal';

@Injectable({ providedIn: 'root' })
export class JournalService {
  private readonly http = inject(HttpClient);

  async getNote(day: string): Promise<DayNote> {
    const response = await firstValueFrom(this.http.get<{ notes: DayNote[] }>(API_PATH, { params: { from: day } }));
    return response.notes.find((note) => note.day === day) ?? { day, tags: [] };
  }

  async saveNote(day: string, tags: DayTag[]): Promise<DayNote> {
    const response = await firstValueFrom(this.http.put<{ note: DayNote }>(`${API_PATH}/${day}`, { tags }));
    return response.note;
  }

  async getEffects(): Promise<TagEffect[]> {
    const response = await firstValueFrom(this.http.get<{ effects: TagEffect[] }>(`${API_PATH}/effects`));
    return response.effects;
  }
}
