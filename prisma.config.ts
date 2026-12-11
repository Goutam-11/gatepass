import { defineConfig } from "prisma/config";

// Node 24 can load .env without a dependency.
try {
  process.loadEnvFile(new URL("./apps/api/.env", import.meta.url).pathname);
} catch {
  // No .env yet (CI, or credentials supplied through the environment).
}

export default defineConfig({
  schema: "apps/api/prisma/schema.prisma",
  datasource: {
    // Migrations need a single direct connection; PgBouncer in transaction mode
    // holds Prisma's advisory lock and fails with P1002 if you migrate pooled.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
});
