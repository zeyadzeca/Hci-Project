import { DatePipe, TitleCasePipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { RecurringSchedule } from '../../core/models';
import { EgpPipe } from '../../shared/money.pipe';

@Component({
  selector: 'app-recurring-page',
  standalone: true,
  imports: [DatePipe, TitleCasePipe, EgpPipe, RouterLink],
  templateUrl: './recurring-page.html',
})
export class RecurringPage {
  private api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);
  items: RecurringSchedule[] = [];
  loading = true;
  error = '';
  toast = '';

  constructor() {
    this.load();
  }

  load() {
    this.loading = true;
    this.error = '';
    this.api.recurring().subscribe({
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
