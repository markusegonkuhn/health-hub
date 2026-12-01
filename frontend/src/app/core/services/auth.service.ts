import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthenticatedUser, AuthResponse } from '../models/api.models';

const TOKEN_STORAGE_KEY = 'healthhub.token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly token = signal<string | null>(this.readStoredToken());
  private readonly user = signal<AuthenticatedUser | null>(null);

  readonly currentUser = this.user.asReadonly();

  getToken(): string | null {
    return this.token();
  }

  async login(email: string, password: string): Promise<void> {
    const response = await firstValueFrom(this.http.post<AuthResponse>('/api/auth/login', { email, password }));
    this.storeToken(response.token);
    this.user.set(response.user);
  }

  /** After the consent page: the server has stored the consent, the app may open up. */
  markConsentGiven(): void {
    this.user.update((user) => (user ? { ...user, needsConsent: false } : user));
  }

  /** Leaves the PWA for Google; the server redirects back to /login with a one-time code. */
  startGoogleSignIn(): void {
    window.location.assign('/api/auth/google/start');
  }

  /**
   * Redeems the one-time code of the Google sign-in. The server only accepts it
   * together with the cookie of the browser that started the sign-in, so a link
   * sent by someone else cannot sign this browser into their account.
   */
  async completeGoogleSignIn(signInCode: string): Promise<void> {
    const response = await firstValueFrom(this.http.post<AuthResponse>('/api/auth/google/exchange', { signInCode }));
    this.storeToken(response.token);
    this.user.set(response.user);
  }

  /** Restores the session on app start; silently clears an expired token. */
  async restoreSession(): Promise<boolean> {
    if (!this.token()) {
      return false;
    }
    try {
      const response = await firstValueFrom(this.http.get<{ user: AuthenticatedUser }>('/api/auth/me'));
      this.user.set(response.user);
      return true;
    } catch {
      this.clearSession();
      return false;
    }
  }

  /** Ends the session on every device; the local sign-out happens even if the server is unreachable. */
  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.http.post<void>('/api/auth/logout', {}));
    } catch {
      // Offline or already expired: nothing left to revoke from here.
    }
    this.endLocalSession();
  }

  /** For an already rejected token (401): forget it here without asking the server again. */
  endLocalSession(): void {
    this.clearSession();
    void this.router.navigate(['/login']);
  }

  private storeToken(token: string): void {
    this.token.set(token);
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  }

  private clearSession(): void {
    this.token.set(null);
    this.user.set(null);
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }

  private readStoredToken(): string | null {
    try {
      return localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  }
}
