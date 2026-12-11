import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

/**
 * Connectivity check for the Neon branch behind apps/api/.env.
 *
 * Errors are redacted on purpose: Neon's driver embeds the full connection
 * string (including the password) in some failure messages, and this script's
 * output ends up in terminal scrollback and CI logs.
 */

const raw = readFileSync(new URL("../apps/api/.env", import.meta.url), "utf8");

function readEnv(key) {
  const line = raw.split("\n").find((l) => l.startsWith(`${key}=`));
  if (!line) throw new Error(`${key} is missing from apps/api/.env`);
  return line
    .slice(key.length + 1)
    .trim()
    .replace(/^['"]|['"]$/g, "");
}

function redact(text) {
  return String(text).replace(/postgres(ql)?:\/\/[^\s'")]+/g, "postgresql://<redacted>");
}

const sql = neon(readEnv("DATABASE_URL"));

try {
  const [info] = await sql`
    SELECT current_database() AS db, current_user AS usr, current_setting('server_version') AS version
  `;
  const [{ tables }] = await sql`
    SELECT count(*)::int AS tables FROM information_schema.tables WHERE table_schema = 'public'
  `;
  console.log(`ok  db=${info.db}  user=${info.usr}  pg=${info.version}  public_tables=${tables}`);
} catch (error) {
  console.error(`failed: ${redact(error?.message ?? error)}`);
  process.exitCode = 1;
}
