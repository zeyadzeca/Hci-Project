
import { Component, effect, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { PeriodService } from '../../core/period.service';
import { EgpPipe } from '../../shared/money.pipe';
import { YearSelect } from '../../shared/year-select';
import { forkJoin } from 'rxjs';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

@Component({
  selector: 'app-reports-page',
  standalone: true,
  imports: [FormsModule, EgpPipe, DecimalPipe, YearSelect],
  templateUrl: './reports-page.html',
})
export class ReportsPage {
  private api = inject(ApiService);
  periodService = inject(PeriodService);
  readonly period = this.periodService.period;
  readonly monthNames = MONTH_NAMES;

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
  private lastKey = '';

  constructor() {
    effect(() => {
      this.period();
      this.load();
    });
  }

  onMonth(value: number | '') {
    this.periodService.set(
      value === '' ? null : Number(value),
      this.periodService.year
    );
  }

  onYear(value: number | null) {
    this.periodService.set(this.periodService.month, value);
  }

  get customRange() {
    return !!(this.from || this.to);
  }

  apply() {
    this.lastKey = '';
    this.load();
  }

  useGlobalPeriod() {
    this.from = '';
    this.to = '';
    this.lastKey = '';
    this.load();
  }

  // Custom from/to range overrides the global period for this report.
  private query() {
    if (this.from && this.to) {
      return { from: this.from, to: this.to };
    }

    return this.periodService.params();
  }

  load() {
    if (
      Boolean(this.from) !== Boolean(this.to) ||
      (this.from && this.to && this.from > this.to)
    ) {
      this.error = 'Select a valid start and end date.';
      return;
    }

    const q = this.query();
    const key = JSON.stringify(q);

    if (key === this.lastKey) return;

    this.lastKey = key;
    this.loading = true;
    this.error = '';

    const cashQ = this.customRange
      ? { from: this.from, to: this.to }
      : { year: this.periodService.year ?? undefined };

    forkJoin({
      overview: this.api.reportOverview(q),
      cash: this.api.cashFlow(cashQ),
      cats: this.api.reportCategories(q),
      budgets: this.api.budgetPerformance(q),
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
    this.api.exportReport('csv', this.query()).subscribe({
      next: (blob) =>
        this.download(
          blob,
          `finora-report-${this.overview?.label || 'export'}.csv`.replace(
            /[^\w.-]+/g,
            '-'
          )
        ),
      error: (e) => (this.error = e.error?.message || 'Could not export CSV.'),
    });
  }

  private download(blob: Blob, name: string) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  exportPdf() {
    this.api.exportReport('html', this.query()).subscribe({
      next: (blob) => {
        blob.text().then((html) => {
          const w = window.open('', '_blank');

          if (!w) {
            this.error = 'Allow pop-ups to print the report.';
            return;
          }

          w.document.write(html);
          w.document.close();
          w.focus();
          w.print();
        });
      },
      error: (e) =>
        (this.error = e.error?.message || 'Could not export the report.'),
    });
  }
}
