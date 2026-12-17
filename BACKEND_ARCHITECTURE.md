# Backend architecture

Request path: **Routes → Controllers → Services → Repositories → SQL Server**.

| Layer | Responsibility |
| --- | --- |
| Routes | HTTP paths, auth, rate limits, validation. No SQL. |
| Controllers | Read params and body, call a service, set status codes. No SQL. |
| Services | Business rules, money checks, transactions, notifications. No Express objects. |
| Repositories | Parameterized SQL only. |
| SQL Server | `BudgetTrackerDB`. User id comes from the verified JWT, not the request body. |

Income and expenses share `repositories/recordRepository.js` because the tables use the same shape. Budget, goal, dashboard, report, user, category, notification, and recurring access each have their own repository.

Configuration lives in `backend/config/environment.js` and `backend/config/db.js`. Do not hardcode credentials.
