import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  if (auth.isPasswordRecovery()) {
    return router.createUrlTree(['/recovery']);
  }
  return auth.session() ? true : router.createUrlTree(['/auth']);
};

export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ready;
  if (auth.isPasswordRecovery()) {
    return router.createUrlTree(['/recovery']);
  }
  return auth.session() ? router.createUrlTree(['/']) : true;
};
