const { connectDB } = require("../config/db");
const notifications = require("../repositories/notificationRepository");

async function notify(userId, title, message, type, entityType = null, entityId = null) {
  await notifications.insert(await connectDB(), userId, title, message, type, entityType, entityId);
}

module.exports = { notify };
