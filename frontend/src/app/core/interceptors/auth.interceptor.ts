import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

const UNAUTHORIZED_STATUS = 401;
const SESSION_ENDPOINT_PREFIX = '/api/auth/';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const authService = inject(AuthService);
  const token = authService.getToken();
  const authorizedRequest = token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;

  return next(authorizedRequest).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === UNAUTHORIZED_STATUS && !request.url.startsWith(SESSION_ENDPOINT_PREFIX)) {
        authService.endLocalSession();
      }
      return throwError(() => error);
    }),
  );
};
