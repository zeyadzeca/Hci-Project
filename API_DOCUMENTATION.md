# API

Base URL: `http://localhost:5000/api`. Protected routes require `Authorization: Bearer <jwt>`.

The user id is the JWT `sub` claim. Responses use `{ message }` on errors.

Auth: `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/forgot-password`, `POST /auth/reset-password`.

Forgot-password returns HTTP 503 until `SMTP_HOST` and `SMTP_FROM` are configured. It does not return a reset token.

Dashboard: `GET /dashboard/summary|trends|spending-by-category|recent-transactions`.

Global period filter: dashboard, records, budgets, reports, recurring, and goal-contribution endpoints accept optional `month` (1-12) and `year` query params. Each is independent: month-only matches that month across all years, year-only matches the whole year, both match the exact month, and omitting both returns all-time data. `month`/`year` combine with other filters (search, category, from/to, sort, pagination).

Records: `GET|POST /expenses`, `GET|PUT|DELETE /expenses/:id`, and the same paths under `/income`. Query: `search`, `category`, `from`, `to`, `sort`, `direction`, `page`, `pageSize`, plus `month`/`year`.

Budgets: `GET|POST /budgets`, `PUT|DELETE /budgets/:id`. `GET` accepts optional `month`/`year`; create/update require a concrete `month`+`year` in the body. Spending is summed from expenses. One budget per user, category, and month.

Goals: `GET|POST /goals`, `GET|PUT|DELETE /goals/:id`, `GET|POST /goals/:id/contributions`. Contributions run in a SQL transaction. Saved amount is the sum of contributions. `GET .../contributions` accepts `month`/`year`.

Reports: `GET /reports/overview|cash-flow|categories|budget-performance|savings`, `GET /reports/export.csv`, `GET /reports/export.html`. Overview/categories/exports accept `month`/`year` or an explicit `from`+`to` range (range wins). Cash-flow accepts optional `year` (omitted = all years).

Recurring: `GET /recurring` (accepts `month`/`year` matched against next occurrence), `PUT|PATCH|DELETE /recurring/:kind/:id` where kind is `expenses` or `income`, `GET /recurring/runs`.

Settings: `GET|PUT /settings/profile`, `PUT /settings/password`, `PUT /settings/preferences`.

Notifications: `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`, `DELETE /notifications/:id`.
