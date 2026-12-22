import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { errMsg } from '../core/api.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="login-wrap">
      <div class="login-card">
        <h1>₹ BudgetWatch</h1>
        <p class="sub">AI-Based Budget Utilization Monitoring System</p>
        @if (error()) { <div class="msg msg-err">{{ error() }}</div> }
        <form (ngSubmit)="submit()">
          <label class="f">Email <input type="email" name="email" [(ngModel)]="email" required autocomplete="username"></label>
          <label class="f">Password <input type="password" name="password" [(ngModel)]="password" required autocomplete="current-password"></label>
          <button class="btn" style="width:100%" [disabled]="loading()">{{ loading() ? 'Signing in…' : 'Sign in' }}</button>
        </form>
        <div class="demo">
          <p class="muted" style="margin:16px 0 4px">Demo accounts (remove before real use):</p>
          <button class="btn btn-outline btn-sm" type="button" (click)="fill('admin@budget.gov.in','Admin@123')">Admin</button>
          <button class="btn btn-outline btn-sm" type="button" (click)="fill('finance@budget.gov.in','Finance@123')">Finance Officer</button>
          <button class="btn btn-outline btn-sm" type="button" (click)="fill('head.mohfw@budget.gov.in','Head@1234')">Dept Head (Health)</button>
        </div>
      </div>
    </div>
  `,
})
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);
  email = ''; password = '';
  loading = signal(false); error = signal('');

  constructor() { if (this.auth.isLoggedIn()) this.router.navigate(['/dashboard']); }

  fill(e: string, p: string) { this.email = e; this.password = p; }

  submit() {
    this.loading.set(true); this.error.set('');
    this.auth.login(this.email, this.password).subscribe({
      next: () => this.router.navigate(['/dashboard']),
      error: (e) => { this.error.set(errMsg(e)); this.loading.set(false); },
    });
  }
}
