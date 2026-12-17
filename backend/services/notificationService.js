const notes = require("../repositories/notificationRepository");

function missing() {
  const e = new Error("Notification not found.");
  e.status = 404;
  throw e;
}

async function list(uid) {
  const rows = (await notes.list(uid)).recordset;
  return { items: rows, unread: rows.filter((n) => !n.isRead).length };
}

async function markRead(uid, id) {
  const r = await notes.markRead(uid, id);
  if (!r.rowsAffected[0]) missing();
}

async function markAll(uid) {
  await notes.markAll(uid);
}

async function remove(uid, id) {
  const r = await notes.remove(uid, id);
  if (!r.rowsAffected[0]) missing();
}

module.exports = { list, markRead, markAll, remove };
