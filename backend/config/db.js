const sql = require('mssql/msnodesqlv8');

let pool;

async function connectDB() {
  pool ??= await new sql.ConnectionPool({
    connectionString: process.env.DB_CONNECTION_STRING,
  }).connect();
  return pool;
}

module.exports = { sql, connectDB };