#!/usr/bin/env node
/**
 * Gatepass D19 seed — the demo catalogue: one admin, one organizer, nine future
 * events across four cities (D33). Run from the repo root with
 * `node scripts/seed.mjs`.
 *
 * TWO MODES
 *   `npm run seed`        upserts the two users and the nine events (safe to run
 *                         any number of times; it deletes nothing).
 *   `npm run seed:reset`  first deletes EVERY booking and EVERY event on the
 *                         target database, then seeds. This is the deliberate
 *                         way to replace an accumulated ad-hoc catalogue — the
 *                         API cannot do it, because D31 refuses to delete an
 *                         event that has ever been booked. Destructive and
 *                         irreversible, which is why it is a separate script.
 *
 * IDEMPOTENT BY CONSTRUCTION
 *   - Users are upserted on `users.email` (UNIQUE). A rerun refreshes the
 *     password hash and the role, so a row that already existed with another
 *     role is repaired instead of duplicated.
 *   - Events are upserted on `events.code` (UNIQUE). Each run recomputes the
 *     NEXT occurrence of the event's month/day at its Asia/Kolkata time and
 *     stores it as UTC timestamptz(3), so the catalogue stays in the future
 *     across reruns and the API keeps accepting bookings.
 *
 * THE NO-SEAT-REWRITE RULE
 *   `ON CONFLICT (code) DO UPDATE` refreshes metadata only — name, venue,
 *   city, category, starts_at, price, currency, image, organizer, updated_at. It
 *   NEVER touches `seats_total` or `seats_available`. Seat inventory is owned
 *   by bookings: a rerun must not resurrect seats on an event customers have
 *   already bought, and must not reopen the deliberately sold-out fixture.
 *   `updated_at` is supplied explicitly because Prisma's `@updatedAt` is a
 *   client-side default and raw SQL bypasses it.
 *
 * PASSWORD RECORD FORMAT (mirrors apps/api/src/lib/password.ts)
 *   pbkdf2$sha256$<iterations>$<base64 salt>$<base64 hash>
 *   PBKDF2-HMAC-SHA256, 100 000 iterations (the workerd ceiling), 16 random
 *   salt bytes, 32-byte key. `pbkdf2Sync` + `Buffer#toString("base64")` store
 *   the same bytes and encoding as the API's WebCrypto + btoa, so the live
 *   login endpoint verifies these hashes.
 *
 * Secrets: the database URL is never printed, and driver errors are redacted —
 * Neon's messages can embed the full connection string with the password.
 */

import { pbkdf2Sync, randomBytes } from "node:crypto";
import { neon } from "@neondatabase/serverless";

const RESET = process.argv.includes("--reset");
const DEFAULT_PASSWORD = "Gatepass#2027";
const ITERATIONS = 100_000;
const SALT_BYTES = 16;
const KEY_BYTES = 32;

/** Asia/Kolkata is a fixed UTC+05:30 with no DST, so the offset is safe. */
const IST_OFFSET_MS = 330 * 60 * 1000;

const API_BASE = process.env.SEED_API_BASE ?? "https://gatepass.goutamkumar-sharmq.workers.dev";
/**
 * The login check proves the stored hash record and the role against the live
 * API, but it is an optional proof: a reviewer seeding an empty database has no
 * deployment yet, and a second seed inside one minute is legitimately rate
 * limited. It warns instead of failing, because the database work is already
 * complete by then.
 */
const SKIP_LOGIN_CHECK = process.env.SEED_SKIP_LOGIN_CHECK === "1";
const CODE_PATTERN = /^[A-Z0-9-]{4,32}$/;

/**
 * Months/days are 1-based, times are the venue wall clock in Asia/Kolkata.
 * `seatsAvailable` is the INSERT-default only; reruns never rewrite seats.
 */
