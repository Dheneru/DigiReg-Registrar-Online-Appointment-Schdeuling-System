const { pool } = require("../config/db");
const { sendPinEmail, sendEmailVerificationPin, sendPasswordResetConfirmation, sendAccountDeletionPinEmail, sendAccountApprovalEmail } = require("../config/email");
const { Client } = require('pg');
const bcrypt = require('bcryptjs');

const EMAIL_REGEX = /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

// Direct database connection helper
const getConnection = async () => {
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

// Helper function to generate random 6-digit PIN
const generatePin = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

const shouldExposeDemoPin = () => {
  if (String(process.env.EXPOSE_PIN_FOR_DEMO || '').toLowerCase() === 'true') return true;
  return String(process.env.NODE_ENV || '').toLowerCase() !== 'production';
};

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();
const normalizeContactNumber = (value) => String(value || '').replace(/\D/g, '');
const CONTACT_NUMBER_REGEX = /^\d{11}$/;

const getLocalTodayYmd = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const normalizeBirthdayInput = (value) => {
  if (value === undefined) {
    return { valid: true, normalized: undefined };
  }

  if (value === null) {
    return { valid: true, normalized: null };
  }

  const text = String(value).trim();
  if (!text) {
    return { valid: true, normalized: null };
  }

  let ymd = '';
  const ymdMatch = text.match(/^(\d{4}-\d{2}-\d{2})/);
  if (ymdMatch) {
    ymd = ymdMatch[1];
  } else {
    const parsed = new Date(text);
    if (Number.isNaN(parsed.getTime())) {
      return { valid: false, message: 'Invalid birthday format.' };
    }
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    ymd = `${y}-${m}-${d}`;
  }

  if (ymd > getLocalTodayYmd()) {
    return { valid: false, message: 'Birthday cannot be in the future.' };
  }

  return { valid: true, normalized: ymd };
};

const sanitizeUserForResponse = (userRow) => {
  if (!userRow || typeof userRow !== 'object') return userRow;
  const safeUser = { ...userRow };
  delete safeUser.password;
  return safeUser;
};

// Helper function to validate names (only letters, spaces, periods, and hyphens allowed)
const validateName = (name, fieldName, options = {}) => {
  const {
    required = false,
    minLength = null,
    maxLength = null,
  } = options;

  const normalized = String(name || '').trim();
  if (!normalized) {
    if (required) {
      return { valid: false, message: `${fieldName} is required` };
    }
    return { valid: true };
  }

  if (Number.isFinite(minLength) && normalized.length < minLength) {
    return { valid: false, message: `${fieldName} must be at least ${minLength} characters` };
  }

  if (Number.isFinite(maxLength) && normalized.length > maxLength) {
    return { valid: false, message: `${fieldName} must be at most ${maxLength} characters` };
  }

  const validNameRegex = /^[a-zA-Z\s\.\-]+$/;
  if (!validNameRegex.test(normalized)) {
    return { 
      valid: false, 
      message: `${fieldName} can only contain letters, spaces, periods (.), and hyphens (-)` 
    };
  }
  
  return { valid: true };
};

// Password policy: at least 8 chars, must contain at least one letter and one number,
// and may only use letters, numbers, and '@'.
const isValidAlphanumericPassword = (password) => {
  if (typeof password !== 'string') return false;
  return /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d@]{8,}$/.test(password);
};

