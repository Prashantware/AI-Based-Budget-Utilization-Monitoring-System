import { Routes } from '@angular/router';
import { authGuard, roleGuard } from './core/auth.guard';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./pages/login.component').then((m) => m.LoginComponent) },
  {
    path: '',
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', loadComponent: () => import('./pages/dashboard.component').then((m) => m.DashboardComponent) },
      { path: 'budgets', loadComponent: () => import('./pages/budgets.component').then((m) => m.BudgetsComponent) },
      { path: 'expenditures', loadComponent: () => import('./pages/expenditures.component').then((m) => m.ExpendituresComponent) },
      { path: 'alerts', loadComponent: () => import('./pages/alerts.component').then((m) => m.AlertsComponent) },
      { path: 'reports', loadComponent: () => import('./pages/reports.component').then((m) => m.ReportsComponent) },
      { path: 'admin/users', canActivate: [roleGuard('admin')], loadComponent: () => import('./pages/admin.component').then((m) => m.AdminComponent) },
      { path: 'admin/thresholds', canActivate: [roleGuard('admin')], loadComponent: () => import('./pages/thresholds.component').then((m) => m.ThresholdsComponent) },
      { path: 'admin/audit', canActivate: [roleGuard('admin')], loadComponent: () => import('./pages/audit.component').then((m) => m.AuditComponent) },
    ],
  },
  { path: '**', redirectTo: '' },
];
