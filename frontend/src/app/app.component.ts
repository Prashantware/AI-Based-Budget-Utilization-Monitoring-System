import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService, Role } from './core/auth.service';

interface NavLink { path: string; label: string; icon: string; roles?: Role[]; }

const LINKS: NavLink[] = [
  { path: '/dashboard', label: 'Dashboard', icon: '📊' },
  { path: '/budgets', label: 'Budgets', icon: '💰' },
  { path: '/expenditures', label: 'Expenditures', icon: '🧾' },
  { path: '/alerts', label: 'Alerts', icon: '🚨' },
  { path: '/reports', label: 'Reports', icon: '📄' },
  { path: '/admin/users', label: 'Users & Departments', icon: '👥', roles: ['admin'] },
  { path: '/admin/thresholds', label: 'Threshold Rules', icon: '⚙️', roles: ['admin'] },
  { path: '/admin/audit', label: 'Audit Logs', icon: '🛡️', roles: ['admin'] },
];

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    @if (auth.user(); as u) {
      <div class="layout">
        <aside class="sidebar">
          <div class="brand">₹ BudgetWatch</div>
          <nav>
            @for (l of links(); track l.path) {
              <a [routerLink]="l.path" routerLinkActive="active">{{ l.icon }} {{ l.label }}</a>
            }
          </nav>
          <div class="user-box">
            <strong>{{ u.name }}</strong>
            <small>{{ auth.roleLabel(u.role) }}</small>
            @if (u.department) { <small>{{ u.department.name }}</small> }
            <button class="btn btn-light" (click)="auth.logout()">Logout</button>
          </div>
        </aside>
        <main class="content"><router-outlet /></main>
      </div>
    } @else {
      <router-outlet />
    }
  `,
})
export class AppComponent {
  auth = inject(AuthService);
  links = computed(() => LINKS.filter((l) => !l.roles || (this.auth.user() && l.roles.includes(this.auth.user()!.role))));
}
