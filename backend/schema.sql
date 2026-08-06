-- ============================================================
--  SocietyPro — PostgreSQL Schema
--  Building: 5 floors × 4 flats = 20 units
--  Flat numbering: (floor * 100) + unit  e.g. Floor 3, Unit 2 = 302
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ──────────────────────────────────────────────
-- 1. FLATS
-- ──────────────────────────────────────────────
CREATE TABLE flats (
  id            SERIAL PRIMARY KEY,
  flat_number   INTEGER UNIQUE NOT NULL,   -- e.g. 101, 302, 504
  floor         SMALLINT NOT NULL CHECK (floor BETWEEN 1 AND 5),
  unit          SMALLINT NOT NULL CHECK (unit  BETWEEN 1 AND 4),
  area_sqft     NUMERIC(8,2),
  notes         TEXT,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- Seed all 20 flats
INSERT INTO flats (flat_number, floor, unit) VALUES
  (101,1,1),(102,1,2),(103,1,3),(104,1,4),
  (201,2,1),(202,2,2),(203,2,3),(204,2,4),
  (301,3,1),(302,3,2),(303,3,3),(304,3,4),
  (401,4,1),(402,4,2),(403,4,3),(404,4,4),
  (501,5,1),(502,5,2),(503,5,3),(504,5,4);

-- ──────────────────────────────────────────────
-- 2. USERS
-- ──────────────────────────────────────────────
CREATE TYPE user_role AS ENUM ('admin', 'resident', 'guard');

CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flat_id       INTEGER REFERENCES flats(id) ON DELETE SET NULL,
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(200) UNIQUE NOT NULL,
  phone         VARCHAR(20),
  password_hash TEXT NOT NULL,
  role          user_role NOT NULL DEFAULT 'resident',
  is_active     BOOLEAN DEFAULT TRUE,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ──────────────────────────────────────────────
-- 2.1 VISITORS
-- ──────────────────────────────────────────────
CREATE TABLE visitors (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flat_id         INTEGER NOT NULL REFERENCES flats(id),
  visitor_name    VARCHAR(100) NOT NULL,
  visitor_phone   VARCHAR(20),
  purpose         VARCHAR(255),
  expected_time   TIMESTAMPTZ,
  entry_time      TIMESTAMPTZ,
  exit_time       TIMESTAMPTZ,
  status          VARCHAR(20) DEFAULT 'expected', -- expected, in, out, rejected
  recorded_by     UUID REFERENCES users(id), -- the guard who logged this
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ──────────────────────────────────────────────
-- 2.2 AMENITIES & BOOKINGS
-- ──────────────────────────────────────────────
CREATE TABLE amenities (
  id              SERIAL PRIMARY KEY,
  name            VARCHAR(100) NOT NULL,
  description     TEXT,
  booking_fee     NUMERIC(10,2) DEFAULT 0,
  is_active       BOOLEAN DEFAULT true,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Seed some default amenities
INSERT INTO amenities (name, description, booking_fee) VALUES
  ('Clubhouse', 'Main clubhouse hall for parties and events', 500.00),
  ('Swimming Pool', 'Pool access for guests (Residents are free)', 100.00),
  ('Badminton Court', 'Indoor badminton court', 0.00);

CREATE TABLE amenity_bookings (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  amenity_id      INTEGER NOT NULL REFERENCES amenities(id),
  flat_id         INTEGER NOT NULL REFERENCES flats(id),
  booked_by       UUID NOT NULL REFERENCES users(id),
  booking_date    DATE NOT NULL,
  start_time      TIME NOT NULL,
  end_time        TIME NOT NULL,
  status          VARCHAR(20) DEFAULT 'confirmed', -- confirmed, cancelled
  fee_amount      NUMERIC(10,2) DEFAULT 0,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ──────────────────────────────────────────────
-- 2.3 EXPENSES
-- ──────────────────────────────────────────────
CREATE TABLE expenses (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title           VARCHAR(200) NOT NULL,
  amount          NUMERIC(10,2) NOT NULL,
  category        VARCHAR(100) NOT NULL, -- e.g., Electricity, Security, Maintenance, Water
  date_incurred   DATE NOT NULL,
  receipt_url     VARCHAR(500),
  recorded_by     UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_users_email   ON users(email);
CREATE INDEX idx_users_flat_id ON users(flat_id);

-- ──────────────────────────────────────────────
-- 3. BILLING CYCLES
-- ──────────────────────────────────────────────
CREATE TABLE billing_cycles (
  id              SERIAL PRIMARY KEY,
  month           SMALLINT NOT NULL CHECK (month BETWEEN 1 AND 12),
  year            SMALLINT NOT NULL,
  base_amount     NUMERIC(10,2) NOT NULL DEFAULT 4500.00,
  due_date        DATE NOT NULL,
  generated_by    UUID REFERENCES users(id),
  generated_at    TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (month, year)
);

-- ──────────────────────────────────────────────
-- 4. SPECIAL LEVIES
-- ──────────────────────────────────────────────
CREATE TYPE levy_scope AS ENUM ('all', 'floor', 'flat');

CREATE TABLE special_levies (
  id              SERIAL PRIMARY KEY,
  billing_cycle_id INTEGER REFERENCES billing_cycles(id) ON DELETE CASCADE,
  name            VARCHAR(200) NOT NULL,
  amount          NUMERIC(10,2) NOT NULL,
  scope           levy_scope NOT NULL DEFAULT 'all',
  scope_value     INTEGER,   -- floor number OR flat_number when scope != 'all'
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ──────────────────────────────────────────────
-- 5. BILLS  (one per flat per billing cycle)
-- ──────────────────────────────────────────────
CREATE TYPE bill_status AS ENUM ('pending', 'paid', 'partial', 'waived');

CREATE TABLE bills (
  id              SERIAL PRIMARY KEY,
  billing_cycle_id INTEGER NOT NULL REFERENCES billing_cycles(id),
  flat_id         INTEGER NOT NULL REFERENCES flats(id),
  base_amount     NUMERIC(10,2) NOT NULL,
  levy_amount     NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_amount    NUMERIC(10,2) GENERATED ALWAYS AS (base_amount + levy_amount) STORED,
  paid_amount     NUMERIC(10,2) NOT NULL DEFAULT 0,
  status          bill_status NOT NULL DEFAULT 'pending',
  due_date        DATE NOT NULL,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (billing_cycle_id, flat_id)
);

CREATE INDEX idx_bills_cycle  ON bills(billing_cycle_id);
CREATE INDEX idx_bills_flat   ON bills(flat_id);
CREATE INDEX idx_bills_status ON bills(status);

-- ──────────────────────────────────────────────
-- 6. PAYMENTS
-- ──────────────────────────────────────────────
CREATE TYPE payment_mode AS ENUM ('upi', 'cash', 'cheque', 'neft', 'rtgs', 'razorpay');

CREATE TABLE payments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id         INTEGER NOT NULL REFERENCES bills(id),
  flat_id         INTEGER NOT NULL REFERENCES flats(id),
  amount          NUMERIC(10,2) NOT NULL,
  mode            payment_mode NOT NULL,
  status          VARCHAR(20) DEFAULT 'verified',  -- pending, verified, rejected
  reference_no    VARCHAR(100),       -- UPI txn ID / cheque no / Razorpay order id
  razorpay_order  VARCHAR(100),
  razorpay_payment VARCHAR(100),
  paid_at         TIMESTAMPTZ DEFAULT NOW(),
  recorded_by     UUID REFERENCES users(id),   -- admin for cash, NULL for online
  notes           TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_payments_bill ON payments(bill_id);
CREATE INDEX idx_payments_flat ON payments(flat_id);

-- ──────────────────────────────────────────────
-- 7. RECEIPTS
-- ──────────────────────────────────────────────
CREATE TABLE receipts (
  id              SERIAL PRIMARY KEY,
  serial_no       VARCHAR(30) UNIQUE NOT NULL,  -- RCP-302-0625-001
  payment_id      UUID NOT NULL REFERENCES payments(id),
  bill_id         INTEGER NOT NULL REFERENCES bills(id),
  flat_id         INTEGER NOT NULL REFERENCES flats(id),
  resident_name   VARCHAR(120),
  month_label     VARCHAR(20),                  -- "June 2025"
  amount          NUMERIC(10,2) NOT NULL,
  pdf_path        TEXT,                         -- path in storage
  generated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_receipts_flat ON receipts(flat_id);

-- ──────────────────────────────────────────────
-- 8. DOCUMENTS (vault)
-- ──────────────────────────────────────────────
CREATE TYPE doc_category AS ENUM ('notice', 'audit', 'invoice', 'receipt', 'other');

CREATE TABLE documents (
  id              SERIAL PRIMARY KEY,
  name            VARCHAR(300) NOT NULL,
  category        doc_category NOT NULL DEFAULT 'notice',
  file_path       TEXT NOT NULL,
  file_size       INTEGER,
  month           SMALLINT,
  year            SMALLINT,
  uploaded_by     UUID REFERENCES users(id),
  is_public       BOOLEAN DEFAULT TRUE,   -- visible to all residents
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ──────────────────────────────────────────────
-- 9. REMINDER LOGS
-- ──────────────────────────────────────────────
CREATE TYPE reminder_channel AS ENUM ('whatsapp', 'email', 'sms');

CREATE TABLE reminder_logs (
  id          SERIAL PRIMARY KEY,
  flat_id     INTEGER REFERENCES flats(id),
  bill_id     INTEGER REFERENCES bills(id),
  channel     reminder_channel NOT NULL,
  status      VARCHAR(20) DEFAULT 'sent',
  sent_by     UUID REFERENCES users(id),
  sent_at     TIMESTAMPTZ DEFAULT NOW()
);

-- ──────────────────────────────────────────────
-- 10. HELPER FUNCTION — auto update updated_at
-- ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION trigger_set_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_timestamp_users
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();

CREATE TRIGGER set_timestamp_bills
  BEFORE UPDATE ON bills
  FOR EACH ROW EXECUTE FUNCTION trigger_set_timestamp();

-- ──────────────────────────────────────────────
-- 11. RECEIPT SERIAL GENERATOR
-- ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION generate_receipt_serial(
  p_flat_number INTEGER,
  p_month       SMALLINT,
  p_year        SMALLINT
) RETURNS TEXT AS $$
DECLARE
  seq INTEGER;
  mn  TEXT;
  yr  TEXT;
BEGIN
  SELECT COUNT(*) + 1 INTO seq
  FROM receipts r
  JOIN bills b ON b.id = r.bill_id
  JOIN billing_cycles bc ON bc.id = b.billing_cycle_id
  WHERE bc.month = p_month AND bc.year = p_year;

  mn := LPAD(p_month::TEXT, 2, '0');
  yr := RIGHT(p_year::TEXT, 2);
  RETURN 'RCP-' || p_flat_number || '-' || mn || yr || '-' || LPAD(seq::TEXT, 3, '0');
END;
$$ LANGUAGE plpgsql;

-- ──────────────────────────────────────────────
-- VIEWS
-- ──────────────────────────────────────────────

-- Dashboard summary per billing cycle
CREATE VIEW v_cycle_summary AS
SELECT
  bc.id            AS cycle_id,
  bc.month,
  bc.year,
  COUNT(b.id)                                   AS total_bills,
  SUM(CASE WHEN b.status='paid'    THEN 1 ELSE 0 END) AS paid_count,
  SUM(CASE WHEN b.status='pending' THEN 1 ELSE 0 END) AS pending_count,
  SUM(CASE WHEN b.status='partial' THEN 1 ELSE 0 END) AS partial_count,
  SUM(b.total_amount)                            AS total_demand,
  SUM(b.paid_amount)                             AS total_collected
FROM billing_cycles bc
LEFT JOIN bills b ON b.billing_cycle_id = bc.id
GROUP BY bc.id, bc.month, bc.year;

-- Flat-level bill+payment view
CREATE VIEW v_flat_bills AS
SELECT
  f.flat_number,
  f.floor,
  f.unit,
  u.name           AS resident_name,
  u.email          AS resident_email,
  u.phone          AS resident_phone,
  bc.month,
  bc.year,
  b.id             AS bill_id,
  b.base_amount,
  b.levy_amount,
  b.total_amount,
  b.paid_amount,
  b.status,
  b.due_date
FROM flats f
LEFT JOIN users u    ON u.flat_id = f.id AND u.role = 'resident'
LEFT JOIN bills b    ON b.flat_id = f.id
LEFT JOIN billing_cycles bc ON bc.id = b.billing_cycle_id;
