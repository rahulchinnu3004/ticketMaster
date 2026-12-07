import { pool } from "./test-db.js";

async function testPool() {
  console.log("DB configuration:", {
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  database: process.env.TEST_DB_NAME,
});
  try {
    const result = await pool.query("SELECT current_database(), NOW()");
    
    console.log(result.rows[0]);
  } catch (error) {
    console.error("Test database connection failed:", error);
  } finally {
    await pool.end();
  }
}

testPool();