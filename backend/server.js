const express = require('express');
const cors = require('cors');
const { connectDB } = require('./config/db');

const app = express();
app.use(cors({ origin: 'http://localhost:4200' }), express.json());

app.get('/api/health', async (req, res) => {
  try {
    const pool = await connectDB();
    const result = await pool.request().query('SELECT DB_NAME() AS [database]');
    res.json({ ok: true, ...result.recordset[0] });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ ok: false });
  }
});

const port = process.env.PORT || 5000;

connectDB()
  .then(() => app.listen(port, () => console.log(`API on :${port}`)))
  .catch((err) => { console.error(err.message); process.exit(1); });
