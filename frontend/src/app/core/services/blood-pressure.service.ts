import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  BloodPressureReading,
  BloodPressureReadingInput,
  BloodPressureSummary,
  PhotoRecognitionResult,
} from '../models/api.models';

const API_PATH = '/api/blood-pressure';

@Injectable({ providedIn: 'root' })
export class BloodPressureService {
  private readonly http = inject(HttpClient);

  getSummary(): Promise<BloodPressureSummary> {
    return firstValueFrom(this.http.get<BloodPressureSummary>(`${API_PATH}/summary`));
  }

  async listReadings(): Promise<BloodPressureReading[]> {
    const response = await firstValueFrom(this.http.get<{ readings: BloodPressureReading[] }>(API_PATH));
    return response.readings;
  }

  async saveReading(input: BloodPressureReadingInput): Promise<BloodPressureReading> {
    const response = await firstValueFrom(this.http.post<{ reading: BloodPressureReading }>(API_PATH, input));
    return response.reading;
  }

  async setFollowsProtocol(readingId: string, followsProtocol: boolean): Promise<BloodPressureReading> {
    const response = await firstValueFrom(
      this.http.patch<{ reading: BloodPressureReading }>(`${API_PATH}/${readingId}`, { followsProtocol }),
    );
    return response.reading;
  }

  async deleteReading(readingId: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${API_PATH}/${readingId}`));
  }

  recognizePhoto(photo: Blob): Promise<PhotoRecognitionResult> {
    const formData = new FormData();
    formData.append('photo', photo, 'display.jpg');
    return firstValueFrom(this.http.post<PhotoRecognitionResult>(`${API_PATH}/recognize`, formData));
  }
}
