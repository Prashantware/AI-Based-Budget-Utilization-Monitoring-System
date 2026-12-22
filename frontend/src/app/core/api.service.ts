import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';

function toParams(obj?: Record<string, any>): HttpParams {
  let p = new HttpParams();
  Object.entries(obj || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p = p.set(k, String(v)); });
  return p;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);

  get<T = any>(path: string, params?: Record<string, any>) { return this.http.get<T>('/api' + path, { params: toParams(params) }); }
  post<T = any>(path: string, body: any) { return this.http.post<T>('/api' + path, body); }
  put<T = any>(path: string, body: any) { return this.http.put<T>('/api' + path, body); }
  patch<T = any>(path: string, body: any = {}) { return this.http.patch<T>('/api' + path, body); }
  delete<T = any>(path: string) { return this.http.delete<T>('/api' + path); }

  // Authenticated file download (reports, supporting documents)
  download(path: string, filename: string, params?: Record<string, any>) {
    this.http.get('/api' + path, { params: toParams(params), responseType: 'blob' }).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename; a.click();
        URL.revokeObjectURL(url);
      },
      error: () => alert('Download failed'),
    });
  }
}

export function errMsg(e: any): string {
  return e?.error?.message || e?.message || 'Something went wrong';
}
