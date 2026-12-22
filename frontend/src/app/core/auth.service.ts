import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs';

export type Role = 'admin' | 'finance_officer' | 'department_head';
export interface User {
  id: string; name: string; email: string; role: Role;
  department?: { _id: string; name: string; code: string } | null;
}

const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin', finance_officer: 'Finance Officer', department_head: 'Department Head',
};

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  readonly user = signal<User | null>(this.restore());

  get token(): string | null { return localStorage.getItem('bw_token'); }

  private restore(): User | null {
    try { return JSON.parse(localStorage.getItem('bw_user') || 'null'); } catch { return null; }
  }

  login(email: string, password: string) {
    return this.http.post<{ token: string; user: User }>('/api/auth/login', { email, password }).pipe(
      tap((res) => {
        localStorage.setItem('bw_token', res.token);
        localStorage.setItem('bw_user', JSON.stringify(res.user));
        this.user.set(res.user);
      })
    );
  }

  logout() {
    localStorage.removeItem('bw_token');
    localStorage.removeItem('bw_user');
    this.user.set(null);
    this.router.navigate(['/login']);
  }

  isLoggedIn() { return !!this.token && !!this.user(); }
  hasRole(...roles: Role[]) { const u = this.user(); return !!u && roles.includes(u.role); }
  roleLabel(r: Role) { return ROLE_LABELS[r]; }
}
