const { connectDB } = require("../config/db");
const { sql, period, money, dateOnly, badRequest } = require("../utils/helpers");

function range(query) {
  if (query.from && query.to) {
    const from = dateOnly(query.from);
    const to = dateOnly(query.to);
    if (from > to) badRequest("The start date must not be after the end date.");
    return { from, to };
  }
  const { month, year } = period(query);
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const last = new Date(year, month, 0).getDate();
  const to = `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
  return { from, to, month, year };
}

async function overview(uid, query) {
  const { from, to } = range(query);
  const p = await connectDB();
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .input("from", sql.Date, from)
    .input("to", sql.Date, to)
    .query(
      `SELECT
         COALESCE((SELECT SUM(Amount) FROM dbo.Income WHERE UserID=@uid AND IncomeDate BETWEEN @from AND @to),0) income,
         COALESCE((SELECT SUM(Amount) FROM dbo.Expenses WHERE UserID=@uid AND ExpenseDate BETWEEN @from AND @to),0) expenses`
    );
  const income = money(r.recordset[0].income);
  const expenses = money(r.recordset[0].expenses);
  return { from, to, income, expenses, net: money(income - expenses), savingsRate: income ? money((income - expenses) * 100 / income) : 0 };
}

async function cashFlow(uid, query) {
  const { year } = period({ month: 1, year: query.year });
  const p = await connectDB();
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .input("year", sql.SmallInt, year)
    .query(
      `SELECT m.n month,
              COALESCE((SELECT SUM(Amount) FROM dbo.Income WHERE UserID=@uid AND YEAR(IncomeDate)=@year AND MONTH(IncomeDate)=m.n),0) income,
              COALESCE((SELECT SUM(Amount) FROM dbo.Expenses WHERE UserID=@uid AND YEAR(ExpenseDate)=@year AND MONTH(ExpenseDate)=m.n),0) expenses
       FROM (SELECT 1 n UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6
             UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9 UNION ALL SELECT 10 UNION ALL SELECT 11 UNION ALL SELECT 12) m`
    );
  return r.recordset.map((x) => ({ ...x, income: money(x.income), expenses: money(x.expenses), net: money(x.income - x.expenses) }));
}

async function categories(uid, query) {
  const { from, to } = range(query);
  const p = await connectDB();
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .input("from", sql.Date, from)
    .input("to", sql.Date, to)
    .query(
      `SELECT c.CategoryName category, COALESCE(SUM(e.Amount),0) amount
       FROM dbo.Expenses e JOIN dbo.Categories c ON c.CategoryID=e.CategoryID
       WHERE e.UserID=@uid AND e.ExpenseDate BETWEEN @from AND @to
       GROUP BY c.CategoryName ORDER BY amount DESC`
    );
  return r.recordset.map((x) => ({ category: x.category, amount: money(x.amount) }));
}

async function budgetPerformance(uid, query) {
  const { month, year } = period(query);
  const p = await connectDB();
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .input("month", sql.TinyInt, month)
    .input("year", sql.SmallInt, year)
    .query(
      `SELECT c.CategoryName category, b.BudgetAmount budget,
              COALESCE((SELECT SUM(e.Amount) FROM dbo.Expenses e WHERE e.UserID=b.UserID AND e.CategoryID=b.CategoryID AND YEAR(e.ExpenseDate)=b.BudgetYear AND MONTH(e.ExpenseDate)=b.BudgetMonth),0) spent
       FROM dbo.Budgets b JOIN dbo.Categories c ON c.CategoryID=b.CategoryID
       WHERE b.UserID=@uid AND b.BudgetMonth=@month AND b.BudgetYear=@year`
    );
  return r.recordset.map((x) => ({
    category: x.category,
    budget: money(x.budget),
    spent: money(x.spent),
    variance: money(x.budget - x.spent),
  }));
}

async function savings(uid) {
  const p = await connectDB();
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .query(
      `SELECT g.Title name, g.TargetAmount target,
              COALESCE((SELECT SUM(gc.Amount) FROM dbo.GoalContributions gc WHERE gc.GoalID=g.GoalID AND gc.UserID=g.UserID),0) saved,
              g.GoalStatus status
       FROM dbo.Goals g WHERE g.UserID=@uid`
    );
  return r.recordset.map((x) => ({
    name: x.name,
    target: money(x.target),
    saved: money(x.saved),
    progress: Number(x.target) ? money((Number(x.saved) / Number(x.target)) * 100) : 0,
    status: x.status,
  }));
}

module.exports = { overview, cashFlow, categories, budgetPerformance, savings };
