const { connectDB } = require("../config/db");
const { sql } = require("../utils/helpers");

async function list(uid) {
  const p = await connectDB();
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .query(
      `SELECT NotificationID id, Title title, Message text, NotificationType type, IsRead isRead, CreatedAt createdAt
       FROM dbo.Notifications WHERE UserID=@uid ORDER BY CreatedAt DESC`
    );
  const unread = r.recordset.filter((n) => !n.isRead).length;
  return { items: r.recordset, unread };
}

async function markRead(uid, id) {
  const p = await connectDB();
  const r = await p
    .request()
    .input("id", sql.BigInt, id)
    .input("uid", sql.BigInt, uid)
    .query("UPDATE dbo.Notifications SET IsRead=1 WHERE NotificationID=@id AND UserID=@uid");
  if (!r.rowsAffected[0]) {
    const e = new Error("Notification not found.");
    e.status = 404;
    throw e;
  }
}

async function markAll(uid) {
  const p = await connectDB();
  await p.request().input("uid", sql.BigInt, uid).query("UPDATE dbo.Notifications SET IsRead=1 WHERE UserID=@uid AND IsRead=0");
}

async function remove(uid, id) {
  const p = await connectDB();
  const r = await p
    .request()
    .input("id", sql.BigInt, id)
    .input("uid", sql.BigInt, uid)
    .query("DELETE dbo.Notifications WHERE NotificationID=@id AND UserID=@uid");
  if (!r.rowsAffected[0]) {
    const e = new Error("Notification not found.");
    e.status = 404;
    throw e;
  }
}

module.exports = { list, markRead, markAll, remove };
