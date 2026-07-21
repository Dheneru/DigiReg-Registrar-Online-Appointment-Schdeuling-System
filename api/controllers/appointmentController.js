const fs = require('fs');
const path = require('path');

// Create logs directory
const logsDir = path.join(__dirname, '../../logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Simple file logging function
const logToFile = (message) => {
  const logFile = path.join(logsDir, 'appointments.log');
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] ${message}\n`;
  fs.appendFileSync(logFile, logMessage);
};

const { pool } = require("../config/db");
const { sendAppointmentStatusEmail } = require('../config/email');
const multer = require('multer');

const DEFAULT_DOCUMENT_TYPES = [
  { name: 'Transcript of Records (TOR)', price: '150.00' },
  { name: 'Certificate of Enrollment', price: '75.00' },
  { name: 'Certificate of Graduation', price: '100.00' },
  { name: 'Form 137', price: '75.00' },
  { name: 'Diploma (Replacement)', price: '300.00' },
  { name: 'General Certification', price: '50.00' }
];

let _documentSchemaReadyPromise = null;
const ensureDocumentSchema = async () => {
  if (_documentSchemaReadyPromise) {
    return _documentSchemaReadyPromise;
  }

  _documentSchemaReadyPromise = (async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      await client.query(`
        CREATE TABLE IF NOT EXISTS document_types (
          id SERIAL PRIMARY KEY,
          name VARCHAR(255) NOT NULL UNIQUE,
          price NUMERIC(10,2) NOT NULL DEFAULT 0,
          is_active BOOLEAN NOT NULL DEFAULT TRUE,
          created_at TIMESTAMP NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMP NOT NULL DEFAULT NOW()
        )
      `);

      await client.query(`
        CREATE TABLE IF NOT EXISTS appointment_documents (
          id SERIAL PRIMARY KEY,
          appointment_id INT NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
          document_type_id INT REFERENCES document_types(id),
          document_name VARCHAR(255) NOT NULL,
          price NUMERIC(10,2) NOT NULL DEFAULT 0,
          doc_status VARCHAR(20) NOT NULL DEFAULT 'pending'
        )
      `);

      await client.query('ALTER TABLE document_types ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW()');
      await client.query('ALTER TABLE document_types ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW()');
      await client.query('ALTER TABLE document_types ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE');

      const seedCheck = await client.query('SELECT COUNT(*)::int AS count FROM document_types');
      if ((seedCheck.rows[0]?.count || 0) === 0) {
        for (const doc of DEFAULT_DOCUMENT_TYPES) {
          await client.query(
            `INSERT INTO document_types (name, price, is_active)
             VALUES ($1, $2, TRUE)
             ON CONFLICT (name) DO NOTHING`,
            [doc.name, doc.price]
          );
        }
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  })();

  return _documentSchemaReadyPromise;
};

// Payment proof upload storage
const uploadDir = path.join(__dirname, '../../uploads/payment-proofs');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
const _multerStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `proof-${req.params.id}-${Date.now()}${ext}`);
  }
});
const _multerUpload = multer({
  storage: _multerStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files are allowed'));
  }
});

// ID photo upload storage
const idPhotoDir = path.join(__dirname, '../../uploads/id-photos');
if (!fs.existsSync(idPhotoDir)) fs.mkdirSync(idPhotoDir, { recursive: true });
const _idPhotoStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, idPhotoDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `id-${req.params.id}-${Date.now()}${ext}`);
  }
});
const _idPhotoUpload = multer({
  storage: _idPhotoStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files are allowed'));
  }
});

logToFile('✅ appointmentController loaded');

// Helper function to log audit actions
const logAudit = async (action, target, performedBy = 'System', performedByRole = 'system') => {
  try {
    const client = await pool.connect();
    await client.query(
      'INSERT INTO audit_logs (action, target, performed_by, performed_by_role) VALUES ($1, $2, $3, $4)',
      [action, target, performedBy, performedByRole]
    );
    client.release();
  } catch (err) {
    console.error("Audit log error:", err);
  }
};

const toYmd = (value) => {
  if (!value) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const raw = String(value).trim();
  const match = raw.match(/(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return null;
};

const PAYMENT_SENSITIVE_FIELDS = [
  'payment_amount',
  'payment_reference',
  'payment_status',
  'payment_deadline',
  'payment_screenshot'
];

const getRequestRole = (req) => String(req.headers['x-user-role'] || '').toLowerCase();

const buildUserDisplayName = (user = {}) => {
  return [user.first_name, user.middle_name, user.last_name, user.extension_name]
    .filter((part) => String(part || '').trim())
    .join(' ')
    .trim();
};

const resolveAuditActorFromRequest = async (req, fallbackName = 'System', fallbackRole = 'system') => {
  const headerRole = getRequestRole(req);
  const headerUserId = parseInt(req.headers['x-user-id'], 10);

  if (Number.isFinite(headerUserId) && headerUserId > 0) {
    try {
      const result = await pool.query(
        `SELECT first_name, middle_name, last_name, extension_name, role
           FROM users
          WHERE id = $1
          LIMIT 1`,
        [headerUserId]
      );

      if (result.rows.length > 0) {
        const user = result.rows[0];
        const resolvedName = buildUserDisplayName(user);
        return {
          name: resolvedName || fallbackName,
          role: String(user.role || headerRole || fallbackRole || 'system').toLowerCase(),
        };
      }
    } catch (err) {
      console.error('resolveAuditActorFromRequest error:', err.message);
    }
  }

  return {
    name: fallbackName,
    role: String(headerRole || fallbackRole || 'system').toLowerCase(),
  };
};

const isAdminActor = (req, performedByRole) => {
  const headerRole = getRequestRole(req);
  const bodyRole = String(performedByRole || '').toLowerCase();
  return headerRole === 'admin' || bodyRole === 'admin';
};

const hasPaymentMutationPayload = (body = {}) => {
  const keys = ['payment_amount', 'payment_reference', 'payment_status', 'payment_screenshot'];
  return keys.some((key) => Object.prototype.hasOwnProperty.call(body, key));
};

const getMissingStaffProfileFields = (user = {}) => {
  const missing = [];
  if (!String(user.contact_number || '').trim()) missing.push('contact number');
  if (!String(user.gender || '').trim()) missing.push('gender');
  if (!user.birthday) missing.push('birthday');
  if (!String(user.address || '').trim()) missing.push('address');
  return missing;
};

const resolveStaffActorForProcessing = async (client, req, performedByName, performedByRole) => {
  const headerRole = getRequestRole(req);
  const headerUserId = parseInt(req.headers['x-user-id'], 10);
  const bodyRole = String(performedByRole || '').toLowerCase();
  const candidateRoles = [headerRole, bodyRole].filter((r) => r === 'admin' || r === 'registrar');

  if (Number.isFinite(headerUserId) && headerUserId > 0) {
    const byId = await client.query(
      `SELECT id, role, contact_number, gender, birthday, address
         FROM users
        WHERE id = $1
        LIMIT 1`,
      [headerUserId]
    );
    if (byId.rows.length > 0) {
      const user = byId.rows[0];
      const role = String(user.role || '').toLowerCase();
      if (role === 'admin' || role === 'registrar') {
        return user;
      }
    }
  }

  const normalizedName = String(performedByName || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!normalizedName || candidateRoles.length === 0) {
    return null;
  }

  const byName = await client.query(
    `SELECT id, role, contact_number, gender, birthday, address
       FROM users
      WHERE lower(role) = ANY($2::text[])
        AND $1 = ANY (ARRAY[
          lower(regexp_replace(concat_ws(' ', first_name, middle_name, last_name, extension_name), '\\s+', ' ', 'g')),
          lower(regexp_replace(concat_ws(' ', first_name, last_name, extension_name), '\\s+', ' ', 'g')),
          lower(regexp_replace(concat_ws(' ', first_name, last_name), '\\s+', ' ', 'g'))
        ])
      LIMIT 1`,
    [normalizedName, candidateRoles]
  );

  return byName.rows[0] || null;
};

const sanitizeAppointmentForAdmin = (appointment) => {
  if (!appointment || typeof appointment !== 'object') return appointment;
  const sanitized = { ...appointment };
  PAYMENT_SENSITIVE_FIELDS.forEach((field) => {
    delete sanitized[field];
  });
  return sanitized;
};

// Helper function to generate time slots

const generateTimeSlots = () => {
  const slots = [];
  // Morning slots: 8:30 AM - 12:00 PM (10-minute intervals)
  for (let hour = 8; hour <= 11; hour++) {
    for (let minute = 0; minute < 60; minute += 10) {
      if (hour === 8 && minute < 30) continue; // Start at 8:30
      const time = `${hour}:${minute.toString().padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`;
      slots.push(time);
    }
  }
  // Add 12:00 PM
  slots.push('12:00 PM');
  
  // Afternoon slots: 1:30 PM - 4:30 PM (10-minute intervals)
  for (let hour = 13; hour <= 16; hour++) {
    for (let minute = 0; minute < 60; minute += 10) {
      if (hour === 13 && minute < 30) continue; // Start at 1:30
      const displayHour = hour > 12 ? hour - 12 : hour;
      const time = `${displayHour}:${minute.toString().padStart(2, '0')} PM`;
      slots.push(time);
    }
  }
  // Insert a 10-minute buffer after every 3 bookable slots (every 4th slot is skipped).
  // This gives the registrar breathing room between groups of students.
  return slots.filter((_, i) => (i + 1) % 4 !== 0);
};

// Initialize time slots for a specific date in PostgreSQL
const initializeTimeSlotsInDB = async (date) => {
  const client = await pool.connect();
  try {
    // Check if slots already exist for this date
    const existing = await client.query(
      'SELECT COUNT(*) as count FROM time_slots WHERE slot_date = $1',
      [date]
    );
    
    if (parseInt(existing.rows[0].count) > 0) {
      return; // Slots already initialized
    }
    
    // Generate and insert all time slots for the date
    const slots = generateTimeSlots();
    
    for (const time of slots) {
      await client.query(
        'INSERT INTO time_slots (slot_date, slot_time, available, booked_by, appointment_id) VALUES ($1, $2, $3, $4, $5)',
        [date, time, true, null, null]
      );
    }
    
    console.log(`Initialized ${slots.length} time slots for ${date}`);
  } finally {
    client.release();
  }
};

// Get time slots from PostgreSQL
const getTimeSlotsFromDB = async (date) => {
  const client = await pool.connect();
  try {
    // Ensure slots are initialized
    await initializeTimeSlotsInDB(date);
    
    // Fetch all slots for the date
    const result = await client.query(
      'SELECT slot_time, available, booked_by, appointment_id FROM time_slots WHERE slot_date = $1 ORDER BY slot_time',
      [date]
    );
    
    return result.rows.map(row => ({
      time: row.slot_time,
      available: row.available === true,
      booked_by: row.booked_by,
      appointment_id: row.appointment_id
    }));
  } finally {
    client.release();
  }
};

// Book a time slot in PostgreSQL
const bookTimeSlotInDB = async (date, time, appointmentId, username) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    // Check if slot is available
    const result = await client.query(
      'SELECT available FROM time_slots WHERE slot_date = $1 AND slot_time = $2 FOR UPDATE',
      [date, time]
    );
    
    if (result.rows.length === 0) {
      await client.query('ROLLBACK');
      return { success: false, message: 'Time slot not found' };
    }
    
    if (result.rows[0].available === false) {
      await client.query('ROLLBACK');
      return { success: false, message: 'Time slot already booked' };
    }
    
    // Book the slot
    await client.query(
      'UPDATE time_slots SET available = false, booked_by = $1, appointment_id = $2 WHERE slot_date = $3 AND slot_time = $4',
      [username, appointmentId, date, time]
    );
    
    await client.query('COMMIT');
    return { success: true, message: 'Time slot booked successfully' };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

// Release a time slot in PostgreSQL
const releaseTimeSlotInDB = async (date, time) => {
  const client = await pool.connect();
  try {
    await client.query(
      'UPDATE time_slots SET available = true, booked_by = NULL, appointment_id = NULL WHERE slot_date = $1 AND slot_time = $2',
      [date, time]
    );
    return { success: true, message: 'Time slot released successfully' };
  } finally {
    client.release();
  }
};

// Simple PostgreSQL connection helper
const getConnection = async () => {
  const { Client } = require('pg');
  const client = new Client({
    host: process.env.PG_HOST || '127.0.0.1',
    port: process.env.PG_PORT || 5432,
    user: process.env.PG_USER || 'postgres',
    password: process.env.PG_PASSWORD || 'postgres',
    database: process.env.PG_DATABASE || 'registrar_system_pg',
    connectionTimeoutMillis: 10000,
  });
  await client.connect();
  return client;
};

// Get appointments from PostgreSQL
exports.getAppointments = async (req, res) => {
  let client;
  try {
    console.log('[APPOINTMENTS] GET /api/appointments');
    client = await getConnection();
    
    const result = await client.query(`
      SELECT a.*,
        COALESCE((
          SELECT json_agg(json_build_object(
            'id', ad.id, 'document_type_id', ad.document_type_id,
            'document_name', ad.document_name, 'price', ad.price, 'doc_status', ad.doc_status
          ) ORDER BY ad.id)
          FROM appointment_documents ad WHERE ad.appointment_id = a.id
        ), '[]'::json) AS document_items
      FROM appointments a
      ORDER BY a.created_at DESC LIMIT 100
    `);
    
    console.log(`[APPOINTMENTS] Found ${result.rows.length} appointments`);
    const role = getRequestRole(req);
    if (role === 'admin') {
      return res.json(result.rows.map(sanitizeAppointmentForAdmin));
    }
    res.json(result.rows);
  } catch (err) {
    console.error('[APPOINTMENTS ERROR]', err.message);
    res.status(500).json({ error: err.message });
  } finally {
    if (client) {
      await client.end().catch(e => console.error('[DISCONNECT ERROR]', e.message));
    }
  }
};

// Get appointments by user ID from PostgreSQL
exports.getAppointmentsByUser = async (req, res) => {
  const { userId } = req.params;
  let client;
  try {
    console.log(`[APPOINTMENTS] GET /api/appointments/user/${userId}`);
    client = await getConnection();
    
    // Get user info first to find their username
    const userResult = await client.query(
      'SELECT email, id_number, first_name, middle_name, last_name, extension_name FROM users WHERE id = $1',
      [userId]
    );
    
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    const user = userResult.rows[0];
    
    // Trim all name fields to avoid extra-space mismatches (DB may store trailing spaces)
    const firstName     = (user.first_name     || '').trim();
    const middleName    = (user.middle_name    || '').trim();
    const lastName      = (user.last_name      || '').trim();
    const extensionName = (user.extension_name || '').trim();
    
    // Build full name with middle name
    const fullNameWithMiddle = [
      firstName,
      middleName,
      lastName
    ].filter(Boolean).join(' ');
    
    // Build full name WITHOUT middle name (common in legacy appointments)
    const fullNameWithoutMiddle = [
      firstName,
      lastName
    ].filter(Boolean).join(' ');

    // Build full name WITH extension (e.g. "John Doe Jr.")
    const fullNameWithExtension = [
      firstName,
      middleName,
      lastName,
      extensionName
    ].filter(Boolean).join(' ');

    // Build full name without middle but with extension
    const fullNameNoMiddleWithExtension = [
      firstName,
      lastName,
      extensionName
    ].filter(Boolean).join(' ');
    
    // Match strictly by user_id to prevent same-name users seeing each other's appointments.
    // All appointments created via app/web have user_id set.
    const result = await client.query(
      `SELECT a.*,
        COALESCE((
          SELECT json_agg(json_build_object(
            'id', ad.id, 'document_type_id', ad.document_type_id,
            'document_name', ad.document_name, 'price', ad.price, 'doc_status', ad.doc_status
          ) ORDER BY ad.id)
          FROM appointment_documents ad WHERE ad.appointment_id = a.id
        ), '[]'::json) AS document_items
       FROM appointments a
       WHERE a.user_id = $1
       ORDER BY a.created_at DESC`,
      [parseInt(userId)]
    );
    
    console.log(`[APPOINTMENTS] Found ${result.rows.length} appointments for user ${userId}`);
    res.json(result.rows);
  } catch (err) {
    console.error('[APPOINTMENTS ERROR]', err.message);
    res.status(500).json({ error: err.message });
  } finally {
    if (client) {
      await client.end().catch(e => console.error('[DISCONNECT ERROR]', e.message));
    }
  }
};



// Delete appointment
// Delete ALL appointments and reset the ID sequence back to 1
exports.deleteAllAppointments = async (req, res) => {
  try {
    const actor = await resolveAuditActorFromRequest(req, 'Admin', 'admin');
    const client = await pool.connect();
    const countResult = await client.query('SELECT COUNT(*) as total FROM appointments');
    const total = parseInt(countResult.rows[0].total);

    await client.query('DELETE FROM appointments');
    await client.query("SELECT setval('appointments_id_seq', 1, false)");
    client.release();

    await logAudit('APPOINTMENTS_CLEARED', `All ${total} appointment(s) deleted and ID reset to 1`, actor.name, actor.role);
    res.json({ success: true, message: `Deleted ${total} appointment(s). ID sequence reset to 1.` });
  } catch (err) {
    console.error('Delete All Error:', err);
    res.status(500).json({ error: 'Failed to delete all appointments' });
  }
};

exports.deleteAppointment = async (req, res) => {
  const { id } = req.params;
  try {
    const actor = await resolveAuditActorFromRequest(req, 'Admin', 'admin');
    const client = await pool.connect();
    
    // Get appointment info for audit log before deleting
    const apptResult = await client.query(
      'SELECT username, purpose FROM appointments WHERE id = $1',
      [id]
    );
    
    // Delete the appointment
    await client.query('DELETE FROM appointments WHERE id = $1', [id]);
    client.release();
    
    // Log the deletion
    if (apptResult.rows.length > 0) {
      const appt = apptResult.rows[0];
      await logAudit('APPOINTMENT_DELETED', `${appt.username} - ${appt.purpose}`, actor.name, actor.role);
    }
    
    res.json({ success: true, message: "Appointment deleted successfully" });
  } catch (err) {
    console.error("Delete Error:", err);
    res.status(500).json({ error: "Failed to delete record" });
  }
};


// Create appointment
exports.createAppointment = async (req, res) => {
  console.log("Received request body:", req.body);
  
  const { username, purpose, contact_number, reason, user_id, document_type_ids, student_id_number } = req.body;
  
  // Validate required fields
  if (!username) {
    return res.status(400).json({ error: "Missing required fields: username is required" });
  }
  
  // Parse document_type_ids if provided (array of IDs)
  let docIds = [];
  if (document_type_ids) {
    if (Array.isArray(document_type_ids)) docIds = document_type_ids.map(Number);
    else if (typeof document_type_ids === 'string') {
      try { docIds = JSON.parse(document_type_ids).map(Number); } catch { docIds = []; }
    }
  }
  
  const client = await pool.connect();
  try {
    await ensureDocumentSchema();
    await client.query('BEGIN');

    // Block submission if user already has an active request
    if (user_id) {
      const activeCheck = await client.query(
        `SELECT id, purpose FROM appointments
         WHERE user_id = $1 AND status IN ('pending','approved','ready','for_claiming')
         LIMIT 1`,
        [user_id]
      );
      if (activeCheck.rows.length > 0) {
        await client.query('ROLLBACK');
        const existing = activeCheck.rows[0];
        return res.status(409).json({
          error: `You already have an active request in progress ("${existing.purpose}"). Please wait for it to be completed or cancelled before submitting a new one.`
        });
      }
    }

    let resolvedPurpose = purpose || '';
    let autoPaymentAmount = null;
    
    // If document_type_ids provided, fetch doc info and compute total
    if (docIds.length > 0) {
      const dtResult = await client.query(
        'SELECT id, name, price FROM document_types WHERE id = ANY($1) AND is_active = true',
        [docIds]
      );
      if (dtResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'No valid document types found' });
      }
      // Build purpose from doc names
      resolvedPurpose = dtResult.rows.map(r => r.name).join(', ');
      // Compute total price
      autoPaymentAmount = dtResult.rows.reduce((sum, r) => sum + parseFloat(r.price), 0).toFixed(2);
      
      // Insert appointment (with auto payment_amount)
      const apptResult = await client.query(
        `INSERT INTO appointments (user_id, username, purpose, contact_number, reason, status, payment_amount, student_id_number, created_at)
         VALUES ($1, $2, $3, $4, $5, 'pending', $6, $7, NOW()) RETURNING id, reference_number`,
        [user_id || null, username, resolvedPurpose, contact_number || '', reason || '', autoPaymentAmount, student_id_number || null]
      );
      const newId = apptResult.rows[0].id;
      const newReferenceNumber = apptResult.rows[0].reference_number || `UP-${String(newId).padStart(4, '0')}`;
      
      // Insert per-document tracking rows
      for (const doc of dtResult.rows) {
        await client.query(
          `INSERT INTO appointment_documents (appointment_id, document_type_id, document_name, price, doc_status)
           VALUES ($1, $2, $3, $4, 'pending')`,
          [newId, doc.id, doc.name, doc.price]
        );
      }
      
      await client.query('COMMIT');
      console.log('Appointment + doc items created, ID:', newId, 'docs:', resolvedPurpose, 'total:', autoPaymentAmount);

      const actor = await resolveAuditActorFromRequest(req, username || 'Guest', user_id ? 'student' : 'guest');
      await logAudit('APPOINTMENT_CREATED', `Appointment ${newReferenceNumber} - ${resolvedPurpose}`, actor.name, actor.role);

      // Send pending confirmation email (fire-and-forget)
      if (user_id) {
        try {
          const emailConn = await pool.connect();
          const userRow = await emailConn.query(
            `SELECT u.email, u.first_name, COALESCE(unp.status_updates, TRUE) AS status_updates
             FROM users u
             LEFT JOIN user_notification_preferences unp ON unp.user_id = u.id
             WHERE u.id = $1`,
            [user_id]
          );
          emailConn.release();
          if (userRow.rows.length > 0) {
            const { email, first_name, status_updates } = userRow.rows[0];
            if (status_updates !== false) {
              sendAppointmentStatusEmail(email, first_name, resolvedPurpose, 'pending', null)
                .catch(e => console.error('Pending email error:', e.message));
            } else {
              console.log(`[EMAIL PREF] Skipped pending email for user ${user_id} (status_updates=false)`);
            }
          }
        } catch (emailErr) {
          console.error('Pending email lookup error (non-fatal):', emailErr.message);
        }
      }

      return res.json({ success: true, id: newId, purpose: resolvedPurpose, payment_amount: autoPaymentAmount });
    }
    
    // Legacy path: plain purpose string
    if (!resolvedPurpose) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: "Missing required fields: purpose or document_type_ids required" });
    }
    const result = await client.query(
      'INSERT INTO appointments (user_id, username, purpose, contact_number, reason, status, student_id_number, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW()) RETURNING id, reference_number',
      [user_id || null, username, resolvedPurpose, contact_number || '', reason || '', 'pending', student_id_number || null]
    );
    await client.query('COMMIT');
    console.log("Appointment created successfully with ID:", result.rows[0].id);

    const actor = await resolveAuditActorFromRequest(req, username || 'Guest', user_id ? 'student' : 'guest');
    const createdReferenceNumber = result.rows[0].reference_number || `UP-${String(result.rows[0].id).padStart(4, '0')}`;
    await logAudit('APPOINTMENT_CREATED', `Appointment ${createdReferenceNumber} - ${resolvedPurpose}`, actor.name, actor.role);

    // Send pending confirmation email (fire-and-forget)
    if (user_id) {
      try {
        const emailConn = await pool.connect();
        const userRow = await emailConn.query(
          `SELECT u.email, u.first_name, COALESCE(unp.status_updates, TRUE) AS status_updates
           FROM users u
           LEFT JOIN user_notification_preferences unp ON unp.user_id = u.id
           WHERE u.id = $1`,
          [user_id]
        );
        emailConn.release();
        if (userRow.rows.length > 0) {
          const { email, first_name, status_updates } = userRow.rows[0];
          if (status_updates !== false) {
            sendAppointmentStatusEmail(email, first_name, resolvedPurpose, 'pending', null)
              .catch(e => console.error('Pending email error:', e.message));
          } else {
            console.log(`[EMAIL PREF] Skipped pending email for user ${user_id} (status_updates=false)`);
          }
        }
      } catch (emailErr) {
        console.error('Pending email lookup error (non-fatal):', emailErr.message);
      }
    }

    res.json({ success: true, id: result.rows[0].id });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error("Database error creating appointment:", err);
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
};



// Update appointment status
exports.updateStatus = async (req, res) => {
  const { id } = req.params;
  const { status, pickup_time, admin_comment, student_pickup_date, ready_date, clear_pickup, purpose,
          payment_amount, payment_reference, payment_status, payment_screenshot,
          performed_by_name, performed_by_role } = req.body;

  if (isAdminActor(req, performed_by_role) && hasPaymentMutationPayload(req.body)) {
    return res.status(403).json({
      error: 'Admins are not allowed to modify payment information.'
    });
  }

  if (isAdminActor(req, performed_by_role) && typeof status === 'string') {
    const blockedPaymentStatuses = ['payment_pending', 'payment_verified', 'payment_rejected'];
    if (blockedPaymentStatuses.includes(status.toLowerCase())) {
      return res.status(403).json({
        error: 'Admins are not allowed to change payment workflow statuses.'
      });
    }
  }
  
  console.log('UPDATE STATUS CALLED:', { id, status, pickup_time, student_pickup_date, ready_date, clear_pickup, purpose });
  console.log('FULL REQUEST BODY:', req.body);

  
  try {
    const client = await pool.connect();

    const headerRole = getRequestRole(req);
    const bodyRole = String(performed_by_role || '').toLowerCase();
    const isStaffActor = ['admin', 'registrar'].includes(headerRole) || ['admin', 'registrar'].includes(bodyRole);
    if (isStaffActor) {
      const actorProfile = await resolveStaffActorForProcessing(client, req, performed_by_name, performed_by_role);
      if (!actorProfile) {
        client.release();
        return res.status(403).json({
          error: 'Unable to verify your staff profile. Please sign in again and complete your profile first.'
        });
      }

      const missingFields = getMissingStaffProfileFields(actorProfile);
      if (missingFields.length > 0) {
        client.release();
        return res.status(403).json({
          error: `Please complete your profile before processing requests. Missing: ${missingFields.join(', ')}.`
        });
      }
    }

    const existingRow = await client.query(
      `SELECT id, user_id, status, ready_date, payment_amount, payment_status,
              student_pickup_date, pickup_time, reference_number
         FROM appointments
        WHERE id = $1`,
      [id]
    );
    if (existingRow.rows.length === 0) {
      client.release();
      return res.status(404).json({ error: 'Appointment not found' });
    }
    const existingAppt = existingRow.rows[0];
    const appointmentRef = existingAppt.reference_number || `UP-${String(id).padStart(4, '0')}`;
    const existingReadyYmd = toYmd(existingAppt.ready_date);
    const requestedReadyYmd = toYmd(ready_date);
    const requestedPickupYmd = toYmd(student_pickup_date);
    const effectiveReadyYmd = requestedReadyYmd || existingReadyYmd;
    const previousStatus = String(existingAppt.status || '').toLowerCase();
    const requestedStatus = status !== undefined ? String(status || '').toLowerCase() : previousStatus;
    const statusChanged = status !== undefined && requestedStatus !== previousStatus;
    const previousPaymentAmount = Number(existingAppt.payment_amount || 0);
    const previousPaymentStatus = String(existingAppt.payment_status || '').toLowerCase();
    const hadBookedPickup = !!existingAppt.student_pickup_date && !!existingAppt.pickup_time;
    const previousBookedDateYmd = toYmd(existingAppt.student_pickup_date);
    const previousBookedTime = existingAppt.pickup_time;
    // One-time reschedule rule:
    // once availability has already been set and the request is beyond pending,
    // any further ready_date change counts as the single allowed reschedule.
    // This also applies before pickup booking, so ready_date cannot be changed unlimited times.
    const isLifecycleReschedule = previousStatus !== 'pending';
    const readyDateChanged = !!requestedReadyYmd && !!existingReadyYmd && requestedReadyYmd !== existingReadyYmd && isLifecycleReschedule;

    // Registrar rule: availability date must be strictly after today.
    if (requestedReadyYmd) {
      const now = new Date();
      const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      if (requestedReadyYmd <= todayYmd) {
        client.release();
        return res.status(400).json({
          error: `Invalid availability date. It must be after today (${todayYmd}).`
        });
      }
    }
    if (requestedPickupYmd) {
      if (!effectiveReadyYmd) {
        client.release();
        return res.status(400).json({
          error: 'Cannot schedule pickup yet. The registrar must set an available date first.'
        });
      }
      if (requestedPickupYmd < effectiveReadyYmd) {
        client.release();
        return res.status(400).json({
          error: `Invalid pickup date. It must be on or after the available date (${effectiveReadyYmd}).`
        });
      }
    }

    // Build a dynamic SET clause — only include fields that were actually provided
    const setClauses = [];
    const params = [];
    let paramIndex = 0;
    let statusParamArrayIndex = -1;

    const addField = (col, val) => {
      paramIndex++;
      setClauses.push(`${col} = $${paramIndex}`);
      params.push(val);
    };

    if (status !== undefined) {
      addField('status', status);
      statusParamArrayIndex = params.length - 1;
    }
    if (purpose)                          addField('purpose',              purpose);
    if (pickup_time)                      addField('pickup_time',          pickup_time);
    if (admin_comment)                    addField('admin_comment',        admin_comment);
    if (student_pickup_date)              addField('student_pickup_date',  student_pickup_date);
    let numericPaymentAmount = null;
    if (payment_amount !== undefined && payment_amount !== null && payment_amount !== '') {
      numericPaymentAmount = parseFloat(payment_amount);
      addField('payment_amount', payment_amount);
    }
    if (payment_reference !== undefined) {
      const normalizedReference = String(payment_reference).trim();
      if (!/^\d+$/.test(normalizedReference)) {
        client.release();
        return res.status(400).json({
          error: 'Invalid reference number. Digits only (0-9).'
        });
      }
      if (!/^\d{11}$/.test(normalizedReference)) {
        client.release();
        return res.status(400).json({
          error: 'Invalid reference number. It must contain exactly 11 digits.'
        });
      }
      addField('payment_reference', normalizedReference);
    }
    if (payment_screenshot !== undefined) addField('payment_screenshot',   payment_screenshot);

    // Free-credentials trigger: registrar changed fee from paid -> free.
    const isPaymentWaivedTrigger =
      numericPaymentAmount !== null &&
      Number.isFinite(numericPaymentAmount) &&
      numericPaymentAmount <= 0 &&
      Number.isFinite(previousPaymentAmount) &&
      previousPaymentAmount > 0;

    // When payment transitions to required/pending with a positive amount, set a 24-hour deadline.
    const isPaymentPendingTrigger =
      numericPaymentAmount !== null &&
      Number.isFinite(numericPaymentAmount) &&
      numericPaymentAmount > 0 &&
      payment_status === 'pending' &&
      (previousPaymentStatus !== 'pending' || previousPaymentAmount <= 0);

    // Registrar rule: when payment is required (positive amount, not verified),
    // ready date must not be set yet.
    const isPaymentRequiredNow =
      numericPaymentAmount !== null &&
      Number.isFinite(numericPaymentAmount) &&
      numericPaymentAmount > 0 &&
      payment_status !== 'verified';

    // Registrar rule: when credentials are free (blank or 0), ready_date is required.
    if (isPaymentWaivedTrigger && !ready_date) {
      client.release();
      return res.status(400).json({
        error: 'ready_date is required when payment amount is blank or 0 (free credentials).'
      });
    }

    if (isPaymentWaivedTrigger) {
      // No payment required anymore; clear payment flow fields.
      setClauses.push('payment_status = NULL');
      setClauses.push('payment_deadline = NULL');
    } else if (payment_status !== undefined) {
      // Keep explicit payment_status only when not waived; avoids duplicate column assignment.
      addField('payment_status', payment_status);
    }

    if (isPaymentPendingTrigger) {
      const deadline = new Date(Date.now() + 24 * 60 * 60 * 1000);
      addField('payment_deadline', deadline.toISOString());
    }
    if (isPaymentRequiredNow) {
      // Remove availability date while payment is still pending.
      setClauses.push('ready_date = NULL');
    } else if (ready_date) {
      addField('ready_date', ready_date);
    }
    if (performed_by_name)                addField('processed_by_name',    performed_by_name);

    // Reschedule guardrails:
    // 1) Allow only one availability reschedule per appointment.
    // 2) If student already booked, release the old slot and clear pickup fields so they can rebook.
    let didReschedule = false;
    let autoRescheduleNote = null;
    if (readyDateChanged) {
      const reschedCountResult = await client.query(
        `SELECT COUNT(*)::int AS count
           FROM audit_logs
          WHERE action = 'AVAILABILITY_RESCHEDULED' AND (target = $1 OR target = $2)`,
        [`Appointment ${appointmentRef}`, `Appointment #${id}`]
      );
      const rescheduleCount = Number(reschedCountResult.rows[0]?.count || 0);
      if (rescheduleCount >= 1) {
        client.release();
        return res.status(400).json({
          error: 'Availability date can only be rescheduled once for this request.'
        });
      }

      didReschedule = true;
      const oldDateForNote = existingReadyYmd
        ? new Date(`${existingReadyYmd}T00:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
        : null;
      const newDateForNote = requestedReadyYmd
        ? new Date(`${requestedReadyYmd}T00:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
        : null;
      autoRescheduleNote = oldDateForNote && newDateForNote
        ? `Availability rescheduled from ${oldDateForNote} to ${newDateForNote}.`
        : (newDateForNote ? `Availability rescheduled to ${newDateForNote}.` : 'Availability date was rescheduled by the registrar.');

      if (hadBookedPickup) {
        if (previousBookedDateYmd && previousBookedTime) {
          await releaseTimeSlotInDB(previousBookedDateYmd, previousBookedTime);
        }
        setClauses.push('student_pickup_date = NULL');
        setClauses.push('pickup_time = NULL');
        setClauses.push('date = NULL');
        setClauses.push('time = NULL');

        // Student must rebook after availability change.
        if (requestedStatus === 'ready' || requestedStatus === 'approved') {
          if (statusParamArrayIndex >= 0) {
            params[statusParamArrayIndex] = 'approved';
          } else {
            setClauses.push("status = 'approved'");
          }
        }
      }
    }

    // Keep a visible note trail for students on web/mobile even when registrar did not type one.
    if (didReschedule && !admin_comment && autoRescheduleNote) {
      addField('admin_comment', autoRescheduleNote);
    }

    // Clear student's booked pickup when registrar pushes availability date forward
    if (clear_pickup) {
      setClauses.push('student_pickup_date = NULL');
      setClauses.push('pickup_time = NULL');
      console.log('Clearing student_pickup_date and pickup_time');
    }

    // When marking as no_show: erase old pickup booking and wait for explicit for_claiming action.
    let noShowDeadlineFormatted = null;
    if (status === 'no_show') {
      setClauses.push('student_pickup_date = NULL');
      setClauses.push('pickup_time = NULL');
      // Do not start the 7-day countdown yet; it starts only when status becomes for_claiming.
      setClauses.push('claiming_deadline = NULL');
    }

    // When marking as for_claiming: always set a fresh 7-day claiming window from now.
    // This ensures the deadline is always visible regardless of prior status path.
    if (status === 'for_claiming') {
      const forClaimDeadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      addField('claiming_deadline', forClaimDeadline.toISOString());
    }

    if (setClauses.length === 0) {
      client.release();
      return res.status(400).json({ error: 'No fields to update' });
    }

    // Keep feed ordering and in-app "new update" detection accurate.
    // The mobile app filters notifications using appointment.updated_at.
    setClauses.push('updated_at = CURRENT_TIMESTAMP');

    paramIndex++;
    const sql = `UPDATE appointments SET ${setClauses.join(', ')} WHERE id = $${paramIndex}`;
    params.push(id);

    console.log('Final SQL:', sql);
    console.log('Final params:', params);
    
    const result = await client.query(sql, params);
    console.log('Update result:', result);
    console.log('Rows affected:', result.rowCount);
    
    // Verify the update by fetching the record
    const verifyResult = await client.query(
      'SELECT id, status, ready_date, date, time FROM appointments WHERE id = $1',
      [id]
    );
    console.log('Verification - Updated record:', verifyResult.rows[0]);
    
    client.release();

    // Log the action to audit_logs (fire-and-forget)
    if (status !== undefined) {
      const actorName = performed_by_name || 'System';
      const actorRole = performed_by_role || 'system';
      logAudit(
        `Appointment ${status.toUpperCase()}`,
        `Appointment ${appointmentRef}`,
        actorName,
        actorRole
      ).catch(() => {});
    }

    // Send email notification for meaningful transitions (fire-and-forget, non-blocking).
    // Important: avoid duplicate/confusing emails when payment is still pending.
    const effectivePaymentAmount = numericPaymentAmount !== null ? numericPaymentAmount : previousPaymentAmount;
    const effectivePaymentStatus = payment_status !== undefined
      ? String(payment_status || '').toLowerCase()
      : previousPaymentStatus;
    const suppressApprovedEmailForPendingPayment =
      requestedStatus === 'approved' &&
      Number.isFinite(effectivePaymentAmount) &&
      effectivePaymentAmount > 0 &&
      effectivePaymentStatus !== 'verified';

    const shouldSendStatusEmail =
      statusChanged &&
      ['approved', 'rejected', 'completed', 'cancelled', 'processing', 'payment_verified', 'for_claiming', 'no_show'].includes(requestedStatus) &&
      !(requestedStatus === 'approved' && isPaymentWaivedTrigger) &&
      !suppressApprovedEmailForPendingPayment;

    if (shouldSendStatusEmail || isPaymentPendingTrigger || isPaymentWaivedTrigger || didReschedule) {
      try {
        const emailClient = await pool.connect();
        const userInfo = await emailClient.query(
          `SELECT a.user_id, a.purpose, a.admin_comment, a.claiming_deadline,
                  u.email, u.first_name,
                  COALESCE(unp.status_updates, TRUE) AS status_updates,
                  COALESCE(unp.ready_pickup, TRUE) AS ready_pickup
           FROM appointments a
           JOIN users u ON a.user_id = u.id
           LEFT JOIN user_notification_preferences unp ON unp.user_id = u.id
           WHERE a.id = $1`,
          [id]
        );
        emailClient.release();
        if (userInfo.rows.length > 0) {
          const {
            user_id,
            purpose,
            admin_comment: dbComment,
            claiming_deadline: dbClaimingDeadline,
            email,
            first_name,
            status_updates,
            ready_pickup
          } = userInfo.rows[0];
          const canSendStatusUpdates = status_updates !== false;
          const canSendReadyPickup = ready_pickup !== false;
          const finalComment = admin_comment || dbComment;
          // Format claiming deadline (used for for_claiming window).
          const claimingDeadlineFormatted = dbClaimingDeadline
            ? new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(dbClaimingDeadline))
            : noShowDeadlineFormatted;

          // Status-change email
          if (shouldSendStatusEmail) {
            const canSendThisStatus = requestedStatus === 'for_claiming' ? canSendReadyPickup : canSendStatusUpdates;
            if (canSendThisStatus) {
              sendAppointmentStatusEmail(email, first_name, purpose, requestedStatus, finalComment, null, claimingDeadlineFormatted)
                .catch(e => console.error('Status email send error:', e.message));
            } else {
              console.log(`[EMAIL PREF] Skipped ${requestedStatus} email for user ${user_id}`);
            }
          }

          // Payment-pending email + in-app DB notification
          if (isPaymentPendingTrigger) {
            if (canSendStatusUpdates) {
              sendAppointmentStatusEmail(email, first_name, purpose, 'payment_pending', null, payment_amount)
                .catch(e => console.error('Payment pending email error:', e.message));
            } else {
              console.log(`[EMAIL PREF] Skipped payment_pending email for user ${user_id}`);
            }
            // Insert notification into notifications table so the student sees it in-app
            try {
              const notifClient = await pool.connect();
              const amtFormatted = `₱${parseFloat(payment_amount).toFixed(2)}`;
              await notifClient.query(
                `INSERT INTO notifications (user_id, message, type)
                 VALUES ($1, $2, $3)`,
                [
                  user_id,
                  `💳 Payment of ${amtFormatted} is required for your "${purpose}" request within 24 hours. If not submitted in time, your request will be automatically cancelled.`,
                  'payment'
                ]
              );
              notifClient.release();
            } catch (nErr) {
              console.error('Notification insert error (non-fatal):', nErr.message);
            }
          }

          // Payment-waived email + in-app DB notification
          if (isPaymentWaivedTrigger) {
            if (canSendStatusUpdates) {
              sendAppointmentStatusEmail(email, first_name, purpose, 'payment_waived', null, 0)
                .catch(e => console.error('Payment waived email error:', e.message));
            } else {
              console.log(`[EMAIL PREF] Skipped payment_waived email for user ${user_id}`);
            }
            try {
              const notifClient = await pool.connect();
              await notifClient.query(
                `INSERT INTO notifications (user_id, message, type)
                 VALUES ($1, $2, $3)`,
                [
                  user_id,
                  `🎉 Good news! Your "${purpose}" request is now FREE. No payment is required anymore, and you can now book your date and time.`,
                  'payment'
                ]
              );
              notifClient.release();
            } catch (nErr) {
              console.error('Payment waived notification insert error (non-fatal):', nErr.message);
            }
          }

          // Availability-rescheduled email + in-app DB notification
          if (didReschedule) {
            const rescheduleComment = autoRescheduleNote || 'Availability date updated by the registrar.';

            if (canSendStatusUpdates) {
              sendAppointmentStatusEmail(email, first_name, purpose, 'availability_rescheduled', rescheduleComment, null)
                .catch(e => console.error('Availability reschedule email error:', e.message));
            } else {
              console.log(`[EMAIL PREF] Skipped availability_rescheduled email for user ${user_id}`);
            }

            try {
              const reschedNotifClient = await pool.connect();
              const rebookLine = hadBookedPickup
                ? ' Your previous pickup schedule was cleared. Please rebook your date and time in DigiReg.'
                : '';
              await reschedNotifClient.query(
                `INSERT INTO notifications (user_id, message, type)
                 VALUES ($1, $2, $3)`,
                [
                  user_id,
                  `📅 ${rescheduleComment}${rebookLine}`,
                  'appointment'
                ]
              );
              reschedNotifClient.release();
            } catch (nErr) {
              console.error('Reschedule notification insert error (non-fatal):', nErr.message);
            }
          }

          // No-show in-app notification (countdown starts only after registrar marks for claiming)
          if (status?.toLowerCase() === 'no_show') {
            try {
              const noShowNotifClient = await pool.connect();
              await noShowNotifClient.query(
                `INSERT INTO notifications (user_id, message, type)
                 VALUES ($1, $2, $3)`,
                [
                  user_id,
                  `🏫 You were marked as no-show for "${purpose}". Please wait for the registrar to mark it as for claiming before the 7-day auto-cancel countdown starts.`,
                  'no_show'
                ]
              );
              noShowNotifClient.release();
            } catch (nErr) {
              console.error('No-show notification insert error (non-fatal):', nErr.message);
            }
          }
        }
      } catch (emailErr) {
        console.error('Email notification lookup error (non-fatal):', emailErr.message);
      }
    }

    // Persist one-time reschedule audit marker after successful update.
    if (didReschedule) {
      await logAudit(
        'AVAILABILITY_RESCHEDULED',
        `Appointment ${appointmentRef}`,
        performed_by_name || 'System',
        performed_by_role || 'system'
      ).catch(() => {});
    }

    res.json({ success: true, updated: verifyResult.rows[0] });

  } catch (err) {
    console.error('Update error:', err);
    res.status(500).json({ error: err.message });
  }
};



