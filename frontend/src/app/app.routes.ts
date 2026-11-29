import { Routes } from '@angular/router';
import { authGuard, consentGuard, guestGuard, landingGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [landingGuard],
    loadComponent: () => import('./features/landing/landing').then((m) => m.Landing),
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/login/login').then((m) => m.Login),
  },
  {
    path: 'consent',
    canActivate: [consentGuard],
    loadComponent: () => import('./features/consent/consent').then((m) => m.Consent),
  },
  {
    path: 'welcome',
    canActivate: [authGuard],
    loadComponent: () => import('./features/welcome/welcome').then((m) => m.Welcome),
  },
  {
    path: 'today',
    canActivate: [authGuard],
    loadComponent: () => import('./features/today/today').then((m) => m.Today),
  },
  {
    path: 'blood-pressure',
    canActivate: [authGuard],
    loadComponent: () => import('./features/blood-pressure/blood-pressure').then((m) => m.BloodPressure),
  },
  {
    path: 'lab',
    canActivate: [authGuard],
    loadComponent: () => import('./features/lab-results/lab-results').then((m) => m.LabResults),
  },
  {
    path: 'heart-rate',
    canActivate: [authGuard],
    loadComponent: () => import('./features/heart-rate/heart-rate').then((m) => m.HeartRate),
  },
  {
    path: 'heart-rate/:sessionId',
    canActivate: [authGuard],
    loadComponent: () => import('./features/session-detail/session-detail').then((m) => m.SessionDetail),
  },
  { path: 'history', pathMatch: 'full', redirectTo: 'history/trends' },
  {
    path: 'history/trends',
    canActivate: [authGuard],
    loadComponent: () => import('./features/history/trends/trends').then((m) => m.Trends),
  },
  {
    path: 'history/day',
    canActivate: [authGuard],
    loadComponent: () => import('./features/history/day/day').then((m) => m.Day),
  },
  {
    path: 'history/day/:day',
    canActivate: [authGuard],
    loadComponent: () => import('./features/history/day/day').then((m) => m.Day),
  },
  {
    path: 'history/workouts',
    canActivate: [authGuard],
    loadComponent: () => import('./features/history/workouts/workouts').then((m) => m.Workouts),
  },
  {
    path: 'history/workouts/:workoutId',
    canActivate: [authGuard],
    loadComponent: () => import('./features/history/workout-detail/workout-detail').then((m) => m.WorkoutDetail),
  },
  {
    path: 'history/load',
    canActivate: [authGuard],
    loadComponent: () => import('./features/history/load/load').then((m) => m.Load),
  },
  {
    path: 'history/effects',
    canActivate: [authGuard],
    loadComponent: () => import('./features/history/effects/effects').then((m) => m.Effects),
  },
  {
    path: 'connections',
    canActivate: [authGuard],
    loadComponent: () => import('./features/connections/connections').then((m) => m.Connections),
  },
  { path: '**', redirectTo: 'today' },
];
