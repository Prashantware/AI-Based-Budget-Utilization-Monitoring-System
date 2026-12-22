import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ApiService, errMsg } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { CrPipe, toDateInput } from '../shared/format';

@Component({
  selector: 'app-expenditures',
  standalone: true,
  imports: [FormsModule, CrPipe, DatePipe],
  template: `
    <div class="toolbar">
      <div><h1>Expenditures</h1><p class="sub" style="margin:0">Record and categorize spending with supporting documents</p></div>
      <span class="spacer"></span>
      <button class="btn" (click)="openForm()">+ Record expenditure</button>
    </div>
    @if (msg()) { <div class="msg" [class]="'msg ' + (isErr() ? 'msg-err' : 'msg-ok')">{{ msg() }}</div> }

    @if (showForm()) {
      <div class="card">
        <h2>{{ editId ? 'Edit expenditure' : 'Record expenditure' }}</h2>
        <div class="form-grid">
          @if (!editId) {
            <label class="f">Budget
              <select [(ngModel)]="form.budget"><option value="">Select…</option>@for (b of budgets(); track b._id) { <option [value]="b._id">{{ b.department.code }} · {{ b.title }}</option> }</select></label>
          }
          <label class="f">Amount (₹ crore)<input type="number" min="0" step="0.01" [(ngModel)]="form.amount"></label>
          <label class="f">Category<select [(ngModel)]="form.category">@for (c of categories(); track c) { <option [value]="c">{{ c }}</option> }</select></label>
          <label class="f">Date<input type="date" [(ngModel)]="form.date"></label>
          <label class="f">Vendor / payee<input [(ngModel)]="form.vendor"></label>
          <label class="f">Voucher / document ref.<input [(ngModel)]="form.documentRef"></label>
          <label class="f" style="grid-column:1/-1">Description<input [(ngModel)]="form.description"></label>
          <label class="f">Supporting document (PDF / image / Office, max 5 MB)<input type="file" (change)="onFile($event)"></label>
        </div>
        <div class="row-actions" style="margin-top:14px"><button class="btn" (click)="save()">Save</button><button class="btn btn-outline" (click)="showForm.set(false)">Cancel</button></div>
      </div>
    }

    <div class="card">
      <div class="toolbar" style="margin-bottom:0">
        <label class="f">Budget<select [(ngModel)]="f.budget" (ngModelChange)="reload()"><option value="">All</option>@for (b of budgets(); track b._id) { <option [value]="b._id">{{ b.department.code }} · {{ b.financialYear }}</option> }</select></label>
        <label class="f">Category<select [(ngModel)]="f.category" (ngModelChange)="reload()"><option value="">All</option>@for (c of categories(); track c) { <option [value]="c">{{ c }}</option> }</select></label>
        <label class="f">From<input type="date" [(ngModel)]="f.from" (ngModelChange)="reload()"></label>
        <label class="f">To<input type="date" [(ngModel)]="f.to" (ngModelChange)="reload()"></label>
        <label class="f">Search<input [(ngModel)]="f.q" (keyup.enter)="reload()" placeholder="vendor, voucher…"></label>
        <button class="btn btn-outline" (click)="reload()">Search</button>
      </div>
    </div>

    <div class="card table-wrap">
      <p class="muted" style="margin-top:0">{{ total() }} records · total {{ totalAmount() | cr }}</p>
      <table>
        <tr><th>Date</th><th>Department</th><th>Category</th><th class="num">Amount</th><th>Voucher</th><th>Description</th><th></th></tr>
        @for (e of items(); track e._id) {
          <tr>
            <td>{{ e.date | date:'dd MMM yyyy' }}</td><td>{{ e.department.code }}</td><td>{{ e.category }}</td>
            <td class="num">{{ e.amount | cr }}</td><td>{{ e.documentRef }}</td><td>{{ e.description }}</td>
            <td><div class="row-actions">
              @if (e.document?.filename) { <button class="btn btn-outline btn-sm" (click)="doc(e)">📎 Doc</button> }
              @if (auth.hasRole('admin','finance_officer')) { <button class="btn btn-outline btn-sm" (click)="edit(e)">Edit</button> }
              @if (auth.hasRole('admin')) { <button class="btn btn-danger btn-sm" (click)="remove(e)">Delete</button> }
            </div></td>
          </tr>
        } @empty { <tr><td colspan="7" class="muted">No expenditures found.</td></tr> }
      </table>
      <div class="row-actions" style="margin-top:12px;align-items:center">
        <button class="btn btn-outline btn-sm" [disabled]="page() <= 1" (click)="go(page() - 1)">← Prev</button>
        <span class="muted">Page {{ page() }} of {{ pages() }}</span>
        <button class="btn btn-outline btn-sm" [disabled]="page() >= pages()" (click)="go(page() + 1)">Next →</button>
      </div>
    </div>
  `,
})
export class ExpendituresComponent implements OnInit {
  private api = inject(ApiService);
  auth = inject(AuthService);
  items = signal<any[]>([]); budgets = signal<any[]>([]); categories = signal<string[]>([]);
  total = signal(0); totalAmount = signal(0); page = signal(1); pages = signal(1);
  showForm = signal(false); msg = signal(''); isErr = signal(false);
  f: any = { budget: '', category: '', from: '', to: '', q: '' };
  editId: string | null = null; form: any = {}; file: File | null = null;

