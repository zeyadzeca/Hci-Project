import { Component, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { Budget, Category } from '../../core/models';
import { EgpPipe } from '../../shared/money.pipe';

@Component({
  selector: 'app-budgets-page',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, EgpPipe, DecimalPipe],
  templateUrl: './budgets-page.html',
})
export class BudgetsPage {
  private api = inject(ApiService);
  private fb = inject(FormBuilder);
  month = new Date().getMonth() + 1;
  year = new Date().getFullYear();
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
    this.api.categories().subscribe({ next: (c) => (this.categories = c.filter((x) => x.type === 'EXPENSE')) });
    this.load();
  }

  load() {
    this.api.budgets(this.month, this.year).subscribe({
      next: (b) => (this.budgets = b),
      error: (e) => (this.error = e.error?.message || 'Could not load budgets.'),
    });
  }

  get totalBudget() {
    return this.budgets.reduce((s, x) => s + Number(x.limit), 0);
  }
  get totalSpent() {
    return this.budgets.reduce((s, x) => s + Number(x.spent), 0);
  }
  pct(b: Budget) {
    return b.limit ? Math.min(100, (Number(b.spent) / Number(b.limit)) * 100) : 0;
  }

  open(b?: Budget) {
    this.editing = b || null;
    this.form.reset({ category: b?.category || this.categories[0]?.name || '', limit: b?.limit || 0 });
    this.modal = true;
  }

  save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy = true;
    const v = this.form.getRawValue();
    this.api.saveBudget({ ...v, month: this.month, year: this.year }, this.editing?.id).subscribe({
      next: () => {
        this.busy = false;
        this.modal = false;
        this.load();
      },
      error: (e) => {
        this.busy = false;
        this.error = e.error?.message || 'Could not save budget.';
      },
    });
  }

  remove(id: number) {
    if (!confirm('Delete this budget?')) return;
    this.api.deleteRecord('budgets', id).subscribe({ next: () => this.load(), error: (e) => (this.error = e.error?.message || 'Delete failed.') });
  }
}
