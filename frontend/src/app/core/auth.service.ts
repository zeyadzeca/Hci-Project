import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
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

  logout() {
    const token = this.token;
    if (token) {
      this.http.post(`${environment.apiUrl}/auth/logout`, {}).subscribe({ error: () => undefined });
    }
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_SESSION);
    this.user = null;
    void this.router.navigateByUrl('/login');
  }

  private store(r: AuthResponse, remember: boolean) {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_SESSION);
    if (remember) localStorage.setItem(TOKEN_KEY, r.token);
    else sessionStorage.setItem(TOKEN_SESSION, r.token);
    this.user = r.user;
  }
}
