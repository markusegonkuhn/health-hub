import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

// Both are injected before the first await: the injection context ends there.

/** Signed in, and the health data consent given: otherwise login or the consent page. */
export const authGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);
  if (!authService.currentUser() && !(await authService.restoreSession())) {
    return router.createUrlTree(['/login']);
  }
  return authService.currentUser()!.needsConsent ? router.createUrlTree(['/consent']) : true;
};

/** The consent page only while the consent is still missing. */
export const consentGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);
  if (!authService.currentUser() && !(await authService.restoreSession())) {
    return router.createUrlTree(['/login']);
  }
  return authService.currentUser()!.needsConsent ? true : router.createUrlTree(['/today']);
};

export const guestGuard: CanActivateFn = async () => {
  const authService = inject(AuthService);
  const router = inject(Router);
  if (authService.currentUser() || (await authService.restoreSession())) {
    return router.createUrlTree(['/today']);
  }
  return true;
};
