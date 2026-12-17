import { DatePipe, TitleCasePipe } from '@angular/common';
import { ChangeDetectorRef, Component, effect, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { PeriodService } from '../../core/period.service';
import { RecurringSchedule } from '../../core/models';
import { EgpPipe } from '../../shared/money.pipe';

@Component({
  selector: 'app-recurring-page',
  standalone: true,
  imports: [DatePipe, TitleCasePipe, EgpPipe, RouterLink, FormsModule],
  templateUrl: './recurring-page.html',
})
export class RecurringPage {
  private api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);
  periodService = inject(PeriodService);
  items: RecurringSchedule[] = [];
  loading = true;
  error = '';
  toast = '';
  editing: RecurringSchedule | null = null;
  draft = { name: '', amount: 0, frequency: 'MONTHLY', nextOccurrence: '', endDate: '' };

  constructor() {
    effect(() => {
      this.periodService.period();
      this.load();
    });
  }

  load() {
    this.loading = true;
    this.error = '';
    this.api.recurring(this.periodService.params()).subscribe({
      next: (items) => {
        this.items = items;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not load recurring schedules.';
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }

  toggle(item: RecurringSchedule) {
    this.api.setRecurringActive(item, !item.active).subscribe({
      next: () => {
        item.active = !item.active;
        this.toast = item.active ? 'Schedule activated' : 'Schedule paused';
      },
      error: (e) => (this.error = e.error?.message || 'Could not update schedule.'),
    });
  }

  edit(item: RecurringSchedule) {
    this.editing = item;
    this.draft = {
      name: item.name,
      amount: item.amount,
      frequency: item.frequency,
      nextOccurrence: String(item.nextOccurrence).slice(0, 10),
      endDate: item.endDate ? String(item.endDate).slice(0, 10) : '',
    };
  }

  saveEdit() {
    if (!this.editing) return;
    this.api.updateRecurring(this.editing, {
      name: this.draft.name,
      amount: Number(this.draft.amount),
      frequency: this.draft.frequency,
      nextOccurrence: this.draft.nextOccurrence,
      endDate: this.draft.endDate || null,
    }).subscribe({
      next: () => {
        this.toast = 'Schedule updated';
        this.editing = null;
        this.load();
      },
      error: (e) => (this.error = e.error?.message || 'Could not update schedule.'),
    });
  }

  archive(item: RecurringSchedule) {
    if (!confirm('Archive this schedule? Generated transactions will be preserved.')) return;
    this.api.archiveRecurring(item).subscribe({
      next: () => {
        this.items = this.items.filter((x) => x !== item);
        this.toast = 'Schedule archived';
      },
      error: (e) => (this.error = e.error?.message || 'Could not archive schedule.'),
    });
  }
}
