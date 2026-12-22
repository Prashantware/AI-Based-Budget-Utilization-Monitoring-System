import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errMsg } from '../core/api.service';
import { CrPipe, utilClass } from '../shared/format';

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [FormsModule, CrPipe],
  template: `
    <div class="toolbar">
      <div><h1>Reports</h1><p class="sub" style="margin:0">Department-wise financial summaries and downloadable reports</p></div>
      <span class="spacer"></span>
      <label class="f">Financial year<select [(ngModel)]="fy" (ngModelChange)="load()">@for (y of years(); track y) { <option [value]="y">{{ y }}</option> }</select></label>
    </div>
    @if (error()) { <div class="msg msg-err">{{ error() }}</div> }
    <div class="card">
      <h2>Download</h2>
      <div class="row-actions">
        <button class="btn" (click)="dl('/reports/summary.pdf', 'budget-summary-' + fy + '.pdf')">⬇ Summary (PDF)</button>
        <button class="btn btn-outline" (click)="dl('/reports/summary.csv', 'budget-summary-' + fy + '.csv')">⬇ Summary (CSV)</button>
        <button class="btn btn-outline" (click)="dl('/reports/expenditures.csv', 'expenditures-' + fy + '.csv')">⬇ All expenditures (CSV)</button>
      </div>
    </div>
    <div class="card table-wrap">
      <h2>Department-wise summary — {{ fy }}</h2>
      <table>
        <tr><th>Department</th><th class="num">Allocated</th><th class="num">Spent</th><th class="num">Remaining</th><th>Utilization</th><th class="num">Open alerts</th><th>Status</th></tr>
        @for (r of rows(); track r.departmentId) {
          <tr>
            <td>{{ r.department }}</td><td class="num">{{ r.allocated | cr }}</td><td class="num">{{ r.spent | cr }}</td><td class="num">{{ r.remaining | cr }}</td>
            <td style="min-width:140px"><div class="bar"><span [class]="barClass(r.utilizationPct)" [style.width.%]="min100(r.utilizationPct)"></span></div><small>{{ r.utilizationPct }}%</small></td>
            <td class="num">{{ r.openAlerts }}</td>
            <td><span class="badge" [class]="r.status === 'On track' ? 'badge stat-ok' : r.status === 'Over budget' ? 'badge stat-bad' : 'badge stat-warn'">{{ r.status }}</span></td>
          </tr>
        } @empty { <tr><td colspan="7" class="muted">No data for this year.</td></tr> }
      </table>
    </div>
  `,
})
export class ReportsComponent implements OnInit {
  private api = inject(ApiService);
  rows = signal<any[]>([]); years = signal<string[]>([]); error = signal(''); fy = '';
  barClass = utilClass;
  min100(v: number) { return Math.min(100, v); }

  ngOnInit() { this.api.get('/budgets/financial-years').subscribe((r) => { this.years.set(r.years); this.fy = r.current; this.load(); }); }
  load() { this.api.get('/reports/department-summary', { financialYear: this.fy }).subscribe({ next: (r) => this.rows.set(r.rows), error: (e) => this.error.set(errMsg(e)) }); }
  dl(path: string, name: string) { this.api.download(path, name, { financialYear: this.fy }); }
}
