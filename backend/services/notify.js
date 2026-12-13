const { sql } = require("../utils/helpers");

async function notify(p, userId, title, message, type, entityType = null, entityId = null) {
  await p
    .request()
    .input("uid", sql.BigInt, userId)
    .input("title", sql.NVarChar(150), title)
    .input("message", sql.NVarChar(1000), message)
    .input("type", sql.VarChar(40), type)
    .input("etype", sql.VarChar(30), entityType)
    .input("eid", sql.BigInt, entityId)
    .query(
      `INSERT dbo.Notifications(UserID,Title,Message,NotificationType,RelatedEntityType,RelatedEntityID)
       SELECT @uid,@title,@message,@type,@etype,@eid
       WHERE EXISTS (SELECT 1 FROM dbo.Users WHERE UserID=@uid AND NotificationsEnabled=1)
         AND NOT EXISTS (
           SELECT 1 FROM dbo.Notifications
           WHERE UserID=@uid AND NotificationType=@type AND IsRead=0
             AND ((@etype IS NULL AND RelatedEntityType IS NULL) OR RelatedEntityType=@etype)
             AND ((@eid IS NULL AND RelatedEntityID IS NULL) OR RelatedEntityID=@eid)
         )`
    );
}

async function checkBudgetAlerts(p, userId, categoryId, transactionDate) {
  const date = new Date(`${transactionDate || new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  const r = await p
    .request()
    .input("uid", sql.BigInt, userId)
    .input("cat", sql.BigInt, categoryId)
    .input("month", sql.TinyInt, date.getUTCMonth() + 1)
    .input("year", sql.SmallInt, date.getUTCFullYear())
    .query(
      `SELECT b.BudgetID, b.BudgetAmount, c.CategoryName,
              COALESCE((SELECT SUM(e.Amount) FROM dbo.Expenses e
                WHERE e.UserID=b.UserID AND e.CategoryID=b.CategoryID
                  AND YEAR(e.ExpenseDate)=b.BudgetYear AND MONTH(e.ExpenseDate)=b.BudgetMonth),0) spent
       FROM dbo.Budgets b
       JOIN dbo.Categories c ON c.CategoryID=b.CategoryID
       WHERE b.UserID=@uid AND b.CategoryID=@cat
         AND b.BudgetMonth=@month AND b.BudgetYear=@year`
    );
  const row = r.recordset[0];
  if (!row || !Number(row.BudgetAmount)) return;
  const pct = (Number(row.spent) / Number(row.BudgetAmount)) * 100;
  if (pct >= 100) {
    await notify(
      p,
      userId,
      "Budget exceeded",
      `${row.CategoryName} is over the monthly limit.`,
      "BUDGET_EXCEEDED",
      "BUDGET",
      row.BudgetID
    );
  } else if (pct >= 80) {
    await notify(
      p,
      userId,
      "Budget warning",
      `${row.CategoryName} has used ${pct.toFixed(0)}% of the monthly limit.`,
      "BUDGET_WARNING",
      "BUDGET",
      row.BudgetID
    );
  }
}

module.exports = { notify, checkBudgetAlerts };
