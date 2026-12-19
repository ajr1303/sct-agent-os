// Runs INSIDE the team board's container, for the drill only: makes the one test account the
// instance admin so it may create the test company. Same connection method as
// scripts/lib/paperclip-board-key.mjs.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
let port = 54329;
try {
  const cfg = JSON.parse(readFileSync(process.env.PAPERCLIP_CONFIG || "/paperclip/instances/default/config.json", "utf8"));
  port = cfg?.database?.embeddedPostgresPort ?? port;
} catch {}
const url = process.env.DATABASE_URL || `postgres://paperclip:paperclip@127.0.0.1:${port}/paperclip`;
const require = createRequire(process.env.PC_DB_PKG || "/app/packages/db/package.json");
const mod = require("postgres");
const postgres = typeof mod === "function" ? mod : mod.default;
const sql = postgres(url, { max: 1, onnotice() {} });
try {
  const users = await sql`select id, email from "user" order by created_at`;
  if (!users.length) { console.error("no account"); process.exit(3); }
  const have = await sql`select 1 from instance_user_roles where user_id = ${users[0].id} and role = 'instance_admin'`;
  if (!have.length) await sql`insert into instance_user_roles (user_id, role) values (${users[0].id}, 'instance_admin')`;
  console.log("admin: " + users[0].email + " (accounts: " + users.length + ")");
} finally { await sql.end({ timeout: 2 }); }
