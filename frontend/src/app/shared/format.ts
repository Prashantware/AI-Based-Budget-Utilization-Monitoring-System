import { Pipe, PipeTransform } from '@angular/core';

const nf = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

@Pipe({ name: 'cr', standalone: true })
export class CrPipe implements PipeTransform {
  transform(v: number | null | undefined): string {
    return v === null || v === undefined ? '-' : '₹ ' + nf.format(v) + ' Cr';
  }
}

export function utilClass(pct: number): string {
  if (pct > 100) return 'bar-danger';
  if (pct >= 85) return 'bar-warn';
  return 'bar-ok';
}

export function toDateInput(d: string | Date | null | undefined): string {
  return d ? new Date(d).toISOString().slice(0, 10) : '';
}