const SEED_EVENTS = [
  {
    code: "GP-NEON-NIGHTS",
    name: "Neon Nights: Synthwave Live",
    category: "concert",
    venue: "Jawahar Kala Kendra, Jaipur",
    city: "Jaipur",
    month: 2,
    day: 14,
    hour: 19,
    minute: 0,
    pricePaise: 149900,
    seatsTotal: 240,
    seatsAvailable: 240,
    imageUrl:
      "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1200&q=70",
  },
  {
    code: "GP-FOUNDERS-TABLE",
    name: "Founders Table 2027",
    category: "conference",
    venue: "Jaipur Convention Centre, Sitapura",
    city: "Jaipur",
    month: 3,
    day: 2,
    hour: 10,
    minute: 0,
    pricePaise: 499900,
    seatsTotal: 120,
    seatsAvailable: 0, // deliberately sold out: the UI's disabled state needs one
    imageUrl:
      "https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=70",
  },
  {
    code: "GP-RAJASTHAN-DERBY",
    name: "Rajasthan Derby",
    category: "sports",
    venue: "Sawai Mansingh Stadium, Jaipur",
    city: "Jaipur",
    month: 3,
    day: 14,
    hour: 16,
    minute: 0,
    pricePaise: 89900,
    seatsTotal: 500,
    seatsAvailable: 500,
    imageUrl:
      "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=1200&q=70",
  },
  {
    code: "GP-RANGOLI-KATHAK",
    name: "Rangoli: A Kathak Evening",
    category: "theatre",
    venue: "Albert Hall Museum, Jaipur",
    city: "Jaipur",
    month: 3,
    day: 27,
    hour: 19,
    minute: 30,
    pricePaise: 74900,
    seatsTotal: 180,
    seatsAvailable: 180,
    imageUrl:
      "https://images.unsplash.com/photo-1503095396549-807759245b35?auto=format&fit=crop&w=1200&q=70",
  },
  {
    code: "GP-PINK-CITY-LIT",
    name: "Pink City Lit Fest",
    category: "conference",
    venue: "Hotel Clarks Amer, Jaipur",
    city: "Jaipur",
    month: 4,
    day: 10,
    hour: 11,
    minute: 0,
    pricePaise: 249900,
    seatsTotal: 300,
    seatsAvailable: 300,
    imageUrl:
      "https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=1200&q=70",
  },
  {
    code: "GP-JAIPUR-FOOD-CARNIVAL",
    name: "Jaipur Food Carnival",
    category: "other",
    venue: "Narain Niwas Palace, Jaipur",
    city: "Jaipur",
    month: 4,
    day: 24,
    hour: 18,
    minute: 0,
    pricePaise: 59900,
    seatsTotal: 400,
    seatsAvailable: 400,
    imageUrl:
      "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1200&q=70",
  },
  // The other three cities exist so the hero's city rotation is real: every
  // city it types has inventory behind it (`GET /api/events?city=`). They sit
  // after the Jaipur season and each one states its city explicitly, because
  // the seed owns that fact — the venue heuristic is a fallback, not a source.
  {
    code: "GP-MONSOON-SESSIONS",
    name: "Monsoon Sessions: Live at the Dome",
    category: "concert",
    venue: "NSCI Dome, Mumbai",
    city: "Mumbai",
    month: 5,
    day: 9,
    hour: 19,
    minute: 0,
    pricePaise: 189900,
    seatsTotal: 450,
    seatsAvailable: 450,
    imageUrl:
      "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=70",
  },
  {
    code: "GP-GARDEN-CITY-DESIGN",
    name: "Garden City Design Week",
    category: "conference",
    venue: "Jayamahal Palace, Bengaluru",
    city: "Bengaluru",
    month: 6,
    day: 6,
    hour: 10,
    minute: 0,
    pricePaise: 349900,
    seatsTotal: 220,
    seatsAvailable: 220,
    imageUrl:
      "https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=1200&q=70",
  },
  {
    code: "GP-SIRI-FORT-SUMMER",
    name: "Siri Fort Summer Theatre",
    category: "theatre",
    venue: "Siri Fort Auditorium, New Delhi",
    city: "New Delhi",
    month: 7,
    day: 17,
    hour: 18,
    minute: 30,
    pricePaise: 84900,
    seatsTotal: 300,
    seatsAvailable: 300,
    imageUrl:
      "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1200&q=70",
  },
];

const SEED_USERS = [
  { email: "admin@gatepass.dev", role: "ADMIN", passwordEnv: "SEED_ADMIN_PASSWORD" },
  { email: "organizer@gatepass.dev", role: "ORGANIZER", passwordEnv: "SEED_ORGANIZER_PASSWORD" },
];

// ---------------------------------------------------------------------------
// Environment
// ---------------------------------------------------------------------------

/**
 * Reads apps/api/.env when present, then falls back to the ambient
 * DATABASE_URL. Never echoes the value.
 */
function loadDatabaseUrl() {
  try {
    process.loadEnvFile(new URL("../apps/api/.env", import.meta.url));
  } catch {
    // A missing/unreadable .env is fine when DATABASE_URL is exported; the
    // explicit check below produces the actionable error either way.
  }

  const url = process.env.DATABASE_URL;
  if (typeof url !== "string" || url.length === 0) {
    throw new Error("DATABASE_URL is not set (checked apps/api/.env and the environment)");
  }
  return url;
}

