import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errMsg } from '../core/api.service';

const FIELDS = [
  { key: 'underUtilizationPct', label: 'Under-utilization limit (%)', help: 'Flag if utilization is below this…' },
  { key: 'timeElapsedPct', label: 'After time elapsed (%)', help: '…once this much of the budget period has passed (e.g. <40% after 70%).' },
  { key: 'overspendPct', label: 'Overspending limit (%)', help: 'Utilization above this is overspending.' },
  { key: 'deviationPoints', label: 'Deviation tolerance (points)', help: 'Alert if utilization % runs this far ahead of time elapsed %.' },
  { key: 'spikeMultiplier', label: 'Spike multiplier (×)', help: 'A transaction larger than this × the average of earlier ones is a spike.' },
  { key: 'spikeMinTransactions', label: 'Min. transactions for spike check', help: 'Earlier transactions needed before a spike can be judged.' },
  { key: 'inactivityDays', label: 'Inactivity (days)', help: 'Alert if no spending is recorded for this many days.' },
];

@Component({
  selector: 'app-thresholds',
  standalone: true,
  imports: [FormsModule],
  template: `
    <h1>Threshold Rules</h1><p class="sub">Configure the rules used by the monitoring engine. Saving re-scans all budgets immediately.</p>
    @if (msg()) { <div class="msg" [class]="'msg ' + (isErr() ? 'msg-err' : 'msg-ok')">{{ msg() }}</div> }
    <div class="card">
      <div class="form-grid">
        @for (fl of fields; track fl.key) {
          <label class="f">{{ fl.label }}<input type="number" step="any" [(ngModel)]="values[fl.key]"><small>{{ fl.help }}</small></label>
        }
      </div>
      <div class="row-actions" style="margin-top:16px">
        <button class="btn" (click)="save()">Save & re-scan</button>
        <button class="btn btn-outline" (click)="reset()">Reset to defaults</button>
      </div>
    </div>
  `,
})
export class ThresholdsComponent implements OnInit {
  private api = inject(ApiService);
  fields = FIELDS; values: any = {}; defaults: any = {};
  msg = signal(''); isErr = signal(false);

  ngOnInit() { this.api.get('/settings/thresholds').subscribe((r) => { this.values = { ...r.values }; this.defaults = r.defaults; }); }
  flash(m: string, err = false) { this.msg.set(m); this.isErr.set(err); setTimeout(() => this.msg.set(''), 6000); }
  reset() { this.values = { ...this.defaults }; }
  save() {
    this.api.put('/settings/thresholds', this.values).subscribe({
      next: (r) => this.flash(`Saved. Re-scan: ${r.scan.budgetsScanned} budgets checked, ${r.scan.alertsCreated} new alert(s).`),
      error: (e) => this.flash(errMsg(e), true),
    });
  }
}