  ngOnInit() {
    this.api.get('/expenditures/categories').subscribe((c) => this.categories.set(c));
    this.api.get('/budgets', { status: 'active' }).subscribe((b) => this.budgets.set(b));
    this.reload();
  }

  flash(m: string, err = false) { this.msg.set(m); this.isErr.set(err); setTimeout(() => this.msg.set(''), 7000); }
  reload() { this.go(1); }
  go(p: number) {
    this.api.get('/expenditures', { ...this.f, page: p, limit: 15 }).subscribe({
      next: (r) => { this.items.set(r.items); this.total.set(r.total); this.totalAmount.set(r.totalAmount); this.page.set(r.page); this.pages.set(r.pages); },
      error: (e) => this.flash(errMsg(e), true),
    });
  }

  openForm() {
    this.editId = null; this.file = null;
    this.form = { budget: '', amount: null, category: 'Procurement', date: new Date().toISOString().slice(0, 10), vendor: '', documentRef: '', description: '' };
    this.showForm.set(true);
  }
  edit(e: any) {
    this.editId = e._id; this.file = null;
    this.form = { amount: e.amount, category: e.category, date: toDateInput(e.date), vendor: e.vendor || '', documentRef: e.documentRef || '', description: e.description || '' };
    this.showForm.set(true);
  }
  onFile(ev: Event) { this.file = (ev.target as HTMLInputElement).files?.[0] || null; }

  save() {
    const fd = new FormData();
    Object.entries(this.form).forEach(([k, v]) => { if (v !== null && v !== undefined) fd.append(k, String(v)); });
    if (this.file) fd.append('document', this.file);
    const req = this.editId ? this.api.put('/expenditures/' + this.editId, fd) : this.api.post('/expenditures', fd);
    req.subscribe({
      next: (r: any) => {
        this.showForm.set(false);
        const n = r.newAlerts?.length || 0;
        this.flash(n ? `Saved. ⚠️ ${n} new alert(s) raised: ${r.newAlerts.map((a: any) => a.type).join(', ')}` : 'Expenditure saved', n > 0);
        this.reload();
      },
      error: (e) => this.flash(errMsg(e), true),
    });
  }

  doc(e: any) { this.api.download(`/expenditures/${e._id}/document`, e.document.originalName || 'document'); }
  remove(e: any) {
    if (!confirm('Delete this expenditure?')) return;
    this.api.delete('/expenditures/' + e._id).subscribe({ next: () => { this.flash('Deleted'); this.reload(); }, error: (er) => this.flash(errMsg(er), true) });
  }
}
