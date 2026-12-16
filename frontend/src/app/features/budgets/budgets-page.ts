
import { Component, ChangeDetectorRef, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { Budget, Category } from '../../core/models';
import { EgpPipe } from '../../shared/money.pipe';

const BUDGET_PERIOD_KEY = 'finora_budget_period';

@Component({
  selector: 'app-budgets-page',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, EgpPipe, DecimalPipe],
  templateUrl: './budgets-page.html',
})
export class BudgetsPage {
  private api = inject(ApiService);
  private fb = inject(FormBuilder);
  private cdr = inject(ChangeDetectorRef);

  private savedPeriod = this.getSavedPeriod();

  month = this.savedPeriod.month;
  year = this.savedPeriod.year;

  budgets: Budget[] = [];
  categories: Category[] = [];
  error = '';
  loading = true;
  toast = '';
  modal = false;
  editing: Budget | null = null;
  busy = false;

  form = this.fb.nonNullable.group({
    category: ['', Validators.required],
    limit: [0, [Validators.required, Validators.min(0.01)]],
  });

  constructor() {
    this.api.categories().subscribe({
      next: (c) => {
        this.categories = c.filter((x) => x.type === 'EXPENSE');
        this.cdr.markForCheck();
      },
    });

    this.load();
  }

  private getSavedPeriod(): { month: number; year: number } {
    const current = {
      month: new Date().getMonth() + 1,
      year: new Date().getFullYear(),
    };

    try {
      const saved = localStorage.getItem(BUDGET_PERIOD_KEY);

      if (saved) {
        const period = JSON.parse(saved);

        if (
          Number.isInteger(period.month) &&
          period.month >= 1 &&
          period.month <= 12 &&
          Number.isInteger(period.year) &&
          period.year >= 2000 &&
          period.year <= 2100
        ) {
          return period;
        }
      }
    } catch {
      // Use current month if saved data is invalid.
    }

    return current;
  }

  private savePeriod() {
    localStorage.setItem(
      BUDGET_PERIOD_KEY,
      JSON.stringify({ month: this.month, year: this.year })
    );
  }

  load() {
    this.savePeriod();
    this.loading = true;
    this.error = '';

    this.api.budgets(this.month, this.year).subscribe({
      next: (b) => {
        this.budgets = b;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not load budgets.';
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }

  get totalBudget() {
    return this.budgets.reduce((s, x) => s + Number(x.limit), 0);
  }

  get totalSpent() {
    return this.budgets.reduce((s, x) => s + Number(x.spent), 0);
  }

pct(b: Budget) {
  return b.limit ? (Number(b.spent) / Number(b.limit)) * 100 : 0;
}

progressWidth(b: Budget) {
  return Math.min(100, this.pct(b));
}

  open(b?: Budget) {
    this.editing = b || null;
    this.error = '';
    this.form.reset({
      category: b?.category || this.categories[0]?.name || '',
      limit: b?.limit || 0,
    });

    this.modal = true;
  }

  save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.busy = true;
    this.error = '';
    const v = this.form.getRawValue();

    this.api.saveBudget(
      { ...v, month: this.month, year: this.year },
      this.editing?.id
    ).subscribe({
      next: () => {
        this.busy = false;
        this.modal = false;
        this.load();
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.busy = false;
        this.error = e.error?.message || 'Could not save budget.';
        this.cdr.markForCheck();
      },
    });
  }

  remove(id: number) {
    if (!confirm('Delete this budget?')) return;

    this.api.deleteRecord('budgets', id).subscribe({
      next: () => this.load(),
      error: (e) => {
        this.error = e.error?.message || 'Delete failed.';
        this.cdr.markForCheck();
      },
    });
  }
}
