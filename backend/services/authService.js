const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { sql } = require("../utils/helpers");
const { connectDB } = require("../config/db");

const issueToken = (id) =>
  jwt.sign({ sub: String(id) }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "7d" });

function mapUser(u) {
  return { id: u.UserID ?? u.id, name: u.FullName ?? u.name, email: u.Email ?? u.email };
}

async function register({ fullName, email, password }) {
  if (!fullName?.trim() || fullName.trim().length > 100 || !email?.trim() || email.trim().length > 254 || !/^.+@.+\..+$/.test(email) || !password || password.length < 8 || password.length > 128) {
    const e = new Error("Enter a valid name, email, and password between 8 and 128 characters.");
    e.status = 400;
    throw e;
  }
  const p = await connectDB();
  const hash = await bcrypt.hash(password, 12);
  try {
    const r = await p
      .request()
      .input("name", sql.NVarChar(100), fullName.trim())
      .input("email", sql.NVarChar(254), email.trim().toLowerCase())
      .input("hash", sql.NVarChar(255), hash)
      .query(
        "INSERT dbo.Users(FullName,Email,PasswordHash) OUTPUT INSERTED.UserID,INSERTED.FullName,INSERTED.Email VALUES(@name,@email,@hash)"
      );
    const u = r.recordset[0];
    return { token: issueToken(u.UserID), user: mapUser(u) };
  } catch (err) {
    if (err.number === 2601 || err.number === 2627) {
      const e = new Error("An account with this email already exists.");
      e.status = 409;
      throw e;
    }
    throw err;
  }
}

async function login({ email, password }) {
  if (!email || !password || email.length > 254 || password.length > 128) {
    const e = new Error("Valid email and password are required.");
    e.status = 400;
    throw e;
  }
  const p = await connectDB();
  const r = await p
    .request()
    .input("email", sql.NVarChar(254), email.trim().toLowerCase())
    .query("SELECT UserID,FullName,Email,PasswordHash FROM dbo.Users WHERE NormalizedEmail=@email AND IsActive=1");
  const u = r.recordset[0];
  if (!u || !(await bcrypt.compare(password, u.PasswordHash))) {
    const e = new Error("Invalid email or password.");
    e.status = 401;
    throw e;
  }
  return { token: issueToken(u.UserID), user: mapUser(u) };
}

async function me(uid) {
  const p = await connectDB();
  const r = await p
    .request()
    .input("uid", sql.BigInt, uid)
    .query(
      `SELECT UserID id, FullName name, Email email, CurrencyCode currency, Theme theme,
              LanguageCode language, NotificationsEnabled notificationsEnabled
       FROM dbo.Users WHERE UserID=@uid AND IsActive=1`
    );
  if (!r.recordset[0]) {
    const e = new Error("User not found.");
    e.status = 404;
    throw e;
  }
  return r.recordset[0];
}

async function forgotPassword(_email) {
  const e = new Error("Password reset is unavailable because no secure email delivery provider is configured.");
  e.status = 503;
  throw e;
}

async function resetPassword({ token, password }) {
  if (!token || !password || password.length < 8 || password.length > 128) {
    const e = new Error("A valid token and a password between 8 and 128 characters are required.");
    e.status = 400;
    throw e;
  }
  const tokenHash = crypto.createHash("sha256").update(String(token)).digest("hex");
  const p = await connectDB();
  const tx = new sql.Transaction(p);
  await tx.begin();
  try {
    const found = await new sql.Request(tx)
      .input("hash", sql.NVarChar(255), tokenHash)
      .query(
        `SELECT TOP 1 TokenID, UserID FROM dbo.PasswordResetTokens
         WHERE TokenHash=@hash AND UsedAt IS NULL AND ExpiresAt > SYSUTCDATETIME()`
      );
    if (!found.recordset[0]) {
      await tx.rollback();
      const e = new Error("Reset token is invalid or expired.");
      e.status = 400;
      throw e;
    }
    const hash = await bcrypt.hash(password, 12);
    await new sql.Request(tx)
      .input("uid", sql.BigInt, found.recordset[0].UserID)
      .input("hash", sql.NVarChar(255), hash)
      .query("UPDATE dbo.Users SET PasswordHash=@hash, UpdatedAt=SYSUTCDATETIME() WHERE UserID=@uid");
    await new sql.Request(tx)
      .input("id", sql.BigInt, found.recordset[0].TokenID)
      .query("UPDATE dbo.PasswordResetTokens SET UsedAt=SYSUTCDATETIME() WHERE TokenID=@id");
    await tx.commit();
    return { message: "Password updated. You can sign in with the new password." };
  } catch (err) {
    try { await tx.rollback(); } catch { /* already rolled back */ }
    throw err;
  }
}

module.exports = { register, login, me, forgotPassword, resetPassword, issueToken };
