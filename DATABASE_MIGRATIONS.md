# Database

Database name: `BudgetTrackerDB`.

1. `database/BudgetTrackerDB_SQLServer.sql` creates the schema if the tables are missing. It does not drop existing tables.
2. `database/migrations/001_password_reset_and_job_runs.sql` adds `PasswordResetTokens` and `RecurringJobRuns` when they are absent.
3. `database/FINORA_Demo_Seed.sql` inserts demo finance rows only after `demo@finora.local` exists. Create that account with `backend/scripts/create-demo-user.js` so the password is bcrypt-hashed by the application. The seed is idempotent and does not update existing rows.

Money columns are `DECIMAL(19,2)`. Ownership is enforced with `UserID` and foreign keys.
