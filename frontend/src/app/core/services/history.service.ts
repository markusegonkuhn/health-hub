import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { DayView, MetricTrend, WorkoutDetail, WorkoutSummary } from '../models/api.models';

const API_PATH = '/api/history';

@Injectable({ providedIn: 'root' })
export class HistoryService {
  private readonly http = inject(HttpClient);

  async getTrends(days: number): Promise<MetricTrend[]> {
    const response = await firstValueFrom(this.http.get<{ metrics: MetricTrend[] }>(`${API_PATH}/trends`, { params: { days } }));
    return response.metrics;
  }

  getDay(day: string): Promise<DayView> {
    return firstValueFrom(this.http.get<DayView>(`${API_PATH}/days/${day}`));
  }

  async listWorkouts(): Promise<WorkoutSummary[]> {
    const response = await firstValueFrom(this.http.get<{ workouts: WorkoutSummary[] }>(`${API_PATH}/workouts`));
    return response.workouts;
  }

  async getWorkout(workoutId: string): Promise<WorkoutDetail> {
    const response = await firstValueFrom(this.http.get<{ workout: WorkoutDetail }>(`${API_PATH}/workouts/${workoutId}`));
    return response.workout;
  }
}
