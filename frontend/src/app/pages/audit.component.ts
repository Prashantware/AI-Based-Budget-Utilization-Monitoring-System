import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ApiService, errMsg } from '../core/api.service';

@Component({
  selector: 'app-audit',
  standalone: true,
  imports: [FormsModule, DatePipe],
  template: `
    <div class="toolbar">
      <div><h1>Audit Logs</h1><p class="sub" style="margin:0">Every financial change is recorded</p></div>
      <span class="spacer"></span>
      <label class="f">Entity<select [(ngModel)]="f.entity" (ngModelChange)="go(1)"><option value="">All</option><option>Budget</option><option>Expenditure</option><option>Alert</option><option>User</option><option>Department</option><option>Thresholds</option></select></label>
      <label class="f">Action<select [(ngModel)]="f.action" (ngModelChange)="go(1)"><option value="">All</option><option>CREATE</option><option>UPDATE</option><option>DELETE</option><option>RESOLVE</option><option>ACKNOWLEDGE</option><option>LOGIN</option><option>SCAN</option></select></label>
    </div>
    @if (error()) { <div class="msg msg-err">{{ error() }}</div> }
    <div class="card table-wrap">
      <table>
        <tr><th>Time</th><th>User</th><th>Role</th><th>Action</th><th>Entity</th><th>Summary</th></tr>
        @for (l of items(); track l._id) {
          <tr><td>{{ l.timestamp | date:'dd MMM yyyy, HH:mm:ss' }}</td><td>{{ l.userName }}</td><td>{{ l.role }}</td><td><span class="badge stat-warn">{{ l.action }}</span></td><td>{{ l.entity }}</td><td>{{ l.summary }}</td></tr>
        } @empty { <tr><td colspan="6" class="muted">No log entries.</td></tr> }
      </table>
      <div class="row-actions" style="margin-top:12px;align-items:center">
        <button class="btn btn-outline btn-sm" [disabled]="page() <= 1" (click)="go(page() - 1)">← Prev</button>
        <span class="muted">Page {{ page() }} of {{ pages() }}</span>
        <button class="btn btn-outline btn-sm" [disabled]="page() >= pages()" (click)="go(page() + 1)">Next →</button>
      </div>
    </div>
  `,
})
export class AuditComponent implements OnInit {
  private api = inject(ApiService);
  items = signal<any[]>([]); page = signal(1); pages = signal(1); error = signal('');
  f: any = { entity: '', action: '' };
  ngOnInit() { this.go(1); }
  go(p: number) {
    this.api.get('/audit', { ...this.f, page: p }).subscribe({
      next: (r) => { this.items.set(r.items); this.page.set(r.page); this.pages.set(r.pages); },
      error: (e) => this.error.set(errMsg(e)),
    });
  }
}
