import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-auth-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './auth-page.html',
})
export class AuthPage {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  mode: 'login' | 'register' | 'forgot' = 'login';
  loading = false;
  error = '';
  info = '';
  showPassword = false;
  showConfirm = false;

  constructor() {
    this.route.data.subscribe((d) => (this.mode = d['mode']));
  }

  form = this.fb.nonNullable.group({
    fullName: [''],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    confirmPassword: [''],
    remember: [true],
  });

  get passwordsMismatch() {
    const v = this.form.getRawValue();
    return this.mode === 'register' && !!v.confirmPassword && v.password !== v.confirmPassword;
  }

  submit() {
    this.error = '';
    this.info = '';
    const v = this.form.getRawValue();
    if (this.mode === 'forgot') {
      if (this.form.controls.email.invalid) {
        this.form.controls.email.markAsTouched();
        return;
      }
      this.loading = true;
      this.auth.forgot(v.email).subscribe({
        next: (r) => {
          this.info = r.message;
          this.loading = false;
        },
        error: (e) => {
          this.error = e.error?.message || 'Unable to process the request.';
          this.loading = false;
        },
      });
      return;
    }
    if (this.mode === 'register') {
      if (!v.fullName.trim() || v.password !== v.confirmPassword) {
        this.error = v.password !== v.confirmPassword ? 'Passwords do not match.' : 'Enter your full name.';
        return;
      }
      if (this.form.invalid) {
        this.form.markAllAsTouched();
        return;
      }
      this.loading = true;
      this.auth.register({ fullName: v.fullName, email: v.email, password: v.password }).subscribe({
        next: () => {
          this.loading = false;
          void this.router.navigateByUrl('/dashboard');
        },
        error: (e) => {
          this.error = e.error?.message || 'Unable to create the account.';
          this.loading = false;
        },
      });
      return;
    }
    if (this.form.controls.email.invalid || this.form.controls.password.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading = true;
    this.auth.login({ email: v.email, password: v.password }, v.remember).subscribe({
      next: () => {
        this.loading = false;
        void this.router.navigateByUrl('/dashboard');
      },
      error: (e) => {
        this.error = e.error?.message || 'Unable to sign in. Check the API and database connection.';
        this.loading = false;
      },
    });
  }
}
