import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ApiService, errMsg } from '../core/api.service';
import { AuthService } from '../core/auth.service';

@Component({
  selector: 'app-alerts',
  standalone: true,
  imports: [FormsModule, DatePipe],
  template: `
    <div class="toolbar">
      <div><h1>Alerts</h1><p class="sub" style="margin:0">Anomalies found by the monitoring engine</p></div>
      <span class="spacer"></span>
      <label class="f">Status<select [(ngModel)]="f.status" (ngModelChange)="load()"><option value="">All</option><option value="open">Open</option><option value="acknowledged">Acknowledged</option><option value="resolved">Resolved</option></select></label>
      <label class="f">Severity<select [(ngModel)]="f.severity" (ngModelChange)="load()"><option value="">All</option><option>Critical</option><option>High</option><option>Medium</option><option>Low</option></select></label>
      <label class="f">Type<select [(ngModel)]="f.type" (ngModelChange)="load()"><option value="">All</option><option>Under-utilization</option><option>Overspending</option><option>Spike</option><option>Deviation</option><option>Inactivity</option></select></label>
      @if (auth.hasRole('admin','finance_officer')) { <button class="btn" [disabled]="scanning()" (click)="scan()">{{ scanning() ? 'Scanning…' : '⟳ Run scan now' }}</button> }
    </div>
    @if (msg()) { <div class="msg" [class]="'msg ' + (isErr() ? 'msg-err' : 'msg-ok')">{{ msg() }}</div> }
    <div class="card table-wrap">
      <table>
        <tr><th>Raised</th><th>Department</th><th>Type</th><th>Severity</th><th>Details</th><th>Status</th><th></th></tr>
        @for (a of alerts(); track a._id) {
          <tr>
            <td>{{ a.createdAt | date:'dd MMM yyyy, HH:mm' }}</td>
            <td>{{ a.department.code }}</td><td>{{ a.type }}</td>
            <td><span class="badge sev-{{ a.severity }}">{{ a.severity }}</span></td>
            <td style="max-width:420px">{{ a.message }}@if (a.resolutionNote) { <br><small class="muted">Note: {{ a.resolutionNote }}</small> }</td>
            <td><span class="badge st-{{ a.status }}">{{ a.status }}</span></td>
            <td><div class="row-actions">
              @if (a.status === 'open') { <button class="btn btn-outline btn-sm" (click)="ack(a)">Acknowledge</button> }
              @if (a.status !== 'resolved' && auth.hasRole('admin','finance_officer')) { <button class="btn btn-sm" (click)="resolve(a)">Resolve</button> }
            </div></td>
          </tr>
        } @empty { <tr><td colspan="7" class="muted">No alerts match the filters.</td></tr> }
      </table>
    </div>
  `,
})
export class AlertsComponent implements OnInit {
  private api = inject(ApiService);
  auth = inject(AuthService);
  alerts = signal<any[]>([]); msg = signal(''); isErr = signal(false); scanning = signal(false);
  f: any = { status: 'open', severity: '', type: '' };

  ngOnInit() { this.load(); }
  flash(m: string, err = false) { this.msg.set(m); this.isErr.set(err); setTimeout(() => this.msg.set(''), 5000); }
  load() { this.api.get('/alerts', this.f).subscribe({ next: (a) => this.alerts.set(a), error: (e) => this.flash(errMsg(e), true) }); }

  ack(a: any) { this.api.patch(`/alerts/${a._id}/acknowledge`).subscribe({ next: () => this.load(), error: (e) => this.flash(errMsg(e), true) }); }
  resolve(a: any) {
    const note = prompt('Resolution note (what action was taken?)', '');
    if (note === null) return;
    this.api.patch(`/alerts/${a._id}/resolve`, { note }).subscribe({ next: () => this.load(), error: (e) => this.flash(errMsg(e), true) });
  }
  scan() {
    this.scanning.set(true);
    this.api.post('/alerts/scan', {}).subscribe({
      next: (r) => { this.scanning.set(false); this.flash(`Scan complete: ${r.budgetsScanned} budgets checked, ${r.alertsCreated} new alert(s).`); this.load(); },
      error: (e) => { this.scanning.set(false); this.flash(errMsg(e), true); },
    });
  }
}
