const { connectDB } = require("../config/db");
const { sql, validAmount, dateOnly, requiredText, optionalText, findCategory, period, addInterval, badRequest } = require("../utils/helpers");
const { checkBudgetAlerts } = require("./notify");

async function categories(uid, type) {
  const p = await connectDB();
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .input("type", sql.VarChar(10), type || null)
    .query(
      `SELECT CategoryID id, CategoryName name, CategoryType type, IconName icon, ColorHex color
       FROM dbo.Categories
       WHERE IsActive=1 AND (UserID=@uid OR UserID IS NULL) AND (@type IS NULL OR CategoryType=@type)
       ORDER BY CategoryType, CategoryName`
    );
  return r.recordset;
}

function listQuery(table, dateCol, idCol, sort, direction) {
  const columns = { date: `t.${dateCol}`, amount: "t.Amount", name: "t.Title" };
  return `
    SELECT t.${idCol} id, t.Title name, c.CategoryName category, t.Amount amount, t.${dateCol} date,
           t.Notes note, CAST(CASE WHEN t.${table === "dbo.Expenses" ? "RecurringExpenseID" : "RecurringIncomeID"} IS NULL THEN 0 ELSE 1 END AS bit) recurring
    FROM ${table} t
    JOIN dbo.Categories c ON c.CategoryID=t.CategoryID
    WHERE t.UserID=@uid
      AND (@search IS NULL OR t.Title LIKE @searchLike OR c.CategoryName LIKE @searchLike)
      AND (@category IS NULL OR c.CategoryName=@category)
      AND (@from IS NULL OR t.${dateCol} >= @from)
      AND (@to IS NULL OR t.${dateCol} <= @to)
    ORDER BY ${columns[sort]} ${direction}, t.${idCol} DESC
    OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY`;
}

async function listRecords(uid, kind, query) {
  const p = await connectDB();
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 50));
  const search = query.search ? optionalText(query.search, "Search", 150) : null;
  const from = query.from ? dateOnly(query.from) : null;
  const to = query.to ? dateOnly(query.to) : null;
  if (from && to && from > to) badRequest("The start date must not be after the end date.");
  const sort = ["date", "amount", "name"].includes(query.sort) ? query.sort : "date";
  const direction = String(query.direction).toUpperCase() === "ASC" ? "ASC" : "DESC";
  const table = kind === "expense" ? "dbo.Expenses" : "dbo.Income";
  const dateCol = kind === "expense" ? "ExpenseDate" : "IncomeDate";
  const idCol = kind === "expense" ? "ExpenseID" : "IncomeID";
  const req = p
    .request()
    .input("uid", sql.BigInt, uid)
    .input("search", sql.NVarChar(150), search)
    .input("searchLike", sql.NVarChar(170), search ? `%${search}%` : null)
    .input("category", sql.NVarChar(80), query.category || null)
    .input("from", sql.Date, from)
    .input("to", sql.Date, to)
    .input("offset", sql.Int, (page - 1) * pageSize)
    .input("limit", sql.Int, pageSize);
  const items = await req.query(listQuery(table, dateCol, idCol, sort, direction));
  const total = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .input("search", sql.NVarChar(150), search)
    .input("searchLike", sql.NVarChar(170), search ? `%${search}%` : null)
    .input("category", sql.NVarChar(80), query.category || null)
    .input("from", sql.Date, from)
    .input("to", sql.Date, to)
    .query(
      `SELECT COUNT(*) total, COALESCE(SUM(t.Amount),0) monthlyTotal
       FROM ${table} t JOIN dbo.Categories c ON c.CategoryID=t.CategoryID
       WHERE t.UserID=@uid
         AND (@search IS NULL OR t.Title LIKE @searchLike OR c.CategoryName LIKE @searchLike)
         AND (@category IS NULL OR c.CategoryName=@category)
         AND (@from IS NULL OR t.${dateCol} >= @from)
         AND (@to IS NULL OR t.${dateCol} <= @to)`
    );
  return { items: items.recordset, total: total.recordset[0].total, sum: total.recordset[0].monthlyTotal, page, pageSize };
}

