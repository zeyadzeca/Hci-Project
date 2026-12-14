const { connectDB } = require("../config/db");
const { sql, requiredText, validAmount, dateOnly, findCategory, badRequest } = require("../utils/helpers");

function parseId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) badRequest("Invalid schedule id.");
  return id;
}

function parseUpdate(body = {}) {
  return {
    name: requiredText(body.name, "Name", 150),
    category: requiredText(body.category, "Category", 80),
    amount: validAmount(body.amount),
    endDate: body.endDate ? dateOnly(body.endDate) : null,
  };
}

async function update(uid, id, body) {
  const scheduleId = parseId(id);
  const data = parseUpdate(body);
  const p = await connectDB();

  const current = await p
    .request()
    .input("id", sql.BigInt, scheduleId)
    .input("uid", sql.BigInt, uid)
    .query(
      `SELECT CONVERT(char(10), StartDate, 23) startDate FROM dbo.RecurringExpenses
       WHERE RecurringExpenseID=@id AND UserID=@uid`
    );
  if (!current.recordset[0]) {
    const e = new Error("Recurring schedule not found.");
    e.status = 404;
    throw e;
  }
  if (data.endDate && data.endDate < current.recordset[0].startDate) {
    badRequest("The end date must not be before the start date.");
  }

  const categoryId = await findCategory(p, uid, data.category, "EXPENSE");
  await p
    .request()
    .input("id", sql.BigInt, scheduleId)
    .input("uid", sql.BigInt, uid)
    .input("cat", sql.BigInt, categoryId)
    .input("title", sql.NVarChar(150), data.name)
    .input("amount", sql.Decimal(19, 2), data.amount)
    .input("end", sql.Date, data.endDate)
    .query(
      `UPDATE dbo.RecurringExpenses
       SET CategoryID=@cat, Title=@title, Amount=@amount, EndDate=@end, UpdatedAt=SYSUTCDATETIME()
       WHERE RecurringExpenseID=@id AND UserID=@uid`
    );
  return { id: scheduleId, ...data };
}

module.exports = { update, parseUpdate, parseId };