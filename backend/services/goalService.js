const { connectDB } = require("../config/db");
const { sql, validAmount, dateOnly, requiredText, optionalText, badRequest } = require("../utils/helpers");
const { notify } = require("./notify");

async function list(uid) {
  const p = await connectDB();
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .query(
      `SELECT g.GoalID id, g.Title name, g.Description description, g.TargetAmount target,
              COALESCE((SELECT SUM(gc.Amount) FROM dbo.GoalContributions gc WHERE gc.GoalID=g.GoalID AND gc.UserID=g.UserID),0) saved,
              g.Deadline deadline, g.GoalStatus status
       FROM dbo.Goals g WHERE g.UserID=@uid ORDER BY CASE g.GoalStatus WHEN 'ACTIVE' THEN 0 WHEN 'PAUSED' THEN 1 ELSE 2 END, g.Deadline`
    );
  return r.recordset.map((g) => ({
    ...g,
    progress: Number(g.target) ? Math.min(100, (Number(g.saved) / Number(g.target)) * 100) : 0,
  }));
}

async function get(uid, id) {
  const all = await list(uid);
  const g = all.find((x) => Number(x.id) === Number(id));
  if (!g) {
    const e = new Error("Goal not found.");
    e.status = 404;
    throw e;
  }
  return g;
}

async function save(uid, body = {}, id) {
  const p = await connectDB();
  const title = requiredText(body.name, "Goal name", 120);
  const target = validAmount(body.target);
  const deadline = body.deadline ? dateOnly(body.deadline) : null;
  const description = optionalText(body.description, "Description", 1000);
  const status = ["ACTIVE", "COMPLETED", "PAUSED"].includes(body.status) ? body.status : "ACTIVE";
  if (id) {
    const existing = await get(uid, id);
    if (target < Number(existing.saved)) badRequest("Target cannot be lower than the amount already saved.");
    const r = await p
      .request()
      .input("id", sql.BigInt, id)
      .input("uid", sql.BigInt, uid)
      .input("title", sql.NVarChar(120), title)
      .input("target", sql.Decimal(19, 2), target)
      .input("deadline", sql.Date, deadline)
      .input("desc", sql.NVarChar(1000), description)
      .input("status", sql.VarChar(12), status)
      .query(
        `UPDATE dbo.Goals SET Title=@title,TargetAmount=@target,Deadline=@deadline,Description=@desc,GoalStatus=@status,UpdatedAt=SYSUTCDATETIME()
         WHERE GoalID=@id AND UserID=@uid`
      );
    if (!r.rowsAffected[0]) {
      const e = new Error("Goal not found.");
      e.status = 404;
      throw e;
    }
    return { id: Number(id) };
  }
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .input("title", sql.NVarChar(120), title)
    .input("target", sql.Decimal(19, 2), target)
    .input("deadline", sql.Date, deadline)
    .input("desc", sql.NVarChar(1000), description)
    .query(
      "INSERT dbo.Goals(UserID,Title,TargetAmount,Deadline,Description) OUTPUT INSERTED.GoalID id VALUES(@uid,@title,@target,@deadline,@desc)"
    );
  return { id: r.recordset[0].id };
}

async function remove(uid, id) {
  const p = await connectDB();
  const tx = new sql.Transaction(p);
  await tx.begin();
  try {
    await new sql.Request(tx)
      .input("id", sql.BigInt, id)
      .input("uid", sql.BigInt, uid)
      .query("DELETE dbo.GoalContributions WHERE GoalID=@id AND UserID=@uid");
    const r = await new sql.Request(tx)
      .input("id", sql.BigInt, id)
      .input("uid", sql.BigInt, uid)
      .query("DELETE dbo.Goals WHERE GoalID=@id AND UserID=@uid");
    if (!r.rowsAffected[0]) {
      await tx.rollback();
      const e = new Error("Goal not found.");
      e.status = 404;
      throw e;
    }
    await tx.commit();
  } catch (err) {
    try { await tx.rollback(); } catch { /* ignore */ }
    throw err;
  }
}

async function contribute(uid, id, body) {
  const p = await connectDB();
  const tx = new sql.Transaction(p);
  await tx.begin();
  try {
    const g = await new sql.Request(tx)
      .input("id", sql.BigInt, id)
      .input("uid", sql.BigInt, uid)
      .query(
        `SELECT GoalID, Title, TargetAmount,
                COALESCE((SELECT SUM(Amount) FROM dbo.GoalContributions WHERE GoalID=@id AND UserID=@uid),0) saved
         FROM dbo.Goals WITH (UPDLOCK,HOLDLOCK) WHERE GoalID=@id AND UserID=@uid AND GoalStatus='ACTIVE'`
      );
    if (!g.recordset[0]) {
      await tx.rollback();
      const e = new Error("Active goal not found.");
      e.status = 404;
      throw e;
    }
    const amount = validAmount(body.amount);
    const saved = Number(g.recordset[0].saved);
    const target = Number(g.recordset[0].TargetAmount);
    if (saved + amount > target) {
      await tx.rollback();
      const e = new Error("Contribution exceeds the remaining goal amount.");
      e.status = 400;
      throw e;
    }
    await new sql.Request(tx)
      .input("id", sql.BigInt, id)
      .input("uid", sql.BigInt, uid)
      .input("amount", sql.Decimal(19, 2), amount)
      .input("date", sql.Date, dateOnly(body.date))
      .input("notes", sql.NVarChar(500), optionalText(body.note, "Note", 500))
      .query("INSERT dbo.GoalContributions(GoalID,UserID,Amount,ContributionDate,Notes) VALUES(@id,@uid,@amount,@date,@notes)");
    if (saved + amount >= target) {
      await new sql.Request(tx)
        .input("id", sql.BigInt, id)
        .input("uid", sql.BigInt, uid)
        .query("UPDATE dbo.Goals SET GoalStatus='COMPLETED', UpdatedAt=SYSUTCDATETIME() WHERE GoalID=@id AND UserID=@uid");
    }
    await tx.commit();
    if (saved + amount >= target) {
      await notify(p, uid, "Goal achieved", `${g.recordset[0].Title} is fully funded.`, "GOAL_ACHIEVED", "GOAL", Number(id));
    }
    return { message: "Contribution saved." };
  } catch (err) {
    try { await tx.rollback(); } catch { /* ignore */ }
    throw err;
  }
}

async function contributions(uid, id) {
  const p = await connectDB();
  const owner = await p
    .request()
    .input("id", sql.BigInt, id)
    .input("uid", sql.BigInt, uid)
    .query("SELECT GoalID FROM dbo.Goals WHERE GoalID=@id AND UserID=@uid");
  if (!owner.recordset[0]) {
    const e = new Error("Goal not found.");
    e.status = 404;
    throw e;
  }
  const r = await p
    .request()
    .input("id", sql.BigInt, id)
    .input("uid", sql.BigInt, uid)
    .query(
      `SELECT ContributionID id, Amount amount, ContributionDate date, Notes note, CreatedAt createdAt
       FROM dbo.GoalContributions WHERE GoalID=@id AND UserID=@uid ORDER BY ContributionDate DESC, ContributionID DESC`
    );
  return r.recordset;
}

module.exports = { list, get, save, remove, contribute, contributions };
