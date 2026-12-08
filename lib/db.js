// Database access: PostgreSQL (Railway in production, a local Postgres in development).
//
// The rest of the app writes SQL with `?` placeholders; query() turns them into
// Postgres's $1, $2, ... so call sites stay short and readable.

import pg from "pg";

// Postgres returns BIGINT and NUMERIC as strings (they can exceed JavaScript's safe range).
// Our biggest values are millisecond timestamps and their sums, well within range, so
// convert them to plain numbers.
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number(v));
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (v) => Number(v));

// Times are stored as BIGINT milliseconds since 1970 (UTC). Duration math in SQL is then
// a plain subtraction: (time_out - time_in) / 3600000.0 = hours.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS students (
     id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     first_name  TEXT NOT NULL,
     last_name   TEXT NOT NULL,
     phone       TEXT NOT NULL,            -- E.164, e.g. +13125550123
     code        TEXT NOT NULL,            -- 4-digit kiosk / SMS code
     active      INTEGER NOT NULL DEFAULT 1,
     created_at  BIGINT NOT NULL
   )`,
  // Two active students can't share a code. Removed students keep theirs for history.
  `CREATE UNIQUE INDEX IF NOT EXISTS students_active_code ON students(code) WHERE active = 1`,

  `CREATE TABLE IF NOT EXISTS mentors (
     id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     first_name     TEXT NOT NULL,
     last_name      TEXT NOT NULL,
     phone          TEXT NOT NULL UNIQUE,  -- E.164; also their login and SMS identity
     password_hash  TEXT NOT NULL,
     active         INTEGER NOT NULL DEFAULT 1,
     failed_logins  INTEGER NOT NULL DEFAULT 0,
     locked_until   BIGINT,
     created_at     BIGINT NOT NULL
   )`,

  `CREATE TABLE IF NOT EXISTS lab_sessions (
     id              INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     student_id      INTEGER NOT NULL REFERENCES students(id),
     time_in         BIGINT NOT NULL,
     time_out        BIGINT,
     signed_out_by   TEXT,                  -- mentor name, or "Automatic"
     signout_method  TEXT,                  -- web | sms | auto | manual
     excluded        INTEGER NOT NULL DEFAULT 0, -- 1 = don't count toward hours
     reviewed        INTEGER NOT NULL DEFAULT 0, -- 1 = a mentor cleared it from "Needs review"
     notes           TEXT
   )`,
  // A student can only have one open session at a time.
  `CREATE UNIQUE INDEX IF NOT EXISTS lab_sessions_one_open ON lab_sessions(student_id) WHERE time_out IS NULL`,
  `CREATE INDEX IF NOT EXISTS lab_sessions_time_in ON lab_sessions(time_in)`,

  // Logged-in mentor browsers. Only a SHA-256 of the cookie token is stored.
  `CREATE TABLE IF NOT EXISTS mentor_sessions (
     token_hash  TEXT PRIMARY KEY,
     mentor_id   INTEGER NOT NULL REFERENCES mentors(id),
     expires_at  BIGINT NOT NULL
   )`,

  // Devices a mentor has approved as the lab kiosk (stops sign-ins from home).
  `CREATE TABLE IF NOT EXISTS kiosk_devices (
     token_hash  TEXT PRIMARY KEY,
     name        TEXT NOT NULL,
     created_by  TEXT NOT NULL,
     created_at  BIGINT NOT NULL
   )`,

  // NFC tags on the lab wall. One row per tag, created on its first good tap.
  // last_counter is the highest tap number seen, so an old link from that tag can never
  // be used again. role is what the tag was last used for ("in" or "out").
  `CREATE TABLE IF NOT EXISTS nfc_tags (
     uid           TEXT PRIMARY KEY,        -- the tag's 7-byte unique ID, hex
     role          TEXT NOT NULL,           -- in | out
     last_counter  INTEGER NOT NULL,
     first_seen    BIGINT NOT NULL,
     last_seen     BIGINT NOT NULL
   )`,

  // Every tap, good or bad, for the mentor dashboard's tap log.
  `CREATE TABLE IF NOT EXISTS nfc_taps (
     id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     token_hash    TEXT UNIQUE,             -- the tap's 10-minute link; null when refused
     tag_uid       TEXT,
     counter       INTEGER,
     action        TEXT NOT NULL,           -- in | out
     status        TEXT NOT NULL,           -- pending | done | expired | refused
     attempts      INTEGER NOT NULL DEFAULT 0, -- wrong codes typed on this tap
     result        TEXT,                    -- what the student was shown
     ok            INTEGER,                 -- 1 = signed in/out, 0 = nothing to do (e.g. wasn't signed in)
     student_id    INTEGER REFERENCES students(id),
     device_hash   TEXT,
     browser       TEXT,
     created_at    BIGINT NOT NULL,
     expires_at    BIGINT,
     completed_at  BIGINT
   )`,
  `CREATE INDEX IF NOT EXISTS nfc_taps_created ON nfc_taps(created_at)`,

  // Students' own phones, linked the first time they tap a tag. Only a SHA-256 of the
  // cookie token is stored.
  `CREATE TABLE IF NOT EXISTS student_devices (
     token_hash    TEXT PRIMARY KEY,
     student_id    INTEGER NOT NULL REFERENCES students(id),
     browser       TEXT,
     created_at    BIGINT NOT NULL,
     last_used_at  BIGINT NOT NULL
   )`,

  // Wrong codes and passwords, for rate limiting (lib/rateLimit.js). `who` is a SHA-256 of
  // the IP address (or "all" for the site-wide limit), never the address itself.
  `CREATE TABLE IF NOT EXISTS failed_attempts (
     id    INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     kind  TEXT NOT NULL,
     who   TEXT NOT NULL,
     at    BIGINT NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS failed_attempts_lookup ON failed_attempts(kind, who, at)`,
];

const globalForDb = globalThis;

function connectionOptions() {
  const connectionString = process.env.DATABASE_URL || "postgres://localhost:5432/itkan_hours";
  const host = new URL(connectionString).hostname;
  // Railway's DATABASE_URL uses a private hostname that only works for apps running on Railway.
  if (host.endsWith(".railway.internal") && !process.env.RAILWAY_ENVIRONMENT) {
    throw new Error(
      `DATABASE_URL points at ${host}, Railway's private network, which this computer/Netlify can't reach. ` +
        "Use the Postgres service's DATABASE_PUBLIC_URL instead (Railway → Postgres → Variables)."
    );
  }
  const local = ["localhost", "127.0.0.1", "::1", ""].includes(host);
  return {
    connectionString,
    // Railway's public URL accepts TLS; its certificate isn't one Node trusts by default.
    ssl: local || process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false },
    // Each serverless function keeps its own small pool. Keep it small so many
    // functions at once don't use up the database's connection limit.
    max: 3,
    idleTimeoutMillis: 10000,
  };
}

function getPool() {
  if (!globalForDb.__itkanPool) globalForDb.__itkanPool = new pg.Pool(connectionOptions());
  return globalForDb.__itkanPool;
}

async function ensureSchema() {
  if (!globalForDb.__itkanDbReady) {
    globalForDb.__itkanDbReady = (async () => {
      const client = await getPool().connect();
      try {
        // A lock so two servers starting at once don't both try to create the tables.
        await client.query("SELECT pg_advisory_lock(254254)");
        for (const statement of SCHEMA) await client.query(statement);
      } finally {
        await client.query("SELECT pg_advisory_unlock(254254)").catch(() => {});
        client.release();
      }
    })().catch((err) => {
      globalForDb.__itkanDbReady = null; // retry on the next request
      throw err;
    });
  }
  return globalForDb.__itkanDbReady;
}

/** "a = ? AND b = ?" -> "a = $1 AND b = $2". (Our SQL never contains a literal "?".) */
function toPostgres(sql) {
  let n = 0;
  return sql.replace(/\?/g, () => `$${++n}`);
}

/** Run one statement and return its rows as plain objects. */
export async function query(sql, args = []) {
  await ensureSchema();
  const result = await getPool().query(toPostgres(sql), args);
  return result.rows;
}

/** Run one statement and return the first row, or null. */
export async function queryOne(sql, args = []) {
  const rows = await query(sql, args);
  return rows[0] ?? null;
}

/** Run a write and return { rowsAffected }. Add "RETURNING id" and use queryOne() to get a new row's id. */
export async function execute(sql, args = []) {
  await ensureSchema();
  const result = await getPool().query(toPostgres(sql), args);
  return { rowsAffected: result.rowCount };
}

/** Run several writes in one transaction: all succeed or none do. */
export async function transaction(statements) {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    for (const [sql, args = []] of statements) await client.query(toPostgres(sql), args);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** True if an error is a UNIQUE constraint violation (Postgres error code 23505). */
export function isUniqueViolation(err) {
  return err?.code === "23505";
}

/** Closes the connection pool. Scripts call this so Node can exit. */
export async function closeDb() {
  await globalForDb.__itkanPool?.end();
  globalForDb.__itkanPool = null;
  globalForDb.__itkanDbReady = null;
}
