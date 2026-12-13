const bcrypt = require("bcrypt");
const { connectDB } = require("../config/db");
const { sql, badRequest } = require("../utils/helpers");

async function profile(uid) {
  const p = await connectDB();
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .query(
      `SELECT FullName name, Email email, CurrencyCode currency, Theme theme, LanguageCode language, NotificationsEnabled notificationsEnabled
       FROM dbo.Users WHERE UserID=@uid AND IsActive=1`
    );
  if (!r.recordset[0]) {
    const e = new Error("User not found.");
    e.status = 404;
    throw e;
  }
  return r.recordset[0];
}

async function updateProfile(uid, body) {
  const p = await connectDB();
  const name = body.fullName?.trim() || body.name?.trim();
  const email = body.email?.trim().toLowerCase();
  if ((body.fullName !== undefined || body.name !== undefined) && (!name || name.length > 100)) badRequest("Enter a name of up to 100 characters.");
  if (body.email !== undefined && (!email || email.length > 254 || !/^.+@.+\..+$/.test(email))) badRequest("Enter a valid email address.");
  try {
    await p
      .request()
      .input("uid", sql.BigInt, uid)
      .input("name", sql.NVarChar(100), name || null)
      .input("email", sql.NVarChar(254), email || null)
      .query(
        `UPDATE dbo.Users
         SET FullName=COALESCE(@name,FullName),
             Email=COALESCE(@email,Email),
             UpdatedAt=SYSUTCDATETIME()
         WHERE UserID=@uid`
      );
  } catch (err) {
    if (err.number === 2627 || err.number === 2601) {
      const e = new Error("An account with this email already exists.");
      e.status = 409;
      throw e;
    }
    throw err;
  }
  return { message: "Profile updated." };
}

async function updatePreferences(uid, body) {
  if (body.currency !== undefined && body.currency !== "EGP") badRequest("Only EGP is currently supported.");
  if (body.theme !== undefined && !["light", "dark", "system"].includes(body.theme)) badRequest("Invalid theme.");
  if (body.language !== undefined && !["en", "ar"].includes(body.language)) badRequest("Invalid language.");
  if (body.notificationsEnabled !== undefined && typeof body.notificationsEnabled !== "boolean") badRequest("NotificationsEnabled must be a boolean.");
  const p = await connectDB();
  await p
    .request()
    .input("uid", sql.BigInt, uid)
    .input("currency", sql.Char(3), body.currency || "EGP")
    .input("theme", sql.VarChar(20), body.theme || "light")
    .input("language", sql.VarChar(10), body.language || "en")
    .input("notifications", sql.Bit, body.notificationsEnabled === false ? 0 : 1)
    .query(
      `UPDATE dbo.Users
       SET CurrencyCode=@currency, Theme=@theme, LanguageCode=@language, NotificationsEnabled=@notifications, UpdatedAt=SYSUTCDATETIME()
       WHERE UserID=@uid`
    );
  return { message: "Preferences updated." };
}

async function updatePassword(uid, body) {
  if (!body.currentPassword || body.currentPassword.length > 128 || !body.newPassword || body.newPassword.length < 8 || body.newPassword.length > 128) {
    const e = new Error("Current password and a new password between 8 and 128 characters are required.");
    e.status = 400;
    throw e;
  }
  const p = await connectDB();
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .query("SELECT PasswordHash FROM dbo.Users WHERE UserID=@uid");
  if (!r.recordset[0] || !(await bcrypt.compare(body.currentPassword, r.recordset[0].PasswordHash))) {
    const e = new Error("Current password is incorrect.");
    e.status = 400;
    throw e;
  }
  const hash = await bcrypt.hash(body.newPassword, 12);
  await p
    .request()
    .input("uid", sql.BigInt, uid)
    .input("hash", sql.NVarChar(255), hash)
    .query("UPDATE dbo.Users SET PasswordHash=@hash, UpdatedAt=SYSUTCDATETIME() WHERE UserID=@uid");
  return { message: "Password updated." };
}

module.exports = { profile, updateProfile, updatePreferences, updatePassword };
