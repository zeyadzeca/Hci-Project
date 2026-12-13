const { connectDB } = require("../config/db");
const { sql, period, money } = require("../utils/helpers");

async function summary(uid, query) {
  const { month, year } = period(query);
  const p = await connectDB();
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .input("month", sql.TinyInt, month)
    .input("year", sql.SmallInt, year)
    .query(
      `SELECT
         COALESCE((SELECT SUM(Amount) FROM dbo.Income WHERE UserID=@uid AND MONTH(IncomeDate)=@month AND YEAR(IncomeDate)=@year),0) monthlyIncome,
         COALESCE((SELECT SUM(Amount) FROM dbo.Income WHERE UserID=@uid),0) totalIncome,
         COALESCE((SELECT SUM(Amount) FROM dbo.Expenses WHERE UserID=@uid AND MONTH(ExpenseDate)=@month AND YEAR(ExpenseDate)=@year),0) monthlyExpenses,
         COALESCE((SELECT SUM(Amount) FROM dbo.Expenses WHERE UserID=@uid),0) totalExpenses`
    );
  const row = r.recordset[0];
  const monthlyIncome = money(row.monthlyIncome);
  const monthlyExpenses = money(row.monthlyExpenses);
  const totalIncome = money(row.totalIncome);
  const totalExpenses = money(row.totalExpenses);
  return {
    monthlyIncome,
    monthlyExpenses,
    netSavings: money(monthlyIncome - monthlyExpenses),
    totalBalance: money(totalIncome - totalExpenses),
    period: { month, year },
  };
}

async function trends(uid, query) {
  const { month, year } = period(query);
  const p = await connectDB();
  const req = p.request().input("uid", sql.BigInt, uid).input("month", sql.TinyInt, month).input("year", sql.SmallInt, year);
  const rows = await req.query(
    `WITH months AS (
       SELECT 0 n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5
     ),
     periods AS (
       SELECT YEAR(DATEADD(MONTH, -n, DATEFROMPARTS(@year,@month,1))) y,
              MONTH(DATEADD(MONTH, -n, DATEFROMPARTS(@year,@month,1))) m
       FROM months
     )
     SELECT p.y year, p.m month,
            COALESCE((SELECT SUM(Amount) FROM dbo.Income i WHERE i.UserID=@uid AND YEAR(i.IncomeDate)=p.y AND MONTH(i.IncomeDate)=p.m),0) income,
            COALESCE((SELECT SUM(Amount) FROM dbo.Expenses e WHERE e.UserID=@uid AND YEAR(e.ExpenseDate)=p.y AND MONTH(e.ExpenseDate)=p.m),0) expenses
     FROM periods p
     ORDER BY p.y, p.m`
  );
  return rows.recordset.map((x) => ({ ...x, income: money(x.income), expenses: money(x.expenses) }));
}

async function spendingByCategory(uid, query) {
  const { month, year } = period(query);
  const p = await connectDB();
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .input("month", sql.TinyInt, month)
    .input("year", sql.SmallInt, year)
    .query(
      `SELECT c.CategoryName category, COALESCE(SUM(e.Amount),0) amount
       FROM dbo.Expenses e JOIN dbo.Categories c ON c.CategoryID=e.CategoryID
       WHERE e.UserID=@uid AND MONTH(e.ExpenseDate)=@month AND YEAR(e.ExpenseDate)=@year
       GROUP BY c.CategoryName
       HAVING SUM(e.Amount) > 0
       ORDER BY amount DESC`
    );
  return r.recordset.map((x) => ({ category: x.category, amount: money(x.amount) }));
}

async function recentTransactions(uid, query) {
  const limit = Math.min(20, Math.max(1, Number(query.limit) || 8));
  const p = await connectDB();
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .input("limit", sql.Int, limit)
    .query(
      `SELECT TOP (@limit) * FROM (
         SELECT e.ExpenseID id, e.Title name, c.CategoryName category, e.Amount amount, e.ExpenseDate date, 'expense' kind
         FROM dbo.Expenses e JOIN dbo.Categories c ON c.CategoryID=e.CategoryID WHERE e.UserID=@uid
         UNION ALL
         SELECT i.IncomeID, i.Title, c.CategoryName, i.Amount, i.IncomeDate, 'income'
         FROM dbo.Income i JOIN dbo.Categories c ON c.CategoryID=i.CategoryID WHERE i.UserID=@uid
       ) t ORDER BY date DESC, id DESC`
    );
  return r.recordset;
}

module.exports = { summary, trends, spendingByCategory, recentTransactions };
