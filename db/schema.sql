-- SKR Sivabhagya database (Neon Postgres).
-- Each record keeps its full JSON in `data`; the columns beside it are copies used for lookups.
-- Run with: npm run db:setup  (safe to run again)

CREATE TABLE IF NOT EXISTS bookings (
  id         text PRIMARY KEY,
  place      text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  data       jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS reservations (
  id         text PRIMARY KEY,
  place      text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  data       jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS blocks (
  id         text PRIMARY KEY,
  place      text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  data       jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS reviews (
  id         text PRIMARY KEY,
  place      text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  data       jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS bookings_place_idx     ON bookings (place);
CREATE INDEX IF NOT EXISTS reservations_place_idx ON reservations (place);
CREATE INDEX IF NOT EXISTS blocks_place_idx       ON blocks (place);
CREATE INDEX IF NOT EXISTS reviews_place_idx      ON reviews (place);

-- Admin accounts. place = the one property this admin manages; NULL = superadmin (all properties).
-- Passwords are scrypt hashes, never plain text. Add or change accounts with:
--   node --env-file=.env scripts/db.mjs admin <username> <password> [place]
CREATE TABLE IF NOT EXISTS admins (
  username      text PRIMARY KEY,
  password_hash text NOT NULL,
  place         text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Signed-in admin sessions, kept in the database so restarts and deploys don't sign staff out
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash text PRIMARY KEY,
  username   text NOT NULL REFERENCES admins (username) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS admin_sessions_expiry_idx ON admin_sessions (expires_at);

-- Money received (or refunded) against a booking. One booking can have several payments.
--   method: cash | gpay | card | bank | razorpay
--   amount: rupees; a refund is stored as a negative amount
--   provider_id: Razorpay payment id for online payments (unique, so a payment is never saved twice)
CREATE TABLE IF NOT EXISTS payments (
  id          text PRIMARY KEY,
  booking_id  text NOT NULL,
  place       text NOT NULL,
  amount      integer NOT NULL,
  method      text NOT NULL,
  note        text NOT NULL DEFAULT '',
  provider_id text UNIQUE,
  created_by  text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
-- kind: 'advance' (taken when the desk confirms by phone) or 'payment' (anything after, e.g. at check-out)
ALTER TABLE payments ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'payment';
CREATE INDEX IF NOT EXISTS payments_booking_idx ON payments (booking_id);
CREATE INDEX IF NOT EXISTS payments_place_idx   ON payments (place);
