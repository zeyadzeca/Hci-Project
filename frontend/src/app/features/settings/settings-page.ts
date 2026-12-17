import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-settings-page',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './settings-page.html',
})
export class SettingsPage {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private fb = inject(FormBuilder);
  error = '';
  toast = '';
  loading = true;
  busy = false;
  showPassword = false;
  profile = this.fb.nonNullable.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    currency: ['EGP'],
    language: ['en'],
    theme: ['light'],
    notificationsEnabled: [true],
  });
  password = this.fb.nonNullable.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
  });

  constructor() {
    this.load();
  }

  load() {
    this.loading = true;
    this.error = '';
    this.api.profile().subscribe({
      next: (p) => {
        this.profile.patchValue({
          name: p.name,
          email: p.email,
          currency: p.currency || 'EGP',
          language: p.language || 'en',
          theme: p.theme || 'light',
          notificationsEnabled: !!p.notificationsEnabled,
        });
        this.loading = false;
      },
      error: (e) => {
        this.error = e.error?.message || 'Could not load settings.';
        this.loading = false;
      },
    });
  }

  saveProfile() {
    if (this.profile.invalid || this.busy) {
      this.profile.markAllAsTouched();
      return;
    }
    this.busy = true;
    this.error = '';
    const v = this.profile.getRawValue();
    this.api.updateProfile({ fullName: v.name, email: v.email }).subscribe({
      next: () => {
        this.api.updatePreferences({
          currency: 'EGP',
          language: v.language,
          theme: v.theme,
          notificationsEnabled: v.notificationsEnabled,
        }).subscribe({
          next: () => {
            this.busy = false;
            this.toast = 'Profile updated';
            this.auth.me().subscribe();
          },
          error: (e) => {
            this.busy = false;
            this.error = e.error?.message || 'Could not update preferences.';
          },
        });
      },
      error: (e) => {
        this.busy = false;
        this.error = e.error?.message || 'Could not update profile.';
      },
    });
  }

  savePassword() {
    if (this.password.invalid) {
      this.password.markAllAsTouched();
      return;
    }
    this.api.updatePassword(this.password.getRawValue()).subscribe({
      next: () => {
        this.toast = 'Password updated';
        this.password.reset();
      },
      error: (e) => (this.error = e.error?.message || 'Could not update password.'),
    });
  }
}
