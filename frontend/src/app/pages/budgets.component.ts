import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errMsg } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { CrPipe, toDateInput, utilClass } from '../shared/format';

@Component({
  selector: 'app-budgets',
  standalone: true,
  imports: [FormsModule, CrPipe],
  template: `
    <div class="toolbar">
      <div><h1>Budgets</h1><p class="sub" style="margin:0">Annual / quarterly allocations and live utilization</p></div>
      <span class="spacer"></span>
      <label class="f">Financial year
        <select [(ngModel)]="fy" (ngModelChange)="load()"><option value="">All</option>@for (y of years(); track y) { <option [value]="y">{{ y }}</option> }</select>
      </label>
      @if (canEdit()) { <button class="btn" (click)="openForm()">+ New budget</button> }
    </div>
    @if (msg()) { <div class="msg" [class]="'msg ' + (isErr() ? 'msg-err' : 'msg-ok')">{{ msg() }}</div> }

    @if (showForm()) {
      <div class="card">
        <h2>{{ editId ? 'Edit budget' : 'New budget allocation' }}</h2>
        <div class="form-grid">
          <label class="f">Title<input [(ngModel)]="form.title"></label>
          <label class="f">Department
            <select [(ngModel)]="form.department"><option value="">Select…</option>@for (d of depts(); track d._id) { <option [value]="d._id">{{ d.name }}</option> }</select></label>
          <label class="f">Financial year<input [(ngModel)]="form.financialYear" placeholder="2026-27" (ngModelChange)="autoDates()"></label>
          <label class="f">Type
            <select [(ngModel)]="form.type" (ngModelChange)="autoDates()"><option value="annual">Annual</option><option value="quarterly">Quarterly</option></select></label>
          @if (form.type === 'quarterly') {
            <label class="f">Quarter
              <select [(ngModel)]="form.quarter" (ngModelChange)="autoDates()"><option [ngValue]="1">Q1 (Apr-Jun)</option><option [ngValue]="2">Q2 (Jul-Sep)</option><option [ngValue]="3">Q3 (Oct-Dec)</option><option [ngValue]="4">Q4 (Jan-Mar)</option></select></label>
          }
          <label class="f">Allocated amount (₹ crore)<input type="number" min="0" step="0.01" [(ngModel)]="form.allocated"></label>
          <label class="f">Start date<input type="date" [(ngModel)]="form.startDate"></label>
          <label class="f">End date<input type="date" [(ngModel)]="form.endDate"></label>
          @if (editId) { <label class="f">Status<select [(ngModel)]="form.status"><option value="active">Active</option><option value="closed">Closed</option></select></label> }
          <label class="f" style="grid-column:1/-1">Notes<textarea rows="2" [(ngModel)]="form.notes"></textarea></label>
        </div>
        <div class="row-actions" style="margin-top:14px"><button class="btn" (click)="save()">Save</button><button class="btn btn-outline" (click)="showForm.set(false)">Cancel</button></div>
      </div>
    }

    <div class="card table-wrap">
      <table>
        <tr><th>Budget</th><th>Department</th><th>FY</th><th class="num">Allocated</th><th class="num">Spent</th><th class="num">Remaining</th><th>Utilization</th><th>Status</th>@if (canEdit()) { <th></th> }</tr>
        @for (b of budgets(); track b._id) {
          <tr>
            <td>{{ b.title }}@if (b.type === 'quarterly') { <small class="muted"> (Q{{ b.quarter }})</small> }</td>
            <td>{{ b.department.code }}</td><td>{{ b.financialYear }}</td>
            <td class="num">{{ b.allocated | cr }}</td><td class="num">{{ b.spent | cr }}</td><td class="num">{{ b.remaining | cr }}</td>
            <td style="min-width:140px"><div class="bar"><span [class]="barClass(b.utilizationPct)" [style.width.%]="min100(b.utilizationPct)"></span></div><small>{{ b.utilizationPct }}% used · {{ b.timeElapsedPct }}% time</small></td>
            <td><span class="badge" [class]="b.status === 'active' ? 'badge stat-ok' : 'badge st-resolved'">{{ b.status }}</span></td>
            @if (canEdit()) {
              <td><div class="row-actions">
                <button class="btn btn-outline btn-sm" (click)="edit(b)">Edit</button>
                @if (auth.hasRole('admin')) { <button class="btn btn-danger btn-sm" (click)="remove(b)">Delete</button> }
              </div></td>
            }
          </tr>
        } @empty { <tr><td colspan="9" class="muted">No budgets found.</td></tr> }
      </table>
    </div>
  `,
})
export class BudgetsComponent implements OnInit {
  private api = inject(ApiService);
  auth = inject(AuthService);
  budgets = signal<any[]>([]); depts = signal<any[]>([]); years = signal<string[]>([]);
  showForm = signal(false); msg = signal(''); isErr = signal(false);
  fy = ''; editId: string | null = null; form: any = {};
  barClass = utilClass;
  min100(v: number) { return Math.min(100, v); }
  canEdit() { return this.auth.hasRole('admin', 'finance_officer'); }

  ngOnInit() {
    this.api.get('/departments').subscribe((d) => this.depts.set(d));
    this.api.get('/budgets/financial-years').subscribe((r) => { this.years.set(r.years); this.fy = r.current; this.load(); });
  }

  load() { this.api.get('/budgets', { financialYear: this.fy }).subscribe({ next: (b) => this.budgets.set(b), error: (e) => this.flash(errMsg(e), true) }); }
  flash(m: string, err = false) { this.msg.set(m); this.isErr.set(err); setTimeout(() => this.msg.set(''), 5000); }

  openForm() {
    this.editId = null;
    this.form = { title: '', department: '', financialYear: this.fy || this.years()[0] || '', type: 'annual', quarter: 1, allocated: null, startDate: '', endDate: '', notes: '', status: 'active' };
    this.autoDates();
    this.showForm.set(true);
  }

  edit(b: any) {
    this.editId = b._id;
    this.form = { title: b.title, department: b.department._id, financialYear: b.financialYear, type: b.type, quarter: b.quarter || 1, allocated: b.allocated, startDate: toDateInput(b.startDate), endDate: toDateInput(b.endDate), notes: b.notes || '', status: b.status };
    this.showForm.set(true);
  }

  // Indian financial year: April 1 to March 31
  autoDates() {
    const m = /^(\d{4})-\d{2}$/.exec(this.form.financialYear || '');
    if (!m) return;
    const y = +m[1];
    if (this.form.type === 'annual') { this.form.startDate = `${y}-04-01`; this.form.endDate = `${y + 1}-03-31`; return; }
    const q = [[`${y}-04-01`, `${y}-06-30`], [`${y}-07-01`, `${y}-09-30`], [`${y}-10-01`, `${y}-12-31`], [`${y + 1}-01-01`, `${y + 1}-03-31`]][(this.form.quarter || 1) - 1];
    [this.form.startDate, this.form.endDate] = q;
  }

  save() {
    const req = this.editId ? this.api.put('/budgets/' + this.editId, this.form) : this.api.post('/budgets', this.form);
    req.subscribe({
      next: () => { this.showForm.set(false); this.flash('Budget saved'); this.load(); },
      error: (e) => this.flash(errMsg(e), true),
    });
  }

  remove(b: any) {
    if (!confirm(`Delete budget "${b.title}"?`)) return;
    this.api.delete('/budgets/' + b._id).subscribe({ next: () => { this.flash('Budget deleted'); this.load(); }, error: (e) => this.flash(errMsg(e), true) });
  }
}
