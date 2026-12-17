# FINORA Testing Report

**Date:** 2026-12-16  
**Environment:** Windows, Node.js v24.15.0, SQL Server Express (BudgetTrackerDB)

---

## Backend Unit Tests

**Command:** `cd backend && node --test tests/*.test.js`  
**Result:** 7/7 passed

| Test | Status |
|------|--------|
| dateOnly accepts real ISO calendar dates | Passed |
| validAmount accepts decimal money, rejects invalid precision | Passed |
| period rejects fractional and out-of-range values | Passed |
| addInterval supports all recurring frequencies in UTC | Passed |
| CSV cells quote commas and neutralize formulas | Passed |
| HTML escape blocks markup | Passed |
| Forgot password does not issue token without SMTP | Passed |

---

## Backend API Integration Tests

**Command:** `cd backend && node --env-file=.env scripts/api-test.js`  
**Result:** 66/66 passed

### Test Coverage

| Category | Tests | Result |
|----------|-------|--------|
| Health check | 1 | Passed |
| Authentication (register, login, me, duplicate, invalid creds, weak password, malformed JWT) | 9 | Passed |
| Categories | 1 | Passed |
| Income CRUD | 3 | Passed |
| Expense CRUD | 5 | Passed |
| Budgets (create, duplicate, update, spending calculation) | 5 | Passed |
| Cross-user access (expense, goal, notification, recurring) | 4 | Passed |
| Goals (create, contribute, complete, history, cross-user) | 7 | Passed |
| Reports (overview) | 1 | Passed |
| Notifications (list, mark read, mark all, preferences, disabled) | 6 | Passed |
| Password reset (503 without SMTP) | 1 | Passed |
| Validation (amount precision, calendar date, category type) | 3 | Passed |
| Recurring (create, next occurrence, idempotent generation, pause, cross-user) | 7 | Passed |
| Global period filter (month-only, year-only, both, all-time, invalid month, records/spending/recent/contributions/budgets/reports) | 18 | Passed |
| Profile update | 1 | Passed |
| **Total** | **66** | **All passed** |

### Key Verifications Verified

- JWT identity from `sub` claim only; frontend-supplied user IDs never trusted
- Resource ownership enforced on every data access query
- Duplicate budget prevention (HTTP 409)
- Excess goal contribution rejection (HTTP 400)
- Invalid amount precision rejection (HTTP 400)
- Invalid calendar date rejection (HTTP 400)
- Cross-user access blocked (HTTP 404)
- Budget warning notifications (deduplicated)
- Notification preferences respected (disabled = no alerts)
- Recurring missed occurrence generation is idempotent
- Forgot-password returns 503 without SMTP; no reset tokens created or logged

---

## Frontend Tests

**Build:** `cd frontend && npm run build` — **Passed** (636.96 kB initial bundle)

**Unit tests (`ng test`, vitest):** 7/7 passed across 3 spec files
- `money.pipe.spec.ts`: EGP formatting — Passed
- `app.spec.ts`: app creation/render smoke — Passed
- `reports-page.spec.ts`: report loading, global period params, custom range override, range validation — Passed

---

## Database Verification

- SQL Server connection: **Verified** (BudgetTrackerDB)
- All tables present: Users, Categories, Budgets, Expenses, Income, RecurringExpenses, RecurringIncome, Goals, GoalContributions, Notifications, ActivityLogs, PasswordResetTokens, RecurringJobRuns
- Monetary values: DECIMAL(19,2)
- Foreign keys and ownership constraints: Present
- Indexes for performance: Present
- Seed script (`FINORA_Demo_Seed.sql`): Idempotent, uses realistic EGP values, respects foreign keys

---

## Security Review

| Check | Status |
|-------|--------|
| Password hashing (bcrypt, 12 rounds) | Passed |
| JWT verification on protected routes | Passed |
| Parameterized SQL queries (no string concatenation) | Passed |
| Resource ownership checks (`UserID = @uid`) | Passed |
| Authentication rate limiting | Passed |
| CORS restricted to CLIENT_ORIGIN | Passed |
| Security headers (X-Content-Type-Options, X-Frame-Options, etc.) | Passed |
| Environment-based configuration (no hardcoded credentials) | Passed |
| Forgot-password returns 503 without SMTP | Passed |
| CSV formula injection protection | Passed |
| HTML output escaping | Passed |
| Passwords/hashes never in API responses | Passed |

---

## Limitations

1. Browser-based UI testing (desktop/tablet/mobile responsiveness, loading/error/empty states, auth page visuals) not performed — requires a browser environment.
3. Email delivery for password reset not tested — requires SMTP_HOST/SMTP_FROM configuration.
4. Scheduler-after-restart test not performed — requires server restart observation.

---

## Commands

```bash
# Backend unit tests
cd backend && node --test tests/*.test.js

# Backend API integration tests (server must be running first)
cd backend && node --env-file=.env server.js
cd backend && node --env-file=.env scripts/api-test.js

# Frontend build
cd frontend && npm run build

# Frontend unit tests
cd frontend && npm test
```