function redact(text) {
  // Drivers can embed `postgresql://user:password@host/db` in failure messages.
  return String(text).replace(/postgres(ql)?:\/\/[^\s'")]+/g, "postgresql://<redacted>");
}

// ---------------------------------------------------------------------------
// Hashing — byte-for-byte the stored record the API writes
// ---------------------------------------------------------------------------

function hashPassword(plain) {
  const salt = randomBytes(SALT_BYTES);
  const hash = pbkdf2Sync(Buffer.from(plain, "utf8"), salt, ITERATIONS, KEY_BYTES, "sha256");
  return `pbkdf2$sha256$${ITERATIONS}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

function resolvePassword(envName) {
  const value = process.env[envName] ?? DEFAULT_PASSWORD;
  if (value.length < 8) {
    throw new Error(`${envName} must be at least 8 characters`);
  }
  return value;
}

// ---------------------------------------------------------------------------
// Scheduling — next occurrence of a month/day at an IST wall-clock time, as UTC
// ---------------------------------------------------------------------------

/**
 * "NEXT occurrence" means strictly after now, which is what the booking
 * endpoints require (`starts_at > now`). The IST calendar year is read from
 * the shifted instant, so a late-December run rolls to the next year rather
 * than producing a start time in the past.
 */
function nextIstOccurrence({ month, day, hour, minute }, now = new Date()) {
  const yearInIst = new Date(now.getTime() + IST_OFFSET_MS).getUTCFullYear();

  for (let year = yearInIst; year <= yearInIst + 1; year += 1) {
    const utcMs = Date.UTC(year, month - 1, day, hour, minute) - IST_OFFSET_MS;
    if (utcMs > now.getTime()) {
      return new Date(utcMs);
    }
  }

  throw new Error(`could not compute a future start for month=${month} day=${day}`);
}

const istFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function formatIst(instant) {
  const parts = Object.fromEntries(
    istFormatter.formatToParts(instant).map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute} IST`;
}

// ---------------------------------------------------------------------------
// Database writes
// ---------------------------------------------------------------------------

async function upsertUser(sql, { email, role }, password) {
  const [user] = await sql.query(
    `INSERT INTO users (id, email, password_hash, role, created_at)
     VALUES (gen_random_uuid(), $1, $2, $3::role, now())
     ON CONFLICT (email) DO UPDATE
       SET password_hash = EXCLUDED.password_hash,
           role = EXCLUDED.role
     RETURNING id, email, role`,
    [email, hashPassword(password), role],
  );
  return user;
}

async function upsertEvent(sql, event, organizerId, now) {
  const startsAt = nextIstOccurrence(event, now);

  const [row] = await sql.query(
    `INSERT INTO events (
       id, code, name, venue, city, category, starts_at, price_paise, currency,
       image_url, seats_total, seats_available, organizer_id, created_at, updated_at
     )
     VALUES (
       gen_random_uuid(), $1, $2, $3, $4, $5::category, $6, $7, 'INR',
       $8, $9, $10, $11, now(), now()
     )
     ON CONFLICT (code) DO UPDATE
       SET name         = EXCLUDED.name,
           venue        = EXCLUDED.venue,
           city         = EXCLUDED.city,
           category     = EXCLUDED.category,
           starts_at    = EXCLUDED.starts_at,
           price_paise  = EXCLUDED.price_paise,
           currency     = EXCLUDED.currency,
           image_url    = EXCLUDED.image_url,
           organizer_id = EXCLUDED.organizer_id,
           updated_at   = now()
       -- seats_total and seats_available are deliberately absent: inventory
       -- belongs to bookings and a rerun must never resurrect sold seats.
     RETURNING id, code, city, starts_at, seats_total, seats_available`,
    [
      event.code,
      event.name,
      event.venue,
      event.city,
      event.category,
      startsAt.toISOString(),
      event.pricePaise,
      event.imageUrl,
      event.seatsTotal,
      event.seatsAvailable,
      organizerId,
    ],
  );

  return row;
}

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------

function printEvents(rows) {
  const codeWidth = Math.max(...rows.map((row) => row.code.length), "code".length);
  const cityWidth = Math.max(...rows.map((row) => row.city.length), "city".length);
  const venueWidth = Math.max(...rows.map((row) => row.venue.length), "venue".length);

  console.log(
    `${"code".padEnd(codeWidth)}  ${"starts (IST)".padEnd(18)}  ${"seats".padEnd(9)}  ${"city".padEnd(cityWidth)}  ${"venue".padEnd(venueWidth)}  name`,
  );
  for (const row of rows) {
    const seats = `${row.seats_available}/${row.seats_total}`;
    console.log(
      `${row.code.padEnd(codeWidth)}  ${formatIst(new Date(row.starts_at)).padEnd(18)}  ${seats.padEnd(9)}  ${row.city.padEnd(cityWidth)}  ${row.venue.padEnd(venueWidth)}  ${row.name}`,
    );
  }
}

async function seededCounts(sql, organizerId) {
  const [users] = await sql.query(
    `SELECT count(*)::int AS count FROM users WHERE email = ANY($1::text[])`,
    [SEED_USERS.map((user) => user.email)],
  );
  const [events] = await sql.query(
    `SELECT count(*)::int AS count
     FROM events
     WHERE code = ANY($1::text[]) AND organizer_id = $2`,
    [SEED_EVENTS.map((event) => event.code), organizerId],
  );
  const [totals] = await sql.query(
    `SELECT (SELECT count(*)::int FROM users) AS users,
            (SELECT count(*)::int FROM events) AS events`,
  );
  return { seededUsers: users.count, seededEvents: events.count, totals };
}

/**
 * Live proof that the stored record is exactly what the API verifies and that
 * the role survived the upsert. Two requests per run; the login limiter allows
 * ten per minute per IP. The token is never printed.
 */
async function verifyLogin(email, expectedRole, password) {
  const response = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  const body = await response.json().catch(() => null);
  const role = body?.user?.role;
  const hasToken = typeof body?.token === "string" && body.token.length > 0;

  console.log(`login ${email}: status=${response.status} role=${role ?? "(none)"}`);

  if (response.status !== 200 || !hasToken || role !== expectedRole) {
    const code = body?.error?.code ?? "UNKNOWN";
    throw new Error(
      `login failed for ${email}: expected 200 with role ${expectedRole}, got ${response.status} (${code})`,
    );
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const sql = neon(loadDatabaseUrl());
  const now = new Date();

  console.log("Gatepass seed (D19)");
  console.log(`now: ${now.toISOString()} (${formatIst(now)})`);
  console.log("");

  if (RESET) {
    // D31 makes a booked event undeletable, so bookings go first and the events
    // follow. The seed users survive; only the catalogue is replaced.
    const [before] = await sql.query(
      `SELECT (SELECT count(*)::int FROM events) AS events,
              (SELECT count(*)::int FROM bookings) AS bookings`,
    );
    console.log(
      `reset: deleting ${before.events} events and ${before.bookings} bookings (destructive, --reset)`,
    );
    await sql.query(`DELETE FROM bookings`);
    await sql.query(`DELETE FROM events`);
    const [after] = await sql.query(
      `SELECT (SELECT count(*)::int FROM events) AS events,
              (SELECT count(*)::int FROM bookings) AS bookings`,
    );
    console.log(`reset: now ${after.events} events and ${after.bookings} bookings`);
    console.log("");
  }

  // Upsert users first: the organizer's id is the events' foreign key.
  const users = new Map();
  for (const user of SEED_USERS) {
    const password = resolvePassword(user.passwordEnv);
    const row = await upsertUser(sql, user, password);
    users.set(row.email, { ...row, password });
    console.log(`user ${row.email}: role=${row.role}`);
  }

  const organizer = users.get("organizer@gatepass.dev");

  // Upsert every event; codes are produced from the table above, so a bad code
  // is a programming error and should fail loudly before touching the DB.
  for (const event of SEED_EVENTS) {
    if (!CODE_PATTERN.test(event.code)) {
      throw new Error(`invalid event code: ${event.code}`);
    }
    await upsertEvent(sql, event, organizer.id, now);
  }

  const rows = await sql.query(
    `SELECT code, name, venue, city, starts_at, seats_total, seats_available
     FROM events
     WHERE code = ANY($1::text[])
     ORDER BY starts_at`,
    [SEED_EVENTS.map((event) => event.code)],
  );

  console.log("");
  printEvents(rows);
  console.log("");

  const counts = await seededCounts(sql, organizer.id);
  console.log(
    `seeded users=${counts.seededUsers} events=${counts.seededEvents} (expected ${SEED_USERS.length} and ${SEED_EVENTS.length})`,
  );
  console.log(`database totals: users=${counts.totals.users} events=${counts.totals.events}`);
  console.log("");

  if (counts.seededUsers !== SEED_USERS.length || counts.seededEvents !== SEED_EVENTS.length) {
    throw new Error(
      `idempotency check failed: ${counts.seededUsers} seeded users, ${counts.seededEvents} seeded events`,
    );
  }

  // Optional live proof last: the DB writes are complete before any network
  // dependency, so an unreachable or rate-limited API must not fail the seed.
  if (!SKIP_LOGIN_CHECK) {
    for (const user of SEED_USERS) {
      try {
        await verifyLogin(user.email, user.role, users.get(user.email).password);
      } catch (error) {
        console.warn(`warning: ${redact(error?.message ?? error)}`);
        console.warn("warning: seed completed, but the live login check did not pass");
      }
    }
  }

  console.log("");
  console.log("seed ok");
}

main().catch((error) => {
  console.error(`seed failed: ${redact(error?.message ?? error)}`);
  process.exit(1);
});
