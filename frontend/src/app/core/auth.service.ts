import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthResponse, User } from './models';
import { tap } from 'rxjs/operators';

const TOKEN_KEY = 'finora_token';
const TOKEN_SESSION = 'finora_token_session';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  user: User | null = null;

  get token(): string {
    return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_SESSION) || '';
  }

  get isLoggedIn(): boolean {
    return !!this.token;
  }

  register(body: { fullName: string; email: string; password: string }) {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/register`, body).pipe(tap((r) => this.store(r, true)));
  }

  login(body: { email: string; password: string }, remember: boolean) {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/login`, body).pipe(tap((r) => this.store(r, remember)));
  }

  forgot(email: string) {
    return this.http.post<{ message: string }>(`${environment.apiUrl}/auth/forgot-password`, { email });
  }

  me() {
    return this.http.get<User>(`${environment.apiUrl}/auth/me`).pipe(tap((u) => (this.user = u)));
  }

  /**
   * Validates any persisted token against the backend before the first
   * navigation. Clears invalid/expired sessions so guards see a clean state.
   */
  async initialize(): Promise<void> {
    if (!this.token) return;
    try {
      await firstValueFrom(this.me());
    } catch (e) {
      if (e instanceof HttpErrorResponse && (e.status === 401 || e.status === 403)) {
        this.clearSession();
      }
    }
  }

  logout() {
    const token = this.token;
    if (token) {
      this.http.post(`${environment.apiUrl}/auth/logout`, {}).subscribe({ error: () => undefined });
    }
    this.clearSession();
    void this.router.navigateByUrl('/login');
  }

  /** Clears the session on a 401; navigates to login only after initial navigation. */
  expire() {
    this.clearSession();
    if (this.router.navigated) void this.router.navigateByUrl('/login');
  }

  private clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_SESSION);
    this.user = null;
  }

  private store(r: AuthResponse, remember: boolean) {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_SESSION);
    if (remember) localStorage.setItem(TOKEN_KEY, r.token);
    else sessionStorage.setItem(TOKEN_SESSION, r.token);
    this.user = r.user;
  }
}
