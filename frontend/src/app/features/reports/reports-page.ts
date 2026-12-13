import { Component, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { EgpPipe } from '../../shared/money.pipe';
import { forkJoin } from 'rxjs';

@Component({
  selector: 'app-reports-page',
  standalone: true,
  imports: [FormsModule, EgpPipe, DecimalPipe],
  templateUrl: './reports-page.html',
})
export class ReportsPage {
  private api = inject(ApiService);
  month = new Date().getMonth() + 1;
  year = new Date().getFullYear();
  from = '';
  to = '';
  overview: any = null;
  cash: any[] = [];
  cats: any[] = [];
  budgets: any[] = [];
  savings: any[] = [];
  error = '';
  loading = false;
  readonly Math = Math;

  constructor() {
    this.load();
  }

  load() {
    if (Boolean(this.from) !== Boolean(this.to) || (this.from && this.to && this.from > this.to)) {
      this.error = 'Select a valid start and end date.';
      return;
    }
    this.loading = true;
    this.error = '';
    const q = this.from && this.to ? { from: this.from, to: this.to } : { month: this.month, year: this.year };
    forkJoin({
      overview: this.api.reportOverview(q),
      cash: this.api.cashFlow(this.year),
      cats: this.api.reportCategories(q),
      budgets: this.api.budgetPerformance(this.month, this.year),
      savings: this.api.reportSavings(),
    }).subscribe({
      next: (r) => {
        this.overview = r.overview;
        this.cash = r.cash;
        this.cats = r.cats;
        this.budgets = r.budgets;
        this.savings = r.savings;
        this.loading = false;
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not load reports.';
        this.loading = false;
      },
    });
  }

  exportCsv() {
    const lines = ['Type,Label,Amount'];
    if (this.overview) {
      lines.push(`Overview,Income,${this.overview.income}`, `Overview,Expenses,${this.overview.expenses}`, `Overview,Net,${this.overview.net}`);
    }
    this.cats.forEach((c) => lines.push(['Category', this.csvCell(c.category), c.amount].join(',')));
    this.budgets.forEach((b) => lines.push(['Budget', this.csvCell(b.category), `${b.spent}/${b.budget}`].join(',')));
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    this.download(blob, `finora-report-${this.year}-${this.month}.csv`);
  }

  private csvCell(value: unknown) {
    let text = String(value ?? '');
    if (/^[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }

  private htmlCell(value: unknown) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  }

  exportPdf() {
    const html = `<html><head><title>FINORA Report</title></head><body>
      <h1>FINORA financial report</h1>
      <p>Period ${this.overview?.from || ''} to ${this.overview?.to || ''}</p>
      <p>Income ${this.overview?.income} EGP · Expenses ${this.overview?.expenses} EGP · Net ${this.overview?.net} EGP</p>
      <h2>Categories</h2>
      <ul>${this.cats.map((c) => `<li>${this.htmlCell(c.category)}: ${c.amount} EGP</li>`).join('')}</ul>
      <h2>Budgets</h2>
      <ul>${this.budgets.map((b) => `<li>${this.htmlCell(b.category)}: ${b.spent} / ${b.budget} EGP</li>`).join('')}</ul>
      </body></html>`;
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(html);
    w.document.close();
    w.focus();
    w.print();
  }

  private download(blob: Blob, name: string) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }
}
