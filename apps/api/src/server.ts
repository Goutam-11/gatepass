import { createApp } from "./app.js";

/**
 * Node adapter: local `node --run` usage, integration-test hosting, and the
 * fallback if the Worker deployment is ever abandoned. Keeps D1 reversible.
 */
const app = createApp({
  databaseUrl: process.env.DATABASE_URL ?? "",
  jwtSecret: process.env.JWT_SECRET ?? "",
});
const port = Number(process.env.PORT ?? 8787);

app.listen(port, () => {
  console.log(`gatepass api listening on http://localhost:${port}`);
});