async function getRecord(uid, kind, id) {
  const p = await connectDB();
  const table = kind === "expense" ? "dbo.Expenses" : "dbo.Income";
  const dateCol = kind === "expense" ? "ExpenseDate" : "IncomeDate";
  const idCol = kind === "expense" ? "ExpenseID" : "IncomeID";
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .input("id", sql.BigInt, id)
    .query(
      `SELECT t.${idCol} id, t.Title name, c.CategoryName category, t.Amount amount, t.${dateCol} date, t.Notes note
       FROM ${table} t JOIN dbo.Categories c ON c.CategoryID=t.CategoryID
       WHERE t.${idCol}=@id AND t.UserID=@uid`
    );
  if (!r.recordset[0]) {
    const e = new Error(kind === "expense" ? "Expense not found." : "Income record not found.");
    e.status = 404;
    throw e;
  }
  return r.recordset[0];
}

async function saveRecord(uid, kind, body = {}, id) {
  const creating = !id;
  const p = await connectDB();
  const type = kind === "expense" ? "EXPENSE" : "INCOME";
  const cat = await findCategory(p, uid, body.category, type);
  const title = requiredText(body.name, "Name");
  const amount = validAmount(body.amount);
  const date = dateOnly(body.date);
  const notes = optionalText(body.note, "Note", 1000);
  const frequency = String(body.frequency || "").toUpperCase();
  const recurring = creating && body.recurring === true;
  if (recurring && !["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(frequency)) badRequest("Invalid recurring frequency.");
  if (recurring && body.endDate && dateOnly(body.endDate) < date) badRequest("The recurring end date must not be before its start date.");

  const tx = new sql.Transaction(p);
  if (recurring) await tx.begin();
  const db = recurring ? tx : p;
  try {
    if (id) {
      const table = kind === "expense" ? "dbo.Expenses" : "dbo.Income";
      const dateCol = kind === "expense" ? "ExpenseDate" : "IncomeDate";
      const idCol = kind === "expense" ? "ExpenseID" : "IncomeID";
      const r = await db.request()
        .input("id", sql.BigInt, id)
        .input("uid", sql.BigInt, uid)
        .input("cat", sql.BigInt, cat)
        .input("title", sql.NVarChar(150), title)
        .input("amount", sql.Decimal(19, 2), amount)
        .input("date", sql.Date, date)
        .input("notes", sql.NVarChar(1000), notes)
        .query(
          `UPDATE ${table} SET CategoryID=@cat,Title=@title,Amount=@amount,${dateCol}=@date,Notes=@notes,UpdatedAt=SYSUTCDATETIME()
           WHERE ${idCol}=@id AND UserID=@uid`
        );
      if (!r.rowsAffected[0]) {
        const e = new Error(kind === "expense" ? "Expense not found." : "Income record not found.");
        e.status = 404;
        throw e;
      }
    } else {
      const insert = kind === "expense"
        ? "INSERT dbo.Expenses(UserID,CategoryID,Title,Amount,ExpenseDate,Notes) OUTPUT INSERTED.ExpenseID id VALUES(@uid,@cat,@title,@amount,@date,@notes)"
        : "INSERT dbo.Income(UserID,CategoryID,Title,Amount,IncomeDate,Notes) OUTPUT INSERTED.IncomeID id VALUES(@uid,@cat,@title,@amount,@date,@notes)";
      const r = await db.request()
        .input("uid", sql.BigInt, uid)
        .input("cat", sql.BigInt, cat)
        .input("title", sql.NVarChar(150), title)
        .input("amount", sql.Decimal(19, 2), amount)
        .input("date", sql.Date, date)
        .input("notes", sql.NVarChar(1000), notes)
        .query(insert);
      id = r.recordset[0].id;
    }
    if (recurring) {
      await createSchedule(uid, kind, { ...body, categoryId: cat, title, amount, date, frequency }, db);
      await tx.commit();
    }
  } catch (err) {
    if (recurring) {
      try { await tx.rollback(); } catch { /* already rolled back */ }
    }
    throw err;
  }
  if (kind === "expense") await checkBudgetAlerts(p, uid, cat, date);
  return { id };
}

async function deleteRecord(uid, kind, id) {
  const p = await connectDB();
  const table = kind === "expense" ? "dbo.Expenses" : "dbo.Income";
  const idCol = kind === "expense" ? "ExpenseID" : "IncomeID";
  const r = await p
    .request()
    .input("id", sql.BigInt, id)
    .input("uid", sql.BigInt, uid)
    .query(`DELETE ${table} WHERE ${idCol}=@id AND UserID=@uid`);
  if (!r.rowsAffected[0]) {
    const e = new Error(kind === "expense" ? "Expense not found." : "Income record not found.");
    e.status = 404;
    throw e;
  }
}

async function createSchedule(uid, kind, body, db) {
  const table = kind === "expense" ? "dbo.RecurringExpenses" : "dbo.RecurringIncome";
  await db
    .request()
    .input("uid", sql.BigInt, uid)
    .input("cat", sql.BigInt, body.categoryId)
    .input("title", sql.NVarChar(150), body.title)
    .input("amount", sql.Decimal(19, 2), body.amount)
    .input("freq", sql.VarChar(10), body.frequency)
    .input("start", sql.Date, body.date)
    .input("end", sql.Date, body.endDate ? dateOnly(body.endDate) : null)
    .input("next", sql.Date, addInterval(body.date, body.frequency))
    .query(
      `INSERT ${table}(UserID,CategoryID,Title,Amount,Frequency,StartDate,EndDate,NextOccurrence)
       VALUES(@uid,@cat,@title,@amount,@freq,@start,@end,@next)`
    );
}

async function listBudgets(uid, query) {
  const { month, year } = period(query);
  const p = await connectDB();
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .input("month", sql.TinyInt, month)
    .input("year", sql.SmallInt, year)
    .query(
      `SELECT b.BudgetID id, c.CategoryName category, b.BudgetAmount [limit], b.BudgetMonth month, b.BudgetYear year,
              COALESCE((SELECT SUM(e.Amount) FROM dbo.Expenses e
                WHERE e.UserID=b.UserID AND e.CategoryID=b.CategoryID
                  AND YEAR(e.ExpenseDate)=b.BudgetYear AND MONTH(e.ExpenseDate)=b.BudgetMonth),0) spent
       FROM dbo.Budgets b JOIN dbo.Categories c ON c.CategoryID=b.CategoryID
       WHERE b.UserID=@uid AND b.BudgetMonth=@month AND b.BudgetYear=@year`
    );
  return r.recordset.map((b) => {
    const remaining = Number(b.limit) - Number(b.spent);
    const utilization = Number(b.limit) ? (Number(b.spent) / Number(b.limit)) * 100 : 0;
    return { ...b, remaining, utilization, warning: utilization >= 80 };
  });
}

async function saveBudget(uid, body = {}, id) {
  const p = await connectDB();
  const cat = await findCategory(p, uid, body.category, "EXPENSE");
  const amount = validAmount(body.limit);
  const { month, year } = period(body);
  try {
    if (id) {
      const r = await p
        .request()
        .input("id", sql.BigInt, id)
        .input("uid", sql.BigInt, uid)
        .input("cat", sql.BigInt, cat)
        .input("amount", sql.Decimal(19, 2), amount)
        .query(
          "UPDATE dbo.Budgets SET CategoryID=@cat,BudgetAmount=@amount,UpdatedAt=SYSUTCDATETIME() WHERE BudgetID=@id AND UserID=@uid"
        );
      if (!r.rowsAffected[0]) {
        const e = new Error("Budget not found.");
        e.status = 404;
        throw e;
      }
      return { id: Number(id) };
    }
    const r = await p
      .request()
      .input("uid", sql.BigInt, uid)
      .input("cat", sql.BigInt, cat)
      .input("amount", sql.Decimal(19, 2), amount)
      .input("month", sql.TinyInt, month)
      .input("year", sql.SmallInt, year)
      .query(
        "INSERT dbo.Budgets(UserID,CategoryID,BudgetAmount,BudgetMonth,BudgetYear) OUTPUT INSERTED.BudgetID id VALUES(@uid,@cat,@amount,@month,@year)"
      );
    return { id: r.recordset[0].id };
  } catch (err) {
    if (err.number === 2627 || err.number === 2601) {
      const e = new Error("A budget already exists for this category and month.");
      e.status = 409;
      throw e;
    }
    throw err;
  }
}

async function deleteBudget(uid, id) {
  const p = await connectDB();
  const r = await p
    .request()
    .input("id", sql.BigInt, id)
    .input("uid", sql.BigInt, uid)
    .query("DELETE dbo.Budgets WHERE BudgetID=@id AND UserID=@uid");
  if (!r.rowsAffected[0]) {
    const e = new Error("Budget not found.");
    e.status = 404;
    throw e;
  }
}

async function snapshot(uid, query) {
  const { month, year } = period(query);
  const p = await connectDB();
  const [expenses, income, budgets, goals, cats, notifications, profile] = await Promise.all([
    p.request().input("uid", sql.BigInt, uid).query(
      `SELECT e.ExpenseID id,e.Title name,c.CategoryName category,e.Amount amount,e.ExpenseDate date,e.Notes note,
              CAST(CASE WHEN e.RecurringExpenseID IS NULL THEN 0 ELSE 1 END AS bit) recurring
       FROM dbo.Expenses e JOIN dbo.Categories c ON c.CategoryID=e.CategoryID
       WHERE e.UserID=@uid ORDER BY e.ExpenseDate DESC`
    ),
    p.request().input("uid", sql.BigInt, uid).query(
      `SELECT i.IncomeID id,i.Title name,c.CategoryName category,i.Amount amount,i.IncomeDate date,i.Notes note,
              CAST(CASE WHEN i.RecurringIncomeID IS NULL THEN 0 ELSE 1 END AS bit) recurring
       FROM dbo.Income i JOIN dbo.Categories c ON c.CategoryID=i.CategoryID
       WHERE i.UserID=@uid ORDER BY i.IncomeDate DESC`
    ),
    p.request().input("uid", sql.BigInt, uid).input("month", sql.TinyInt, month).input("year", sql.SmallInt, year).query(
      `SELECT b.BudgetID id,c.CategoryName category,b.BudgetAmount [limit],
              COALESCE((SELECT SUM(e.Amount) FROM dbo.Expenses e WHERE e.UserID=b.UserID AND e.CategoryID=b.CategoryID AND YEAR(e.ExpenseDate)=b.BudgetYear AND MONTH(e.ExpenseDate)=b.BudgetMonth),0) spent
       FROM dbo.Budgets b JOIN dbo.Categories c ON c.CategoryID=b.CategoryID
       WHERE b.UserID=@uid AND b.BudgetMonth=@month AND b.BudgetYear=@year`
    ),
    p.request().input("uid", sql.BigInt, uid).query(
      `SELECT g.GoalID id,g.Title name,g.TargetAmount target,
              COALESCE((SELECT SUM(gc.Amount) FROM dbo.GoalContributions gc WHERE gc.GoalID=g.GoalID AND gc.UserID=g.UserID),0) saved,
              g.Deadline deadline, g.GoalStatus status
       FROM dbo.Goals g WHERE g.UserID=@uid AND g.GoalStatus<>'PAUSED' ORDER BY g.Deadline`
    ),
    p.request().input("uid", sql.BigInt, uid).query(
      "SELECT CategoryID id,CategoryName name,CategoryType type FROM dbo.Categories WHERE IsActive=1 AND (UserID=@uid OR UserID IS NULL)"
    ),
    p.request().input("uid", sql.BigInt, uid).query(
      "SELECT TOP 30 NotificationID id,Title title,Message text,NotificationType type,IsRead isRead,CreatedAt createdAt FROM dbo.Notifications WHERE UserID=@uid ORDER BY CreatedAt DESC"
    ),
    p.request().input("uid", sql.BigInt, uid).query(
      "SELECT FullName name,Email email,CurrencyCode currency,Theme theme,LanguageCode language,NotificationsEnabled notificationsEnabled FROM dbo.Users WHERE UserID=@uid"
    ),
  ]);
  return {
    expenses: expenses.recordset,
    income: income.recordset,
    budgets: budgets.recordset,
    goals: goals.recordset,
    categories: cats.recordset,
    notifications: notifications.recordset,
    profile: profile.recordset[0] || null,
    period: { month, year },
  };
}

module.exports = {
  categories,
  listRecords,
  getRecord,
  saveRecord,
  deleteRecord,
  listBudgets,
  saveBudget,
  deleteBudget,
  snapshot,
};
