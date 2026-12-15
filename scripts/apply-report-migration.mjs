#!/usr/bin/env node
// Adds the bug-report table to the production MySQL database. Additive only: no drops, no data edits.
// The connection string comes from the environment and is never printed.
import mysql from "mysql2/promise";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is required.");
  process.exit(1);
}

const statements = [
  `CREATE TABLE IF NOT EXISTS bug_reports (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userId INT NULL,
    email VARCHAR(320) NULL,
    kind ENUM('bug', 'suggestion') NOT NULL DEFAULT 'bug',
    message TEXT NOT NULL,
    screen VARCHAR(120) NULL,
    appVersion VARCHAR(40) NULL,
    appBuild VARCHAR(40) NULL,
    platform VARCHAR(24) NULL,
    deviceModel VARCHAR(120) NULL,
    status ENUM('new', 'in_review', 'fixed', 'closed') NOT NULL DEFAULT 'new',
    adminNote VARCHAR(500) NULL,
    reviewedAt TIMESTAMP NULL,
    createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX bug_reports_status_idx (status, createdAt),
    INDEX bug_reports_email_idx (email, createdAt)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];

const connection = await mysql.createConnection(url);
try {
  for (const statement of statements) {
    await connection.query(statement);
    console.log("applied:", statement.split("\n")[0].trim());
  }
  const [columns] = await connection.query("SHOW COLUMNS FROM bug_reports");
  console.log("bug_reports columns:", columns.map((row) => row.Field).join(", "));
  const [count] = await connection.query("SELECT COUNT(*) AS total FROM bug_reports");
  console.log("rows:", count[0].total);
} finally {
  await connection.end();
}