// Helper function to log audit actions
const logAudit = async (action, target, performedBy = 'System', performedByRole = 'system') => {
  let client;
  try {
    client = await getConnection();
    await client.query(
      'INSERT INTO audit_logs (action, target, performed_by, performed_by_role) VALUES ($1, $2, $3, $4)',
      [action, target, performedBy, performedByRole]
    );
  } catch (err) {
    console.error("Audit log error:", err);
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const ensureNotificationPrefsTable = async (client) => {
  await client.query(`
    CREATE TABLE IF NOT EXISTS user_notification_preferences (
      user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      status_updates BOOLEAN NOT NULL DEFAULT TRUE,
      ready_pickup BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
};

const ensureForcePasswordColumn = async (client) => {
  await client.query(`
    ALTER TABLE users
    ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE
  `);
};

const ensureGuestDeletionPinsTable = async (client) => {
  await client.query(`
    CREATE TABLE IF NOT EXISTS guest_account_deletion_pins (
      id SERIAL PRIMARY KEY,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      pin VARCHAR(6) NOT NULL,
      pin_expires_at TIMESTAMPTZ NOT NULL,
      pin_verified BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
};

const login = async (req, res) => {
  const { identifier, password, role } = req.body;
  
  console.log("Login attempt:", { identifier, role, passwordLength: password ? password.length : 0 });
  
  let client;
  try {
    client = await getConnection();
    await ensureForcePasswordColumn(client);
    let user = null;
    
    if (role === "student") {
      // For students, identifier is id_number
      console.log("Querying student with id_number:", identifier);
      const result = await client.query(
        'SELECT * FROM users WHERE id_number = $1 AND role = $2 LIMIT 1',
        [identifier, role]
      );
      user = result.rows[0];
      console.log("Student query result:", user ? { id: user.id, email: user.email, role: user.role } : "No user found");
    } else if (role === "employee") {
      // For employees, check both admin and registrar roles using employee_number
      console.log("Querying employee with employee_number:", identifier);
      const result = await client.query(
        'SELECT * FROM users WHERE employee_number = $1 AND role IN ($2, $3) LIMIT 1',
        [identifier, "admin", "registrar"]
      );
      user = result.rows[0];
      console.log("Employee query result:", user ? { id: user.id, email: user.email, role: user.role, employee_number: user.employee_number } : "No user found");
    } else {
      // For others, identifier is email
      console.log("Querying guest with email:", identifier);
      const result = await client.query(
        'SELECT * FROM users WHERE email = $1 AND role = $2 LIMIT 1',
        [identifier, role]
      );
      user = result.rows[0];
      console.log("Guest query result:", user ? { id: user.id, email: user.email, role: user.role } : "No user found");
    }
    
    if (!user) {
      console.log("Login failed: User not found");
      return res.json({ success: false, message: "Invalid credentials" });
    }
    
    // Trim passwords to handle any whitespace issues
    const storedPassword = user.password ? user.password.trim() : '';
    const inputPassword = password ? password.trim() : '';
    
    // Compare hashed password
    const passwordMatch = await bcrypt.compare(inputPassword, storedPassword);
    
    console.log("Password check:", { 
      passwordMatch,
      storedPasswordLength: storedPassword.length, 
      inputPasswordLength: inputPassword.length
    });
    
    if (!passwordMatch) {
      console.log("Login failed: Password mismatch");
      return res.json({ success: false, message: "Invalid credentials" });
    }
    
    // Check if account is suspended
    if (user.is_active === 0 || user.is_active === false) {
      console.log("Login failed: Account suspended");
      return res.json({ success: false, message: "Your account has been suspended. Please contact the administrator." });
    }
    
    const isEmployee = user.role === "admin" || user.role === "registrar";
    if (!isEmployee && (user.is_approved === 0 || user.is_approved === false)) {
      return res.json({ success: false, message: "Account pending admin approval." });
    }
    
    res.json({
      success: true,
      user: {
        id: user.id,
        first_name: user.first_name,
        middle_name: user.middle_name || "",
        last_name: user.last_name,
        extension_name: user.extension_name || "",
        email: user.email,
        contact_number: user.contact_number || "",
        gender: user.gender || "",
        birthday: user.birthday || "",
        address: user.address || "",
        employee_number: user.employee_number || "",
        id_number: user.id_number || "",
        role: user.role,
        must_change_password: user.must_change_password === true,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ success: false, message: "Database error" });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

// Helper: generate the next sequential ID for a role
const generateNextId = async (client, role) => {
  const year = new Date().getFullYear();
  let prefix, column, likePattern;
  if (role === 'admin') {
    prefix = 'EMP-ADMIN-'; column = 'employee_number'; likePattern = 'EMP-ADMIN-%';
  } else if (role === 'registrar') {
    prefix = 'EMP-REG-'; column = 'employee_number'; likePattern = 'EMP-REG-%';
  } else {
    prefix = `STU-${year}-`; column = 'id_number'; likePattern = `STU-${year}-%`;
  }
  const result = await client.query(
    `SELECT ${column} FROM users WHERE ${column} LIKE $1 ORDER BY ${column} DESC LIMIT 1`,
    [likePattern]
  );
  let nextNum = 1;
  if (result.rows.length > 0) {
    const lastId = result.rows[0][column];
    const parts = lastId.split('-');
    const lastNum = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(lastNum)) nextNum = lastNum + 1;
  }
  return prefix + String(nextNum).padStart(4, '0');
};

// GET /api/auth/next-id/:role — returns the next auto-generated ID
const getNextEmployeeId = async (req, res) => {
  const { role } = req.params;
  if (!['admin', 'registrar', 'student'].includes(role)) {
    return res.status(400).json({ success: false, message: 'Invalid role' });
  }
  let client;
  try {
    client = await getConnection();
    const nextId = await generateNextId(client, role);
    res.json({ success: true, nextId });
  } catch (err) {
    console.error('Error generating next ID:', err);
    res.status(500).json({ success: false, message: 'Error generating ID' });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const register = async (req, res) => {
  const { first_name, middle_name, last_name, extension_name, email, password, role, id_number, employee_number, is_admin_created, email_verified, contact_number } = req.body;

  const normalizedEmail = normalizeEmail(email);
  const normalizedContactNumber = normalizeContactNumber(contact_number);

  if (!EMAIL_REGEX.test(normalizedEmail)) {
    return res.json({
      success: false,
      message: 'Invalid email format. Use letters, numbers, ., _, and - only.'
    });
  }

  if (!isValidAlphanumericPassword(password || '')) {
    return res.json({
      success: false,
      message: 'Password must be at least 8 characters, include at least one letter and one number, and use only letters, numbers, and @'
    });
  }

  if (normalizedContactNumber && !CONTACT_NUMBER_REGEX.test(normalizedContactNumber)) {
    return res.status(400).json({
      success: false,
      message: 'Mobile number must be exactly 11 digits.'
    });
  }
  
  // Validate names
  const firstNameValidation = validateName(first_name, "First name", { required: true, minLength: 3, maxLength: 50 });
  if (!firstNameValidation.valid) {
    return res.json({ success: false, message: firstNameValidation.message });
  }
  
  const middleNameValidation = validateName(middle_name, "Middle name", { minLength: 3, maxLength: 50 });
  if (!middleNameValidation.valid) {
    return res.json({ success: false, message: middleNameValidation.message });
  }
  
  const lastNameValidation = validateName(last_name, "Last name", { required: true, minLength: 3, maxLength: 50 });
  if (!lastNameValidation.valid) {
    return res.json({ success: false, message: lastNameValidation.message });
  }
  
  const extensionNameValidation = validateName(extension_name, "Extension name", { minLength: 3, maxLength: 5 });
  if (!extensionNameValidation.valid) {
    return res.json({ success: false, message: extensionNameValidation.message });
  }
  
  let client;
  try {
    client = await getConnection();
    
    // Check if email already exists
    const existing = await client.query(
      'SELECT id FROM users WHERE email = $1 LIMIT 1',
      [normalizedEmail]
    );
    
    if (existing.rows.length > 0) {
      return res.json({ success: false, message: 'Email is already in use' });
    }

    if (normalizedContactNumber) {
      const existingContact = await client.query(
        'SELECT id FROM users WHERE contact_number = $1 LIMIT 1',
        [normalizedContactNumber]
      );
      if (existingContact.rows.length > 0) {
        return res.status(409).json({ success: false, message: 'Mobile number is already in use.' });
      }
    }
    
    // Only trust admin-created registrations when header identity is an active admin in DB.
    let trustedAdminCreate = false;
    if (is_admin_created) {
      const headerRole = String(req.headers['x-user-role'] || '').toLowerCase();
      const headerUserId = parseInt(req.headers['x-user-id'], 10);
      if (headerRole === 'admin' && Number.isFinite(headerUserId) && headerUserId > 0) {
        const adminCheck = await client.query(
          'SELECT role, is_active FROM users WHERE id = $1 LIMIT 1',
          [headerUserId]
        );
        if (adminCheck.rows.length > 0) {
          const adminRow = adminCheck.rows[0];
          const active = adminRow.is_active === true || adminRow.is_active === 1 || adminRow.is_active === '1';
          trustedAdminCreate = String(adminRow.role || '').toLowerCase() === 'admin' && active;
        }
      }
    }

    const isApproved = trustedAdminCreate ? true : false;
    const performedBy = trustedAdminCreate ? 'Admin' : 'System';
    const auditAction = trustedAdminCreate ? `ACCOUNT_CREATED_BY_ADMIN_${(role || "guest").toUpperCase()}` : `REGISTRATION_REQUEST_${(role || "guest").toUpperCase()}`;
    
    // Hash password before storing
    const hashedPassword = await bcrypt.hash(password, 10);
    
    // Determine which ID field to use based on role
    // Students get id_number, employees (admin/registrar) get employee_number, guests get neither.
    const isStudentRole = role === 'student';
    const isEmployeeRole = role === 'admin' || role === 'registrar';
    const finalIdNumber = isStudentRole
      ? ((id_number && id_number.trim()) ? id_number.trim() : await generateNextId(client, 'student'))
      : null;
    const finalEmployeeNumber = isEmployeeRole
      ? ((employee_number && employee_number.trim()) ? employee_number.trim() : await generateNextId(client, role))
      : null;
    
    // Insert new user
    const result = await client.query(
      `INSERT INTO users (first_name, middle_name, last_name, extension_name, email, password, role, id_number, employee_number, contact_number, is_approved, is_active) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, true)
       RETURNING id`,
      [first_name, middle_name || "", last_name, extension_name || "", normalizedEmail, hashedPassword, role || "guest", finalIdNumber, finalEmployeeNumber, normalizedContactNumber || null, isApproved]
    );

    // Clean up email verification record after successful registration
    if (!is_admin_created && email) {
      await client.query(
        'DELETE FROM email_verifications WHERE email = $1',
        [normalizedEmail]
      ).catch(e => console.error('Failed to clean up email_verifications:', e.message));
    }

    // Log the registration
    await logAudit(auditAction, `${first_name} ${last_name}`, performedBy);
    
    const message = trustedAdminCreate
      ? "Account created successfully and automatically approved." 
      : "Registration successful! Your account is pending admin approval.";
    
    res.json({ 
      success: true, 
      id: result.rows[0].id,
      employee_number: finalEmployeeNumber,
      id_number: finalIdNumber,
      message: message 
    });
  } catch (err) {
    console.error("Registration error:", err);
    if (err && err.code === '23505') {
      if ((err.constraint || '').toLowerCase().includes('contact') || (err.detail || '').toLowerCase().includes('contact_number')) {
        return res.status(409).json({ success: false, message: 'Mobile number is already in use.' });
      }
      return res.json({ success: false, message: 'Email is already in use' });
    }
    res.status(500).json({ success: false, message: err.message || "Registration failed." });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

// Email verification PIN for guest registration
const requestEmailVerificationPin = async (req, res) => {
  const { email, first_name } = req.body;
  const normalizedEmail = normalizeEmail(email);
  
  if (!email || !first_name) {
    return res.status(400).json({ 
      success: false, 
      message: "Email and first name are required" 
    });
  }
  
  // Validate email format
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    return res.json({ success: false, message: "Invalid email format. Use letters, numbers, ., _, and - only." });
  }
  
  let client;
  try {
    client = await getConnection();
    
    // Check if email already exists
    const existing = await client.query(
      'SELECT id FROM users WHERE email = $1 LIMIT 1',
      [normalizedEmail]
    );
    
    if (existing.rows.length > 0) {
      return res.json({ success: false, message: 'Email is already in use' });
    }
    
    // Check for existing pending verification
    const existingVerify = await client.query(
      'SELECT id, pin, pin_expires_at FROM email_verifications WHERE email = $1 AND verified = $2 LIMIT 1',
      [normalizedEmail, false]
    );
    
    if (existingVerify.rows.length > 0) {
      const existingRecord = existingVerify.rows[0];
      const isStillValid = new Date(existingRecord.pin_expires_at) > new Date();

      // If there is already an active PIN, resend immediately instead of forcing
      // the user to wait. This improves demo reliability when inbox delivery lags.
      if (isStillValid && existingRecord.pin) {
        res.json({
          success: true,
          message: "PIN re-sent to your email. Please check your inbox (and spam folder).",
          expiresAt: existingRecord.pin_expires_at,
          ...(shouldExposeDemoPin() ? { debugPin: existingRecord.pin } : {}),
        });

        sendEmailVerificationPin(normalizedEmail, existingRecord.pin, first_name)
          .catch(emailError => console.error("Failed to resend verification email:", emailError));
        return;
      }

      // Delete expired verification so a fresh PIN can be issued.
      await client.query('DELETE FROM email_verifications WHERE id = $1', [existingRecord.id]);
    }
    
    // Generate 6-digit PIN
    const pin = generatePin();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes from now
    // Print PIN to terminal for admin/debug
    console.log(`[PIN] Email verification for ${email}: ${pin}`);

    // Create new verification record
    await client.query(
      'INSERT INTO email_verifications (email, pin, pin_expires_at, verified, first_name) VALUES ($1, $2, $3, $4, $5)',
      [normalizedEmail, pin, expiresAt, false, first_name]
    );
    
    // Respond immediately — don't block on SMTP
    res.json({
      success: true,
      message: "PIN sent to your email. Please check your inbox (and spam folder).",
      expiresAt: expiresAt,
      ...(shouldExposeDemoPin() ? { debugPin: pin } : {}),
    });

    // Send email in background (non-blocking)
    sendEmailVerificationPin(normalizedEmail, pin, first_name)
      .catch(emailError => console.error("Failed to send verification email:", emailError));
  } catch (err) {
    console.error("Email verification PIN request error:", err);
    res.status(500).json({ success: false, message: "Failed to process request: " + err.message });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const verifyEmailPin = async (req, res) => {
  const { email, pin } = req.body;
  
  if (!email || !pin) {
    return res.status(400).json({ 
      success: false, 
      message: "Email and PIN are required" 
    });
  }
  
  let client;
  try {
    client = await getConnection();
    
    // Get only active (unverified, unexpired) verification record
    const result = await client.query(
      'SELECT id, pin, pin_expires_at FROM email_verifications WHERE email = $1 AND verified = false LIMIT 1',
      [normalizeEmail(email)]
    );
    
    if (result.rows.length === 0) {
      return res.json({ success: false, message: "No active verification request found. Please request a new PIN." });
    }
    
    const verification = result.rows[0];
    
    // Check if PIN has expired
    if (new Date(verification.pin_expires_at) < new Date()) {
      return res.json({ success: false, message: "PIN has expired. Please request a new one." });
    }
    
    // Verify PIN — must match exactly
    if (verification.pin !== pin) {
      return res.json({ success: false, message: "Invalid PIN. Please check and try again." });
    }
    
    // Mark as verified
    await client.query(
      'UPDATE email_verifications SET verified = $1 WHERE id = $2',
      [true, verification.id]
    );
    
    res.json({ 
      success: true, 
      message: "Email verified successfully",
      verified: true
    });
  } catch (err) {
    console.error("Email PIN verification error:", err);
    res.status(500).json({ success: false, message: err.message || "Failed to verify PIN" });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const checkEmailAvailability = async (req, res) => {
  const normalizedEmail = normalizeEmail(req.query.email);

  if (!normalizedEmail) {
    return res.status(400).json({ success: false, exists: false, message: 'Email is required' });
  }

  if (!EMAIL_REGEX.test(normalizedEmail)) {
    return res.status(400).json({
      success: false,
      exists: false,
      message: 'Invalid email format. Use letters, numbers, ., _, and - only.'
    });
  }

  let client;
  try {
    client = await getConnection();
    const existing = await client.query('SELECT id FROM users WHERE email = $1 LIMIT 1', [normalizedEmail]);
    const exists = existing.rows.length > 0;
    return res.json({
      success: true,
      exists,
      message: exists ? 'Email is already in use' : 'Email is available'
    });
  } catch (err) {
    console.error('Check email error:', err);
    return res.status(500).json({ success: false, exists: false, message: 'Database error' });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const getPendingUsers = async (req, res) => {
  let client;
  try {
    client = await getConnection();
    const result = await client.query(
      `SELECT id, first_name, last_name, email, id_number, role, created_at 
       FROM users 
       WHERE is_approved = false ORDER BY created_at DESC`
    );
    
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const approveUser = async (req, res) => {
  const { id } = req.params;
  let client;
  try {
    client = await getConnection();
    
    // Get user info for audit log
    const userResult = await client.query(
      'SELECT first_name, last_name, email, personal_email, role FROM users WHERE id = $1',
      [id]
    );
    
    if (userResult.rows.length === 0) {
      throw new Error("User not found");
    }
    
    // Update user status
    await client.query(
      'UPDATE users SET is_approved = true WHERE id = $1',
      [id]
    );
    
    // Log the approval
    const user = userResult.rows[0];
    await logAudit("USER_APPROVED", `${user.first_name} ${user.last_name}`, 'Admin');

    const destinationEmail = user.personal_email || user.email;
    if (destinationEmail) {
      sendAccountApprovalEmail(destinationEmail, user.first_name || 'User', user.role)
        .catch((emailError) => console.error('Failed to send account approved email:', emailError.message));
    }
    
    res.json({ success: true });
  } catch (err) {
    console.error("Error approving user:", err);
    res.status(500).json({ success: false });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const declineUser = async (req, res) => {
  const { id } = req.params;
  let client;
  try {
    client = await getConnection();
    
    // Get user info for audit log before deleting
    const userResult = await client.query(
      'SELECT first_name, last_name FROM users WHERE id = $1',
      [id]
    );
    
    if (userResult.rows.length > 0) {
      const user = userResult.rows[0];
      await logAudit("USER_DECLINED", `${user.first_name} ${user.last_name}`, 'Admin');
    }
    
    // Delete the user
    await client.query('DELETE FROM users WHERE id = $1', [id]);
    
    res.json({ success: true, message: "Request declined and removed." });
  } catch (err) {
    console.error("Error declining user:", err);
    res.status(500).json({ success: false, message: "Error declining user." });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

// Password Reset Functions with PIN
const requestPasswordResetPin = async (req, res) => {
  const { identifier, idNumber, role, email } = req.body;
  // Use email as the primary identifier for all roles
  const userIdentifier = email || identifier;
  
  // Validate required fields
  if (!userIdentifier || !role) {
    return res.status(400).json({ 
      success: false, 
      message: "Missing required fields: email and role are required" 
    });
  }
  
  console.log("Request PIN received:", { identifier, idNumber, role, email, userIdentifier });
  
  let client;
  try {
    client = await getConnection();
    let user = null;
    
    // Find user by email, restricted to student and guest roles (the only roles
    // that can reset passwords via the app). The role sent by Android is unreliable
    // (hardcoded "guest") so we match on email + either role.
    const normalizedEmail = userIdentifier.toLowerCase().trim();
    console.log("Looking up user by email:", { email: normalizedEmail });
    const lookupResult = await client.query(
      "SELECT id, first_name, email, personal_email FROM users WHERE LOWER(email) = $1 AND role IN ('student','guest') AND is_approved = true LIMIT 1",
      [normalizedEmail]
    );
    user = lookupResult.rows[0];
    // For guests personal_email may differ from login email; prefer personal_email for delivery
    if (user && user.personal_email) {
      user.email = user.personal_email;
    }
    console.log("User lookup result:", user ? { id: user.id } : 'not found');

    if (!user) {
      throw new Error("User not found or email does not match the ID");
    }
    
    // Check for existing pending request with unexpired PIN
    console.log("Checking existing PIN request for user:", user.id);
    // Always delete any existing pending request for this user so they can
    // request a fresh PIN at any time (user may not have received the first email).
    await client.query(
      "DELETE FROM password_reset_requests WHERE user_id = $1 AND status = 'pending' AND pin_verified = false",
      [user.id]
    );
    
    // Generate 6-digit PIN
    const pin = generatePin();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes from now
    // Print PIN to terminal for admin/debug
    console.log(`[PIN] Password reset for user ${user.email}: ${pin}`);

    console.log("Creating PIN request:", { userId: user.id, pin, expiresAt });

    // Create new request with PIN
    const result = await client.query(
      'INSERT INTO password_reset_requests (user_id, status, reset_pin, pin_expires_at, pin_verified) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [user.id, 'pending', pin, expiresAt, false]
    );
    
    console.log("PIN request created, ID:", result.rows[0].id);
    
    // Respond immediately — don't block on SMTP
    res.json({ 
      success: true, 
      message: "PIN sent to your email. Please check your inbox (and spam folder).",
      requestId: result.rows[0].id,
      expiresAt: expiresAt,
      ...(shouldExposeDemoPin() ? { debugPin: pin } : {}),
    });

    // Send email in background (non-blocking)
    sendPinEmail(user.email, pin, user.first_name)
      .catch(emailError => console.error("Failed to send PIN email:", emailError));
  } catch (err) {
    console.error("Password reset PIN request error:", err);
    console.error("Error stack:", err.stack);
    res.status(500).json({ success: false, message: "Failed to process request: " + err.message });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const verifyPin = async (req, res) => {
  const { requestId, pin } = req.body;
  
  let client;
  try {
    client = await getConnection();
    
    // Get the request
    const result = await client.query(
      'SELECT id, user_id, reset_pin, pin_expires_at, pin_verified, status FROM password_reset_requests WHERE id = $1',
      [requestId]
    );
    
    if (result.rows.length === 0) {
      throw new Error("Invalid request");
    }
    
    const request = result.rows[0];
    
    // Check if already verified
    if (request.pin_verified) {
      return res.json({ success: true, message: "PIN already verified", verified: true });
    }
    
    // Check if request is still pending
    if (request.status !== 'pending') {
      throw new Error("Request is no longer valid");
    }
    
    // Check if PIN has expired
    if (new Date(request.pin_expires_at) < new Date()) {
      throw new Error("PIN has expired. Please request a new one.");
    }
    
    // Verify PIN
    if (request.reset_pin !== pin) {
      throw new Error("Invalid PIN");
    }
    
    // Mark PIN as verified
    await client.query(
      'UPDATE password_reset_requests SET pin_verified = $1 WHERE id = $2',
      [true, requestId]
    );
    
    res.json({ 
      success: true, 
      message: "PIN verified successfully",
      verified: true,
      userId: request.user_id
    });
  } catch (err) {
    console.error("PIN verification error:", err);
    res.status(500).json({ success: false, message: err.message || "Failed to verify PIN" });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

// Legacy function - kept for backward compatibility
const requestPasswordReset = async (req, res) => {
  const { identifier, role } = req.body;
  
  let client;
  try {
    client = await getConnection();
    let userId = null;
    
    if (role === "student") {
      const result = await client.query(
        'SELECT id FROM users WHERE id_number = $1 AND role = $2 LIMIT 1',
        [identifier, role]
      );
      if (result.rows.length > 0) userId = result.rows[0].id;
    } else if (role === "employee") {
      const result = await client.query(
        'SELECT id FROM users WHERE email = $1 AND (role = $2 OR role = $3) LIMIT 1',
        [identifier, "admin", "registrar"]
      );
      if (result.rows.length > 0) userId = result.rows[0].id;
    } else {
      const result = await client.query(
        'SELECT id FROM users WHERE email = $1 AND role = $2 LIMIT 1',
        [identifier, role]
      );
      if (result.rows.length > 0) userId = result.rows[0].id;
    }
    
    if (!userId) {
      throw new Error("User not found");
    }
    
    // Check for existing pending request
    const existing = await client.query(
      'SELECT id FROM password_reset_requests WHERE user_id = $1 AND status = $2 LIMIT 1',
      [userId, 'pending']
    );
    
    if (existing.rows.length > 0) {
      throw new Error("You already have a pending password reset request");
    }
    
    // Create new request
    await client.query(
      'INSERT INTO password_reset_requests (user_id, status) VALUES ($1, $2)',
      [userId, 'pending']
    );
    
    res.json({ success: true, message: "Password reset request submitted. Admin will review your request." });
  } catch (err) {
    console.error("Password reset request error:", err);
    res.status(500).json({ success: false, message: "Failed to submit request" });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const getPasswordResetRequests = async (req, res) => {
  let client;
  try {
    client = await getConnection();
    const result = await client.query(`
      SELECT pr.id, pr.status, pr.created_at, pr.user_id,
             u.first_name, u.last_name, u.email, u.id_number, u.role
      FROM password_reset_requests pr
      JOIN users u ON pr.user_id = u.id
      WHERE pr.status = 'pending'
      ORDER BY pr.created_at DESC
    `);
    
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const approvePasswordReset = async (req, res) => {
  const { id } = req.params;
  
  let client;
  try {
    client = await getConnection();
    
    // Get request info
    const reqResult = await client.query(
      'SELECT user_id FROM password_reset_requests WHERE id = $1',
      [id]
    );
    
    if (reqResult.rows.length === 0) {
      throw new Error("Request not found");
    }
    
    // Update request status
    await client.query(
      'UPDATE password_reset_requests SET status = $1 WHERE id = $2',
      ['approved', id]
    );
    
    // Get user info for audit log
    const userResult = await client.query(
      'SELECT first_name, last_name FROM users WHERE id = $1',
      [reqResult.rows[0].user_id]
    );
    
    if (userResult.rows.length > 0) {
      await logAudit("PASSWORD_RESET_APPROVED", `${userResult.rows[0].first_name} ${userResult.rows[0].last_name}`, 'Admin');
    }
    
    res.json({ success: true });
  } catch (err) {
    console.error("Error approving password reset:", err);
    res.status(500).json({ success: false });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const denyPasswordReset = async (req, res) => {
  const { id } = req.params;
  
  let client;
  try {
    client = await getConnection();
    await client.query(
      'UPDATE password_reset_requests SET status = $1 WHERE id = $2',
      ['denied', id]
    );
    
    res.json({ success: true });
  } catch (err) {
    console.error("Error denying password reset:", err);
    res.status(500).json({ success: false });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const checkPasswordResetStatus = async (req, res) => {
  const { identifier, role } = req.body;
  
  let client;
  try {
    client = await getConnection();
    let userId = null;
    
    if (role === "student") {
      const result = await client.query(
        'SELECT id FROM users WHERE id_number = $1 AND role = $2 LIMIT 1',
        [identifier, role]
      );
      if (result.rows.length > 0) userId = result.rows[0].id;
    } else if (role === "employee") {
      const result = await client.query(
        'SELECT id FROM users WHERE email = $1 AND (role = $2 OR role = $3) LIMIT 1',
        [identifier, "admin", "registrar"]
      );
      if (result.rows.length > 0) userId = result.rows[0].id;
    } else {
      const result = await client.query(
        'SELECT id FROM users WHERE email = $1 AND role = $2 LIMIT 1',
        [identifier, role]
      );
      if (result.rows.length > 0) userId = result.rows[0].id;
    }
    
    if (!userId) {
      throw new Error("User not found");
    }
    
    const result = await client.query(
      `SELECT id FROM password_reset_requests 
       WHERE user_id = $1 AND status = $2 
       ORDER BY created_at DESC LIMIT 1`,
      [userId, 'approved']
    );
    
    if (result.rows.length > 0) {
      res.json({ success: true, approved: true, requestId: result.rows[0].id });
    } else {
      res.json({ success: true, approved: false });
    }
  } catch (err) {
    console.error("Error checking password reset status:", err);
    res.status(500).json({ success: false, message: err.message });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const resetPassword = async (req, res) => {
  const { requestId, newPassword } = req.body;

  if (!newPassword || !isValidAlphanumericPassword(newPassword)) {
    return res.status(400).json({
      success: false,
      message: 'Password must be at least 8 characters, alphanumeric only, and include at least one letter and one number'
    });
  }
  
  let client;
  try {
    client = await getConnection();
    await ensureForcePasswordColumn(client);
    
    // Get request info
    const reqResult = await client.query(
      'SELECT user_id, status, pin_verified FROM password_reset_requests WHERE id = $1',
      [requestId]
    );
    
    if (reqResult.rows.length === 0) {
      throw new Error("Invalid request");
    }
    
    // Check if PIN is verified (new flow) or status is approved (old flow)
    if (!reqResult.rows[0].pin_verified && reqResult.rows[0].status !== 'approved') {
      throw new Error("PIN not verified or request not approved");
    }
    
    // Get user email for confirmation
    const userResult = await client.query(
      'SELECT first_name, last_name, email, personal_email FROM users WHERE id = $1',
      [reqResult.rows[0].user_id]
    );
    
    const user = userResult.rows[0];
    const emailToNotify = user.personal_email || user.email;
    
    // Update password (hash before saving)
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await client.query(
      'UPDATE users SET password = $1, must_change_password = FALSE WHERE id = $2',
      [hashedPassword, reqResult.rows[0].user_id]
    );
    
    // Mark request as completed
    await client.query(
      'UPDATE password_reset_requests SET status = $1 WHERE id = $2',
      ['completed', requestId]
    );
    
    // Log the action
    if (user) {
      await logAudit("PASSWORD_RESET_COMPLETED", `${user.first_name} ${user.last_name}`, 'System');
    }
    
    // Send confirmation email in background (non-blocking)
    sendPasswordResetConfirmation(emailToNotify, user.first_name)
      .catch(emailError => console.error("Failed to send confirmation email:", emailError));
    
    res.json({ success: true, message: "Password reset successfully" });
  } catch (err) {
    console.error("Reset password error:", err);
    res.status(500).json({ success: false, message: err.message || "Failed to reset password" });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const getProfile = async (req, res) => {
  const { id } = req.params;
  let client;
  try {
    client = await getConnection();
    const result = await client.query(
      'SELECT * FROM users WHERE id = $1',
      [id]
    );
    
    if (result.rows.length === 0) {
      return res.json({ success: false, message: "User not found" });
    }
    
    res.json({ success: true, user: sanitizeUserForResponse(result.rows[0]) });
  } catch (err) {
    console.error("Error getting profile:", err);
    res.status(500).json({ success: false, message: "Database error" });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const updateProfile = async (req, res) => {
  const { id } = req.params;
  const { contact_number, gender, birthday, address, password,
          first_name, middle_name, last_name, extension_name, email,
          id_number, employee_number } = req.body;
  let client;
  try {
    client = await getConnection();
    await ensureForcePasswordColumn(client);

    const targetUserId = parseInt(id, 10);
    const headerRole = String(req.headers['x-user-role'] || '').toLowerCase();
    const headerUserId = parseInt(req.headers['x-user-id'], 10);
    let isTrustedAdminActor = false;

    if (headerRole === 'admin' && Number.isFinite(headerUserId) && headerUserId > 0) {
      const adminCheck = await client.query(
        'SELECT role, is_active FROM users WHERE id = $1 LIMIT 1',
        [headerUserId]
      );
      if (adminCheck.rows.length > 0) {
        const adminRow = adminCheck.rows[0];
        const isActive = adminRow.is_active === true || adminRow.is_active === 1 || adminRow.is_active === '1';
        isTrustedAdminActor = String(adminRow.role || '').toLowerCase() === 'admin' && isActive;
      }
    }
    
    let setClauses = [];
    let params = [];
    let i = 1;

    const addField = (col, val) => { setClauses.push(`${col} = $${i++}`); params.push(val ?? null); };

    let normalizedContactNumber = null;
    if (contact_number !== undefined) {
      normalizedContactNumber = normalizeContactNumber(contact_number);
      if (normalizedContactNumber && !CONTACT_NUMBER_REGEX.test(normalizedContactNumber)) {
        return res.status(400).json({ success: false, message: 'Mobile number must be exactly 11 digits.' });
      }

      if (normalizedContactNumber) {
        const duplicateContact = await client.query(
          `SELECT id
             FROM users
            WHERE contact_number = $1
              AND id <> $2
            LIMIT 1`,
          [normalizedContactNumber, parseInt(id, 10)]
        );
        if (duplicateContact.rows.length > 0) {
          return res.status(409).json({ success: false, message: 'Mobile number is already in use.' });
        }
      }
    }

    let normalizedBirthday = undefined;
    if (birthday !== undefined) {
      const birthdayValidation = normalizeBirthdayInput(birthday);
      if (!birthdayValidation.valid) {
        return res.status(400).json({ success: false, message: birthdayValidation.message });
      }
      normalizedBirthday = birthdayValidation.normalized;
    }

    if (first_name     !== undefined) addField('first_name',     first_name     || null);
    if (middle_name    !== undefined) addField('middle_name',    middle_name    || null);
    if (last_name      !== undefined) addField('last_name',      last_name      || null);
    if (extension_name !== undefined) addField('extension_name', extension_name || null);
    if (email          !== undefined) addField('email',          email          || null);
    if (id_number      !== undefined) addField('id_number',      id_number      || null);
    if (employee_number!== undefined) addField('employee_number',employee_number|| null);
    if (contact_number !== undefined) addField('contact_number', normalizedContactNumber || null);
    if (gender !== undefined)         addField('gender',         gender);
    if (birthday !== undefined)       addField('birthday',       normalizedBirthday);
    if (address !== undefined)        addField('address',        address);

    if (password && password.trim()) {
      const bcrypt = require('bcryptjs');
      const hashed = await bcrypt.hash(password.trim(), 10);
      setClauses.push(`password = $${i++}`);
      params.push(hashed);

      if (isTrustedAdminActor && Number.isFinite(targetUserId) && headerUserId !== targetUserId) {
        setClauses.push(`must_change_password = $${i++}`);
        params.push(true);
      }
    }

    if (setClauses.length === 0) return res.json({ success: true, message: 'Nothing to update' });

    const sql = `UPDATE users SET ${setClauses.join(', ')}, updated_at = NOW() WHERE id = $${i}`;
    params.push(parseInt(id));

    console.log('Update SQL:', sql);
    console.log('Update params:', params);

    const result = await client.query(sql, params);
    
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    // Return updated user
    const updated = await client.query('SELECT * FROM users WHERE id = $1', [parseInt(id)]);
    res.json({ success: true, message: "Profile updated successfully", ...sanitizeUserForResponse(updated.rows[0]) });
  } catch (err) {
    console.error("Error updating profile:", err);
    if (err && err.code === '23505') {
      if ((err.constraint || '').toLowerCase().includes('contact') || (err.detail || '').toLowerCase().includes('contact_number')) {
        return res.status(409).json({ success: false, message: 'Mobile number is already in use.' });
      }
    }
    res.status(500).json({ success: false, message: err.message || "Update failed" });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const getNotificationPreferences = async (req, res) => {
  const { id } = req.params;
  const userId = parseInt(id, 10);
  if (!Number.isFinite(userId) || userId <= 0) {
    return res.status(400).json({ success: false, message: 'Invalid user id' });
  }

  let client;
  try {
    client = await getConnection();
    await ensureNotificationPrefsTable(client);

    const result = await client.query(
      `SELECT status_updates, ready_pickup FROM user_notification_preferences WHERE user_id = $1`,
      [userId]
    );

    const prefs = result.rows[0] || { status_updates: true, ready_pickup: true };
    return res.json({
      success: true,
      preferences: {
        statusUpdates: prefs.status_updates !== false,
        readyPickup: prefs.ready_pickup !== false,
      },
    });
  } catch (err) {
    console.error('Error getting notification preferences:', err);
    return res.status(500).json({ success: false, message: 'Database error' });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const updateNotificationPreferences = async (req, res) => {
  const { id } = req.params;
  const userId = parseInt(id, 10);
  if (!Number.isFinite(userId) || userId <= 0) {
    return res.status(400).json({ success: false, message: 'Invalid user id' });
  }

  const toBool = (value, fallback = true) => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (normalized === 'true') return true;
      if (normalized === 'false') return false;
    }
    if (typeof value === 'number') return value !== 0;
    return fallback;
  };

  let client;
  try {
    client = await getConnection();
    await ensureNotificationPrefsTable(client);

    const existingResult = await client.query(
      `SELECT status_updates, ready_pickup FROM user_notification_preferences WHERE user_id = $1`,
      [userId]
    );
    const existing = existingResult.rows[0] || { status_updates: true, ready_pickup: true };

    const rawStatusUpdates = req.body?.statusUpdates ?? req.body?.status_updates;
    const rawReadyPickup = req.body?.readyPickup ?? req.body?.ready_pickup;

    const statusUpdates = rawStatusUpdates === undefined
      ? (existing.status_updates !== false)
      : toBool(rawStatusUpdates, existing.status_updates !== false);
    const readyPickup = rawReadyPickup === undefined
      ? (existing.ready_pickup !== false)
      : toBool(rawReadyPickup, existing.ready_pickup !== false);

    await client.query(
      `INSERT INTO user_notification_preferences (user_id, status_updates, ready_pickup, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (user_id)
       DO UPDATE SET status_updates = EXCLUDED.status_updates,
                     ready_pickup = EXCLUDED.ready_pickup,
                     updated_at = NOW()`,
      [userId, statusUpdates, readyPickup]
    );

    console.log(`[NOTIF PREF] Updated user ${userId}: statusUpdates=${statusUpdates}, readyPickup=${readyPickup}`);

    return res.json({
      success: true,
      message: 'Notification preferences updated',
      preferences: { statusUpdates, readyPickup },
    });
  } catch (err) {
    console.error('Error updating notification preferences:', err);
    return res.status(500).json({ success: false, message: 'Database error' });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const changePassword = async (req, res) => {
  const { email, currentPassword, newPassword } = req.body;
  const currentTrimmed = String(currentPassword || '').trim();
  const newTrimmed = String(newPassword || '').trim();
  
  if (!email || !currentPassword || !newPassword) {
    return res.status(400).json({ error: "Email, current password, and new password are required" });
  }

  if (currentTrimmed === newTrimmed) {
    return res.status(400).json({ error: "New password must be different from current password" });
  }
  
  if (!isValidAlphanumericPassword(newTrimmed)) {
    return res.status(400).json({
      error: "New password must be at least 8 characters, alphanumeric only, and include at least one letter and one number"
    });
  }
  
  let client;
  try {
    client = await getConnection();
    await ensureForcePasswordColumn(client);
    
    // Get user by email
    const userResult = await client.query(
      'SELECT id, password, first_name, last_name, personal_email FROM users WHERE email = $1',
      [email]
    );
    
    if (userResult.rows.length === 0) {
      return res.status(401).json({ error: "User not found" });
    }
    
    const user = userResult.rows[0];
    
    // Verify current password using bcrypt
    const passwordMatch = await bcrypt.compare(currentTrimmed, user.password);
    if (!passwordMatch) {
      return res.status(401).json({ error: "Current password is incorrect" });
    }
    
    // Hash new password
    const hashedNewPassword = await bcrypt.hash(newTrimmed, 10);
    
    // Update password
    await client.query(
      'UPDATE users SET password = $1, must_change_password = FALSE WHERE id = $2',
      [hashedNewPassword, user.id]
    );
    
    // Log the action
    await logAudit("PASSWORD_CHANGED", `${user.first_name} ${user.last_name}`, email);
    
    res.json({ success: true, message: "Password changed successfully" });
  } catch (err) {
    console.error("Error changing password:", err);
    res.status(500).json({ error: err.message || "Failed to change password" });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const requestGuestAccountDeletionPin = async (req, res) => {
  const userId = parseInt(req.body?.userId, 10);
  const email = normalizeEmail(req.body?.email);

  if (!Number.isFinite(userId) || userId <= 0 || !email) {
    return res.status(400).json({ success: false, message: 'userId and email are required.' });
  }

  let client;
  try {
    client = await getConnection();
    await ensureGuestDeletionPinsTable(client);

    const userResult = await client.query(
      `SELECT id, first_name, email, personal_email, role
         FROM users
        WHERE id = $1
          AND LOWER(email) = LOWER($2)
          AND role = 'guest'
        LIMIT 1`,
      [userId, email]
    );

    if (userResult.rows.length === 0) {
      return res.status(403).json({ success: false, message: 'Only guest accounts can request account deletion.' });
    }

    const user = userResult.rows[0];
    const pin = generatePin();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const destinationEmail = normalizeEmail(user.personal_email || user.email);

    await client.query(
      `DELETE FROM guest_account_deletion_pins
        WHERE user_id = $1
          AND pin_verified = FALSE`,
      [user.id]
    );

    await client.query(
      `INSERT INTO guest_account_deletion_pins (user_id, pin, pin_expires_at, pin_verified, updated_at)
       VALUES ($1, $2, $3, FALSE, NOW())`,
      [user.id, pin, expiresAt]
    );

    res.json({
      success: true,
      message: 'Deletion PIN sent to your email.',
      expiresAt,
      ...(shouldExposeDemoPin() ? { debugPin: pin } : {}),
    });

    sendAccountDeletionPinEmail(destinationEmail, pin, user.first_name || 'Guest')
      .catch((err) => console.error('Failed to send guest deletion PIN email:', err.message));
  } catch (err) {
    console.error('requestGuestAccountDeletionPin error:', err);
    res.status(500).json({ success: false, message: 'Failed to process deletion PIN request.' });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const verifyGuestAccountDeletionPin = async (req, res) => {
  const userId = parseInt(req.body?.userId, 10);
  const email = normalizeEmail(req.body?.email);
  const pin = String(req.body?.pin || '').trim();

  if (!Number.isFinite(userId) || userId <= 0 || !email || !/^\d{6}$/.test(pin)) {
    return res.status(400).json({ success: false, message: 'Valid userId, email, and 6-digit PIN are required.' });
  }

  let client;
  try {
    client = await getConnection();
    await ensureGuestDeletionPinsTable(client);

    const userResult = await client.query(
      `SELECT id
         FROM users
        WHERE id = $1
          AND LOWER(email) = LOWER($2)
          AND role = 'guest'
        LIMIT 1`,
      [userId, email]
    );

    if (userResult.rows.length === 0) {
      return res.status(403).json({ success: false, message: 'Only guest accounts can verify deletion PIN.' });
    }

    const pinResult = await client.query(
      `SELECT id, pin, pin_expires_at
         FROM guest_account_deletion_pins
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT 1`,
      [userId]
    );

    if (pinResult.rows.length === 0) {
      return res.status(400).json({ success: false, message: 'No deletion PIN request found. Please request a new PIN.' });
    }

    const pinRow = pinResult.rows[0];
    if (new Date(pinRow.pin_expires_at) < new Date()) {
      return res.status(400).json({ success: false, message: 'PIN has expired. Please request a new PIN.' });
    }
    if (pinRow.pin !== pin) {
      return res.status(400).json({ success: false, message: 'Invalid PIN.' });
    }

    await client.query(
      `UPDATE guest_account_deletion_pins
          SET pin_verified = TRUE,
              updated_at = NOW()
        WHERE id = $1`,
      [pinRow.id]
    );

    return res.json({ success: true, message: 'PIN verified. You may now complete account deletion.' });
  } catch (err) {
    console.error('verifyGuestAccountDeletionPin error:', err);
    return res.status(500).json({ success: false, message: 'Failed to verify deletion PIN.' });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

const deleteOwnGuestAccount = async (req, res) => {
  const userId = parseInt(req.params?.id, 10);
  const email = normalizeEmail(req.body?.email);
  const pin = String(req.body?.pin || '').trim();

  if (!Number.isFinite(userId) || userId <= 0 || !email || !/^\d{6}$/.test(pin)) {
    return res.status(400).json({ success: false, message: 'Valid user id, email, and 6-digit PIN are required.' });
  }

  let client;
  try {
    client = await getConnection();
    await ensureGuestDeletionPinsTable(client);
    await client.query('BEGIN');

    const userResult = await client.query(
      `SELECT id, first_name, last_name, role
         FROM users
        WHERE id = $1
          AND LOWER(email) = LOWER($2)
          AND role = 'guest'
        LIMIT 1`,
      [userId, email]
    );

    if (userResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(403).json({ success: false, message: 'Only guest accounts can delete themselves using this flow.' });
    }

    const pinResult = await client.query(
      `SELECT id, pin, pin_expires_at, pin_verified
         FROM guest_account_deletion_pins
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT 1`,
      [userId]
    );

    if (pinResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'No verified deletion PIN found.' });
    }

    const pinRow = pinResult.rows[0];
    if (new Date(pinRow.pin_expires_at) < new Date()) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Deletion PIN expired. Please request a new PIN.' });
    }
    if (pinRow.pin !== pin || pinRow.pin_verified !== true) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'PIN is not verified for deletion.' });
    }

    await client.query('UPDATE appointments SET user_id = NULL WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM password_reset_requests WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM user_notification_preferences WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM email_verifications WHERE LOWER(email) = LOWER($1)', [email]);
    await client.query('DELETE FROM guest_account_deletion_pins WHERE user_id = $1', [userId]);

    const user = userResult.rows[0];
    await client.query('DELETE FROM users WHERE id = $1', [userId]);

    await client.query(
      'INSERT INTO audit_logs (action, target, performed_by, performed_by_role) VALUES ($1, $2, $3, $4)',
      ['GUEST_ACCOUNT_DELETED_SELF_SERVICE', `${user.first_name || ''} ${user.last_name || ''}`.trim() || `Guest ID ${userId}`, 'Guest', 'guest']
    );

    await client.query('COMMIT');
    return res.json({ success: true, message: 'Guest account deleted successfully.' });
  } catch (err) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    console.error('deleteOwnGuestAccount error:', err);
    return res.status(500).json({ success: false, message: 'Failed to delete account.' });
  } finally {
    if (client) await client.end().catch(e => console.error('Error closing connection:', e.message));
  }
};

module.exports = { 
  login, 
  register,
  getNextEmployeeId,
  getPendingUsers, 
  approveUser, 
  declineUser, 
  getProfile, 
  updateProfile,
  getNotificationPreferences,
  updateNotificationPreferences,
  changePassword,
  requestPasswordReset,
  requestPasswordResetPin,
  verifyPin,
  requestGuestAccountDeletionPin,
  verifyGuestAccountDeletionPin,
  deleteOwnGuestAccount,
  getPasswordResetRequests,
  approvePasswordReset,
  denyPasswordReset,
  checkPasswordResetStatus,
  resetPassword,
  checkEmailAvailability,
  requestEmailVerificationPin,
  verifyEmailPin
};
