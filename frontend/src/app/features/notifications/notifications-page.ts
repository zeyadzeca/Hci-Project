import { Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ApiService } from '../../core/api.service';
import { NotificationItem } from '../../core/models';

@Component({
  selector: 'app-notifications-page',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './notifications-page.html',
})
export class NotificationsPage {
  private api = inject(ApiService);
  items: NotificationItem[] = [];
  error = '';
  loading = true;
  toast = '';

  constructor() {
    this.load();
  }

  load() {
    this.loading = true;
    this.error = '';
    this.api.notifications().subscribe({
      next: (r) => {
        this.items = r.items;
        this.loading = false;
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not load notifications.';
        this.loading = false;
      },
    });
  }

  mark(n: NotificationItem) {
    if (n.isRead) return;
    this.api.markRead(n.id).subscribe({ next: () => (n.isRead = true) });
  }

  markAll() {
    this.api.markAll().subscribe({ next: () => this.items.forEach((n) => (n.isRead = true)) });
  }

  remove(id: number) {
    this.api.deleteNotification(id).subscribe({ next: () => this.load() });
  }
}
