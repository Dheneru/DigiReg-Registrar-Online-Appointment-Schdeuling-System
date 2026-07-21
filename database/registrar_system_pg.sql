-- PostgreSQL Schema for DigiReg Registrar System
-- Sanitized for public repositories (no real personal data or credentials)

-- Create database separately if needed:
-- CREATE DATABASE registrar_system_pg;

-- Optional extension:
-- CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Table: users
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  first_name VARCHAR(100) DEFAULT NULL,
  middle_name VARCHAR(100) DEFAULT NULL,
  last_name VARCHAR(100) DEFAULT NULL,
  extension_name VARCHAR(10) DEFAULT NULL,
  email VARCHAR(100) NOT NULL,
  personal_email VARCHAR(100) DEFAULT NULL,
  password VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'registrar', 'student', 'guest')),
  status VARCHAR(20) DEFAULT 'pending',
  is_active BOOLEAN DEFAULT TRUE,
  id_number VARCHAR(50) DEFAULT NULL,
  employee_number VARCHAR(50) DEFAULT NULL,
  is_approved BOOLEAN DEFAULT FALSE,
  contact_number VARCHAR(20) DEFAULT NULL,
  gender VARCHAR(10) DEFAULT NULL CHECK (gender IN ('Male', 'Female', 'Other')),
  birthday DATE DEFAULT NULL,
  address TEXT DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT NULL
);

-- Table: appointments
CREATE TABLE IF NOT EXISTS appointments (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) DEFAULT NULL,
  username VARCHAR(255) DEFAULT NULL,
  date DATE DEFAULT NULL,
  time TIME DEFAULT NULL,
  purpose TEXT NOT NULL,
  contact_number VARCHAR(20) DEFAULT NULL,
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'ready', 'rejected', 'no_show', 'completed', 'incomplete', 'cancelled', 'for_claiming')),
  admin_comment TEXT DEFAULT NULL,
  ready_date DATE DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reason TEXT DEFAULT NULL,
  pickup_time VARCHAR(50) DEFAULT NULL,
  student_pickup_date DATE DEFAULT NULL,
  firebase_id VARCHAR(255) DEFAULT NULL,
  updated_at TIMESTAMP DEFAULT NULL,
  payment_amount DECIMAL(10,2) DEFAULT NULL,
  payment_reference VARCHAR(255) DEFAULT NULL,
  payment_status VARCHAR(20) DEFAULT NULL,
  payment_screenshot TEXT DEFAULT NULL,
  payment_deadline TIMESTAMP DEFAULT NULL,
  student_id_number VARCHAR(50) DEFAULT NULL,
  id_photo_path TEXT DEFAULT NULL,
  processed_by_name VARCHAR(255) DEFAULT NULL,
  claiming_deadline TIMESTAMP DEFAULT NULL,
  reference_number VARCHAR(20) GENERATED ALWAYS AS ('UP-' || LPAD(id::text, 4, '0')) STORED
);

-- Table: audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  action VARCHAR(255) NOT NULL,
  target VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  performed_by VARCHAR(255) DEFAULT 'System',
  performed_by_role VARCHAR(20) DEFAULT 'system'
);

-- Table: password_reset_requests
CREATE TABLE IF NOT EXISTS password_reset_requests (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL,
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'denied', 'completed')),
  reset_pin VARCHAR(6) DEFAULT NULL,
  pin_expires_at TIMESTAMP DEFAULT NULL,
  pin_verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Table: email_verifications
CREATE TABLE IF NOT EXISTS email_verifications (
  id SERIAL PRIMARY KEY,
  email VARCHAR(100) NOT NULL,
  pin VARCHAR(6) NOT NULL,
  pin_expires_at TIMESTAMP NOT NULL,
  verified BOOLEAN DEFAULT FALSE,
  first_name VARCHAR(100) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Table: time_slots
CREATE TABLE IF NOT EXISTS time_slots (
  id SERIAL PRIMARY KEY,
  slot_date DATE NOT NULL,
  slot_time VARCHAR(20) NOT NULL,
  available BOOLEAN DEFAULT TRUE,
  booked_by VARCHAR(255) DEFAULT NULL,
  appointment_id VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT unique_slot UNIQUE (slot_date, slot_time)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_user_id ON password_reset_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_status ON password_reset_requests(status);
CREATE INDEX IF NOT EXISTS idx_pin_lookup ON password_reset_requests(user_id, reset_pin, status);
CREATE INDEX IF NOT EXISTS idx_slot_date ON time_slots(slot_date);
CREATE INDEX IF NOT EXISTS idx_available ON time_slots(available);

-- Trigger function for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS update_users_updated_at ON users;
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_appointments_updated_at ON appointments;
CREATE TRIGGER update_appointments_updated_at BEFORE UPDATE ON appointments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Optional migration safety (if running against older DB)
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS performed_by_role VARCHAR(20) DEFAULT 'system';
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS processed_by_name VARCHAR(255);
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS payment_amount DECIMAL(10,2) DEFAULT NULL;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS payment_reference VARCHAR(255) DEFAULT NULL;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS payment_status VARCHAR(20) DEFAULT NULL;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS payment_screenshot TEXT DEFAULT NULL;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS payment_deadline TIMESTAMP DEFAULT NULL;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS student_id_number VARCHAR(50) DEFAULT NULL;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS id_photo_path TEXT DEFAULT NULL;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS claiming_deadline TIMESTAMP DEFAULT NULL;

ALTER TABLE appointments DROP CONSTRAINT IF EXISTS appointments_status_check;
ALTER TABLE appointments ADD CONSTRAINT appointments_status_check
  CHECK (status IN ('pending', 'approved', 'ready', 'rejected', 'no_show', 'completed', 'incomplete', 'cancelled', 'for_claiming'));

-- Optional dummy data (safe placeholders only)
-- NOTE: Replace passwords with bcrypt hashes in real use.
INSERT INTO users (first_name, last_name, email, password, role, status, is_active, is_approved)
VALUES
  ('System', 'Administrator', 'admin@example.com', 'CHANGE_ME_HASHED_PASSWORD', 'admin', 'approved', TRUE, TRUE),
  ('Registrar', 'User', 'registrar@example.com', 'CHANGE_ME_HASHED_PASSWORD', 'registrar', 'approved', TRUE, TRUE),
  ('Student', 'Demo', 'student@example.com', 'CHANGE_ME_HASHED_PASSWORD', 'student', 'approved', TRUE, TRUE)
ON CONFLICT DO NOTHING;

-- Verify schema execution
SELECT 'Schema created successfully (sanitized)' AS status;
