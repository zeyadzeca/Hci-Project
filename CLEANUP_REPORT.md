# FINORA Cleanup Report

Date: 2026-12-16

## Deleted files/folders

- `frontend/index.html` — stale Vite/React/Figma template (`#root`, `main.tsx`); Angular uses `src/index.html`.
- `frontend/AGENTS.md`, `frontend/CLAUDE.md` — stale instructions describing a React + Vite + Tailwind stack that does not match this Angular project; actively misleading to tooling.
- `frontend/vitest.config.ts` — unused config; `ng test` (`@angular/build:unit-test`) does not read it. Verified tests still pass after removal.
- `frontend/public/assets/3706080330d0beb8.png` (396 KB) and `frontend/public/favicon.png` — unreferenced assets. `favicon.ico` kept (browsers request it by default).
- All `.gitkeep` files (20 total) — every directory now contains real files.
- Empty directories: `backend/models/` (repositories layer covers data access), `frontend/src/app/{core/guards,core/interceptors,core/services,shared/components,shared/models,features/expenses,features/income}` — no code or routes referenced them (expenses/income routes render `RecordsPage`).
- `backend/server.err`, `backend/server.log` — runtime artifacts; `*.log`/`*.err` added to `.gitignore`.

## Consolidated/merged

- Backend uses a consolidated layered architecture: `routes/` → `controllers/` → `services/` → `repositories/` → SQL Server (4 route files, 4 controllers, 9 repositories covering all modules).
- `backend/config/db.js` (pool) and `backend/repositories/db.js` (query/transaction helpers) verified complementary, not duplicated — kept both.
- `backend/config/environment.js` centralizes env config; no hardcoded credentials.

## Dependencies

- No unused dependencies found. Backend: bcrypt, cors, express, jsonwebtoken, mssql, msnodesqlv8 — all used. Frontend: all Angular packages, chart.js (dashboard), rxjs, tslib used; jsdom/vitest required by the unit-test builder.
- Lockfiles unchanged (no dependency changes were needed).

## Documentation

- Root `README.md` plus distinct docs: `API_DOCUMENTATION.md`, `BACKEND_ARCHITECTURE.md`, `DATABASE_MIGRATIONS.md`, `TESTING_REPORT.md`, `PROJECT_AUDIT.md`, `DEVELOPMENT_CHECKLIST.md`, `IMPLEMENTATION_PLAN.md`. `frontend/README.md` kept (frontend-specific setup).
- `PROJECT_AUDIT.md` and `DEVELOPMENT_CHECKLIST.md` updated to reflect actual verified state.

## Intentionally skipped

- `frontend/.mise.toml`, `.prettierrc`, `.vscode/` — user/tooling config, kept.
- `database/migrations/001_password_reset_and_job_runs.sql` — required to reproduce/upgrade existing databases.
- `database/FINORA_Demo_Seed.sql` — required demo seed per spec.
- Dev-checklist/audit docs retained per project workflow requirements.

## Verification after cleanup

- Backend unit tests: 7/7 pass (`node --test tests/*.test.js`)
- Backend API integration tests: 48/48 pass against live SQL Server (`scripts/api-test.js`)
- Frontend unit tests: 5/5 pass (`ng test`)
- Frontend production build: pass (`ng build`)
- API health: `{"status":"ok","database":"connected"}`
