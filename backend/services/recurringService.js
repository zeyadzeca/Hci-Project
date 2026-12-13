const { connectDB } = require("../config/db");
const { sql, addInterval, dateOnly } = require("../utils/helpers");

async function processDue() {
  const p = await connectDB();
  let run;
  try {
    run = await p
      .request()
      .query("INSERT dbo.RecurringJobRuns(JobName,Status) OUTPUT INSERTED.RunID id VALUES('recurring-transactions','RUNNING')");
  } catch (err) {
    if (String(err.message || "").includes("Invalid object name")) {
      console.warn("RecurringJobRuns table missing. Apply database/migrations/001_password_reset_and_job_runs.sql");
      return 0;
    }
    throw err;
  }
  const runId = run.recordset[0].id;
  let generated = 0;
  try {
    generated += await processTable(p, {
      schedule: "dbo.RecurringExpenses",
      idCol: "RecurringExpenseID",
      txTable: "dbo.Expenses",
      txDate: "ExpenseDate",
      txFk: "RecurringExpenseID",
    });
    generated += await processTable(p, {
      schedule: "dbo.RecurringIncome",
      idCol: "RecurringIncomeID",
      txTable: "dbo.Income",
      txDate: "IncomeDate",
      txFk: "RecurringIncomeID",
    });
    await p
      .request()
      .input("id", sql.BigInt, runId)
      .input("count", sql.Int, generated)
      .query("UPDATE dbo.RecurringJobRuns SET Status='SUCCESS', FinishedAt=SYSUTCDATETIME(), GeneratedCount=@count WHERE RunID=@id");
    return generated;
  } catch (err) {
    await p
      .request()
      .input("id", sql.BigInt, runId)
      .input("msg", sql.NVarChar(1000), String(err.message || err).slice(0, 1000))
      .query("UPDATE dbo.RecurringJobRuns SET Status='FAILED', FinishedAt=SYSUTCDATETIME(), ErrorMessage=@msg WHERE RunID=@id");
    throw err;
  }
}

async function processTable(p, cfg) {
  const due = await p.request().query(
    `SELECT ${cfg.idCol} id, UserID, CategoryID, Title, Amount, Frequency, IntervalValue, EndDate, NextOccurrence
     FROM ${cfg.schedule} WHERE IsActive=1 AND NextOccurrence <= CAST(SYSUTCDATETIME() AS date)`
  );
  let generated = 0;
  for (const row of due.recordset) {
    let next = dateOnly(row.NextOccurrence);
    const end = row.EndDate ? dateOnly(row.EndDate) : null;
    const today = new Date().toISOString().slice(0, 10);
    let guard = 0;
    while (next <= today && guard < 400) {
      if (end && next > end) break;
      const tx = new sql.Transaction(p);
      await tx.begin();
      try {
        const exists = await new sql.Request(tx)
          .input("rid", sql.BigInt, row.id)
          .input("d", sql.Date, next)
          .query(`SELECT 1 x FROM ${cfg.txTable} WHERE ${cfg.txFk}=@rid AND ${cfg.txDate}=@d`);
        if (!exists.recordset[0]) {
          await new sql.Request(tx)
            .input("uid", sql.BigInt, row.UserID)
            .input("cat", sql.BigInt, row.CategoryID)
            .input("rid", sql.BigInt, row.id)
            .input("title", sql.NVarChar(150), row.Title)
            .input("amount", sql.Decimal(19, 2), row.Amount)
            .input("d", sql.Date, next)
            .query(
              `INSERT ${cfg.txTable}(UserID,CategoryID,${cfg.txFk},Title,Amount,${cfg.txDate})
               VALUES(@uid,@cat,@rid,@title,@amount,@d)`
            );
          generated += 1;
        }
        const advanced = addInterval(next, row.Frequency, row.IntervalValue);
        await new sql.Request(tx)
          .input("id", sql.BigInt, row.id)
          .input("next", sql.Date, advanced)
          .input("active", sql.Bit, end && advanced > end ? 0 : 1)
          .query(`UPDATE ${cfg.schedule} SET NextOccurrence=@next, IsActive=@active, UpdatedAt=SYSUTCDATETIME() WHERE ${cfg.idCol}=@id`);
        await tx.commit();
        next = advanced;
      } catch (err) {
        try { await tx.rollback(); } catch { /* ignore */ }
        if (err.number === 2627 || err.number === 2601) {
          next = addInterval(next, row.Frequency, row.IntervalValue);
        } else {
          throw err;
        }
      }
      guard += 1;
    }
  }
  return generated;
}

function start(intervalMs = 60 * 1000) {
  const tick = async () => {
    try {
      await processDue();
    } catch (err) {
      console.error("Recurring job failed:", err.message);
    }
  };
  tick();
  return setInterval(tick, intervalMs);
}

function scheduleConfig(kind) {
  if (kind === "expenses") return { table: "dbo.RecurringExpenses", id: "RecurringExpenseID" };
  if (kind === "income") return { table: "dbo.RecurringIncome", id: "RecurringIncomeID" };
  const e = new Error("Recurring schedule not found.");
  e.status = 404;
  throw e;
}

async function list(uid) {
  const p = await connectDB();
  const r = await p.request().input("uid", sql.BigInt, uid).query(
    `SELECT s.RecurringExpenseID id, 'expenses' kind, s.Title name, c.CategoryName category,
            s.Amount amount, s.Frequency frequency, s.IntervalValue interval,
            s.StartDate startDate, s.EndDate endDate, s.NextOccurrence nextOccurrence, s.IsActive active
     FROM dbo.RecurringExpenses s JOIN dbo.Categories c ON c.CategoryID=s.CategoryID WHERE s.UserID=@uid
     UNION ALL
     SELECT s.RecurringIncomeID, 'income', s.Title, c.CategoryName,
            s.Amount, s.Frequency, s.IntervalValue, s.StartDate, s.EndDate, s.NextOccurrence, s.IsActive
     FROM dbo.RecurringIncome s JOIN dbo.Categories c ON c.CategoryID=s.CategoryID WHERE s.UserID=@uid
     ORDER BY nextOccurrence, name`
  );
  return r.recordset;
}

async function setActive(uid, kind, id, active) {
  if (typeof active !== "boolean") {
    const e = new Error("Active must be a boolean.");
    e.status = 400;
    throw e;
  }
  const cfg = scheduleConfig(kind);
  const p = await connectDB();
  const r = await p.request()
    .input("uid", sql.BigInt, uid)
    .input("id", sql.BigInt, id)
    .input("active", sql.Bit, active)
    .query(`UPDATE ${cfg.table} SET IsActive=@active, UpdatedAt=SYSUTCDATETIME() WHERE ${cfg.id}=@id AND UserID=@uid`);
  if (!r.rowsAffected[0]) {
    const e = new Error("Recurring schedule not found.");
    e.status = 404;
    throw e;
  }
  return { id: Number(id), active };
}

async function remove(uid, kind, id) {
  const cfg = scheduleConfig(kind);
  const p = await connectDB();
  const r = await p.request()
    .input("uid", sql.BigInt, uid)
    .input("id", sql.BigInt, id)
    .query(`UPDATE ${cfg.table} SET IsActive=0, UpdatedAt=SYSUTCDATETIME() WHERE ${cfg.id}=@id AND UserID=@uid`);
  if (!r.rowsAffected[0]) {
    const e = new Error("Recurring schedule not found.");
    e.status = 404;
    throw e;
  }
}

module.exports = { processDue, start, list, setActive, remove };
