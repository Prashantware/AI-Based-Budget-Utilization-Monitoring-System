import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { ApiService, errMsg } from '../core/api.service';
import { ChartComponent } from '../shared/chart.component';
import { CrPipe, utilClass } from '../shared/format';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [FormsModule, ChartComponent, CrPipe, RouterLink, DatePipe],
  template: `
    <div class="toolbar">
      <div><h1>Dashboard</h1><p class="sub" style="margin:0">Real-time budget allocation vs. actual expenditure</p></div>
      <span class="spacer"></span>
      <label class="f">Financial year
        <select [(ngModel)]="fy" (ngModelChange)="load()">
          @for (y of years(); track y) { <option [value]="y">{{ y }}</option> }
        </select>
      </label>
    </div>
    @if (error()) { <div class="msg msg-err">{{ error() }}</div> }
    @if (s(); as d) {
      <div class="grid g4" style="margin-bottom:18px">
        <div class="card kpi"><div class="label">Total allocated</div><div class="value">{{ d.totals.allocated | cr }}</div><div class="note">{{ d.totals.budgets }} budgets</div></div>
        <div class="card kpi"><div class="label">Total spent</div><div class="value">{{ d.totals.spent | cr }}</div><div class="note">Remaining {{ d.totals.remaining | cr }}</div></div>
        <div class="card kpi"><div class="label">Utilization</div><div class="value">{{ d.totals.utilizationPct }}%</div>
          <div class="bar" style="margin-top:8px"><span [class]="barClass(d.totals.utilizationPct)" [style.width.%]="min100(d.totals.utilizationPct)"></span></div></div>
        <div class="card kpi"><div class="label">Open alerts</div><div class="value">{{ d.kpis.openAlerts }}</div>
          <div class="note">Critical {{ d.alertsBySeverity.Critical }} · High {{ d.alertsBySeverity.High }} · Medium {{ d.alertsBySeverity.Medium }}</div></div>
      </div>
      <div class="grid g4" style="margin-bottom:18px">
        <div class="card kpi"><div class="label">Anomalies detected</div><div class="value">{{ d.kpis.anomaliesDetected }}</div><div class="note">all-time for this year</div></div>
        <div class="card kpi"><div class="label">Under-utilized funds</div><div class="value">{{ d.kpis.underUtilizedFunds | cr }}</div><div class="note">unspent in flagged budgets</div></div>
        <div class="card kpi"><div class="label">Avg. alert response</div><div class="value">{{ d.kpis.avgResponseHours === null ? '-' : d.kpis.avgResponseHours + ' h' }}</div><div class="note">{{ d.kpis.resolvedAlerts }} manually resolved</div></div>
      </div>
      <div class="grid g2">
        <div class="card"><h2>Department-wise: allocated vs spent (₹ Cr)</h2><app-chart type="bar" [data]="barData" [options]="barOpts" /></div>
        <div class="card"><h2>Spending trend: actual vs planned pace (₹ Cr)</h2><app-chart type="line" [data]="lineData" /></div>
        <div class="card"><h2>Expenditure by category</h2><app-chart type="doughnut" [data]="pieData" [options]="{plugins:{legend:{position:'right'}}}" /></div>
        <div class="card"><h2>Latest open alerts</h2>
          <div class="table-wrap"><table>
            <tr><th>Department</th><th>Type</th><th>Severity</th><th>When</th></tr>
            @for (a of d.recentAlerts; track a._id) {
              <tr><td>{{ a.department.code }}</td><td>{{ a.type }}</td><td><span class="badge sev-{{ a.severity }}">{{ a.severity }}</span></td><td>{{ a.createdAt | date:'dd MMM' }}</td></tr>
            } @empty { <tr><td colspan="4" class="muted">No open alerts 🎉</td></tr> }
          </table></div>
          <p style="margin:10px 0 0"><a routerLink="/alerts">View all alerts →</a></p>
        </div>
      </div>
      <div class="card"><h2>Department summary</h2>
        <div class="table-wrap"><table>
          <tr><th>Department</th><th class="num">Allocated</th><th class="num">Spent</th><th>Utilization</th><th class="num">Time elapsed</th><th>Status</th></tr>
          @for (r of d.departments; track r.departmentId) {
            <tr>
              <td>{{ r.department }}</td><td class="num">{{ r.allocated | cr }}</td><td class="num">{{ r.spent | cr }}</td>
              <td style="min-width:150px"><div class="bar"><span [class]="barClass(r.utilizationPct)" [style.width.%]="min100(r.utilizationPct)"></span></div><small>{{ r.utilizationPct }}%</small></td>
              <td class="num">{{ r.timeElapsedPct }}%</td>
              <td><span class="badge" [class]="statClass(r.status)">{{ r.status }}</span></td>
            </tr>
          }
        </table></div>
      </div>
    } @else if (!error()) { <p class="muted">Loading…</p> }
  `,
})
export class DashboardComponent implements OnInit {
  private api = inject(ApiService);
  s = signal<any>(null); years = signal<string[]>([]); error = signal('');
  fy = '';
  barData: any; lineData: any; pieData: any;
  barOpts = { scales: { y: { beginAtZero: true } } };

  barClass = utilClass;
  min100(v: number) { return Math.min(100, v); }
  statClass(s: string) { return 'badge ' + (s === 'On track' ? 'stat-ok' : s === 'Over budget' ? 'stat-bad' : 'stat-warn'); }

  ngOnInit() {
    this.api.get('/budgets/financial-years').subscribe({
      next: (r) => { this.years.set(r.years); this.fy = r.current; this.load(); },
      error: (e) => this.error.set(errMsg(e)),
    });
  }

  load() {
    this.api.get('/dashboard/summary', { financialYear: this.fy }).subscribe({
      next: (d) => {
        this.barData = {
          labels: d.departments.map((x: any) => x.code),
          datasets: [
            { label: 'Allocated', data: d.departments.map((x: any) => x.allocated), backgroundColor: '#9db8e8' },
            { label: 'Spent', data: d.departments.map((x: any) => x.spent), backgroundColor: '#1f4e9c' },
          ],
        };
        this.lineData = {
          labels: d.trend.map((t: any) => t.label),
          datasets: [
            { label: 'Actual (cumulative)', data: d.trend.map((t: any) => t.actual), borderColor: '#1f4e9c', backgroundColor: '#1f4e9c', tension: .25 },
            { label: 'Planned pace', data: d.trend.map((t: any) => t.planned), borderColor: '#e8a317', borderDash: [6, 4], pointRadius: 0 },
          ],
        };
        this.pieData = {
          labels: d.categories.map((c: any) => c.category),
          datasets: [{ data: d.categories.map((c: any) => c.total), backgroundColor: ['#1f4e9c', '#2e9e5b', '#e8a317', '#d64545', '#7b61c4', '#2aa7b8', '#8a93a6'] }],
        };
        this.s.set(d); this.error.set('');
      },
      error: (e) => this.error.set(errMsg(e)),
    });
  }
}
