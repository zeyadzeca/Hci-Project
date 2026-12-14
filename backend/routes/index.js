const express = require("express");
const auth = require("../middleware/auth");
const { rateLimit } = require("../middleware/rateLimit");
const { asyncRoute, userId } = require("../utils/helpers");
const authService = require("../services/authService");
const finance = require("../services/financeService");
const dashboard = require("../services/dashboardService");
const goals = require("../services/goalService");
const reports = require("../services/reportService");
const settings = require("../services/settingsService");
const notifications = require("../services/notificationService");
const recurring = require("../services/recurringService");

const router = express.Router();
const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 25 });

router.post("/auth/register", authLimit, asyncRoute(async (req, res) => {
  const data = await authService.register(req.body || {});
  res.status(201).json(data);
}));
router.post("/auth/login", authLimit, asyncRoute(async (req, res) => {
  res.json(await authService.login(req.body || {}));
}));
router.post("/auth/logout", auth, (_req, res) => res.json({ message: "Signed out." }));
router.get("/auth/me", auth, asyncRoute(async (req, res) => res.json(await authService.me(userId(req)))));
router.post("/auth/forgot-password", authLimit, asyncRoute(async (req, res) => {
  res.json(await authService.forgotPassword(req.body?.email));
}));
router.post("/auth/reset-password", authLimit, asyncRoute(async (req, res) => {
  res.json(await authService.resetPassword(req.body || {}));
}));

router.get("/categories", auth, asyncRoute(async (req, res) => res.json(await finance.categories(userId(req), req.query.type))));
router.get("/data", auth, asyncRoute(async (req, res) => res.json(await finance.snapshot(userId(req), req.query))));

router.get("/dashboard/summary", auth, asyncRoute(async (req, res) => res.json(await dashboard.summary(userId(req), req.query))));
router.get("/dashboard/trends", auth, asyncRoute(async (req, res) => res.json(await dashboard.trends(userId(req), req.query))));
router.get("/dashboard/spending-by-category", auth, asyncRoute(async (req, res) => res.json(await dashboard.spendingByCategory(userId(req), req.query))));
router.get("/dashboard/recent-transactions", auth, asyncRoute(async (req, res) => res.json(await dashboard.recentTransactions(userId(req), req.query))));

router.get("/expenses", auth, asyncRoute(async (req, res) => res.json(await finance.listRecords(userId(req), "expense", req.query))));
router.get("/expenses/:id", auth, asyncRoute(async (req, res) => res.json(await finance.getRecord(userId(req), "expense", req.params.id))));
router.post("/expenses", auth, asyncRoute(async (req, res) => res.status(201).json(await finance.saveRecord(userId(req), "expense", req.body))));
router.put("/expenses/:id", auth, asyncRoute(async (req, res) => res.json(await finance.saveRecord(userId(req), "expense", req.body, req.params.id))));
router.delete("/expenses/:id", auth, asyncRoute(async (req, res) => { await finance.deleteRecord(userId(req), "expense", req.params.id); res.status(204).end(); }));

router.get("/income", auth, asyncRoute(async (req, res) => res.json(await finance.listRecords(userId(req), "income", req.query))));
router.get("/income/:id", auth, asyncRoute(async (req, res) => res.json(await finance.getRecord(userId(req), "income", req.params.id))));
router.post("/income", auth, asyncRoute(async (req, res) => res.status(201).json(await finance.saveRecord(userId(req), "income", req.body))));
router.put("/income/:id", auth, asyncRoute(async (req, res) => res.json(await finance.saveRecord(userId(req), "income", req.body, req.params.id))));
router.delete("/income/:id", auth, asyncRoute(async (req, res) => { await finance.deleteRecord(userId(req), "income", req.params.id); res.status(204).end(); }));

