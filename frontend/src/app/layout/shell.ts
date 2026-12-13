import { Component, OnInit, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DatePipe } from '@angular/common';
import { AuthService } from '../core/auth.service';
import { ApiService } from '../core/api.service';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, DatePipe],
  templateUrl: './shell.html',
})
export class Shell implements OnInit {
  auth = inject(AuthService);
  private api = inject(ApiService);
  today = new Date();
  unread = 0;
  pages = [
    { path: '/dashboard', label: 'Dashboard', icon: '▦' },
    { path: '/budgets', label: 'Budgets', icon: '▣' },
    { path: '/expenses', label: 'Expenses', icon: '↓' },
    { path: '/income', label: 'Income', icon: '↑' },
    { path: '/goals', label: 'Goals', icon: '◎' },
    { path: '/recurring', label: 'Recurring', icon: '↻' },
    { path: '/reports', label: 'Reports', icon: '▥' },
    { path: '/settings', label: 'Settings', icon: '⚙' },
    { path: '/notifications', label: 'Notifications', icon: '♧' },
  ];

  ngOnInit() {
    if (!this.auth.user) this.auth.me().subscribe({ error: () => this.auth.logout() });
    this.api.notifications().subscribe({ next: (r) => (this.unread = r.unread), error: () => undefined });
  }
}
