import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { Category, RecordItem } from '../../core/models';
import { EgpPipe } from '../../shared/money.pipe';

@Component({
  selector: 'app-records-page',
  standalone: true,
  imports: [ReactiveFormsModule, EgpPipe, DatePipe],
  templateUrl: './records-page.html',
})
export class RecordsPage {
  private api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  kind: 'expenses' | 'income' = 'expenses';
  items: RecordItem[] = [];
  categories: Category[] = [];
  total = 0;
  sum = 0;
  page = 1;
  pageSize = 10;
  loading = false;
  error = '';
  toast = '';
  modal = false;
  editing: RecordItem | null = null;
  busy = false;
  filters = this.fb.nonNullable.group({ search: ['', Validators.maxLength(150)], category: [''], from: [''], to: [''], sort: ['date'], direction: ['DESC'] });
  form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(150)]],
    category: ['', Validators.required],
    amount: [0, [Validators.required, Validators.min(0.01)]],
    date: [new Date().toISOString().slice(0, 10), Validators.required],
    note: ['', Validators.maxLength(1000)],
    recurring: [false],
    frequency: ['MONTHLY'],
    endDate: [''],
  });

  constructor() {
    this.route.data.subscribe((d) => {
      this.kind = d['kind'];
      this.page = 1;
      this.api.categories().subscribe({ next: (c) => (this.categories = c.filter((x) => x.type === (this.kind === 'income' ? 'INCOME' : 'EXPENSE'))) });
      this.load();
    });
  }

  get title() {
    return this.kind === 'income' ? 'Income' : 'Expenses';
  }

  load() {
    this.loading = true;
    this.error = '';
    const q = this.filters.getRawValue();
    this.api.listRecords(this.kind, { ...q, page: this.page, pageSize: this.pageSize }).subscribe({
      next: (r) => {
        this.items = r.items;
        this.total = r.total;
        this.sum = Number(r.sum);
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not load records.';
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }

  open(item?: RecordItem) {
    this.editing = item || null;
    this.form.reset({
      name: item?.name || '',
      category: item?.category || this.categories[0]?.name || '',
      amount: item?.amount || 0,
      date: item?.date ? String(item.date).slice(0, 10) : new Date().toISOString().slice(0, 10),
      note: item?.note || '',
      recurring: false,
      frequency: 'MONTHLY',
      endDate: '',
    });
    this.modal = true;
  }

  save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    if (v.recurring && v.endDate && v.endDate < v.date) {
      this.error = 'The recurring end date must not be before its start date.';
      return;
    }
    this.busy = true;
    this.error = '';
    this.api.saveRecord(this.kind, v, this.editing?.id).subscribe({
      next: () => {
        this.busy = false;
        this.modal = false;
        this.toast = 'Saved';
        this.load();
      },
      error: (e) => {
        this.busy = false;
        this.error = e.error?.message || 'Could not save.';
      },
    });
  }

  remove(id: number) {
    if (!confirm('Delete this item? This action cannot be undone.')) return;
    this.api.deleteRecord(this.kind, id).subscribe({ next: () => this.load(), error: (e) => (this.error = e.error?.message || 'Delete failed.') });
  }
}