// Get appointment by ID
exports.getAppointmentById = async (req, res) => {
  const { id } = req.params;
  try {
    const client = await pool.connect();
    const result = await client.query(
      `SELECT a.*,
        COALESCE((
          SELECT json_agg(json_build_object(
            'id', ad.id, 'document_type_id', ad.document_type_id,
            'document_name', ad.document_name, 'price', ad.price, 'doc_status', ad.doc_status
          ) ORDER BY ad.id)
          FROM appointment_documents ad WHERE ad.appointment_id = a.id
        ), '[]'::json) AS document_items
       FROM appointments a WHERE a.id = $1`,
      [id]
    );
    client.release();
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Appointment not found' });
    }
    
    const role = getRequestRole(req);
    if (role === 'admin') {
      return res.json(sanitizeAppointmentForAdmin(result.rows[0]));
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Cancel appointment
exports.cancelAppointment = async (req, res) => {
  const { id } = req.params;
  try {
    const client = await pool.connect();
    
    // Check if appointment exists and can be cancelled (pending, null, or empty status)
    const result = await client.query(
      'SELECT status FROM appointments WHERE id = $1',
      [id]
    );
    
    if (result.rows.length === 0) {
      client.release();
      return res.status(404).json({ success: false, message: "Appointment not found." });
    }
    
    const status = result.rows[0].status;
    // Allow cancellation for pending, approved, or ready status
    const cancellableStatuses = ['pending', 'approved', 'ready'];
    if (status && !cancellableStatuses.includes(status)) {
      client.release();
      return res.status(400).json({ success: false, message: "Appointment cannot be cancelled at this stage." });
    }
    
    // Delete the appointment
    await client.query('DELETE FROM appointments WHERE id = $1', [id]);
    client.release();
    
    res.json({ success: true, message: "Appointment cancelled successfully." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};


// Get available time slots (from PostgreSQL)
exports.getAvailableTimeSlots = async (req, res) => {
  const { date } = req.params;
  try {
    const slots = await getTimeSlotsFromDB(date);
    res.json({ date, slots, source: 'database' });
  } catch (err) {
    console.error('Error fetching time slots:', err);
    res.status(500).json({ error: err.message });
  }
};

// Initialize time slots endpoint
exports.initializeTimeSlots = async (req, res) => {
  const { date } = req.body;
  try {
    await initializeTimeSlotsInDB(date);
    res.json({ success: true, message: `Time slots initialized for ${date}` });
  } catch (err) {
    console.error('Error initializing time slots:', err);
    res.status(500).json({ error: err.message });
  }
};

// Book time slot endpoint
exports.bookTimeSlot = async (req, res) => {
  const { date, time, appointment_id, username } = req.body;
  
  // Validate required fields
  if (!date || !time || !appointment_id) {
    return res.status(400).json({ success: false, error: "Missing required fields: date, time, and appointment_id are required" });
  }
  
  try {
    // Guard: refuse booking if appointment is already ready / completed
    const guardClient = await pool.connect();
    let appointmentRow;
    try {
      const statusRow = await guardClient.query(
        'SELECT status, ready_date, payment_amount, payment_status FROM appointments WHERE id = $1',
        [appointment_id]
      );
      appointmentRow = statusRow.rows[0];
    } finally {
      guardClient.release();
    }
    if (!appointmentRow) {
      return res.status(404).json({ success: false, error: 'Appointment not found.' });
    }
    const currentStatus = appointmentRow.status;
    if (currentStatus === 'ready' || currentStatus === 'completed' || currentStatus === 'rejected' || currentStatus === 'no_show') {
      return res.status(400).json({
        success: false,
        error: `Appointment is already ${currentStatus}. Cannot book again.`
      });
    }

    const readyYmd = toYmd(appointmentRow.ready_date);
    const bookingYmd = toYmd(date);
    if (!readyYmd) {
      return res.status(400).json({
        success: false,
        error: 'Cannot book yet. The registrar has not set the available date.'
      });
    }
    if (!bookingYmd || bookingYmd < readyYmd) {
      return res.status(400).json({
        success: false,
        error: `Cannot book before the available date (${readyYmd}).`
      });
    }

    const paymentAmount = Number(appointmentRow.payment_amount || 0);
    if (Number.isFinite(paymentAmount) && paymentAmount > 0 && appointmentRow.payment_status !== 'verified') {
      return res.status(400).json({
        success: false,
        error: 'Payment must be verified before booking is allowed.'
      });
    }

    // Book the time slot
    const result = await bookTimeSlotInDB(date, time, appointment_id, username);
    
    // On successful slot booking, atomically update ALL booking fields in the
    // appointments row in one query so there is never a window where
    // student_pickup_date is set but status is still pending/approved.
    if (result.success) {
      const client = await pool.connect();
      try {
        await client.query(
          `UPDATE appointments
             SET date                = $1,
                 time                = $2,
                 status              = 'ready',
                 student_pickup_date = $3,
                 pickup_time         = $4
           WHERE id = $5`,
          [date, time, date, time, appointment_id]
        );
        console.log(`Updated appointment ${appointment_id}: date=${date}, time=${time}, status=ready, student_pickup_date=${date}, pickup_time=${time}`);
      } finally {
        client.release();
      }
    }
    
    if (result.success) {
      res.json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (err) {
    console.error('Error booking time slot:', err);
    res.status(500).json({ success: false, error: err.message });
  }
};





// Release time slot endpoint
exports.releaseTimeSlot = async (req, res) => {
  const { date, time } = req.body;
  try {
    const result = await releaseTimeSlotInDB(date, time);
    res.json(result);
  } catch (err) {
    console.error('Error releasing time slot:', err);
    res.status(500).json({ error: err.message });
  }
};

// Get booked slots for calendar view (from PostgreSQL)
exports.getBookedSlots = async (req, res) => {
  try {
    const client = await pool.connect();
    const result = await client.query(
      'SELECT slot_date, slot_time, booked_by FROM time_slots WHERE available = false ORDER BY slot_date, slot_time'
    );
    client.release();
    
    const bookedSlots = {};
    result.rows.forEach(row => {
      if (!bookedSlots[row.slot_date]) {
        bookedSlots[row.slot_date] = [];
      }
      bookedSlots[row.slot_date].push({
        time: row.slot_time,
        booked_by: row.booked_by
      });
    });
    
    res.json(bookedSlots);
  } catch (err) {
    console.error('Error fetching booked slots:', err);
    res.status(500).json({ error: err.message });
  }
};

// Get all document types
exports.getDocumentTypes = async (req, res) => {
  try {
    await ensureDocumentSchema();
    const client = await pool.connect();
    const result = await client.query(
      'SELECT id, name, price FROM document_types WHERE is_active = true ORDER BY id'
    );
    client.release();
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Get all document types (registrar/admin)
exports.getAllDocumentTypes = async (req, res) => {
  try {
    await ensureDocumentSchema();
    const client = await pool.connect();
    const result = await client.query(
      `SELECT id, name, price, is_active, created_at, updated_at
       FROM document_types
       ORDER BY is_active DESC, id ASC`
    );
    client.release();
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Create new document type (registrar/admin)
exports.createDocumentType = async (req, res) => {
  try {
    await ensureDocumentSchema();
    const name = String(req.body?.name || '').trim();
    const priceRaw = req.body?.price;
    const price = Number(priceRaw);

    if (!name) {
      return res.status(400).json({ success: false, message: 'Document name is required.' });
    }
    if (!Number.isFinite(price) || price < 0) {
      return res.status(400).json({ success: false, message: 'Price must be a valid non-negative number.' });
    }

    const client = await pool.connect();
    const result = await client.query(
      `INSERT INTO document_types (name, price, is_active, updated_at)
       VALUES ($1, $2, TRUE, NOW())
       RETURNING id, name, price, is_active, created_at, updated_at`,
      [name, price.toFixed(2)]
    );
    client.release();
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    if (String(err.message || '').includes('duplicate key value')) {
      return res.status(409).json({ success: false, message: 'A document type with that name already exists.' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
};

// Update document type (registrar/admin)
exports.updateDocumentType = async (req, res) => {
  try {
    await ensureDocumentSchema();
    const id = Number(req.params.id);
    const name = String(req.body?.name || '').trim();
    const priceRaw = req.body?.price;
    const price = Number(priceRaw);
    const isActive = req.body?.is_active;

    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid document type id.' });
    }

    if (!name && priceRaw === undefined && isActive === undefined) {
      return res.status(400).json({ success: false, message: 'Nothing to update.' });
    }

    const fields = [];
    const params = [];
    let idx = 1;

    if (name) {
      fields.push(`name = $${idx++}`);
      params.push(name);
    }
    if (priceRaw !== undefined) {
      if (!Number.isFinite(price) || price < 0) {
        return res.status(400).json({ success: false, message: 'Price must be a valid non-negative number.' });
      }
      fields.push(`price = $${idx++}`);
      params.push(price.toFixed(2));
    }
    if (isActive !== undefined) {
      fields.push(`is_active = $${idx++}`);
      params.push(Boolean(isActive));
    }

    fields.push('updated_at = NOW()');
    params.push(id);

    const client = await pool.connect();
    const result = await client.query(
      `UPDATE document_types
       SET ${fields.join(', ')}
       WHERE id = $${idx}
       RETURNING id, name, price, is_active, created_at, updated_at`,
      params
    );
    client.release();

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Document type not found.' });
    }

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    if (String(err.message || '').includes('duplicate key value')) {
      return res.status(409).json({ success: false, message: 'A document type with that name already exists.' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
};

// Soft-delete document type (registrar/admin)
exports.archiveDocumentType = async (req, res) => {
  try {
    await ensureDocumentSchema();
    const actor = await resolveAuditActorFromRequest(req, 'Registrar', 'registrar');
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid document type id.' });
    }

    const client = await pool.connect();
    const result = await client.query(
      `UPDATE document_types
       SET is_active = FALSE, updated_at = NOW()
       WHERE id = $1
       RETURNING id, name, price, is_active, created_at, updated_at`,
      [id]
    );
    client.release();

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Document type not found.' });
    }

    await logAudit(
      'DOCUMENT_TYPE_ARCHIVED',
      `${result.rows[0].name} (ID: ${result.rows[0].id})`,
      actor.name,
      actor.role
    );

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Hard-delete document type (registrar/admin)
exports.deleteDocumentType = async (req, res) => {
  try {
    await ensureDocumentSchema();
    const actor = await resolveAuditActorFromRequest(req, 'Registrar', 'registrar');
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid document type id.' });
    }

    const client = await pool.connect();
    try {
      const usageCheck = await client.query(
        'SELECT COUNT(*)::int AS count FROM appointment_documents WHERE document_type_id = $1',
        [id]
      );

      if ((usageCheck.rows[0]?.count || 0) > 0) {
        return res.status(409).json({
          success: false,
          message: 'Cannot delete this document type because it is already used in existing requests. Archive it instead.'
        });
      }

      const result = await client.query(
        `DELETE FROM document_types
         WHERE id = $1
         RETURNING id, name, price, is_active, created_at, updated_at`,
        [id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Document type not found.' });
      }

      await logAudit(
        'DOCUMENT_TYPE_DELETED',
        `${result.rows[0].name} (ID: ${result.rows[0].id})`,
        actor.name,
        actor.role
      );

      res.json({ success: true, data: result.rows[0] });
    } finally {
      client.release();
    }
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Update a single document item status (registrar)
exports.updateDocumentStatus = async (req, res) => {
  const { id, docId } = req.params;
  const { doc_status } = req.body;
  const VALID = ['pending', 'processing', 'ready'];
  if (!VALID.includes(doc_status)) {
    return res.status(400).json({ error: `Invalid doc_status. Must be one of: ${VALID.join(', ')}` });
  }
  try {
    const client = await pool.connect();
    const result = await client.query(
      'UPDATE appointment_documents SET doc_status = $1 WHERE id = $2 AND appointment_id = $3 RETURNING id',
      [doc_status, docId, id]
    );
    client.release();
    if (result.rowCount === 0) return res.status(404).json({ error: 'Document item not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Export helper for routes that need direct access
exports.getTimeSlotsFromCollection = async (req, res) => {
  const { date } = req.params;
  try {
    const slots = await getTimeSlotsFromDB(date);
    res.json({ date, slots, source: 'database' });
  } catch (err) {
    console.error('Error fetching time slots from collection:', err);
    res.status(500).json({ error: err.message });
  }
};

// Upload payment proof screenshot
exports.uploadPaymentProof = [
  _multerUpload.single('screenshot'),
  async (req, res) => {
    if (getRequestRole(req) === 'admin') {
      return res.status(403).json({ error: 'Admins are not allowed to upload payment proofs.' });
    }
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const { id } = req.params;
    const screenshotUrl = `/uploads/payment-proofs/${req.file.filename}`;
    try {
      const client = await pool.connect();
      await client.query(
        'UPDATE appointments SET payment_screenshot = $1 WHERE id = $2',
        [screenshotUrl, id]
      );
      client.release();
      res.json({ success: true, screenshot: screenshotUrl });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  }
];

// Upload student/guest ID photo
exports.uploadIdPhoto = [
  _idPhotoUpload.single('id_photo'),
  async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const { id } = req.params;
    const photoUrl = `/uploads/id-photos/${req.file.filename}`;
    try {
      const client = await pool.connect();
      await client.query(
        'UPDATE appointments SET id_photo_path = $1 WHERE id = $2',
        [photoUrl, id]
      );
      client.release();
      res.json({ success: true, id_photo_path: photoUrl });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  }
];