router.get("/recurring", auth, asyncRoute(async (req, res) => res.json(await recurring.list(userId(req)))));
router.patch("/recurring/:kind/:id", auth, asyncRoute(async (req, res) => res.json(await recurring.setActive(userId(req), req.params.kind, req.params.id, req.body?.active))));
router.delete("/recurring/:kind/:id", auth, asyncRoute(async (req, res) => { await recurring.remove(userId(req), req.params.kind, req.params.id); res.status(204).end(); }));

router.get("/budgets", auth, asyncRoute(async (req, res) => res.json(await finance.listBudgets(userId(req), req.query))));
router.post("/budgets", auth, asyncRoute(async (req, res) => res.status(201).json(await finance.saveBudget(userId(req), req.body))));
router.put("/budgets/:id", auth, asyncRoute(async (req, res) => res.json(await finance.saveBudget(userId(req), req.body, req.params.id))));
router.delete("/budgets/:id", auth, asyncRoute(async (req, res) => { await finance.deleteBudget(userId(req), req.params.id); res.status(204).end(); }));

router.get("/goals", auth, asyncRoute(async (req, res) => res.json(await goals.list(userId(req)))));
router.get("/goals/:id/contributions", auth, asyncRoute(async (req, res) => res.json(await goals.contributions(userId(req), req.params.id))));
router.get("/goals/:id", auth, asyncRoute(async (req, res) => res.json(await goals.get(userId(req), req.params.id))));
router.post("/goals", auth, asyncRoute(async (req, res) => res.status(201).json(await goals.save(userId(req), req.body))));
router.put("/goals/:id", auth, asyncRoute(async (req, res) => res.json(await goals.save(userId(req), req.body, req.params.id))));
router.delete("/goals/:id", auth, asyncRoute(async (req, res) => { await goals.remove(userId(req), req.params.id); res.status(204).end(); }));
router.post("/goals/:id/contributions", auth, asyncRoute(async (req, res) => res.status(201).json(await goals.contribute(userId(req), req.params.id, req.body || {}))));

router.get("/reports/overview", auth, asyncRoute(async (req, res) => res.json(await reports.overview(userId(req), req.query))));
router.get("/reports/cash-flow", auth, asyncRoute(async (req, res) => res.json(await reports.cashFlow(userId(req), req.query))));
router.get("/reports/categories", auth, asyncRoute(async (req, res) => res.json(await reports.categories(userId(req), req.query))));
router.get("/reports/budget-performance", auth, asyncRoute(async (req, res) => res.json(await reports.budgetPerformance(userId(req), req.query))));
router.get("/reports/savings", auth, asyncRoute(async (req, res) => res.json(await reports.savings(userId(req)))));

router.get("/settings/profile", auth, asyncRoute(async (req, res) => res.json(await settings.profile(userId(req)))));
router.put("/settings/profile", auth, asyncRoute(async (req, res) => res.json(await settings.updateProfile(userId(req), req.body || {}))));
router.put("/settings/password", auth, asyncRoute(async (req, res) => res.json(await settings.updatePassword(userId(req), req.body || {}))));
router.put("/settings/preferences", auth, asyncRoute(async (req, res) => res.json(await settings.updatePreferences(userId(req), req.body || {}))));
router.put("/profile", auth, asyncRoute(async (req, res) => {
  await settings.updateProfile(userId(req), req.body || {});
  await settings.updatePreferences(userId(req), req.body || {});
  res.json({ message: "Profile updated." });
}));

router.get("/notifications", auth, asyncRoute(async (req, res) => res.json(await notifications.list(userId(req)))));
router.patch("/notifications/read-all", auth, asyncRoute(async (req, res) => { await notifications.markAll(userId(req)); res.json({ message: "All notifications marked as read." }); }));
router.patch("/notifications/:id/read", auth, asyncRoute(async (req, res) => { await notifications.markRead(userId(req), req.params.id); res.json({ message: "Marked as read." }); }));
router.delete("/notifications/:id", auth, asyncRoute(async (req, res) => { await notifications.remove(userId(req), req.params.id); res.status(204).end(); }));

router.use(require("./expenseRoutes"));

module.exports = router;
