import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './auth/auth.guards';

export const routes: Routes = [
  {
    path: 'auth',
    loadComponent: () => import('./auth/auth.page').then((module) => module.AuthPage),
    canActivate: [guestGuard],
  },
  {
    path: 'recovery',
    loadComponent: () =>
      import('./auth/recovery.page').then((module) => module.RecoveryPage),
  },
  {
    path: '',
    loadComponent: () =>
      import('./layout/app-shell').then((module) => module.AppShell),
    canActivate: [authGuard],
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./pages/group-overview/group-overview.page').then(
            (module) => module.GroupOverviewPage,
          ),
      },
      {
        path: 'contacts',
        loadComponent: () =>
          import('./pages/personal-contacts/personal-contacts.page').then(
            (module) => module.PersonalContactsPage,
          ),
      },
      {
        path: 'profile',
        loadComponent: () =>
          import('./pages/profile/profile.page').then((module) => module.ProfilePage),
      },
      {
        path: 'groups/:groupId/admin',
        loadComponent: () =>
          import('./pages/group-admin/group-admin.page').then(
            (module) => module.GroupAdminPage,
          ),
      },
      {
        path: 'groups/:groupId/lists/:listId',
        loadComponent: () =>
          import('./pages/expense-detail/expense-detail.page').then(
            (module) => module.ExpenseDetailPage,
          ),
      },
      {
        path: 'groups/:groupId',
        loadComponent: () =>
          import('./pages/expense-lists/expense-lists.page').then(
            (module) => module.ExpenseListsPage,
          ),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
