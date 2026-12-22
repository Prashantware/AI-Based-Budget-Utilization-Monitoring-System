import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errMsg } from '../core/api.service';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [FormsModule],
  template: `
    <h1>Users & Departments</h1><p class="sub">Manage departments, users, roles and department mapping</p>
    <div class="tabs"><button [class.on]="tab() === 'users'" (click)="tab.set('users')">Users</button><button [class.on]="tab() === 'depts'" (click)="tab.set('depts')">Departments</button></div>
    @if (msg()) { <div class="msg" [class]="'msg ' + (isErr() ? 'msg-err' : 'msg-ok')">{{ msg() }}</div> }

    @if (tab() === 'users') {
      <div class="toolbar"><span class="spacer"></span><button class="btn" (click)="newUser()">+ New user</button></div>
      @if (uForm) {
        <div class="card"><h2>{{ uId ? 'Edit user' : 'New user' }}</h2>
          <div class="form-grid">
            <label class="f">Name<input [(ngModel)]="uForm.name"></label>
            <label class="f">Email<input type="email" [(ngModel)]="uForm.email"></label>
            <label class="f">Password {{ uId ? '(leave blank to keep)' : '(min 8 chars)' }}<input type="password" [(ngModel)]="uForm.password" autocomplete="new-password"></label>
            <label class="f">Role<select [(ngModel)]="uForm.role"><option value="admin">Admin</option><option value="finance_officer">Finance Officer</option><option value="department_head">Department Head</option></select></label>
            @if (uForm.role === 'department_head') {
              <label class="f">Department<select [(ngModel)]="uForm.department"><option value="">Select…</option>@for (d of depts(); track d._id) { <option [value]="d._id">{{ d.name }}</option> }</select></label>
            }
            @if (uId) { <label class="f">Active<select [(ngModel)]="uForm.active"><option [ngValue]="true">Yes</option><option [ngValue]="false">No</option></select></label> }
          </div>
          <div class="row-actions" style="margin-top:14px"><button class="btn" (click)="saveUser()">Save</button><button class="btn btn-outline" (click)="uForm = null">Cancel</button></div>
        </div>
      }
      <div class="card table-wrap"><table>
        <tr><th>Name</th><th>Email</th><th>Role</th><th>Department</th><th>Active</th><th></th></tr>
        @for (u of users(); track u.id) {
          <tr><td>{{ u.name }}</td><td>{{ u.email }}</td><td>{{ u.role }}</td><td>{{ u.department?.name || '—' }}</td><td>{{ u.active ? 'Yes' : 'No' }}</td>
            <td><div class="row-actions"><button class="btn btn-outline btn-sm" (click)="editUser(u)">Edit</button><button class="btn btn-danger btn-sm" (click)="delUser(u)">Delete</button></div></td></tr>
        }
      </table></div>
    } @else {
      <div class="toolbar"><span class="spacer"></span><button class="btn" (click)="newDept()">+ New department</button></div>
      @if (dForm) {
        <div class="card"><h2>{{ dId ? 'Edit department' : 'New department' }}</h2>
          <div class="form-grid">
            <label class="f">Name<input [(ngModel)]="dForm.name"></label>
            <label class="f">Code<input [(ngModel)]="dForm.code"></label>
            <label class="f">Description<input [(ngModel)]="dForm.description"></label>
          </div>
          <div class="row-actions" style="margin-top:14px"><button class="btn" (click)="saveDept()">Save</button><button class="btn btn-outline" (click)="dForm = null">Cancel</button></div>
        </div>
      }
      <div class="card table-wrap"><table>
        <tr><th>Code</th><th>Name</th><th>Description</th><th></th></tr>
        @for (d of depts(); track d._id) {
          <tr><td>{{ d.code }}</td><td>{{ d.name }}</td><td>{{ d.description }}</td>
            <td><div class="row-actions"><button class="btn btn-outline btn-sm" (click)="editDept(d)">Edit</button><button class="btn btn-danger btn-sm" (click)="delDept(d)">Delete</button></div></td></tr>
        }
      </table></div>
    }
  `,
})
export class AdminComponent implements OnInit {
  private api = inject(ApiService);
  tab = signal<'users' | 'depts'>('users');
  users = signal<any[]>([]); depts = signal<any[]>([]);
  msg = signal(''); isErr = signal(false);
  uForm: any = null; uId: string | null = null;
  dForm: any = null; dId: string | null = null;

  ngOnInit() { this.loadAll(); }
  flash(m: string, err = false) { this.msg.set(m); this.isErr.set(err); setTimeout(() => this.msg.set(''), 5000); }
  loadAll() {
    this.api.get('/users').subscribe((u) => this.users.set(u));
    this.api.get('/departments').subscribe((d) => this.depts.set(d));
  }

  newUser() { this.uId = null; this.uForm = { name: '', email: '', password: '', role: 'department_head', department: '', active: true }; }
  editUser(u: any) { this.uId = u.id; this.uForm = { name: u.name, email: u.email, password: '', role: u.role, department: u.department?._id || '', active: u.active }; }
  saveUser() {
    const req = this.uId ? this.api.put('/users/' + this.uId, this.uForm) : this.api.post('/users', this.uForm);
    req.subscribe({ next: () => { this.uForm = null; this.flash('User saved'); this.loadAll(); }, error: (e) => this.flash(errMsg(e), true) });
  }
  delUser(u: any) {
    if (!confirm(`Delete user ${u.email}?`)) return;
    this.api.delete('/users/' + u.id).subscribe({ next: () => { this.flash('User deleted'); this.loadAll(); }, error: (e) => this.flash(errMsg(e), true) });
  }

  newDept() { this.dId = null; this.dForm = { name: '', code: '', description: '' }; }
  editDept(d: any) { this.dId = d._id; this.dForm = { name: d.name, code: d.code, description: d.description || '' }; }
  saveDept() {
    const req = this.dId ? this.api.put('/departments/' + this.dId, this.dForm) : this.api.post('/departments', this.dForm);
    req.subscribe({ next: () => { this.dForm = null; this.flash('Department saved'); this.loadAll(); }, error: (e) => this.flash(errMsg(e), true) });
  }
  delDept(d: any) {
    if (!confirm(`Delete department ${d.name}?`)) return;
    this.api.delete('/departments/' + d._id).subscribe({ next: () => { this.flash('Department deleted'); this.loadAll(); }, error: (e) => this.flash(errMsg(e), true) });
  }
}
